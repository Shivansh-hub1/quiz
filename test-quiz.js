const assert = require('assert');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');

// Isolate unit test writes from live Supabase bucket unless explicitly enabled
process.env.DISABLE_REMOTE_DB = '1';
const app = require('./server');

function request(port, method, reqPath, body) {
  return new Promise((resolve, reject) => {
    const payload = body ? JSON.stringify(body) : null;
    const req = http.request({
      hostname: '127.0.0.1',
      port,
      path: reqPath,
      method,
      headers: payload ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) } : {}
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
  const attemptsBackup = fs.existsSync(attemptsPath) ? fs.readFileSync(attemptsPath, 'utf8') : '[]';
  const bookmarksBackup = fs.existsSync(bookmarksPath) ? fs.readFileSync(bookmarksPath, 'utf8') : null;
  const customBackup = fs.existsSync(customPath) ? fs.readFileSync(customPath, 'utf8') : null;

  try {
    fs.writeFileSync(attemptsPath, '[]');
    fs.writeFileSync(bookmarksPath, '{}');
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

    const progressRes = await request(port, 'GET', '/api/progress');
    assert.strictEqual(progressRes.status, 200);
    assert.strictEqual(progressRes.body.matrix.find(m => m.id === 'c15').attempted, 1);
    assert.strictEqual(progressRes.body.matrix.find(m => m.id === 'p4').attempted, 2);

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
    server.close();
  }
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
