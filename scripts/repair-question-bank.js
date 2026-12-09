const fs = require('fs');
const path = require('path');

const qbPath = path.join(__dirname, '..', 'jee-main-question-bank.json');
const qb = JSON.parse(fs.readFileSync(qbPath, 'utf8'));
const dryRun = process.argv.includes('--dry-run');

function cleanSpaces(s) {
  return String(s || '').replace(/\u00a0/g, ' ').replace(/[ \t]+/g, ' ').trim();
}

function formatTableBlock(headers, rows) {
  const esc = (s) => cleanSpaces(s).replace(/\|/g, '/');
  const hLine = '| ' + headers.map(esc).join(' | ') + ' |';
  const sepLine = '| ' + headers.map(() => '---').join(' | ') + ' |';
  const rLines = rows.map(r => '| ' + r.map(esc).join(' | ') + ' |');
  return [hLine, sepLine, ...rLines].join('\n');
}

function formatMatchList(qText) {
  const rawLines = qText.split('\n').map(cleanSpaces).filter(Boolean);
  let listStart = rawLines.findIndex(l => /^List\s*[-–]?\s*I\b/i.test(l) || /^\(?A\)?\.?(?:\s|$)/.test(l));
  if (listStart === -1) return qText;

  let footerIdx = rawLines.length;
  for (let i = rawLines.length - 1; i > listStart; i--) {
    if (/^(?:Choose|Which|The\s+correct|Find\s+the\s+correct|Select)\b/i.test(rawLines[i])) {
      footerIdx = i;
      break;
    }
  }

  const intro = rawLines.slice(0, listStart);
  const body = rawLines.slice(listStart, footerIdx);
  const footer = rawLines.slice(footerIdx);

  let h1 = 'List - I', h2 = 'List - II';
  const firstItemIdx = body.findIndex(l => /^\(?A\)?\.?(?:\s|$)/.test(l));
  if (firstItemIdx > 0) {
    const headerLines = body.slice(0, firstItemIdx);
    const l1i = headerLines.findIndex(l => /^List\s*[-–]?\s*I\b/i.test(l));
    const l2i = headerLines.findIndex(l => /^List\s*[-–]?\s*II\b/i.test(l));
    if (l1i !== -1 && l2i !== -1 && l2i > l1i) {
      const sub1 = headerLines.slice(l1i + 1, l2i).join(' ');
      const sub2 = headerLines.slice(l2i + 1).join(' ');
      const fmtSub = (sub) => sub ? (sub.startsWith('(') ? ` ${sub}` : ` (${sub})`) : '';
      h1 = `${headerLines[l1i]}${fmtSub(sub1)}`;
      h2 = `${headerLines[l2i]}${fmtSub(sub2)}`;
    } else if (headerLines.length === 2 && /List/i.test(headerLines[0]) && /List/i.test(headerLines[1])) {
      h1 = headerLines[0];
      h2 = headerLines[1];
    } else if (headerLines.length === 1 && /List/i.test(headerLines[0])) {
      h1 = headerLines[0];
    }
  }

  const itemLines = firstItemIdx >= 0 ? body.slice(firstItemIdx) : body;
  const left = {};
  const right = {};
  let curSide = null, curKey = null;

  for (const line of itemLines) {
    if (/^List\s*[-–]?\s*II\b/i.test(line)) {
      if (line.length > 10) {
        const mSub = line.match(/^List\s*[-–]?\s*II\s*(.*)$/i);
        if (mSub && mSub[1]) h2 = `List - II ${mSub[1]}`;
      }
      curKey = null;
      continue;
    }
    const mLeft = line.match(/^(\(?[A-D]\)?\.?)(?:\s+(.*))?$/);
    if (mLeft && !/^[IVX]+\.?$/.test(line)) {
      curSide = 'L';
      curKey = mLeft[1].replace(/[^A-D]/g, '');
      left[curKey] = mLeft[2] ? cleanSpaces(mLeft[2]) : '';
      continue;
    }
    const mRight = line.match(/^(\(?[IVX]+\)?\.?)(?:\s+(.*))?$/);
    if (mRight) {
      const roman = mRight[1].replace(/[^IVX]/g, '');
      if (['I', 'II', 'III', 'IV'].includes(roman)) {
        curSide = 'R';
        curKey = roman;
        right[curKey] = mRight[2] ? cleanSpaces(mRight[2]) : '';
        continue;
      }
    }
    if (curSide === 'L' && curKey) {
      left[curKey] = left[curKey] ? `${left[curKey]} ${line}` : line;
    } else if (curSide === 'R' && curKey) {
      right[curKey] = right[curKey] ? `${right[curKey]} ${line}` : line;
    }
  }

  const lKeys = ['A', 'B', 'C', 'D'];
  const rKeys = ['I', 'II', 'III', 'IV'];
  if (lKeys.every(k => k in left) && rKeys.every(k => k in right)) {
    const allBlank = lKeys.every(k => !left[k]) && rKeys.every(k => !right[k]);
    const rows = lKeys.map((lk, i) => {
      const rk = rKeys[i];
      return [`${lk}. ${left[lk] || '(diagram omitted)'}`, `${rk}. ${right[rk] || '(diagram omitted)'}`];
    });
    const note = allBlank ? ['[Note: Source Match List items relied on omitted diagrams]'] : [];
    return [...intro, '', formatTableBlock([h1, h2], rows), ...note, ...(footer.length ? ['', ...footer] : [])].join('\n');
  }
  return qText;
}

function formatSpecialTables(qText) {
  const lines = qText.split('\n').map(cleanSpaces).filter(Boolean);
  if (lines.length < 6) return qText;

  // Logic gate truth table: Inputs / Output / A / B / Y / 0 / 0 / 0 ...
  const truthIdx = lines.findIndex((l, i) => l === 'A' && lines[i + 1] === 'B' && lines[i + 2] === 'Y');
  if (truthIdx !== -1 && lines.length >= truthIdx + 15) {
    const intro = lines.slice(0, Math.max(0, truthIdx - (lines[truthIdx - 1] === 'Output' ? 2 : 0)));
    const vals = lines.slice(truthIdx + 3, truthIdx + 15);
    const rows = [];
    for (let i = 0; i < vals.length; i += 3) rows.push(vals.slice(i, i + 3));
    const tail = lines.slice(truthIdx + 15);
    return [...intro, '', formatTableBlock(['A (Input)', 'B (Input)', 'Y (Output)'], rows), ...(tail.length ? ['', ...tail] : [])].join('\n');
  }

  // Kinetics 3-col table: Rate / molL-1S-1 / [A] / molL-1 / [B] / molL-1 ...
  if (lines.includes('Rate') && lines.includes('[A]') && lines.includes('[B]')) {
    const idx = lines.indexOf('Rate');
    const bUnitIdx = lines.indexOf('[B]') + 1;
    const vals = lines.slice(bUnitIdx + 1, bUnitIdx + 10);
    if (vals.length === 9) {
      const rows = [vals.slice(0, 3), vals.slice(3, 6), vals.slice(6, 9)];
      return [
        ...lines.slice(0, idx),
        '',
        formatTableBlock(['Rate (mol L⁻¹ s⁻¹)', '[A] (mol L⁻¹)', '[B] (mol L⁻¹)'], rows),
        '',
        ...lines.slice(bUnitIdx + 10)
      ].join('\n');
    }
  }

  // Kinetics split reaction lines (NMF 7: "→" on its own line)
  if (lines.some(l => l === '→')) {
    const joined = [];
    for (let i = 0; i < lines.length; i++) {
      if (lines[i + 1] === '→' && lines[i + 2]) {
        let eq = `${lines[i]} → ${lines[i + 2]}`;
        i += 2;
        if (lines[i + 1] && /^H\s*=/.test(lines[i + 1])) {
          eq += `   (Δ${lines[i + 1]})`;
          i += 1;
        }
        joined.push(eq);
      } else {
        joined.push(lines[i]);
      }
    }
    return joined.join('\n');
  }

  // 2-row horizontal data tables (Time / P system, Class / Frequency, x / f, Age / No of Students, xi / fi, X / P(X), p / t1/2, t/min / Pressure)
  const twoRowPairs = [
    ['Time', 'P system'],
    ['p (mm Hg)', 'relative t 1/2 (s)'],
    ['Class', 'Frequency'],
    ['x', 'f'],
    ['Age', 'No of Students'],
    ['xi', 'fi'],
    ['X', 'P(X)']
  ];
  for (const [hA, hB] of twoRowPairs) {
    const iA = lines.indexOf(hA);
    const iB = lines.indexOf(hB);
    if (iA !== -1 && iB > iA + 1) {
      const rowA = lines.slice(iA + 1, iB);
      const count = rowA.length;
      const rowB = lines.slice(iB + 1, iB + 1 + count);
      if (count >= 2 && rowB.length === count) {
        const rows = rowA.map((val, idx) => [val, rowB[idx]]);
        const tail = lines.slice(iB + 1 + count);
        return [...lines.slice(0, iA), '', formatTableBlock([hA, hB], rows), ...(tail.length ? ['', ...tail] : [])].join('\n');
      }
    }
  }

  // 2-col row-major table: t/min | Pressure of system at time t/mm Hg | 10 | 160 | ∞ | 240
  const tmIdx = lines.indexOf('t/min');
  if (tmIdx !== -1 && /Pressure/i.test(lines[tmIdx + 1] || '') && lines.length >= tmIdx + 6) {
    const rows = [
      [lines[tmIdx + 2], lines[tmIdx + 3]],
      [lines[tmIdx + 4], lines[tmIdx + 5]]
    ];
    return [...lines.slice(0, tmIdx), '', formatTableBlock([lines[tmIdx], lines[tmIdx + 1]], rows), '', ...lines.slice(tmIdx + 6)].join('\n');
  }

  return qText;
}

function fixDetachedMarkers(qText) {
  const lines = qText.split('\n').map(cleanSpaces).filter(Boolean);
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    const cur = lines[i];
    const next = lines[i + 1];
    // Statement I : \n <text>, Statement II : \n <text>, Assertion (A) : \n <text>
    if (/^(?:Statement\s*[I12]+|Assertion\s*\(?A\)?|Reason\s*\(?R\)?)\s*:?\s*$/i.test(cur) && next) {
      out.push(`${cur} ${next}`);
      i++;
      continue;
    }
    // Standalone A. / (A) / B. ... followed by value or next marker
    if (/^(?:\(?[A-E]\)\.?|[A-E]\.)$/.test(cur)) {
      if (next && !/^(?:\(?[A-E]\)\.?|[A-E]\.|Choose\b|In the light\b)/i.test(next)) {
        out.push(`${cur} ${next}`);
        i++;
      } else {
        out.push(`${cur} (structure/image omitted)`);
      }
      continue;
    }
    out.push(cur);
  }
  return out.join('\n');
}

function normStr(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/\u2212|\u2013|\u2014/g, '-')
    .replace(/\s+/g, '')
    .replace(/[.,;]+$/g, '');
}

function extractMcqAnswer(q) {
  const exp = (q.explanation || '').trim();
  if (!exp) return null;
  const tail = exp.slice(-550);

  const explicitPatterns = [
    /(?:correct\s+(?:choice|option|options|answer)\s*(?:is|are|:)\s*(?:option\s*)?\(?([A-D1-4])\)?)(?:\s|$|\.|\)|,|:)/gi,
    /(?:option|choice)\s*\(?([A-D1-4])\)?(?:\s*,\s*[^,\n]{1,30},?)?\s+is\s+(?:the\s+)?(?:only\s+)?correct/gi,
    /(?:hence|therefore|thus|so),?\s*(?:the\s+)?(?:correct\s+)?(?:option|options|choice|answer)\s*(?:is|are|:)?\s*(?:option\s*)?\(?([A-D1-4])\)?(?:\s|$|\.|\)|:)/gi,
    /(?:final\s+answer|correct\s+option|correct\s+answer)\s*[:=\-]?\s*(?:option\s*)?\(?([A-D1-4])\)?(?:\s|$|\.|:)/gi,
    /\bOption\s*\(?([A-D1-4])\)?\s*(?::|\.?$)/gim,
    /(?:is|are)\s+correct\s*\n\s*\(?([A-D1-4])\)?\s*\.?\s*$/gi
  ];

  for (const rx of explicitPatterns) {
    const matches = [...tail.matchAll(rx)];
    if (matches.length) {
      let raw = matches[matches.length - 1][1].toUpperCase();
      if (raw >= '1' && raw <= '4') raw = ['A', 'B', 'C', 'D'][Number(raw) - 1];
      return raw;
    }
  }

  const opts = Array.isArray(q.options) ? q.options : [];
  if (opts.length === 0) return null;

  // Match List pair matching
  if (/Match|List/i.test(q.q_text)) {
    const pairs = {};
    for (const m of tail.matchAll(/\b([A-D])\s*(?:→|->|−>|-|:|matches(?:\s+with)?)\s*\(?([IVX]{1,3}|[1-4])\)?\b/gi)) {
      pairs[m[1].toUpperCase()] = m[2].toUpperCase();
    }
    if (Object.keys(pairs).length >= 3) {
      const hits = opts.filter(o => {
        const txt = String(o.text || '').toUpperCase();
        return Object.entries(pairs).every(([k, v]) => new RegExp(`${k}\\s*[-–→:]*\\s*${v}\\b`).test(txt));
      });
      if (hits.length === 1) return hits[0].badge;
    }
  }

  const lines = exp.split('\n').map(s => s.trim()).filter(Boolean);
  const lastLine = lines[lines.length - 1] || '';
  const prevLine = lines[lines.length - 2] || '';
  const prev2Line = lines[lines.length - 3] || '';
  const candidateLine = /correct\s+(?:option|answer|choice)\s*(?:is\s*)?:?$/i.test(lastLine) ? prevLine : lastLine;

  // Statement set matching (across last 2 lines)
  const stmtText = [prevLine, lastLine].join(' ');
  const sm = stmtText.match(/(?:correct|true|false|incorrect|identical\s+radii|statements?)\s*(?:statements?|options?|choices?|are)?\s*(?:are|is|for)\s*[:\-]?\s*([A-E,\sand\(\)]+?)(?:\s+only)?\s*(?:\.|$|Therefore|So)/i);
  if (sm) {
    const letters = [...new Set([...sm[1].matchAll(/\b([A-E])\b/gi)].map(x => x[1].toUpperCase()))].sort().join('');
    if (letters.length >= 2) {
      const hits = opts.filter(o => {
        const oLetters = [...new Set([...String(o.text || '').matchAll(/\(?([A-E])\)?/gi)].map(x => x[1].toUpperCase()))].sort().join('');
        return oLetters === letters;
      });
      if (hits.length === 1) return hits[0].badge;
    }
  }

  // Direct option / formula / numeric match against candidateLine
  for (const cand of [candidateLine, prevLine, prev2Line].filter(Boolean)) {
    const candNorm = normStr(cand);
    if (!candNorm) continue;
    const exactHits = opts.filter(o => {
      const fullOn = normStr(o.text);
      const strippedOn = fullOn.replace(/^[a-z]=/, '');
      return (fullOn && (fullOn === candNorm || (fullOn.length >= 2 && candNorm.endsWith('=' + fullOn)) || (fullOn.length >= 3 && candNorm.endsWith(fullOn))))
        || (strippedOn.length >= 2 && (candNorm === strippedOn || candNorm.endsWith('=' + strippedOn) || candNorm.endsWith(strippedOn)));
    });
    if (exactHits.length === 1) return exactHits[0].badge;

    const numMatch = cand.match(/([-+]?\d+(?:\.\d+)?)\s*(?:[a-zA-Z%/°]+)?\s*\.?$/);
    if (numMatch) {
      const numVal = numMatch[1];
      const numHits = opts.filter(o => {
        const om = String(o.text || '').trim().match(/^([-+]?\d+(?:\.\d+)?)(?:\s*[a-zA-Z%/°-]+)?$/);
        return om && om[1] === numVal;
      });
      if (numHits.length === 1) return numHits[0].badge;
    }
    break; // only fall back to prev lines if candidateLine was empty
  }

  // Substring match in tail
  const tailNorm = normStr(lines.slice(-3).join(' '));
  const subHits = opts.filter(o => {
    const on = normStr(o.text);
    return on.length >= 4 && !on.includes('omitted') && tailNorm.includes(on);
  });
  if (subHits.length === 1) return subHits[0].badge;

  return null;
}

function extractNumericalAnswer(q) {
  const exp = (q.explanation || '').trim();
  if (!exp) return '';
  const tail = exp.slice(-300);
  const rxList = [
    /(?:answer|value|integer)\s*(?:is|:|=)\s*([-+]?\d+(?:\.\d+)?)\s*\.?\s*$/i,
    /Final Answer\s*\n?\s*([-+]?\d+(?:\.\d+)?)/i,
    /(?:rounded\s+to\s+the\s+nearest\s+integer(?:\s+is)?|nearest\s+integer\s+is)\s*[:=]?\s*([-+]?\d+)\s*\.?\s*$/i,
    /(?:hence|therefore|thus|so),?\s*[^\n]*?(?:is|=)\s*([-+]?\d+(?:\.\d+)?)\s*\.?\s*$/i,
    /=\s*([-+]?\d+(?:\.\d+)?)\s*\.?\s*$/
  ];
  for (const rx of rxList) {
    const m = tail.match(rx);
    if (m) return m[1];
  }
  return '';
}

const report = {
  matchFormatted: 0,
  tableFormatted: 0,
  detachedFixed: 0,
  optionsPadded: 0,
  movedChapter: 0,
  mcqResolved: 0,
  mcqClearedToUngraded: 0,
  numResolved: 0,
  ansDist: { A: 0, B: 0, C: 0, D: 0, '(ungraded)': 0 }
};

for (const q of qb.questions) {
  // 1. Chapter fixes
  if (/the candela is the luminous intensity/i.test(q.q_text) && q.subject === 'Chemistry') {
    q.subject = 'Physics';
    q.chapter = 'Units, Dimensions, Errors + Maths tools';
    report.movedChapter++;
  }
  if (q.chapter === 'Coordination Compounds & Transition Metals') {
    q.chapter = 'Periodic Table & Trends';
    report.movedChapter++;
  }

  // 2. Options normalization & A-D padding
  if (Array.isArray(q.options) && q.options.length > 0) {
    q.options = q.options.map(o => ({ badge: String(o.badge || '').toUpperCase(), text: cleanSpaces(o.text) }));
    if (q.options.length < 4 || q.options.map(o => o.badge).join(',') !== 'A,B,C,D') {
      const byBadge = new Map(q.options.map(o => [o.badge, o]));
      q.options = ['A', 'B', 'C', 'D'].map(b => byBadge.get(b) || { badge: b, text: '(Image / structure omitted in source bank)' });
      report.optionsPadded++;
    }
  }

  // 3. q_text formatting & ordering
  const origText = q.q_text || '';
  if (/Match\s+(?:the\s+)?List|List\s*[-–]?\s*I\b|LIST\s*[-–]?\s*I\b|Column\s*[-–]?\s*I\b/i.test(origText)) {
    const nextText = formatMatchList(origText);
    if (nextText !== origText) {
      q.q_text = nextText;
      report.matchFormatted++;
    } else if (/^Match List I with List II/i.test(origText) && origText.split('\n').filter(Boolean).length <= 3) {
      q.q_text = origText.trim() + '\n[Note: Source Match List table relied on an omitted image]';
      report.matchFormatted++;
    }
  } else {
    const tblText = formatSpecialTables(origText);
    if (tblText !== origText) {
      q.q_text = tblText;
      report.tableFormatted++;
    } else {
      const fixedDet = fixDetachedMarkers(origText);
      if (fixedDet !== origText) {
        q.q_text = fixedDet;
        report.detachedFixed++;
      }
    }
  }

  // 4. Answer key recovery (never keep bogus default 'D' when unresolvable)
  const hadOpts = Array.isArray(q.options) && q.options.length > 0;
  if (q.correct_ans && ['A', 'B', 'C', 'D'].includes(String(q.correct_ans).toUpperCase())) {
    const ans = extractMcqAnswer(q);
    if (ans) {
      q.correct_ans = ans;
      report.mcqResolved++;
      report.ansDist[ans]++;
    } else {
      q.correct_ans = '';
      report.mcqClearedToUngraded++;
      report.ansDist['(ungraded)']++;
    }
  } else {
    if (!q.correct_ans) {
      const num = extractNumericalAnswer(q);
      if (num) {
        q.correct_ans = num;
        report.numResolved++;
      }
    }
    if (!q.correct_ans) report.ansDist['(ungraded)']++;
  }
}

// 5. Sort cleanly inside bank: Subject (Chem -> Phys -> Maths) -> Chapter -> Priority 1 first -> Year desc
const subjOrder = { Chemistry: 1, Physics: 2, Maths: 3 };
qb.questions.sort((a, b) => {
  const sa = subjOrder[a.subject] || 9;
  const sb = subjOrder[b.subject] || 9;
  if (sa !== sb) return sa - sb;
  if (a.chapter !== b.chapter) return a.chapter.localeCompare(b.chapter);
  if ((a.priority || 9) !== (b.priority || 9)) return (a.priority || 9) - (b.priority || 9);
  return (b.year || 0) - (a.year || 0);
});

console.log('Repair report:', report);

if (!dryRun) {
  fs.writeFileSync(qbPath, JSON.stringify(qb, null, 2));
  console.log('Saved repaired jee-main-question-bank.json');
} else {
  const sampleMatch = qb.questions.find(q => q.q_text.includes('| List - I'));
  const sampleTbl = qb.questions.find(q => q.q_text.includes('| A (Input) |'));
  const sampleStats = qb.questions.find(q => q.q_text.includes('| Class | Frequency |'));
  console.log('\n--- SAMPLE FORMATTED MATCH ---\n' + sampleMatch?.q_text);
  console.log('\n--- SAMPLE LOGIC TABLE ---\n' + sampleTbl?.q_text);
  console.log('\n--- SAMPLE STATS TABLE ---\n' + sampleStats?.q_text);
}
