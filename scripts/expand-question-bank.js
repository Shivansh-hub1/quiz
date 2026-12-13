#!/usr/bin/env node
/**
 * Expands jee-main-question-bank.json cleanly up to TARGET_PER_CHAPTER questions
 * across all 39 rationalized chapters with Priority 1 (2025-26), Priority 2 (2024),
 * and Priority 3 (2020-23) balanced test sets, using examside SvelteKit __data.json
 * and KaTeX-validated MathJax SVG -> LaTeX reconstruction.
 */
const dns = require('dns');
dns.setDefaultResultOrder('ipv4first');
const fs = require('fs');
const path = require('path');
const katex = require('katex');
const qe = require('../shared/quizEngine');
const { convertHtmlFragment, runPool } = require('./repair-mathjax-equations');

const QB_PATH = path.resolve(__dirname, '..', 'jee-main-question-bank.json');
const TARGET_PER_CHAPTER = 100; // 4 tests of 25 Qs each per chapter

const CHAPTER_EXAMSIDE_SOURCES = {
  // Chemistry
  c1: ['/chemistry/some-basic-concepts-of-chemistry', '/chemistry/redox-reactions'],
  c2: ['/chemistry/structure-of-atom'],
  c3: ['/chemistry/periodic-table-and-periodicity', '/chemistry/p-block-elements'],
  c4: ['/chemistry/chemical-bonding-and-molecular-structure'],
  c7: ['/chemistry/coordination-compounds'],
  c8: ['/chemistry/d-and-f-block-elements'],
  c9: ['/chemistry/basics-of-organic-chemistry'],
  c10: ['/chemistry/hydrocarbons', '/chemistry/haloalkanes-and-haloarenes'],
  c11: ['/chemistry/alcohols-phenols-and-ethers', '/chemistry/aldehydes-ketones-and-carboxylic-acids'],
  c12: ['/chemistry/compounds-containing-nitrogen', '/chemistry/biomolecules'],
  c13: ['/chemistry/chemical-kinetics-and-nuclear-chemistry'],
  c14: ['/chemistry/thermodynamics'],
  c15: ['/chemistry/solutions'],
  // Physics
  p1: ['/physics/units-and-measurements'],
  p2: ['/physics/dual-nature-of-radiation', '/physics/atoms-and-nuclei'],
  p3: ['/physics/electronic-devices'],
  p4: ['/physics/current-electricity'],
  p5: ['/physics/electrostatics'],
  p6: ['/physics/capacitor'],
  p7: ['/physics/geometrical-optics'],
  p8: ['/physics/wave-optics'],
  p9: ['/physics/kinetic-theory-of-gases', '/physics/thermodynamics'],
  p10: ['/physics/gravitation'],
  p11: ['/physics/magnetics'],
  p12: ['/physics/alternating-current', '/physics/electromagnetic-induction'],
  p13: ['/physics/electromagnetic-waves'],
  p14: ['/physics/simple-harmonic-motion'],
  // Maths
  m1: ['/mathematics/logarithm', '/mathematics/quadratic-equation-and-inequalities'],
  m2: ['/mathematics/matrices-and-determinants'],
  m3: ['/mathematics/quadratic-equation-and-inequalities', '/mathematics/complex-numbers'],
  m4: ['/mathematics/sets-and-relations', '/mathematics/functions'],
  m5: ['/mathematics/sequences-and-series'],
  m6: ['/mathematics/binomial-theorem'],
  m7: ['/mathematics/statistics'],
  m8: ['/mathematics/vector-algebra'],
  m9: ['/mathematics/3d-geometry'],
  m10: ['/mathematics/permutations-and-combinations'],
  m11: ['/mathematics/probability'],
  m12: ['/mathematics/straight-lines-and-pair-of-straight-lines', '/mathematics/circle']
};

const SYLLABUS_EXCLUDES = {
  p3: /\btransistor|npn|pnp|amplifier\b/i,
  p4: /\bpotentiometer|colou?r\s+code\b/i,
  c13: /\bradioactiv|half[- ]life of.*(?:nucle|uranium|thorium|carbon-14)|decay constant.*(?:nucle|isotop)\b/i,
  m9: /\bplanes?\b|coplanar|tetrahedron/i
};

function parseDevalue(arr) {
  const memo = new Map();
  function resolve(idx) {
    if (typeof idx !== 'number' || idx < 0 || idx >= arr.length) return idx;
    if (memo.has(idx)) return memo.get(idx);
    const val = arr[idx];
    if (val === null || typeof val !== 'object') return val;
    if (Array.isArray(val)) {
      const out = [];
      memo.set(idx, out);
      for (const item of val) out.push(resolve(item));
      return out;
    }
    const out = {};
    memo.set(idx, out);
    for (const [k, v] of Object.entries(val)) out[k] = resolve(v);
    return out;
  }
  return resolve(0);
}

function classifyPriority(year) {
  const y = Number(year) || 2023;
  if (y >= 2025) return { priority: 1, label: `Priority 1: Most Probable (${y})` };
  if (y === 2024) return { priority: 2, label: `Priority 2: High Yield (${y})` };
  return { priority: 3, label: `Priority 3: Standard (${y})` };
}

function inferYear(paperTitle, rawYear) {
  const y = Number(rawYear);
  if (y >= 2019 && y <= 2026) return y;
  const m = String(paperTitle || '').match(/\b(20\d\d)\b/);
  return m ? Number(m[1]) : 0;
}

function extractImagesFromHtml(html) {
  const imgs = [];
  for (const m of String(html || '').matchAll(/data-orsrc="([^"]+)"|src="([^"]+)"/gi)) {
    const u = m[1] || m[2];
    if (u && /examgoal|cdn/i.test(u) && !imgs.includes(u)) imgs.push(u);
  }
  return imgs;
}

function validateTexInBlob(text) {
  const mathRx = /(?<!\\)\$\$([\s\S]+?)(?<!\\)\$\$|(?<!\\)\$([^$\n]+?)(?<!\\)\$/g;
  let m;
  while ((m = mathRx.exec(String(text || ''))) !== null) {
    const isDisplay = m[1] !== undefined;
    const expr = (isDisplay ? m[1] : m[2]).trim();
    katex.renderToString(expr, { displayMode: isDisplay, throwOnError: true, strict: false });
  }
}

async function fetchJsonWithRetry(url) {
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(url);
      if (r.ok) return await r.json();
    } catch {}
    await new Promise(res => setTimeout(res, 250 * (i + 1)));
  }
  return null;
}

function buildQuestionFromPayload(ch, qObj) {
  const en = qObj?.question?.en;
  if (!en || qObj.isOutOfSyllabus || qObj.isBonus) return null;

  const year = inferYear(qObj.paperTitle, qObj.year);
  if (year < 2019) return null;
  const pr = classifyPriority(year);

  const rawStemHtml = en.content || '';
  const stemTextCheck = rawStemHtml.replace(/<[^>]+>/g, ' ');
  const excl = SYLLABUS_EXCLUDES[ch.id];
  if (excl && excl.test(stemTextCheck)) return null;

  // For m1 secondary source quadratic-equation-and-inequalities, keep only log/inequality/modulus questions
  if (ch.id === 'm1' && qObj.chapter && !/logarithm/i.test(qObj.chapter)) {
    if (!/\blog\b|inequal|modulus|\|x/i.test(stemTextCheck)) return null;
  }

  const images = extractImagesFromHtml(rawStemHtml);
  const stemImagesInTable = /<table/i.test(rawStemHtml) ? [...images] : null;
  const stemRes = convertHtmlFragment(rawStemHtml, { inlineOnly: false, imageCollector: stemImagesInTable });
  if (stemRes.errors.length > 0 || !stemRes.text || stemRes.text.length < 6) return null;

  const rawOpts = Array.isArray(en.options) ? en.options : [];
  let options = [];
  let correctAns = '';

  if (rawOpts.length === 4) {
    const corr = Array.isArray(en.correct_options) && en.correct_options.length === 1
      ? String(en.correct_options[0]).toUpperCase()
      : '';
    if (!['A', 'B', 'C', 'D'].includes(corr)) return null;
    correctAns = corr;
    const expectedBadges = ['A', 'B', 'C', 'D'];
    for (let i = 0; i < 4; i++) {
      const o = rawOpts[i] || {};
      const badge = String(o.identifier || expectedBadges[i]).toUpperCase();
      const oHtml = o.content || '';
      const oImgs = extractImagesFromHtml(oHtml);
      const oRes = convertHtmlFragment(oHtml, { inlineOnly: true });
      if (oRes.errors.length > 0) return null;
      const optObj = { badge, text: oRes.text || '' };
      if (oImgs[0]) optObj.image = oImgs[0];
      if (!optObj.text && !optObj.image) return null;
      options.push(optObj);
    }
    if (options.map(o => o.badge).join(',') !== 'A,B,C,D') return null;
  } else if (rawOpts.length === 0) {
    // Numerical / Integer type
    const ansVal = en.answer ?? (Array.isArray(en.correct_options) ? en.correct_options[0] : '');
    const cleanAns = String(ansVal ?? '').trim();
    if (!cleanAns || cleanAns.length > 24 || Number.isNaN(Number(cleanAns))) return null;
    correctAns = cleanAns;
  } else {
    return null;
  }

  let explanation = '';
  if (en.explanation) {
    const expRes = convertHtmlFragment(en.explanation, { inlineOnly: false });
    if (expRes.errors.length === 0 && expRes.text) {
      explanation = expRes.text;
    }
  }

  // Final KaTeX validation guard across all text fields
  try {
    validateTexInBlob(stemRes.text);
    options.forEach(o => validateTexInBlob(o.text));
    if (explanation) validateTexInBlob(explanation);
  } catch {
    return null;
  }

  return {
    id: qObj.permalink,
    subject: ch.subject,
    chapter: ch.plan_name,
    url: `https://questions.examside.com/past-years/jee/question/${qObj.permalink}`,
    paper_info: qObj.paperTitle || `JEE Main ${year}`,
    year,
    priority: pr.priority,
    priority_label: pr.label,
    q_text: stemRes.text,
    options,
    correct_ans: correctAns,
    explanation,
    images
  };
}

async function main() {
  const dry = process.argv.includes('--dry');
  const bankRaw = JSON.parse(fs.readFileSync(QB_PATH, 'utf8'));
  const questions = bankRaw.questions || [];
  const seenIds = new Set(questions.map(q => q.id));

  // Fetch all examside chapter listings
  const uniqueSlugs = [...new Set(Object.values(CHAPTER_EXAMSIDE_SOURCES).flat())];
  console.log(`Fetching ${uniqueSlugs.length} examside chapter indexes...`);
  const indexBySlug = new Map();
  await runPool(uniqueSlugs, 10, async (slug) => {
    const json = await fetchJsonWithRetry(`https://questions.examside.com/past-years/jee/jee-main${slug}/__data.json`);
    if (!json?.nodes?.[1]?.data) return;
    const root = parseDevalue(json.nodes[1].data);
    const items = [];
    for (const grp of root.questions || []) {
      const isMcq = /mcq/i.test(grp.key || grp.title || '');
      for (const it of grp.questions || []) {
        if (!it?.permalink) continue;
        const year = inferYear(it.paperTitle, it.year);
        if (year >= 2019) {
          items.push({ permalink: it.permalink, paperTitle: it.paperTitle || '', year, isMcq, srcSlug: slug });
        }
      }
    }
    indexBySlug.set(slug, items);
  });

  // Plan per-chapter candidate queue to reach TARGET_PER_CHAPTER with balanced P1 / P2 / P3
  const candidateJobs = [];
  for (const ch of qe.CHAPTER_CALENDAR) {
    const existing = questions.filter(q => qe.chapterMatches(q, ch));
    const curTotal = existing.length;
    const curP1 = existing.filter(q => q.priority === 1).length;
    const curP2 = existing.filter(q => q.priority === 2).length;
    const curP3 = existing.filter(q => (q.priority || 3) >= 3).length;

    const neededTotal = Math.max(0, TARGET_PER_CHAPTER - curTotal);
    const slugs = CHAPTER_EXAMSIDE_SOURCES[ch.id] || [];
    const pool = slugs.flatMap(s => indexBySlug.get(s) || [])
      .filter(it => !seenIds.has(it.permalink));

    // Bucket candidates into P1 (2025-26), P2 (2024), P3 (2019-23), MCQs prioritized first
    const byP = { 1: [], 2: [], 3: [] };
    for (const it of pool) {
      const p = classifyPriority(it.year).priority;
      if (SYLLABUS_EXCLUDES[ch.id]?.test(it.permalink.replace(/-/g, ' '))) continue;
      if (ch.id === 'm1' && it.srcSlug.includes('quadratic') && !/\blog|ineq|mod\b/i.test(it.permalink)) continue;
      byP[p].push(it);
    }
    for (const p of [1, 2, 3]) {
      byP[p].sort((a, b) => (Number(b.isMcq) - Number(a.isMcq)) || (b.year - a.year));
    }

    // Target quotas: ensure strong Priority 1 (>= 50 when available) + P2 (~25-30) + P3 (~20-25)
    const wantP1 = Math.max(0, Math.min(byP[1].length, Math.max(neededTotal > 0 ? 50 - curP1 : 0, Math.min(neededTotal, 15))));
    const wantP2 = Math.max(0, Math.min(byP[2].length, 30 - curP2));
    const wantP3 = Math.max(0, Math.min(byP[3].length, 30 - curP3));

    const picked = [];
    const takeFrom = (arr, limit) => {
      for (const item of arr) {
        if (picked.length >= neededTotal + 8) break; // small overfetch buffer in case some fail filter
        if (picked.filter(x => x.prio === classifyPriority(item.year).priority).length >= limit) break;
        if (!seenIds.has(item.permalink)) {
          seenIds.add(item.permalink);
          picked.push({ ch, item, prio: classifyPriority(item.year).priority });
        }
      }
    };

    if (neededTotal > 0) {
      takeFrom(byP[1], wantP1 + 4);
      takeFrom(byP[2], wantP2 + 4);
      takeFrom(byP[3], wantP3 + 4);
      // Fill any remainder up to neededTotal + 6 across any priority (newest first)
      for (const p of [1, 2, 3]) {
        for (const item of byP[p]) {
          if (picked.length >= neededTotal + 6) break;
          if (!seenIds.has(item.permalink)) {
            seenIds.add(item.permalink);
            picked.push({ ch, item, prio: p });
          }
        }
      }
    }

    console.log(`${ch.id.padEnd(4)} cur=${String(curTotal).padStart(3)} (P1=${curP1},P2=${curP2},P3=${curP3}) | avail=${pool.length} (P1=${byP[1].length},P2=${byP[2].length},P3=${byP[3].length}) | queued=${picked.length}`);
    candidateJobs.push(...picked.map(x => ({ ch: x.ch, permalink: x.item.permalink })));
  }

  console.log(`\nTotal candidate question fetches queued: ${candidateJobs.length} [dry=${dry}]`);
  if (dry) return;

  // Track original per-chapter counts so we cap cleanly at TARGET_PER_CHAPTER per chapter
  const addedByCh = new Map();
  const baseCountByCh = new Map(qe.CHAPTER_CALENDAR.map(ch => [ch.id, questions.filter(q => qe.chapterMatches(q, ch)).length]));

  let done = 0;
  let accepted = 0;
  let skipped = 0;
  const t0 = Date.now();

  await runPool(candidateJobs, 16, async (job) => {
    done++;
    const curTotal = (baseCountByCh.get(job.ch.id) || 0) + (addedByCh.get(job.ch.id) || []).length;
    if (curTotal >= TARGET_PER_CHAPTER) return;

    const json = await fetchJsonWithRetry(`https://questions.examside.com/past-years/jee/question/${job.permalink}/__data.json`);
    const root = json?.nodes?.[1]?.data ? parseDevalue(json.nodes[1].data) : null;
    const rawQ = Array.isArray(root?.questions) ? root.questions[0] : root?.questions;
    const built = buildQuestionFromPayload(job.ch, rawQ);
    if (!built) {
      skipped++;
      return;
    }

    if (!addedByCh.has(job.ch.id)) addedByCh.set(job.ch.id, []);
    const list = addedByCh.get(job.ch.id);
    if ((baseCountByCh.get(job.ch.id) || 0) + list.length < TARGET_PER_CHAPTER) {
      list.push(built);
      accepted++;
    }
    if (done % 250 === 0) {
      console.log(`Progress: ${done}/${candidateJobs.length} (${Math.round((Date.now() - t0) / 1000)}s) accepted=${accepted} skipped=${skipped}`);
    }
  });

  for (const list of addedByCh.values()) {
    questions.push(...list);
  }

  bankRaw.questions = questions;
  bankRaw.summary = {
    ...(bankRaw.summary || {}),
    total_questions: questions.length,
    expanded_at: new Date().toISOString()
  };
  fs.writeFileSync(QB_PATH, JSON.stringify(bankRaw, null, 2));
  console.log(`\nExpanded bank saved: total=${questions.length} (+${accepted} new, skipped=${skipped}) in ${Math.round((Date.now() - t0) / 1000)}s`);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
