const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json({ limit: '10mb' }));

const qbPath = path.join(__dirname, 'jee-main-question-bank.json');
let rawData = { questions: [], summary: {} };
if (fs.existsSync(qbPath)) {
  try {
    rawData = JSON.parse(fs.readFileSync(qbPath, 'utf8'));
  } catch (e) {
    console.error('Error reading question bank JSON:', e);
  }
}

let allQuestions = rawData.questions || [];

function saveQuestionBank() {
  rawData.questions = allQuestions;
  rawData.summary = rawData.summary || {};
  rawData.summary.total_questions = allQuestions.length;
  fs.writeFileSync(qbPath, JSON.stringify(rawData, null, 2));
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

function shuffle(array) {
  const arr = [...array];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

const attemptsPath = path.join(__dirname, 'user-attempts.json');
function getAttempts() {
  if (fs.existsSync(attemptsPath)) {
    try {
      return JSON.parse(fs.readFileSync(attemptsPath, 'utf8'));
    } catch (e) {
      return [];
    }
  }
  return [];
}

function saveAttempt(attempt) {
  const attempts = getAttempts();
  attempts.unshift(attempt);
  fs.writeFileSync(attemptsPath, JSON.stringify(attempts, null, 2));
}

// 1. PUBLIC APIS
app.get('/api/chapters', (req, res) => {
  const chapterStats = CHAPTER_CALENDAR.map(ch => {
    const qList = allQuestions.filter(q => q.subject === ch.subject && q.chapter === ch.plan_name);
    const expectedCount = qList.filter(q => q.priority === 1).length;
    const totalTests = Math.max(1, Math.ceil(qList.length / 25));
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

app.get('/api/quiz/daily', (req, res) => {
  const day = parseInt(req.query.day || '5');
  const coveredChapters = CHAPTER_CALENDAR.filter(c => c.day_start <= day);

  const getSubjQuestions = (subj) => {
    const subjChaps = coveredChapters.filter(c => c.subject === subj).map(c => c.plan_name);
    let pool = allQuestions.filter(q => q.subject === subj && subjChaps.includes(q.chapter));
    if (pool.length < 10) {
      pool = allQuestions.filter(q => q.subject === subj);
    }
    const p1 = pool.filter(q => q.priority === 1);
    const rest = pool.filter(q => q.priority !== 1);
    const combined = [...shuffle(p1), ...shuffle(rest)];
    return combined.slice(0, 10);
  };

  const questions = [
    ...getSubjQuestions('Chemistry'),
    ...getSubjQuestions('Physics'),
    ...getSubjQuestions('Maths')
  ];

  res.json({
    success: true,
    day: day,
    quiz_title: `Daily Practice - Day ${day} (30 Questions)`,
    duration_minutes: 30,
    total_questions: questions.length,
    questions: questions
  });
});

app.get('/api/quiz/chapter', (req, res) => {
  const { chapter_id, subject, chapter, test_num } = req.query;
  const testNum = Math.max(1, parseInt(test_num || '1'));

  let chObj = null;
  if (chapter_id) {
    chObj = CHAPTER_CALENDAR.find(c => c.id === chapter_id);
  } else if (subject && chapter) {
    chObj = CHAPTER_CALENDAR.find(c => c.subject.toLowerCase() === subject.toLowerCase() && c.plan_name.toLowerCase() === chapter.toLowerCase());
  }

  if (!chObj && CHAPTER_CALENDAR.length > 0) {
    chObj = CHAPTER_CALENDAR[0];
  }

  const pool = allQuestions.filter(q => q.subject === chObj.subject && q.chapter === chObj.plan_name);
  const p1 = pool.filter(q => q.priority === 1);
  const rest = pool.filter(q => q.priority !== 1);
  
  const fullSorted = [...p1, ...rest];
  const totalTests = Math.max(1, Math.ceil(fullSorted.length / 25));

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
    quiz_title: `${chObj.subject}: ${chObj.plan_name} - Test ${testNum} (25 Qs)`,
    duration_minutes: 40,
    total_questions: finalQuestions.length,
    questions: finalQuestions
  });
});

app.get('/api/quiz/weekly', (req, res) => {
  const week = parseInt(req.query.week || '1');
  const dayLimit = week * 7;
  const coveredChapters = CHAPTER_CALENDAR.filter(c => c.day_start <= dayLimit);

  const getSubjQuestions = (subj) => {
    const subjChaps = coveredChapters.filter(c => c.subject === subj).map(c => c.plan_name);
    let pool = allQuestions.filter(q => q.subject === subj && subjChaps.includes(q.chapter));
    if (pool.length < 15) {
      pool = allQuestions.filter(q => q.subject === subj);
    }
    const p1 = pool.filter(q => q.priority === 1);
    const rest = pool.filter(q => q.priority !== 1);
    return [...shuffle(p1), ...shuffle(rest)].slice(0, 15);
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

app.get('/api/quiz/full-mock', (req, res) => {
  const getSubjQuestions = (subj) => {
    const pool = allQuestions.filter(q => q.subject === subj);
    const p1 = pool.filter(q => q.priority === 1);
    const rest = pool.filter(q => q.priority !== 1);
    return [...shuffle(p1), ...shuffle(rest)].slice(0, 25);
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

app.post('/api/submit-test', (req, res) => {
  const { quiz_title, user_answers, questions, time_spent_seconds } = req.body;

  if (!questions || !Array.isArray(questions)) {
    return res.status(400).json({ success: false, error: 'Questions array is required' });
  }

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
      chapterBreakdown[ch] = { correct: 0, wrong: 0, unattempted: 0, total: 0 };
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
    } else if (userAns.trim().toUpperCase() === correctAns.trim().toUpperCase()) {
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
      qScore = -1;
      score -= 1;
      subjectBreakdown[subj].wrong += 1;
      subjectBreakdown[subj].score -= 1;
      chapterBreakdown[ch].wrong += 1;
    }

    return {
      id: q.id,
      q_text: q.q_text,
      options: q.options,
      correct_ans: q.correct_ans,
      user_ans: userAns,
      status: status,
      score: qScore,
      explanation: q.explanation,
      subject: subj,
      chapter: ch,
      paper_info: q.paper_info
    };
  });

  const accuracy = (totalCorrect + totalWrong > 0)
    ? Math.round((totalCorrect / (totalCorrect + totalWrong)) * 100)
    : 0;

  const weakChapters = Object.keys(chapterBreakdown).filter(ch => {
    const c = chapterBreakdown[ch];
    return c.wrong > c.correct || (c.total >= 2 && c.correct === 0);
  });

  const attemptData = {
    id: 'att_' + Date.now(),
    date: new Date().toISOString(),
    quiz_title: quiz_title || 'Quiz Attempt',
    total_questions: questions.length,
    time_spent_seconds: time_spent_seconds || 0,
    score: score,
    max_marks: questions.length * 4,
    accuracy_percent: accuracy,
    correct_count: totalCorrect,
    wrong_count: totalWrong,
    unattempted_count: totalUnattempted,
    subject_breakdown: subjectBreakdown,
    weak_chapters: weakChapters,
    details: reviewedQuestions
  };

  saveAttempt(attemptData);

  res.json({
    success: true,
    result: attemptData
  });
});

app.get('/api/analytics', (req, res) => {
  const attempts = getAttempts();
  
  let totalTests = attempts.length;
  let totalQuestionsSolved = 0;
  let totalCorrect = 0;
  let totalScore = 0;
  
  const weakChapterCounts = {};

  attempts.forEach(att => {
    totalQuestionsSolved += att.total_questions;
    totalCorrect += att.correct_count;
    totalScore += att.score;
    if (att.weak_chapters) {
      att.weak_chapters.forEach(ch => {
        weakChapterCounts[ch] = (weakChapterCounts[ch] || 0) + 1;
      });
    }
  });

  const avgAccuracy = totalQuestionsSolved > 0
    ? Math.round((totalCorrect / totalQuestionsSolved) * 100)
    : 0;

  res.json({
    success: true,
    stats: {
      total_tests_taken: totalTests,
      total_questions_attempted: totalQuestionsSolved,
      avg_accuracy_percent: avgAccuracy,
      weak_chapters: weakChapterCounts
    },
    recent_attempts: attempts.slice(0, 10)
  });
});

// 2. PROGRESS TRACKER API
app.get('/api/progress', (req, res) => {
  const attempts = getAttempts();
  
  // Chapter performance map
  const chapterStatsMap = {};
  CHAPTER_CALENDAR.forEach(c => {
    chapterStatsMap[c.plan_name] = { total_attempted: 0, correct: 0, wrong: 0 };
  });

  attempts.forEach(att => {
    if (att.details) {
      att.details.forEach(d => {
        const ch = d.chapter;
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
    matrix: chapterMatrix
  });
});

// 3. ADMIN PANEL APIS
app.get('/api/admin/system-stats', (req, res) => {
  const attempts = getAttempts();
  const p1Count = allQuestions.filter(q => q.priority === 1).length;
  const stats = {
    total_questions: allQuestions.length,
    priority1_questions: p1Count,
    total_attempts: attempts.length,
    total_chapters: CHAPTER_CALENDAR.length,
    storage_size_kb: Math.round(fs.statSync(qbPath).size / 1024)
  };
  res.json({ success: true, stats: stats });
});

app.get('/api/admin/questions', (req, res) => {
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

app.post('/api/admin/question', (req, res) => {
  const newQ = req.body;
  if (!newQ.q_text || !newQ.subject || !newQ.chapter) {
    return res.status(400).json({ success: false, error: 'q_text, subject, and chapter are required' });
  }

  if (newQ.id) {
    const idx = allQuestions.findIndex(q => q.id === newQ.id);
    if (idx !== -1) {
      allQuestions[idx] = { ...allQuestions[idx], ...newQ };
    } else {
      allQuestions.unshift(newQ);
    }
  } else {
    newQ.id = 'q_' + Date.now();
    allQuestions.unshift(newQ);
  }

  saveQuestionBank();
  res.json({ success: true, question: newQ });
});

app.delete('/api/admin/question/:id', (req, res) => {
  const qId = req.params.id;
  const initialLen = allQuestions.length;
  allQuestions = allQuestions.filter(q => q.id !== qId);
  if (allQuestions.length < initialLen) {
    saveQuestionBank();
    res.json({ success: true, message: 'Question deleted successfully' });
  } else {
    res.status(404).json({ success: false, error: 'Question not found' });
  }
});

app.post('/api/admin/reset-attempts', (req, res) => {
  fs.writeFileSync(attemptsPath, JSON.stringify([], null, 2));
  res.json({ success: true, message: 'Attempt history reset successfully' });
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

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Server running on http://0.0.0.0:${PORT}`);
});
