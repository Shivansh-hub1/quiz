const assert = require('assert');
const crypto = require('crypto');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');

// Isolate unit test writes from live Supabase bucket unless explicitly enabled
process.env.DISABLE_REMOTE_DB = '1';
const app = require('./server');

function signEs256Jwt(payload, privateKeyPem, kid) {
  const header = { alg: 'ES256', typ: 'JWT', kid };
  const h64 = Buffer.from(JSON.stringify(header)).toString('base64url');
  const p64 = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.sign('sha256', Buffer.from(`${h64}.${p64}`), { key: privateKeyPem, dsaEncoding: 'ieee-p1363' });
  return `${h64}.${p64}.${sig.toString('base64url')}`;
}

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
    assert(chaptersRes.body.chapters.find(c => c.id === 'c7').total_questions >= 90, 'c7 expanded to >= 90 Qs');
    assert(chaptersRes.body.chapters.find(c => c.id === 'm2').total_tests >= 4, 'm2 expanded to >= 4 tests');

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

    // Chapter Priority Batch + Custom Selected Chapters (75Q / 3 Hrs)
    const chP1 = await request(port, 'GET', '/api/quiz/chapter?chapter_id=m2&test_num=1&priority=1');
    assert.strictEqual(chP1.status, 200);
    assert(chP1.body.questions.length > 0 && chP1.body.questions.every(q => q.priority === 1), 'Priority 1 chapter filter returns only P1 questions');
    assert(chP1.body.quiz_title.includes('Priority 1 Batch'));

    const chP2 = await request(port, 'GET', '/api/quiz/chapter?chapter_id=m2&test_num=1&priority=2');
    assert.strictEqual(chP2.status, 200);
    assert(chP2.body.questions.length > 0 && chP2.body.questions.every(q => q.priority === 2), 'Priority 2 chapter filter returns only P2 questions');

    const custom75 = await request(port, 'GET', '/api/quiz/custom?chapters=c1,p5,m2&count=75');
    assert.strictEqual(custom75.status, 200);
    assert.strictEqual(custom75.body.questions.length, 75, 'Custom selected chapters should return 75 questions');
    assert.strictEqual(custom75.body.duration_minutes, 180, '75-question custom test defaults cleanly to 180 mins (3 hrs)');
    const customSubjs = new Set(custom75.body.questions.map(q => q.subject));
    assert(customSubjs.has('Chemistry') && customSubjs.has('Physics') && customSubjs.has('Maths'), 'Round-robin custom chapter test spans all selected subjects');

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
    assert(Array.isArray(distBank) && distBank.length >= 3500, 'Offline bank must contain expanded chapter questions');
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

    // Real ES256 JWKS auth + per-user data isolation + bulk account sync test
    const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
    const jwkPub = { ...publicKey.export({ format: 'jwk' }), kid: 'test-es256-1', alg: 'ES256', use: 'sig' };
    const privPem = privateKey.export({ format: 'pem', type: 'pkcs8' });
    const usersDb = new Map();
    const mockSb = http.createServer((req, res) => {
      let body = '';
      req.on('data', c => { body += c; });
      req.on('end', () => {
        res.setHeader('Content-Type', 'application/json');
        if (req.url.startsWith('/auth/v1/.well-known/jwks.json')) {
          return res.end(JSON.stringify({ keys: [jwkPub] }));
        }
        if (req.url.startsWith('/auth/v1/user') && req.method === 'GET') {
          const auth = String(req.headers.authorization || '');
          const tok = auth.slice(7);
          let payload = {};
          try {
            payload = JSON.parse(Buffer.from(tok.split('.')[1] || 'e30', 'base64url').toString('utf8'));
          } catch {}
          const found = Array.from(usersDb.values()).find(x => x.id === payload.sub);
          if (!found) {
            res.statusCode = 401;
            return res.end(JSON.stringify({ message: 'Invalid token' }));
          }
          return res.end(JSON.stringify(found));
        }
        if (req.url.startsWith('/auth/v1/admin/users') && req.method === 'POST') {
          const parsed = JSON.parse(body || '{}');
          if (usersDb.has(parsed.email)) {
            res.statusCode = 422;
            return res.end(JSON.stringify({ msg: 'User already registered' }));
          }
          const u = { id: 'usr_' + (usersDb.size + 1) + '_abcd', email: parsed.email, password: parsed.password, user_metadata: parsed.user_metadata || {} };
          usersDb.set(parsed.email, u);
          return res.end(JSON.stringify(u));
        }
        if (req.url.startsWith('/auth/v1/token') && req.method === 'POST') {
          const parsed = JSON.parse(body || '{}');
          const grant = new URL('http://x' + req.url).searchParams.get('grant_type');
          let u = null;
          if (grant === 'password') {
            const cand = usersDb.get(parsed.email);
            if (cand && cand.password === parsed.password) u = cand;
          } else if (grant === 'refresh_token') {
            u = Array.from(usersDb.values()).find(x => ('ref_' + x.id) === parsed.refresh_token) || null;
          }
          if (!u) {
            res.statusCode = 400;
            return res.end(JSON.stringify({ error_description: 'Invalid login credentials' }));
          }
          const nowSec = Math.floor(Date.now() / 1000);
          const token = signEs256Jwt({ sub: u.id, email: u.email, user_metadata: u.user_metadata, exp: nowSec + 3600 }, privPem, 'test-es256-1');
          return res.end(JSON.stringify({ access_token: token, refresh_token: 'ref_' + u.id, expires_in: 3600, user: u }));
        }
        res.statusCode = 404;
        res.end('{}');
      });
    });
    await new Promise(resolve => mockSb.listen(0, '127.0.0.1', resolve));
    const sbPort = mockSb.address().port;
    const prevEnv = {
      SUPABASE_URL: process.env.SUPABASE_URL,
      SUPABASE_JWKS_URL: process.env.SUPABASE_JWKS_URL,
      SUPABASE_SECRET_KEY: process.env.SUPABASE_SECRET_KEY,
      SUPABASE_PUBLISHABLE_KEY: process.env.SUPABASE_PUBLISHABLE_KEY
    };
    process.env.SUPABASE_URL = `http://127.0.0.1:${sbPort}`;
    process.env.SUPABASE_JWKS_URL = `http://127.0.0.1:${sbPort}/auth/v1/.well-known/jwks.json`;
    process.env.SUPABASE_SECRET_KEY = 'test-secret';
    process.env.SUPABASE_PUBLISHABLE_KEY = 'test-pub';

    try {
      const suA = await request(port, 'POST', '/api/auth/signup', { email: 'alice@jee.in', password: 'secret123', name: 'Alice' });
      assert.strictEqual(suA.status, 200);
      assert.strictEqual(suA.body.user.name, 'Alice');
      const tokenA = suA.body.session.access_token;

      const dupA = await request(port, 'POST', '/api/auth/signup', { email: 'alice@jee.in', password: 'secret123' });
      assert.strictEqual(dupA.status, 409);

      const meA = await request(port, 'GET', '/api/auth/me', null, { Authorization: `Bearer ${tokenA}` });
      assert.strictEqual(meA.status, 200);
      assert.strictEqual(meA.body.user.email, 'alice@jee.in');

      const badMe = await request(port, 'GET', '/api/auth/me', null, { Authorization: 'Bearer invalid.jwt.token' });
      assert.strictEqual(badMe.status, 401);

      const suB = await request(port, 'POST', '/api/auth/signup', { email: 'bob@jee.in', password: 'secret123', name: 'Bob' });
      assert.strictEqual(suB.status, 200);
      const tokenB = suB.body.session.access_token;

      // Save Alice's test & bookmark isolated from Bob and Guest
      const subA = await request(port, 'POST', '/api/submit-test', {
        client_attempt_id: 'alice_att_1',
        quiz_title: 'Alice Test',
        time_spent_seconds: 10,
        user_answers: { qa: 'A' },
        questions: [{ id: 'qa', subject: 'Chemistry', chapter: 'Solutions', q_text: 'QA', options: [{ badge: 'A', text: '1' }], correct_ans: 'A' }]
      }, { Authorization: `Bearer ${tokenA}` });
      assert.strictEqual(subA.status, 200);

      const anA = await request(port, 'GET', '/api/analytics', null, { Authorization: `Bearer ${tokenA}` });
      const anB = await request(port, 'GET', '/api/analytics', null, { Authorization: `Bearer ${tokenB}` });
      assert.strictEqual(anA.body.stats.total_tests_taken, 1);
      assert.strictEqual(anB.body.stats.total_tests_taken, 0, 'Bob must not see Alice attempts');

      // Bulk sync under Bob with dedupe & guest claim cleanup
      await request(port, 'POST', '/api/submit-test', {
        client_attempt_id: 'guest_mig_1',
        quiz_title: 'Guest Mig',
        time_spent_seconds: 1,
        user_answers: {},
        questions: [{ id: 'qg', subject: 'Maths', chapter: 'Statistics', q_text: 'QG', options: [], correct_ans: 'A' }]
      });
      const bulkB = await request(port, 'POST', '/api/auth/sync-bulk', {
        attempts: [
          { id: 'bob_att_1', date: '2026-12-09T10:00:00Z', quiz_title: 'Bob Offline 1', total_questions: 1, correct_count: 1, wrong_count: 0, score: 4, max_marks: 4, details: [] },
          { id: 'bob_att_1', date: '2026-12-09T10:00:00Z', quiz_title: 'Bob Offline 1', total_questions: 1, correct_count: 1, wrong_count: 0, score: 4, max_marks: 4, details: [] }
        ],
        bookmarks: { qb1: { q_id: 'qb1', bookmarked: true, tag: 'S', note: 'Check units', updated_at: '2026-12-09T10:05:00Z' } },
        merged_guest_attempt_ids: ['guest_mig_1'],
        merged_guest_bookmark_ids: []
      }, { Authorization: `Bearer ${tokenB}` });
      assert.strictEqual(bulkB.status, 200);
      assert.strictEqual(bulkB.body.synced_attempts, 1);
      const guestAfterClaim = await request(port, 'GET', '/api/analytics');
      assert.strictEqual(guestAfterClaim.body.recent_attempts.some(a => a.id === 'guest_mig_1'), false, 'Claimed guest attempt removed from guest store');

      const anBAfter = await request(port, 'GET', '/api/analytics', null, { Authorization: `Bearer ${tokenB}` });
      assert.strictEqual(anBAfter.body.stats.total_tests_taken, 1);

      const refB = await request(port, 'POST', '/api/auth/refresh', { refresh_token: suB.body.session.refresh_token });
      assert.strictEqual(refB.status, 200);
      assert(refB.body.session.access_token);

      // Verify sanitized SUPABASE_URL with trailing subpath & JWKS -> /auth/v1/user verification fallback
      process.env.SUPABASE_URL = ` "http://127.0.0.1:${sbPort}/auth/v1" `;
      process.env.SUPABASE_JWKS_URL = `http://127.0.0.1:${sbPort}/bad-jwks`;
      const freshJwt = signEs256Jwt({ sub: 'usr_1_abcd', email: 'alice@jee.in', user_metadata: { name: 'Alice' }, exp: Math.floor(Date.now() / 1000) + 3600 }, privPem, 'unknown-kid');
      const fallbackMe = await request(port, 'GET', '/api/auth/me', null, { Authorization: `Bearer ${freshJwt}` });
      assert.strictEqual(fallbackMe.status, 200, 'Should verify valid token via /auth/v1/user when JWKS misses');
      assert.strictEqual(fallbackMe.body.user.email, 'alice@jee.in');

      // Reconstructed MathJax assertions (zero omitted option placeholders + einzwhfkdptoha82 fixed)
      const qBankRaw = JSON.parse(fs.readFileSync(path.join(__dirname, 'jee-main-question-bank.json'), 'utf8')).questions;
      const omittedOpts = qBankRaw.filter(q => (q.options || []).some(o => /Image \/ structure omitted/i.test(String(o?.text || ''))));
      assert.strictEqual(omittedOpts.length, 0, 'Zero omitted option placeholders should remain');
      const qTrigSys = qBankRaw.find(q => q.id.includes('einzwhfkdptoha82'));
      assert(qTrigSys && qTrigSys.q_text.includes('\\cos 3\\theta') && qTrigSys.options[0].text === '$\\pi$', 'Matrices Q3 system & options should be reconstructed as LaTeX');

      // Auto-add unattempted + wrong questions into Mistake Vault & buildRetryUnattemptedWrongQuiz
      const { buildRetryUnattemptedWrongQuiz } = require('./shared/quizEngine');
      const mixedAtt = await request(port, 'POST', '/api/submit-test', {
        client_attempt_id: 'mix_retry_1',
        quiz_title: 'Mixed Drill (3 Qs)',
        time_spent_seconds: 15,
        user_answers: { q_ok: 'A', q_bad: 'B' },
        questions: [
          { id: 'q_ok', subject: 'Maths', chapter: 'Statistics', q_text: 'OK', options: [{ badge: 'A', text: '1' }], correct_ans: 'A' },
          { id: 'q_bad', subject: 'Maths', chapter: 'Statistics', q_text: 'Bad', options: [{ badge: 'A', text: '1' }, { badge: 'B', text: '2' }], correct_ans: 'A' },
          { id: 'q_skip', subject: 'Maths', chapter: 'Statistics', q_text: 'Skip', options: [{ badge: 'C', text: '3' }], correct_ans: 'C' },
          { id: 'q_ungradable_skip', subject: 'Maths', chapter: 'Statistics', q_text: 'Ungrad', options: [], correct_ans: '' }
        ]
      });
      assert.strictEqual(mixedAtt.status, 200);
      const vaultWithSkip = await request(port, 'GET', '/api/bookmarks');
      assert(vaultWithSkip.body.mistakes.some(m => m.question.id === 'q_bad' && m.last_status === 'wrong'), 'Wrong question auto-added to Mistake Vault');
      const skipMistake = vaultWithSkip.body.mistakes.find(m => m.question.id === 'q_skip');
      assert(skipMistake && skipMistake.last_status === 'unattempted' && /Unattempted/i.test(skipMistake.due_label), 'Gradable unattempted question auto-added to Mistake Vault');
      assert.strictEqual(vaultWithSkip.body.mistakes.some(m => m.question.id === 'q_ungradable_skip'), false, 'Ungradable unattempted without key stays out of Mistake Vault');

      const builtRetry = buildRetryUnattemptedWrongQuiz(mixedAtt.body.result, qBankRaw);
      assert.deepStrictEqual(builtRetry.questions.map(q => q.id), ['q_bad', 'q_skip', 'q_ungradable_skip'], 'Retry quiz includes all wrong + unattempted questions');
      assert(builtRetry.quiz_title.startsWith('Retry (Wrong & Unattempted)'));

      // Solving q_skip right twice graduates the auto-added unattempted item
      await request(port, 'POST', '/api/submit-test', {
        client_attempt_id: 'mix_retry_2',
        quiz_title: builtRetry.quiz_title,
        time_spent_seconds: 5,
        user_answers: { q_skip: 'C' },
        questions: [{ id: 'q_skip', subject: 'Maths', chapter: 'Statistics', q_text: 'Skip', options: [{ badge: 'C', text: '3' }], correct_ans: 'C' }]
      });
      const vSkipMid = await request(port, 'GET', '/api/bookmarks');
      assert.strictEqual(vSkipMid.body.mistakes.find(m => m.question.id === 'q_skip')?.redemption_streak, 1);

      await request(port, 'POST', '/api/submit-test', {
        client_attempt_id: 'mix_retry_3',
        quiz_title: builtRetry.quiz_title,
        time_spent_seconds: 5,
        user_answers: { q_skip: 'C' },
        questions: [{ id: 'q_skip', subject: 'Maths', chapter: 'Statistics', q_text: 'Skip', options: [{ badge: 'C', text: '3' }], correct_ans: 'C' }]
      });
      const vSkipDone = await request(port, 'GET', '/api/bookmarks');
      assert.strictEqual(vSkipDone.body.mistakes.some(m => m.question.id === 'q_skip'), false, 'Solved unattempted question graduates from Mistake Vault');

      const builtSecondRetry = buildRetryUnattemptedWrongQuiz({ id: 'r2', quiz_title: builtRetry.quiz_title, details: [{ id: 'q_skip', status: 'wrong', q_text: 'Skip', options: [{ badge: 'C', text: '3' }], correct_ans: 'C' }] });
      assert.strictEqual((builtSecondRetry.quiz_title.match(/Retry \(Wrong & Unattempted\)/g) || []).length, 1, 'Retry title does not duplicate prefix');
    } finally {
      Object.entries(prevEnv).forEach(([k, v]) => {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      });
      mockSb.close();
      fs.rmSync(path.join(__dirname, 'users'), { recursive: true, force: true });
    }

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
