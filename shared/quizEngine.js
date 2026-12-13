const CHAPTER_CALENDAR = [
  { id: 'c1', subject: 'Chemistry', plan_name: 'Mole Concept & Stoichiometry', day_start: 1, day_end: 1 },
  { id: 'c2', subject: 'Chemistry', plan_name: 'Structure of Atom', day_start: 2, day_end: 3 },
  { id: 'c3', subject: 'Chemistry', plan_name: 'Periodic Table & Trends (General p-Block)', day_start: 4, day_end: 5 },
  { id: 'c4', subject: 'Chemistry', plan_name: 'Chemical Bonding & Molecular Structure', day_start: 6, day_end: 8 },
  { id: 'c7', subject: 'Chemistry', plan_name: 'Coordination Compounds (High Weightage - 3 Qs)', day_start: 9, day_end: 13 },
  { id: 'c8', subject: 'Chemistry', plan_name: 'd- and f-Block Elements', day_start: 14, day_end: 16 },
  { id: 'c9', subject: 'Chemistry', plan_name: 'GOC (electronic effects, isomerism)', day_start: 17, day_end: 20 },
  { id: 'c10', subject: 'Chemistry', plan_name: 'Hydrocarbons + Haloalkanes/Haloarenes', day_start: 21, day_end: 24 },
  { id: 'c11', subject: 'Chemistry', plan_name: 'Alcohols/Phenols/Ethers + Aldehydes/Ketones/Acids', day_start: 25, day_end: 28 },
  { id: 'c12', subject: 'Chemistry', plan_name: 'Amines + Biomolecules', day_start: 29, day_end: 30 },
  { id: 'c13', subject: 'Chemistry', plan_name: 'Chemical Kinetics', day_start: 31, day_end: 32 },
  { id: 'c14', subject: 'Chemistry', plan_name: 'Thermodynamics & Thermochemistry', day_start: 33, day_end: 34 },
  { id: 'c15', subject: 'Chemistry', plan_name: 'Solutions & Colligative Properties', day_start: 35, day_end: 36 },
  { id: 'p1', subject: 'Physics', plan_name: 'Units, Dimensions, Errors + Maths tools', day_start: 1, day_end: 2 },
  { id: 'p2', subject: 'Physics', plan_name: 'Modern Physics (Dual Nature, Atoms, Nuclei)', day_start: 3, day_end: 4 },
  { id: 'p3', subject: 'Physics', plan_name: 'Semiconductors & Logic Gates (No Transistors)', day_start: 5, day_end: 6 },
  { id: 'p4', subject: 'Physics', plan_name: 'Current Electricity (No Potentiometer/Colour Code)', day_start: 7, day_end: 9 },
  { id: 'p5', subject: 'Physics', plan_name: 'Electrostatics', day_start: 10, day_end: 12 },
  { id: 'p6', subject: 'Physics', plan_name: 'Capacitance', day_start: 13, day_end: 14 },
  { id: 'p7', subject: 'Physics', plan_name: 'Ray Optics', day_start: 15, day_end: 17 },
  { id: 'p8', subject: 'Physics', plan_name: 'Wave Optics', day_start: 18, day_end: 20 },
  { id: 'p9', subject: 'Physics', plan_name: 'KTG + Thermodynamics', day_start: 21, day_end: 23 },
  { id: 'p10', subject: 'Physics', plan_name: 'Gravitation', day_start: 24, day_end: 25 },
  { id: 'p11', subject: 'Physics', plan_name: 'Magnetic Effects of Current', day_start: 26, day_end: 28 },
  { id: 'p12', subject: 'Physics', plan_name: 'Alternating Current (+ minimal EMI)', day_start: 29, day_end: 30 },
  { id: 'p13', subject: 'Physics', plan_name: 'EM Waves', day_start: 31, day_end: 31 },
  { id: 'p14', subject: 'Physics', plan_name: 'Simple Harmonic Motion', day_start: 32, day_end: 36 },
  { id: 'm1', subject: 'Maths', plan_name: 'Basic Maths, Logs, Indices', day_start: 1, day_end: 2 },
  { id: 'm2', subject: 'Maths', plan_name: 'Matrices & Determinants', day_start: 3, day_end: 4 },
  { id: 'm3', subject: 'Maths', plan_name: 'Quadratic Equations + Complex Numbers', day_start: 5, day_end: 7 },
  { id: 'm4', subject: 'Maths', plan_name: 'Sets, Relations & Functions', day_start: 8, day_end: 9 },
  { id: 'm5', subject: 'Maths', plan_name: 'Sequence & Series', day_start: 10, day_end: 11 },
  { id: 'm6', subject: 'Maths', plan_name: 'Binomial Theorem', day_start: 12, day_end: 13 },
  { id: 'm7', subject: 'Maths', plan_name: 'Statistics', day_start: 14, day_end: 15 },
  { id: 'm8', subject: 'Maths', plan_name: 'Vector Algebra', day_start: 16, day_end: 18 },
  { id: 'm9', subject: 'Maths', plan_name: '3D Geometry (Lines ONLY \u2014 Planes Deleted)', day_start: 19, day_end: 21 },
  { id: 'm10', subject: 'Maths', plan_name: 'Permutations & Combinations', day_start: 22, day_end: 24 },
  { id: 'm11', subject: 'Maths', plan_name: 'Probability', day_start: 25, day_end: 27 },
  { id: 'm12', subject: 'Maths', plan_name: 'Straight Lines + Circles', day_start: 28, day_end: 31 }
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
CHAPTER_CALENDAR.forEach((ch) => {
  CHAPTER_TO_PLAN[`${ch.subject}::${ch.plan_name}`] = ch.plan_name;
  CHAPTER_TO_PLAN[ch.plan_name] = ch.plan_name;
  (CHAPTER_ALIASES[ch.plan_name] || []).forEach((alias) => {
    CHAPTER_TO_PLAN[`${ch.subject}::${alias}`] = ch.plan_name;
    CHAPTER_TO_PLAN[alias] = ch.plan_name;
  });
});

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

const MARKS_PERCENTILE_CURVE = [
  [300, 100.0], [280, 99.98], [250, 99.9], [220, 99.7], [190, 99.3],
  [170, 98.8], [150, 98.0], [130, 96.8], [110, 95.0], [90, 92.0],
  [70, 87.0], [50, 78.0], [30, 62.0], [10, 40.0], [0, 25.0], [-75, 1.0]
];

function chapterMatches(q, ch) {
  if (q.subject !== ch.subject) return false;
  return q.chapter === ch.plan_name || (CHAPTER_ALIASES[ch.plan_name] || []).includes(q.chapter);
}

function hasChoices(q) {
  const opts = q.options;
  const hasOpts = Array.isArray(opts)
    ? opts.some((o) => o && ((o.text && String(o.text).trim()) || o.image))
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

function shuffle(array) {
  const arr = [...array];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function pickMixedQuestions(pool, limit) {
  const sortPriority = (list) => [
    ...shuffle(list.filter((q) => q.priority === 1)),
    ...shuffle(list.filter((q) => q.priority !== 1))
  ];
  return [
    ...sortPriority(pool.filter(hasChoices)),
    ...sortPriority(pool.filter((q) => !hasChoices(q)))
  ].slice(0, limit);
}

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
  for (const att of [...(attempts || [])].reverse()) {
    for (const d of att.details || []) {
      if (!d?.id || !['correct', 'wrong', 'unattempted'].includes(d.status)) continue;
      if (d.status === 'unattempted') {
        const ansKey = String((questionMap.get(d.id)?.correct_ans ?? d.correct_ans) || '').trim();
        if (!ansKey) continue;
      }
      const cur = historyById.get(d.id) || {
        detail: d, wrongCount: 0, unattemptedCount: 0, streak: 0, lastStatus: null, lastWrongDate: null, lastCorrectDate: null, lastAttemptDate: att.date, quizTitle: att.quiz_title
      };
      cur.detail = d;
      cur.lastAttemptDate = att.date;
      cur.quizTitle = att.quiz_title;
      if (d.status === 'wrong' || d.status === 'unattempted') {
        if (d.status === 'wrong') cur.wrongCount += 1;
        else cur.unattemptedCount += 1;
        cur.streak = 0;
        cur.lastStatus = d.status;
        cur.lastWrongDate = att.date;
      } else if (cur.wrongCount + cur.unattemptedCount > 0) {
        cur.streak += 1;
        cur.lastStatus = 'correct';
        cur.lastCorrectDate = att.date;
      }
      historyById.set(d.id, cur);
    }
  }
  const now = Date.now();
  const mistakes = [];
  const redeemed = [];
  for (const [id, st] of historyById.entries()) {
    if (st.wrongCount + st.unattemptedCount === 0) continue;
    const baseQ = questionMap.get(id) || st.detail;
    if (st.streak >= 2) {
      redeemed.push({ id, question: baseQ, wrong_count: st.wrongCount, unattempted_count: st.unattemptedCount, redeemed_at: st.lastCorrectDate });
      continue;
    }
    const nextReviewMs = st.streak === 1 && st.lastCorrectDate
      ? new Date(st.lastCorrectDate).getTime() + 3 * 86400000
      : null;
    const isDue = st.streak === 0 || (nextReviewMs !== null && now >= nextReviewMs);
    const issueType = st.wrongCount === 0 ? 'unattempted' : (st.detail.status === 'unattempted' ? 'unattempted' : 'wrong');
    const unresolvedLabel = issueType === 'unattempted' ? 'Unattempted \u2022 Due Now' : 'Unresolved \u2022 Due Now';
    mistakes.push({
      question: baseQ,
      last_user_ans: st.detail.user_ans,
      last_status: issueType,
      last_attempt_date: st.lastAttemptDate,
      quiz_title: st.quizTitle,
      wrong_count: st.wrongCount,
      unattempted_count: st.unattemptedCount,
      redemption_streak: st.streak,
      required_streak: 2,
      next_review_at: nextReviewMs ? new Date(nextReviewMs).toISOString() : null,
      is_due: isDue,
      due_label: st.streak === 0 ? unresolvedLabel : (isDue ? '3d Check Due' : '3d Cooldown')
    });
  }
  mistakes.sort((a, b) => Number(b.is_due) - Number(a.is_due) || new Date(b.last_attempt_date) - new Date(a.last_attempt_date));
  return { mistakes, redeemed };
}

function buildRetryUnattemptedWrongQuiz(attempt, questionList = []) {
  const details = Array.isArray(attempt?.details) ? attempt.details : [];
  const questionMap = new Map((Array.isArray(questionList) ? questionList : []).map((q) => [q.id, q]));
  const seen = new Set();
  const questions = [];
  for (const d of details) {
    if (!d?.id || seen.has(d.id)) continue;
    if (d.status !== 'wrong' && d.status !== 'unattempted') continue;
    seen.add(d.id);
    const src = questionMap.get(d.id);
    questions.push(src ? { ...src } : {
      id: d.id,
      subject: d.subject || 'General',
      chapter: d.chapter || 'Uncategorized',
      q_text: d.q_text || '',
      images: Array.isArray(d.images) ? d.images : [],
      options: Array.isArray(d.options) ? d.options : [],
      correct_ans: d.correct_ans || '',
      explanation: d.explanation || '',
      url: d.url || '',
      paper_info: d.paper_info || ''
    });
  }
  const baseTitle = String(attempt?.quiz_title || 'Test')
    .replace(/^Retry \(Wrong & Unattempted\)\s*\u2022\s*/i, '')
    .replace(/\s*\(\d+\s*Qs\)\s*$/i, '')
    .trim();
  return {
    success: true,
    source_attempt_id: attempt?.id || null,
    quiz_title: `Retry (Wrong & Unattempted) \u2022 ${baseTitle} (${questions.length} Qs)`,
    duration_minutes: Math.max(5, Math.ceil(questions.length * 1.5)),
    total_questions: questions.length,
    questions
  };
}

function computeStreakStats(attempts) {
  const todayStr = new Date().toISOString().slice(0, 10);
  const days = new Set((attempts || []).map((a) => (a.date || '').slice(0, 10)).filter(Boolean));
  const questionsToday = (attempts || [])
    .filter((a) => (a.date || '').slice(0, 10) === todayStr)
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

function buildChaptersSummary(allQuestions) {
  return CHAPTER_CALENDAR.map((ch) => {
    const qList = allQuestions.filter((q) => chapterMatches(q, ch));
    const p1Count = qList.filter((q) => q.priority === 1).length;
    const p2Count = qList.filter((q) => q.priority === 2).length;
    const p3Count = qList.filter((q) => (q.priority || 3) >= 3).length;
    return {
      ...ch,
      total_questions: qList.length,
      most_expected_count: p1Count,
      p1_count: p1Count,
      p2_count: p2Count,
      p3_count: p3Count,
      total_tests: Math.ceil(qList.length / 25),
      p1_tests: Math.ceil(p1Count / 25),
      p2_tests: Math.ceil(p2Count / 25),
      p3_tests: Math.ceil(p3Count / 25),
      questions_per_test: 25
    };
  });
}

function buildDailyQuiz(allQuestions, { day = 5, subject = 'All', priority = 'all' } = {}) {
  const dayNum = parseInt(day, 10) || 5;
  const subjectFilter = subject || 'All';
  const priorityOnly = priority === '1' || priority === true;
  const coveredChapters = CHAPTER_CALENDAR.filter((c) => c.day_start <= dayNum);

  const getSubjQuestions = (subj, limit) => {
    const subjChaps = coveredChapters.filter((c) => c.subject === subj);
    let pool = allQuestions.filter((q) => subjChaps.some((ch) => chapterMatches(q, ch)));
    if (pool.length < limit) pool = allQuestions.filter((q) => q.subject === subj);
    if (priorityOnly) {
      const p1Pool = pool.filter((q) => q.priority === 1);
      if (p1Pool.length >= limit) pool = p1Pool;
    }
    return pickMixedQuestions(pool, limit);
  };

  const questions = ['Chemistry', 'Physics', 'Maths'].includes(subjectFilter)
    ? getSubjQuestions(subjectFilter, 15)
    : [
        ...getSubjQuestions('Chemistry', 10),
        ...getSubjQuestions('Physics', 10),
        ...getSubjQuestions('Maths', 10)
      ];

  const labelParts = [`Day ${dayNum}`];
  if (subjectFilter !== 'All') labelParts.push(subjectFilter);
  if (priorityOnly) labelParts.push('P1');

  return {
    success: true,
    day: dayNum,
    quiz_title: `Daily Practice - ${labelParts.join(' \u2022 ')} (${questions.length} Qs)`,
    duration_minutes: Math.max(15, questions.length),
    total_questions: questions.length,
    questions
  };
}

function matchesPriorityFilter(q, priorityParam) {
  const pStr = String(priorityParam || 'all').trim().toLowerCase();
  if (!pStr || pStr === 'all') return true;
  const allowed = pStr.split(',').map((s) => Number(s.trim())).filter(Boolean);
  if (allowed.length === 0) return true;
  const qp = Number(q.priority) || 3;
  return allowed.includes(qp) || (allowed.includes(3) && qp >= 3);
}

function buildCustomQuiz(allQuestions, { subjects = 'Chemistry,Physics,Maths', chapters = '', priority = 'all', count = 20, duration = 0 } = {}) {
  const subjectsParam = Array.isArray(subjects)
    ? subjects
    : String(subjects || 'Chemistry,Physics,Maths').split(',').map((s) => s.trim()).filter(Boolean);
  const chaptersParam = Array.isArray(chapters)
    ? chapters
    : String(chapters || '').split(',').map((s) => s.trim()).filter(Boolean);
  const limit = Math.min(75, Math.max(5, parseInt(count, 10) || 20));
  const selectedChaps = chaptersParam.length > 0 ? CHAPTER_CALENDAR.filter((c) => chaptersParam.includes(c.id)) : [];

  const applyPriority = (list) => {
    if (!priority || priority === 'all') return list;
    const filtered = list.filter((q) => matchesPriorityFilter(q, priority));
    return filtered.length > 0 ? filtered : list;
  };

  let questions = [];
  if (selectedChaps.length > 0) {
    // Round-robin across selected chapters so multi-chapter 75Q drills cover every chosen topic evenly
    const queues = selectedChaps.map((ch) => {
      const chPool = applyPriority(allQuestions.filter((q) => chapterMatches(q, ch)));
      return pickMixedQuestions(chPool, limit);
    }).filter((arr) => arr.length > 0);

    const seen = new Set();
    let idx = 0;
    while (questions.length < limit) {
      let pushedAny = false;
      for (const qArr of queues) {
        if (idx < qArr.length && questions.length < limit) {
          const item = qArr[idx];
          if (!seen.has(item.id)) {
            seen.add(item.id);
            questions.push(item);
            pushedAny = true;
          }
        }
      }
      if (!pushedAny) break;
      idx++;
    }
  } else {
    const pool = applyPriority(allQuestions.filter((q) => subjectsParam.includes(q.subject)));
    questions = pickMixedQuestions(pool, limit);
  }

  const parsedDur = parseInt(duration, 10) || 0;
  const durationMinutes = parsedDur > 0
    ? Math.min(240, Math.max(5, parsedDur))
    : (limit === 75 ? 180 : Math.max(10, Math.round(questions.length * 1.5)));
  const prSuffix = priority && priority !== 'all' ? ` • P${priority}` : '';
  const timeSuffix = durationMinutes === 180 ? ' • 3 Hrs' : '';
  const scopeLabel = selectedChaps.length > 0 ? `${selectedChaps.length} Chs` : subjectsParam.join('/');

  return {
    success: true,
    quiz_title: `Custom Practice (${scopeLabel}${prSuffix} • ${questions.length} Qs${timeSuffix})`,
    duration_minutes: durationMinutes,
    total_questions: questions.length,
    questions
  };
}

function buildChapterQuiz(allQuestions, { chapter_id, subject, chapter, test_num = 1, priority = 'all' } = {}) {
  const testNum = Math.max(1, parseInt(test_num, 10) || 1);
  let chObj = null;
  if (chapter_id) {
    chObj = CHAPTER_CALENDAR.find((c) => c.id === chapter_id);
  } else if (subject && chapter) {
    chObj = CHAPTER_CALENDAR.find(
      (c) =>
        c.subject.toLowerCase() === subject.toLowerCase() &&
        (c.plan_name.toLowerCase() === chapter.toLowerCase() ||
          (CHAPTER_ALIASES[c.plan_name] || []).some((a) => a.toLowerCase() === chapter.toLowerCase()))
    );
  } else if (CHAPTER_CALENDAR.length > 0) {
    chObj = CHAPTER_CALENDAR[0];
  }
  if (!chObj) return null;

  let pool = allQuestions.filter((q) => chapterMatches(q, chObj));
  const pStr = String(priority || 'all').trim().toLowerCase();
  const hasPrFilter = pStr && pStr !== 'all';
  if (hasPrFilter) {
    pool = pool.filter((q) => matchesPriorityFilter(q, pStr));
  }

  const fullSorted = [
    ...pool.filter((q) => q.priority === 1 && hasChoices(q)),
    ...pool.filter((q) => q.priority === 1 && !hasChoices(q)),
    ...pool.filter((q) => q.priority === 2 && hasChoices(q)),
    ...pool.filter((q) => q.priority === 2 && !hasChoices(q)),
    ...pool.filter((q) => (q.priority || 3) >= 3 && hasChoices(q)),
    ...pool.filter((q) => (q.priority || 3) >= 3 && !hasChoices(q))
  ];
  const totalTests = Math.ceil(fullSorted.length / 25);
  const startIdx = (testNum - 1) * 25;
  const finalQuestions = fullSorted.slice(startIdx, startIdx + 25).map((q) => ({
    ...q,
    is_most_expected: q.priority === 1
  }));

  const batchLabel = hasPrFilter ? ` [Priority ${pStr} Batch]` : '';
  return {
    success: true,
    chapter_info: chObj,
    priority: pStr || 'all',
    test_num: testNum,
    total_tests: totalTests,
    quiz_title: `${chObj.subject}: ${chObj.plan_name}${batchLabel} - Test ${testNum} (${finalQuestions.length} Qs)`,
    duration_minutes: 40,
    total_questions: finalQuestions.length,
    questions: finalQuestions
  };
}

function buildWeeklyQuiz(allQuestions, { week = 1 } = {}) {
  const weekNum = parseInt(week, 10) || 1;
  const coveredChapters = CHAPTER_CALENDAR.filter((c) => c.day_start <= weekNum * 7);
  const getSubjQuestions = (subj) => {
    const subjChaps = coveredChapters.filter((c) => c.subject === subj);
    let pool = allQuestions.filter((q) => subjChaps.some((ch) => chapterMatches(q, ch)));
    if (pool.length < 15) pool = allQuestions.filter((q) => q.subject === subj);
    return pickMixedQuestions(pool, 15);
  };
  const questions = [
    ...getSubjQuestions('Chemistry'),
    ...getSubjQuestions('Physics'),
    ...getSubjQuestions('Maths')
  ];
  return {
    success: true,
    week: weekNum,
    quiz_title: `Weekly Cumulative Test - Week ${weekNum}`,
    duration_minutes: 60,
    total_questions: questions.length,
    questions
  };
}

function buildFullMockQuiz(allQuestions) {
  const getSubjQuestions = (subj) => pickMixedQuestions(allQuestions.filter((q) => q.subject === subj), 25);
  const questions = [
    ...getSubjQuestions('Chemistry'),
    ...getSubjQuestions('Physics'),
    ...getSubjQuestions('Maths')
  ];
  return {
    success: true,
    quiz_title: 'JEE (Main) 2027 Official NTA CBT Mock Test (75 Qs)',
    duration_minutes: 180,
    total_questions: questions.length,
    questions
  };
}

function buildVaultData(allQuestions, attempts, bookmarkMap, dbMode = 'local') {
  const questionMap = new Map(allQuestions.map((q) => [q.id, q]));
  const bookmarks = Object.values(bookmarkMap || {})
    .filter((entry) => entry.bookmarked)
    .map((entry) => ({
      ...entry,
      question: questionMap.get(entry.q_id) || entry.question || null
    }))
    .filter((entry) => entry.question)
    .sort((a, b) => new Date(b.updated_at || 0) - new Date(a.updated_at || 0));

  const { mistakes: rawMistakes, redeemed } = getMistakesFromAttempts(attempts, questionMap);
  const mistakes = rawMistakes.map((m) => ({
    ...m,
    meta: (bookmarkMap && bookmarkMap[m.question.id]) || { q_id: m.question.id, bookmarked: false, tag: '', note: '' }
  }));

  return {
    success: true,
    db_mode: dbMode,
    bookmarks,
    mistakes,
    due_count: mistakes.filter((m) => m.is_due).length,
    redeemed_count: redeemed.length,
    redeemed: redeemed.slice(0, 20),
    tags: bookmarkMap || {}
  };
}

function buildMistakesQuiz(allQuestions, attempts, bookmarkMap, { mode = 'all', tag = 'All', limit = 30 } = {}) {
  const maxQ = Math.min(75, Math.max(1, parseInt(limit, 10) || 30));
  const questionMap = new Map(allQuestions.map((q) => [q.id, q]));
  const { mistakes: activeMistakes, redeemed } = getMistakesFromAttempts(attempts, questionMap);
  const byId = new Map();

  if (mode === 'due') {
    for (const m of activeMistakes) {
      if (m.is_due) byId.set(m.question.id, m.question);
    }
  }
  if (mode === 'all' || mode === 'mistakes') {
    for (const m of activeMistakes) byId.set(m.question.id, m.question);
  }
  if (mode === 'all' || mode === 'bookmarked') {
    for (const entry of Object.values(bookmarkMap || {})) {
      if (!entry.bookmarked) continue;
      const q = questionMap.get(entry.q_id);
      if (q) byId.set(q.id, q);
    }
  }

  let questions = Array.from(byId.values());
  if (tag && tag !== 'All') {
    questions = questions.filter((q) => (bookmarkMap?.[q.id]?.tag || '') === tag);
  }
  const subjOrder = { Chemistry: 1, Physics: 2, Maths: 3 };
  questions = questions.slice(0, maxQ).sort((a, b) => (subjOrder[a.subject] || 9) - (subjOrder[b.subject] || 9));

  return {
    success: true,
    quiz_title: mode === 'due'
      ? `Spaced-Repetition Due Queue (${questions.length} Qs)`
      : `Mistake & Bookmark Reattempt (${questions.length} Qs)`,
    duration_minutes: Math.max(10, Math.ceil(questions.length * 1.5)),
    total_questions: questions.length,
    due_count: activeMistakes.filter((m) => m.is_due).length,
    redeemed_count: redeemed.length,
    questions
  };
}

function gradeQuizSubmission({ quiz_title, user_answers, questions, time_spent_seconds, question_times, client_attempt_id, date }, appConfig = DEFAULT_APP_CONFIG) {
  const wrongDelta = appConfig?.negative_marking === false ? 0 : -1;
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

  const reviewedQuestions = questions.map((q) => {
    const subj = q.subject || 'General';
    const ch = q.chapter || 'Uncategorized';
    const userAns = user_answers && user_answers[q.id] ? user_answers[q.id] : null;
    const correctAns = q.correct_ans || '';

    if (!subjectBreakdown[subj]) subjectBreakdown[subj] = { correct: 0, wrong: 0, unattempted: 0, score: 0, total: 0 };
    if (!chapterBreakdown[ch]) chapterBreakdown[ch] = { correct: 0, wrong: 0, unattempted: 0, ungraded: 0, total: 0 };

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
      status,
      score: qScore,
      explanation: q.explanation,
      subject: subj,
      chapter: ch,
      plan_chapter: CHAPTER_TO_PLAN[`${subj}::${ch}`] || CHAPTER_TO_PLAN[ch] || ch,
      time_spent_seconds: question_times && question_times[q.id] ? question_times[q.id] : 0,
      url: q.url || '',
      paper_info: q.paper_info
    };
  });

  const accuracy = totalCorrect + totalWrong > 0 ? Math.round((totalCorrect / (totalCorrect + totalWrong)) * 100) : 0;
  const weakChapters = Object.keys(chapterBreakdown).filter((ch) => {
    const c = chapterBreakdown[ch];
    const gradable = c.total - (c.ungraded || 0);
    return c.wrong > c.correct || (gradable >= 2 && c.correct === 0 && c.wrong > 0);
  });

  const maxMarks = questions.length * 4;
  const pctBand = estimateJeePercentile(score, maxMarks);
  return {
    id: client_attempt_id || 'att_' + Date.now(),
    date: date || new Date().toISOString(),
    quiz_title: quiz_title || 'Quiz Attempt',
    total_questions: questions.length,
    time_spent_seconds: time_spent_seconds || 0,
    score,
    max_marks: maxMarks,
    normalized_300: pctBand.normalized_300,
    estimated_percentile: pctBand.estimated_percentile,
    target_score: appConfig?.target_score || DEFAULT_APP_CONFIG.target_score,
    negative_marking: appConfig?.negative_marking !== false,
    accuracy_percent: accuracy,
    correct_count: totalCorrect,
    wrong_count: totalWrong,
    unattempted_count: totalUnattempted,
    subject_breakdown: subjectBreakdown,
    weak_chapters: weakChapters,
    details: reviewedQuestions
  };
}

function buildAnalyticsData(attempts, bookmarkMap, appConfig = DEFAULT_APP_CONFIG, dbMode = 'local') {
  let totalQuestionsSolved = 0;
  let totalCorrect = 0;
  const weakChapterCounts = {};
  const subjectTotals = {
    Chemistry: { correct: 0, wrong: 0, score: 0, total: 0 },
    Physics: { correct: 0, wrong: 0, score: 0, total: 0 },
    Maths: { correct: 0, wrong: 0, score: 0, total: 0 }
  };
  const scoreTrend = [];

  (attempts || []).forEach((att) => {
    totalQuestionsSolved += att.total_questions || 0;
    totalCorrect += att.correct_count || 0;
    const est = estimateJeePercentile(att.score, att.max_marks || (att.total_questions || 0) * 4);
    if (scoreTrend.length < 10) {
      scoreTrend.push({
        id: att.id,
        date: att.date,
        quiz_title: att.quiz_title,
        score: att.score,
        max_marks: att.max_marks || (att.total_questions || 0) * 4,
        normalized_300: att.normalized_300 ?? est.normalized_300,
        estimated_percentile: att.estimated_percentile ?? est.estimated_percentile,
        accuracy_percent: att.accuracy_percent || 0
      });
    }
    if (att.weak_chapters) {
      att.weak_chapters.forEach((ch) => {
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
  Object.values(bookmarkMap || {}).forEach((b) => {
    if (b.tag && errorTagCounts[b.tag] !== undefined) errorTagCounts[b.tag] += 1;
  });

  const avgAccuracy = totalQuestionsSolved > 0 ? Math.round((totalCorrect / totalQuestionsSolved) * 100) : 0;
  const { streak_days, questions_today } = computeStreakStats(attempts);
  const avgNorm300 = scoreTrend.length > 0
    ? Math.round(scoreTrend.reduce((s, t) => s + t.normalized_300, 0) / scoreTrend.length)
    : 0;
  const bestNorm300 = scoreTrend.length > 0 ? Math.max(...scoreTrend.map((t) => t.normalized_300)) : 0;
  const projected = scoreTrend.length > 0 ? estimateJeePercentile(avgNorm300, 300) : { normalized_300: 0, estimated_percentile: 0 };

  return {
    success: true,
    db_mode: dbMode,
    stats: {
      total_tests_taken: (attempts || []).length,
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
      target_score: appConfig?.target_score || DEFAULT_APP_CONFIG.target_score,
      target_percentile: appConfig?.target_percentile || DEFAULT_APP_CONFIG.target_percentile,
      exam_date: appConfig?.exam_date || DEFAULT_APP_CONFIG.exam_date
    },
    score_trend: scoreTrend,
    attempt_ids: (attempts || []).map((a) => a.id),
    recent_attempts: (attempts || []).slice(0, 10)
  };
}

function buildProgressData(attempts) {
  const chapterStatsMap = {};
  CHAPTER_CALENDAR.forEach((c) => {
    chapterStatsMap[c.plan_name] = { total_attempted: 0, correct: 0, wrong: 0 };
  });

  (attempts || []).forEach((att) => {
    (att.details || []).forEach((d) => {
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
  });

  const chapterMatrix = CHAPTER_CALENDAR.map((ch) => {
    const stat = chapterStatsMap[ch.plan_name] || { total_attempted: 0, correct: 0, wrong: 0 };
    const accuracy = stat.total_attempted > 0 ? Math.round((stat.correct / stat.total_attempted) * 100) : 0;
    let status = 'Pending';
    if (stat.total_attempted >= 10 && accuracy >= 75) status = 'Mastered';
    else if (stat.total_attempted > 0) status = 'Practicing';
    return { ...ch, attempted: stat.total_attempted, correct: stat.correct, accuracy, status };
  });

  const masteredCount = chapterMatrix.filter((c) => c.status === 'Mastered').length;
  const practicingCount = chapterMatrix.filter((c) => c.status === 'Practicing').length;
  return {
    success: true,
    total_chapters: CHAPTER_CALENDAR.length,
    mastered_count: masteredCount,
    practicing_count: practicingCount,
    pending_count: CHAPTER_CALENDAR.length - (masteredCount + practicingCount),
    progress_percentage: Math.round(((masteredCount + practicingCount * 0.5) / CHAPTER_CALENDAR.length) * 100),
    attempt_ids: (attempts || []).map((a) => a.id),
    matrix: chapterMatrix
  };
}

module.exports = {
  CHAPTER_CALENDAR,
  CHAPTER_ALIASES,
  CHAPTER_TO_PLAN,
  DEFAULT_APP_CONFIG,
  MARKS_PERCENTILE_CURVE,
  chapterMatches,
  hasChoices,
  answersMatch,
  shuffle,
  pickMixedQuestions,
  estimateJeePercentile,
  getMistakesFromAttempts,
  computeStreakStats,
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
};
