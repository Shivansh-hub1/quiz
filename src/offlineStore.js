import quizEngine from '../shared/quizEngine';

const {
  DEFAULT_APP_CONFIG,
  buildChaptersSummary,
  buildDailyQuiz,
  buildCustomQuiz,
  buildChapterQuiz,
  buildWeeklyQuiz,
  buildFullMockQuiz,
  buildVaultData,
  buildMistakesQuiz,
  buildRetryUnattemptedWrongQuiz,
  gradeQuizSubmission,
  buildAnalyticsData,
  buildProgressData
} = quizEngine;

const BANK_CACHE_NAME = 'focusflow-bank-v1';
const BANK_URL = '/offline-bank.json';
const CACHE_CONFIG_KEY = 'ff_cached_config_v1';
const AUTH_SESSION_KEY = 'ff_auth_session_v1';

let memoryBank = null;
let refreshPromise = null;

function readStorageJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeStorageJson(key, val) {
  try {
    localStorage.setItem(key, JSON.stringify(val));
  } catch {}
}

export function getAuthSession() {
  const s = readStorageJson(AUTH_SESSION_KEY, null);
  return s?.user?.id && s?.access_token ? s : null;
}

export function saveAuthSession(sessionPayload) {
  if (!sessionPayload?.user?.id || !sessionPayload?.session?.access_token) return null;
  const saved = {
    user: sessionPayload.user,
    access_token: sessionPayload.session.access_token,
    refresh_token: sessionPayload.session.refresh_token || '',
    expires_at: sessionPayload.session.expires_at || 0
  };
  writeStorageJson(AUTH_SESSION_KEY, saved);
  return saved;
}

export function clearAuthSession() {
  try { localStorage.removeItem(AUTH_SESSION_KEY); } catch {}
}

export function getStorageScope() {
  return getAuthSession()?.user?.id || 'guest';
}

const attemptsKey = (scope = getStorageScope()) => (scope === 'guest' ? 'ff_jee_attempts_v1' : `ff_jee_attempts_u_${scope}`);
const bookmarksKey = (scope = getStorageScope()) => (scope === 'guest' ? 'ff_offline_bookmarks_v1' : `ff_offline_bookmarks_u_${scope}`);
const pendingSyncKey = (scope = getStorageScope()) => (scope === 'guest' ? 'ff_pending_sync_v1' : `ff_pending_sync_u_${scope}`);

export async function loadOfflineBank(forceRefresh = false) {
  if (memoryBank && !forceRefresh) return memoryBank;

  if (!forceRefresh && typeof caches !== 'undefined') {
    try {
      const cache = await caches.open(BANK_CACHE_NAME);
      const hit = await cache.match(BANK_URL);
      if (hit && hit.ok) {
        const list = await hit.json();
        if (Array.isArray(list) && list.length > 0) {
          memoryBank = list;
          return list;
        }
      }
    } catch {}
  }

  const res = await fetch(BANK_URL);
  if (!res.ok) throw new Error(`Failed to load offline bank (${res.status})`);
  const clone = res.clone();
  const data = await res.json();
  const questions = Array.isArray(data) ? data : (data.questions || []);
  memoryBank = questions;

  if (typeof caches !== 'undefined') {
    try {
      const cache = await caches.open(BANK_CACHE_NAME);
      await cache.put(BANK_URL, clone);
    } catch {}
  }
  return questions;
}

export function getCachedAttempts(scope = getStorageScope()) {
  const arr = readStorageJson(attemptsKey(scope), []);
  return Array.isArray(arr) ? arr : [];
}

export function saveCachedAttempt(attempt, scope = getStorageScope()) {
  const existing = getCachedAttempts(scope).filter((a) => a.id !== attempt.id);
  writeStorageJson(attemptsKey(scope), [attempt, ...existing].slice(0, 60));
}

export function setCachedAttempts(attempts, scope = getStorageScope()) {
  writeStorageJson(attemptsKey(scope), Array.isArray(attempts) ? attempts.slice(0, 60) : []);
}

export function getCachedBookmarkMap(scope = getStorageScope()) {
  const obj = readStorageJson(bookmarksKey(scope), {});
  return obj && typeof obj === 'object' && !Array.isArray(obj) ? obj : {};
}

export function cacheBookmarkMap(map, scope = getStorageScope()) {
  if (map && typeof map === 'object') writeStorageJson(bookmarksKey(scope), map);
}

export function saveCachedBookmarkPatch(qId, patch, scope = getStorageScope()) {
  const map = { ...getCachedBookmarkMap(scope) };
  const prev = map[qId] || { q_id: qId, bookmarked: false, tag: '', note: '' };
  const next = {
    q_id: qId,
    bookmarked: typeof patch.bookmarked === 'boolean' ? patch.bookmarked : prev.bookmarked,
    tag: typeof patch.tag === 'string' ? patch.tag : prev.tag,
    note: typeof patch.note === 'string' ? patch.note : prev.note,
    updated_at: new Date().toISOString()
  };
  if (!next.bookmarked && !next.tag && !next.note) delete map[qId];
  else map[qId] = next;
  writeStorageJson(bookmarksKey(scope), map);
  return map;
}

export function getGuestDataSummary() {
  const attempts = getCachedAttempts('guest');
  const bookmarks = getCachedBookmarkMap('guest');
  return { attemptsCount: attempts.length, bookmarksCount: Object.keys(bookmarks).length };
}

export function clearGuestLocalData() {
  try {
    localStorage.removeItem(attemptsKey('guest'));
    localStorage.removeItem(bookmarksKey('guest'));
    localStorage.removeItem(pendingSyncKey('guest'));
  } catch {}
}

export function getCachedConfigEnvelope() {
  return readStorageJson(CACHE_CONFIG_KEY, {
    success: true,
    db_mode: 'offline',
    auth_enabled: true,
    pin_required: false,
    pin_env_locked: false,
    config: DEFAULT_APP_CONFIG
  });
}

export function cacheConfigEnvelope(env) {
  if (env?.config) writeStorageJson(CACHE_CONFIG_KEY, env);
}

export function getPendingSync(scope = getStorageScope()) {
  const p = readStorageJson(pendingSyncKey(scope), { attempts: [], bookmarks: [] });
  return {
    attempts: Array.isArray(p?.attempts) ? p.attempts : [],
    bookmarks: Array.isArray(p?.bookmarks) ? p.bookmarks : []
  };
}

export function getPendingSyncCount(scope = getStorageScope()) {
  const p = getPendingSync(scope);
  return p.attempts.length + p.bookmarks.length;
}

export function queueOfflineAttemptPayload(payload, scope = getStorageScope()) {
  const p = getPendingSync(scope);
  const next = {
    ...p,
    attempts: [...p.attempts.filter((a) => a.client_attempt_id !== payload.client_attempt_id), payload]
  };
  writeStorageJson(pendingSyncKey(scope), next);
}

export function queueOfflineBookmarkPatch(qId, patch, scope = getStorageScope()) {
  const p = getPendingSync(scope);
  const prevIdx = p.bookmarks.findIndex((b) => b.question_id === qId);
  const merged = prevIdx >= 0 ? { ...p.bookmarks[prevIdx], ...patch, question_id: qId } : { question_id: qId, ...patch };
  const nextBookmarks = [...p.bookmarks.filter((b) => b.question_id !== qId), merged];
  writeStorageJson(pendingSyncKey(scope), { ...p, bookmarks: nextBookmarks });
}

export function clearOfflineAttemptsCache(scope = getStorageScope()) {
  try { localStorage.removeItem(attemptsKey(scope)); } catch {}
  const p = getPendingSync(scope);
  writeStorageJson(pendingSyncKey(scope), { ...p, attempts: [] });
}

export async function fetchWithTimeout(url, options = {}, timeoutMs = 6000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: ctrl.signal });
  } finally {
    clearTimeout(timer);
  }
}

export async function refreshAuthSession() {
  const cur = getAuthSession();
  if (!cur?.refresh_token) return null;
  if (!refreshPromise) {
    refreshPromise = fetchWithTimeout('/api/auth/refresh', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: cur.refresh_token })
    }, 6000)
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (res.ok && data.success) return saveAuthSession(data);
        if (res.status === 401) clearAuthSession();
        return null;
      })
      .catch(() => null)
      .finally(() => { refreshPromise = null; });
  }
  return refreshPromise;
}

export async function authFetchWithTimeout(url, options = {}, timeoutMs = 6000) {
  const sess = getAuthSession();
  const headers = {
    ...(options.headers || {}),
    ...(sess?.access_token ? { Authorization: `Bearer ${sess.access_token}` } : {})
  };
  const res = await fetchWithTimeout(url, { ...options, headers }, timeoutMs);
  if (res.status === 401 && sess?.refresh_token) {
    const refreshed = await refreshAuthSession();
    if (refreshed?.access_token) {
      return fetchWithTimeout(
        url,
        { ...options, headers: { ...(options.headers || {}), Authorization: `Bearer ${refreshed.access_token}` } },
        timeoutMs
      );
    }
  }
  return res;
}

export async function syncAccountBulk({ mergeGuest = false } = {}) {
  const sess = getAuthSession();
  if (!sess?.access_token) return null;
  const scope = sess.user.id;
  const guestAttempts = mergeGuest ? getCachedAttempts('guest') : [];
  const guestBookmarks = mergeGuest ? getCachedBookmarkMap('guest') : {};
  const attempts = [
    ...getCachedAttempts(scope),
    ...guestAttempts
  ];
  const bookmarks = {
    ...guestBookmarks,
    ...getCachedBookmarkMap(scope)
  };
  const res = await authFetchWithTimeout('/api/auth/sync-bulk', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      attempts,
      bookmarks,
      merged_guest_attempt_ids: guestAttempts.map((a) => a.id).filter(Boolean),
      merged_guest_bookmark_ids: Object.keys(guestBookmarks)
    })
  }, 10000);
  const data = await res.json();
  if (!res.ok || !data.success) {
    throw new Error(data.error || 'Sync failed');
  }
  setCachedAttempts(data.attempts || [], scope);
  cacheBookmarkMap(data.bookmarks || {}, scope);
  writeStorageJson(pendingSyncKey(scope), { attempts: [], bookmarks: [] });
  if (mergeGuest) clearGuestLocalData();
  return data;
}

export async function flushPendingSync(scope = getStorageScope()) {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return { synced: 0 };
  const p = getPendingSync(scope);
  if (p.attempts.length === 0 && p.bookmarks.length === 0) return { synced: 0 };

  let synced = 0;
  const remainingAttempts = [];
  for (const att of p.attempts) {
    try {
      const res = await authFetchWithTimeout('/api/submit-test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(att)
      });
      if (res.ok) synced += 1;
      else remainingAttempts.push(att);
    } catch {
      remainingAttempts.push(att);
    }
  }

  const remainingBookmarks = [];
  for (const bm of p.bookmarks) {
    try {
      const res = await authFetchWithTimeout('/api/bookmarks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(bm)
      });
      if (res.ok) synced += 1;
      else remainingBookmarks.push(bm);
    } catch {
      remainingBookmarks.push(bm);
    }
  }

  writeStorageJson(pendingSyncKey(scope), { attempts: remainingAttempts, bookmarks: remainingBookmarks });
  return { synced, pending: remainingAttempts.length + remainingBookmarks.length };
}

export const offlineEngine = {
  async chapters() {
    const bank = await loadOfflineBank();
    return { success: true, chapters: buildChaptersSummary(bank) };
  },
  async daily(params) {
    const bank = await loadOfflineBank();
    return buildDailyQuiz(bank, params);
  },
  async custom(params) {
    const bank = await loadOfflineBank();
    return buildCustomQuiz(bank, params);
  },
  async chapter(params) {
    const bank = await loadOfflineBank();
    return buildChapterQuiz(bank, params);
  },
  async weekly(params) {
    const bank = await loadOfflineBank();
    return buildWeeklyQuiz(bank, params);
  },
  async fullMock() {
    const bank = await loadOfflineBank();
    return buildFullMockQuiz(bank);
  },
  async mistakesQuiz(params) {
    const bank = await loadOfflineBank();
    return buildMistakesQuiz(bank, getCachedAttempts(), getCachedBookmarkMap(), params);
  },
  async retryAttempt(attempt) {
    const bank = await loadOfflineBank().catch(() => []);
    return buildRetryUnattemptedWrongQuiz(attempt, bank);
  },
  async vault() {
    const bank = await loadOfflineBank();
    return buildVaultData(bank, getCachedAttempts(), getCachedBookmarkMap(), 'offline');
  },
  analytics() {
    const cfg = getCachedConfigEnvelope()?.config || DEFAULT_APP_CONFIG;
    return buildAnalyticsData(getCachedAttempts(), getCachedBookmarkMap(), cfg, 'offline');
  },
  progress() {
    return buildProgressData(getCachedAttempts());
  },
  submitTest(payload) {
    const cfg = getCachedConfigEnvelope()?.config || DEFAULT_APP_CONFIG;
    const result = gradeQuizSubmission(payload, cfg);
    saveCachedAttempt(result);
    queueOfflineAttemptPayload({ ...payload, client_attempt_id: result.id, date: result.date });
    return { success: true, offline: true, db_mode: 'offline', result };
  },
  saveBookmark(qId, patch) {
    const map = saveCachedBookmarkPatch(qId, patch);
    queueOfflineBookmarkPatch(qId, patch);
    return { success: true, offline: true, tags: map };
  }
};
