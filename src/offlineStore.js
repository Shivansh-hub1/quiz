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
  gradeQuizSubmission,
  buildAnalyticsData,
  buildProgressData
} = quizEngine;

const BANK_CACHE_NAME = 'focusflow-bank-v1';
const BANK_URL = '/offline-bank.json';
const CACHE_ATTEMPTS_KEY = 'ff_jee_attempts_v1';
const CACHE_BOOKMARKS_KEY = 'ff_offline_bookmarks_v1';
const CACHE_CONFIG_KEY = 'ff_cached_config_v1';
const PENDING_SYNC_KEY = 'ff_pending_sync_v1';

let memoryBank = null;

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

export function getCachedAttempts() {
  const arr = readStorageJson(CACHE_ATTEMPTS_KEY, []);
  return Array.isArray(arr) ? arr : [];
}

export function saveCachedAttempt(attempt) {
  const existing = getCachedAttempts().filter((a) => a.id !== attempt.id);
  writeStorageJson(CACHE_ATTEMPTS_KEY, [attempt, ...existing].slice(0, 60));
}

export function getCachedBookmarkMap() {
  const obj = readStorageJson(CACHE_BOOKMARKS_KEY, {});
  return obj && typeof obj === 'object' && !Array.isArray(obj) ? obj : {};
}

export function cacheBookmarkMap(map) {
  if (map && typeof map === 'object') writeStorageJson(CACHE_BOOKMARKS_KEY, map);
}

export function saveCachedBookmarkPatch(qId, patch) {
  const map = { ...getCachedBookmarkMap() };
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
  writeStorageJson(CACHE_BOOKMARKS_KEY, map);
  return map;
}

export function getCachedConfigEnvelope() {
  return readStorageJson(CACHE_CONFIG_KEY, {
    success: true,
    db_mode: 'offline',
    pin_required: false,
    pin_env_locked: false,
    config: DEFAULT_APP_CONFIG
  });
}

export function cacheConfigEnvelope(env) {
  if (env?.config) writeStorageJson(CACHE_CONFIG_KEY, env);
}

export function getPendingSync() {
  const p = readStorageJson(PENDING_SYNC_KEY, { attempts: [], bookmarks: [] });
  return {
    attempts: Array.isArray(p?.attempts) ? p.attempts : [],
    bookmarks: Array.isArray(p?.bookmarks) ? p.bookmarks : []
  };
}

export function getPendingSyncCount() {
  const p = getPendingSync();
  return p.attempts.length + p.bookmarks.length;
}

export function queueOfflineAttemptPayload(payload) {
  const p = getPendingSync();
  const next = {
    ...p,
    attempts: [...p.attempts.filter((a) => a.client_attempt_id !== payload.client_attempt_id), payload]
  };
  writeStorageJson(PENDING_SYNC_KEY, next);
}

export function queueOfflineBookmarkPatch(qId, patch) {
  const p = getPendingSync();
  const prevIdx = p.bookmarks.findIndex((b) => b.question_id === qId);
  const merged = prevIdx >= 0 ? { ...p.bookmarks[prevIdx], ...patch, question_id: qId } : { question_id: qId, ...patch };
  const nextBookmarks = [...p.bookmarks.filter((b) => b.question_id !== qId), merged];
  writeStorageJson(PENDING_SYNC_KEY, { ...p, bookmarks: nextBookmarks });
}

export function clearOfflineAttemptsCache() {
  try { localStorage.removeItem(CACHE_ATTEMPTS_KEY); } catch {}
  const p = getPendingSync();
  writeStorageJson(PENDING_SYNC_KEY, { ...p, attempts: [] });
}

export async function flushPendingSync() {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return { synced: 0 };
  const p = getPendingSync();
  if (p.attempts.length === 0 && p.bookmarks.length === 0) return { synced: 0 };

  let synced = 0;
  const remainingAttempts = [];
  for (const att of p.attempts) {
    try {
      const res = await fetch('/api/submit-test', {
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
      const res = await fetch('/api/bookmarks', {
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

  writeStorageJson(PENDING_SYNC_KEY, { attempts: remainingAttempts, bookmarks: remainingBookmarks });
  return { synced, pending: remainingAttempts.length + remainingBookmarks.length };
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
