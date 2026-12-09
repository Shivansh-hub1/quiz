require('dotenv').config({ quiet: true });
const express = require('express');
const cors = require('cors');
const fs = require('fs');
const os = require('os');
const path = require('path');
const {
  CHAPTER_CALENDAR,
  CHAPTER_ALIASES,
  DEFAULT_APP_CONFIG,
  chapterMatches,
  hasChoices,
  buildChaptersSummary,
  buildDailyQuiz,
  buildCustomQuiz,
  buildChapterQuiz,
  buildWeeklyQuiz,
  buildFullMockQuiz,
  buildVaultData,
  buildMistakesQuiz,
  gradeQuizSubmission,
  buildAnalyticsData,
  buildProgressData
} = require('./shared/quizEngine');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json({ limit: '10mb' }));

const qbPath = path.join(__dirname, 'jee-main-question-bank.json');
const customQbPath = path.join(__dirname, 'custom-questions.json');
const tmpCustomQbPath = path.join(os.tmpdir(), 'custom-questions.json');
const attemptsPath = path.join(__dirname, 'user-attempts.json');
const tmpAttemptsPath = path.join(os.tmpdir(), 'user-attempts.json');
const bookmarksPath = path.join(__dirname, 'user-bookmarks.json');
const tmpBookmarksPath = path.join(os.tmpdir(), 'user-bookmarks.json');
const configPath = path.join(__dirname, 'app-config.json');
const tmpConfigPath = path.join(os.tmpdir(), 'app-config.json');

const SUPABASE_URL = (process.env.SUPABASE_URL || '').replace(/\/+$/, '');
const SUPABASE_KEY = process.env.SUPABASE_SECRET_KEY || '';
const SB_BUCKET = 'quiz-db';
const useSupabase = () => Boolean(SUPABASE_URL && SUPABASE_KEY && process.env.DISABLE_REMOTE_DB !== '1');

let sbBucketPromise = null;
async function sbEnsureBucket() {
  if (!useSupabase()) return false;
  if (!sbBucketPromise) {
    sbBucketPromise = fetch(`${SUPABASE_URL}/storage/v1/bucket`, {
      method: 'POST',
      headers: {
        apikey: SUPABASE_KEY,
        Authorization: `Bearer ${SUPABASE_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ id: SB_BUCKET, name: SB_BUCKET, public: false })
    }).then(r => r.ok || r.status === 409).catch(() => { sbBucketPromise = null; return false; });
  }
  return sbBucketPromise;
}

async function sbReadJson(key, fallback) {
  if (!useSupabase()) return null;
  try {
    const res = await fetch(`${SUPABASE_URL}/storage/v1/object/${SB_BUCKET}/${key}?t=${Date.now()}`, {
      headers: {
        apikey: SUPABASE_KEY,
        Authorization: `Bearer ${SUPABASE_KEY}`,
        'Cache-Control': 'no-cache'
      }
    });
    if (res.status === 404 || res.status === 400) return fallback;
    if (!res.ok) return null;
    return await res.json();
  } catch (e) {
    return null;
  }
}

async function sbWriteJson(key, data) {
  if (!useSupabase()) return false;
  try {
    await sbEnsureBucket();
    const res = await fetch(`${SUPABASE_URL}/storage/v1/object/${SB_BUCKET}/${key}`, {
      method: 'POST',
      headers: {
        apikey: SUPABASE_KEY,
        Authorization: `Bearer ${SUPABASE_KEY}`,
        'Content-Type': 'application/json',
        'x-upsert': 'true'
      },
      body: JSON.stringify(data)
    });
    return res.ok;
  } catch (e) {
    return false;
  }
}

function readJsonLocal(primaryPath, fallbackPath, fallbackValue) {
  const target = fs.existsSync(fallbackPath) ? fallbackPath : primaryPath;
  if (fs.existsSync(target)) {
    try {
      return JSON.parse(fs.readFileSync(target, 'utf8'));
    } catch {}
  }
  return fallbackValue;
}

// Vercel Serverless mounts __dirname read-only; fall back to /tmp so writes never EROFS.
function writeJsonSafe(primaryPath, fallbackPath, data) {
  const json = JSON.stringify(data, null, 2);
  const preferTmp = Boolean(process.env.VERCEL);
  const first = preferTmp ? fallbackPath : primaryPath;
  try {
    fs.writeFileSync(first, json);
  } catch (e) {
    if (first !== fallbackPath && (e.code === 'EROFS' || e.code === 'EACCES' || e.code === 'EPERM')) {
      fs.writeFileSync(fallbackPath, json);
      return;
    }
    throw e;
  }
}

let rawData = { questions: [], summary: {} };
if (fs.existsSync(qbPath)) {
  try {
    rawData = JSON.parse(fs.readFileSync(qbPath, 'utf8'));
  } catch (e) {
    console.error('Error reading question bank JSON:', e);
  }
}

const baseQuestions = rawData.questions || [];
let customOverridesMemory = null;

async function loadCustomOverrides() {
  const remote = await sbReadJson('custom-questions.json', { added: [], updated: {}, deletedIds: [] });
  if (remote && typeof remote === 'object') {
    customOverridesMemory = {
      added: Array.isArray(remote.added) ? remote.added : [],
      updated: remote.updated && typeof remote.updated === 'object' ? remote.updated : {},
      deletedIds: Array.isArray(remote.deletedIds) ? remote.deletedIds : []
    };
    return customOverridesMemory;
  }
  if (customOverridesMemory) return customOverridesMemory;
  const local = readJsonLocal(customQbPath, tmpCustomQbPath, { added: [], updated: {}, deletedIds: [] });
  customOverridesMemory = local;
  return local;
}

async function saveCustomOverrides(overrides) {
  customOverridesMemory = overrides;
  await sbWriteJson('custom-questions.json', overrides);
  if (!useSupabase() || !process.env.VERCEL) {
    writeJsonSafe(customQbPath, tmpCustomQbPath, overrides);
  }
}

async function getMergedQuestions() {
  const ov = await loadCustomOverrides();
  const deleted = new Set(ov.deletedIds || []);
  const updated = ov.updated || {};
  const added = ov.added || [];
  const base = baseQuestions
    .filter(q => !deleted.has(q.id))
    .map(q => (updated[q.id] ? { ...q, ...updated[q.id] } : q));
  return [...added.filter(q => !deleted.has(q.id)), ...base];
}

let attemptsMemory = null;
async function getAttempts() {
  const remote = await sbReadJson('attempts.json', []);
  if (Array.isArray(remote)) {
    attemptsMemory = remote;
    return remote;
  }
  const local = readJsonLocal(attemptsPath, tmpAttemptsPath, null);
  if (Array.isArray(local)) {
    attemptsMemory = local;
    return local;
  }
  return attemptsMemory ? [...attemptsMemory] : [];
}

async function saveAttempt(attempt) {
  const attempts = await getAttempts();
  const existing = attempts.find(a => a.id === attempt.id);
  if (existing) return { result: existing, deduplicated: true };
  const next = [attempt, ...attempts];
  attemptsMemory = next;
  await sbWriteJson('attempts.json', next);
  if (!useSupabase() || !process.env.VERCEL) {
    writeJsonSafe(attemptsPath, tmpAttemptsPath, next);
  }
  return { result: attempt, deduplicated: false };
}

let bookmarksMemory = null;
async function getBookmarkMap() {
  const remote = await sbReadJson('bookmarks.json', {});
  if (remote && typeof remote === 'object' && !Array.isArray(remote)) {
    bookmarksMemory = remote;
    return remote;
  }
  const local = readJsonLocal(bookmarksPath, tmpBookmarksPath, null);
  if (local && typeof local === 'object' && !Array.isArray(local)) {
    bookmarksMemory = local;
    return local;
  }
  return bookmarksMemory ? { ...bookmarksMemory } : {};
}

async function saveBookmarkMap(map) {
  bookmarksMemory = map;
  await sbWriteJson('bookmarks.json', map);
  if (!useSupabase() || !process.env.VERCEL) {
    writeJsonSafe(bookmarksPath, tmpBookmarksPath, map);
  }
}

function normalizeAppConfig(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  return {
    ...DEFAULT_APP_CONFIG,
    ...src,
    target_score: Math.max(40, Math.min(300, Number(src.target_score) || DEFAULT_APP_CONFIG.target_score)),
    target_percentile: Math.max(50, Math.min(100, Number(src.target_percentile) || DEFAULT_APP_CONFIG.target_percentile)),
    negative_marking: src.negative_marking !== false,
    maintenance_mode: Boolean(src.maintenance_mode),
    feature_flags: {
      ...DEFAULT_APP_CONFIG.feature_flags,
      ...(src.feature_flags && typeof src.feature_flags === 'object' ? src.feature_flags : {})
    },
    android_update: (() => {
      const au = src.android_update && typeof src.android_update === 'object' ? src.android_update : {};
      return {
        ...DEFAULT_APP_CONFIG.android_update,
        ...au,
        latest_version_code: Math.max(1, parseInt(au.latest_version_code, 10) || 1),
        min_supported_version_code: Math.max(1, parseInt(au.min_supported_version_code, 10) || 1),
        force_update: Boolean(au.force_update)
      };
    })(),
    admin_pin: typeof src.admin_pin === 'string' ? src.admin_pin : ''
  };
}

function sanitizePublicConfig(cfg) {
  const { admin_pin, ...rest } = normalizeAppConfig(cfg);
  return rest;
}

function getActiveAdminPin(cfg) {
  return String(process.env.ADMIN_PIN || cfg?.admin_pin || '').trim();
}

let appConfigMemory = null;
async function getAppConfig() {
  const remote = await sbReadJson('app-config.json', null);
  if (remote && typeof remote === 'object') {
    appConfigMemory = normalizeAppConfig(remote);
    return appConfigMemory;
  }
  const local = readJsonLocal(configPath, tmpConfigPath, null);
  if (local && typeof local === 'object') {
    appConfigMemory = normalizeAppConfig(local);
    return appConfigMemory;
  }
  return normalizeAppConfig(appConfigMemory || DEFAULT_APP_CONFIG);
}

async function saveAppConfig(nextCfg) {
  const normalized = normalizeAppConfig(nextCfg);
  appConfigMemory = normalized;
  await sbWriteJson('app-config.json', normalized);
  if (!useSupabase() || !process.env.VERCEL) {
    writeJsonSafe(configPath, tmpConfigPath, normalized);
  }
  return normalized;
}

async function requireAdminPin(req, res, next) {
  const cfg = await getAppConfig();
  const activePin = getActiveAdminPin(cfg);
  if (!activePin) return next();
  const provided = String(req.headers['x-admin-pin'] || '').trim();
  if (provided && provided === activePin) return next();
  return res.status(401).json({ success: false, pin_required: true, error: 'Admin PIN required or invalid' });
}

// 1. PUBLIC APIS
app.get('/api/chapters', async (req, res) => {
  const allQuestions = await getMergedQuestions();
  res.json({ success: true, chapters: buildChaptersSummary(allQuestions) });
});

app.get('/api/quiz/daily', async (req, res) => {
  const allQuestions = await getMergedQuestions();
  res.json(buildDailyQuiz(allQuestions, req.query));
});

app.get('/api/quiz/custom', async (req, res) => {
  const allQuestions = await getMergedQuestions();
  res.json(buildCustomQuiz(allQuestions, req.query));
});

app.get('/api/quiz/chapter', async (req, res) => {
  const allQuestions = await getMergedQuestions();
  const built = buildChapterQuiz(allQuestions, req.query);
  if (!built) {
    return res.status(404).json({ success: false, error: 'Chapter not found' });
  }
  res.json(built);
});

app.get('/api/quiz/weekly', async (req, res) => {
  const allQuestions = await getMergedQuestions();
  res.json(buildWeeklyQuiz(allQuestions, req.query));
});

app.get('/api/quiz/full-mock', async (req, res) => {
  const allQuestions = await getMergedQuestions();
  res.json(buildFullMockQuiz(allQuestions));
});

app.get('/api/bookmarks', async (req, res) => {
  const [allQuestions, attempts, bookmarkMap] = await Promise.all([
    getMergedQuestions(),
    getAttempts(),
    getBookmarkMap()
  ]);
  res.json(buildVaultData(allQuestions, attempts, bookmarkMap, useSupabase() ? 'supabase' : 'local'));
});

app.post('/api/bookmarks', async (req, res) => {
  const { question_id, bookmarked, tag, note } = req.body || {};
  if (!question_id) {
    return res.status(400).json({ success: false, error: 'question_id is required' });
  }
  const bookmarkMap = await getBookmarkMap();
  const existing = bookmarkMap[question_id] || { q_id: question_id, bookmarked: false, tag: '', note: '' };
  const nextEntry = {
    q_id: question_id,
    bookmarked: typeof bookmarked === 'boolean' ? bookmarked : existing.bookmarked,
    tag: typeof tag === 'string' ? tag : existing.tag,
    note: typeof note === 'string' ? note : existing.note,
    updated_at: new Date().toISOString()
  };

  if (!nextEntry.bookmarked && !nextEntry.tag && !nextEntry.note) {
    delete bookmarkMap[question_id];
  } else {
    bookmarkMap[question_id] = nextEntry;
  }

  await saveBookmarkMap(bookmarkMap);
  res.json({ success: true, entry: bookmarkMap[question_id] || null, db_mode: useSupabase() ? 'supabase' : 'local' });
});

app.get('/api/quiz/mistakes', async (req, res) => {
  const [allQuestions, attempts, bookmarkMap] = await Promise.all([
    getMergedQuestions(),
    getAttempts(),
    getBookmarkMap()
  ]);
  res.json(buildMistakesQuiz(allQuestions, attempts, bookmarkMap, req.query));
});

app.post('/api/submit-test', async (req, res) => {
  const body = req.body || {};
  if (!body.questions || !Array.isArray(body.questions)) {
    return res.status(400).json({ success: false, error: 'Questions array is required' });
  }
  const appConfig = await getAppConfig();
  const attemptData = gradeQuizSubmission(body, appConfig);
  const saved = await saveAttempt(attemptData);
  res.json({
    success: true,
    deduplicated: saved.deduplicated,
    db_mode: useSupabase() ? 'supabase' : 'local',
    result: saved.result
  });
});

app.get('/api/analytics', async (req, res) => {
  const [attempts, bookmarkMap, appConfig] = await Promise.all([getAttempts(), getBookmarkMap(), getAppConfig()]);
  res.json(buildAnalyticsData(attempts, bookmarkMap, appConfig, useSupabase() ? 'supabase' : 'local'));
});

// 2. PROGRESS TRACKER API
app.get('/api/progress', async (req, res) => {
  const attempts = await getAttempts();
  res.json(buildProgressData(attempts));
});

// 2B. REMOTE APP CONFIG & PUSH UPDATES API
app.get('/api/app-config', async (req, res) => {
  const cfg = await getAppConfig();
  res.json({
    success: true,
    db_mode: useSupabase() ? 'supabase' : 'local',
    pin_required: Boolean(getActiveAdminPin(cfg)),
    pin_env_locked: Boolean(process.env.ADMIN_PIN),
    config: sanitizePublicConfig(cfg)
  });
});

// 3. ADMIN PANEL APIS (PIN-protected when ADMIN_PIN or config.admin_pin is set)
app.post('/api/admin/verify-pin', async (req, res) => {
  const cfg = await getAppConfig();
  const activePin = getActiveAdminPin(cfg);
  if (!activePin) return res.json({ success: true, valid: true, pin_required: false });
  const provided = String(req.body?.pin || '').trim();
  if (provided && provided === activePin) {
    return res.json({ success: true, valid: true, pin_required: true });
  }
  return res.status(401).json({ success: false, valid: false, pin_required: true, error: 'Invalid Admin PIN' });
});

app.use('/api/admin', requireAdminPin);

app.get('/api/admin/app-config', async (req, res) => {
  const cfg = await getAppConfig();
  res.json({
    success: true,
    db_mode: useSupabase() ? 'supabase' : 'local',
    pin_required: Boolean(getActiveAdminPin(cfg)),
    pin_env_locked: Boolean(process.env.ADMIN_PIN),
    config: sanitizePublicConfig(cfg)
  });
});

app.post('/api/admin/app-config', async (req, res) => {
  const current = await getAppConfig();
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const nextRaw = {
    ...current,
    ...body,
    feature_flags: {
      ...current.feature_flags,
      ...(body.feature_flags && typeof body.feature_flags === 'object' ? body.feature_flags : {})
    },
    android_update: {
      ...current.android_update,
      ...(body.android_update && typeof body.android_update === 'object' ? body.android_update : {})
    },
    updated_at: new Date().toISOString()
  };
  if (typeof body.new_admin_pin === 'string' && !process.env.ADMIN_PIN) {
    nextRaw.admin_pin = body.new_admin_pin.trim();
  }
  delete nextRaw.new_admin_pin;
  const saved = await saveAppConfig(nextRaw);
  res.json({
    success: true,
    db_mode: useSupabase() ? 'supabase' : 'local',
    pin_required: Boolean(getActiveAdminPin(saved)),
    pin_env_locked: Boolean(process.env.ADMIN_PIN),
    config: sanitizePublicConfig(saved)
  });
});

app.get('/api/admin/system-stats', async (req, res) => {
  const [allQuestions, attempts, bookmarkMap] = await Promise.all([
    getMergedQuestions(),
    getAttempts(),
    getBookmarkMap()
  ]);
  const p1Count = allQuestions.filter(q => q.priority === 1).length;
  const stats = {
    total_questions: allQuestions.length,
    priority1_questions: p1Count,
    total_attempts: attempts.length,
    total_bookmarks: Object.values(bookmarkMap).filter(b => b.bookmarked).length,
    total_chapters: CHAPTER_CALENDAR.length,
    db_mode: useSupabase() ? 'supabase' : 'local',
    storage_size_kb: fs.existsSync(qbPath) ? Math.round(fs.statSync(qbPath).size / 1024) : 0
  };
  res.json({ success: true, stats: stats });
});

app.get('/api/admin/questions', async (req, res) => {
  const allQuestions = await getMergedQuestions();
  const { search, subject, chapter, page = 1, limit = 20 } = req.query;
  let filtered = [...allQuestions];

  if (subject && subject !== 'All') {
    filtered = filtered.filter(q => q.subject.toLowerCase() === subject.toLowerCase());
  }
  if (chapter && chapter !== 'All') {
    filtered = filtered.filter(q => q.chapter.toLowerCase() === chapter.toLowerCase());
  }
  if (search) {
    const s = search.toLowerCase();
    filtered = filtered.filter(q => (q.q_text && q.q_text.toLowerCase().includes(s)) || (q.id && q.id.toLowerCase().includes(s)));
  }

  const pageNum = parseInt(page);
  const limitNum = parseInt(limit);
  const start = (pageNum - 1) * limitNum;
  const paginated = filtered.slice(start, start + limitNum);

  res.json({
    success: true,
    total: filtered.length,
    page: pageNum,
    total_pages: Math.ceil(filtered.length / limitNum),
    questions: paginated
  });
});

app.post('/api/admin/question', async (req, res) => {
  const newQ = req.body;
  if (!newQ.q_text || !newQ.subject || !newQ.chapter) {
    return res.status(400).json({ success: false, error: 'q_text, subject, and chapter are required' });
  }

  const ov = await loadCustomOverrides();
  if (newQ.id) {
    const addedIdx = ov.added.findIndex(q => q.id === newQ.id);
    if (addedIdx !== -1) {
      ov.added[addedIdx] = { ...ov.added[addedIdx], ...newQ };
    } else if (baseQuestions.some(q => q.id === newQ.id)) {
      ov.updated[newQ.id] = { ...(ov.updated[newQ.id] || {}), ...newQ };
      ov.deletedIds = ov.deletedIds.filter(id => id !== newQ.id);
    } else {
      ov.added.unshift(newQ);
    }
  } else {
    newQ.id = 'q_' + Date.now();
    ov.added.unshift(newQ);
  }

  await saveCustomOverrides(ov);
  res.json({ success: true, question: newQ });
});

app.delete('/api/admin/question/:id', async (req, res) => {
  const qId = req.params.id;
  const allQuestions = await getMergedQuestions();
  if (!allQuestions.some(q => q.id === qId)) {
    return res.status(404).json({ success: false, error: 'Question not found' });
  }
  const ov = await loadCustomOverrides();
  ov.added = ov.added.filter(q => q.id !== qId);
  delete ov.updated[qId];
  if (baseQuestions.some(q => q.id === qId) && !ov.deletedIds.includes(qId)) {
    ov.deletedIds.push(qId);
  }
  await saveCustomOverrides(ov);
  res.json({ success: true, message: 'Question deleted successfully' });
});

app.post('/api/admin/reset-attempts', async (req, res) => {
  attemptsMemory = [];
  await sbWriteJson('attempts.json', []);
  if (!useSupabase() || !process.env.VERCEL) {
    writeJsonSafe(attemptsPath, tmpAttemptsPath, []);
  }
  res.json({ success: true, message: 'Attempt history reset successfully' });
});

app.use('/api', (req, res) => {
  res.status(404).json({ success: false, error: 'API route not found' });
});

app.use((err, req, res, next) => {
  console.error('Unhandled API error:', err);
  res.status(500).json({ success: false, error: err.message || 'Internal server error' });
});

app.use(express.static(path.join(__dirname, 'dist')));
app.use((req, res) => {
  const indexPath = path.join(__dirname, 'dist', 'index.html');
  if (fs.existsSync(indexPath)) {
    res.sendFile(indexPath);
  } else {
    res.send('JEE 2027 Backend Server Active!');
  }
});

if (require.main === module) {
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

module.exports = app;
