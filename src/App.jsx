import React, { useState, useEffect } from 'react';
import { 
  Clock, BookOpen, CheckCircle2, XCircle, AlertCircle, 
  BarChart2, Play, ChevronRight, Pause, RotateCcw, Award, 
  Target, Zap, ExternalLink, Search, ShieldAlert, ArrowRight,
  Layers, Check, RefreshCw, Plus, Trash2, Edit3, FileText, User,
  HelpCircle, X, Sliders, ChevronLeft
} from 'lucide-react';

export default function App() {
  const [activeTab, setActiveTab] = useState('daily');
  const [chapters, setChapters] = useState([]);
  const [selectedDay, setSelectedDay] = useState(5);
  const [selectedWeek, setSelectedWeek] = useState(1);
  const [chapterSubjectFilter, setChapterSubjectFilter] = useState('All');
  const [chapterSearch, setChapterSearch] = useState('');

  // Quiz execution state
  const [currentQuiz, setCurrentQuiz] = useState(null);
  const [quizState, setQuizState] = useState('idle'); // idle | running | reviewing
  const [currentQIndex, setCurrentQIndex] = useState(0);
  const [userAnswers, setUserAnswers] = useState({});
  const [questionStatus, setQuestionStatus] = useState({}); // not_visited | not_answered | answered | review | ans_review
  const [timeLeftSeconds, setTimeLeftSeconds] = useState(0);
  const [timeSpentSeconds, setTimeSpentSeconds] = useState(0);
  const [activeSubjectTab, setActiveSubjectTab] = useState('Chemistry');
  const [showQuestionPaper, setShowQuestionPaper] = useState(false);
  const [showSubmitModal, setShowSubmitModal] = useState(false);

  // Results & Analytics state
  const [quizResult, setQuizResult] = useState(null);
  const [analyticsData, setAnalyticsData] = useState(null);
  const [reviewFilter, setReviewFilter] = useState('all');
  const [loading, setLoading] = useState(false);

  // Progress Tracker state
  const [progressData, setProgressData] = useState(null);
  const [progressFilter, setProgressFilter] = useState('All');
  const [progressSearch, setProgressSearch] = useState('');

  // Admin Panel state
  const [adminStats, setAdminStats] = useState(null);
  const [adminQuestions, setAdminQuestions] = useState([]);
  const [adminSearch, setAdminSearch] = useState('');
  const [adminSubjFilter, setAdminSubjFilter] = useState('All');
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

  useEffect(() => {
    fetchChapters();
    fetchAnalytics();
    fetchProgress();
  }, []);

  useEffect(() => {
    if (activeTab === 'progress') fetchProgress();
    if (activeTab === 'analytics') fetchAnalytics();
    if (activeTab === 'admin') {
      fetchAdminStats();
      fetchAdminQuestions(1, adminSearch, adminSubjFilter);
    }
  }, [activeTab]);

  useEffect(() => {
    let timer = null;
    if (quizState === 'running' && timeLeftSeconds > 0) {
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
      }, 1000);
    }
    return () => clearInterval(timer);
  }, [quizState, timeLeftSeconds]);

  const fetchChapters = async () => {
    try {
      const res = await fetch('/api/chapters');
      const data = await res.json();
      if (data.success) {
        setChapters(data.chapters);
      }
    } catch (e) {
      console.error('Failed to fetch chapters:', e);
    }
  };

  const fetchAnalytics = async () => {
    try {
      const res = await fetch('/api/analytics');
      const data = await res.json();
      if (data.success) {
        setAnalyticsData(data);
      }
    } catch (e) {
      console.error('Failed to fetch analytics:', e);
    }
  };

  const fetchProgress = async () => {
    try {
      const res = await fetch('/api/progress');
      const data = await res.json();
      if (data.success) {
        setProgressData(data);
      }
    } catch (e) {
      console.error('Failed to fetch progress:', e);
    }
  };

  const fetchAdminStats = async () => {
    try {
      const res = await fetch('/api/admin/system-stats');
      const data = await res.json();
      if (data.success) {
        setAdminStats(data.stats);
      }
    } catch (e) {
      console.error('Failed to fetch admin stats:', e);
    }
  };

  const fetchAdminQuestions = async (page = 1, search = '', subject = 'All') => {
    try {
      let url = `/api/admin/questions?page=${page}&limit=15`;
      if (search) url += `&search=${encodeURIComponent(search)}`;
      if (subject && subject !== 'All') url += `&subject=${encodeURIComponent(subject)}`;
      
      const res = await fetch(url);
      const data = await res.json();
      if (data.success) {
        setAdminQuestions(data.questions);
        setAdminPage(data.page);
        setAdminTotalPages(data.total_pages);
      }
    } catch (e) {
      console.error('Failed to fetch admin questions:', e);
    }
  };

  const startDailyQuiz = async (day) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/quiz/daily?day=${day}`);
      const data = await res.json();
      if (data.success) {
        initQuiz(data);
      }
    } catch (e) {
      alert('Failed to load daily quiz');
    } finally {
      setLoading(false);
    }
  };

  const startChapterQuiz = async (chapterId, testNum = 1) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/quiz/chapter?chapter_id=${chapterId}&test_num=${testNum}`);
      const data = await res.json();
      if (data.success) {
        initQuiz(data);
      }
    } catch (e) {
      alert('Failed to load chapter test');
    } finally {
      setLoading(false);
    }
  };

  const startWeeklyQuiz = async (week) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/quiz/weekly?week=${week}`);
      const data = await res.json();
      if (data.success) {
        initQuiz(data);
      }
    } catch (e) {
      alert('Failed to load weekly test');
    } finally {
      setLoading(false);
    }
  };

  const startFullMock = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/quiz/full-mock');
      const data = await res.json();
      if (data.success) {
        initQuiz(data);
      }
    } catch (e) {
      alert('Failed to load full mock test');
    } finally {
      setLoading(false);
    }
  };

  const initQuiz = (quizData) => {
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

  const handleAutoSubmit = () => {
    submitQuiz();
  };

  const submitQuiz = async () => {
    setShowSubmitModal(false);
    setLoading(true);
    try {
      const res = await fetch('/api/submit-test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          quiz_title: currentQuiz.quiz_title,
          user_answers: userAnswers,
          questions: currentQuiz.questions,
          time_spent_seconds: timeSpentSeconds
        })
      });
      const data = await res.json();
      if (data.success) {
        setQuizResult(data.result);
        setQuizState('reviewing');
        fetchAnalytics();
        fetchProgress();
      }
    } catch (e) {
      alert('Error submitting test');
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
    setEditingQuestion(q);
    setQFormData({
      id: q.id,
      q_text: q.q_text || '',
      optionA: q.options?.A || '',
      optionB: q.options?.B || '',
      optionC: q.options?.C || '',
      optionD: q.options?.D || '',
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
      const res = await fetch('/api/admin/question', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (data.success) {
        setShowQuestionModal(false);
        fetchAdminQuestions(adminPage, adminSearch, adminSubjFilter);
        fetchAdminStats();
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
      const res = await fetch(`/api/admin/question/${qId}`, { method: 'DELETE' });
      const data = await res.json();
      if (data.success) {
        fetchAdminQuestions(adminPage, adminSearch, adminSubjFilter);
        fetchAdminStats();
      }
    } catch (e) {
      alert('Error deleting question');
    }
  };

  const handleResetAttempts = async () => {
    if (!confirm('WARNING: This will permanently delete all saved test attempts! Proceed?')) return;
    try {
      const res = await fetch('/api/admin/reset-attempts', { method: 'POST' });
      const data = await res.json();
      if (data.success) {
        alert('All attempt history has been reset.');
        fetchAnalytics();
        fetchProgress();
        fetchAdminStats();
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
                  SHIVANSH | OBC-NCL
                </span>
              </div>
              <p className="text-[11px] text-zinc-400">JEE Main January Session 1 Revision Engine</p>
            </div>
          </div>

          {/* Navigation Controls */}
          {quizState === 'idle' && (
            <div className="flex flex-wrap items-center gap-1 bg-[#121212] p-1 rounded-lg border border-zinc-800 text-xs font-medium">
              <button
                onClick={() => setActiveTab('daily')}
                className={`px-3 py-1.5 rounded-md transition flex items-center gap-1.5 ${
                  activeTab === 'daily' ? 'bg-zinc-800 text-emerald-400 border border-zinc-700/60 font-semibold' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Zap className="w-3.5 h-3.5 text-emerald-400" />
                Daily Test
              </button>
              <button
                onClick={() => setActiveTab('chapter')}
                className={`px-3 py-1.5 rounded-md transition flex items-center gap-1.5 ${
                  activeTab === 'chapter' ? 'bg-zinc-800 text-emerald-400 border border-zinc-700/60 font-semibold' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <BookOpen className="w-3.5 h-3.5 text-sky-400" />
                Chapter Tests
              </button>
              <button
                onClick={() => setActiveTab('weekly')}
                className={`px-3 py-1.5 rounded-md transition flex items-center gap-1.5 ${
                  activeTab === 'weekly' ? 'bg-zinc-800 text-emerald-400 border border-zinc-700/60 font-semibold' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Award className="w-3.5 h-3.5 text-amber-400" />
                Weekly Tests
              </button>
              <button
                onClick={() => setActiveTab('mock')}
                className={`px-3 py-1.5 rounded-md transition flex items-center gap-1.5 ${
                  activeTab === 'mock' ? 'bg-zinc-800 text-emerald-400 border border-zinc-700/60 font-semibold' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Target className="w-3.5 h-3.5 text-indigo-400" />
                75-Q Mock
              </button>
              <button
                onClick={() => setActiveTab('progress')}
                className={`px-3 py-1.5 rounded-md transition flex items-center gap-1.5 ${
                  activeTab === 'progress' ? 'bg-zinc-800 text-emerald-400 border border-zinc-700/60 font-semibold' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Layers className="w-3.5 h-3.5 text-teal-400" />
                Progress Tracker
              </button>
              <button
                onClick={() => setActiveTab('analytics')}
                className={`px-3 py-1.5 rounded-md transition flex items-center gap-1.5 ${
                  activeTab === 'analytics' ? 'bg-zinc-800 text-emerald-400 border border-zinc-700/60 font-semibold' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <BarChart2 className="w-3.5 h-3.5 text-purple-400" />
                Analytics
              </button>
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
      </header>

      {/* Main Container */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 py-6 overflow-x-hidden">
        {loading && (
          <div className="flex flex-col items-center justify-center py-24">
            <div className="w-8 h-8 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin"></div>
            <p className="mt-4 text-xs font-mono text-zinc-400">Initializing practice session...</p>
          </div>
        )}

        {/* ----------------- LANDING VIEWS ----------------- */}
        {!loading && quizState === 'idle' && (
          <div className="space-y-6 w-full">
            {/* VIEW 1: DAILY PRACTICE (PRIMARY DEFAULT LANDING VIEW) */}
            {activeTab === 'daily' && (
              <div className="space-y-6">
                <div className="bg-[#18181b] border border-zinc-800 rounded-xl p-6 shadow-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                    <span className="text-[11px] font-mono font-medium text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-0.5 rounded">
                      Target Daily Test
                    </span>
                    <span className="text-xs text-zinc-400 font-mono">30 Questions • 10 Chem / 10 Phys / 10 Maths</span>
                  </div>

                  <h2 className="text-xl font-semibold text-zinc-100 mb-2">
                    Daily Practice Session (Day {selectedDay})
                  </h2>
                  <p className="text-xs text-zinc-400 leading-relaxed mb-6 max-w-2xl">
                    Generate a 30-question test based on topics completed up to Day {selectedDay} of your 50-day master schedule. High weightage Priority 1 PYQs (2025/2026) are prioritized.
                  </p>

                  {/* Day Slider */}
                  <div className="bg-[#121212] border border-zinc-800 rounded-lg p-4 mb-6">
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

                  <button
                    onClick={() => startDailyQuiz(selectedDay)}
                    className="bg-emerald-600 hover:bg-emerald-500 text-white font-medium text-xs px-5 py-2.5 rounded-lg transition shadow-sm flex items-center gap-2"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    Start Day {selectedDay} Practice Test (30 Qs)
                  </button>
                </div>

                {/* Subject Syllabus Summary Grid */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="bg-[#18181b] border border-zinc-800 rounded-xl p-4">
                    <div className="text-xs font-mono text-emerald-400 font-semibold mb-1">Chemistry Topics</div>
                    <p className="text-xs text-zinc-300 leading-snug">
                      Mole Concept, Atomic Structure, Periodic Table, Chemical Bonding up to Day {selectedDay}.
                    </p>
                  </div>
                  <div className="bg-[#18181b] border border-zinc-800 rounded-xl p-4">
                    <div className="text-xs font-mono text-sky-400 font-semibold mb-1">Physics Topics</div>
                    <p className="text-xs text-zinc-300 leading-snug">
                      Units & Errors, Modern Physics (Dual Nature, Atoms, Nuclei), Current Electricity up to Day {selectedDay}.
                    </p>
                  </div>
                  <div className="bg-[#18181b] border border-zinc-800 rounded-xl p-4">
                    <div className="text-xs font-mono text-indigo-400 font-semibold mb-1">Maths Topics</div>
                    <p className="text-xs text-zinc-300 leading-snug">
                      Basic Maths, Matrices, Determinants, Quadratic Equations, Sequences up to Day {selectedDay}.
                    </p>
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
                    <p className="text-xs text-zinc-400">Select a test set (25 Qs per test) to practice authentic chapter PYQs</p>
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
                      const totalTests = ch.total_tests || Math.max(1, Math.ceil((ch.total_questions || 50) / 25));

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

                            <h3 className="font-semibold text-zinc-100 text-xs mb-3 line-clamp-2">
                              {ch.plan_name}
                            </h3>

                            <div className="flex items-center gap-3 text-xs text-zinc-400 mb-4 font-mono">
                              <span>Questions: <strong className="text-zinc-200">{ch.total_questions}</strong></span>
                              <span className="text-emerald-400">P1 Expected: <strong>{ch.most_expected_count}</strong></span>
                            </div>
                          </div>

                          {/* Multiple 25-Question Test Buttons */}
                          <div className="space-y-2 pt-2 border-t border-zinc-800/80">
                            <div className="text-[10px] text-zinc-400 font-mono flex justify-between">
                              <span>Available Test Sets:</span>
                              <span className="text-emerald-400 font-bold">{totalTests} Tests (25 Qs each)</span>
                            </div>

                            <div className="grid grid-cols-2 gap-2">
                              {Array.from({ length: totalTests }, (_, i) => i + 1).map(testNum => (
                                <button
                                  key={testNum}
                                  onClick={() => startChapterQuiz(ch.id, testNum)}
                                  className="bg-zinc-800 hover:bg-emerald-600/20 hover:border-emerald-500/40 text-zinc-200 hover:text-emerald-300 text-xs font-medium py-2 rounded-lg transition border border-zinc-700/60 flex items-center justify-center gap-1 font-mono"
                                >
                                  <Play className="w-3 h-3 fill-current text-emerald-400" />
                                  <span>Test {testNum} (25 Qs)</span>
                                </button>
                              ))}
                            </div>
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

            {/* VIEW 5: PROGRESS TRACKER */}
            {activeTab === 'progress' && (
              <div className="space-y-4">
                {progressData ? (
                  <>
                    <div className="bg-[#18181b] p-6 rounded-xl border border-zinc-800 shadow-sm">
                      <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
                        <div>
                          <h2 className="text-lg font-bold text-zinc-100">50-Day Schedule Progress Matrix</h2>
                          <p className="text-xs text-zinc-400 mt-0.5">Track chapter completion and practice mastery across all 41 chapters</p>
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
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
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
                    </div>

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
                        {analyticsData.recent_attempts.map(att => (
                          <div key={att.id} className="bg-[#121212] p-3 rounded-lg border border-zinc-800 flex flex-wrap items-center justify-between gap-3">
                            <div>
                              <div className="font-semibold text-zinc-200 text-xs">{att.quiz_title}</div>
                              <div className="text-[11px] text-zinc-500 font-mono mt-0.5">
                                {new Date(att.date).toLocaleDateString()} | Accuracy: {att.accuracy_percent}% | Time: {formatTimer(att.time_spent_seconds)}
                              </div>
                            </div>
                            <div className="flex items-center gap-3 font-mono">
                              <span className="text-xs font-bold text-emerald-400">Score: {att.score}/{att.max_marks}</span>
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
                        ))}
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
                {/* Admin System Summary Cards */}
                {adminStats && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono text-xs">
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
                      <span className="text-zinc-500 block text-[10px] uppercase">Database Size</span>
                      <strong className="text-xl font-bold text-sky-400">{adminStats.storage_size_kb} KB</strong>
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
                          fetchAdminQuestions(1, e.target.value, adminSubjFilter);
                        }}
                        className="bg-[#121212] border border-zinc-800 rounded-md pl-8 pr-3 py-1.5 text-xs text-zinc-200 focus:outline-none focus:border-emerald-500 w-56 font-mono"
                      />
                    </div>

                    <select
                      value={adminSubjFilter}
                      onChange={(e) => {
                        setAdminSubjFilter(e.target.value);
                        fetchAdminQuestions(1, adminSearch, e.target.value);
                      }}
                      className="bg-[#121212] border border-zinc-800 text-zinc-300 text-xs rounded-md px-3 py-1.5 focus:outline-none focus:border-emerald-500 font-mono"
                    >
                      <option value="All">All Subjects</option>
                      <option value="Chemistry">Chemistry</option>
                      <option value="Physics">Physics</option>
                      <option value="Maths">Maths</option>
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
                        onClick={() => fetchAdminQuestions(adminPage - 1, adminSearch, adminSubjFilter)}
                        className="px-3 py-1 bg-zinc-800 disabled:opacity-40 hover:bg-zinc-700 text-zinc-300 rounded border border-zinc-700/60"
                      >
                        Previous
                      </button>
                      <button
                        disabled={adminPage >= adminTotalPages}
                        onClick={() => fetchAdminQuestions(adminPage + 1, adminSearch, adminSubjFilter)}
                        className="px-3 py-1 bg-zinc-800 disabled:opacity-40 hover:bg-zinc-700 text-zinc-300 rounded border border-zinc-700/60"
                      >
                        Next
                      </button>
                    </div>
                  </div>
                </div>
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

              <div className="flex items-center gap-3">
                <button
                  onClick={() => setShowQuestionPaper(!showQuestionPaper)}
                  className="bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-xs font-mono px-3 py-1.5 rounded-md border border-zinc-700 transition flex items-center gap-1.5"
                >
                  <FileText className="w-3.5 h-3.5 text-sky-400" />
                  <span>Question Paper</span>
                </button>

                <div className="flex items-center gap-2 bg-[#121212] px-3.5 py-1.5 rounded-md border border-zinc-800 font-mono font-bold text-xs">
                  <Clock className="w-4 h-4 text-emerald-400 animate-pulse" />
                  <span className="text-zinc-400 text-[10px]">TIME LEFT:</span>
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
                {(() => {
                  const q = currentQuiz.questions[currentQIndex];
                  const userAns = userAnswers[q.id];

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
                        </div>
                      </div>

                      <div className="text-zinc-200 text-xs sm:text-sm leading-relaxed mb-6 font-medium whitespace-pre-line break-words">
                        {q.q_text}
                      </div>

                      {/* Options */}
                      <div className="space-y-2.5 w-full">
                        {Object.entries(q.options || {}).map(([key, optText]) => {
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
                              <span className="text-xs leading-snug break-words mt-0.5">{optText}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })()}

                {/* Bottom Standard NTA Action Buttons */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-5 mt-6 border-t border-zinc-800">
                  <div className="flex flex-wrap items-center gap-2">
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

                  <button
                    onClick={() => saveAndNext(currentQuiz.questions[currentQIndex].id)}
                    className="text-xs bg-emerald-600 hover:bg-emerald-500 text-white font-medium px-5 py-2 rounded-lg transition shadow-sm flex items-center gap-1.5 ml-auto"
                  >
                    <span>Save & Next</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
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
                  <div className="grid grid-cols-5 gap-1.5 max-h-72 overflow-y-auto pr-1">
                    {currentQuiz.questions.map((q, idx) => {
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
                    <div className="text-xs text-zinc-200 font-medium leading-relaxed">{q.q_text}</div>
                    <div className="grid grid-cols-2 gap-2 text-xs text-zinc-400 font-mono pt-2">
                      {Object.entries(q.options || {}).map(([k, val]) => (
                        <div key={k} className="bg-[#18181b] p-2 rounded border border-zinc-800">
                          <strong>({k})</strong> {val}
                        </div>
                      ))}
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
                    onChange={(e) => setQFormData({ ...qFormData, subject: e.target.value })}
                    className="w-full bg-[#121212] border border-zinc-800 rounded p-2 text-zinc-200 focus:outline-none focus:border-emerald-500 font-mono"
                  >
                    <option value="Chemistry">Chemistry</option>
                    <option value="Physics">Physics</option>
                    <option value="Maths">Maths</option>
                  </select>
                </div>

                <div>
                  <label className="block text-zinc-400 font-mono mb-1">Chapter Name</label>
                  <input
                    type="text"
                    required
                    value={qFormData.chapter}
                    onChange={(e) => setQFormData({ ...qFormData, chapter: e.target.value })}
                    className="w-full bg-[#121212] border border-zinc-800 rounded p-2 text-zinc-200 focus:outline-none focus:border-emerald-500"
                  />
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

              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 font-mono text-xs">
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
              </div>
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

                <div className="flex items-center gap-1 bg-[#121212] p-1 rounded-md border border-zinc-800 text-xs font-mono">
                  {['all', 'correct', 'wrong', 'unattempted'].map(f => (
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
                    }

                    return (
                      <div key={q.id} className={`bg-[#121212] p-4 rounded-xl border ${borderClass} space-y-2.5 break-words`}>
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="text-[11px] font-mono bg-zinc-800 text-zinc-300 px-2 py-0.5 rounded">
                              Q{idx + 1}
                            </span>
                            <span className="text-xs text-zinc-400">{q.subject} • {q.chapter}</span>
                          </div>

                          <span className={`text-[11px] font-mono font-semibold px-2 py-0.5 rounded border capitalize ${badgeClass}`}>
                            {q.status} ({q.score >= 0 ? `+${q.score}` : q.score})
                          </span>
                        </div>

                        <div className="text-zinc-200 text-xs sm:text-sm font-medium leading-relaxed whitespace-pre-line break-words">
                          {q.q_text}
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs font-mono">
                          <div className={`p-2 rounded border ${
                            q.user_ans ? (q.status === 'correct' ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400' : 'bg-rose-500/10 border-rose-500/30 text-rose-400') : 'bg-zinc-800/50 border-zinc-800 text-zinc-500'
                          }`}>
                            Your Answer: <strong>{q.user_ans || 'Not Attempted'}</strong>
                          </div>
                          <div className="p-2 rounded border bg-emerald-500/10 border-emerald-500/30 text-emerald-400">
                            Correct Answer: <strong>{q.correct_ans}</strong>
                          </div>
                        </div>

                        {q.explanation && (
                          <div className="bg-[#18181b] p-3 rounded-lg border border-zinc-800 text-xs text-zinc-300 space-y-1">
                            <strong className="text-emerald-400 block font-mono">Solution:</strong>
                            <div className="leading-relaxed font-sans text-zinc-300 break-words">{q.explanation}</div>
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
    </div>
  );
}
