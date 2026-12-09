require('dns').setDefaultResultOrder('ipv4first');
const fs = require('fs');
const path = require('path');

const qbPath = path.join(__dirname, '..', 'jee-main-question-bank.json');
const qb = JSON.parse(fs.readFileSync(qbPath, 'utf8'));

function isImageCandidate(q) {
  const txt = (q.q_text || '') + ' ' + JSON.stringify(q.options || []);
  if (/omitted|pimagep/i.test(txt + ' ' + q.id)) return true;
  if ((!q.options || q.options.length === 0) && ['A', 'B', 'C', 'D'].includes(q.correct_ans)) return true;
  if (/\b(?:graph|graphs|plot|plots|curve|curves|diagram|diagrams|figure|circuit|circuits|pictorial|shown\s+below|shown\s+above|given\s+below|above\s+reaction|following\s+reaction|following\s+compound|following\s+structure)\b/i.test(q.q_text || '')) return true;
  return false;
}

function extractImagesFromHtml(html) {
  const expIdx = html.search(/<h[23][^>]*>\s*(?:Explanation|Solution)\s*<\/h[23]>/i);
  const relIdx = html.search(/Similar\s+Questions|Related\s+Questions|More\s+Questions/i);
  const qEnd = expIdx > 0 ? expIdx : (relIdx > 0 ? relIdx : html.length);
  const bodyStart = html.indexOf('<main') > 0 ? html.indexOf('<main') : html.indexOf('<body');
  const qSection = html.slice(Math.max(0, bodyStart), qEnd);

  const imgs = [...qSection.matchAll(/<img\b([^>]*)>/gi)]
    .map(m => m[1])
    .filter(a => /app-content\.cdn\.examgoal\.net/.test(a))
    .map(a => ({
      src: (a.match(/data-orsrc="([^"]+)"/) || a.match(/src="([^"]+)"/) || [])[1],
      alt: (a.match(/alt="([^"]*)"/) || [])[1] || ''
    }))
    .filter(x => x.src);

  const stemImages = [];
  const optionImages = {};
  for (const im of imgs) {
    const om = im.alt.match(/Option\s*([1-4])\s*$/i);
    if (om) {
      const badge = ['A', 'B', 'C', 'D'][Number(om[1]) - 1];
      if (!optionImages[badge]) optionImages[badge] = im.src;
    } else {
      if (!stemImages.includes(im.src)) stemImages.push(im.src);
    }
  }
  return { stemImages, optionImages };
}

async function fetchWithRetry(url) {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(10000) });
      if (!res.ok) continue;
      return await res.text();
    } catch {}
  }
  return null;
}

(async () => {
  const targets = qb.questions.filter(q => q.url && isImageCandidate(q));
  console.log('Image candidate questions:', targets.length);
  if (process.argv.includes('--count')) return;

  let idx = 0;
  let updatedStem = 0;
  let updatedOpts = 0;
  let failed = 0;
  const CONCURRENCY = 10;

  async function worker() {
    while (true) {
      const i = idx++;
      if (i >= targets.length) break;
      const q = targets[i];
      const html = await fetchWithRetry(q.url);
      if (!html) {
        failed++;
        continue;
      }
      const { stemImages, optionImages } = extractImagesFromHtml(html);

      if (stemImages.length > 0) {
        q.images = stemImages;
        q.q_text = (q.q_text || '')
          .replace(/\n?\[Note:\s*Source[^\]]*\]/gi, '')
          .replace(/\(structure\/image omitted\)/gi, '[diagram below]')
          .trim();
        updatedStem++;
      }

      const optKeys = Object.keys(optionImages);
      if (optKeys.length > 0) {
        if (!Array.isArray(q.options) || q.options.length === 0) {
          q.options = ['A', 'B', 'C', 'D'].map(badge => ({
            badge,
            text: '',
            ...(optionImages[badge] ? { image: optionImages[badge] } : {})
          }));
        } else {
          const byBadge = new Map(q.options.map(o => [o.badge, o]));
          q.options = ['A', 'B', 'C', 'D'].map(badge => {
            const existing = byBadge.get(badge) || { badge, text: '' };
            const img = optionImages[badge];
            const cleanText = /omitted in source bank/i.test(existing.text || '') && img ? '' : (existing.text || '');
            return {
              badge,
              text: cleanText,
              ...(img ? { image: img } : (existing.image ? { image: existing.image } : {}))
            };
          });
        }
        updatedOpts++;
      }
      if ((i + 1) % 50 === 0) {
        console.log(`Progress: ${i + 1}/${targets.length} (stem: ${updatedStem}, opts: ${updatedOpts}, failed: ${failed})`);
      }
    }
  }

  await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));
  console.log('Done:', { total: targets.length, updatedStem, updatedOpts, failed });
  fs.writeFileSync(qbPath, JSON.stringify(qb, null, 2));
})();
