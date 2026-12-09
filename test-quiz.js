const assert = require('assert');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');

// Isolate unit test writes from live Supabase bucket unless explicitly enabled
process.env.DISABLE_REMOTE_DB = '1';
const app = require('./server');

function request(port, method, reqPath, body, extraHeaders = {}) {
  return new Promise((resolve, reject) => {
    const payload = body ? JSON.stringify(body) : null;
    const req = http.request({
      hostname: '127.0.0.1',
      port,
      path: reqPath,
      method,
      headers: {
        ...(payload ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) } : {}),
        ...extraHeaders
      }
    }, (res) => {
      let data = '';
      res.on('data', chunk => { data += chunk; });
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, body: JSON.parse(data), raw: data });
        } catch {
          resolve({ status: res.statusCode, body: null, raw: data });
        }
      });
    });
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

(async () => {
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  const port = server.address().port;
  const attemptsPath = path.join(__dirname, 'user-attempts.json');
  const bookmarksPath = path.join(__dirname, 'user-bookmarks.json');
  const customPath = path.join(__dirname, 'custom-questions.json');
  const configPath = path.join(__dirname, 'app-config.json');
  const attemptsBackup = fs.existsSync(attemptsPath) ? fs.readFileSync(attemptsPath, 'utf8') : '[]';
  const bookmarksBackup = fs.existsSync(bookmarksPath) ? fs.readFileSync(bookmarksPath, 'utf8') : null;
  const customBackup = fs.existsSync(customPath) ? fs.readFileSync(customPath, 'utf8') : null;
  const configBackup = fs.existsSync(configPath) ? fs.readFileSync(configPath, 'utf8') : null;

  try {
    fs.writeFileSync(attemptsPath, '[]');
    fs.writeFileSync(bookmarksPath, '{}');
    if (fs.existsSync(configPath)) fs.unlinkSync(configPath);
    const chaptersRes = await request(port, 'GET', '/api/chapters');
    assert.strictEqual(chaptersRes.status, 200);
    assert.strictEqual(chaptersRes.body.chapters.length, 39);
    assert.deepStrictEqual(chaptersRes.body.chapters.filter(c => c.total_questions === 0), []);
    assert.strictEqual(chaptersRes.body.chapters.find(c => c.id === 'c3').total_questions, 100);
    assert.strictEqual(chaptersRes.body.chapters.find(c => c.id === 'c7').total_questions, 50);

    // Verify bank formatting, answer diversity, and ordered A-D options
    const bank = JSON.parse(fs.readFileSync(path.join(__dirname, 'jee-main-question-bank.json'), 'utf8')).questions;
    const candela = bank.find(q => /candela is the luminous intensity/i.test(q.q_text));
    assert.strictEqual(candela.subject, 'Physics');
    const mcqLetters = new Set(bank.filter(q => q.options?.length && q.correct_ans).map(q => q.correct_ans));
    assert.deepStrictEqual([...mcqLetters].sort(), ['A', 'B', 'C', 'D']);
    const badBadges = bank.filter(q => Array.isArray(q.options) && q.options.length > 0 && q.options.map(o => o.badge).join(',') !== 'A,B,C,D');
    assert.deepStrictEqual(badBadges, [], 'All MCQ options must be ordered A,B,C,D');
    const brokenMatch = bank.filter(q => /Match\s+List/i.test(q.q_text) && !/\|\s*List\s*[-–]?\s*I\b/i.test(q.q_text) && !q.q_text.includes('omitted image') && !(Array.isArray(q.images) && q.images.length > 0));
    assert.deepStrictEqual(brokenMatch, [], 'All Match List questions must be formatted as tables');
    const stemImgCount = bank.filter(q => Array.isArray(q.images) && q.images.length > 0).length;
    const optImgCount = bank.filter(q => Array.isArray(q.options) && q.options.some(o => o.image)).length;
    assert(stemImgCount >= 200 && optImgCount >= 80, `Expected restored stem/option images, got ${stemImgCount}/${optImgCount}`);
    assert.strictEqual(bank.filter(q => /(?:\s|^)-1-1\b/.test(q.explanation || '')).length, 0, 'Repaired broken -1-1 explanations');
    assert.strictEqual(
      bank.filter(q => Array.isArray(q.options) && q.options.length === 0 && !/integer|numerical|value of|nearest integer/i.test(q.q_text) && ['A', 'B', 'C', 'D'].includes((q.correct_ans || '').toUpperCase())).length,
      0,
      'No A-D MCQs with empty options array'
    );

    for (const ep of [
      '/api/quiz/daily?day=5',
      '/api/quiz/daily?day=15&subject=Chemistry&priority=1',
      '/api/quiz/custom?subjects=Chemistry,Physics&count=12&priority=1',
      '/api/quiz/weekly?week=1',
      '/api/quiz/full-mock'
    ]) {
      const r = await request(port, 'GET', ep);
      assert.strictEqual(r.status, 200);
      assert(r.body.questions.length > 0, `${ep} should return questions`);
    }

    for (const id of ['c3', 'c7', 'c8', 'c9', 'c15', 'p4', 'c14']) {
      const r = await request(port, 'GET', `/api/quiz/chapter?chapter_id=${id}&test_num=1`);
      assert.strictEqual(r.status, 200);
      assert(r.body.questions.length > 0, `Chapter ${id} should return questions`);
    }

    const missingChap = await request(port, 'GET', '/api/quiz/chapter?chapter_id=invalid_id');
    assert.strictEqual(missingChap.status, 404);

    const scheduleHtml = await request(port, 'GET', '/jee-2027-plan-review.html');
    assert.strictEqual(scheduleHtml.status, 200);
    assert(scheduleHtml.raw.includes('Shivansh - JEE Main 2027 audit + rebuilt plan'));

    const submitRes = await request(port, 'POST', '/api/submit-test', {
      quiz_title: 'Self Check',
      time_spent_seconds: 12,
      question_times: { q1: 7, q2: 5 },
      user_answers: { q1: 'A', q2: 'B', q3: '42', qnum: '5.0' },
      questions: [
        { id: 'q1', subject: 'Chemistry', chapter: 'Solutions', q_text: 'Q1', options: [{ badge: 'A', text: '1' }], correct_ans: 'A', images: ['https://example.com/a.png'] },
        { id: 'q2', subject: 'Physics', chapter: 'Current Electricity (No Potentiometer)', q_text: 'Q2', options: [{ badge: 'A', text: '1' }], correct_ans: 'C' },
        { id: 'q3', subject: 'Chemistry', chapter: 'Thermodynamics & Thermochemistry', q_text: 'Q3', options: [], correct_ans: '' },
        { id: 'qnum', subject: 'Physics', chapter: 'Current Electricity (No Potentiometer)', q_text: 'Qnum', options: [], correct_ans: '5' }
      ]
    });
    assert.strictEqual(submitRes.status, 200);
    assert.strictEqual(submitRes.body.result.score, 7);
    assert(submitRes.body.result.estimated_percentile > 0 && submitRes.body.result.normalized_300 > 0);
    assert.strictEqual(submitRes.body.result.details[0].time_spent_seconds, 7);
    assert.deepStrictEqual(submitRes.body.result.details[0].images, ['https://example.com/a.png']);
    assert.strictEqual(submitRes.body.result.details[2].status, 'ungraded');
    assert.strictEqual(submitRes.body.result.details[3].status, 'correct');

    // Bookmark + error tag + mistake vault reattempt
    const realQ = (await request(port, 'GET', '/api/quiz/chapter?chapter_id=c1&test_num=1')).body.questions[0];
    const bmRes = await request(port, 'POST', '/api/bookmarks', {
      question_id: realQ.id,
      bookmarked: true,
      tag: 'K',
      note: 'Revise formula'
    });
    assert.strictEqual(bmRes.status, 200);
    assert.strictEqual(bmRes.body.entry.tag, 'K');

    const vaultRes = await request(port, 'GET', '/api/bookmarks');
    assert.strictEqual(vaultRes.status, 200);
    assert(vaultRes.body.bookmarks.some(b => b.q_id === realQ.id));
    assert(vaultRes.body.mistakes.some(m => m.question.id === 'q2'));

    const mistakeQuizRes = await request(port, 'GET', '/api/quiz/mistakes?mode=bookmarked&tag=K&limit=10');
    assert.strictEqual(mistakeQuizRes.status, 200);
    assert(mistakeQuizRes.body.questions.some(q => q.id === realQ.id));

    const analyticsRes = await request(port, 'GET', '/api/analytics');
    assert.strictEqual(analyticsRes.status, 200);
    assert.strictEqual(analyticsRes.body.stats.error_tag_counts.K, 1);
    assert(analyticsRes.body.stats.streak_days >= 1);
    assert(analyticsRes.body.stats.projected_percentile > 0);
    assert(analyticsRes.body.score_trend.length >= 1);

    // 1.b Spaced-Repetition Mistake Redemption (1st win -> 3d cooldown; 2nd win -> graduated)
    const redeem1 = await request(port, 'POST', '/api/submit-test', {
      quiz_title: 'Redeem 1',
      time_spent_seconds: 5,
      user_answers: { q2: 'C' },
      questions: [{ id: 'q2', subject: 'Physics', chapter: 'Current Electricity (No Potentiometer)', q_text: 'Q2', options: [{ badge: 'C', text: '3' }], correct_ans: 'C' }]
    });
    assert.strictEqual(redeem1.status, 200);
    const vAfter1 = await request(port, 'GET', '/api/bookmarks');
    const q2Mistake = vAfter1.body.mistakes.find(m => m.question.id === 'q2');
    assert(q2Mistake && q2Mistake.redemption_streak === 1 && q2Mistake.is_due === false);
    const dueRes = await request(port, 'GET', '/api/quiz/mistakes?mode=due&limit=10');
    assert.strictEqual(dueRes.body.questions.some(q => q.id === 'q2'), false);

    await request(port, 'POST', '/api/submit-test', {
      quiz_title: 'Redeem 2',
      time_spent_seconds: 5,
      user_answers: { q2: 'C' },
      questions: [{ id: 'q2', subject: 'Physics', chapter: 'Current Electricity (No Potentiometer)', q_text: 'Q2', options: [{ badge: 'C', text: '3' }], correct_ans: 'C' }]
    });
    const vAfter2 = await request(port, 'GET', '/api/bookmarks');
    assert.strictEqual(vAfter2.body.mistakes.some(m => m.question.id === 'q2'), false);
    assert(vAfter2.body.redeemed_count >= 1);

    // 3.b Admin PIN protection & Remote Control / Push Android Update API
    const pubCfg1 = await request(port, 'GET', '/api/app-config');
    assert.strictEqual(pubCfg1.status, 200);
    assert.strictEqual(pubCfg1.body.pin_required, false);
    assert.strictEqual('admin_pin' in pubCfg1.body.config, false);

    const setCfg = await request(port, 'POST', '/api/admin/app-config', {
      new_admin_pin: '4321',
      target_score: 240,
      negative_marking: false,
      announcement_banner: 'Test Banner',
      android_update: { latest_version_code: 2, latest_version_name: '1.1.0', force_update: true }
    });
    assert.strictEqual(setCfg.status, 200);
    assert.strictEqual(setCfg.body.pin_required, true);

    const pubCfg2 = await request(port, 'GET', '/api/app-config');
    assert.strictEqual(pubCfg2.body.pin_required, true);
    assert.strictEqual(pubCfg2.body.config.target_score, 240);
    assert.strictEqual(pubCfg2.body.config.android_update.latest_version_code, 2);
    assert.strictEqual(pubCfg2.body.config.android_update.force_update, true);
    assert.strictEqual('admin_pin' in pubCfg2.body.config, false);

    const denied = await request(port, 'GET', '/api/admin/system-stats');
    assert.strictEqual(denied.status, 401);
    const badPin = await request(port, 'POST', '/api/admin/verify-pin', { pin: '0000' });
    assert.strictEqual(badPin.status, 401);
    const okPin = await request(port, 'POST', '/api/admin/verify-pin', { pin: '4321' });
    assert.strictEqual(okPin.status, 200);
    const allowed = await request(port, 'GET', '/api/admin/system-stats', null, { 'x-admin-pin': '4321' });
    assert.strictEqual(allowed.status, 200);

    // Negative marking disabled via remote control
    const noNegSub = await request(port, 'POST', '/api/submit-test', {
      quiz_title: 'No Neg Check',
      time_spent_seconds: 1,
      user_answers: { qn: 'A' },
      questions: [{ id: 'qn', subject: 'Maths', chapter: 'Statistics', q_text: 'QN', options: [{ badge: 'B', text: '2' }], correct_ans: 'B' }]
    });
    assert.strictEqual(noNegSub.body.result.score, 0);

    // Unlock PIN & restore defaults
    const resetCfg = await request(port, 'POST', '/api/admin/app-config', {
      new_admin_pin: '',
      target_score: 200,
      negative_marking: true,
      announcement_banner: '',
      android_update: { latest_version_code: 1, latest_version_name: '1.0.0', force_update: false }
    }, { 'x-admin-pin': '4321' });
    assert.strictEqual(resetCfg.status, 200);
    assert.strictEqual(resetCfg.body.pin_required, false);

    const progressRes = await request(port, 'GET', '/api/progress');
    assert.strictEqual(progressRes.status, 200);
    assert.strictEqual(progressRes.body.matrix.find(m => m.id === 'c15').attempted, 1);
    assert.strictEqual(progressRes.body.matrix.find(m => m.id === 'p4').attempted, 4); // q2+qnum plus Redeem 1 & 2

    // Admin custom question override persistence
    const addRes = await request(port, 'POST', '/api/admin/question', {
      subject: 'Maths',
      chapter: 'Statistics',
      q_text: 'Temp test Q',
      options: { A: '1', B: '2', C: '3', D: '4' },
      correct_ans: 'B',
      priority: 1
    });
    assert.strictEqual(addRes.status, 200);
    const delRes = await request(port, 'DELETE', `/api/admin/question/${addRes.body.question.id}`);
    assert.strictEqual(delRes.status, 200);

    // Idempotent offline sync replay deduplication & built PWA offline asset check
    const syncPayload = {
      client_attempt_id: 'att_offline_sync_1',
      quiz_title: 'Offline Replay',
      time_spent_seconds: 9,
      user_answers: { q5: 'A' },
      questions: [{ id: 'q5', subject: 'Maths', chapter: 'Statistics', q_text: 'Q5', options: [{ badge: 'A', text: '1' }], correct_ans: 'A' }]
    };
    const s1 = await request(port, 'POST', '/api/submit-test', syncPayload);
    assert.strictEqual(s1.status, 200);
    assert.strictEqual(s1.body.deduplicated, false);
    const s2 = await request(port, 'POST', '/api/submit-test', syncPayload);
    assert.strictEqual(s2.status, 200);
    assert.strictEqual(s2.body.deduplicated, true);

    const distHtml = fs.readFileSync(path.join(__dirname, 'dist', 'index.html'), 'utf8');
    assert(!distHtml.includes('cdn.tailwindcss.com'), 'Offline build must not depend on Tailwind CDN');
    const distBank = JSON.parse(fs.readFileSync(path.join(__dirname, 'dist', 'offline-bank.json'), 'utf8'));
    assert(Array.isArray(distBank) && distBank.length >= 1959, 'Offline bank must contain all questions');
    const distSw = fs.readFileSync(path.join(__dirname, 'dist', 'sw.js'), 'utf8');
    assert(!distSw.includes('__PRECACHE_ASSETS__') && distSw.includes('/offline-bank.json'), 'Service worker must precache offline assets');

    // Verify Vercel read-only /tmp fallback
    process.env.VERCEL = '1';
    const tmpSub = await request(port, 'POST', '/api/submit-test', {
      quiz_title: 'Vercel Tmp Check',
      time_spent_seconds: 1,
      user_answers: {},
      questions: [{ id: 'q4', subject: 'Maths', chapter: 'Statistics', q_text: 'Q4', options: [], correct_ans: 'A' }]
    });
    assert.strictEqual(tmpSub.status, 200);
    const tmpFile = path.join(os.tmpdir(), 'user-attempts.json');
    assert(fs.existsSync(tmpFile), 'Vercel mode should write to os.tmpdir()');
    fs.unlinkSync(tmpFile);
    delete process.env.VERCEL;

    console.log('ALL API & DATA ASSERTIONS PASSED');
  } finally {
    fs.writeFileSync(attemptsPath, attemptsBackup);
    if (bookmarksBackup === null && fs.existsSync(bookmarksPath)) fs.unlinkSync(bookmarksPath);
    else if (bookmarksBackup !== null) fs.writeFileSync(bookmarksPath, bookmarksBackup);
    if (customBackup === null && fs.existsSync(customPath)) fs.unlinkSync(customPath);
    else if (customBackup !== null) fs.writeFileSync(customPath, customBackup);
    if (configBackup === null && fs.existsSync(configPath)) fs.unlinkSync(configPath);
    else if (configBackup !== null) fs.writeFileSync(configPath, configBackup);
    server.close();
  }
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
