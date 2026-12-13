import React, { useState, useEffect } from 'react';
import katex from 'katex';
import { 
  Clock, BookOpen, CheckCircle2, XCircle, AlertCircle, 
  BarChart2, Play, ChevronRight, Pause, RotateCcw, Award, 
  Target, Zap, ExternalLink, Search, ShieldAlert, ArrowRight,
  Layers, Check, RefreshCw, Plus, Trash2, Edit3, FileText, User,
  HelpCircle, X, Sliders, ChevronLeft, Bookmark, Flame, Database,
  Lock, Smartphone, Bell, WifiOff, LogOut
} from 'lucide-react';
import {
  offlineEngine,
  loadOfflineBank,
  getAuthSession,
  saveAuthSession,
  clearAuthSession,
  getGuestDataSummary,
  getCachedAttempts,
  saveCachedAttempt,
  cacheBookmarkMap,
  getCachedConfigEnvelope,
  cacheConfigEnvelope,
  getPendingSyncCount,
  flushPendingSync,
  syncAccountBulk,
  clearOfflineAttemptsCache,
  fetchWithTimeout,
  authFetchWithTimeout
} from './offlineStore';

const SUP_START = '\uE000';
const SUB_START = '\uE001';
const TOK_END = '\uE002';

function encodeMathMarkup(text) {
  let s = String(text || '');
  if (!s) return '';

  // 1. Dimensional blocks e.g. [ML-1T-2] or M L -1 T -2
  s = s.replace(/\[([MLTAK][MLTAK0-9\s\-−]{2,})\]|\b(M\s*-?\d(?:\s+[LTAK]\s*-?\d)+)\b/g, (full) =>
    full.replace(/([MLTAK])\s*(-?\d{1,2})/g, (_, sym, exp) => `${sym}${SUP_START}${exp}${TOK_END}`)
  );

  // 2. Scientific powers of 10: ×10-4, ×1023, =10-4, (10-9), 10-9 grams (leave ranges like 10-15 untouched)
  s = s.replace(/([×*·⋅]\s*10)\s*(-?\d{1,2})(?![0-9.])/g, (_, p, exp) => `${p}${SUP_START}${exp}${TOK_END}`);
  s = s.replace(/([=≈<>(\[~]\s*|\b(?:of|order)\s+)(10)\s*(-\d{1,2})(?![0-9.])/g,
    (_, pre, p, exp) => `${pre}${p}${SUP_START}${exp}${TOK_END}`
  );
  s = s.replace(/\b(10)\s*(-\d{1,2})(?![0-9.])(?=\s*(?:×|grams?|kg|mg|cm|mm|nm|pm|Ao|µm|mol|Hz|Pa|eV|Ω|[gmLsMCJVAKNTW]\b))/g,
    (_, p, exp) => `${p}${SUP_START}${exp}${TOK_END}`
  );

  // 3. Units with exponents (gmol-1, molL-1s-1, cm2, m/s2)
  s = s.replace(/(gmol|kJmol|molL|mol|kJ|kg|mg|mL|ms|min|hr|cm|mm|nm|pm|atm|bar|Pa|Hz|rad|eV|(?<![A-Za-z])[gLsSmKAJVNCWΩ])-(1|2|3|4)(?![0-9])/g,
    (_, u, exp) => `${u}${SUP_START}-${exp}${TOK_END}`
  );
  s = s.replace(/(\/\s*s)(2|3)(?!\d)|\b(cm|mm|km|dm)\s?(2|3)(?!\d)/g,
    (_, a, ae, b, be) => a ? `${a}${SUP_START}${ae}${TOK_END}` : `${b}${SUP_START}${be}${TOK_END}`
  );

  // 4. Electron orbitals: [Ar]3d104s24p5, ns2np3, 1s22s22p6, d2sp3
  s = s.replace(/(?:(?:\[[A-Za-z]{2}\])|\b)(?:[1-7n][spdf](?:1[0-4](?=[1-7][spdf]|[^0-9]|$)|[1-9]))+/g, (chunk) =>
    chunk.replace(/([1-7n])([spdf])(1[0-4](?=[1-7][spdf]|[^0-9]|$)|[1-9])/g, (full, n, orb, occ) => {
      const max = { s: 2, p: 6, d: 10, f: 14 }[orb];
      const num = Number(occ);
      return num >= 1 && num <= max ? `${n}${orb}${SUP_START}${occ}${TOK_END}` : full;
    })
  );
  s = s.replace(/\bd(\d)sp([1-3])\b/g, (_, a, b) => `d${SUP_START}${a}${TOK_END}sp${SUP_START}${b}${TOK_END}`);

  // 5. Trig & log powers: sin2x, cos2θ
  s = s.replace(/\b(sin|cos|tan|sec|csc|cosec|cot|log)(2|3)(?=[^0-9]|$)/g, (_, fn, exp) => `${fn}${SUP_START}${exp}${TOK_END}`);

  // 6. Common subscripts: ×NA, pKa, Ksp, t1/2
  s = s.replace(/([×\s\(]N)A\b/g, (_, p) => `${p}${SUB_START}A${TOK_END}`);
  s = s.replace(/\b(pK|K)(a|b|w|sp|eq)\b/g, (_, k, sub) => `${k}${SUB_START}${sub}${TOK_END}`);
  s = s.replace(/\b(t)\s*(1\/2)\b/g, (_, t, sub) => `${t}${SUB_START}${sub}${TOK_END}`);

  // 7. Chemical formulas & ionic charges (preserving covalent bond hyphens like CH3-CH2-OH)
  const chemFormulaRx = /(?:\b\d*)?(?:\((?:[A-Z][a-z]?\d*)+\)\d+|\[(?:[A-Z][a-z]?\d*|\([A-Z][a-z]?\d*\)\d*)+\](?:[2-6]?[+-](?![A-Za-z0-9(\[]))?|(?:(?:He|Li|Be|Ne|Na|Mg|Al|Si|Cl|Ar|Ca|Sc|Ti|Cr|Mn|Fe|Co|Ni|Cu|Zn|Ga|Ge|As|Se|Br|Kr|Rb|Sr|Zr|Nb|Mo|Ag|Cd|In|Sn|Sb|Te|Xe|Cs|Ba|Pt|Au|Hg|Pb|Bi|[BCFHIKNOPSU])\d*){2,}(?:[2-6]?[+-](?![A-Za-z0-9(\[]))?|\b(?:H2|N2|O2|F2|Cl2|Br2|I2|O3|P4|S8|Li2\+|He\+|Be3\+|Fe[23]\+|Al3\+|Mg2\+|Cr3\+|Mn2\+|Cu2\+|Zn2\+|Na\+|K\+|H\+|Ag\+)(?![A-Za-z0-9]))/g;
  s = s.replace(chemFormulaRx, (tok) => {
    if (!/\d|[+-]$/.test(tok) || /^No\d|^In\d|^As\d|^At\d|^Is\d/i.test(tok)) return tok;
    let out = tok.replace(/([A-Za-z\)])(\d+)(?![+-])/g, (_, pre, d) => `${pre}${SUB_START}${d}${TOK_END}`);
    out = out.replace(/([2-6]?[+-])$/, (chg) => `${SUP_START}${chg}${TOK_END}`);
    return out;
  });

  // 8. Clear polynomial variable exponents (e.g. 2x2-23x-10=0) and parenthesized algebraic powers like (x-1)2
  s = s.replace(/(?:\b(\d+[xyz])([2-4])(?=[+\-=)\s]|$)|(?<![A-Za-z0-9/])([xyz])(2|3)(?=[+\-]\s*\d*[xyz]\b))/g,
    (_, aBase, aExp, bBase, bExp) => aBase ? `${aBase}${SUP_START}${aExp}${TOK_END}` : `${bBase}${SUP_START}${bExp}${TOK_END}`
  );
  s = s.replace(/\)(\d{1,2})\b/g, (_, exp) => `)${SUP_START}${exp}${TOK_END}`);

  return s;
}

const PlainMathText = ({ text }) => {
  const encoded = encodeMathMarkup(text);
  const parts = encoded.split(/(\uE000[^\uE002]+\uE002|\uE001[^\uE002]+\uE002)/g);
  return (
    <>
      {parts.map((part, idx) => {
        if (part.startsWith(SUP_START) && part.endsWith(TOK_END)) {
          return <sup key={idx} className="text-[0.74em] leading-none font-semibold ml-0.5">{part.slice(1, -1)}</sup>;
        }
        if (part.startsWith(SUB_START) && part.endsWith(TOK_END)) {
          return <sub key={idx} className="text-[0.74em] leading-none ml-0.5">{part.slice(1, -1)}</sub>;
        }
        return <React.Fragment key={idx}>{part}</React.Fragment>;
      })}
    </>
  );
};

const MathText = ({ text }) => {
  const raw = String(text || '');
  if (!raw) return null;
  if (!raw.includes('$')) return <PlainMathText text={raw} />;

  const nodes = [];
  const mathRx = /(?<!\\)\$\$([\s\S]+?)(?<!\\)\$\$|(?<!\\)\$([^$\n]+?)(?<!\\)\$/g;
  let lastIdx = 0;
  let match;
  let key = 0;
  while ((match = mathRx.exec(raw)) !== null) {
    if (match.index > lastIdx) {
      nodes.push(<PlainMathText key={`p-${key++}`} text={raw.slice(lastIdx, match.index)} />);
    }
    const isDisplay = match[1] !== undefined;
    const expr = (isDisplay ? match[1] : match[2]).trim();
    const html = katex.renderToString(expr, { displayMode: isDisplay, throwOnError: false, strict: false });
    if (isDisplay) {
      nodes.push(<div key={`m-${key++}`} className="katex-display" dangerouslySetInnerHTML={{ __html: html }} />);
    } else {
      nodes.push(<span key={`m-${key++}`} className="inline align-baseline" dangerouslySetInnerHTML={{ __html: html }} />);
    }
    lastIdx = mathRx.lastIndex;
  }
  if (lastIdx < raw.length) {
    nodes.push(<PlainMathText key={`p-${key++}`} text={raw.slice(lastIdx)} />);
  }
  return <>{nodes}</>;
};

const DiagramImg = ({ src, alt, className = '' }) => {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <div className="text-[11px] font-mono text-zinc-600 px-2 py-1.5">
        Diagram unavailable offline (reconnect once to cache)
      </div>
    );
  }
  return <img src={src} alt={alt} onError={() => setFailed(true)} className={className} />;
};

const QuestionImages = ({ images }) => {
  if (!Array.isArray(images) || images.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-3 my-3">
      {images.map((src, idx) => (
        <div key={idx} className="bg-white p-2.5 rounded-lg border border-zinc-700 inline-block max-w-full shadow-sm">
          <DiagramImg src={src} alt={`Question diagram ${idx + 1}`} className="max-h-64 max-w-full object-contain mx-auto" />
        </div>
      ))}
    </div>
  );
};

function splitTableCells(row) {
  const trimmed = row.replace(/^\|/, '').replace(/\|$/, '');
  const cells = [];
  let cur = '';
  let inMath = false;
  for (let i = 0; i < trimmed.length; i++) {
    const ch = trimmed[i];
    if (ch === '\\' && trimmed[i + 1] === '|') {
      cur += '|';
      i++;
      continue;
    }
    if (ch === '$' && trimmed[i - 1] !== '\\') {
      inMath = !inMath;
      cur += ch;
      continue;
    }
    if (ch === '|' && !inMath) {
      cells.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  cells.push(cur.trim());
  return cells;
}

const QuestionText = ({ text, className = '' }) => {
  const lines = String(text || '').split('\n');
  const blocks = [];
  let i = 0;
  while (i < lines.length) {
    if (lines[i].trim().startsWith('|')) {
      const tbl = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        tbl.push(lines[i].trim());
        i++;
      }
      const rows = tbl
        .map(splitTableCells)
        .filter(cells => !cells.every(c => /^-{2,}$/.test(c)));
      if (rows.length >= 2) {
        blocks.push({ type: 'table', header: rows[0], body: rows.slice(1) });
        continue;
      }
      blocks.push({ type: 'text', value: tbl.join('\n') });
    } else {
      const txt = [];
      let inDisplayMath = false;
      while (i < lines.length && (inDisplayMath || !lines[i].trim().startsWith('|'))) {
        if ((lines[i].match(/(?<!\\)\$\$/g) || []).length % 2 === 1) {
          inDisplayMath = !inDisplayMath;
        }
        txt.push(lines[i]);
        i++;
      }
      const joined = txt.join('\n').trim();
      if (joined) blocks.push({ type: 'text', value: joined });
    }
  }

  return (
    <div className={`space-y-3 ${className}`}>
      {blocks.map((b, bi) =>
        b.type === 'table' ? (
          <div key={bi} className="overflow-x-auto rounded-lg border border-zinc-800 bg-[#121212]">
            <table className="w-full text-left text-xs font-mono border-collapse">
              <thead className="bg-zinc-900 text-emerald-400 border-b border-zinc-800">
                <tr>
                  {b.header.map((h, hi) => (
                    <th key={hi} className="py-2 px-3 font-semibold border-r last:border-r-0 border-zinc-800"><MathText text={h} /></th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/80 text-zinc-200">
                {b.body.map((r, ri) => (
                  <tr key={ri} className="hover:bg-zinc-900/40">
                    {r.map((cell, ci) => (
                      <td key={ci} className="py-2 px-3 border-r last:border-r-0 border-zinc-800 align-top"><MathText text={cell} /></td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div key={bi} className="whitespace-pre-line break-words"><MathText text={b.value} /></div>
        )
      )}
    </div>
  );
};

const ERROR_TAGS = [
  { code: 'K', label: 'Knowledge', activeCls: 'bg-amber-500/20 text-amber-300 border-amber-500/40' },
  { code: 'S', label: 'Silly', activeCls: 'bg-rose-500/20 text-rose-300 border-rose-500/40' },
  { code: 'A', label: 'Approach', activeCls: 'bg-sky-500/20 text-sky-300 border-sky-500/40' },
  { code: 'T', label: 'Time Trap', activeCls: 'bg-purple-500/20 text-purple-300 border-purple-500/40' }
];

// Handles both bank arrays ([{ badge, text, image }]) and Admin objects ({ A, B, C, D }).
const normalizeOptions = (options) => {
  if (Array.isArray(options)) {
    return options
      .map((opt, idx) =>
        typeof opt === 'string'
          ? { key: String.fromCharCode(65 + idx), text: opt, image: '' }
          : { key: opt?.badge || String.fromCharCode(65 + idx), text: opt?.text ?? '', image: opt?.image || '' }
      )
      .filter((o) => o.text !== '' || Boolean(o.image));
  }
  if (options && typeof options === 'object') {
    return Object.entries(options).map(([k, v]) => ({
      key: k,
      text: typeof v === 'object' ? (v?.text ?? '') : String(v ?? ''),
      image: typeof v === 'object' ? (v?.image ?? '') : ''
    }));
  }
  return [];
};

const OptionImagesPreview = ({ options, correctAns, userAns }) => {
  const opts = normalizeOptions(options);
  if (!opts.some(o => o.image)) return null;
  const corr = String(correctAns || '').trim().toUpperCase();
  const usr = String(userAns || '').trim().toUpperCase();
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 my-2">
      {opts.map(opt => {
        const isCorrect = corr === opt.key;
        const isUser = usr === opt.key;
        const cls = isCorrect
          ? 'border-emerald-500/40 bg-emerald-500/10'
          : isUser
            ? 'border-rose-500/40 bg-rose-500/10'
            : 'border-zinc-800 bg-[#18181b]';
        return (
          <div key={opt.key} className={`p-2 rounded-lg border text-xs flex items-start gap-2 ${cls}`}>
            <span className="font-mono font-bold text-zinc-300 shrink-0">{opt.key}.</span>
            <div className="flex-1 space-y-1.5 min-w-0">
              {opt.text && <div className="text-zinc-300 break-words"><MathText text={opt.text} /></div>}
              {opt.image && (
                <div className="bg-white p-1.5 rounded border border-zinc-700 inline-block max-w-full">
                  <DiagramImg src={opt.image} alt={`Option ${opt.key}`} className="max-h-36 max-w-full object-contain" />
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
};

const mergeAnalyticsData = (serverData) => {
  const serverIds = new Set(serverData.attempt_ids || (serverData.recent_attempts || []).map(a => a.id));
  const missingLocal = getCachedAttempts().filter(a => !serverIds.has(a.id));
  if (missingLocal.length === 0) return serverData;

  const extraQ = missingLocal.reduce((s, a) => s + (a.total_questions || 0), 0);
  const extraCorrect = missingLocal.reduce((s, a) => s + (a.correct_count || 0), 0);
  const prevQ = serverData.stats.total_questions_attempted || 0;
  const prevCorrect = Math.round(((serverData.stats.avg_accuracy_percent || 0) / 100) * prevQ);
  const totalQ = prevQ + extraQ;
  const weakCounts = { ...(serverData.stats.weak_chapters || {}) };
  missingLocal.forEach(a => (a.weak_chapters || []).forEach(ch => { weakCounts[ch] = (weakCounts[ch] || 0) + 1; }));

  const combinedRecent = [...missingLocal, ...(serverData.recent_attempts || [])]
    .sort((a, b) => new Date(b.date) - new Date(a.date))
    .slice(0, 10);

  return {
    ...serverData,
    stats: {
      ...serverData.stats,
      total_tests_taken: (serverData.stats.total_tests_taken || 0) + missingLocal.length,
      total_questions_attempted: totalQ,
      avg_accuracy_percent: totalQ > 0 ? Math.round(((prevCorrect + extraCorrect) / totalQ) * 100) : 0,
      weak_chapters: weakCounts
    },
    recent_attempts: combinedRecent
  };
};

const mergeProgressData = (serverData) => {
  const serverIds = new Set(serverData.attempt_ids || []);
  const missingLocal = getCachedAttempts().filter(a => !serverIds.has(a.id));
  if (missingLocal.length === 0) return serverData;

  const extraMap = {};
  missingLocal.forEach(att => {
    (att.details || []).forEach(d => {
      if (d.status !== 'correct' && d.status !== 'wrong') return;
      const ch = d.plan_chapter || d.chapter;
      if (!extraMap[ch]) extraMap[ch] = { attempted: 0, correct: 0 };
      extraMap[ch].attempted += 1;
      if (d.status === 'correct') extraMap[ch].correct += 1;
    });
  });

  const matrix = serverData.matrix.map(row => {
    const ex = extraMap[row.plan_name];
    if (!ex) return row;
    const attempted = row.attempted + ex.attempted;
    const correct = row.correct + ex.correct;
    const accuracy = attempted > 0 ? Math.round((correct / attempted) * 100) : 0;
    const status = attempted >= 10 && accuracy >= 75 ? 'Mastered' : attempted > 0 ? 'Practicing' : 'Pending';
    return { ...row, attempted, correct, accuracy, status };
  });

  const mastered = matrix.filter(c => c.status === 'Mastered').length;
  const practicing = matrix.filter(c => c.status === 'Practicing').length;
  return {
    ...serverData,
    mastered_count: mastered,
    practicing_count: practicing,
    pending_count: matrix.length - (mastered + practicing),
    progress_percentage: matrix.length ? Math.round(((mastered + practicing * 0.5) / matrix.length) * 100) : 0,
    matrix
  };
};

export default function App() {
  const [activeTab, setActiveTab] = useState('daily');
  const [chapters, setChapters] = useState([]);
  const [selectedDay, setSelectedDay] = useState(5);
  const [dailySubject, setDailySubject] = useState('All');
  const [dailyP1Only, setDailyP1Only] = useState(false);
  const [customSubjects, setCustomSubjects] = useState(['Chemistry', 'Physics', 'Maths']);
  const [customChapters, setCustomChapters] = useState([]);
  const [customCount, setCustomCount] = useState(20);
  const [customDuration, setCustomDuration] = useState(0);
  const [customPriority, setCustomPriority] = useState('all');
  const [customChapterQuery, setCustomChapterQuery] = useState('');
  const [selectedWeek, setSelectedWeek] = useState(1);
  const [chapterSubjectFilter, setChapterSubjectFilter] = useState('All');
  const [chapterPriorityFilter, setChapterPriorityFilter] = useState('all');
  const [chapterSearch, setChapterSearch] = useState('');

  // Quiz execution state
  const [currentQuiz, setCurrentQuiz] = useState(null);
  const [quizState, setQuizState] = useState('idle'); // idle | running | reviewing
  const [currentQIndex, setCurrentQIndex] = useState(0);
  const [userAnswers, setUserAnswers] = useState({});
  const [questionStatus, setQuestionStatus] = useState({}); // not_visited | not_answered | answered | review | ans_review
  const [timeLeftSeconds, setTimeLeftSeconds] = useState(0);
  const [timeSpentSeconds, setTimeSpentSeconds] = useState(0);
  const [questionTimes, setQuestionTimes] = useState({});
  const [isPaused, setIsPaused] = useState(false);
  const [activeSubjectTab, setActiveSubjectTab] = useState('Chemistry');
  const [showQuestionPaper, setShowQuestionPaper] = useState(false);
  const [showSubmitModal, setShowSubmitModal] = useState(false);

  // Results, Bookmarks & Analytics state
  const [quizResult, setQuizResult] = useState(null);
  const [analyticsData, setAnalyticsData] = useState(null);
  const [reviewFilter, setReviewFilter] = useState('all');
  const [loading, setLoading] = useState(false);
  const [bookmarkMap, setBookmarkMap] = useState({});
  const [vaultData, setVaultData] = useState(null);
  const [vaultMode, setVaultMode] = useState('all');
  const [vaultTagFilter, setVaultTagFilter] = useState('All');
  const [expandedVaultIds, setExpandedVaultIds] = useState({});

  // Progress Tracker state
  const [progressData, setProgressData] = useState(null);
  const [progressFilter, setProgressFilter] = useState('All');
  const [progressSearch, setProgressSearch] = useState('');

  // Offline, Account & Sync state
  const [authUser, setAuthUser] = useState(() => getAuthSession()?.user || null);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [authMode, setAuthMode] = useState('login');
  const [authForm, setAuthForm] = useState({ name: '', email: '', password: '' });
  const [mergeGuestOnLogin, setMergeGuestOnLogin] = useState(true);
  const [authError, setAuthError] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [syncMessage, setSyncMessage] = useState('');
  const [isOffline, setIsOffline] = useState(() => typeof navigator !== 'undefined' && navigator.onLine === false);
  const [offlineBankCount, setOfflineBankCount] = useState(null);
  const [pendingSyncCount, setPendingSyncCount] = useState(() => getPendingSyncCount());

  // Admin Panel & Remote Control state
  const [remoteConfig, setRemoteConfig] = useState(null);
  const [pinRequired, setPinRequired] = useState(false);
  const [pinEnvLocked, setPinEnvLocked] = useState(false);
  const [adminPin, setAdminPin] = useState(() => {
    try { return sessionStorage.getItem('ff_admin_pin') || ''; } catch { return ''; }
  });
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState('');
  const [adminUnlocked, setAdminUnlocked] = useState(true);
  const [configForm, setConfigForm] = useState(null);
  const [configSaveMsg, setConfigSaveMsg] = useState('');
  const [adminStats, setAdminStats] = useState(null);
  const [adminQuestions, setAdminQuestions] = useState([]);
  const [adminSearch, setAdminSearch] = useState('');
  const [adminSubjFilter, setAdminSubjFilter] = useState('All');
  const [adminChapFilter, setAdminChapFilter] = useState('All');
  const [adminPage, setAdminPage] = useState(1);
  const [adminTotalPages, setAdminTotalPages] = useState(1);
  const [showQuestionModal, setShowQuestionModal] = useState(false);
  const [editingQuestion, setEditingQuestion] = useState(null);
  const [qFormData, setQFormData] = useState({
    q_text: '',
    optionA: '',
    optionB: '',
    optionC: '',
    optionD: '',
    correct_ans: 'A',
    subject: 'Chemistry',
    chapter: 'Mole Concept & Stoichiometry',
    priority: 1,
    explanation: ''
  });

  const syncQueuedUpdates = async () => {
    const res = await flushPendingSync();
    if (getAuthSession() && typeof navigator !== 'undefined' && navigator.onLine !== false) {
      try { await syncAccountBulk({ mergeGuest: false }); } catch {}
    }
    setPendingSyncCount(getPendingSyncCount());
    if (res.synced > 0 || getAuthSession()) {
      fetchAnalytics();
      fetchProgress();
      fetchBookmarks();
    }
  };

  const handleAuthSubmit = async (e) => {
    e.preventDefault();
    setAuthError('');
    setSyncMessage('');
    setAuthBusy(true);
    try {
      const endpoint = authMode === 'signup' ? '/api/auth/signup' : '/api/auth/login';
      const email = authForm.email.trim().toLowerCase();
      const body = authMode === 'signup'
        ? { name: authForm.name.trim(), email, password: authForm.password }
        : { email, password: authForm.password };
      const res = await fetchWithTimeout(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      }, 10000);
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        setAuthError(data.error || 'Authentication failed');
        return;
      }
      if (data.confirmation_required) {
        setSyncMessage(data.message || 'Check email to confirm, then sign in.');
        setAuthMode('login');
        return;
      }
      saveAuthSession(data);
      setAuthUser(data.user);
      setAuthForm({ name: '', email: '', password: '' });
      const guestSummary = getGuestDataSummary();
      const shouldMerge = mergeGuestOnLogin && (guestSummary.attemptsCount > 0 || guestSummary.bookmarksCount > 0);
      let syncWarning = '';
      try {
        await syncAccountBulk({ mergeGuest: shouldMerge });
      } catch (syncErr) {
        syncWarning = syncErr?.message || 'Cloud sync queued and will retry automatically.';
      }
      setPendingSyncCount(getPendingSyncCount());
      await Promise.all([fetchAnalytics(), fetchProgress(), fetchBookmarks()]);
      if (syncWarning) {
        setSyncMessage(`Signed in cleanly. (${syncWarning})`);
      } else {
        setShowAuthModal(false);
      }
    } catch (err) {
      setAuthError(err?.message || 'Unable to connect to authentication server');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleManualAccountSync = async () => {
    if (!getAuthSession()) return;
    setAuthBusy(true);
    setSyncMessage('');
    setAuthError('');
    try {
      await flushPendingSync();
      const synced = await syncAccountBulk({ mergeGuest: false });
      setPendingSyncCount(getPendingSyncCount());
      await Promise.all([fetchAnalytics(), fetchProgress(), fetchBookmarks()]);
      setSyncMessage(`Synced ${synced?.synced_attempts ?? 0} attempt(s) with cloud account.`);
    } catch (err) {
      setAuthError(err?.message || 'Cloud sync failed');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLogout = () => {
    clearAuthSession();
    setAuthUser(null);
    setAuthError('');
    setSyncMessage('');
    setShowAuthModal(false);
    setPendingSyncCount(getPendingSyncCount());
    fetchAnalytics();
    fetchProgress();
    fetchBookmarks();
  };

  useEffect(() => {
    loadOfflineBank().then((qs) => setOfflineBankCount(qs.length)).catch(() => {});
    fetchAppConfig();
    fetchChapters();
    syncQueuedUpdates().finally(() => {
      fetchAnalytics();
      fetchProgress();
      fetchBookmarks();
    });
    const onOnline = () => {
      setIsOffline(false);
      fetchAppConfig();
      syncQueuedUpdates();
    };
    const onOffline = () => setIsOffline(true);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  useEffect(() => {
    try {
      window.FocusFlowAndroid?.onQuizStateChanged?.(quizState === 'running');
    } catch {}
  }, [quizState]);

  useEffect(() => {
    if (activeTab === 'progress') fetchProgress();
    if (activeTab === 'analytics') fetchAnalytics();
    if (activeTab === 'mistakes') fetchBookmarks();
    if (activeTab === 'admin') {
      if (!pinRequired || adminPin) {
        fetchAdminStats();
        fetchAdminQuestions(1, adminSearch, adminSubjFilter, adminChapFilter);
        fetchAdminConfig();
      } else {
        setAdminUnlocked(false);
      }
    }
  }, [activeTab]);

  useEffect(() => {
    let timer = null;
    if (quizState === 'running' && !isPaused && timeLeftSeconds > 0) {
      timer = setInterval(() => {
        setTimeLeftSeconds(prev => {
          if (prev <= 1) {
            clearInterval(timer);
            handleAutoSubmit();
            return 0;
          }
          return prev - 1;
        });
        setTimeSpentSeconds(prev => prev + 1);
        const activeQId = currentQuiz?.questions?.[currentQIndex]?.id;
        if (activeQId) {
          setQuestionTimes(prev => ({ ...prev, [activeQId]: (prev[activeQId] || 0) + 1 }));
        }
      }, 1000);
    }
    return () => clearInterval(timer);
  }, [quizState, isPaused, timeLeftSeconds, currentQIndex, currentQuiz]);

  useEffect(() => {
    if (quizState !== 'running' || isPaused || showQuestionPaper || showSubmitModal || !currentQuiz) return;
    const onKeyDown = (e) => {
      const tag = e.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const q = currentQuiz.questions?.[currentQIndex];
      if (!q) return;

      if (e.key === 'ArrowRight') {
        e.preventDefault();
        navigateNext();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        navigatePrev();
      } else {
        const keyMap = { '1': 'A', '2': 'B', '3': 'C', '4': 'D', a: 'A', b: 'B', c: 'C', d: 'D' };
        const letter = keyMap[e.key.toLowerCase()];
        if (!letter) return;
        const opts = normalizeOptions(q.options);
        if (opts.some((o) => o.key === letter) || (opts.length === 0 && ['A', 'B', 'C', 'D'].includes((q.correct_ans || '').toUpperCase()))) {
          selectOption(q.id, letter);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [quizState, isPaused, showQuestionPaper, showSubmitModal, currentQuiz, currentQIndex]);

  const fetchChapters = async () => {
    try {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new Error('offline');
      const res = await fetchWithTimeout('/api/chapters');
      const data = await res.json();
      if (res.ok && data.success) {
        setIsOffline(false);
        setChapters(data.chapters);
        return;
      }
    } catch {
      setIsOffline(true);
    }
    try {
      const off = await offlineEngine.chapters();
      if (off.success) setChapters(off.chapters);
    } catch (e) {
      console.error('Failed to fetch chapters offline:', e);
    }
  };

  const fetchAnalytics = async () => {
    try {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new Error('offline');
      const res = await authFetchWithTimeout('/api/analytics');
      if (res.status === 401 && !getAuthSession()) setAuthUser(null);
      const data = await res.json();
      if (res.ok && data.success) {
        setIsOffline(false);
        (data.recent_attempts || []).forEach((a) => saveCachedAttempt(a));
        setAnalyticsData(mergeAnalyticsData(data));
        return;
      }
    } catch {
      setIsOffline(true);
    }
    setAnalyticsData(offlineEngine.analytics());
  };

  const fetchProgress = async () => {
    try {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new Error('offline');
      const res = await authFetchWithTimeout('/api/progress');
      if (res.status === 401 && !getAuthSession()) setAuthUser(null);
      const data = await res.json();
      if (res.ok && data.success) {
        setIsOffline(false);
        setProgressData(mergeProgressData(data));
        return;
      }
    } catch {
      setIsOffline(true);
    }
    setProgressData(offlineEngine.progress());
  };

  const fetchBookmarks = async () => {
    try {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new Error('offline');
      const res = await authFetchWithTimeout('/api/bookmarks');
      if (res.status === 401 && !getAuthSession()) setAuthUser(null);
      const data = await res.json();
      if (res.ok && data.success) {
        setIsOffline(false);
        cacheBookmarkMap(data.tags || {});
        setVaultData(data);
        setBookmarkMap(data.tags || {});
        return;
      }
    } catch {
      setIsOffline(true);
    }
    try {
      const off = await offlineEngine.vault();
      setVaultData(off);
      setBookmarkMap(off.tags || {});
    } catch (e) {
      console.error('Failed to load offline vault:', e);
    }
  };

  const saveQuestionMeta = async (qId, patch) => {
    const prev = bookmarkMap[qId] || { q_id: qId, bookmarked: false, tag: '', note: '' };
    const optimistic = { ...prev, ...patch, q_id: qId };
    setBookmarkMap(curr => ({ ...curr, [qId]: optimistic }));
    try {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new Error('offline');
      const res = await authFetchWithTimeout('/api/bookmarks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question_id: qId, ...patch })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setIsOffline(false);
        fetchBookmarks();
        fetchAnalytics();
        return;
      }
    } catch {
      setIsOffline(true);
    }
    offlineEngine.saveBookmark(qId, patch);
    setPendingSyncCount(getPendingSyncCount());
    fetchBookmarks();
    fetchAnalytics();
  };

  const adminFetch = async (url, options = {}) => {
    const sess = getAuthSession();
    const headers = {
      ...(options.headers || {}),
      ...(adminPin ? { 'x-admin-pin': adminPin } : {}),
      ...(sess?.access_token ? { Authorization: `Bearer ${sess.access_token}` } : {})
    };
    const res = await fetch(url, { ...options, headers });
    if (res.status === 401) {
      setPinRequired(true);
      setAdminUnlocked(false);
    }
    return res;
  };

  const fetchAppConfig = async () => {
    try {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new Error('offline');
      const res = await fetchWithTimeout('/api/app-config');
      const data = await res.json();
      if (res.ok && data.success && data.config) {
        cacheConfigEnvelope(data);
        setRemoteConfig(data.config);
        setPinRequired(Boolean(data.pin_required));
        setPinEnvLocked(Boolean(data.pin_env_locked));
        setAdminUnlocked(!data.pin_required || Boolean(adminPin));
        setConfigForm(prev => prev || { ...data.config, new_admin_pin: '' });
        return;
      }
    } catch {}
    const cached = getCachedConfigEnvelope();
    if (cached?.config) {
      setRemoteConfig(cached.config);
      setPinRequired(Boolean(cached.pin_required));
      setPinEnvLocked(Boolean(cached.pin_env_locked));
      setAdminUnlocked(!cached.pin_required || Boolean(adminPin));
      setConfigForm(prev => prev || { ...cached.config, new_admin_pin: '' });
    }
  };

  const fetchAdminConfig = async () => {
    try {
      const res = await adminFetch('/api/admin/app-config');
      const data = await res.json();
      if (res.ok && data.success) {
        setPinRequired(Boolean(data.pin_required));
        setPinEnvLocked(Boolean(data.pin_env_locked));
        setAdminUnlocked(true);
        setRemoteConfig(data.config);
        setConfigForm({ ...data.config, new_admin_pin: '' });
      }
    } catch (e) {
      console.error('Failed to fetch admin config:', e);
    }
  };

  const handleVerifyPin = async (e) => {
    e.preventDefault();
    setPinError('');
    try {
      const res = await fetch('/api/admin/verify-pin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin: pinInput })
      });
      const data = await res.json();
      if (res.ok && data.valid) {
        try { sessionStorage.setItem('ff_admin_pin', pinInput); } catch {}
        setAdminPin(pinInput);
        setPinInput('');
        setAdminUnlocked(true);
        setTimeout(() => {
          fetchAdminStats(pinInput);
          fetchAdminQuestions(1, adminSearch, adminSubjFilter, adminChapFilter, pinInput);
          fetchAdminConfigWithPin(pinInput);
        }, 0);
      } else {
        setPinError(data.error || 'Invalid Admin PIN');
      }
    } catch {
      setPinError('Unable to verify PIN');
    }
  };

  const fetchAdminConfigWithPin = async (pinOverride) => {
    const res = await fetch('/api/admin/app-config', { headers: pinOverride ? { 'x-admin-pin': pinOverride } : {} });
    const data = await res.json();
    if (res.ok && data.success) {
      setRemoteConfig(data.config);
      setConfigForm({ ...data.config, new_admin_pin: '' });
    }
  };

  const handleSaveAppConfig = async (e) => {
    e.preventDefault();
    if (!configForm) return;
    setConfigSaveMsg('Saving...');
    try {
      const payload = { ...configForm };
      if (!configForm.new_admin_pin?.trim()) delete payload.new_admin_pin;
      const res = await adminFetch('/api/admin/app-config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setRemoteConfig(data.config);
        setPinRequired(Boolean(data.pin_required));
        if (configForm.new_admin_pin?.trim() && !pinEnvLocked) {
          const nextPin = configForm.new_admin_pin.trim();
          setAdminPin(nextPin);
          try { sessionStorage.setItem('ff_admin_pin', nextPin); } catch {}
        }
        setConfigForm({ ...data.config, new_admin_pin: '' });
        setConfigSaveMsg('Pushed live to Web & Android!');
        try { window.FocusFlowAndroid?.syncRemoteConfig?.(); } catch {}
        fetchAnalytics();
        setTimeout(() => setConfigSaveMsg(''), 3500);
      } else {
        setConfigSaveMsg(data.error || 'Save failed');
      }
    } catch {
      setConfigSaveMsg('Save error');
    }
  };

  const fetchAdminStats = async (pinOverride) => {
    try {
      const res = pinOverride !== undefined
        ? await fetch('/api/admin/system-stats', { headers: pinOverride ? { 'x-admin-pin': pinOverride } : {} })
        : await adminFetch('/api/admin/system-stats');
      const data = await res.json();
      if (res.ok && data.success) {
        setAdminStats(data.stats);
        setAdminUnlocked(true);
      }
    } catch (e) {
      console.error('Failed to fetch admin stats:', e);
    }
  };

  const fetchAdminQuestions = async (page = 1, search = '', subject = 'All', chapter = 'All', pinOverride) => {
    try {
      let url = `/api/admin/questions?page=${page}&limit=15`;
      if (search) url += `&search=${encodeURIComponent(search)}`;
      if (subject && subject !== 'All') url += `&subject=${encodeURIComponent(subject)}`;
      if (chapter && chapter !== 'All') url += `&chapter=${encodeURIComponent(chapter)}`;
      
      const res = pinOverride !== undefined
        ? await fetch(url, { headers: pinOverride ? { 'x-admin-pin': pinOverride } : {} })
        : await adminFetch(url);
      const data = await res.json();
      if (res.ok && data.success) {
        setAdminQuestions(data.questions);
        setAdminPage(data.page);
        setAdminTotalPages(data.total_pages);
      }
    } catch (e) {
      console.error('Failed to fetch admin questions:', e);
    }
  };

  const startQuizRequest = async (url, offlineLoader, errorLabel) => {
    setLoading(true);
    try {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        setIsOffline(true);
        const off = await offlineLoader();
        if (off?.success) initQuiz(off);
        else alert(off?.error || errorLabel);
        return;
      }
      const res = await authFetchWithTimeout(url);
      const data = await res.json();
      if (res.ok && data.success) {
        setIsOffline(false);
        initQuiz(data);
      } else {
        alert(data.error || errorLabel);
      }
    } catch {
      setIsOffline(true);
      try {
        const off = await offlineLoader();
        if (off?.success) initQuiz(off);
        else alert(errorLabel);
      } catch {
        alert(errorLabel);
      }
    } finally {
      setLoading(false);
    }
  };

  const startDailyQuiz = (day) =>
    startQuizRequest(
      `/api/quiz/daily?day=${day}&subject=${encodeURIComponent(dailySubject)}&priority=${dailyP1Only ? '1' : 'all'}`,
      () => offlineEngine.daily({ day, subject: dailySubject, priority: dailyP1Only ? '1' : 'all' }),
      'Failed to load daily quiz'
    );

  const startCustomQuiz = () => {
    if (customChapters.length === 0 && customSubjects.length === 0) {
      alert('Select at least one chapter or subject.');
      return;
    }
    return startQuizRequest(
      `/api/quiz/custom?subjects=${encodeURIComponent(customSubjects.join(','))}&chapters=${encodeURIComponent(customChapters.join(','))}&count=${customCount}&priority=${encodeURIComponent(customPriority)}&duration=${customDuration}`,
      () => offlineEngine.custom({
        subjects: customSubjects,
        chapters: customChapters,
        count: customCount,
        priority: customPriority,
        duration: customDuration
      }),
      'Failed to load custom drill'
    );
  };

  const startMistakeQuiz = () =>
    startQuizRequest(
      `/api/quiz/mistakes?mode=${encodeURIComponent(vaultMode)}&tag=${encodeURIComponent(vaultTagFilter)}&limit=30`,
      () => offlineEngine.mistakesQuiz({ mode: vaultMode, tag: vaultTagFilter, limit: 30 }),
      'Failed to load mistake quiz'
    );

  const startRetryWrongUnattempted = async (attempt) => {
    setLoading(true);
    try {
      const retryQuiz = await offlineEngine.retryAttempt(attempt);
      if (!retryQuiz?.questions?.length) {
        alert('All questions in this test were already answered correctly!');
        return;
      }
      initQuiz(retryQuiz);
    } catch {
      alert('Failed to build retry test for wrong & unattempted questions.');
    } finally {
      setLoading(false);
    }
  };

  const startChapterQuiz = (chapterId, testNum = 1, priority = chapterPriorityFilter) =>
    startQuizRequest(
      `/api/quiz/chapter?chapter_id=${chapterId}&test_num=${testNum}&priority=${encodeURIComponent(priority)}`,
      () => offlineEngine.chapter({ chapter_id: chapterId, test_num: testNum, priority }),
      'Failed to load chapter test'
    );

  const startWeeklyQuiz = (week) =>
    startQuizRequest(
      `/api/quiz/weekly?week=${week}`,
      () => offlineEngine.weekly({ week }),
      'Failed to load weekly test'
    );

  const startFullMock = () =>
    startQuizRequest(
      '/api/quiz/full-mock',
      () => offlineEngine.fullMock(),
      'Failed to load full mock test'
    );

  const initQuiz = (quizData) => {
    if (!quizData?.questions?.length) {
      alert('No questions are currently available for this test.');
      return;
    }

    setCurrentQuiz(quizData);
    setCurrentQIndex(0);
    setUserAnswers({});
    
    const initStatus = {};
    quizData.questions.forEach((q, idx) => {
      initStatus[q.id] = idx === 0 ? 'not_answered' : 'not_visited';
    });
    setQuestionStatus(initStatus);

    const firstSubj = quizData.questions[0]?.subject || 'Chemistry';
    setActiveSubjectTab(firstSubj);

    setTimeLeftSeconds(quizData.duration_minutes * 60);
    setTimeSpentSeconds(0);
    setQuestionTimes({});
    setIsPaused(false);
    setQuizState('running');
    setQuizResult(null);
  };

  const selectOption = (qId, optionKey) => {
    setUserAnswers(prev => ({ ...prev, [qId]: optionKey }));
    setQuestionStatus(prev => {
      const currentSt = prev[qId];
      if (currentSt === 'review' || currentSt === 'ans_review') {
        return { ...prev, [qId]: 'ans_review' };
      }
      return { ...prev, [qId]: 'answered' };
    });
  };

  const clearOption = (qId) => {
    setUserAnswers(prev => {
      const copy = { ...prev };
      delete copy[qId];
      return copy;
    });
    setQuestionStatus(prev => {
      const currentSt = prev[qId];
      if (currentSt === 'ans_review' || currentSt === 'review') {
        return { ...prev, [qId]: 'review' };
      }
      return { ...prev, [qId]: 'not_answered' };
    });
  };

  const saveAndNext = (qId) => {
    const isAnswered = !!userAnswers[qId];
    setQuestionStatus(prev => {
      const cur = prev[qId];
      if (cur === 'review' || cur === 'ans_review') {
        return { ...prev, [qId]: isAnswered ? 'ans_review' : 'review' };
      }
      return { ...prev, [qId]: isAnswered ? 'answered' : 'not_answered' };
    });
    navigateNext();
  };

  const saveAndMarkForReview = (qId) => {
    const isAnswered = !!userAnswers[qId];
    setQuestionStatus(prev => ({
      ...prev,
      [qId]: isAnswered ? 'ans_review' : 'review'
    }));
    navigateNext();
  };

  const markForReviewAndNext = (qId) => {
    const isAnswered = !!userAnswers[qId];
    setQuestionStatus(prev => ({
      ...prev,
      [qId]: isAnswered ? 'ans_review' : 'review'
    }));
    navigateNext();
  };

  const navigateToQ = (index) => {
    setCurrentQIndex(index);
    const qId = currentQuiz.questions[index].id;
    if (questionStatus[qId] === 'not_visited') {
      setQuestionStatus(prev => ({ ...prev, [qId]: 'not_answered' }));
    }
    const qSubj = currentQuiz.questions[index].subject;
    if (qSubj) setActiveSubjectTab(qSubj);
  };

  const navigateNext = () => {
    if (currentQIndex < currentQuiz.questions.length - 1) {
      navigateToQ(currentQIndex + 1);
    }
  };

  const navigatePrev = () => {
    if (currentQIndex > 0) {
      navigateToQ(currentQIndex - 1);
    }
  };

  const handleAutoSubmit = () => {
    submitQuiz();
  };

  const submitQuiz = async () => {
    setShowSubmitModal(false);
    setIsPaused(false);
    setLoading(true);
    const payload = {
      client_attempt_id: 'att_' + Date.now(),
      date: new Date().toISOString(),
      quiz_title: currentQuiz.quiz_title,
      user_answers: userAnswers,
      questions: currentQuiz.questions,
      time_spent_seconds: timeSpentSeconds,
      question_times: questionTimes
    };
    try {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new Error('offline');
      const res = await authFetchWithTimeout('/api/submit-test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setIsOffline(false);
        saveCachedAttempt(data.result);
        setQuizResult(data.result);
        setQuizState('reviewing');
        fetchAnalytics();
        fetchProgress();
        fetchBookmarks();
        return;
      }
      alert(data.error || 'Error submitting test');
    } catch {
      setIsOffline(true);
      const off = offlineEngine.submitTest(payload);
      setPendingSyncCount(getPendingSyncCount());
      setQuizResult(off.result);
      setQuizState('reviewing');
      fetchAnalytics();
      fetchProgress();
      fetchBookmarks();
    } finally {
      setLoading(false);
    }
  };

  const formatTimer = (totalSeconds) => {
    const h = Math.floor(totalSeconds / 3600);
    const m = Math.floor((totalSeconds % 3600) / 60);
    const s = totalSeconds % 60;
    return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const getStatusCounts = () => {
    if (!currentQuiz) return { answered: 0, not_answered: 0, review: 0, ans_review: 0, not_visited: 0 };
    const counts = { answered: 0, not_answered: 0, review: 0, ans_review: 0, not_visited: 0 };
    currentQuiz.questions.forEach(q => {
      const st = questionStatus[q.id] || 'not_visited';
      counts[st] = (counts[st] || 0) + 1;
    });
    return counts;
  };

  // Admin question modal handlers
  const openAddQuestionModal = () => {
    setEditingQuestion(null);
    setQFormData({
      q_text: '',
      optionA: '',
      optionB: '',
      optionC: '',
      optionD: '',
      correct_ans: 'A',
      subject: 'Chemistry',
      chapter: 'Mole Concept & Stoichiometry',
      priority: 1,
      explanation: ''
    });
    setShowQuestionModal(true);
  };

  const openEditQuestionModal = (q) => {
    const optMap = Object.fromEntries(normalizeOptions(q.options).map(o => [o.key, o.text]));
    setEditingQuestion(q);
    setQFormData({
      id: q.id,
      q_text: q.q_text || '',
      optionA: optMap.A || '',
      optionB: optMap.B || '',
      optionC: optMap.C || '',
      optionD: optMap.D || '',
      correct_ans: q.correct_ans || 'A',
      subject: q.subject || 'Chemistry',
      chapter: q.chapter || 'Mole Concept & Stoichiometry',
      priority: q.priority || 1,
      explanation: q.explanation || ''
    });
    setShowQuestionModal(true);
  };

  const handleSaveQuestion = async (e) => {
    e.preventDefault();
    const payload = {
      id: editingQuestion ? editingQuestion.id : undefined,
      q_text: qFormData.q_text,
      options: {
        A: qFormData.optionA,
        B: qFormData.optionB,
        C: qFormData.optionC,
        D: qFormData.optionD
      },
      correct_ans: qFormData.correct_ans,
      subject: qFormData.subject,
      chapter: qFormData.chapter,
      priority: parseInt(qFormData.priority),
      explanation: qFormData.explanation,
      paper_info: editingQuestion?.paper_info || 'Custom Admin Question'
    };

    try {
      const res = await adminFetch('/api/admin/question', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (data.success) {
        setShowQuestionModal(false);
        fetchAdminQuestions(adminPage, adminSearch, adminSubjFilter, adminChapFilter);
        fetchAdminStats();
        fetchChapters();
      } else {
        alert(data.error || 'Failed to save question');
      }
    } catch (e) {
      alert('Error saving question');
    }
  };

  const handleDeleteQuestion = async (qId) => {
    if (!confirm('Are you sure you want to delete this question?')) return;
    try {
      const res = await adminFetch(`/api/admin/question/${qId}`, { method: 'DELETE' });
      const data = await res.json();
      if (data.success) {
        fetchAdminQuestions(adminPage, adminSearch, adminSubjFilter, adminChapFilter);
        fetchAdminStats();
        fetchChapters();
      }
    } catch (e) {
      alert('Error deleting question');
    }
  };

  const handleResetAttempts = async () => {
    if (!confirm('WARNING: This will permanently delete all saved test attempts! Proceed?')) return;
    try {
      clearOfflineAttemptsCache();
      setPendingSyncCount(getPendingSyncCount());
      const res = await adminFetch('/api/admin/reset-attempts', { method: 'POST' });
      const data = await res.json();
      if (res.ok && data.success) {
        alert('All attempt history has been reset.');
        fetchAnalytics();
        fetchProgress();
        fetchAdminStats();
        fetchBookmarks();
      }
    } catch (e) {
      alert('Error resetting attempts');
    }
  };

  return (
    <div className="min-h-screen bg-[#121212] text-zinc-100 flex flex-col antialiased overflow-x-hidden w-full font-sans">
      {/* Top Navbar */}
      <header className="bg-[#18181b] border-b border-zinc-800 sticky top-0 z-40 w-full">
        <div className="max-w-7xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400 font-mono font-bold text-sm">
              FF
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-sm tracking-tight text-zinc-100">FocusFlow JEE 2027</span>
                <span className="text-[10px] font-mono bg-zinc-800 text-zinc-400 border border-zinc-700/60 px-2 py-0.5 rounded">
                  {authUser ? authUser.name : 'Guest'}
                </span>
              </div>
              <p className="text-[11px] text-zinc-400">JEE Main January Session 1 Revision Engine</p>
            </div>
          </div>

          {/* Navigation Controls */}
          {quizState === 'idle' && (
            <div className="flex flex-wrap items-center gap-1 bg-[#121212] p-1 rounded-lg border border-zinc-800 text-xs font-medium">
              {remoteConfig?.feature_flags?.daily !== false && (
              <button
                onClick={() => setActiveTab('daily')}
                className={`px-3 py-1.5 rounded-md transition flex items-center gap-1.5 ${
                  activeTab === 'daily' ? 'bg-zinc-800 text-emerald-400 border border-zinc-700/60 font-semibold' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Zap className="w-3.5 h-3.5 text-emerald-400" />
                Daily Test
              </button>
              )}
              {remoteConfig?.feature_flags?.chapter !== false && (
              <button
                onClick={() => setActiveTab('chapter')}
                className={`px-3 py-1.5 rounded-md transition flex items-center gap-1.5 ${
                  activeTab === 'chapter' ? 'bg-zinc-800 text-emerald-400 border border-zinc-700/60 font-semibold' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <BookOpen className="w-3.5 h-3.5 text-sky-400" />
                Chapter Tests
              </button>
              )}
              {remoteConfig?.feature_flags?.weekly !== false && (
              <button
                onClick={() => setActiveTab('weekly')}
                className={`px-3 py-1.5 rounded-md transition flex items-center gap-1.5 ${
                  activeTab === 'weekly' ? 'bg-zinc-800 text-emerald-400 border border-zinc-700/60 font-semibold' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Award className="w-3.5 h-3.5 text-amber-400" />
                Weekly Tests
              </button>
              )}
              {remoteConfig?.feature_flags?.mock !== false && (
              <button
                onClick={() => setActiveTab('mock')}
                className={`px-3 py-1.5 rounded-md transition flex items-center gap-1.5 ${
                  activeTab === 'mock' ? 'bg-zinc-800 text-emerald-400 border border-zinc-700/60 font-semibold' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Target className="w-3.5 h-3.5 text-indigo-400" />
                75-Q Mock
              </button>
              )}
              {remoteConfig?.feature_flags?.mistakes !== false && (
              <button
                onClick={() => setActiveTab('mistakes')}
                className={`px-3 py-1.5 rounded-md transition flex items-center gap-1.5 ${
                  activeTab === 'mistakes' ? 'bg-zinc-800 text-emerald-400 border border-zinc-700/60 font-semibold' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Bookmark className="w-3.5 h-3.5 text-amber-400" />
                Mistake Vault
                {vaultData && (vaultData.mistakes.length + vaultData.bookmarks.length > 0) && (
                  <span className="bg-amber-500/20 text-amber-300 text-[10px] font-mono px-1.5 rounded">
                    {new Set([...vaultData.mistakes.map(m => m.question.id), ...vaultData.bookmarks.map(b => b.q_id)]).size}
                  </span>
                )}
              </button>
              )}
              {remoteConfig?.feature_flags?.progress !== false && (
              <button
                onClick={() => setActiveTab('progress')}
                className={`px-3 py-1.5 rounded-md transition flex items-center gap-1.5 ${
                  activeTab === 'progress' ? 'bg-zinc-800 text-emerald-400 border border-zinc-700/60 font-semibold' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Layers className="w-3.5 h-3.5 text-teal-400" />
                Progress Tracker
              </button>
              )}
              {remoteConfig?.feature_flags?.analytics !== false && (
              <button
                onClick={() => setActiveTab('analytics')}
                className={`px-3 py-1.5 rounded-md transition flex items-center gap-1.5 ${
                  activeTab === 'analytics' ? 'bg-zinc-800 text-emerald-400 border border-zinc-700/60 font-semibold' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <BarChart2 className="w-3.5 h-3.5 text-purple-400" />
                Analytics
              </button>
              )}
              <button
                onClick={() => setActiveTab('admin')}
                className={`px-3 py-1.5 rounded-md transition flex items-center gap-1.5 ${
                  activeTab === 'admin' ? 'bg-zinc-800 text-emerald-400 border border-zinc-700/60 font-semibold' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Sliders className="w-3.5 h-3.5 text-rose-400" />
                Admin
              </button>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            {isOffline ? (
              <span className="text-[11px] bg-amber-500/15 text-amber-300 border border-amber-500/30 px-2.5 py-1.5 rounded-md flex items-center gap-1.5 font-mono">
                <WifiOff className="w-3 h-3" />
                <span>Offline ({offlineBankCount ? `${offlineBankCount} Qs` : 'Local'})</span>
              </span>
            ) : pendingSyncCount > 0 ? (
              <button
                onClick={syncQueuedUpdates}
                className="text-[11px] bg-sky-500/15 hover:bg-sky-500/25 text-sky-300 border border-sky-500/30 px-2.5 py-1.5 rounded-md flex items-center gap-1.5 font-mono transition"
              >
                <RefreshCw className="w-3 h-3" />
                <span>Sync {pendingSyncCount}</span>
              </button>
            ) : offlineBankCount ? (
              <span className="hidden sm:inline-flex text-[10px] text-emerald-400/90 bg-emerald-500/10 border border-emerald-500/20 px-2 py-1 rounded font-mono">
                Offline Ready ({offlineBankCount} Qs)
              </span>
            ) : null}
            {typeof window !== 'undefined' && window.FocusFlowAndroid && (
              <button
                onClick={() => window.FocusFlowAndroid.openNativeSettings?.()}
                className="text-xs bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 px-3 py-1.5 rounded-md border border-emerald-500/30 flex items-center gap-1.5 transition font-mono"
              >
                <Smartphone className="w-3 h-3" />
                <span>App Settings</span>
              </button>
            )}
            <button
              onClick={() => {
                setAuthError('');
                setSyncMessage('');
                setShowAuthModal(true);
              }}
              className={`text-xs px-3 py-1.5 rounded-md border flex items-center gap-1.5 transition font-mono ${
                authUser
                  ? 'bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                  : 'bg-zinc-800 hover:bg-zinc-700 text-zinc-200 border-zinc-700/70'
              }`}
            >
              <User className="w-3.5 h-3.5" />
              <span>{authUser ? authUser.name : 'Sign In / Sync'}</span>
            </button>
            <a
              href="/jee-2027-plan-review.html"
              target="_blank"
              rel="noreferrer"
              className="text-xs bg-zinc-800 hover:bg-zinc-700 text-zinc-300 px-3 py-1.5 rounded-md border border-zinc-700/70 flex items-center gap-1.5 transition font-mono"
            >
              <span>50-Day Schedule</span>
              <ExternalLink className="w-3 h-3 text-zinc-400" />
            </a>
          </div>
        </div>
      </header>

      {remoteConfig?.announcement_banner && (
        <div className="bg-amber-500/10 border-b border-amber-500/20 px-4 py-2 text-center text-xs font-mono text-amber-300 flex items-center justify-center gap-2">
          <Bell className="w-3.5 h-3.5 shrink-0" />
          <span>{remoteConfig.announcement_banner}</span>
        </div>
      )}

      {/* Main Container */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 py-6 overflow-x-hidden">
        {loading && (
          <div className="flex flex-col items-center justify-center py-24">
            <div className="w-8 h-8 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin"></div>
            <p className="mt-4 text-xs font-mono text-zinc-400">Initializing practice session...</p>
          </div>
        )}

        {/* ----------------- MAINTENANCE NOTICE ----------------- */}
        {!loading && quizState === 'idle' && remoteConfig?.maintenance_mode && activeTab !== 'admin' && (
          <div className="bg-[#18181b] border border-amber-500/30 rounded-xl p-8 text-center space-y-3 max-w-lg mx-auto my-8">
            <ShieldAlert className="w-8 h-8 text-amber-400 mx-auto" />
            <h2 className="text-base font-bold text-zinc-100">Maintenance Mode Active</h2>
            <p className="text-xs text-zinc-400">{remoteConfig.maintenance_message}</p>
            <button
              onClick={() => setActiveTab('admin')}
              className="text-xs font-mono bg-zinc-800 hover:bg-zinc-700 text-zinc-200 px-4 py-2 rounded-lg border border-zinc-700"
            >
              Open Admin Control
            </button>
          </div>
        )}

        {/* ----------------- LANDING VIEWS ----------------- */}
        {!loading && quizState === 'idle' && (!remoteConfig?.maintenance_mode || activeTab === 'admin') && (
          <div className="space-y-6 w-full">
            {/* VIEW 1: DAILY PRACTICE (PRIMARY DEFAULT LANDING VIEW) */}
            {activeTab === 'daily' && (
              <div className="space-y-6">
                <div className="bg-[#18181b] border border-zinc-800 rounded-xl p-6 shadow-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                    <span className="text-[11px] font-mono font-medium text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-0.5 rounded">
                      Target Daily Test
                    </span>
                    <span className="text-xs text-zinc-400 font-mono">
                      {dailySubject === 'All' ? '30 Questions • 10 Chem / 10 Phys / 10 Maths' : `15 Questions • ${dailySubject} Focus`}
                    </span>
                  </div>

                  <h2 className="text-xl font-semibold text-zinc-100 mb-2">
                    Daily Practice Session (Day {selectedDay})
                  </h2>
                  <p className="text-xs text-zinc-400 leading-relaxed mb-5 max-w-2xl">
                    Generate a practice test from chapters covered up to Day {selectedDay} of your schedule. Priority 1 PYQs (2025/2026) are prioritized.
                  </p>

                  {/* Day Slider */}
                  <div className="bg-[#121212] border border-zinc-800 rounded-lg p-4 mb-4">
                    <div className="flex items-center justify-between text-xs font-mono mb-2">
                      <span className="text-zinc-400">Selected Schedule Day</span>
                      <span className="text-emerald-400 font-bold">Day {selectedDay} / 50</span>
                    </div>
                    <input
                      type="range"
                      min="1"
                      max="50"
                      value={selectedDay}
                      onChange={(e) => setSelectedDay(parseInt(e.target.value))}
                      className="w-full h-1.5 bg-zinc-800 rounded-lg appearance-none cursor-pointer accent-emerald-500"
                    />
                    <div className="flex justify-between text-[10px] text-zinc-500 mt-2 font-mono">
                      <span>Day 1 (Mole & Vectors)</span>
                      <span>Day 15 (Coordination)</span>
                      <span>Day 30 (Thermodynamics)</span>
                      <span>Day 50 (Full Revision)</span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
                    <div className="flex flex-wrap items-center gap-1 bg-[#121212] p-1 rounded-md border border-zinc-800 text-xs font-mono">
                      {['All', 'Chemistry', 'Physics', 'Maths'].map(subj => (
                        <button
                          key={subj}
                          onClick={() => setDailySubject(subj)}
                          className={`px-2.5 py-1 rounded transition ${
                            dailySubject === subj ? 'bg-zinc-800 text-emerald-400 border border-zinc-700/60 font-semibold' : 'text-zinc-400 hover:text-zinc-200'
                          }`}
                        >
                          {subj === 'All' ? 'All (30 Qs)' : `${subj} (15)`}
                        </button>
                      ))}
                    </div>

                    <label className="flex items-center gap-2 text-xs font-mono text-zinc-300 cursor-pointer bg-[#121212] px-3 py-1.5 rounded-md border border-zinc-800">
                      <input
                        type="checkbox"
                        checked={dailyP1Only}
                        onChange={(e) => setDailyP1Only(e.target.checked)}
                        className="accent-emerald-500"
                      />
                      <span>Priority 1 PYQs Only</span>
                    </label>
                  </div>

                  <button
                    onClick={() => startDailyQuiz(selectedDay)}
                    className="bg-emerald-600 hover:bg-emerald-500 text-white font-medium text-xs px-5 py-2.5 rounded-lg transition shadow-sm flex items-center gap-2"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    Start Day {selectedDay} {dailySubject === 'All' ? 'Practice Test (30 Qs)' : `${dailySubject} Test (15 Qs)`}
                  </button>
                </div>

                {/* Dynamic Subject Syllabus Summary Grid */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {[
                    { subj: 'Chemistry', cls: 'text-emerald-400' },
                    { subj: 'Physics', cls: 'text-sky-400' },
                    { subj: 'Maths', cls: 'text-indigo-400' }
                  ].map(({ subj, cls }) => {
                    const active = chapters.filter(c => c.subject === subj && c.day_start <= selectedDay);
                    return (
                      <div key={subj} className="bg-[#18181b] border border-zinc-800 rounded-xl p-4">
                        <div className="flex items-center justify-between mb-1.5">
                          <span className={`text-xs font-mono font-semibold ${cls}`}>{subj} Topics (≤ Day {selectedDay})</span>
                          <span className="text-[10px] font-mono text-zinc-500">{active.length} ch</span>
                        </div>
                        <p className="text-xs text-zinc-300 leading-relaxed">
                          {active.length > 0 ? active.map(c => c.plan_name).join(', ') : 'Loading covered chapters...'}
                        </p>
                      </div>
                    );
                  })}
                </div>

                {/* Custom Chapters & 75Q / 3-Hr Mock Builder */}
                <div className="bg-[#18181b] border border-zinc-800 rounded-xl p-5 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="text-xs font-mono text-sky-400 font-semibold mb-1">Custom Chapter Selection &amp; 75Q / 3-Hr Builder</div>
                      <p className="text-xs text-zinc-400">
                        Pick specific chapters (balanced across selected topics) or subjects, choose Priority Batch, and set count up to 75 Qs / 3 Hrs.
                      </p>
                    </div>

                    <button
                      onClick={() => {
                        setCustomCount(75);
                        setCustomDuration(180);
                      }}
                      className={`text-xs font-mono px-3 py-1.5 rounded-lg border transition flex items-center gap-1.5 ${
                        customCount === 75 && (customDuration === 180 || customDuration === 0)
                          ? 'bg-indigo-600/25 border-indigo-400 text-indigo-300 font-semibold'
                          : 'bg-[#121212] border-zinc-700 text-zinc-300 hover:border-indigo-500/50'
                      }`}
                    >
                      <Clock className="w-3.5 h-3.5 text-indigo-400" />
                      Preset: 75 Qs • 3 Hrs
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
                      {['Chemistry', 'Physics', 'Maths'].map(subj => {
                        const on = customSubjects.includes(subj);
                        return (
                          <button
                            key={subj}
                            onClick={() => setCustomSubjects(prev => on ? prev.filter(s => s !== subj) : [...prev, subj])}
                            className={`px-2.5 py-1.5 rounded border transition ${
                              on ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300' : 'bg-[#121212] border-zinc-800 text-zinc-500'
                            }`}
                          >
                            {subj}
                          </button>
                        );
                      })}

                      <select
                        value={customCount}
                        onChange={(e) => {
                          const n = parseInt(e.target.value, 10);
                          setCustomCount(n);
                          if (n === 75 && customDuration === 0) setCustomDuration(180);
                        }}
                        className="bg-[#121212] border border-zinc-800 text-zinc-200 rounded px-2.5 py-1.5"
                      >
                        {[10, 20, 30, 45, 75].map(n => <option key={n} value={n}>{n} Qs</option>)}
                      </select>

                      <select
                        value={customDuration}
                        onChange={(e) => setCustomDuration(parseInt(e.target.value, 10))}
                        className="bg-[#121212] border border-zinc-800 text-zinc-200 rounded px-2.5 py-1.5"
                      >
                        <option value={0}>{customCount === 75 ? 'Auto (3 Hrs / 180m)' : `Auto (${Math.max(10, Math.round(customCount * 1.5))}m)`}</option>
                        <option value={30}>30 mins</option>
                        <option value={60}>1 Hr (60m)</option>
                        <option value={90}>1.5 Hrs (90m)</option>
                        <option value={120}>2 Hrs (120m)</option>
                        <option value={180}>3 Hrs (180m)</option>
                      </select>

                      <select
                        value={customPriority}
                        onChange={(e) => setCustomPriority(e.target.value)}
                        className="bg-[#121212] border border-zinc-800 text-zinc-200 rounded px-2.5 py-1.5"
                      >
                        <option value="all">All Priorities</option>
                        <option value="1">P1: Most Expected (2025–26)</option>
                        <option value="2">P2: High Yield (2024)</option>
                        <option value="3">P3: Standard (≤2023)</option>
                      </select>
                    </div>

                    <button
                      onClick={startCustomQuiz}
                      className="bg-sky-600 hover:bg-sky-500 text-white font-sans text-xs font-medium px-4 py-2 rounded-lg transition flex items-center gap-1.5"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      Launch Custom ({customCount} Qs • {(customDuration || (customCount === 75 ? 180 : Math.max(10, Math.round(customCount * 1.5)))) === 180 ? '3 Hrs' : `${customDuration || Math.max(10, Math.round(customCount * 1.5))}m`})
                    </button>
                  </div>

                  {/* Multi-Chapter Selection Bar */}
                  <div className="bg-[#121212] border border-zinc-800/90 rounded-lg p-3 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-zinc-300 font-semibold">
                          Chapters ({customChapters.length === 0 ? 'All in Selected Subjects' : `${customChapters.length} Selected`})
                        </span>
                        <input
                          type="text"
                          value={customChapterQuery}
                          onChange={(e) => setCustomChapterQuery(e.target.value)}
                          placeholder="Filter chapters..."
                          className="bg-[#18181b] border border-zinc-800 rounded px-2.5 py-1 text-[11px] text-zinc-200 focus:outline-none focus:border-sky-500 w-36"
                        />
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setCustomChapters(chapters.filter(c => customSubjects.includes(c.subject) && c.day_start <= selectedDay).map(c => c.id))}
                          className="px-2 py-0.5 rounded bg-zinc-800 hover:bg-zinc-700 text-emerald-300 border border-zinc-700/60"
                        >
                          Select ≤ Day {selectedDay}
                        </button>
                        <button
                          type="button"
                          onClick={() => setCustomChapters(chapters.filter(c => customSubjects.includes(c.subject)).map(c => c.id))}
                          className="px-2 py-0.5 rounded bg-zinc-800 hover:bg-zinc-700 text-sky-300 border border-zinc-700/60"
                        >
                          Select Visible
                        </button>
                        {customChapters.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setCustomChapters([])}
                            className="px-2 py-0.5 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-400 border border-zinc-700/60"
                          >
                            Clear
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="max-h-36 overflow-y-auto flex flex-wrap gap-1.5 pr-1">
                      {chapters
                        .filter(c => customSubjects.includes(c.subject))
                        .filter(c => !customChapterQuery || c.plan_name.toLowerCase().includes(customChapterQuery.toLowerCase()))
                        .map(ch => {
                          const picked = customChapters.includes(ch.id);
                          return (
                            <button
                              key={ch.id}
                              type="button"
                              onClick={() => setCustomChapters(prev => picked ? prev.filter(id => id !== ch.id) : [...prev, ch.id])}
                              className={`text-[11px] font-mono px-2.5 py-1 rounded border transition text-left ${
                                picked
                                  ? 'bg-sky-500/20 border-sky-500/50 text-sky-200 font-semibold'
                                  : 'bg-[#18181b] border-zinc-800 text-zinc-400 hover:text-zinc-200 hover:border-zinc-700'
                              }`}
                            >
                              {ch.plan_name} <span className="text-[10px] opacity-70">({ch.total_questions})</span>
                            </button>
                          );
                        })}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* VIEW 2: CHAPTER TESTS (25-QUESTION SPLIT) */}
            {activeTab === 'chapter' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 bg-[#18181b] p-4 rounded-xl border border-zinc-800">
                  <div>
                    <h2 className="text-base font-semibold text-zinc-100">Chapter-Wise Practice Tests</h2>
                    <p className="text-xs text-zinc-400">Select Priority Batch &amp; test set (25 Qs per test) to practice authentic chapter PYQs</p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-2.5" />
                      <input
                        type="text"
                        placeholder="Search chapter..."
                        value={chapterSearch}
                        onChange={(e) => setChapterSearch(e.target.value)}
                        className="bg-[#121212] border border-zinc-800 rounded-md pl-8 pr-3 py-1.5 text-xs text-zinc-200 focus:outline-none focus:border-emerald-500 w-44 font-mono"
                      />
                    </div>

                    <div className="flex items-center gap-1 bg-[#121212] p-1 rounded-md border border-zinc-800 text-xs font-mono">
                      {[
                        ['all', 'All Priorities'],
                        ['1', 'P1 (25–26)'],
                        ['2', 'P2 (2024)'],
                        ['3', 'P3 (≤23)']
                      ].map(([pr, lbl]) => (
                        <button
                          key={pr}
                          onClick={() => setChapterPriorityFilter(pr)}
                          className={`px-2 py-1 rounded transition ${
                            chapterPriorityFilter === pr ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40 font-semibold' : 'text-zinc-400 hover:text-zinc-200'
                          }`}
                        >
                          {lbl}
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center gap-1 bg-[#121212] p-1 rounded-md border border-zinc-800 text-xs font-mono">
                      {['All', 'Chemistry', 'Physics', 'Maths'].map(subj => (
                        <button
                          key={subj}
                          onClick={() => setChapterSubjectFilter(subj)}
                          className={`px-2.5 py-1 rounded transition ${
                            chapterSubjectFilter === subj ? 'bg-zinc-800 text-emerald-400 border border-zinc-700/60 font-semibold' : 'text-zinc-400 hover:text-zinc-200'
                          }`}
                        >
                          {subj}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {chapters
                    .filter(c => chapterSubjectFilter === 'All' || c.subject === chapterSubjectFilter)
                    .filter(c => c.plan_name.toLowerCase().includes(chapterSearch.toLowerCase()))
                    .map(ch => {
                      const p1Count = ch.p1_count ?? ch.most_expected_count ?? 0;
                      const p2Count = ch.p2_count ?? 0;
                      const p3Count = ch.p3_count ?? Math.max(0, (ch.total_questions || 0) - p1Count - p2Count);
                      const activeCount = chapterPriorityFilter === '1' ? p1Count
                        : chapterPriorityFilter === '2' ? p2Count
                        : chapterPriorityFilter === '3' ? p3Count
                        : (ch.total_questions || 0);
                      const totalTests = Math.ceil(activeCount / 25);

                      return (
                        <div
                          key={ch.id}
                          className="bg-[#18181b] border border-zinc-800 hover:border-zinc-700 rounded-xl p-4 transition flex flex-col justify-between"
                        >
                          <div>
                            <div className="flex items-center justify-between mb-2">
                              <span className={`text-[10px] font-mono px-2 py-0.5 rounded border ${
                                ch.subject === 'Chemistry' ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30' :
                                ch.subject === 'Physics' ? 'bg-sky-500/10 text-sky-400 border-sky-500/30' :
                                'bg-indigo-500/10 text-indigo-400 border-indigo-500/30'
                              }`}>
                                {ch.subject}
                              </span>
                              <span className="text-[10px] font-mono text-zinc-500">Days {ch.day_start}–{ch.day_end}</span>
                            </div>

                            <h3 className="font-semibold text-zinc-100 text-xs mb-2.5 line-clamp-2">
                              {ch.plan_name}
                            </h3>

                            <div className="flex flex-wrap items-center gap-2 text-[11px] text-zinc-400 mb-3 font-mono">
                              <span>Total: <strong className="text-zinc-200">{ch.total_questions}</strong></span>
                              <span className="text-emerald-400">P1: <strong>{p1Count}</strong></span>
                              <span className="text-amber-300">P2: <strong>{p2Count}</strong></span>
                              <span className="text-sky-300">P3: <strong>{p3Count}</strong></span>
                            </div>
                          </div>

                          {/* Multiple 25-Question Test Buttons */}
                          <div className="space-y-2 pt-2 border-t border-zinc-800/80">
                            {totalTests === 0 ? (
                              <div className="text-[11px] text-zinc-500 font-mono py-2">
                                {chapterPriorityFilter === 'all' ? 'No questions available in bank yet' : `No Priority ${chapterPriorityFilter} questions in this chapter`}
                              </div>
                            ) : (
                              <>
                                <div className="text-[10px] text-zinc-400 font-mono flex justify-between">
                                  <span>{chapterPriorityFilter === 'all' ? 'Available Test Sets:' : `Priority ${chapterPriorityFilter} Sets (${activeCount} Qs):`}</span>
                                  <span className="text-emerald-400 font-bold">{totalTests} Tests</span>
                                </div>

                                <div className="grid grid-cols-2 gap-2">
                                  {Array.from({ length: totalTests }, (_, i) => i + 1).map(testNum => {
                                    const qCount = Math.min(25, Math.max(0, activeCount - (testNum - 1) * 25));
                                    return (
                                      <button
                                        key={testNum}
                                        onClick={() => startChapterQuiz(ch.id, testNum, chapterPriorityFilter)}
                                        className="bg-zinc-800 hover:bg-emerald-600/20 hover:border-emerald-500/40 text-zinc-200 hover:text-emerald-300 text-xs font-medium py-2 rounded-lg transition border border-zinc-700/60 flex items-center justify-center gap-1 font-mono"
                                      >
                                        <Play className="w-3 h-3 fill-current text-emerald-400" />
                                        <span>Test {testNum} ({qCount} Qs)</span>
                                      </button>
                                    );
                                  })}
                                </div>
                              </>
                            )}
                          </div>
                        </div>
                      );
                    })}
                </div>
              </div>
            )}

            {/* VIEW 3: WEEKLY TESTS */}
            {activeTab === 'weekly' && (
              <div className="space-y-4">
                <div className="bg-[#18181b] p-6 rounded-xl border border-zinc-800">
                  <h2 className="text-lg font-semibold text-zinc-100 mb-1">Weekly Cumulative Tests</h2>
                  <p className="text-xs text-zinc-400 mb-6">
                    45-question tests covering all syllabus scheduled up to the selected week.
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
                    {[1, 2, 3, 4, 5, 6, 7].map(wk => (
                      <button
                        key={wk}
                        onClick={() => setSelectedWeek(wk)}
                        className={`p-4 rounded-xl border text-left transition ${
                          selectedWeek === wk
                            ? 'bg-zinc-800 border-emerald-500/50 text-zinc-100'
                            : 'bg-[#121212] border-zinc-800 text-zinc-400 hover:border-zinc-700'
                        }`}
                      >
                        <div className="font-bold text-sm text-zinc-100">Week {wk} Test</div>
                        <div className="text-xs text-zinc-400 mt-1 font-mono">Days {(wk-1)*7 + 1} to {wk*7}</div>
                        <div className="text-[11px] text-emerald-400 mt-2 font-mono">45 Qs • 60 Mins</div>
                      </button>
                    ))}
                  </div>

                  <button
                    onClick={() => startWeeklyQuiz(selectedWeek)}
                    className="bg-emerald-600 hover:bg-emerald-500 text-white font-medium text-xs px-5 py-2.5 rounded-lg transition shadow-sm flex items-center gap-2"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    Launch Week {selectedWeek} Test (45 Qs)
                  </button>
                </div>
              </div>
            )}

            {/* VIEW 4: FULL REAL 75-Q MOCK */}
            {activeTab === 'mock' && (
              <div className="bg-[#18181b] p-6 rounded-xl border border-zinc-800 max-w-2xl mx-auto shadow-sm">
                <div className="flex items-center gap-2 text-emerald-400 mb-2">
                  <Target className="w-5 h-5" />
                  <span className="text-xs font-mono font-medium uppercase tracking-wider bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/30">
                    Real CBT Exam Simulation
                  </span>
                </div>
                <h2 className="text-xl font-bold text-zinc-100 mb-2">
                  JEE Main Full Mock Test (75 Questions)
                </h2>
                <p className="text-xs text-zinc-400 leading-relaxed mb-6">
                  Authentic 75-question test (25 Physics, 25 Chemistry, 25 Mathematics) with 180-minute countdown, standard NTA palette, and +4/-1 scoring rules.
                </p>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6 font-mono text-xs">
                  <div className="bg-[#121212] p-3 rounded-lg border border-zinc-800">
                    <span className="text-zinc-500 block text-[10px]">Total Qs</span>
                    <strong className="text-zinc-200">75 Qs</strong>
                  </div>
                  <div className="bg-[#121212] p-3 rounded-lg border border-zinc-800">
                    <span className="text-zinc-500 block text-[10px]">Duration</span>
                    <strong className="text-amber-400">180 Mins</strong>
                  </div>
                  <div className="bg-[#121212] p-3 rounded-lg border border-zinc-800">
                    <span className="text-zinc-500 block text-[10px]">Max Marks</span>
                    <strong className="text-emerald-400">300 Marks</strong>
                  </div>
                  <div className="bg-[#121212] p-3 rounded-lg border border-zinc-800">
                    <span className="text-zinc-500 block text-[10px]">Marking</span>
                    <strong className="text-sky-400">+4 / -1</strong>
                  </div>
                </div>

                <button
                  onClick={startFullMock}
                  className="w-full bg-emerald-600 hover:bg-emerald-500 text-white font-medium py-3 rounded-lg transition shadow-sm flex items-center justify-center gap-2 text-sm"
                >
                  <Play className="w-4 h-4 fill-current" />
                  Begin Full 75-Q Real Mock Test
                </button>
              </div>
            )}

            {/* VIEW 4B: MISTAKE & BOOKMARK VAULT */}
            {activeTab === 'mistakes' && (
              <div className="space-y-4">
                <div className="bg-[#18181b] p-5 rounded-xl border border-zinc-800 flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 mb-1">
                      <h2 className="text-lg font-bold text-zinc-100">Mistake & Bookmark Vault</h2>
                      {vaultData && (
                        <span className={`text-[10px] font-mono px-2 py-0.5 rounded border flex items-center gap-1 ${
                          vaultData.db_mode === 'supabase'
                            ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                            : 'bg-zinc-800 text-zinc-400 border-zinc-700'
                        }`}>
                          <Database className="w-3 h-3" />
                          {vaultData.db_mode === 'supabase' ? 'Supabase DB' : 'Local'}
                        </span>
                      )}
                      {vaultData && (vaultData.redeemed_count > 0) && (
                        <span className="text-[10px] font-mono px-2 py-0.5 rounded border bg-emerald-500/10 text-emerald-300 border-emerald-500/30">
                          {vaultData.redeemed_count} Mastered (2/2)
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-zinc-400">
                      Wrong &amp; unattempted questions auto-enter Spaced Repetition: answer right twice (with a 3-day check after your 1st win) to graduate them.
                    </p>
                  </div>

                  <button
                    onClick={startMistakeQuiz}
                    className="bg-amber-600 hover:bg-amber-500 text-white text-xs font-medium px-4 py-2.5 rounded-lg transition flex items-center gap-2"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    Reattempt Filtered (Up to 30 Qs)
                  </button>
                </div>

                <div className="bg-[#18181b] p-4 rounded-xl border border-zinc-800 flex flex-wrap items-center justify-between gap-3 text-xs font-mono">
                  <div className="flex flex-wrap items-center gap-1 bg-[#121212] p-1 rounded-md border border-zinc-800">
                    {[
                      ['due', `Due Now (${vaultData?.due_count ?? 0})`],
                      ['all', 'All'],
                      ['mistakes', `Active (${vaultData?.mistakes?.length || 0})`],
                      ['bookmarked', `Bookmarked (${vaultData?.bookmarks?.length || 0})`]
                    ].map(([val, label]) => (
                      <button
                        key={val}
                        onClick={() => setVaultMode(val)}
                        className={`px-3 py-1 rounded transition ${
                          vaultMode === val ? 'bg-zinc-800 text-emerald-400 font-semibold' : 'text-zinc-400 hover:text-zinc-200'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-1 bg-[#121212] p-1 rounded-md border border-zinc-800">
                    <button
                      onClick={() => setVaultTagFilter('All')}
                      className={`px-2.5 py-1 rounded ${vaultTagFilter === 'All' ? 'bg-zinc-800 text-zinc-100' : 'text-zinc-400'}`}
                    >
                      All Tags
                    </button>
                    {ERROR_TAGS.map(t => (
                      <button
                        key={t.code}
                        onClick={() => setVaultTagFilter(t.code)}
                        className={`px-2.5 py-1 rounded border transition ${
                          vaultTagFilter === t.code ? t.activeCls : 'border-transparent text-zinc-400 hover:text-zinc-200'
                        }`}
                      >
                        {t.code} • {t.label}
                      </button>
                    ))}
                  </div>
                </div>

                {(() => {
                  const itemsMap = new Map();
                  if (vaultData && (vaultMode === 'due' || vaultMode === 'all' || vaultMode === 'mistakes')) {
                    vaultData.mistakes.forEach(m => {
                      if (vaultMode === 'due' && !m.is_due) return;
                      itemsMap.set(m.question.id, {
                        q: m.question,
                        isMistake: true,
                        lastStatus: m.last_status || (m.last_user_ans ? 'wrong' : 'unattempted'),
                        lastAns: m.last_user_ans,
                        quizTitle: m.quiz_title,
                        streak: m.redemption_streak || 0,
                        dueLabel: m.due_label,
                        isDue: m.is_due,
                        nextReview: m.next_review_at
                      });
                    });
                  }
                  if (vaultData && (vaultMode === 'all' || vaultMode === 'bookmarked')) {
                    vaultData.bookmarks.forEach(b => {
                      const prev = itemsMap.get(b.q_id);
                      itemsMap.set(b.q_id, {
                        q: b.question,
                        isMistake: prev?.isMistake || false,
                        lastStatus: prev?.lastStatus,
                        lastAns: prev?.lastAns,
                        quizTitle: prev?.quizTitle,
                        streak: prev?.streak || 0,
                        dueLabel: prev?.dueLabel,
                        isDue: prev?.isDue,
                        nextReview: prev?.nextReview
                      });
                    });
                  }
                  const list = Array.from(itemsMap.values()).filter(({ q }) => {
                    if (vaultTagFilter === 'All') return true;
                    return (bookmarkMap[q.id]?.tag || '') === vaultTagFilter;
                  });

                  if (list.length === 0) {
                    return (
                      <div className="bg-[#18181b] border border-zinc-800 rounded-xl p-8 text-center text-xs font-mono text-zinc-500">
                        No matching mistakes or bookmarked questions yet. Take a quiz or bookmark tricky PYQs to populate your vault.
                      </div>
                    );
                  }

                  return (
                    <div className="space-y-3">
                      {list.map(({ q, isMistake, lastStatus, lastAns, streak, dueLabel, isDue, nextReview }) => {
                        const meta = bookmarkMap[q.id] || { bookmarked: false, tag: '', note: '' };
                        const expanded = !!expandedVaultIds[q.id];
                        return (
                          <div key={q.id} className="bg-[#18181b] border border-zinc-800 rounded-xl p-4 space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
                                <span className="px-2 py-0.5 rounded bg-zinc-800 text-zinc-300 border border-zinc-700">{q.subject}</span>
                                <span className="text-zinc-400">{q.chapter}</span>
                                {isMistake && (
                                  <span className={`px-2 py-0.5 rounded border text-[10px] ${
                                    lastStatus === 'unattempted' || !lastAns
                                      ? 'bg-amber-500/10 text-amber-300 border-amber-500/20'
                                      : 'bg-rose-500/10 text-rose-300 border-rose-500/20'
                                  }`}>
                                    {lastStatus === 'unattempted' || !lastAns
                                      ? `Unattempted (Ans: ${q.correct_ans || '—'})`
                                      : `Last wrong: ${lastAns} (Ans: ${q.correct_ans || '—'})`}
                                  </span>
                                )}
                                {isMistake && dueLabel && (
                                  <span className={`px-2 py-0.5 rounded border text-[10px] ${
                                    isDue
                                      ? 'bg-amber-500/10 text-amber-300 border-amber-500/30'
                                      : 'bg-sky-500/10 text-sky-300 border-sky-500/30'
                                  }`}>
                                    {dueLabel} • {streak}/2{nextReview && !isDue ? ` (Next ${new Date(nextReview).toLocaleDateString()})` : ''}
                                  </span>
                                )}
                              </div>

                              <div className="flex flex-wrap items-center gap-1.5">
                                {ERROR_TAGS.map(t => (
                                  <button
                                    key={t.code}
                                    onClick={() => saveQuestionMeta(q.id, { tag: meta.tag === t.code ? '' : t.code })}
                                    className={`text-[10px] font-mono px-2 py-1 rounded border transition ${
                                      meta.tag === t.code ? t.activeCls : 'bg-[#121212] border-zinc-800 text-zinc-400 hover:text-zinc-200'
                                    }`}
                                    title={t.label}
                                  >
                                    {t.code}
                                  </button>
                                ))}
                                <button
                                  onClick={() => saveQuestionMeta(q.id, { bookmarked: !meta.bookmarked })}
                                  className={`p-1.5 rounded border transition ${
                                    meta.bookmarked ? 'bg-amber-500/20 border-amber-500/40 text-amber-300' : 'bg-[#121212] border-zinc-800 text-zinc-400'
                                  }`}
                                  title="Toggle Bookmark"
                                >
                                  <Bookmark className={`w-3.5 h-3.5 ${meta.bookmarked ? 'fill-current' : ''}`} />
                                </button>
                              </div>
                            </div>

                            <QuestionText text={q.q_text} className="text-xs sm:text-sm text-zinc-200 leading-relaxed" />
                            <QuestionImages images={q.images} />
                            <OptionImagesPreview options={q.options} correctAns={expanded ? q.correct_ans : ''} />

                            <div className="flex flex-wrap items-center gap-2">
                              <input
                                type="text"
                                defaultValue={meta.note || ''}
                                placeholder="Add 1-line takeaway note (Enter to save)..."
                                onBlur={(e) => {
                                  if (e.target.value !== (meta.note || '')) saveQuestionMeta(q.id, { note: e.target.value });
                                }}
                                onKeyDown={(e) => { if (e.key === 'Enter') e.target.blur(); }}
                                className="flex-1 min-w-[220px] bg-[#121212] border border-zinc-800 rounded px-3 py-1.5 text-xs text-zinc-200 focus:outline-none focus:border-emerald-500"
                              />
                              <button
                                onClick={() => setExpandedVaultIds(prev => ({ ...prev, [q.id]: !expanded }))}
                                className="text-xs font-mono bg-zinc-800 hover:bg-zinc-700 text-zinc-300 px-3 py-1.5 rounded border border-zinc-700"
                              >
                                {expanded ? 'Hide Solution' : 'Show Answer & Solution'}
                              </button>
                            </div>

                            {expanded && (
                              <div className="bg-[#121212] border border-zinc-800 rounded-lg p-3 text-xs space-y-2">
                                <div className="font-mono text-emerald-400">Correct Answer: {q.correct_ans || 'See Solution'}</div>
                                {q.explanation && <div className="text-zinc-300 leading-relaxed whitespace-pre-line break-words"><MathText text={q.explanation} /></div>}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  );
                })()}
              </div>
            )}

            {/* VIEW 5: PROGRESS TRACKER */}
            {activeTab === 'progress' && (
              <div className="space-y-4">
                {progressData ? (
                  <>
                    <div className="bg-[#18181b] p-6 rounded-xl border border-zinc-800 shadow-sm">
                      <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
                        <div>
                          <h2 className="text-lg font-bold text-zinc-100">50-Day Schedule Progress Matrix</h2>
                          <p className="text-xs text-zinc-400 mt-0.5">Track chapter completion and practice mastery across all {progressData.total_chapters} chapters</p>
                        </div>

                        <div className="flex items-center gap-3 font-mono text-xs">
                          <span className="text-emerald-400 font-bold">{progressData.progress_percentage}% Overall Mastery</span>
                        </div>
                      </div>

                      {/* Progress Bar */}
                      <div className="w-full bg-[#121212] h-2.5 rounded-full overflow-hidden border border-zinc-800 mb-6">
                        <div
                          className="bg-emerald-500 h-full rounded-full transition-all duration-500"
                          style={{ width: `${progressData.progress_percentage}%` }}
                        ></div>
                      </div>

                      {/* Mastery Summary Cards */}
                      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 font-mono text-xs">
                        <div className="bg-[#121212] p-3.5 rounded-lg border border-zinc-800">
                          <span className="text-zinc-400 block text-[10px] uppercase">Total Chapters</span>
                          <strong className="text-lg font-bold text-zinc-100">{progressData.total_chapters}</strong>
                        </div>
                        <div className="bg-[#121212] p-3.5 rounded-lg border border-emerald-500/30">
                          <span className="text-emerald-400 block text-[10px] uppercase">Mastered</span>
                          <strong className="text-lg font-bold text-emerald-400">{progressData.mastered_count}</strong>
                        </div>
                        <div className="bg-[#121212] p-3.5 rounded-lg border border-sky-500/30">
                          <span className="text-sky-400 block text-[10px] uppercase">Practicing</span>
                          <strong className="text-lg font-bold text-sky-400">{progressData.practicing_count}</strong>
                        </div>
                        <div className="bg-[#121212] p-3.5 rounded-lg border border-zinc-800">
                          <span className="text-zinc-500 block text-[10px] uppercase">Pending</span>
                          <strong className="text-lg font-bold text-zinc-400">{progressData.pending_count}</strong>
                        </div>
                      </div>
                    </div>

                    {/* Filter & Search Bar */}
                    <div className="flex flex-wrap items-center justify-between gap-3 bg-[#18181b] p-4 rounded-xl border border-zinc-800">
                      <div className="relative">
                        <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-2.5" />
                        <input
                          type="text"
                          placeholder="Search chapter..."
                          value={progressSearch}
                          onChange={(e) => setProgressSearch(e.target.value)}
                          className="bg-[#121212] border border-zinc-800 rounded-md pl-8 pr-3 py-1.5 text-xs text-zinc-200 focus:outline-none focus:border-emerald-500 w-52 font-mono"
                        />
                      </div>

                      <div className="flex items-center gap-1 bg-[#121212] p-1 rounded-md border border-zinc-800 text-xs font-mono">
                        {['All', 'Chemistry', 'Physics', 'Maths'].map(s => (
                          <button
                            key={s}
                            onClick={() => setProgressFilter(s)}
                            className={`px-3 py-1 rounded transition ${
                              progressFilter === s ? 'bg-zinc-800 text-emerald-400 border border-zinc-700/60 font-semibold' : 'text-zinc-400 hover:text-zinc-200'
                            }`}
                          >
                            {s}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Chapter Matrix Table */}
                    <div className="bg-[#18181b] rounded-xl border border-zinc-800 overflow-hidden shadow-sm">
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs font-mono">
                          <thead className="bg-[#121212] text-zinc-400 uppercase text-[10px] border-b border-zinc-800">
                            <tr>
                              <th className="py-3 px-4">Schedule</th>
                              <th className="py-3 px-4">Subject</th>
                              <th className="py-3 px-4">Chapter Name</th>
                              <th className="py-3 px-4">Qs Solved</th>
                              <th className="py-3 px-4">Accuracy</th>
                              <th className="py-3 px-4">Status</th>
                              <th className="py-3 px-4 text-right">Action</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-zinc-800/60">
                            {progressData.matrix
                              .filter(c => progressFilter === 'All' || c.subject === progressFilter)
                              .filter(c => c.plan_name.toLowerCase().includes(progressSearch.toLowerCase()))
                              .map(c => (
                                <tr key={c.id} className="hover:bg-zinc-800/40 transition">
                                  <td className="py-3 px-4 text-zinc-500">Days {c.day_start}–{c.day_end}</td>
                                  <td className="py-3 px-4">
                                    <span className={`px-2 py-0.5 rounded text-[10px] border ${
                                      c.subject === 'Chemistry' ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30' :
                                      c.subject === 'Physics' ? 'bg-sky-500/10 text-sky-400 border-sky-500/30' :
                                      'bg-indigo-500/10 text-indigo-400 border-indigo-500/30'
                                    }`}>
                                      {c.subject}
                                    </span>
                                  </td>
                                  <td className="py-3 px-4 font-sans text-zinc-200 font-medium">{c.plan_name}</td>
                                  <td className="py-3 px-4 text-zinc-300">{c.attempted}</td>
                                  <td className="py-3 px-4 text-amber-400">{c.accuracy}%</td>
                                  <td className="py-3 px-4">
                                    <span className={`px-2 py-0.5 rounded text-[10px] border font-bold ${
                                      c.status === 'Mastered' ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30' :
                                      c.status === 'Practicing' ? 'bg-sky-500/10 text-sky-400 border-sky-500/30' :
                                      'bg-zinc-800 text-zinc-500 border-zinc-700/60'
                                    }`}>
                                      {c.status}
                                    </span>
                                  </td>
                                  <td className="py-3 px-4 text-right">
                                    <button
                                      onClick={() => startChapterQuiz(c.id, 1)}
                                      className="text-[11px] bg-zinc-800 hover:bg-emerald-600/20 hover:border-emerald-500/40 text-zinc-300 hover:text-emerald-300 px-2.5 py-1 rounded transition border border-zinc-700/60"
                                    >
                                      Practice
                                    </button>
                                  </td>
                                </tr>
                              ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </>
                ) : (
                  <p className="text-xs text-zinc-500 font-mono">Loading progress matrix...</p>
                )}
              </div>
            )}

            {/* VIEW 6: ANALYTICS DASHBOARD */}
            {activeTab === 'analytics' && (
              <div className="space-y-4">
                {analyticsData ? (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-2 bg-[#18181b] px-4 py-3 rounded-xl border border-zinc-800 text-xs font-mono">
                      <div className="flex items-center gap-4">
                        <span className="flex items-center gap-1.5 text-amber-400 font-semibold">
                          <Flame className="w-4 h-4" />
                          Streak: {analyticsData.stats.streak_days || 0} day(s)
                        </span>
                        <span className="text-zinc-400">
                          Solved Today: <strong className="text-zinc-100">{analyticsData.stats.questions_today || 0} Qs</strong>
                        </span>
                      </div>
                      <span className={`px-2.5 py-0.5 rounded border flex items-center gap-1.5 ${
                        analyticsData.db_mode === 'supabase'
                          ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                          : 'bg-zinc-800 text-zinc-400 border-zinc-700'
                      }`}>
                        <Database className="w-3.5 h-3.5" />
                        {analyticsData.db_mode === 'supabase' ? 'Supabase DB Connected' : 'Local Storage'}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                      <div className="bg-[#18181b] p-4 rounded-xl border border-zinc-800">
                        <span className="text-xs text-zinc-400 block mb-1">Total Tests Completed</span>
                        <div className="text-2xl font-bold text-zinc-100 font-mono">
                          {analyticsData.stats.total_tests_taken}
                        </div>
                      </div>
                      <div className="bg-[#18181b] p-4 rounded-xl border border-zinc-800">
                        <span className="text-xs text-zinc-400 block mb-1">Total Questions Solved</span>
                        <div className="text-2xl font-bold text-emerald-400 font-mono">
                          {analyticsData.stats.total_questions_attempted}
                        </div>
                      </div>
                      <div className="bg-[#18181b] p-4 rounded-xl border border-zinc-800">
                        <span className="text-xs text-zinc-400 block mb-1">Average Accuracy %</span>
                        <div className="text-2xl font-bold text-amber-400 font-mono">
                          {analyticsData.stats.avg_accuracy_percent}%
                        </div>
                      </div>
                      <div className="bg-[#18181b] p-4 rounded-xl border border-indigo-500/30">
                        <span className="text-xs text-indigo-300 block mb-1">Est. JEE Jan Percentile</span>
                        <div className="text-2xl font-bold text-indigo-400 font-mono">
                          {analyticsData.stats.projected_percentile ? `~${analyticsData.stats.projected_percentile}%` : '—'}
                        </div>
                      </div>
                    </div>

                    {/* 2c: Target Score & Percentile Tracker */}
                    <div className="bg-[#18181b] p-5 rounded-xl border border-zinc-800 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h3 className="text-sm font-bold text-zinc-200">Target Score & JEE Jan Percentile Tracker</h3>
                          <p className="text-[11px] font-mono text-zinc-400">
                            Target: {analyticsData.stats.target_score || 200}/300 ({analyticsData.stats.target_percentile || 99}%ile) • Avg Scaled: {analyticsData.stats.avg_normalized_300 || 0}/300 • Best: {analyticsData.stats.best_normalized_300 || 0}/300
                          </p>
                        </div>
                        <span className="text-xs font-mono px-2.5 py-1 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
                          {Math.min(100, Math.max(0, Math.round(((analyticsData.stats.avg_normalized_300 || 0) / (analyticsData.stats.target_score || 200)) * 100)))}% of Target
                        </span>
                      </div>
                      <div className="w-full h-2.5 bg-[#121212] rounded-full overflow-hidden border border-zinc-800">
                        <div
                          className="h-full bg-gradient-to-r from-emerald-500 to-indigo-500 transition-all duration-500"
                          style={{ width: `${Math.min(100, Math.max(0, Math.round(((analyticsData.stats.avg_normalized_300 || 0) / (analyticsData.stats.target_score || 200)) * 100)))}%` }}
                        />
                      </div>
                      {Array.isArray(analyticsData.score_trend) && analyticsData.score_trend.length > 0 && (
                        <div className="flex flex-wrap gap-2 pt-1 font-mono text-[11px]">
                          {analyticsData.score_trend.slice(0, 6).map(t => (
                            <span key={t.id} className="bg-[#121212] border border-zinc-800 px-2.5 py-1 rounded text-zinc-300">
                              {t.normalized_300}/300 <span className="text-indigo-400">(~{t.estimated_percentile}%ile)</span>
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    {analyticsData.stats.subject_totals && (
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 font-mono text-xs">
                        {['Chemistry', 'Physics', 'Maths'].map(subj => {
                          const s = analyticsData.stats.subject_totals[subj] || { correct: 0, wrong: 0, score: 0, total: 0 };
                          const attempted = s.correct + s.wrong;
                          const acc = attempted > 0 ? Math.round((s.correct / attempted) * 100) : 0;
                          return (
                            <div key={subj} className="bg-[#18181b] p-4 rounded-xl border border-zinc-800 flex items-center justify-between">
                              <div>
                                <div className="text-zinc-400 text-[10px] uppercase">{subj}</div>
                                <div className="text-sm font-bold text-zinc-100 mt-0.5">Net {s.score} pts</div>
                                <div className="text-[11px] text-zinc-500 mt-0.5">{s.correct}✓ / {s.wrong}✗ ({s.total} Qs)</div>
                              </div>
                              <span className="text-base font-bold text-emerald-400">{acc}%</span>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {analyticsData.stats.error_tag_counts && (
                      <div className="bg-[#18181b] p-5 rounded-xl border border-zinc-800">
                        <h3 className="text-sm font-bold text-zinc-200 mb-3">Mistake Root-Cause Breakdown (K / S / A / T)</h3>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono text-xs">
                          {ERROR_TAGS.map(t => (
                            <div key={t.code} className="bg-[#121212] p-3 rounded-lg border border-zinc-800 flex items-center justify-between">
                              <span className="text-zinc-300">{t.code} • {t.label}</span>
                              <strong className="text-zinc-100">{analyticsData.stats.error_tag_counts[t.code] || 0}</strong>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="bg-[#18181b] p-5 rounded-xl border border-zinc-800">
                      <h3 className="text-sm font-bold text-zinc-200 mb-3 flex items-center gap-2">
                        <ShieldAlert className="w-4 h-4 text-amber-400" />
                        Identified Weak Chapters
                      </h3>

                      {Object.keys(analyticsData.stats.weak_chapters || {}).length === 0 ? (
                        <p className="text-xs text-zinc-500 font-mono">No weak chapters flagged yet. Complete more tests to build analytics.</p>
                      ) : (
                        <div className="flex flex-wrap gap-2">
                          {Object.entries(analyticsData.stats.weak_chapters).map(([ch, count]) => (
                            <span key={ch} className="bg-rose-500/10 border border-rose-500/20 text-rose-300 text-xs px-3 py-1 rounded-md flex items-center gap-2 font-mono">
                              <span>{ch}</span>
                              <strong className="text-rose-400 text-[10px] bg-rose-500/20 px-1 rounded">{count}x</strong>
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="bg-[#18181b] p-5 rounded-xl border border-zinc-800">
                      <h3 className="text-sm font-bold text-zinc-200 mb-3">Recent Test History</h3>
                      <div className="space-y-2">
                        {analyticsData.recent_attempts.map(att => {
                          const retryCount = (att.details || []).filter(d => d.status === 'wrong' || d.status === 'unattempted').length;
                          return (
                            <div key={att.id} className="bg-[#121212] p-3 rounded-lg border border-zinc-800 flex flex-wrap items-center justify-between gap-3">
                              <div>
                                <div className="font-semibold text-zinc-200 text-xs">{att.quiz_title}</div>
                                <div className="text-[11px] text-zinc-500 font-mono mt-0.5">
                                  {new Date(att.date).toLocaleDateString()} | Accuracy: {att.accuracy_percent}% | Time: {formatTimer(att.time_spent_seconds)}
                                </div>
                              </div>
                              <div className="flex flex-wrap items-center gap-2 font-mono">
                                <span className="text-xs font-bold text-emerald-400 mr-1">Score: {att.score}/{att.max_marks}</span>
                                {retryCount > 0 && (
                                  <button
                                    onClick={() => startRetryWrongUnattempted(att)}
                                    className="text-[11px] bg-amber-600/20 hover:bg-amber-600/30 text-amber-300 px-2.5 py-1 rounded transition border border-amber-500/30 flex items-center gap-1"
                                    title="Re-attempt only wrong & unattempted questions from this test"
                                  >
                                    <RotateCcw className="w-3 h-3" />
                                    Regive ({retryCount})
                                  </button>
                                )}
                                <button
                                  onClick={() => {
                                    setQuizResult(att);
                                    setQuizState('reviewing');
                                  }}
                                  className="text-[11px] bg-zinc-800 hover:bg-zinc-700 text-zinc-300 px-3 py-1 rounded transition border border-zinc-700/60"
                                >
                                  View Report
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </>
                ) : (
                  <p className="text-xs text-zinc-500 font-mono">Loading analytics data...</p>
                )}
              </div>
            )}

            {/* VIEW 7: ADMIN PANEL */}
            {activeTab === 'admin' && (
              <div className="space-y-6">
                {pinRequired && !adminUnlocked ? (
                  <form onSubmit={handleVerifyPin} className="max-w-sm mx-auto bg-[#18181b] border border-zinc-800 rounded-xl p-6 space-y-4 my-8">
                    <div className="flex items-center gap-2 text-zinc-100 font-bold text-sm">
                      <Lock className="w-4 h-4 text-rose-400" />
                      <span>Admin Control PIN Locked</span>
                    </div>
                    <p className="text-xs text-zinc-400">
                      Enter your Admin PIN to modify questions, reset stats, or push Website & Android updates.
                    </p>
                    <input
                      type="password"
                      value={pinInput}
                      onChange={(e) => setPinInput(e.target.value)}
                      placeholder="Enter Admin PIN..."
                      className="w-full bg-[#121212] border border-zinc-800 rounded-lg px-3 py-2 text-xs text-zinc-100 font-mono focus:outline-none focus:border-emerald-500"
                      autoFocus
                    />
                    {pinError && <p className="text-xs font-mono text-rose-400">{pinError}</p>}
                    <button type="submit" className="w-full bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium py-2 rounded-lg transition">
                      Unlock Admin Panel
                    </button>
                  </form>
                ) : (
                  <>
                    {/* Website & Android Remote Control Center */}
                    {configForm && (
                      <form onSubmit={handleSaveAppConfig} className="bg-[#18181b] p-5 rounded-xl border border-zinc-800 space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 pb-3">
                          <div className="flex items-center gap-2">
                            <Smartphone className="w-4 h-4 text-emerald-400" />
                            <h3 className="text-sm font-bold text-zinc-100">Website & Android App Control Center</h3>
                          </div>
                          <div className="flex items-center gap-2 text-xs font-mono">
                            {configSaveMsg && <span className="text-emerald-400">{configSaveMsg}</span>}
                            {pinRequired && (
                              <button
                                type="button"
                                onClick={() => {
                                  try { sessionStorage.removeItem('ff_admin_pin'); } catch {}
                                  setAdminPin('');
                                  setAdminUnlocked(false);
                                }}
                                className="bg-zinc-800 hover:bg-zinc-700 text-zinc-300 px-2.5 py-1 rounded border border-zinc-700"
                              >
                                Lock Admin
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs font-mono">
                          <div>
                            <label className="text-zinc-400 block mb-1">Target Score (/300)</label>
                            <input
                              type="number"
                              min="40"
                              max="300"
                              value={configForm.target_score ?? 200}
                              onChange={(e) => setConfigForm({ ...configForm, target_score: Number(e.target.value) })}
                              className="w-full bg-[#121212] border border-zinc-800 rounded px-2.5 py-1.5 text-zinc-100"
                            />
                          </div>
                          <div>
                            <label className="text-zinc-400 block mb-1">Target Percentile</label>
                            <input
                              type="number"
                              step="0.1"
                              min="50"
                              max="100"
                              value={configForm.target_percentile ?? 99}
                              onChange={(e) => setConfigForm({ ...configForm, target_percentile: Number(e.target.value) })}
                              className="w-full bg-[#121212] border border-zinc-800 rounded px-2.5 py-1.5 text-zinc-100"
                            />
                          </div>
                          <div>
                            <label className="text-zinc-400 block mb-1">Announcement Banner</label>
                            <input
                              type="text"
                              placeholder="Optional banner for Web & Android..."
                              value={configForm.announcement_banner || ''}
                              onChange={(e) => setConfigForm({ ...configForm, announcement_banner: e.target.value })}
                              className="w-full bg-[#121212] border border-zinc-800 rounded px-2.5 py-1.5 text-zinc-100"
                            />
                          </div>
                          <div>
                            <label className="text-zinc-400 block mb-1">
                              {pinEnvLocked ? 'Admin PIN (Locked by ENV)' : 'Set / Change Admin PIN'}
                            </label>
                            <input
                              type="password"
                              disabled={pinEnvLocked}
                              placeholder={pinRequired ? 'Leave blank to keep current' : 'Leave empty for no PIN'}
                              value={configForm.new_admin_pin || ''}
                              onChange={(e) => setConfigForm({ ...configForm, new_admin_pin: e.target.value })}
                              className="w-full bg-[#121212] border border-zinc-800 rounded px-2.5 py-1.5 text-zinc-100 disabled:opacity-50"
                            />
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-4 text-xs font-mono pt-1">
                          <label className="flex items-center gap-2 text-zinc-300 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={configForm.negative_marking !== false}
                              onChange={(e) => setConfigForm({ ...configForm, negative_marking: e.target.checked })}
                            />
                            Negative Marking (-1)
                          </label>
                          <label className="flex items-center gap-2 text-amber-300 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={Boolean(configForm.maintenance_mode)}
                              onChange={(e) => setConfigForm({ ...configForm, maintenance_mode: e.target.checked })}
                            />
                            Maintenance Mode (Lock Tests)
                          </label>
                          {['daily', 'chapter', 'weekly', 'mock', 'mistakes', 'progress', 'analytics'].map(flag => (
                            <label key={flag} className="flex items-center gap-1.5 text-zinc-400 cursor-pointer capitalize">
                              <input
                                type="checkbox"
                                checked={configForm.feature_flags?.[flag] !== false}
                                onChange={(e) => setConfigForm({
                                  ...configForm,
                                  feature_flags: { ...(configForm.feature_flags || {}), [flag]: e.target.checked }
                                })}
                              />
                              {flag}
                            </label>
                          ))}
                        </div>

                        <div className="bg-[#121212] p-3.5 rounded-lg border border-zinc-800 space-y-3 text-xs font-mono">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-sky-400 font-bold">Push Android APK Update</span>
                            <button
                              type="button"
                              onClick={() => setConfigForm({
                                ...configForm,
                                android_update: {
                                  ...(configForm.android_update || {}),
                                  apk_download_url: 'https://github.com/Shivansh-hub1/quiz/releases/latest/download/focusflow-jee-2027.apk'
                                }
                              })}
                              className="text-[11px] bg-zinc-800 hover:bg-zinc-700 text-zinc-300 px-2.5 py-1 rounded border border-zinc-700"
                            >
                              Fill GitHub Latest APK URL
                            </button>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                            <div>
                              <label className="text-zinc-500 block mb-1">Latest Version Code</label>
                              <input
                                type="number"
                                min="1"
                                value={configForm.android_update?.latest_version_code || 1}
                                onChange={(e) => setConfigForm({
                                  ...configForm,
                                  android_update: { ...(configForm.android_update || {}), latest_version_code: Number(e.target.value) }
                                })}
                                className="w-full bg-[#18181b] border border-zinc-800 rounded px-2.5 py-1.5 text-zinc-100"
                              />
                            </div>
                            <div>
                              <label className="text-zinc-500 block mb-1">Version Name</label>
                              <input
                                type="text"
                                value={configForm.android_update?.latest_version_name || '1.0.0'}
                                onChange={(e) => setConfigForm({
                                  ...configForm,
                                  android_update: { ...(configForm.android_update || {}), latest_version_name: e.target.value }
                                })}
                                className="w-full bg-[#18181b] border border-zinc-800 rounded px-2.5 py-1.5 text-zinc-100"
                              />
                            </div>
                            <div>
                              <label className="text-zinc-500 block mb-1">Min Supported Code</label>
                              <input
                                type="number"
                                min="1"
                                value={configForm.android_update?.min_supported_version_code || 1}
                                onChange={(e) => setConfigForm({
                                  ...configForm,
                                  android_update: { ...(configForm.android_update || {}), min_supported_version_code: Number(e.target.value) }
                                })}
                                className="w-full bg-[#18181b] border border-zinc-800 rounded px-2.5 py-1.5 text-zinc-100"
                              />
                            </div>
                            <div className="flex items-end pb-1.5">
                              <label className="flex items-center gap-2 text-rose-300 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={Boolean(configForm.android_update?.force_update)}
                                  onChange={(e) => setConfigForm({
                                    ...configForm,
                                    android_update: { ...(configForm.android_update || {}), force_update: e.target.checked }
                                  })}
                                />
                                Force Update
                              </label>
                            </div>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <input
                              type="url"
                              placeholder="APK Download URL (https://...)"
                              value={configForm.android_update?.apk_download_url || ''}
                              onChange={(e) => setConfigForm({
                                ...configForm,
                                android_update: { ...(configForm.android_update || {}), apk_download_url: e.target.value }
                              })}
                              className="w-full bg-[#18181b] border border-zinc-800 rounded px-2.5 py-1.5 text-zinc-100"
                            />
                            <input
                              type="text"
                              placeholder="Release notes shown in Android update popup..."
                              value={configForm.android_update?.release_notes || ''}
                              onChange={(e) => setConfigForm({
                                ...configForm,
                                android_update: { ...(configForm.android_update || {}), release_notes: e.target.value }
                              })}
                              className="w-full bg-[#18181b] border border-zinc-800 rounded px-2.5 py-1.5 text-zinc-100"
                            />
                          </div>
                        </div>

                        <div className="flex justify-end">
                          <button type="submit" className="bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium px-4 py-2 rounded-lg transition">
                            Save & Push Remote Settings
                          </button>
                        </div>
                      </form>
                    )}

                {/* Admin System Summary Cards */}
                {adminStats && (
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 font-mono text-xs">
                    <div className="bg-[#18181b] p-4 rounded-xl border border-zinc-800">
                      <span className="text-zinc-500 block text-[10px] uppercase">Question Bank</span>
                      <strong className="text-xl font-bold text-zinc-100">{adminStats.total_questions} Qs</strong>
                    </div>
                    <div className="bg-[#18181b] p-4 rounded-xl border border-emerald-500/30">
                      <span className="text-emerald-400 block text-[10px] uppercase">P1 Expected</span>
                      <strong className="text-xl font-bold text-emerald-400">{adminStats.priority1_questions} Qs</strong>
                    </div>
                    <div className="bg-[#18181b] p-4 rounded-xl border border-zinc-800">
                      <span className="text-zinc-500 block text-[10px] uppercase">Total Attempts</span>
                      <strong className="text-xl font-bold text-amber-400">{adminStats.total_attempts}</strong>
                    </div>
                    <div className="bg-[#18181b] p-4 rounded-xl border border-zinc-800">
                      <span className="text-zinc-500 block text-[10px] uppercase">Bookmarks</span>
                      <strong className="text-xl font-bold text-purple-400">{adminStats.total_bookmarks || 0}</strong>
                    </div>
                    <div className="bg-[#18181b] p-4 rounded-xl border border-zinc-800">
                      <span className="text-zinc-500 block text-[10px] uppercase">Storage Mode</span>
                      <strong className="text-sm font-bold text-sky-400 uppercase">{adminStats.db_mode || 'local'} ({adminStats.storage_size_kb} KB)</strong>
                    </div>
                  </div>
                )}

                {/* Admin Actions & Controls */}
                <div className="bg-[#18181b] p-4 rounded-xl border border-zinc-800 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      onClick={openAddQuestionModal}
                      className="bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium px-4 py-2 rounded-lg transition flex items-center gap-1.5 shadow-sm"
                    >
                      <Plus className="w-4 h-4" />
                      Add New Question
                    </button>

                    <button
                      onClick={handleResetAttempts}
                      className="bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/30 text-xs font-medium px-4 py-2 rounded-lg transition flex items-center gap-1.5"
                    >
                      <Trash2 className="w-4 h-4" />
                      Reset Test History
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-2.5" />
                      <input
                        type="text"
                        placeholder="Search question text or ID..."
                        value={adminSearch}
                        onChange={(e) => {
                          setAdminSearch(e.target.value);
                          fetchAdminQuestions(1, e.target.value, adminSubjFilter, adminChapFilter);
                        }}
                        className="bg-[#121212] border border-zinc-800 rounded-md pl-8 pr-3 py-1.5 text-xs text-zinc-200 focus:outline-none focus:border-emerald-500 w-56 font-mono"
                      />
                    </div>

                    <select
                      value={adminSubjFilter}
                      onChange={(e) => {
                        setAdminSubjFilter(e.target.value);
                        setAdminChapFilter('All');
                        fetchAdminQuestions(1, adminSearch, e.target.value, 'All');
                      }}
                      className="bg-[#121212] border border-zinc-800 text-zinc-300 text-xs rounded-md px-3 py-1.5 focus:outline-none focus:border-emerald-500 font-mono"
                    >
                      <option value="All">All Subjects</option>
                      <option value="Chemistry">Chemistry</option>
                      <option value="Physics">Physics</option>
                      <option value="Maths">Maths</option>
                    </select>

                    <select
                      value={adminChapFilter}
                      onChange={(e) => {
                        setAdminChapFilter(e.target.value);
                        fetchAdminQuestions(1, adminSearch, adminSubjFilter, e.target.value);
                      }}
                      className="bg-[#121212] border border-zinc-800 text-zinc-300 text-xs rounded-md px-3 py-1.5 focus:outline-none focus:border-emerald-500 font-mono max-w-[200px]"
                    >
                      <option value="All">All Chapters</option>
                      {chapters
                        .filter(c => adminSubjFilter === 'All' || c.subject === adminSubjFilter)
                        .map(c => (
                          <option key={c.id} value={c.plan_name}>{c.plan_name}</option>
                        ))}
                    </select>
                  </div>
                </div>

                {/* Paginated Question Table */}
                <div className="bg-[#18181b] rounded-xl border border-zinc-800 overflow-hidden shadow-sm">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs font-mono">
                      <thead className="bg-[#121212] text-zinc-400 uppercase text-[10px] border-b border-zinc-800">
                        <tr>
                          <th className="py-3 px-4">Q ID</th>
                          <th className="py-3 px-4">Subject</th>
                          <th className="py-3 px-4">Chapter</th>
                          <th className="py-3 px-4">Question Text</th>
                          <th className="py-3 px-4">Ans</th>
                          <th className="py-3 px-4 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-800/60">
                        {adminQuestions.map(q => (
                          <tr key={q.id} className="hover:bg-zinc-800/40 transition">
                            <td className="py-3 px-4 text-zinc-500 text-[11px]">{q.id}</td>
                            <td className="py-3 px-4">
                              <span className={`px-2 py-0.5 rounded text-[10px] border ${
                                q.subject === 'Chemistry' ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30' :
                                q.subject === 'Physics' ? 'bg-sky-500/10 text-sky-400 border-sky-500/30' :
                                'bg-indigo-500/10 text-indigo-400 border-indigo-500/30'
                              }`}>
                                {q.subject}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-zinc-300 max-w-[150px] truncate">{q.chapter}</td>
                            <td className="py-3 px-4 font-sans text-zinc-200 max-w-xs truncate">{q.q_text}</td>
                            <td className="py-3 px-4 text-emerald-400 font-bold">{q.correct_ans}</td>
                            <td className="py-3 px-4 text-right">
                              <div className="flex items-center justify-end gap-1">
                                <button
                                  onClick={() => openEditQuestionModal(q)}
                                  className="p-1.5 hover:bg-zinc-700 text-zinc-300 rounded transition"
                                  title="Edit Question"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  onClick={() => handleDeleteQuestion(q.id)}
                                  className="p-1.5 hover:bg-rose-500/20 text-rose-400 rounded transition"
                                  title="Delete Question"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Pagination Controls */}
                  <div className="p-4 bg-[#121212] border-t border-zinc-800 flex items-center justify-between font-mono text-xs">
                    <span className="text-zinc-500">Page {adminPage} of {adminTotalPages}</span>
                    <div className="flex items-center gap-2">
                      <button
                        disabled={adminPage <= 1}
                        onClick={() => fetchAdminQuestions(adminPage - 1, adminSearch, adminSubjFilter, adminChapFilter)}
                        className="px-3 py-1 bg-zinc-800 disabled:opacity-40 hover:bg-zinc-700 text-zinc-300 rounded border border-zinc-700/60"
                      >
                        Previous
                      </button>
                      <button
                        disabled={adminPage >= adminTotalPages}
                        onClick={() => fetchAdminQuestions(adminPage + 1, adminSearch, adminSubjFilter, adminChapFilter)}
                        className="px-3 py-1 bg-zinc-800 disabled:opacity-40 hover:bg-zinc-700 text-zinc-300 rounded border border-zinc-700/60"
                      >
                        Next
                      </button>
                    </div>
                  </div>
                </div>
                  </>
                )}
              </div>
            )}
          </div>
        )}

        {/* ----------------- OFFICIAL NTA REAL JEE EXAM CBT TEST INTERFACE ----------------- */}
        {!loading && quizState === 'running' && currentQuiz && (
          <div className="space-y-4 w-full">
            {/* NTA Candidate Header Bar */}
            <div className="bg-[#18181b] border border-zinc-800 rounded-xl p-3 sm:p-4 flex flex-wrap items-center justify-between gap-3 shadow-sm">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400 font-bold font-mono">
                  S
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-sm text-zinc-100 uppercase tracking-wide">Candidate: SHIVANSH</span>
                    <span className="text-[10px] font-mono bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 px-2 py-0.5 rounded">
                      Reg No: 2027-JAN-8849
                    </span>
                  </div>
                  <div className="text-xs text-zinc-400 font-mono mt-0.5">
                    Exam: {currentQuiz.quiz_title}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                <button
                  onClick={() => setIsPaused(p => !p)}
                  className={`text-xs font-mono px-3 py-1.5 rounded-md border transition flex items-center gap-1.5 ${
                    isPaused
                      ? 'bg-amber-500/20 border-amber-500/40 text-amber-300'
                      : 'bg-zinc-800 hover:bg-zinc-700 text-zinc-300 border-zinc-700'
                  }`}
                >
                  {isPaused ? <Play className="w-3.5 h-3.5 fill-current" /> : <Pause className="w-3.5 h-3.5" />}
                  <span>{isPaused ? 'Resume' : 'Pause'}</span>
                </button>

                <button
                  onClick={() => setShowQuestionPaper(!showQuestionPaper)}
                  className="bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-xs font-mono px-3 py-1.5 rounded-md border border-zinc-700 transition flex items-center gap-1.5"
                >
                  <FileText className="w-3.5 h-3.5 text-sky-400" />
                  <span>Question Paper</span>
                </button>

                <div className="flex items-center gap-2 bg-[#121212] px-3.5 py-1.5 rounded-md border border-zinc-800 font-mono font-bold text-xs">
                  <Clock className={`w-4 h-4 ${isPaused ? 'text-amber-400' : 'text-emerald-400 animate-pulse'}`} />
                  <span className="text-zinc-400 text-[10px]">{isPaused ? 'PAUSED:' : 'TIME LEFT:'}</span>
                  <span className="text-emerald-400 text-sm tracking-widest">{formatTimer(timeLeftSeconds)}</span>
                </div>

                <button
                  onClick={() => setShowSubmitModal(true)}
                  className="bg-emerald-600 hover:bg-emerald-500 text-white font-medium text-xs px-4 py-1.5 rounded-md transition shadow-sm"
                >
                  Submit Test
                </button>
              </div>
            </div>

            {/* NTA Subject Navigation Bar */}
            <div className="bg-[#18181b] border-b border-zinc-800 rounded-t-xl px-4 pt-2 flex flex-wrap items-center gap-2">
              {['Chemistry', 'Physics', 'Maths'].map(subj => {
                const count = currentQuiz.questions.filter(q => q.subject === subj).length;
                if (count === 0) return null;
                return (
                  <button
                    key={subj}
                    onClick={() => {
                      setActiveSubjectTab(subj);
                      const firstIdx = currentQuiz.questions.findIndex(q => q.subject === subj);
                      if (firstIdx !== -1) navigateToQ(firstIdx);
                    }}
                    className={`px-4 py-2 text-xs font-mono transition border-b-2 font-bold flex items-center gap-2 ${
                      activeSubjectTab === subj
                        ? 'border-emerald-500 bg-[#121212] text-emerald-400 rounded-t-lg'
                        : 'border-transparent text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    <span>{subj}</span>
                    <span className="bg-zinc-800 text-zinc-300 px-1.5 py-0.5 rounded text-[10px] font-normal">{count} Qs</span>
                  </button>
                );
              })}
            </div>

            {/* Question + Palette Grid Layout */}
            <div className="grid grid-cols-1 lg:grid-cols-4 gap-4 w-full">
              {/* Question Display Panel */}
              <div className="lg:col-span-3 bg-[#18181b] p-5 rounded-b-xl border border-zinc-800 flex flex-col justify-between min-h-[420px] shadow-sm">
                {isPaused ? (
                  <div className="flex-1 flex flex-col items-center justify-center py-16 text-center space-y-3">
                    <Pause className="w-10 h-10 text-amber-400" />
                    <h3 className="text-base font-bold text-zinc-100">Test Paused</h3>
                    <p className="text-xs text-zinc-400 font-mono">Timer is paused and question content is hidden.</p>
                    <button
                      onClick={() => setIsPaused(false)}
                      className="bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium px-4 py-2 rounded-lg flex items-center gap-1.5"
                    >
                      <Play className="w-4 h-4 fill-current" />
                      Resume Test
                    </button>
                  </div>
                ) : (() => {
                  const q = currentQuiz.questions[currentQIndex];
                  if (!q) return null;
                  const userAns = userAnswers[q.id];
                  const optionEntries = normalizeOptions(q.options);
                  const isLetterOnly = optionEntries.length === 0 && ['A', 'B', 'C', 'D'].includes((q.correct_ans || '').toUpperCase());
                  const isBookmarked = !!bookmarkMap[q.id]?.bookmarked;

                  return (
                    <div className="w-full">
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-4 pb-3 border-b border-zinc-800 font-mono">
                        <div className="flex items-center gap-2">
                          <span className="bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 text-xs px-2.5 py-0.5 rounded font-bold">
                            Question No. {currentQIndex + 1}
                          </span>
                          <span className="text-xs text-zinc-400">{q.subject} • {q.chapter}</span>
                        </div>

                        <div className="flex items-center gap-2 text-[11px]">
                          <span className="text-emerald-400 font-bold">+4</span>
                          <span className="text-rose-400 font-bold">-1</span>
                          {q.priority === 1 && (
                            <span className="bg-amber-500/10 text-amber-400 border border-amber-500/30 px-2 py-0.5 rounded">
                              Priority 1 (2025/26 PYQ)
                            </span>
                          )}
                          <button
                            onClick={() => saveQuestionMeta(q.id, { bookmarked: !isBookmarked })}
                            className={`px-2 py-0.5 rounded border transition flex items-center gap-1 ${
                              isBookmarked ? 'bg-amber-500/20 border-amber-500/40 text-amber-300' : 'bg-[#121212] border-zinc-800 text-zinc-400 hover:text-zinc-200'
                            }`}
                            title="Bookmark for Mistake Vault"
                          >
                            <Bookmark className={`w-3 h-3 ${isBookmarked ? 'fill-current' : ''}`} />
                            <span>{isBookmarked ? 'Saved' : 'Save Q'}</span>
                          </button>
                        </div>
                      </div>

                      <QuestionText text={q.q_text} className="text-zinc-200 text-xs sm:text-sm leading-relaxed mb-4 font-medium" />
                      <QuestionImages images={q.images} />

                      {/* Options */}
                      <div className="space-y-2.5 w-full mt-2">
                        {optionEntries.length > 0 ? (
                          optionEntries.map(({ key, text: optText, image: optImg }) => {
                            const isSelected = userAns === key;

                            return (
                              <button
                                key={key}
                                onClick={() => selectOption(q.id, key)}
                                className={`w-full text-left p-3.5 rounded-lg border transition flex items-start gap-3 break-words ${
                                  isSelected
                                    ? 'bg-emerald-500/10 border-emerald-500/50 text-zinc-100 font-medium ring-1 ring-emerald-500/30'
                                    : 'bg-[#121212] border-zinc-800 text-zinc-300 hover:border-zinc-700'
                                }`}
                              >
                                <span className={`w-6 h-6 rounded-md border text-xs font-mono font-bold flex items-center justify-center shrink-0 mt-0.5 ${
                                  isSelected ? 'bg-emerald-500 text-white border-emerald-500' : 'bg-zinc-800 text-zinc-400 border-zinc-700'
                                }`}>
                                  {key}
                                </span>
                                <div className="flex-1 min-w-0 space-y-2">
                                  {optImg && (
                                    <div className="bg-white p-2 rounded-md border border-zinc-700 inline-block max-w-full">
                                      <DiagramImg src={optImg} alt={`Option ${key}`} className="max-h-40 max-w-full object-contain" />
                                    </div>
                                  )}
                                  {optText && (
                                    <div className="text-xs leading-snug break-words mt-0.5"><MathText text={optText} /></div>
                                  )}
                                </div>
                              </button>
                            );
                          })
                        ) : isLetterOnly ? (
                          <>
                            <p className="text-[11px] font-mono text-amber-400/90 bg-amber-500/10 border border-amber-500/20 rounded-md px-3 py-2">
                              Option text/diagrams were omitted in the source bank for this question; pick A–D or view Solution after submitting.
                            </p>
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                              {['A', 'B', 'C', 'D'].map(key => {
                                const isSelected = userAns === key;
                                return (
                                  <button
                                    key={key}
                                    onClick={() => selectOption(q.id, key)}
                                    className={`p-3 rounded-lg border text-xs font-mono font-bold transition ${
                                      isSelected
                                        ? 'bg-emerald-500/15 border-emerald-500 text-emerald-300'
                                        : 'bg-[#121212] border-zinc-800 text-zinc-300 hover:border-zinc-700'
                                    }`}
                                  >
                                    Option {key}
                                  </button>
                                );
                              })}
                            </div>
                          </>
                        ) : (
                          <div className="bg-[#121212] border border-zinc-800 rounded-lg p-4 space-y-2">
                            <label className="block text-xs font-mono text-zinc-400">
                              Numerical / Integer Answer {q.correct_ans ? '' : '(ungraded — check Solution after submitting)'}
                            </label>
                            <input
                              type="text"
                              placeholder="Type numerical answer..."
                              value={userAns || ''}
                              onChange={(e) => {
                                const val = e.target.value;
                                if (val.trim()) selectOption(q.id, val);
                                else clearOption(q.id);
                              }}
                              className="w-full sm:w-64 bg-[#18181b] border border-zinc-700 rounded-md px-3 py-2 text-xs font-mono text-zinc-100 focus:outline-none focus:border-emerald-500"
                            />
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })()}

                {/* Bottom Standard NTA Action Buttons */}
                {!isPaused && (
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-5 mt-6 border-t border-zinc-800">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        disabled={currentQIndex === 0}
                        onClick={navigatePrev}
                        className="text-xs bg-zinc-800 hover:bg-zinc-700 disabled:opacity-40 text-zinc-300 px-3 py-2 rounded-lg transition border border-zinc-700/60 font-medium flex items-center gap-1"
                      >
                        <ChevronLeft className="w-4 h-4" />
                        <span>Previous</span>
                      </button>
                      <button
                        onClick={() => saveAndMarkForReview(currentQuiz.questions[currentQIndex].id)}
                        className="text-xs bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-300 px-3.5 py-2 rounded-lg transition border border-indigo-500/30 font-medium"
                      >
                        Save & Mark for Review
                      </button>
                      <button
                        onClick={() => markForReviewAndNext(currentQuiz.questions[currentQIndex].id)}
                        className="text-xs bg-purple-500/10 hover:bg-purple-500/20 text-purple-300 px-3.5 py-2 rounded-lg transition border border-purple-500/30 font-medium"
                      >
                        Mark for Review & Next
                      </button>
                      <button
                        onClick={() => clearOption(currentQuiz.questions[currentQIndex].id)}
                        className="text-xs bg-zinc-800 hover:bg-zinc-700 text-zinc-300 px-3.5 py-2 rounded-lg transition border border-zinc-700/60 font-medium"
                      >
                        Clear Response
                      </button>
                    </div>

                    <div className="flex items-center gap-3 ml-auto">
                      <span className="hidden xl:inline text-[10px] font-mono text-zinc-500">Keys: A–D / 1–4, ←/→</span>
                      <button
                        onClick={() => saveAndNext(currentQuiz.questions[currentQIndex].id)}
                        className="text-xs bg-emerald-600 hover:bg-emerald-500 text-white font-medium px-5 py-2 rounded-lg transition shadow-sm flex items-center gap-1.5"
                      >
                        <span>{currentQIndex === currentQuiz.questions.length - 1 ? 'Save' : 'Save & Next'}</span>
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Standard NTA Question Palette */}
              <div className="bg-[#18181b] p-4 rounded-xl border border-zinc-800 space-y-4 shadow-sm">
                <div className="text-xs font-mono text-zinc-300 uppercase tracking-wider font-bold border-b border-zinc-800 pb-2">
                  Question Palette
                </div>

                {/* Legend Legend Counters */}
                {(() => {
                  const counts = getStatusCounts();
                  return (
                    <div className="grid grid-cols-2 gap-2 text-[10px] font-mono">
                      <div className="flex items-center gap-2 bg-[#121212] p-2 rounded border border-zinc-800">
                        <span className="w-3 h-3 bg-emerald-600 rounded-sm"></span>
                        <span className="text-zinc-300">Answered: <strong className="text-emerald-400">{counts.answered}</strong></span>
                      </div>
                      <div className="flex items-center gap-2 bg-[#121212] p-2 rounded border border-zinc-800">
                        <span className="w-3 h-3 bg-rose-600 rounded-sm"></span>
                        <span className="text-zinc-300">Not Answered: <strong className="text-rose-400">{counts.not_answered}</strong></span>
                      </div>
                      <div className="flex items-center gap-2 bg-[#121212] p-2 rounded border border-zinc-800">
                        <span className="w-3 h-3 bg-purple-600 rounded-full"></span>
                        <span className="text-zinc-300">Review: <strong className="text-purple-400">{counts.review}</strong></span>
                      </div>
                      <div className="flex items-center gap-2 bg-[#121212] p-2 rounded border border-zinc-800">
                        <span className="w-3 h-3 bg-sky-600 rounded-full flex items-center justify-center text-[8px] text-white font-bold">✓</span>
                        <span className="text-zinc-300">Ans & Rev: <strong className="text-sky-400">{counts.ans_review}</strong></span>
                      </div>
                      <div className="col-span-2 flex items-center gap-2 bg-[#121212] p-2 rounded border border-zinc-800">
                        <span className="w-3 h-3 bg-zinc-800 border border-zinc-700 rounded-sm"></span>
                        <span className="text-zinc-400">Not Visited: <strong className="text-zinc-300">{counts.not_visited}</strong></span>
                      </div>
                    </div>
                  );
                })()}

                {/* Palette Grid */}
                <div className="border-t border-zinc-800 pt-3">
                  <div className="text-[11px] font-mono text-zinc-400 mb-2 font-semibold">
                    Questions ({activeSubjectTab})
                  </div>
                  <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
                    {['Chemistry', 'Physics', 'Maths']
                      .map(subj => ({
                        subj,
                        items: currentQuiz.questions.map((q, idx) => ({ q, idx })).filter(x => x.q.subject === subj)
                      }))
                      .filter(g => g.items.length > 0)
                      .map(group => (
                        <div key={group.subj} className="space-y-1.5">
                          <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-500 flex justify-between">
                            <span>{group.subj}</span>
                            <span>Q{group.items[0].idx + 1}–{group.items[group.items.length - 1].idx + 1}</span>
                          </div>
                          <div className="grid grid-cols-5 gap-1.5">
                            {group.items.map(({ q, idx }) => {
                              const st = questionStatus[q.id] || 'not_visited';
                              const isCurrent = idx === currentQIndex;

                              let bgStyle = 'bg-zinc-800 text-zinc-400 border-zinc-700/60 rounded-sm';
                              if (st === 'answered') bgStyle = 'bg-emerald-600 text-white border-emerald-500 rounded-sm font-bold';
                              else if (st === 'not_answered') bgStyle = 'bg-rose-600 text-white border-rose-500 rounded-sm font-bold';
                              else if (st === 'review') bgStyle = 'bg-purple-600 text-white border-purple-500 rounded-full font-bold';
                              else if (st === 'ans_review') bgStyle = 'bg-sky-600 text-white border-sky-500 rounded-full font-bold';

                              return (
                                <button
                                  key={q.id}
                                  onClick={() => navigateToQ(idx)}
                                  className={`h-8 font-mono text-xs border transition flex items-center justify-center ${bgStyle} ${
                                    isCurrent ? 'ring-2 ring-emerald-400 ring-offset-1 ring-offset-[#18181b]' : ''
                                  }`}
                                >
                                  {idx + 1}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* QUESTION PAPER OVERLAY MODAL */}
        {showQuestionPaper && currentQuiz && (
          <div className="fixed inset-0 bg-black/80 backdrop-blur-md z-50 flex items-center justify-center p-4">
            <div className="bg-[#18181b] border border-zinc-800 rounded-xl max-w-4xl w-full max-h-[85vh] flex flex-col shadow-2xl">
              <div className="p-4 border-b border-zinc-800 flex items-center justify-between">
                <div>
                  <h3 className="font-bold text-sm text-zinc-100">{currentQuiz.quiz_title} - Full Question Paper</h3>
                  <p className="text-xs text-zinc-400 font-mono">Overview of all {currentQuiz.questions.length} questions</p>
                </div>
                <button
                  onClick={() => setShowQuestionPaper(false)}
                  className="p-1 hover:bg-zinc-800 rounded text-zinc-400 hover:text-zinc-100"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-5 overflow-y-auto space-y-6 flex-1">
                {currentQuiz.questions.map((q, idx) => (
                  <div key={q.id} className="bg-[#121212] p-4 rounded-xl border border-zinc-800 space-y-2">
                    <div className="flex items-center justify-between text-xs font-mono text-zinc-400">
                      <span className="text-emerald-400 font-bold">Q{idx + 1}. ({q.subject})</span>
                      <span>{q.chapter}</span>
                    </div>
                    <QuestionText text={q.q_text} className="text-xs text-zinc-200 font-medium leading-relaxed" />
                    <QuestionImages images={q.images} />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-zinc-400 font-mono pt-2">
                      {normalizeOptions(q.options).length > 0 ? (
                        normalizeOptions(q.options).map(({ key: k, text: val, image: optImg }) => (
                          <div key={k} className="bg-[#18181b] p-2 rounded border border-zinc-800 break-words space-y-1.5">
                            <div><strong>({k})</strong> {val ? <MathText text={val} /> : null}</div>
                            {optImg && (
                              <div className="bg-white p-1.5 rounded border border-zinc-700 inline-block max-w-full">
                                <DiagramImg src={optImg} alt={`Option ${k}`} className="max-h-28 max-w-full object-contain" />
                              </div>
                            )}
                          </div>
                        ))
                      ) : (
                        <div className="bg-[#18181b] p-2 rounded border border-zinc-800 text-zinc-500 sm:col-span-2">
                          Numerical / diagram-based question (no text options in bank)
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* SUBMIT CONFIRMATION MODAL */}
        {showSubmitModal && (
          <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="bg-[#18181b] border border-zinc-800 p-5 rounded-xl max-w-sm w-full shadow-xl">
              <h3 className="text-sm font-semibold text-zinc-100 mb-1">Submit Practice Test?</h3>
              <p className="text-xs text-zinc-400 mb-4">Are you ready to submit and view your scorecard analysis?</p>

              {(() => {
                const counts = getStatusCounts();
                return (
                  <div className="bg-[#121212] p-3 rounded-lg border border-zinc-800 space-y-1.5 text-xs font-mono mb-5">
                    <div className="flex justify-between text-emerald-400"><span>Answered:</span><strong>{counts.answered + counts.ans_review}</strong></div>
                    <div className="flex justify-between text-rose-400"><span>Unanswered:</span><strong>{counts.not_answered + counts.not_visited}</strong></div>
                    <div className="flex justify-between text-purple-400"><span>Marked for Review:</span><strong>{counts.review}</strong></div>
                  </div>
                );
              })()}

              <div className="flex gap-2 justify-end">
                <button
                  onClick={() => setShowSubmitModal(false)}
                  className="text-xs bg-zinc-800 hover:bg-zinc-700 text-zinc-300 px-3.5 py-1.5 rounded transition font-medium"
                >
                  Cancel
                </button>
                <button
                  onClick={submitQuiz}
                  className="text-xs bg-emerald-600 hover:bg-emerald-500 text-white font-medium px-3.5 py-1.5 rounded transition shadow-sm"
                >
                  Confirm & Submit
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ADMIN QUESTION ADD/EDIT MODAL */}
        {showQuestionModal && (
          <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto">
            <div className="bg-[#18181b] border border-zinc-800 rounded-xl max-w-lg w-full p-5 my-8 shadow-2xl">
              <div className="flex items-center justify-between border-b border-zinc-800 pb-3 mb-4">
                <h3 className="font-bold text-sm text-zinc-100">
                  {editingQuestion ? 'Edit Question' : 'Add New Question'}
                </h3>
                <button
                  onClick={() => setShowQuestionModal(false)}
                  className="p-1 text-zinc-400 hover:text-zinc-100"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSaveQuestion} className="space-y-3 text-xs">
                <div>
                  <label className="block text-zinc-400 font-mono mb-1">Subject</label>
                  <select
                    value={qFormData.subject}
                    onChange={(e) => {
                      const subj = e.target.value;
                      const firstChap = chapters.find(c => c.subject === subj)?.plan_name || qFormData.chapter;
                      setQFormData({ ...qFormData, subject: subj, chapter: firstChap });
                    }}
                    className="w-full bg-[#121212] border border-zinc-800 rounded p-2 text-zinc-200 focus:outline-none focus:border-emerald-500 font-mono"
                  >
                    <option value="Chemistry">Chemistry</option>
                    <option value="Physics">Physics</option>
                    <option value="Maths">Maths</option>
                  </select>
                </div>

                <div>
                  <label className="block text-zinc-400 font-mono mb-1">Chapter Name</label>
                  <select
                    required
                    value={qFormData.chapter}
                    onChange={(e) => setQFormData({ ...qFormData, chapter: e.target.value })}
                    className="w-full bg-[#121212] border border-zinc-800 rounded p-2 text-zinc-200 focus:outline-none focus:border-emerald-500 font-mono"
                  >
                    {!chapters.some(c => c.subject === qFormData.subject && c.plan_name === qFormData.chapter) && qFormData.chapter && (
                      <option value={qFormData.chapter}>{qFormData.chapter}</option>
                    )}
                    {chapters
                      .filter(c => c.subject === qFormData.subject)
                      .map(c => (
                        <option key={c.id} value={c.plan_name}>{c.plan_name}</option>
                      ))}
                  </select>
                </div>

                <div>
                  <label className="block text-zinc-400 font-mono mb-1">Question Text</label>
                  <textarea
                    required
                    rows="3"
                    value={qFormData.q_text}
                    onChange={(e) => setQFormData({ ...qFormData, q_text: e.target.value })}
                    className="w-full bg-[#121212] border border-zinc-800 rounded p-2 text-zinc-200 focus:outline-none focus:border-emerald-500"
                  ></textarea>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-zinc-400 font-mono mb-1">Option A</label>
                    <input
                      type="text"
                      required
                      value={qFormData.optionA}
                      onChange={(e) => setQFormData({ ...qFormData, optionA: e.target.value })}
                      className="w-full bg-[#121212] border border-zinc-800 rounded p-2 text-zinc-200 focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="block text-zinc-400 font-mono mb-1">Option B</label>
                    <input
                      type="text"
                      required
                      value={qFormData.optionB}
                      onChange={(e) => setQFormData({ ...qFormData, optionB: e.target.value })}
                      className="w-full bg-[#121212] border border-zinc-800 rounded p-2 text-zinc-200 focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="block text-zinc-400 font-mono mb-1">Option C</label>
                    <input
                      type="text"
                      required
                      value={qFormData.optionC}
                      onChange={(e) => setQFormData({ ...qFormData, optionC: e.target.value })}
                      className="w-full bg-[#121212] border border-zinc-800 rounded p-2 text-zinc-200 focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="block text-zinc-400 font-mono mb-1">Option D</label>
                    <input
                      type="text"
                      required
                      value={qFormData.optionD}
                      onChange={(e) => setQFormData({ ...qFormData, optionD: e.target.value })}
                      className="w-full bg-[#121212] border border-zinc-800 rounded p-2 text-zinc-200 focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-zinc-400 font-mono mb-1">Correct Answer</label>
                    <select
                      value={qFormData.correct_ans}
                      onChange={(e) => setQFormData({ ...qFormData, correct_ans: e.target.value })}
                      className="w-full bg-[#121212] border border-zinc-800 rounded p-2 text-zinc-200 focus:outline-none focus:border-emerald-500 font-mono"
                    >
                      <option value="A">A</option>
                      <option value="B">B</option>
                      <option value="C">C</option>
                      <option value="D">D</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-zinc-400 font-mono mb-1">Priority (1 = P1 Batch)</label>
                    <select
                      value={qFormData.priority}
                      onChange={(e) => setQFormData({ ...qFormData, priority: parseInt(e.target.value) })}
                      className="w-full bg-[#121212] border border-zinc-800 rounded p-2 text-zinc-200 focus:outline-none focus:border-emerald-500 font-mono"
                    >
                      <option value={1}>1 (Most Expected / P1)</option>
                      <option value={2}>2 (Standard PYQ)</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-zinc-400 font-mono mb-1">Detailed Solution / Explanation</label>
                  <textarea
                    rows="2"
                    value={qFormData.explanation}
                    onChange={(e) => setQFormData({ ...qFormData, explanation: e.target.value })}
                    className="w-full bg-[#121212] border border-zinc-800 rounded p-2 text-zinc-200 focus:outline-none focus:border-emerald-500"
                  ></textarea>
                </div>

                <div className="flex justify-end gap-2 pt-3 border-t border-zinc-800">
                  <button
                    type="button"
                    onClick={() => setShowQuestionModal(false)}
                    className="bg-zinc-800 hover:bg-zinc-700 text-zinc-300 px-4 py-2 rounded font-medium"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="bg-emerald-600 hover:bg-emerald-500 text-white px-4 py-2 rounded font-medium shadow-sm"
                  >
                    Save Question
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ----------------- RESULT & SCORECARD VIEW ----------------- */}
        {!loading && quizState === 'reviewing' && quizResult && (
          <div className="space-y-4 w-full">
            <div className="bg-[#18181b] border border-zinc-800 p-5 rounded-xl shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                <div>
                  <span className="text-[11px] font-mono text-emerald-400 uppercase tracking-wider block mb-1 font-semibold">
                    Test Scorecard & Analysis
                  </span>
                  <h2 className="text-lg font-bold text-zinc-100">{quizResult.quiz_title}</h2>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {(() => {
                    const retryCount = (quizResult.details || []).filter(d => d.status === 'wrong' || d.status === 'unattempted').length;
                    return retryCount > 0 ? (
                      <button
                        onClick={() => startRetryWrongUnattempted(quizResult)}
                        className="bg-amber-600 hover:bg-amber-500 text-white text-xs font-medium px-3.5 py-1.5 rounded transition flex items-center gap-1.5 shadow-sm"
                        title="Re-attempt only the wrong and unattempted questions from this test (auto-saved in Mistake Vault)"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Regive Wrong &amp; Unattempted ({retryCount} Qs)</span>
                      </button>
                    ) : null;
                  })()}
                  <button
                    onClick={() => {
                      setQuizState('idle');
                      setQuizResult(null);
                    }}
                    className="bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-xs font-medium px-3.5 py-1.5 rounded transition border border-zinc-700/60"
                  >
                    Return to Dashboard
                  </button>
                </div>
              </div>
              {((quizResult.wrong_count || 0) > 0 || (quizResult.unattempted_count || 0) > 0) && (
                <div className="mb-3 text-[11px] font-mono text-amber-300/90 bg-amber-500/10 border border-amber-500/20 rounded-lg px-3 py-1.5 inline-flex items-center gap-2">
                  <Bookmark className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <span>
                    {(quizResult.wrong_count || 0)} wrong &amp; {(quizResult.unattempted_count || 0)} unattempted question(s) auto-added to Mistake Vault for spaced repetition.
                  </span>
                </div>
              )}

              <div className="grid grid-cols-2 md:grid-cols-5 gap-3 font-mono text-xs">
                <div className="bg-[#121212] p-3 rounded-lg border border-zinc-800">
                  <span className="text-zinc-500 block text-[10px]">Score</span>
                  <strong className="text-xl font-bold text-emerald-400">{quizResult.score} / {quizResult.max_marks}</strong>
                </div>
                <div className="bg-[#121212] p-3 rounded-lg border border-zinc-800">
                  <span className="text-zinc-500 block text-[10px]">Accuracy</span>
                  <strong className="text-xl font-bold text-amber-400">{quizResult.accuracy_percent}%</strong>
                </div>
                <div className="bg-[#121212] p-3 rounded-lg border border-zinc-800">
                  <span className="text-zinc-500 block text-[10px]">Time Spent</span>
                  <strong className="text-xl font-bold text-sky-400">{formatTimer(quizResult.time_spent_seconds)}</strong>
                </div>
                <div className="bg-[#121212] p-3 rounded-lg border border-zinc-800">
                  <span className="text-zinc-500 block text-[10px]">Correct / Wrong</span>
                  <strong className="text-lg font-bold text-zinc-200">
                    <span className="text-emerald-400">{quizResult.correct_count}</span> / <span className="text-rose-400">{quizResult.wrong_count}</span>
                  </strong>
                </div>
                <div className="bg-[#121212] p-3 rounded-lg border border-indigo-500/30">
                  <span className="text-indigo-300 block text-[10px]">Est. JEE Band</span>
                  <strong className="text-lg font-bold text-indigo-400">~{quizResult.estimated_percentile ?? 0}%ile</strong>
                  <span className="block text-[10px] text-zinc-500">{quizResult.normalized_300 ?? 0}/300 (Target {quizResult.target_score || 200})</span>
                </div>
              </div>

              {quizResult.subject_breakdown && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-3 font-mono text-xs">
                  {Object.entries(quizResult.subject_breakdown)
                    .filter(([, s]) => s.total > 0)
                    .map(([subj, s]) => {
                      const attempted = s.correct + s.wrong;
                      const acc = attempted > 0 ? Math.round((s.correct / attempted) * 100) : 0;
                      return (
                        <div key={subj} className="bg-[#121212] p-3 rounded-lg border border-zinc-800 flex items-center justify-between">
                          <div>
                            <span className="text-zinc-400 text-[10px] uppercase block">{subj}</span>
                            <span className="text-zinc-200 font-bold">{s.score} / {s.total * 4}</span>
                            <span className="text-zinc-500 text-[10px] ml-2">({s.correct}✓ {s.wrong}✗)</span>
                          </div>
                          <span className="text-emerald-400 font-bold">{acc}%</span>
                        </div>
                      );
                    })}
                </div>
              )}
            </div>

            {quizResult.weak_chapters && quizResult.weak_chapters.length > 0 && (
              <div className="bg-rose-500/10 border border-rose-500/20 p-4 rounded-xl">
                <h3 className="text-xs font-bold text-rose-300 flex items-center gap-2 mb-1">
                  <ShieldAlert className="w-4 h-4" /> Flagged Weak Chapters
                </h3>
                <p className="text-xs text-zinc-400 mb-2">High error rate detected. Recommend theory revision:</p>
                <div className="flex flex-wrap gap-2">
                  {quizResult.weak_chapters.map(ch => (
                    <span key={ch} className="bg-rose-500/20 text-rose-300 text-xs px-2.5 py-1 rounded border border-rose-500/30 font-mono">
                      {ch}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Question Review List */}
            <div className="bg-[#18181b] p-5 rounded-xl border border-zinc-800 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 pb-3">
                <h3 className="font-semibold text-zinc-100 text-sm">Detailed Solutions</h3>

                <div className="flex flex-wrap items-center gap-1 bg-[#121212] p-1 rounded-md border border-zinc-800 text-xs font-mono">
                  {['all', 'correct', 'wrong', 'unattempted', 'ungraded'].map(f => (
                    <button
                      key={f}
                      onClick={() => setReviewFilter(f)}
                      className={`px-2.5 py-1 rounded capitalize transition ${
                        reviewFilter === f ? 'bg-zinc-800 text-emerald-400 font-semibold' : 'text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      {f}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-3">
                {quizResult.details
                  .filter(q => reviewFilter === 'all' || q.status === reviewFilter)
                  .map((q, idx) => {
                    let borderClass = 'border-zinc-800';
                    let badgeClass = 'bg-zinc-800 text-zinc-400';
                    if (q.status === 'correct') {
                      borderClass = 'border-emerald-500/30';
                      badgeClass = 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20';
                    } else if (q.status === 'wrong') {
                      borderClass = 'border-rose-500/30';
                      badgeClass = 'bg-rose-500/10 text-rose-400 border-rose-500/20';
                    } else if (q.status === 'ungraded') {
                      borderClass = 'border-amber-500/30';
                      badgeClass = 'bg-amber-500/10 text-amber-400 border-amber-500/20';
                    }

                    const meta = bookmarkMap[q.id] || { bookmarked: false, tag: '', note: '' };

                    return (
                      <div key={q.id} className={`bg-[#121212] p-4 rounded-xl border ${borderClass} space-y-2.5 break-words`}>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="text-[11px] font-mono bg-zinc-800 text-zinc-300 px-2 py-0.5 rounded">
                              Q{idx + 1}
                            </span>
                            <span className="text-xs text-zinc-400">{q.subject} • {q.chapter}</span>
                            {q.time_spent_seconds > 0 && (
                              <span className="text-[10px] font-mono text-zinc-500">• {q.time_spent_seconds}s</span>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            {ERROR_TAGS.map(t => (
                              <button
                                key={t.code}
                                onClick={() => saveQuestionMeta(q.id, { tag: meta.tag === t.code ? '' : t.code })}
                                className={`text-[10px] font-mono px-1.5 py-0.5 rounded border transition ${
                                  meta.tag === t.code ? t.activeCls : 'bg-[#18181b] border-zinc-800 text-zinc-500 hover:text-zinc-300'
                                }`}
                                title={`Tag as ${t.label}`}
                              >
                                {t.code}
                              </button>
                            ))}
                            <button
                              onClick={() => saveQuestionMeta(q.id, { bookmarked: !meta.bookmarked })}
                              className={`p-1 rounded border transition ${
                                meta.bookmarked ? 'bg-amber-500/20 border-amber-500/40 text-amber-300' : 'bg-[#18181b] border-zinc-800 text-zinc-500 hover:text-zinc-300'
                              }`}
                              title="Bookmark Question"
                            >
                              <Bookmark className={`w-3 h-3 ${meta.bookmarked ? 'fill-current' : ''}`} />
                            </button>
                            <span className={`text-[11px] font-mono font-semibold px-2 py-0.5 rounded border capitalize ${badgeClass}`}>
                              {q.status} ({q.score > 0 ? `+${q.score}` : q.score})
                            </span>
                          </div>
                        </div>

                        <QuestionText text={q.q_text} className="text-zinc-200 text-xs sm:text-sm font-medium leading-relaxed" />
                        <QuestionImages images={q.images} />
                        <OptionImagesPreview options={q.options} correctAns={q.correct_ans} userAns={q.user_ans} />

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs font-mono">
                          <div className={`p-2 rounded border ${
                            q.user_ans
                              ? (q.status === 'correct' ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400' : q.status === 'ungraded' ? 'bg-amber-500/10 border-amber-500/30 text-amber-300' : 'bg-rose-500/10 border-rose-500/30 text-rose-400')
                              : 'bg-zinc-800/50 border-zinc-800 text-zinc-500'
                          }`}>
                            Your Answer: <strong>{q.user_ans || 'Not Attempted'}</strong>
                          </div>
                          <div className="p-2 rounded border bg-emerald-500/10 border-emerald-500/30 text-emerald-400">
                            Correct Answer: <strong>{q.correct_ans || 'See Solution below'}</strong>
                          </div>
                        </div>

                        {q.explanation && (
                          <div className="bg-[#18181b] p-3 rounded-lg border border-zinc-800 text-xs text-zinc-300 space-y-1">
                            <div className="flex items-center justify-between">
                              <strong className="text-emerald-400 block font-mono">Solution:</strong>
                              {q.url && (
                                <a href={q.url} target="_blank" rel="noreferrer" className="text-[10px] font-mono text-sky-400 hover:underline flex items-center gap-1">
                                  <span>Source</span>
                                  <ExternalLink className="w-2.5 h-2.5" />
                                </a>
                              )}
                            </div>
                            <div className="leading-relaxed font-sans text-zinc-300 whitespace-pre-line break-words"><MathText text={q.explanation} /></div>
                          </div>
                        )}
                      </div>
                    );
                  })}
              </div>
            </div>
          </div>
        )}
      </main>

      <footer className="bg-[#18181b] border-t border-zinc-800 py-3 px-4 text-center text-xs text-zinc-500 font-mono mt-auto">
        FocusFlow JEE 2027 • Shivansh Revision Planner
      </footer>

      {showAuthModal && (
        <div className="fixed inset-0 bg-black/75 z-50 flex items-center justify-center p-4">
          <div className="bg-[#18181b] border border-zinc-800 rounded-xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
              <div className="flex items-center gap-2">
                <User className="w-4 h-4 text-emerald-400" />
                <h3 className="text-sm font-bold text-zinc-100">
                  {authUser ? 'Account & Cloud Sync' : (authMode === 'signup' ? 'Create Sync Account' : 'Sign In to Sync Progress')}
                </h3>
              </div>
              <button onClick={() => setShowAuthModal(false)} className="text-zinc-400 hover:text-zinc-200 p-1">
                <X className="w-4 h-4" />
              </button>
            </div>

            {authUser ? (
              <div className="space-y-4 text-xs font-mono">
                <div className="bg-[#121212] border border-zinc-800 rounded-lg p-3.5 space-y-1">
                  <div className="text-zinc-100 font-bold text-sm font-sans">{authUser.name}</div>
                  <div className="text-zinc-400">{authUser.email}</div>
                  <div className="text-emerald-400 pt-1">
                    {isOffline ? 'Offline • Queued locally for next connection' : pendingSyncCount > 0 ? `${pendingSyncCount} local item(s) waiting to sync` : 'Cloud synced across devices'}
                  </div>
                </div>
                {syncMessage && <p className="text-emerald-400">{syncMessage}</p>}
                {authError && <p className="text-rose-400">{authError}</p>}
                <div className="flex gap-2">
                  <button
                    onClick={handleManualAccountSync}
                    disabled={authBusy || isOffline}
                    className="flex-1 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white py-2 rounded-lg font-medium flex items-center justify-center gap-1.5"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${authBusy ? 'animate-spin' : ''}`} />
                    <span>{authBusy ? 'Syncing...' : 'Sync Account Now'}</span>
                  </button>
                  <button
                    onClick={handleLogout}
                    className="bg-zinc-800 hover:bg-zinc-700 text-rose-300 border border-zinc-700 px-3.5 py-2 rounded-lg flex items-center gap-1.5"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Sign Out</span>
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleAuthSubmit} className="space-y-3 text-xs font-mono">
                <div className="flex bg-[#121212] p-1 rounded-lg border border-zinc-800">
                  {[['login', 'Sign In'], ['signup', 'Create Account']].map(([m, lbl]) => (
                    <button
                      type="button"
                      key={m}
                      onClick={() => { setAuthMode(m); setAuthError(''); }}
                      className={`flex-1 py-1.5 rounded transition ${authMode === m ? 'bg-zinc-800 text-emerald-400 font-bold' : 'text-zinc-400'}`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>

                {authMode === 'signup' && (
                  <div>
                    <label className="text-zinc-400 block mb-1">Full Name</label>
                    <input
                      type="text"
                      placeholder="e.g. Shivansh"
                      value={authForm.name}
                      onChange={(e) => setAuthForm({ ...authForm, name: e.target.value })}
                      className="w-full bg-[#121212] border border-zinc-800 rounded-lg px-3 py-2 text-zinc-100 focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                )}

                <div>
                  <label className="text-zinc-400 block mb-1">Email</label>
                  <input
                    type="email"
                    required
                    placeholder="you@example.com"
                    value={authForm.email}
                    onChange={(e) => setAuthForm({ ...authForm, email: e.target.value })}
                    className="w-full bg-[#121212] border border-zinc-800 rounded-lg px-3 py-2 text-zinc-100 focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div>
                  <label className="text-zinc-400 block mb-1">Password</label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    placeholder="Minimum 6 characters"
                    value={authForm.password}
                    onChange={(e) => setAuthForm({ ...authForm, password: e.target.value })}
                    className="w-full bg-[#121212] border border-zinc-800 rounded-lg px-3 py-2 text-zinc-100 focus:outline-none focus:border-emerald-500"
                  />
                </div>

                {(() => {
                  const gs = getGuestDataSummary();
                  if (gs.attemptsCount === 0 && gs.bookmarksCount === 0) return null;
                  return (
                    <label className="flex items-center gap-2 text-amber-300 bg-amber-500/10 border border-amber-500/20 rounded-lg p-2.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={mergeGuestOnLogin}
                        onChange={(e) => setMergeGuestOnLogin(e.target.checked)}
                      />
                      <span>Merge {gs.attemptsCount} guest test(s) &amp; {gs.bookmarksCount} bookmark(s) into this account</span>
                    </label>
                  );
                })()}

                {syncMessage && <p className="text-emerald-400">{syncMessage}</p>}
                {authError && <p className="text-rose-400">{authError}</p>}

                <button
                  type="submit"
                  disabled={authBusy || isOffline}
                  className="w-full bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-medium py-2.5 rounded-lg transition"
                >
                  {isOffline ? 'Reconnect Internet to Sign In' : (authBusy ? 'Please wait...' : (authMode === 'signup' ? 'Create Account & Sync' : 'Sign In & Sync'))}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
