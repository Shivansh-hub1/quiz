require('dotenv').config({ quiet: true });
const express = require('express');
const cors = require('cors');
const fs = require('fs');
const os = require('os');
const path = require('path');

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

const DEFAULT_APP_CONFIG = {
  target_score: 200,
  target_percentile: 99.0,
  exam_date: '2027-01-22',
  maintenance_mode: false,
  maintenance_message: 'Scheduled maintenance in progress. Please check back shortly.',
  announcement_banner: '',
  negative_marking: true,
  feature_flags: {
    daily: true,
    chapter: true,
    weekly: true,
    mock: true,
    mistakes: true,
    progress: true,
    analytics: true
  },
  android_update: {
    latest_version_code: 1,
    latest_version_name: '1.0.0',
    min_supported_version_code: 1,
    force_update: false,
    apk_download_url: 'https://github.com/Shivansh-hub1/quiz/releases/latest/download/focusflow-jee-2027.apk',
    release_notes: 'Initial Kotlin Android app synced with FocusFlow JEE 2027.'
  },
  admin_pin: '',
  updated_at: null
};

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

const CHAPTER_CALENDAR = [
  {"id": "c1", "subject": "Chemistry", "plan_name": "Mole Concept & Stoichiometry", "day_start": 1, "day_end": 1},
  {"id": "c2", "subject": "Chemistry", "plan_name": "Structure of Atom", "day_start": 2, "day_end": 3},
  {"id": "c3", "subject": "Chemistry", "plan_name": "Periodic Table & Trends (General p-Block)", "day_start": 4, "day_end": 5},
  {"id": "c4", "subject": "Chemistry", "plan_name": "Chemical Bonding & Molecular Structure", "day_start": 6, "day_end": 8},
  {"id": "c7", "subject": "Chemistry", "plan_name": "Coordination Compounds (High Weightage - 3 Qs)", "day_start": 9, "day_end": 13},
  {"id": "c8", "subject": "Chemistry", "plan_name": "d- and f-Block Elements", "day_start": 14, "day_end": 16},
  {"id": "c9", "subject": "Chemistry", "plan_name": "GOC (electronic effects, isomerism)", "day_start": 17, "day_end": 20},
  {"id": "c10", "subject": "Chemistry", "plan_name": "Hydrocarbons + Haloalkanes/Haloarenes", "day_start": 21, "day_end": 24},
  {"id": "c11", "subject": "Chemistry", "plan_name": "Alcohols/Phenols/Ethers + Aldehydes/Ketones/Acids", "day_start": 25, "day_end": 28},
  {"id": "c12", "subject": "Chemistry", "plan_name": "Amines + Biomolecules", "day_start": 29, "day_end": 30},
  {"id": "c13", "subject": "Chemistry", "plan_name": "Chemical Kinetics", "day_start": 31, "day_end": 32},
  {"id": "c14", "subject": "Chemistry", "plan_name": "Thermodynamics & Thermochemistry", "day_start": 33, "day_end": 34},
  {"id": "c15", "subject": "Chemistry", "plan_name": "Solutions & Colligative Properties", "day_start": 35, "day_end": 36},
  {"id": "p1", "subject": "Physics", "plan_name": "Units, Dimensions, Errors + Maths tools", "day_start": 1, "day_end": 2},
  {"id": "p2", "subject": "Physics", "plan_name": "Modern Physics (Dual Nature, Atoms, Nuclei)", "day_start": 3, "day_end": 4},
  {"id": "p3", "subject": "Physics", "plan_name": "Semiconductors & Logic Gates (No Transistors)", "day_start": 5, "day_end": 6},
  {"id": "p4", "subject": "Physics", "plan_name": "Current Electricity (No Potentiometer/Colour Code)", "day_start": 7, "day_end": 9},
  {"id": "p5", "subject": "Physics", "plan_name": "Electrostatics", "day_start": 10, "day_end": 12},
  {"id": "p6", "subject": "Physics", "plan_name": "Capacitance", "day_start": 13, "day_end": 14},
  {"id": "p7", "subject": "Physics", "plan_name": "Ray Optics", "day_start": 15, "day_end": 17},
  {"id": "p8", "subject": "Physics", "plan_name": "Wave Optics", "day_start": 18, "day_end": 20},
  {"id": "p9", "subject": "Physics", "plan_name": "KTG + Thermodynamics", "day_start": 21, "day_end": 23},
  {"id": "p10", "subject": "Physics", "plan_name": "Gravitation", "day_start": 24, "day_end": 25},
  {"id": "p11", "subject": "Physics", "plan_name": "Magnetic Effects of Current", "day_start": 26, "day_end": 28},
  {"id": "p12", "subject": "Physics", "plan_name": "Alternating Current (+ minimal EMI)", "day_start": 29, "day_end": 30},
  {"id": "p13", "subject": "Physics", "plan_name": "EM Waves", "day_start": 31, "day_end": 31},
  {"id": "p14", "subject": "Physics", "plan_name": "Simple Harmonic Motion", "day_start": 32, "day_end": 36},
  {"id": "m1", "subject": "Maths", "plan_name": "Basic Maths, Logs, Indices", "day_start": 1, "day_end": 2},
  {"id": "m2", "subject": "Maths", "plan_name": "Matrices & Determinants", "day_start": 3, "day_end": 4},
  {"id": "m3", "subject": "Maths", "plan_name": "Quadratic Equations + Complex Numbers", "day_start": 5, "day_end": 7},
  {"id": "m4", "subject": "Maths", "plan_name": "Sets, Relations & Functions", "day_start": 8, "day_end": 9},
  {"id": "m5", "subject": "Maths", "plan_name": "Sequence & Series", "day_start": 10, "day_end": 11},
  {"id": "m6", "subject": "Maths", "plan_name": "Binomial Theorem", "day_start": 12, "day_end": 13},
  {"id": "m7", "subject": "Maths", "plan_name": "Statistics", "day_start": 14, "day_end": 15},
  {"id": "m8", "subject": "Maths", "plan_name": "Vector Algebra", "day_start": 16, "day_end": 18},
  {"id": "m9", "subject": "Maths", "plan_name": "3D Geometry (Lines ONLY \u2014 Planes Deleted)", "day_start": 19, "day_end": 21},
  {"id": "m10", "subject": "Maths", "plan_name": "Permutations & Combinations", "day_start": 22, "day_end": 24},
  {"id": "m11", "subject": "Maths", "plan_name": "Probability", "day_start": 25, "day_end": 27},
  {"id": "m12", "subject": "Maths", "plan_name": "Straight Lines + Circles", "day_start": 28, "day_end": 31}
];

const CHAPTER_ALIASES = {
  'Periodic Table & Trends (General p-Block)': ['Periodic Table & Trends', 'Coordination Compounds & Transition Metals'],
  'Coordination Compounds (High Weightage - 3 Qs)': ['Coordination Compounds'],
  'd- and f-Block Elements': ['d- and f-Block'],
  'GOC (electronic effects, isomerism)': ['GOC (electronic effects)'],
  'Solutions & Colligative Properties': ['Solutions'],
  'Current Electricity (No Potentiometer/Colour Code)': ['Current Electricity (No Potentiometer)']
};

const CHAPTER_TO_PLAN = {};
CHAPTER_CALENDAR.forEach(ch => {
  CHAPTER_TO_PLAN[`${ch.subject}::${ch.plan_name}`] = ch.plan_name;
  CHAPTER_TO_PLAN[ch.plan_name] = ch.plan_name;
  (CHAPTER_ALIASES[ch.plan_name] || []).forEach(alias => {
    CHAPTER_TO_PLAN[`${ch.subject}::${alias}`] = ch.plan_name;
    CHAPTER_TO_PLAN[alias] = ch.plan_name;
  });
});

function chapterMatches(q, ch) {
  if (q.subject !== ch.subject) return false;
  return q.chapter === ch.plan_name || (CHAPTER_ALIASES[ch.plan_name] || []).includes(q.chapter);
}

function hasChoices(q) {
  const opts = q.options;
  const hasOpts = Array.isArray(opts)
    ? opts.some(o => (o && ((o.text && String(o.text).trim()) || o.image)))
    : Boolean(opts && typeof opts === 'object' && Object.keys(opts).length > 0);
  return hasOpts && Boolean(q.correct_ans && String(q.correct_ans).trim()) && !/omitted|relied on an omitted/i.test(q.q_text || '');
}

function answersMatch(userAns, correctAns) {
  const u = String(userAns || '').trim();
  const c = String(correctAns || '').trim();
  if (!u || !c) return false;
  if (u.toUpperCase() === c.toUpperCase()) return true;
  const un = Number(u);
  const cn = Number(c);
  return !Number.isNaN(un) && !Number.isNaN(cn) && Math.abs(un - cn) < 1e-6;
}

function pickMixedQuestions(pool, limit) {
  const sortPriority = (list) => [
    ...shuffle(list.filter(q => q.priority === 1)),
    ...shuffle(list.filter(q => q.priority !== 1))
  ];
  return [
    ...sortPriority(pool.filter(hasChoices)),
    ...sortPriority(pool.filter(q => !hasChoices(q)))
  ].slice(0, limit);
}

function shuffle(array) {
  const arr = [...array];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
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
  const next = [attempt, ...attempts];
  attemptsMemory = next;
  await sbWriteJson('attempts.json', next);
  if (!useSupabase() || !process.env.VERCEL) {
    writeJsonSafe(attemptsPath, tmpAttemptsPath, next);
  }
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

const MARKS_PERCENTILE_CURVE = [
  [300, 100.0], [280, 99.98], [250, 99.9], [220, 99.7], [190, 99.3],
  [170, 98.8], [150, 98.0], [130, 96.8], [110, 95.0], [90, 92.0],
  [70, 87.0], [50, 78.0], [30, 62.0], [10, 40.0], [0, 25.0], [-75, 1.0]
];

function estimateJeePercentile(score, maxMarks) {
  if (!maxMarks || maxMarks <= 0) return { normalized_300: 0, estimated_percentile: 0 };
  const normalized = Math.max(-75, Math.min(300, Math.round((Number(score || 0) / maxMarks) * 300)));
  let pct = 1.0;
  for (let i = 0; i < MARKS_PERCENTILE_CURVE.length - 1; i++) {
    const [hiM, hiP] = MARKS_PERCENTILE_CURVE[i];
    const [loM, loP] = MARKS_PERCENTILE_CURVE[i + 1];
    if (normalized >= loM) {
      const ratio = hiM === loM ? 0 : (normalized - loM) / (hiM - loM);
      pct = loP + ratio * (hiP - loP);
      break;
    }
  }
  return { normalized_300: normalized, estimated_percentile: Math.round(pct * 100) / 100 };
}

function getMistakesFromAttempts(attempts, questionMap) {
  const historyById = new Map();
  // Walk oldest-to-newest so we track spaced-repetition redemption streaks accurately.
  for (const att of [...attempts].reverse()) {
    for (const d of att.details || []) {
      if (!d?.id || (d.status !== 'correct' && d.status !== 'wrong')) continue;
      const cur = historyById.get(d.id) || {
        detail: d, wrongCount: 0, streak: 0, lastWrongDate: null, lastCorrectDate: null, lastAttemptDate: att.date, quizTitle: att.quiz_title
      };
      cur.detail = d;
      cur.lastAttemptDate = att.date;
      cur.quizTitle = att.quiz_title;
      if (d.status === 'wrong') {
        cur.wrongCount += 1;
        cur.streak = 0;
        cur.lastWrongDate = att.date;
      } else if (cur.wrongCount > 0) {
        cur.streak += 1;
        cur.lastCorrectDate = att.date;
      }
      historyById.set(d.id, cur);
    }
  }
  const now = Date.now();
  const mistakes = [];
  const redeemed = [];
  for (const [id, st] of historyById.entries()) {
    if (st.wrongCount === 0) continue;
    const baseQ = questionMap.get(id) || st.detail;
    if (st.streak >= 2) {
      redeemed.push({ id, question: baseQ, wrong_count: st.wrongCount, redeemed_at: st.lastCorrectDate });
      continue;
    }
    const nextReviewMs = st.streak === 1 && st.lastCorrectDate
      ? new Date(st.lastCorrectDate).getTime() + 3 * 86400000
      : null;
    const isDue = st.streak === 0 || (nextReviewMs !== null && now >= nextReviewMs);
    mistakes.push({
      question: baseQ,
      last_user_ans: st.detail.user_ans,
      last_attempt_date: st.lastAttemptDate,
      quiz_title: st.quizTitle,
      wrong_count: st.wrongCount,
      redemption_streak: st.streak,
      required_streak: 2,
      next_review_at: nextReviewMs ? new Date(nextReviewMs).toISOString() : null,
      is_due: isDue,
      due_label: st.streak === 0 ? 'Unresolved • Due Now' : (isDue ? '3d Check Due' : '3d Cooldown')
    });
  }
  mistakes.sort((a, b) => Number(b.is_due) - Number(a.is_due) || new Date(b.last_attempt_date) - new Date(a.last_attempt_date));
  return { mistakes, redeemed };
}

function computeStreakStats(attempts) {
  const todayStr = new Date().toISOString().slice(0, 10);
  const days = new Set(attempts.map(a => (a.date || '').slice(0, 10)).filter(Boolean));
  const questionsToday = attempts
    .filter(a => (a.date || '').slice(0, 10) === todayStr)
    .reduce((sum, a) => sum + (a.correct_count || 0) + (a.wrong_count || 0), 0);

  let streak = 0;
  const cursor = new Date();
  if (!days.has(todayStr)) {
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }
  while (days.has(cursor.toISOString().slice(0, 10))) {
    streak += 1;
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }
  return { streak_days: streak, questions_today: questionsToday };
}

// 1. PUBLIC APIS
app.get('/api/chapters', async (req, res) => {
  const allQuestions = await getMergedQuestions();
  const chapterStats = CHAPTER_CALENDAR.map(ch => {
    const qList = allQuestions.filter(q => chapterMatches(q, ch));
    const expectedCount = qList.filter(q => q.priority === 1).length;
    const totalTests = Math.ceil(qList.length / 25);
    return {
      ...ch,
      total_questions: qList.length,
      most_expected_count: expectedCount,
      total_tests: totalTests,
      questions_per_test: 25
    };
  });
  res.json({ success: true, chapters: chapterStats });
});

app.get('/api/quiz/daily', async (req, res) => {
  const allQuestions = await getMergedQuestions();
  const day = parseInt(req.query.day || '5');
  const subjectFilter = req.query.subject || 'All';
  const priorityOnly = req.query.priority === '1';
  const coveredChapters = CHAPTER_CALENDAR.filter(c => c.day_start <= day);

  const getSubjQuestions = (subj, limit) => {
    const subjChaps = coveredChapters.filter(c => c.subject === subj);
    let pool = allQuestions.filter(q => subjChaps.some(ch => chapterMatches(q, ch)));
    if (pool.length < limit) {
      pool = allQuestions.filter(q => q.subject === subj);
    }
    if (priorityOnly) {
      const p1Pool = pool.filter(q => q.priority === 1);
      if (p1Pool.length >= limit) pool = p1Pool;
    }
    return pickMixedQuestions(pool, limit);
  };

  let questions = [];
  if (['Chemistry', 'Physics', 'Maths'].includes(subjectFilter)) {
    questions = getSubjQuestions(subjectFilter, 15);
  } else {
    questions = [
      ...getSubjQuestions('Chemistry', 10),
      ...getSubjQuestions('Physics', 10),
      ...getSubjQuestions('Maths', 10)
    ];
  }

  const labelParts = [`Day ${day}`];
  if (subjectFilter !== 'All') labelParts.push(subjectFilter);
  if (priorityOnly) labelParts.push('P1');

  res.json({
    success: true,
    day: day,
    quiz_title: `Daily Practice - ${labelParts.join(' • ')} (${questions.length} Qs)`,
    duration_minutes: Math.max(15, questions.length),
    total_questions: questions.length,
    questions: questions
  });
});

app.get('/api/quiz/custom', async (req, res) => {
  const allQuestions = await getMergedQuestions();
  const subjectsParam = (req.query.subjects || 'Chemistry,Physics,Maths').split(',').map(s => s.trim()).filter(Boolean);
  const chaptersParam = (req.query.chapters || '').split(',').map(s => s.trim()).filter(Boolean);
  const priorityOnly = req.query.priority === '1';
  const count = Math.min(75, Math.max(5, parseInt(req.query.count || '20')));

  let pool = allQuestions.filter(q => subjectsParam.includes(q.subject));
  if (chaptersParam.length > 0) {
    const selectedChaps = CHAPTER_CALENDAR.filter(c => chaptersParam.includes(c.id));
    if (selectedChaps.length > 0) {
      pool = pool.filter(q => selectedChaps.some(ch => chapterMatches(q, ch)));
    }
  }
  if (priorityOnly) {
    const p1 = pool.filter(q => q.priority === 1);
    if (p1.length > 0) pool = p1;
  }

  const questions = pickMixedQuestions(pool, count);
  res.json({
    success: true,
    quiz_title: `Custom Drill (${subjectsParam.join('/')} • ${questions.length} Qs)`,
    duration_minutes: Math.max(10, Math.round(questions.length * 1.5)),
    total_questions: questions.length,
    questions
  });
});

app.get('/api/quiz/chapter', async (req, res) => {
  const allQuestions = await getMergedQuestions();
  const { chapter_id, subject, chapter, test_num } = req.query;
  const testNum = Math.max(1, parseInt(test_num || '1'));

  let chObj = null;
  if (chapter_id) {
    chObj = CHAPTER_CALENDAR.find(c => c.id === chapter_id);
  } else if (subject && chapter) {
    chObj = CHAPTER_CALENDAR.find(c => c.subject.toLowerCase() === subject.toLowerCase() && (c.plan_name.toLowerCase() === chapter.toLowerCase() || (CHAPTER_ALIASES[c.plan_name] || []).some(a => a.toLowerCase() === chapter.toLowerCase())));
  } else if (CHAPTER_CALENDAR.length > 0) {
    chObj = CHAPTER_CALENDAR[0];
  }

  if (!chObj) {
    return res.status(404).json({ success: false, error: 'Chapter not found' });
  }

  const pool = allQuestions.filter(q => chapterMatches(q, chObj));
  const fullSorted = [
    ...pool.filter(q => q.priority === 1 && hasChoices(q)),
    ...pool.filter(q => q.priority === 1 && !hasChoices(q)),
    ...pool.filter(q => q.priority !== 1 && hasChoices(q)),
    ...pool.filter(q => q.priority !== 1 && !hasChoices(q))
  ];
  const totalTests = Math.ceil(fullSorted.length / 25);

  const startIdx = (testNum - 1) * 25;
  const endIdx = startIdx + 25;
  const chosen = fullSorted.slice(startIdx, endIdx);

  const finalQuestions = chosen.map(q => ({
    ...q,
    is_most_expected: q.priority === 1
  }));

  res.json({
    success: true,
    chapter_info: chObj,
    test_num: testNum,
    total_tests: totalTests,
    quiz_title: `${chObj.subject}: ${chObj.plan_name} - Test ${testNum} (${finalQuestions.length} Qs)`,
    duration_minutes: 40,
    total_questions: finalQuestions.length,
    questions: finalQuestions
  });
});

app.get('/api/quiz/weekly', async (req, res) => {
  const allQuestions = await getMergedQuestions();
  const week = parseInt(req.query.week || '1');
  const dayLimit = week * 7;
  const coveredChapters = CHAPTER_CALENDAR.filter(c => c.day_start <= dayLimit);

  const getSubjQuestions = (subj) => {
    const subjChaps = coveredChapters.filter(c => c.subject === subj);
    let pool = allQuestions.filter(q => subjChaps.some(ch => chapterMatches(q, ch)));
    if (pool.length < 15) {
      pool = allQuestions.filter(q => q.subject === subj);
    }
    return pickMixedQuestions(pool, 15);
  };

  const questions = [
    ...getSubjQuestions('Chemistry'),
    ...getSubjQuestions('Physics'),
    ...getSubjQuestions('Maths')
  ];

  res.json({
    success: true,
    week: week,
    quiz_title: `Weekly Cumulative Test - Week ${week}`,
    duration_minutes: 60,
    total_questions: questions.length,
    questions: questions
  });
});

app.get('/api/quiz/full-mock', async (req, res) => {
  const allQuestions = await getMergedQuestions();
  const getSubjQuestions = (subj) => {
    const pool = allQuestions.filter(q => q.subject === subj);
    return pickMixedQuestions(pool, 25);
  };

  const questions = [
    ...getSubjQuestions('Chemistry'),
    ...getSubjQuestions('Physics'),
    ...getSubjQuestions('Maths')
  ];

  res.json({
    success: true,
    quiz_title: 'JEE (Main) 2027 Official NTA CBT Mock Test (75 Qs)',
    duration_minutes: 180,
    total_questions: questions.length,
    questions: questions
  });
});

app.get('/api/bookmarks', async (req, res) => {
  const [allQuestions, attempts, bookmarkMap] = await Promise.all([
    getMergedQuestions(),
    getAttempts(),
    getBookmarkMap()
  ]);
  const questionMap = new Map(allQuestions.map(q => [q.id, q]));

  const bookmarks = Object.values(bookmarkMap)
    .filter(entry => entry.bookmarked)
    .map(entry => ({
      ...entry,
      question: questionMap.get(entry.q_id) || entry.question || null
    }))
    .filter(entry => entry.question)
    .sort((a, b) => new Date(b.updated_at || 0) - new Date(a.updated_at || 0));

  const { mistakes: rawMistakes, redeemed } = getMistakesFromAttempts(attempts, questionMap);
  const mistakes = rawMistakes.map(m => ({
    ...m,
    meta: bookmarkMap[m.question.id] || { q_id: m.question.id, bookmarked: false, tag: '', note: '' }
  }));

  res.json({
    success: true,
    db_mode: useSupabase() ? 'supabase' : 'local',
    bookmarks,
    mistakes,
    due_count: mistakes.filter(m => m.is_due).length,
    redeemed_count: redeemed.length,
    redeemed: redeemed.slice(0, 20),
    tags: bookmarkMap
  });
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
  const { mode = 'all', tag = 'All', limit = '30' } = req.query;
  const maxQ = Math.min(75, Math.max(1, parseInt(limit) || 30));
  const [allQuestions, attempts, bookmarkMap] = await Promise.all([
    getMergedQuestions(),
    getAttempts(),
    getBookmarkMap()
  ]);
  const questionMap = new Map(allQuestions.map(q => [q.id, q]));

  const { mistakes: activeMistakes, redeemed } = getMistakesFromAttempts(attempts, questionMap);
  const byId = new Map();
  if (mode === 'due') {
    for (const m of activeMistakes) {
      if (m.is_due) byId.set(m.question.id, m.question);
    }
  }
  if (mode === 'all' || mode === 'mistakes') {
    for (const m of activeMistakes) {
      byId.set(m.question.id, m.question);
    }
  }
  if (mode === 'all' || mode === 'bookmarked') {
    for (const entry of Object.values(bookmarkMap)) {
      if (!entry.bookmarked) continue;
      const q = questionMap.get(entry.q_id);
      if (q) byId.set(q.id, q);
    }
  }

  let questions = Array.from(byId.values());
  if (tag && tag !== 'All') {
    questions = questions.filter(q => (bookmarkMap[q.id]?.tag || '') === tag);
  }
  const subjOrder = { Chemistry: 1, Physics: 2, Maths: 3 };
  questions = questions
    .slice(0, maxQ)
    .sort((a, b) => (subjOrder[a.subject] || 9) - (subjOrder[b.subject] || 9));

  res.json({
    success: true,
    quiz_title: mode === 'due'
      ? `Spaced-Repetition Due Queue (${questions.length} Qs)`
      : `Mistake & Bookmark Reattempt (${questions.length} Qs)`,
    duration_minutes: Math.max(10, Math.ceil(questions.length * 1.5)),
    total_questions: questions.length,
    due_count: activeMistakes.filter(m => m.is_due).length,
    redeemed_count: redeemed.length,
    questions
  });
});

app.post('/api/submit-test', async (req, res) => {
  const { quiz_title, user_answers, questions, time_spent_seconds, question_times } = req.body;

  if (!questions || !Array.isArray(questions)) {
    return res.status(400).json({ success: false, error: 'Questions array is required' });
  }

  const appConfig = await getAppConfig();
  const wrongDelta = appConfig.negative_marking === false ? 0 : -1;

  let totalCorrect = 0;
  let totalWrong = 0;
  let totalUnattempted = 0;
  let score = 0;

  const subjectBreakdown = {
    Chemistry: { correct: 0, wrong: 0, unattempted: 0, score: 0, total: 0 },
    Physics: { correct: 0, wrong: 0, unattempted: 0, score: 0, total: 0 },
    Maths: { correct: 0, wrong: 0, unattempted: 0, score: 0, total: 0 }
  };

  const chapterBreakdown = {};

  const reviewedQuestions = questions.map(q => {
    const subj = q.subject || 'General';
    const ch = q.chapter || 'Uncategorized';
    const userAns = (user_answers && user_answers[q.id]) ? user_answers[q.id] : null;
    const correctAns = q.correct_ans || '';

    if (!subjectBreakdown[subj]) {
      subjectBreakdown[subj] = { correct: 0, wrong: 0, unattempted: 0, score: 0, total: 0 };
    }
    if (!chapterBreakdown[ch]) {
      chapterBreakdown[ch] = { correct: 0, wrong: 0, unattempted: 0, ungraded: 0, total: 0 };
    }

    subjectBreakdown[subj].total += 1;
    chapterBreakdown[ch].total += 1;

    let status = 'unattempted';
    let qScore = 0;

    if (!userAns) {
      status = 'unattempted';
      totalUnattempted += 1;
      subjectBreakdown[subj].unattempted += 1;
      chapterBreakdown[ch].unattempted += 1;
    } else if (!correctAns.trim()) {
      status = 'ungraded';
      chapterBreakdown[ch].ungraded += 1;
    } else if (answersMatch(userAns, correctAns)) {
      status = 'correct';
      totalCorrect += 1;
      qScore = 4;
      score += 4;
      subjectBreakdown[subj].correct += 1;
      subjectBreakdown[subj].score += 4;
      chapterBreakdown[ch].correct += 1;
    } else {
      status = 'wrong';
      totalWrong += 1;
      qScore = wrongDelta;
      score += wrongDelta;
      subjectBreakdown[subj].wrong += 1;
      subjectBreakdown[subj].score += wrongDelta;
      chapterBreakdown[ch].wrong += 1;
    }

    return {
      id: q.id,
      q_text: q.q_text,
      images: q.images || [],
      options: q.options,
      correct_ans: q.correct_ans,
      user_ans: userAns,
      status: status,
      score: qScore,
      explanation: q.explanation,
      subject: subj,
      chapter: ch,
      plan_chapter: CHAPTER_TO_PLAN[`${subj}::${ch}`] || CHAPTER_TO_PLAN[ch] || ch,
      time_spent_seconds: (question_times && question_times[q.id]) ? question_times[q.id] : 0,
      url: q.url || '',
      paper_info: q.paper_info
    };
  });

  const accuracy = (totalCorrect + totalWrong > 0)
    ? Math.round((totalCorrect / (totalCorrect + totalWrong)) * 100)
    : 0;

  const weakChapters = Object.keys(chapterBreakdown).filter(ch => {
    const c = chapterBreakdown[ch];
    const gradable = c.total - (c.ungraded || 0);
    return c.wrong > c.correct || (gradable >= 2 && c.correct === 0 && c.wrong > 0);
  });

  const maxMarks = questions.length * 4;
  const pctBand = estimateJeePercentile(score, maxMarks);
  const attemptData = {
    id: 'att_' + Date.now(),
    date: new Date().toISOString(),
    quiz_title: quiz_title || 'Quiz Attempt',
    total_questions: questions.length,
    time_spent_seconds: time_spent_seconds || 0,
    score: score,
    max_marks: maxMarks,
    normalized_300: pctBand.normalized_300,
    estimated_percentile: pctBand.estimated_percentile,
    target_score: appConfig.target_score,
    negative_marking: appConfig.negative_marking !== false,
    accuracy_percent: accuracy,
    correct_count: totalCorrect,
    wrong_count: totalWrong,
    unattempted_count: totalUnattempted,
    subject_breakdown: subjectBreakdown,
    weak_chapters: weakChapters,
    details: reviewedQuestions
  };

  await saveAttempt(attemptData);

  res.json({
    success: true,
    db_mode: useSupabase() ? 'supabase' : 'local',
    result: attemptData
  });
});

app.get('/api/analytics', async (req, res) => {
  const [attempts, bookmarkMap, appConfig] = await Promise.all([getAttempts(), getBookmarkMap(), getAppConfig()]);
  
  let totalTests = attempts.length;
  let totalQuestionsSolved = 0;
  let totalCorrect = 0;
  let totalScore = 0;
  
  const weakChapterCounts = {};
  const subjectTotals = {
    Chemistry: { correct: 0, wrong: 0, score: 0, total: 0 },
    Physics: { correct: 0, wrong: 0, score: 0, total: 0 },
    Maths: { correct: 0, wrong: 0, score: 0, total: 0 }
  };

  const scoreTrend = [];
  attempts.forEach(att => {
    totalQuestionsSolved += att.total_questions;
    totalCorrect += att.correct_count;
    totalScore += att.score;
    const est = estimateJeePercentile(att.score, att.max_marks || (att.total_questions * 4));
    if (scoreTrend.length < 10) {
      scoreTrend.push({
        id: att.id,
        date: att.date,
        quiz_title: att.quiz_title,
        score: att.score,
        max_marks: att.max_marks || (att.total_questions * 4),
        normalized_300: att.normalized_300 ?? est.normalized_300,
        estimated_percentile: att.estimated_percentile ?? est.estimated_percentile,
        accuracy_percent: att.accuracy_percent || 0
      });
    }
    if (att.weak_chapters) {
      att.weak_chapters.forEach(ch => {
        weakChapterCounts[ch] = (weakChapterCounts[ch] || 0) + 1;
      });
    }
    if (att.subject_breakdown) {
      Object.entries(att.subject_breakdown).forEach(([subj, s]) => {
        if (!subjectTotals[subj]) subjectTotals[subj] = { correct: 0, wrong: 0, score: 0, total: 0 };
        subjectTotals[subj].correct += s.correct || 0;
        subjectTotals[subj].wrong += s.wrong || 0;
        subjectTotals[subj].score += s.score || 0;
        subjectTotals[subj].total += s.total || 0;
      });
    }
  });

  const errorTagCounts = { K: 0, S: 0, A: 0, T: 0 };
  Object.values(bookmarkMap).forEach(b => {
    if (b.tag && errorTagCounts[b.tag] !== undefined) errorTagCounts[b.tag] += 1;
  });

  const avgAccuracy = totalQuestionsSolved > 0
    ? Math.round((totalCorrect / totalQuestionsSolved) * 100)
    : 0;
  const { streak_days, questions_today } = computeStreakStats(attempts);
  const avgNorm300 = scoreTrend.length > 0
    ? Math.round(scoreTrend.reduce((s, t) => s + t.normalized_300, 0) / scoreTrend.length)
    : 0;
  const bestNorm300 = scoreTrend.length > 0
    ? Math.max(...scoreTrend.map(t => t.normalized_300))
    : 0;
  const projected = scoreTrend.length > 0 ? estimateJeePercentile(avgNorm300, 300) : { normalized_300: 0, estimated_percentile: 0 };

  res.json({
    success: true,
    db_mode: useSupabase() ? 'supabase' : 'local',
    stats: {
      total_tests_taken: totalTests,
      total_questions_attempted: totalQuestionsSolved,
      avg_accuracy_percent: avgAccuracy,
      weak_chapters: weakChapterCounts,
      streak_days,
      questions_today,
      error_tag_counts: errorTagCounts,
      subject_totals: subjectTotals,
      avg_normalized_300: avgNorm300,
      best_normalized_300: bestNorm300,
      projected_percentile: projected.estimated_percentile,
      target_score: appConfig.target_score,
      target_percentile: appConfig.target_percentile,
      exam_date: appConfig.exam_date
    },
    score_trend: scoreTrend,
    attempt_ids: attempts.map(a => a.id),
    recent_attempts: attempts.slice(0, 10)
  });
});

// 2. PROGRESS TRACKER API
app.get('/api/progress', async (req, res) => {
  const attempts = await getAttempts();
  
  // Chapter performance map
  const chapterStatsMap = {};
  CHAPTER_CALENDAR.forEach(c => {
    chapterStatsMap[c.plan_name] = { total_attempted: 0, correct: 0, wrong: 0 };
  });

  attempts.forEach(att => {
    if (att.details) {
      att.details.forEach(d => {
        const ch = CHAPTER_TO_PLAN[`${d.subject}::${d.chapter}`] || CHAPTER_TO_PLAN[d.chapter] || d.chapter;
        if (chapterStatsMap[ch]) {
          if (d.status === 'correct') {
            chapterStatsMap[ch].total_attempted += 1;
            chapterStatsMap[ch].correct += 1;
          } else if (d.status === 'wrong') {
            chapterStatsMap[ch].total_attempted += 1;
            chapterStatsMap[ch].wrong += 1;
          }
        }
      });
    }
  });

  const chapterMatrix = CHAPTER_CALENDAR.map(ch => {
    const stat = chapterStatsMap[ch.plan_name] || { total_attempted: 0, correct: 0, wrong: 0 };
    const accuracy = stat.total_attempted > 0 ? Math.round((stat.correct / stat.total_attempted) * 100) : 0;
    
    let status = 'Pending';
    if (stat.total_attempted >= 10 && accuracy >= 75) {
      status = 'Mastered';
    } else if (stat.total_attempted > 0) {
      status = 'Practicing';
    }

    return {
      ...ch,
      attempted: stat.total_attempted,
      correct: stat.correct,
      accuracy: accuracy,
      status: status
    };
  });

  const masteredCount = chapterMatrix.filter(c => c.status === 'Mastered').length;
  const practicingCount = chapterMatrix.filter(c => c.status === 'Practicing').length;

  res.json({
    success: true,
    total_chapters: CHAPTER_CALENDAR.length,
    mastered_count: masteredCount,
    practicing_count: practicingCount,
    pending_count: CHAPTER_CALENDAR.length - (masteredCount + practicingCount),
    progress_percentage: Math.round(((masteredCount + practicingCount * 0.5) / CHAPTER_CALENDAR.length) * 100),
    attempt_ids: attempts.map(a => a.id),
    matrix: chapterMatrix
  });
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
