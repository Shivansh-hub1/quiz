require('dotenv').config({ quiet: true });
const express = require('express');
const cors = require('cors');
const crypto = require('crypto');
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

const SB_BUCKET = 'quiz-db';
const cleanEnv = (v) => String(v || '').trim().replace(/^['"]|['"]$/g, '');
const getSbUrl = () => {
  const raw = cleanEnv(process.env.SUPABASE_URL).replace(/\/+$/, '');
  if (!raw) return '';
  try {
    const u = new URL(raw);
    if (u.pathname && u.pathname !== '/') return u.origin;
    return raw;
  } catch {
    return raw.replace(/\/(auth|storage|rest)\/v1.*$/i, '').replace(/\/+$/, '');
  }
};
const getSbSecret = () => cleanEnv(process.env.SUPABASE_SECRET_KEY);
const getSbPubKey = () => cleanEnv(process.env.SUPABASE_PUBLISHABLE_KEY) || getSbSecret();
const getSbJwksUrl = () => {
  const explicit = cleanEnv(process.env.SUPABASE_JWKS_URL);
  if (/^https?:\/\/.+/i.test(explicit)) return explicit;
  return getSbUrl() ? `${getSbUrl()}/auth/v1/.well-known/jwks.json` : '';
};
const useSupabase = () => Boolean(getSbUrl() && getSbSecret() && process.env.DISABLE_REMOTE_DB !== '1');
const useRemoteAuth = () => Boolean(getSbUrl() && (getSbPubKey() || getSbSecret()));

async function parseJsonSafe(res) {
  try {
    const text = await res.text();
    return text ? JSON.parse(text) : {};
  } catch {
    return {};
  }
}

let sbBucketPromise = null;
async function sbEnsureBucket() {
  if (!useSupabase()) return false;
  if (!sbBucketPromise) {
    sbBucketPromise = fetch(`${getSbUrl()}/storage/v1/bucket`, {
      method: 'POST',
      headers: {
        apikey: getSbSecret(),
        Authorization: `Bearer ${getSbSecret()}`,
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
    const res = await fetch(`${getSbUrl()}/storage/v1/object/${SB_BUCKET}/${key}?t=${Date.now()}`, {
      headers: {
        apikey: getSbSecret(),
        Authorization: `Bearer ${getSbSecret()}`,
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
    const res = await fetch(`${getSbUrl()}/storage/v1/object/${SB_BUCKET}/${key}`, {
      method: 'POST',
      headers: {
        apikey: getSbSecret(),
        Authorization: `Bearer ${getSbSecret()}`,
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

const jwksCache = new Map();
async function getJwkByKid(jwksUrl, kid, forceRefresh = false) {
  let keys = !forceRefresh ? jwksCache.get(jwksUrl) : null;
  if (!keys) {
    const res = await fetch(jwksUrl);
    if (!res.ok) return null;
    const data = await res.json();
    keys = Array.isArray(data?.keys) ? data.keys : [];
    jwksCache.set(jwksUrl, keys);
  }
  const match = (kid && keys.find(k => k.kid === kid)) || (!kid && keys[0]) || null;
  if (!match && !forceRefresh) return getJwkByKid(jwksUrl, kid, true);
  return match;
}

const tokenVerifyCache = new Map();
async function verifyViaSupabaseUserApi(token, expSec) {
  if (!useRemoteAuth()) return null;
  const cacheKey = crypto.createHash('sha256').update(token).digest('hex');
  const cached = tokenVerifyCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) return cached.user;
  try {
    const res = await fetch(`${getSbUrl()}/auth/v1/user`, {
      headers: { apikey: getSbPubKey(), Authorization: `Bearer ${token}` }
    });
    if (!res.ok) return null;
    const u = formatAuthUser(await parseJsonSafe(res));
    if (!u) return null;
    const expMs = typeof expSec === 'number' ? expSec * 1000 : Date.now() + 60000;
    tokenVerifyCache.set(cacheKey, { user: u, expiresAt: Math.min(expMs, Date.now() + 60000) });
    return u;
  } catch {
    return null;
  }
}

async function verifySupabaseJwt(token) {
  const parts = String(token || '').split('.');
  if (parts.length !== 3) return null;
  let header = null;
  let payload = null;
  try {
    header = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
    payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
  } catch {
    return null;
  }
  if (typeof payload?.sub !== 'string' || !/^[a-zA-Z0-9_-]{4,64}$/.test(payload.sub)) return null;
  if (typeof payload?.exp === 'number' && payload.exp * 1000 <= Date.now()) return null;

  try {
    if (['ES256', 'RS256'].includes(header?.alg)) {
      const jwksUrl = getSbJwksUrl();
      const jwk = jwksUrl ? await getJwkByKid(jwksUrl, header.kid) : null;
      if (jwk) {
        const pubKey = crypto.createPublicKey({ key: jwk, format: 'jwk' });
        const signingInput = Buffer.from(`${parts[0]}.${parts[1]}`);
        const sigBuf = Buffer.from(parts[2], 'base64url');
        const verifyTarget = header.alg === 'ES256' ? { key: pubKey, dsaEncoding: 'ieee-p1363' } : pubKey;
        if (crypto.verify('sha256', signingInput, verifyTarget, sigBuf)) {
          const email = payload.email || '';
          const name = payload.user_metadata?.name || (email ? email.split('@')[0] : 'Student');
          return { id: payload.sub, email, name };
        }
      }
    }
  } catch {}
  return verifyViaSupabaseUserApi(token, payload?.exp);
}

async function resolveOptionalAuth(req, res, next) {
  const authHeader = String(req.headers.authorization || '');
  if (!authHeader.startsWith('Bearer ')) {
    req.authUser = null;
    return next();
  }
  const token = authHeader.slice(7).trim();
  const user = await verifySupabaseJwt(token);
  if (!user) {
    return res.status(401).json({ success: false, auth_expired: true, error: 'Session expired or invalid. Please sign in again.' });
  }
  req.authUser = user;
  next();
}

function formatAuthUser(u) {
  if (!u?.id) return null;
  const email = u.email || '';
  const name = u.user_metadata?.name || u.name || (email ? email.split('@')[0] : 'Student');
  return { id: u.id, email, name };
}

function formatSessionResponse(data) {
  return {
    user: formatAuthUser(data.user),
    session: {
      access_token: data.access_token,
      refresh_token: data.refresh_token,
      expires_at: data.expires_at || (Date.now() / 1000 + (data.expires_in || 3600))
    }
  };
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

function scopePaths(userId, kind) {
  const safeId = userId && /^[a-zA-Z0-9_-]{4,64}$/.test(userId) ? userId : null;
  if (!safeId) {
    return kind === 'attempts'
      ? { sbKey: 'attempts.json', primary: attemptsPath, fallback: tmpAttemptsPath, memKey: 'guest' }
      : { sbKey: 'bookmarks.json', primary: bookmarksPath, fallback: tmpBookmarksPath, memKey: 'guest' };
  }
  const dir = path.join(__dirname, 'users');
  const tmpDir = path.join(os.tmpdir(), 'ff_users');
  return {
    sbKey: `users/${safeId}/${kind}.json`,
    primary: path.join(dir, `${safeId}-${kind}.json`),
    fallback: path.join(tmpDir, `${safeId}-${kind}.json`),
    memKey: safeId
  };
}

function writeJsonSafeScoped(primaryPath, fallbackPath, data) {
  const targetDir = path.dirname(Boolean(process.env.VERCEL) ? fallbackPath : primaryPath);
  try { fs.mkdirSync(targetDir, { recursive: true }); } catch {}
  try {
    writeJsonSafe(primaryPath, fallbackPath, data);
  } catch (e) {
    fs.mkdirSync(path.dirname(fallbackPath), { recursive: true });
    writeJsonSafe(fallbackPath, fallbackPath, data);
  }
}

const attemptsByUser = new Map();
async function getAttempts(userId = null) {
  const { sbKey, primary, fallback, memKey } = scopePaths(userId, 'attempts');
  const remote = await sbReadJson(sbKey, []);
  if (Array.isArray(remote)) {
    attemptsByUser.set(memKey, remote);
    return remote;
  }
  const local = readJsonLocal(primary, fallback, null);
  if (Array.isArray(local)) {
    attemptsByUser.set(memKey, local);
    return local;
  }
  return attemptsByUser.has(memKey) ? [...attemptsByUser.get(memKey)] : [];
}

async function saveAttemptsList(next, userId = null) {
  const { sbKey, primary, fallback, memKey } = scopePaths(userId, 'attempts');
  attemptsByUser.set(memKey, next);
  await sbWriteJson(sbKey, next);
  if (!useSupabase() || !process.env.VERCEL) {
    writeJsonSafeScoped(primary, fallback, next);
  }
}

async function saveAttempt(attempt, userId = null) {
  const attempts = await getAttempts(userId);
  const existing = attempts.find(a => a.id === attempt.id);
  if (existing) return { result: existing, deduplicated: true };
  const next = [attempt, ...attempts];
  await saveAttemptsList(next, userId);
  return { result: attempt, deduplicated: false };
}

const bookmarksByUser = new Map();
async function getBookmarkMap(userId = null) {
  const { sbKey, primary, fallback, memKey } = scopePaths(userId, 'bookmarks');
  const remote = await sbReadJson(sbKey, {});
  if (remote && typeof remote === 'object' && !Array.isArray(remote)) {
    bookmarksByUser.set(memKey, remote);
    return remote;
  }
  const local = readJsonLocal(primary, fallback, null);
  if (local && typeof local === 'object' && !Array.isArray(local)) {
    bookmarksByUser.set(memKey, local);
    return local;
  }
  return bookmarksByUser.has(memKey) ? { ...bookmarksByUser.get(memKey) } : {};
}

async function saveBookmarkMap(map, userId = null) {
  const { sbKey, primary, fallback, memKey } = scopePaths(userId, 'bookmarks');
  bookmarksByUser.set(memKey, map);
  await sbWriteJson(sbKey, map);
  if (!useSupabase() || !process.env.VERCEL) {
    writeJsonSafeScoped(primary, fallback, map);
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

// 0. AUTHENTICATION & ACCOUNT SYNC APIS
app.use('/api', resolveOptionalAuth);

app.post('/api/auth/signup', async (req, res) => {
  if (!useRemoteAuth()) {
    return res.status(503).json({ success: false, error: 'Supabase Auth is not configured on this server.' });
  }
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');
  const name = String(req.body?.name || '').trim() || email.split('@')[0] || 'Student';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ success: false, error: 'Valid email is required.' });
  }
  if (password.length < 6) {
    return res.status(400).json({ success: false, error: 'Password must be at least 6 characters.' });
  }

  try {
    if (getSbSecret()) {
      const createRes = await fetch(`${getSbUrl()}/auth/v1/admin/users`, {
        method: 'POST',
        headers: {
          apikey: getSbSecret(),
          Authorization: `Bearer ${getSbSecret()}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ email, password, email_confirm: true, user_metadata: { name } })
      });
      if (createRes.ok) {
        const loginRes = await fetch(`${getSbUrl()}/auth/v1/token?grant_type=password`, {
          method: 'POST',
          headers: { apikey: getSbPubKey(), 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password })
        });
        const loginData = await parseJsonSafe(loginRes);
        if (!loginRes.ok || !loginData?.access_token) {
          return res.status(loginRes.status || 400).json({ success: false, error: loginData?.error_description || loginData?.msg || 'Signup succeeded but login failed.' });
        }
        return res.json({ success: true, ...formatSessionResponse(loginData) });
      }
      const errBody = await parseJsonSafe(createRes);
      const msg = errBody?.msg || errBody?.message || errBody?.error_description || '';
      if (/already|exists|registered/i.test(msg) || createRes.status === 409 || createRes.status === 422) {
        return res.status(/already|exists|registered/i.test(msg) ? 409 : createRes.status).json({
          success: false,
          error: msg || 'Account already exists or invalid credentials.'
        });
      }
      // Fall through to standard /auth/v1/signup if admin endpoint is restricted/unavailable
    }

    const signRes = await fetch(`${getSbUrl()}/auth/v1/signup`, {
      method: 'POST',
      headers: { apikey: getSbPubKey(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, data: { name } })
    });
    const signData = await parseJsonSafe(signRes);
    if (!signRes.ok) {
      return res.status(signRes.status).json({ success: false, error: signData?.msg || signData?.error_description || signData?.message || 'Signup failed.' });
    }
    if (!signData.access_token) {
      return res.status(202).json({ success: true, confirmation_required: true, message: 'Check your email to confirm your account, then sign in.' });
    }
    return res.json({ success: true, ...formatSessionResponse(signData) });
  } catch (e) {
    return res.status(502).json({ success: false, error: 'Unable to reach Supabase Auth.' });
  }
});

app.post('/api/auth/login', async (req, res) => {
  if (!useRemoteAuth()) {
    return res.status(503).json({ success: false, error: 'Supabase Auth is not configured on this server.' });
  }
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');
  if (!email || !password) {
    return res.status(400).json({ success: false, error: 'Email and password are required.' });
  }
  try {
    const loginRes = await fetch(`${getSbUrl()}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: { apikey: getSbPubKey(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password })
    });
    const data = await parseJsonSafe(loginRes);
    if (!loginRes.ok || !data?.access_token) {
      return res.status(loginRes.status >= 400 && loginRes.status < 500 ? 401 : 502).json({
        success: false,
        error: data?.error_description || data?.msg || data?.message || 'Invalid email or password.'
      });
    }
    return res.json({ success: true, ...formatSessionResponse(data) });
  } catch {
    return res.status(502).json({ success: false, error: 'Unable to reach Supabase Auth.' });
  }
});

app.post('/api/auth/refresh', async (req, res) => {
  if (!useRemoteAuth()) {
    return res.status(503).json({ success: false, error: 'Supabase Auth is not configured.' });
  }
  const refreshToken = String(req.body?.refresh_token || '').trim();
  if (!refreshToken) {
    return res.status(400).json({ success: false, error: 'refresh_token is required.' });
  }
  try {
    const r = await fetch(`${getSbUrl()}/auth/v1/token?grant_type=refresh_token`, {
      method: 'POST',
      headers: { apikey: getSbPubKey(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: refreshToken })
    });
    const data = await parseJsonSafe(r);
    if (!r.ok || !data?.access_token) {
      return res.status(r.status >= 400 && r.status < 500 ? 401 : 502).json({
        success: false,
        error: data?.error_description || data?.msg || 'Refresh token invalid.'
      });
    }
    return res.json({ success: true, ...formatSessionResponse(data) });
  } catch {
    return res.status(502).json({ success: false, error: 'Unable to refresh session.' });
  }
});

app.get('/api/auth/me', (req, res) => {
  if (!req.authUser) {
    return res.status(401).json({ success: false, error: 'Not signed in' });
  }
  return res.json({ success: true, user: req.authUser });
});

app.post('/api/auth/sync-bulk', async (req, res) => {
  if (!req.authUser) {
    return res.status(401).json({ success: false, error: 'Sign in required to sync account progress.' });
  }
  const userId = req.authUser.id;
  const incomingAttempts = Array.isArray(req.body?.attempts) ? req.body.attempts : [];
  const incomingBookmarks = req.body?.bookmarks && typeof req.body.bookmarks === 'object' ? req.body.bookmarks : {};
  const mergedGuestAttIds = new Set(Array.isArray(req.body?.merged_guest_attempt_ids) ? req.body.merged_guest_attempt_ids : []);
  const mergedGuestBmIds = Array.isArray(req.body?.merged_guest_bookmark_ids) ? req.body.merged_guest_bookmark_ids : [];

  const [existingAttempts, existingBookmarks] = await Promise.all([
    getAttempts(userId),
    getBookmarkMap(userId)
  ]);

  const byId = new Map();
  for (const a of existingAttempts) {
    if (a?.id) byId.set(a.id, a);
  }
  for (const a of incomingAttempts) {
    if (a?.id && !byId.has(a.id)) byId.set(a.id, a);
  }
  const mergedAttempts = Array.from(byId.values()).sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0));

  const mergedBookmarks = { ...existingBookmarks };
  for (const [qId, entry] of Object.entries(incomingBookmarks)) {
    if (!entry || typeof entry !== 'object') continue;
    const prev = mergedBookmarks[qId];
    const prevTs = prev?.updated_at ? new Date(prev.updated_at).getTime() : 0;
    const nextTs = entry.updated_at ? new Date(entry.updated_at).getTime() : 1;
    if (!prev || nextTs >= prevTs) {
      mergedBookmarks[qId] = { ...entry, q_id: qId };
    }
  }

  await Promise.all([
    saveAttemptsList(mergedAttempts, userId),
    saveBookmarkMap(mergedBookmarks, userId)
  ]);

  if (mergedGuestAttIds.size > 0 || mergedGuestBmIds.length > 0) {
    const [guestAttempts, guestBm] = await Promise.all([getAttempts(null), getBookmarkMap(null)]);
    const nextGuestAttempts = guestAttempts.filter(a => !mergedGuestAttIds.has(a.id));
    const nextGuestBm = { ...guestBm };
    mergedGuestBmIds.forEach(id => { delete nextGuestBm[id]; });
    await Promise.all([
      nextGuestAttempts.length !== guestAttempts.length ? saveAttemptsList(nextGuestAttempts, null) : Promise.resolve(),
      mergedGuestBmIds.length > 0 ? saveBookmarkMap(nextGuestBm, null) : Promise.resolve()
    ]);
  }

  return res.json({
    success: true,
    db_mode: useSupabase() ? 'supabase' : 'local',
    user: req.authUser,
    synced_attempts: mergedAttempts.length,
    attempts: mergedAttempts,
    bookmarks: mergedBookmarks
  });
});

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
  const userId = req.authUser?.id || null;
  const [allQuestions, attempts, bookmarkMap] = await Promise.all([
    getMergedQuestions(),
    getAttempts(userId),
    getBookmarkMap(userId)
  ]);
  res.json(buildVaultData(allQuestions, attempts, bookmarkMap, useSupabase() ? 'supabase' : 'local'));
});

app.post('/api/bookmarks', async (req, res) => {
  const userId = req.authUser?.id || null;
  const { question_id, bookmarked, tag, note } = req.body || {};
  if (!question_id) {
    return res.status(400).json({ success: false, error: 'question_id is required' });
  }
  const bookmarkMap = await getBookmarkMap(userId);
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

  await saveBookmarkMap(bookmarkMap, userId);
  res.json({ success: true, entry: bookmarkMap[question_id] || null, db_mode: useSupabase() ? 'supabase' : 'local' });
});

app.get('/api/quiz/mistakes', async (req, res) => {
  const userId = req.authUser?.id || null;
  const [allQuestions, attempts, bookmarkMap] = await Promise.all([
    getMergedQuestions(),
    getAttempts(userId),
    getBookmarkMap(userId)
  ]);
  res.json(buildMistakesQuiz(allQuestions, attempts, bookmarkMap, req.query));
});

app.post('/api/submit-test', async (req, res) => {
  const userId = req.authUser?.id || null;
  const body = req.body || {};
  if (!body.questions || !Array.isArray(body.questions)) {
    return res.status(400).json({ success: false, error: 'Questions array is required' });
  }
  const appConfig = await getAppConfig();
  const attemptData = gradeQuizSubmission(body, appConfig);
  const saved = await saveAttempt(attemptData, userId);
  res.json({
    success: true,
    deduplicated: saved.deduplicated,
    user_id: userId,
    db_mode: useSupabase() ? 'supabase' : 'local',
    result: saved.result
  });
});

app.get('/api/analytics', async (req, res) => {
  const userId = req.authUser?.id || null;
  const [attempts, bookmarkMap, appConfig] = await Promise.all([getAttempts(userId), getBookmarkMap(userId), getAppConfig()]);
  res.json(buildAnalyticsData(attempts, bookmarkMap, appConfig, useSupabase() ? 'supabase' : 'local'));
});

// 2. PROGRESS TRACKER API
app.get('/api/progress', async (req, res) => {
  const userId = req.authUser?.id || null;
  const attempts = await getAttempts(userId);
  res.json(buildProgressData(attempts));
});

// 2B. REMOTE APP CONFIG & PUSH UPDATES API
app.get('/api/app-config', async (req, res) => {
  const cfg = await getAppConfig();
  res.json({
    success: true,
    db_mode: useSupabase() ? 'supabase' : 'local',
    auth_enabled: useRemoteAuth(),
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
    auth_enabled: useRemoteAuth(),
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
  const userId = req.authUser?.id || null;
  const [allQuestions, attempts, bookmarkMap] = await Promise.all([
    getMergedQuestions(),
    getAttempts(userId),
    getBookmarkMap(userId)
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
  const userId = req.authUser?.id || null;
  await saveAttemptsList([], userId);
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
