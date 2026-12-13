#!/usr/bin/env node
/**
 * Reconstructs MathJax 3 SVG equations, matrices, determinants, fractions,
 * limits, integrals, Greek symbols, omitted options, and Match List tables
 * from examside HTML into KaTeX-validated Markdown + LaTeX ($...$ / $$...$$).
 */
const dns = require('dns');
dns.setDefaultResultOrder('ipv4first');
const fs = require('fs');
const path = require('path');
const katex = require('katex');

const QB_PATH = path.resolve(__dirname, '..', 'jee-main-question-bank.json');
const REPORT_PATH = path.resolve(__dirname, '..', 'math-repair-report.json');

const GREEK_LOWER = {
  0x03B1: 'alpha', 0x03B2: 'beta', 0x03B3: 'gamma', 0x03B4: 'delta',
  0x03B5: 'varepsilon', 0x03B6: 'zeta', 0x03B7: 'eta', 0x03B8: 'theta',
  0x03B9: 'iota', 0x03BA: 'kappa', 0x03BB: 'lambda', 0x03BC: 'mu',
  0x03BD: 'nu', 0x03BE: 'xi', 0x03BF: 'o', 0x03C0: 'pi',
  0x03C1: 'rho', 0x03C2: 'varsigma', 0x03C3: 'sigma', 0x03C4: 'tau',
  0x03C5: 'upsilon', 0x03C6: 'phi', 0x03C7: 'chi', 0x03C8: 'psi', 0x03C9: 'omega',
  0x03D1: 'vartheta', 0x03D5: 'varphi', 0x03D6: 'varpi', 0x03F0: 'varkappa',
  0x03F1: 'varrho', 0x03F5: 'epsilon',
  // Math Alphanumeric Greek lowercase (U+1D6FC..1D71B, bold italic 1D736..1D74F etc.)
  0x1D6FC: 'alpha', 0x1D6FD: 'beta', 0x1D6FE: 'gamma', 0x1D6FF: 'delta',
  0x1D700: 'varepsilon', 0x1D701: 'zeta', 0x1D702: 'eta', 0x1D703: 'theta',
  0x1D704: 'iota', 0x1D705: 'kappa', 0x1D706: 'lambda', 0x1D707: 'mu',
  0x1D708: 'nu', 0x1D709: 'xi', 0x1D70A: 'o', 0x1D70B: 'pi',
  0x1D70C: 'rho', 0x1D70D: 'varsigma', 0x1D70E: 'sigma', 0x1D70F: 'tau',
  0x1D710: 'upsilon', 0x1D711: 'varphi', 0x1D712: 'chi', 0x1D713: 'psi', 0x1D714: 'omega',
  0x1D715: 'partial', 0x1D716: 'epsilon', 0x1D717: 'vartheta', 0x1D718: 'varkappa',
  0x1D719: 'phi', 0x1D71A: 'varrho', 0x1D71B: 'varpi',
  0x1D736: 'alpha', 0x1D737: 'beta', 0x1D738: 'gamma', 0x1D739: 'delta',
  0x1D73A: 'varepsilon', 0x1D73B: 'zeta', 0x1D73C: 'eta', 0x1D73D: 'theta',
  0x1D73E: 'iota', 0x1D73F: 'kappa', 0x1D740: 'lambda', 0x1D741: 'mu',
  0x1D742: 'nu', 0x1D743: 'xi', 0x1D745: 'pi', 0x1D746: 'rho',
  0x1D748: 'sigma', 0x1D749: 'tau', 0x1D74B: 'varphi', 0x1D74C: 'chi',
  0x1D74D: 'psi', 0x1D74E: 'omega',
  0x1D6C2: 'alpha', 0x1D6C3: 'beta', 0x1D6C4: 'gamma', 0x1D6C5: 'delta',
  0x1D6C9: 'theta', 0x1D6CC: 'lambda', 0x1D6CD: 'mu', 0x1D6D1: 'pi',
  0x1D6D4: 'sigma', 0x1D6D7: 'varphi', 0x1D6DA: 'omega'
};

const GREEK_UPPER = {
  0x0393: 'Gamma', 0x0394: 'Delta', 0x0398: 'Theta', 0x039B: 'Lambda',
  0x039E: 'Xi', 0x03A0: 'Pi', 0x03A3: 'Sigma', 0x03A5: 'Upsilon',
  0x03A6: 'Phi', 0x03A8: 'Psi', 0x03A9: 'Omega',
  0x1D6AA: 'Gamma', 0x1D6AB: 'Delta', 0x1D6AF: 'Theta', 0x1D6B2: 'Lambda',
  0x1D6B5: 'Xi', 0x1D6B7: 'Pi', 0x1D6BA: 'Sigma', 0x1D6BD: 'Phi',
  0x1D6BF: 'Psi', 0x1D6C0: 'Omega',
  0x1D6E4: 'Gamma', 0x1D6E5: 'Delta', 0x1D6E9: 'Theta', 0x1D6EC: 'Lambda',
  0x1D6EF: 'Xi', 0x1D6F1: 'Pi', 0x1D6F4: 'Sigma', 0x1D6F7: 'Phi',
  0x1D6F9: 'Psi', 0x1D6FA: 'Omega'
};

const SYMBOL_MAP = {
  0x2061: '', 0x2062: '', 0x2063: '', 0x2064: '',
  0x00A0: ' ', 0x2002: ' ', 0x2003: ' ', 0x2004: ' ', 0x2005: ' ', 0x2006: ' ', 0x2009: ' ', 0x200A: '',
  0x2212: '-', 0x002D: '-',
  0x00D7: '\\times', 0x00F7: '\\div', 0x00B1: '\\pm', 0x2213: '\\mp',
  0x22C5: '\\cdot', 0x00B7: '\\cdot', 0x2218: '\\circ', 0x00B0: '^\\circ',
  0x2217: '*', 0x2219: '\\bullet',
  0x221E: '\\infty', 0x2208: '\\in', 0x2209: '\\notin', 0x220B: '\\ni',
  0x2282: '\\subset', 0x2283: '\\supset', 0x2286: '\\subseteq', 0x2287: '\\supseteq',
  0x2284: '\\not\\subset', 0x222A: '\\cup', 0x2229: '\\cap', 0x22C2: '\\bigcap', 0x22C3: '\\bigcup',
  0x2205: '\\emptyset', 0x2200: '\\forall', 0x2203: '\\exists', 0x2204: '\\nexists',
  0x2260: '\\neq', 0x2264: '\\le', 0x2265: '\\ge', 0x2A7D: '\\leqslant', 0x2A7E: '\\geqslant',
  0x226A: '\\ll', 0x226B: '\\gg', 0x2248: '\\approx', 0x2261: '\\equiv', 0x2262: '\\not\\equiv',
  0x221D: '\\propto', 0x223C: '\\sim', 0x2243: '\\simeq', 0x2245: '\\cong', 0x2250: '\\doteq',
  0x2192: '\\to', 0x27F6: '\\longrightarrow', 0x2190: '\\leftarrow', 0x2194: '\\leftrightarrow',
  0x21D2: '\\Rightarrow', 0x27F9: '\\implies', 0x21D0: '\\Leftarrow', 0x21D4: '\\Leftrightarrow',
  0x27FA: '\\iff', 0x21A6: '\\mapsto', 0x21CC: '\\rightleftharpoons', 0x21CB: '\\leftrightharpoons',
  0x2191: '\\uparrow', 0x2193: '\\downarrow', 0x21C4: '\\rightleftarrows',
  0x2211: '\\sum', 0x220F: '\\prod', 0x2210: '\\coprod',
  0x222B: '\\int', 0x222C: '\\iint', 0x222D: '\\iiint', 0x222E: '\\oint',
  0x2202: '\\partial', 0x2207: '\\nabla', 0x2206: '\\Delta',
  0x221A: '\\sqrt',
  0x2223: '|', 0x007C: '|', 0x2225: '\\|', 0x27C2: '\\perp', 0x22A5: '\\perp', 0x22A4: '\\top',
  0x2220: '\\angle', 0x25B3: '\\triangle', 0x25A1: '\\square', 0x2225: '\\parallel',
  0x2234: '\\therefore', 0x2235: '\\because',
  0x2026: '\\ldots', 0x22EF: '\\cdots', 0x22EE: '\\vdots', 0x22F1: '\\ddots', 0x22F0: '\\ddots',
  0x2295: '\\oplus', 0x2297: '\\otimes', 0x2296: '\\ominus', 0x2299: '\\odot',
  0x2032: "'", 0x2033: "''", 0x2034: "'''",
  0x2227: '\\wedge', 0x2228: '\\vee', 0x00AC: '\\neg',
  0x210E: 'h', 0x210F: '\\hbar', 0x2113: '\\ell', 0x2111: '\\Im', 0x211C: '\\Re',
  0x2115: '\\mathbb{N}', 0x211D: '\\mathbb{R}', 0x2124: '\\mathbb{Z}', 0x211A: '\\mathbb{Q}', 0x2102: '\\mathbb{C}',
  0x212B: '\\text{\\AA}',
  0x0131: '\\imath', 0x0237: '\\jmath',
  0x2013: '\\overline',
  0x27F7: '\\longleftrightarrow', 0x21C9: '\\rightrightarrows',
  0x0338: '\\not',
  0xE150: '__HBRACE__', 0xE151: '__HBRACE__', 0xE152: '__HBRACE__', 0xE153: '__HBRACE__', 0xE154: '__HBRACE__',
  // Delimiter pieces
  0x239B: '(', 0x239C: '(', 0x239D: '(',
  0x239E: ')', 0x239F: ')', 0x23A0: ')',
  0x23A1: '[', 0x23A2: '[', 0x23A3: '[',
  0x23A4: ']', 0x23A5: ']', 0x23A6: ']',
  0x23A7: '\\{', 0x23A8: '\\{', 0x23A9: '\\{', 0x23AA: '\\{',
  0x23AB: '\\}', 0x23AC: '\\}', 0x23AD: '\\}',
  0x2308: '\\lceil', 0x2309: '\\rceil', 0x230A: '\\lfloor', 0x230B: '\\rfloor',
  0x27E8: '\\langle', 0x27E9: '\\rangle',
  0x0026: '\\&', 0x0025: '\\%', 0x0024: '\\$', 0x0023: '\\#', 0x005F: '\\_',
  0x007B: '\\{', 0x007D: '\\}',
  0x2216: '\\setminus', 0x005C: '\\backslash',
  // Accents when read standalone
  0x02C6: '\\hat', 0x005E: '\\hat', 0x20D7: '\\vec', 0x20D6: '\\overleftarrow',
  0x02C9: '\\bar', 0x00AF: '\\bar', 0x0304: '\\bar',
  0x02DC: '\\tilde', 0x007E: '\\sim', 0x0303: '\\tilde',
  0x02D9: '\\dot', 0x00A8: '\\ddot', 0x02D8: '\\breve',
  // mhchem PUA
  0xE429: '\\rightarrow', 0xE422: '\\rightarrow', 0xE42B: '\\leftarrow', 0xE423: '\\leftarrow',
  0xE42A: '\\leftrightarrow', 0xE42F: '\\leftrightarrow',
  0xE421: '', 0xE420: '', 0xE424: '', 0xE425: '', 0xE426: '', 0xE427: '',
  0xE428: '\\rightleftharpoons', 0xE42C: '\\rightleftharpoons', 0xE42D: '\\rightleftharpoons', 0xE42E: '\\rightleftharpoons',
  0xE400: '\\rightarrow', 0xE401: '\\rightarrow', 0xE408: '\\rightleftharpoons', 0xE40C: '\\rightleftharpoons',
  0xE410: '\\leftarrow', 0xE411: '\\leftarrow'
};

const unknownGlyphs = new Set();

function mjxHrefToTex(href) {
  if (!href) return '';
  const id = href.replace(/^#/, '');
  const m = id.match(/^MJX-TEX-(?:(MHC-[A-Z]+|[A-Z0-9]+)-)?([0-9A-Fa-f]+)$/);
  if (!m) {
    unknownGlyphs.add(id);
    return '';
  }
  const variant = m[1] || 'N';
  const code = parseInt(m[2], 16);

  if (code in SYMBOL_MAP) {
    return SYMBOL_MAP[code];
  }
  if (code in GREEK_LOWER) return '\\' + GREEK_LOWER[code];
  if (code in GREEK_UPPER) return '\\' + GREEK_UPPER[code];

  if (code >= 0x20 && code <= 0x7E) {
    const ch = String.fromCharCode(code);
    if (variant === 'D' && /[A-Z]/.test(ch)) return `\\mathbb{${ch}}`;
    if (variant === 'C' && /[A-Z]/.test(ch)) return `\\mathcal{${ch}}`;
    if (variant === 'FR' && /[A-Za-z]/.test(ch)) return `\\mathfrak{${ch}}`;
    return ch;
  }

  // Mathematical Alphanumeric Symbols block U+1D400..1D7FF
  if (code >= 0x1D400 && code <= 0x1D7FF) {
    const norm = String.fromCodePoint(code).normalize('NFKD');
    if (norm && /^[\x21-\x7E]+$/.test(norm)) {
      if (code >= 0x1D538 && code <= 0x1D551) return `\\mathbb{${norm}}`;
      if (code >= 0x1D49C && code <= 0x1D4B5) return `\\mathcal{${norm}}`;
      if (code >= 0x1D504 && code <= 0x1D51D) return `\\mathfrak{${norm}}`;
      return norm;
    }
  }

  const fallbackChar = String.fromCodePoint(code);
  unknownGlyphs.add(`${id}(${fallbackChar})`);
  return fallbackChar;
}

function decodeHtmlEntities(str) {
  return String(str || '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)));
}

function parseXmlTree(xml) {
  const root = { tag: 'root', attrs: {}, children: [], text: '' };
  const stack = [root];
  const tagRe = /<(\/)?([a-zA-Z0-9:_-]+)([^>]*)>|([^<]+)/g;
  let match;
  while ((match = tagRe.exec(xml)) !== null) {
    if (match[4] !== undefined) {
      const t = decodeHtmlEntities(match[4]);
      if (t) stack[stack.length - 1].children.push({ tag: '#text', text: t });
      continue;
    }
    const isClose = Boolean(match[1]);
    const tag = match[2].toLowerCase();
    const attrStr = match[3] || '';
    const selfClose = /\/\s*$/.test(attrStr) || ['use', 'line', 'rect', 'circle', 'path'].includes(tag) && !xml.slice(tagRe.lastIndex, tagRe.lastIndex + 20).startsWith(`</${tag}`);
    if (isClose) {
      for (let i = stack.length - 1; i > 0; i--) {
        if (stack[i].tag === tag) {
          stack.length = i;
          break;
        }
      }
      continue;
    }
    const attrs = {};
    for (const am of attrStr.matchAll(/([a-zA-Z0-9:_-]+)\s*=\s*"([^"]*)"/g)) {
      attrs[am[1]] = am[2];
    }
    const node = { tag, attrs, children: [] };
    stack[stack.length - 1].children.push(node);
    if (!selfClose && !/\/\s*$/.test(attrStr)) {
      stack.push(node);
    }
  }
  return root;
}

function parseTransform(node) {
  const tr = node.attrs?.transform || '';
  let tx = 0;
  let ty = 0;
  let scale = 1;
  for (const m of tr.matchAll(/translate\(\s*([+-]?[\d.]+)(?:[\s,]+([+-]?[\d.]+))?\s*\)/g)) {
    tx += parseFloat(m[1]) || 0;
    ty += parseFloat(m[2] || '0') || 0;
  }
  const sm = tr.match(/scale\(\s*([+-]?[\d.]+)/);
  if (sm) scale = parseFloat(sm[1]);
  if (node.tag === 'svg') {
    if (node.attrs.x) tx += parseFloat(node.attrs.x) || 0;
    if (node.attrs.y) ty += parseFloat(node.attrs.y) || 0;
  }
  return { tx, ty, scale };
}

function joinTex(tokens) {
  let out = '';
  for (const tok of tokens) {
    if (!tok) continue;
    if (
      /\\[a-zA-Z]+$/.test(out) &&
      /^[a-zA-Z]/.test(tok)
    ) {
      out += ' ' + tok;
    } else if (/\\[a-zA-Z]+$/.test(out) && /^\d/.test(tok) && !/[\s^_{}]$/.test(out)) {
      out += ' ' + tok;
    } else {
      out += tok;
    }
  }
  return out;
}

function collapseDelimiterPieces(str) {
  // Collapses repeated vertical piece delimiters produced by nested <svg><use ...23A2/></svg>
  return str
    .replace(/\[{2,}/g, '[')
    .replace(/\]{2,}/g, ']')
    .replace(/\({2,}/g, '(')
    .replace(/\){2,}/g, ')')
    .replace(/(?:\\\{){2,}/g, '\\{')
    .replace(/(?:\\\}){2,}/g, '\\}')
    .replace(/\{{2,}/g, '{')
    .replace(/\}{2,}/g, '}')
    .replace(/\|{2,}/g, '|');
}

function isPureDelimiterUse(node, targetChars) {
  const txt = collapseDelimiterPieces(nodeToTex(node).trim());
  const norm = txt === '\\{' ? '{' : txt === '\\}' ? '}' : txt;
  return (targetChars.includes(txt) || targetChars.includes(norm)) ? norm : null;
}

function isAccentTex(tex) {
  return ['\\vec', '\\hat', '\\bar', '\\overline', '\\tilde', '\\dot', '\\ddot', '\\breve', '\\overleftarrow'].includes(tex.trim());
}

function containsRadical(node) {
  if (node.tag === 'use' && /221A$/.test(node.attrs?.href || node.attrs?.['xlink:href'] || '')) return true;
  if (!node.children) return false;
  return node.children.some(c => containsRadical(c));
}

function renderRowCells(rowNode) {
  const cells = [];
  const rawChildren = (rowNode.children || []).filter(c => c.tag !== '#text');
  for (let i = 0; i < rawChildren.length; i++) {
    const ch = rawChildren[i];
    const tex = nodeToTex(ch).trim();
    // Skip pure alignment spacer <g></g> ONLY at index 0 when empty
    if (i === 0 && !tex && (!ch.children || ch.children.length === 0)) continue;
    cells.push({ tx: parseTransform(ch).tx, tex });
  }
  if (cells.length > 1 && cells.every((c, idx) => idx === 0 || Number.isFinite(c.tx))) {
    // preserve DOM/horizontal order; MathJax cells are ordered left-to-right already
  }
  return cells.map(c => c.tex);
}

function renderMtable(mtableNode, delimLeft, delimRight) {
  const hasFrame = (mtableNode.children || []).some(c => c.tag === 'rect' && c.attrs['data-frame'] === 'true');
  const hLines = (mtableNode.children || []).filter(c => c.tag === 'line' && c.attrs['data-line'] === 'h');
  const vLines = (mtableNode.children || []).filter(c => c.tag === 'line' && c.attrs['data-line'] === 'v');

  const rowNodes = (mtableNode.children || []).filter(c => c.tag === 'g');
  const rowsWithY = rowNodes.map((rn, idx) => ({
    rn,
    ty: parseTransform(rn).ty,
    idx
  })).sort((a, b) => (b.ty - a.ty) || (a.idx - b.idx));

  const matrix = rowsWithY.map(r => renderRowCells(r.rn)).filter(r => r.some(cell => cell.length > 0));
  if (matrix.length === 0) return '';

  const maxCols = Math.max(...matrix.map(r => r.length));
  const body = matrix
    .map(r => {
      const padded = [...r];
      while (padded.length < maxCols) padded.push('');
      return padded.join(' & ');
    })
    .join(hasFrame || hLines.length ? ' \\\\ \\hline ' : ' \\\\ ');

  if (delimLeft === '[' && delimRight === ']') return `\\begin{bmatrix} ${body} \\end{bmatrix}`;
  if (delimLeft === '|' && delimRight === '|') return `\\begin{vmatrix} ${body} \\end{vmatrix}`;
  if (delimLeft === '(' && delimRight === ')') return `\\begin{pmatrix} ${body} \\end{pmatrix}`;
  if (delimLeft === '{' && delimRight === '}') return `\\begin{Bmatrix} ${body} \\end{Bmatrix}`;
  if (delimLeft === '\\|' && delimRight === '\\|') return `\\begin{Vmatrix} ${body} \\end{Vmatrix}`;
  if (delimLeft === '{' && !delimRight) return `\\begin{cases} ${body} \\end{cases}`;

  if (hasFrame || vLines.length > 0 || hLines.length > 0) {
    const colSpec = vLines.length > 0 || hasFrame
      ? '|' + Array(maxCols).fill('c').join('|') + '|'
      : Array(maxCols).fill('c').join('');
    const prefix = hasFrame ? '\\hline ' : '';
    const suffix = hasFrame ? ' \\\\ \\hline' : '';
    const wrapped = `\\begin{array}{${colSpec}} ${prefix}${body}${suffix} \\end{array}`;
    if (delimLeft || delimRight) {
      return `\\left${delimLeft || '.'} ${wrapped} \\right${delimRight || '.'}`;
    }
    return wrapped;
  }

  if (delimLeft && delimRight) {
    return `\\left${delimLeft} \\begin{matrix} ${body} \\end{matrix} \\right${delimRight}`;
  }
  return `\\begin{aligned} ${body} \\end{aligned}`;
}

function nodeToTex(node) {
  if (!node) return '';
  if (node.tag === '#text') return '';
  if (node.tag === 'text') {
    const raw = (node.children || []).map(c => c.text || '').join('');
    if (!raw.trim()) return raw ? ' ' : '';
    const clean = raw.replace(/\u00A0/g, ' ').replace(/([\\{}#$%&_^~])/g, '\\$1');
    return `\\text{${clean}}`;
  }
  if (node.tag === 'use') {
    return mjxHrefToTex(node.attrs.href || node.attrs['xlink:href'] || '');
  }
  if (node.tag === 'rect' || node.tag === 'line') return '';

  const children = (node.children || []).filter(c => c.tag !== '#text');
  if (children.length === 0) return '';

  // If all children of a <g> are simple <use> glyphs forming a standard math operator word (cos, sin, lim, det, adj...)
  const allUseWord = children.length >= 2 && children.every(c => c.tag === 'use');
  if (allUseWord) {
    const word = children.map(nodeToTex).join('');
    if (['sin', 'cos', 'tan', 'cot', 'sec', 'csc', 'log', 'ln', 'lim', 'det', 'max', 'min', 'exp', 'arg', 'deg', 'ker', 'dim', 'gcd', 'sup', 'inf', 'arcsin', 'arccos', 'arctan', 'sinh', 'cosh', 'tanh'].includes(word)) {
      return `\\${word} `;
    }
    if (['adj', 'cosec', 'sech', 'cosech', 'sgn', 'tr'].includes(word)) {
      return `\\operatorname{${word}} `;
    }
  }

  if (node.tag === 'g' && node.attrs['data-mml-node'] === 'mtable') {
    return renderMtable(node, null, null);
  }

  // Separate structural rects/lines
  const barRects = children.filter(c => c.tag === 'rect' && c.attrs['data-frame'] !== 'true');
  const contentChildren = children.filter(c => c.tag !== 'rect' && c.tag !== 'line');

  // Collapse extensible arrow groups (arrowhead <use> + nested <svg> shaft) into single arrow token
  if (contentChildren.length >= 1 && contentChildren.every(c => c.tag === 'use' || c.tag === 'svg')) {
    const rawLeafTex = contentChildren.map(nodeToTex).join('');
    if (/^(\\to|\\rightarrow|\\leftarrow|\\leftrightarrow|\\rightleftharpoons|\\longrightarrow)+$/.test(rawLeafTex)) {
      if (rawLeafTex.includes('\\rightleftharpoons')) return '\\rightleftharpoons';
      if (rawLeafTex.includes('\\leftrightarrow')) return '\\leftrightarrow';
      if (rawLeafTex.includes('\\leftarrow') && (rawLeafTex.includes('\\rightarrow') || rawLeafTex.includes('\\to'))) return '\\rightarrow';
      if (rawLeafTex.includes('\\leftarrow')) return '\\leftarrow';
      return '\\rightarrow';
    }
  }

  // 1. Radical (\sqrt or \sqrt[n])
  const radIdx = contentChildren.findIndex(c => {
    const tr = parseTransform(c);
    return tr.scale === 1 && containsRadical(c) && (nodeToTex(c).trim() === '\\sqrt' || (c.tag === 'g' && contentChildren.length >= 2 && barRects.length > 0));
  });
  if (radIdx !== -1 && (barRects.length > 0 || radIdx < contentChildren.length - 1)) {
    // Check purely radical leaf/group
    const beforeRad = contentChildren.slice(0, radIdx).map(nodeToTex).join('').trim();
    const afterRad = contentChildren.slice(radIdx + 1).map(nodeToTex);
    const body = joinTex(afterRad).trim();
    if (body) {
      if (beforeRad && parseTransform(contentChildren[radIdx - 1]).scale < 0.85) {
        return `\\sqrt[${beforeRad}]{${body}}`;
      }
      const pre = radIdx > 0 ? joinTex(contentChildren.slice(0, radIdx).map(nodeToTex)) : '';
      return pre + `\\sqrt{${body}}`;
    }
  }

  // 2. Fraction, Overline, Underline controlled by <rect>
  if (barRects.length === 1 && contentChildren.length >= 1) {
    const ry = parseFloat(barRects[0].attrs.y ?? '220');
    const above = [];
    const below = [];
    const inline = [];
    for (const ch of contentChildren) {
      const { ty } = parseTransform(ch);
      if (ty > ry + 20) above.push(ch);
      else if (ty < ry - 20) below.push(ch);
      else inline.push(ch);
    }
    if (above.length > 0 && below.length > 0 && inline.length === 0) {
      return `\\frac{${joinTex(above.map(nodeToTex)).trim()}}{${joinTex(below.map(nodeToTex)).trim()}}`;
    }
    if (above.length === 0 && below.length > 0 && inline.length === 0 && ry > 500) {
      return `\\overline{${joinTex(below.map(nodeToTex)).trim()}}`;
    }
    if (below.length === 0 && above.length > 0 && inline.length === 0 && ry < -100) {
      return `\\underline{${joinTex(above.map(nodeToTex)).trim()}}`;
    }
  }

  // 3. Labeled reaction arrow (e.g., \xrightarrow[bot]{top})
  if (contentChildren.length >= 2 && contentChildren.length <= 4) {
    const arrowLike = (t) => {
      const cleaned = t.replace(/\\to\\leftarrow|\\leftarrow\\to|\\rightarrow\\leftarrow/g, '\\rightarrow').trim();
      return ['\\to', '\\rightarrow', '\\leftarrow', '\\leftrightarrow', '\\rightleftharpoons', '\\longrightarrow', '\\xleftarrow', '\\xrightarrow'].includes(cleaned) ? cleaned : null;
    };
    const baseArrows = contentChildren.filter(c => {
      const { ty, scale } = parseTransform(c);
      if (scale < 0.85 || Math.abs(ty) > 250) return false;
      return Boolean(arrowLike(nodeToTex(c)));
    });
    const nonArrows = contentChildren.filter(c => !baseArrows.includes(c));
    const allVerticallyOverArrow = nonArrows.length >= 1 && nonArrows.every(c => {
      const { ty } = parseTransform(c);
      return ty > 250 || ty < -200;
    });
    if (baseArrows.length >= 1 && allVerticallyOverArrow) {
      const arrTex = arrowLike(nodeToTex(baseArrows[0]));
      const topParts = [];
      const botParts = [];
      for (const ch of nonArrows) {
        const { ty } = parseTransform(ch);
        if (ty > 250) topParts.push(nodeToTex(ch).trim());
        else if (ty < -200) botParts.push(nodeToTex(ch).trim());
      }
      if (topParts.length || botParts.length) {
        const cmd = arrTex === '\\leftarrow' ? '\\xleftarrow'
          : arrTex === '\\rightleftharpoons' ? '\\xrightleftharpoons'
          : arrTex === '\\leftrightarrow' ? '\\xleftrightarrow'
          : '\\xrightarrow';
        const opt = botParts.length ? `[${botParts.join('')}]` : '';
        return `${cmd}${opt}{${topParts.join('')}}`;
      }
    }
  }

  // 4. Stacked Binomial (\binom{n}{k} or two vertically stacked children without operator base or rect)
  if (barRects.length === 0 && contentChildren.length === 2) {
    const tr0 = parseTransform(contentChildren[0]);
    const tr1 = parseTransform(contentChildren[1]);
    if (tr0.ty > 250 && tr1.ty < -250 && Math.abs(tr0.tx - tr1.tx) < 500) {
      const top = nodeToTex(contentChildren[0]).trim();
      const bot = nodeToTex(contentChildren[1]).trim();
      if (top && bot) return `\\binom{${top}}{${bot}}`;
    }
  }

  // Check horizontal brace (\underbrace / \overbrace) inside 2-child <g>
  if (contentChildren.length === 2) {
    const t0 = nodeToTex(contentChildren[0]).trim();
    const t1 = nodeToTex(contentChildren[1]).trim();
    if (t1.includes('__HBRACE__')) {
      const tr1 = parseTransform(contentChildren[1]);
      return tr1.ty < -100 ? `\\underbrace{${t0}}` : `\\overbrace{${t0}}`;
    }
    if (t0.includes('__HBRACE__')) {
      const tr0 = parseTransform(contentChildren[0]);
      return tr0.ty < -100 ? `\\underbrace{${t1}}` : `\\overbrace{${t1}}`;
    }
  }

  // 5. General horizontal sequence with nested mtable delimiters, accents, and scripts
  const outTokens = [];
  for (let i = 0; i < contentChildren.length; i++) {
    const ch = contentChildren[i];
    const next = contentChildren[i + 1];

    // Check flanking delimiter + mtable + delimiter
    if (next && next.tag === 'g' && next.attrs['data-mml-node'] === 'mtable') {
      const dl = isPureDelimiterUse(ch, ['[', '(', '{', '|', '\\|']);
      const after = contentChildren[i + 2];
      const dr = after ? isPureDelimiterUse(after, [']', ')', '}', '|', '\\|']) : null;
      if (dl && ((dl === '{' && !dr) || dr)) {
        outTokens.push(renderMtable(next, dl, dr));
        i += dr ? 2 : 1;
        continue;
      }
    }
    if (ch.tag === 'g' && ch.attrs['data-mml-node'] === 'mtable') {
      outTokens.push(renderMtable(ch, null, null));
      continue;
    }

    // Check combining negation slash (0x0338 -> \not) overlaid with relation symbol
    if (next) {
      const nextRaw = nodeToTex(next).trim();
      const chRaw = nodeToTex(ch).trim();
      if (nextRaw === '\\not') {
        outTokens.push(`\\not${chRaw}`);
        i++;
        continue;
      }
      if (chRaw === '\\not') {
        outTokens.push(`\\not${nextRaw}`);
        i++;
        continue;
      }
      // Check accent mark over base at ANY index
      const trNext = parseTransform(next);
      if ((isAccentTex(nextRaw) && trNext.scale === 1) || ((nextRaw === '\\to' || nextRaw === '\\rightarrow') && trNext.ty > 250 && trNext.scale === 1)) {
        const acc = (nextRaw === '\\to' || nextRaw === '\\rightarrow') ? '\\vec' : nextRaw;
        const baseTex = nodeToTex(ch).trim();
        outTokens.push(`${acc}{${baseTex}}`);
        i++;
        continue;
      }
    }

    const tr = parseTransform(ch);
    const tex = nodeToTex(ch).trim();
    if (!tex) {
      if (ch.tag === 'text') outTokens.push(' ');
      continue;
    }

    // Handle accent/overbar child overlapping or floating above previous base
    if (i > 0 && (isAccentTex(tex) || ((tex === '\\to' || tex === '\\rightarrow') && tr.ty > 250)) && tr.ty > 20) {
      const targetIdx = outTokens.length - 1;
      if (targetIdx >= 0) {
        const acc = (tex === '\\to' || tex === '\\rightarrow') ? '\\vec' : tex;
        outTokens[targetIdx] = `${acc}{${outTokens[targetIdx]}}`;
        continue;
      }
    }

    // Detect subscript/superscript attached to preceding child
    const isScript = i > 0 && (tr.scale < 0.85 || Math.abs(tr.ty) > 120) && !isPureDelimiterUse(ch, ['(', ')', '[', ']', '{', '}', '|', '\\|']);
    if (isScript && Math.abs(tr.ty) > 80) {
      const prev = outTokens.length > 0 ? outTokens[outTokens.length - 1] : '{}';
      const targetIdx = outTokens.length - 1;
      if (tr.ty > 100) {
        if (tex === '\\overline') {
          if (targetIdx >= 0) outTokens[targetIdx] = `\\overline{${prev}}`;
          else outTokens.push(`\\overline{}`);
        } else if (tex === '\\to' || tex === '\\rightarrow') {
          if (targetIdx >= 0) outTokens[targetIdx] = `\\vec{${prev}}`;
          else outTokens.push(`\\vec{}`);
        } else if (tex === "'" || tex === "''" || tex === "'''") {
          if (targetIdx >= 0) outTokens[targetIdx] = `${prev}${tex}`;
          else outTokens.push(`{}^{${tex}}`);
        } else {
          const val = tex === '\\circ' ? '\\circ' : tex;
          if (targetIdx >= 0) outTokens[targetIdx] = `${prev}^{${val}}`;
          else outTokens.push(`{}^{${val}}`);
        }
      } else {
        if (targetIdx >= 0) outTokens[targetIdx] = `${prev}_{${tex}}`;
        else outTokens.push(`{}_{${tex}}`);
      }
      continue;
    }

    // Handle binomial wrapped directly in plain '(' ')'
    if (tex.startsWith('\\binom{') && outTokens.length > 0 && outTokens[outTokens.length - 1] === '(' && next && isPureDelimiterUse(next, [')'])) {
      outTokens[outTokens.length - 1] = tex;
      i++;
      continue;
    }

    // Check if an outer <svg> nested delimiter piece wraps a tall bracket/pipe
    outTokens.push(ch.tag === 'svg' ? collapseDelimiterPieces(tex) : tex);
  }

  return joinTex(outTokens);
}

function postProcessTex(rawTex, isDisplay) {
  let s = rawTex.trim();
  if (!s) return '';
  // Normalize space while keeping TeX command spacing clean
  s = s.replace(/\s+/g, ' ').trim();
  // Convert known plain roman math ops that appear concatenated at token level outside \text{...} / \operatorname{...}
  s = s.replace(/(\\(?:text|operatorname)\{[^}]*\})|(?<![\\{a-zA-Z])(sin|cos|tan|cot|sec|csc|log|ln|lim|det|max|min|exp)(?![a-zA-Z])/g, (m, txt, op) => txt || `\\${op} `);
  s = s.replace(/(\\(?:text|operatorname)\{[^}]*\})|(?<![\\{a-zA-Z])(cosec|adj)(?![a-zA-Z])/g, (m, txt, op) => txt || `\\operatorname{${op}} `);
  s = s.replace(/\s+/g, ' ').trim();
  // Validate with KaTeX
  try {
    katex.renderToString(s, { displayMode: isDisplay, throwOnError: true, strict: false });
    return s;
  } catch {
    const cleaned = s.replace(/\\right\./g, '\\right.').replace(/\s+/g, ' ');
    try {
      katex.renderToString(cleaned, { displayMode: isDisplay, throwOnError: true, strict: false });
      return cleaned;
    } catch {
      return null;
    }
  }
}

function findFirstTag(node, tagName) {
  if (!node) return null;
  if (node.tag === tagName) return node;
  for (const ch of node.children || []) {
    const found = findFirstTag(ch, tagName);
    if (found) return found;
  }
  return null;
}

function mjxBlockToMarkdown(mjxHtml, forceInline = false) {
  const tree = parseXmlTree(mjxHtml);
  const svg = findFirstTag(tree, 'svg');
  if (!svg) return '';
  const rootG = (svg.children || []).find(c => c.tag === 'g') || svg;
  let tex = nodeToTex(rootG).trim();
  if (!tex) return '';

  const isMultiLine = !forceInline && (
    tex.includes('\\begin{aligned}') ||
    tex.includes('\\begin{bmatrix}') ||
    tex.includes('\\begin{vmatrix}') ||
    tex.includes('\\begin{pmatrix}') ||
    tex.includes('\\begin{Bmatrix}') ||
    tex.includes('\\begin{cases}') ||
    tex.includes('\\begin{array}') ||
    mjxHtml.includes('display="true"')
  );

  const validTex = postProcessTex(tex, isMultiLine);
  if (validTex === null) {
    return { ok: false, rawTex: tex };
  }
  return { ok: true, isDisplay: isMultiLine, tex: validTex, md: isMultiLine ? `\n$$${validTex}$$\n` : `$${validTex}$` };
}

function convertHtmlFragment(htmlFrag, { inlineOnly = false, imageCollector = null } = {}) {
  if (!htmlFrag) return { text: '', errors: [] };
  let s = htmlFrag
    .replace(/<!--\s*HTML_TAG_START\s*-->/g, '')
    .replace(/<!--\s*HTML_TAG_END\s*-->/g, '');

  const errors = [];
  const mjxPlaceholders = [];

  // Replace <mjx-container>...</mjx-container> first with placeholders
  s = s.replace(/<mjx-container[^>]*>[\s\S]*?<\/mjx-container>/gi, (full) => {
    const res = mjxBlockToMarkdown(full, inlineOnly);
    const key = `\uE010${mjxPlaceholders.length}\uE011`;
    if (res && res.ok) {
      mjxPlaceholders.push(res);
    } else {
      if (res && res.rawTex) errors.push(res.rawTex);
      mjxPlaceholders.push({ ok: false, md: res?.rawTex || '' });
    }
    return key;
  });

  // Handle HTML <table> -> Markdown Pipe Table (supporting Match List colspan="2")
  s = s.replace(/<table[^>]*>([\s\S]*?)<\/table>/gi, (_, tblInner) => {
    const trMatches = [...tblInner.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)];
    if (!trMatches.length) return '';
    const parsedRows = trMatches.map((tr) => {
      const cells = [];
      for (const cellMatch of tr[1].matchAll(/<(th|td)([^>]*)>([\s\S]*?)<\/\1>/gi)) {
        const colspanM = cellMatch[2].match(/colspan\s*=\s*"?(\d+)/i);
        const colspan = colspanM ? Math.max(1, parseInt(colspanM[1], 10)) : 1;
        const inner = convertInlineTags(cellMatch[3], mjxPlaceholders, imageCollector)
          .replace(/\r?\n+/g, ' ')
          .replace(/\s+/g, ' ')
          .trim()
          .replace(/\|/g, '\\|');
        cells.push({ text: inner, colspan, isHeader: cellMatch[1].toLowerCase() === 'th' });
      }
      return cells;
    }).filter(r => r.length > 0);

    if (parsedRows.length < 2) return parsedRows.map(r => r.map(c => c.text).join(' | ')).join('\n');

    // Check if header uses colspan=2 (e.g. List-I | List-II with 4 body cols A. | item | I. | val)
    const hdr = parsedRows[0];
    let normRows;
    if (hdr.length === 2 && hdr.every(c => c.colspan === 2) && parsedRows.slice(1).every(r => r.length === 4)) {
      normRows = [
        hdr.map(c => c.text),
        ...parsedRows.slice(1).map(r => [
          `${r[0].text} ${r[1].text}`.trim(),
          `${r[2].text} ${r[3].text}`.trim()
        ])
      ];
    } else {
      normRows = parsedRows.map(r => r.map(c => c.text));
    }

    const colCount = Math.max(...normRows.map(r => r.length));
    const mdLines = normRows.map((r, idx) => {
      const padded = [...r];
      while (padded.length < colCount) padded.push('');
      const line = `| ${padded.join(' | ')} |`;
      if (idx === 0) {
        return line + '\n| ' + Array(colCount).fill('---').join(' | ') + ' |';
      }
      return line;
    });
    return `\n\n${mdLines.join('\n')}\n\n`;
  });

  const text = convertInlineTags(s, mjxPlaceholders, imageCollector)
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return { text, errors };
}

function convertInlineTags(s, mjxPlaceholders, imageCollector) {
  let out = s
    .replace(/<img[^>]*>/gi, (tag) => {
      const src = (tag.match(/data-orsrc="([^"]+)"/i) || tag.match(/src="([^"]+)"/i) || [])[1];
      if (src && imageCollector && !imageCollector.includes(src)) imageCollector.push(src);
      return imageCollector ? ` [Diagram ${imageCollector.indexOf(src) + 1}] ` : '';
    })
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|tr|blockquote|h[1-6])>/gi, '\n')
    .replace(/<(p|div|ul|ol|li|blockquote|h[1-6])[^>]*>/gi, '')
    .replace(/<sup[^>]*>([\s\S]*?)<\/sup>/gi, (_, inner) => `^{${inner.trim()}}`)
    .replace(/<sub[^>]*>([\s\S]*?)<\/sub>/gi, (_, inner) => `_{${inner.trim()}}`)
    .replace(/<[^>]+>/g, '');

  out = decodeHtmlEntities(out);

  // Restore MJX placeholders
  out = out.replace(/\uE010(\d+)\uE011/g, (_, idxStr) => {
    const item = mjxPlaceholders[Number(idxStr)];
    if (!item) return '';
    return item.md;
  });

  // Merge adjacent inline $...$ spans separated by nothing or atomic base/script e.g. $N$${}_{2}$ or N$${}_{2}$
  out = out
    .replace(/([A-Za-z0-9)])\$\{\}_\{([^}]+)\}\$/g, (_, pre, sub) => `$${pre}_{${sub}}$`)
    .replace(/([A-Za-z0-9)])\$\{\}\^\{([^}]+)\}\$/g, (_, pre, sup) => `$${pre}^{${sup}}$`)
    .replace(/\$\$\s*\$\$/g, '\n')
    .replace(/\$([^$\n]+)\$\s*\$\{\}_\{([^}]+)\}\$/g, (_, a, b) => `$${a}_{${b}}$`)
    .replace(/\$([^$\n]+)\$\s*\$\{\}\^\{([^}]+)\}\$/g, (_, a, b) => `$${a}^{${b}}$`);

  // Strip stray leading/trailing spaces on lines while preserving display $$ blocks
  out = out
    .split('\n')
    .map(l => l.replace(/[ \t]+/g, ' ').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return out;
}

function extractQuestionFromHtml(html, currentQ) {
  const cardStart = html.indexOf('<div class="question-component card"');
  if (cardStart === -1) return null;
  const nextCard = html.indexOf('<div class="question-component card"', cardStart + 50);
  const card = html.slice(cardStart, nextCard > cardStart ? nextCard : undefined);

  const qBodyMatch = card.match(/<div class="q-body">([\s\S]*?)<div class="options">/);
  const stemHtml = qBodyMatch ? qBodyMatch[1] : '';

  const imgList = Array.isArray(currentQ.images) ? [...currentQ.images] : [];
  const collectImgs = !currentQ.q_text?.includes('Match') ? null : imgList;

  const stemRes = convertHtmlFragment(stemHtml, { inlineOnly: false, imageCollector: collectImgs });
  // Collect any stem images into images array if not already present (preserving existing images)
  for (const m of stemHtml.matchAll(/data-orsrc="([^"]+)"|src="([^"]+)"/gi)) {
    const u = m[1] || m[2];
    if (u && /examgoal|cdn/i.test(u) && !imgList.includes(u)) imgList.push(u);
  }

  // Options
  const optRegionMatch = card.match(/<div class="options">([\s\S]*?)<div class="when-unanswered/);
  const nextOptions = Array.isArray(currentQ.options) ? currentQ.options.map(o => ({ ...o })) : [];
  const optErrors = [];
  if (optRegionMatch && nextOptions.length > 0) {
    const optDivs = [...optRegionMatch[1].matchAll(/<div class="option"[^>]*data-option="(\d+)"[^>]*>([\s\S]*?)<span class="option-tag"/gi)];
    for (const om of optDivs) {
      const idx = parseInt(om[1], 10);
      if (idx < 0 || idx >= nextOptions.length) continue;
      const contentMatch = om[2].match(/<div class="option-content question">([\s\S]*?)<\/div>/i);
      if (!contentMatch) continue;
      const optHtml = contentMatch[1];
      const optRes = convertHtmlFragment(optHtml, { inlineOnly: true });
      optErrors.push(...optRes.errors);
      const optImgM = optHtml.match(/data-orsrc="([^"]+)"|src="([^"]+)"/i);
      const optImg = optImgM ? optImgM[1] || optImgM[2] : null;
      if (optImg && !nextOptions[idx].image) nextOptions[idx].image = optImg;
      if (optRes.text) {
        nextOptions[idx].text = optRes.text;
      } else if (nextOptions[idx].image) {
        nextOptions[idx].text = '';
      }
    }
  }

  // Explanation
  let nextExplanation = currentQ.explanation || '';
  const expErrors = [];
  const expStart = card.indexOf('<div class="when-answered q-result">');
  if (expStart !== -1) {
    const expSection = card.slice(expStart);
    const expProseM = expSection.match(/<div class="question q-prose">([\s\S]*?)<\/div>\s*<\/section>/i);
    if (expProseM) {
      const expRes = convertHtmlFragment(expProseM[1], { inlineOnly: false });
      expErrors.push(...expRes.errors);
      if (expRes.text && expRes.text.length >= 2) {
        nextExplanation = expRes.text;
      }
    }
  }

  return {
    q_text: stemRes.text || currentQ.q_text,
    options: nextOptions,
    explanation: nextExplanation,
    images: imgList,
    errors: [...stemRes.errors, ...optErrors, ...expErrors]
  };
}

async function runPool(items, concurrency, fn) {
  let idx = 0;
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (idx < items.length) {
      const i = idx++;
      await fn(items[i], i);
    }
  });
  await Promise.all(workers);
}

async function main() {
  const args = new Set(process.argv.slice(2));
  const dry = args.has('--dry');
  const sampleMode = args.has('--sample');
  const retryAffected = args.has('--retry-affected');
  const bankRaw = JSON.parse(fs.readFileSync(QB_PATH, 'utf8'));
  const questions = bankRaw.questions || [];

  let targets = questions;
  if (sampleMode) {
    const sampleIds = [
      'einzwhfkdptoha82',
      'cco25jqa4zicuw9p',
      'kwvadmy726e1nh7b',
      'ldxpa8fp0wmoadbd',
      'mzds6xuvonf0un63',
      'ypxtw6bgkb8xgvqs',
      '9muu2esmvdvs07kq',
      'asv3s4se66mf7ucs',
      'cves2ysmmzmmmbmb',
      'murxosgapirprdla',
      'nmrmjrhbkwjjn8eo',
      'frwou8ce6qrvmwpn',
      'emgsnyqczmhcoxmw'
    ];
    targets = questions.filter(q => sampleIds.some(id => q.id.includes(id)));
  } else if (retryAffected) {
    let reportIds = new Set();
    if (fs.existsSync(REPORT_PATH)) {
      try {
        const rep = JSON.parse(fs.readFileSync(REPORT_PATH, 'utf8'));
        (rep.katexFails || []).forEach(f => reportIds.add(f.id));
      } catch {}
    }
    const suspectRe = /[\uE150-\uE15F\u0338ıȷ⟷⇉]|\\(?:hat|tilde|vec|bar|overline)(?![{\\a-zA-Z])|\^\{\\rightarrow\}|\b[SAB]=\{|\}\}/;
    targets = questions.filter(q => {
      if (reportIds.has(q.id)) return true;
      const blob = [q.q_text, ...(q.options || []).map(o => o?.text || ''), q.explanation].join('\n');
      return suspectRe.test(blob);
    });
  }

  let fetched = 0;
  let updated = 0;
  let failed = 0;
  const katexFails = [];

  console.log(`Starting repair on ${targets.length} question(s) [dry=${dry}]...`);
  const t0 = Date.now();

  await runPool(targets, 14, async (q) => {
    if (!q.url) return;
    let html = null;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const res = await fetch(q.url);
        if (res.ok) {
          html = await res.text();
          break;
        }
      } catch {}
      await new Promise(r => setTimeout(r, 300 * (attempt + 1)));
    }
    if (!html) {
      failed++;
      return;
    }
    fetched++;
    const extracted = extractQuestionFromHtml(html, q);
    if (!extracted) {
      failed++;
      return;
    }
    if (extracted.errors.length > 0) {
      katexFails.push({ id: q.id, errors: extracted.errors });
    }
    if (sampleMode) {
      console.log(`\n=== ${q.id} ===`);
      console.log('STEM:', extracted.q_text);
      console.log('OPTS:', JSON.stringify(extracted.options));
      console.log('EXP:', (extracted.explanation || '').slice(0, 350));
      if (extracted.errors.length) console.log('KATEX ERRORS:', extracted.errors);
    }
    if (!dry) {
      q.q_text = extracted.q_text;
      q.options = extracted.options;
      q.explanation = extracted.explanation;
      if (extracted.images.length > (q.images || []).length) q.images = extracted.images;
      updated++;
    }
    if (fetched % 250 === 0) {
      console.log(`Progress: ${fetched}/${targets.length} fetched (${Math.round((Date.now() - t0) / 1000)}s), katexFails=${katexFails.length}`);
    }
  });

  console.log(`\nDone in ${Math.round((Date.now() - t0) / 1000)}s: fetched=${fetched}/${targets.length}, updated=${updated}, failedFetch=${failed}, katexFailQs=${katexFails.length}`);
  console.log('Unknown glyphs count:', unknownGlyphs.size);
  if (unknownGlyphs.size > 0) {
    console.log('Unknown glyphs:', [...unknownGlyphs].slice(0, 40));
  }
  if (katexFails.length > 0 && !sampleMode) {
    console.log('Sample KaTeX fails:', katexFails.slice(0, 10));
  }

  if (!dry) {
    bankRaw.summary = {
      ...(bankRaw.summary || {}),
      math_repaired_at: new Date().toISOString(),
      math_repaired_count: updated
    };
    fs.writeFileSync(QB_PATH, JSON.stringify(bankRaw, null, 2));
    fs.writeFileSync(REPORT_PATH, JSON.stringify({
      fetched,
      updated,
      failed,
      katexFailCount: katexFails.length,
      katexFails: katexFails.slice(0, 50),
      unknownGlyphs: [...unknownGlyphs]
    }, null, 2));
  }
}

if (require.main === module) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}

module.exports = {
  convertHtmlFragment,
  runPool,
  unknownGlyphs
};
