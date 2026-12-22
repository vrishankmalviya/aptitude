/* Turns T-SQL text into tokens and splits it into batches at GO. */

export class TsqlError extends Error {
  constructor(number, message, { line = 0, severity = 16, state = 1, abort = false } = {}) {
    super(message);
    Object.assign(this, { name: 'TsqlError', number, line, severity, state, abort });
  }
}

const ID_START = /[A-Za-z_#\u00aa-\uffff]/, ID = /[\w@$#\u00aa-\uffff]/;
const OPS = ['<>', '!=', '<=', '>=', '!<', '!>', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '||', '::'];

export function lex(src) {
  const out = [];
  let i = 0, line = 1;
  const fail = (msg, number = 102) => { throw new TsqlError(number, msg, { line, severity: 15, abort: true }); };
  const push = (t, v, from, at = line) => out.push({ t, v, up: t === 'id' ? v.toUpperCase() : '', line: at, pos: from, end: i });
  while (i < src.length) {
    const c = src[i], from = i;
    if (c === '\n') { line++; i++; continue; }
    if (/\s/.test(c)) { i++; continue; }
    if (c === '-' && src[i + 1] === '-') { while (i < src.length && src[i] !== '\n') i++; continue; }
    if (c === '/' && src[i + 1] === '*') {
      const at = line; let depth = 1; i += 2;
      while (i < src.length && depth) {
        if (src[i] === '/' && src[i + 1] === '*') { depth++; i += 2; }
        else if (src[i] === '*' && src[i + 1] === '/') { depth--; i += 2; }
        else { if (src[i] === '\n') line++; i++; }
      }
      if (depth) { line = at; fail("Missing end comment mark '*/'.", 113); }
      continue;
    }
    if (c === "'" || ((c === 'N' || c === 'n') && src[i + 1] === "'")) {
      const at = line; let v = ''; i += c === "'" ? 1 : 2;
      for (;;) {
        if (i >= src.length) { line = at; fail(`Unclosed quotation mark after the character string '${v.slice(0, 40)}'.`, 105); }
        if (src[i] === "'") { if (src[i + 1] === "'") { v += "'"; i += 2; continue; } i++; break; }
        if (src[i] === '\n') line++;
        v += src[i++];
      }
      push('str', v, from, at);
      continue;
    }
    if (c === '[' || c === '"') {
      const close = c === '[' ? ']' : '"'; let v = ''; i++;
      for (;;) {
        if (i >= src.length) fail(`Unclosed quotation mark after the character string '${v.slice(0, 40)}'.`, 105);
        if (src[i] === close) { if (src[i + 1] === close) { v += close; i += 2; continue; } i++; break; }
        v += src[i++];
      }
      push('qid', v, from);
      continue;
    }
    if (c === '@') {
      i++; while (i < src.length && ID.test(src[i])) i++;
      push('var', src.slice(from, i), from);
      continue;
    }
    if (/\d/.test(c) || (c === '.' && /\d/.test(src[i + 1] || ''))) {
      if (c === '0' && /[xX]/.test(src[i + 1] || '')) { i += 2; while (/[0-9a-fA-F]/.test(src[i] || '')) i++; push('hex', src.slice(from, i), from); continue; }
      while (/\d/.test(src[i] || '')) i++;
      if (src[i] === '.') { i++; while (/\d/.test(src[i] || '')) i++; }
      if (/[eE]/.test(src[i] || '') && /[\d+-]/.test(src[i + 1] || '')) { i += 2; while (/\d/.test(src[i] || '')) i++; }
      push('num', src.slice(from, i), from);
      continue;
    }
    if (c === '$' && /\d/.test(src[i + 1] || '')) { i++; while (/[\d.,]/.test(src[i] || '')) i++; push('num', src.slice(from + 1, i).replace(/,/g, ''), from); continue; }
    if (ID_START.test(c) || c === '$') { while (i < src.length && ID.test(src[i])) i++; if (i === from) i++; push('id', src.slice(from, i), from); continue; }
    const two = src.slice(i, i + 2);
    if (OPS.includes(two)) { i += 2; push('op', two === '!=' ? '<>' : two, from); continue; }
    if ('+-*/%=<>(),.;&|^~:?!'.includes(c)) { i++; push('op', c, from); continue; }
    fail(`Incorrect syntax near '${c}'.`);
  }
  push('eof', '', i);
  return out;
}

/* A line that holds only GO (or GO 5) ends a batch. */
export function batches(src) {
  const toks = lex(src), list = [];
  let cur = [];
  const flush = (times = 1) => { if (cur.length) { const end = cur.at(-1); list.push({ toks: [...cur, { t: 'eof', v: '', up: '', line: end.line, pos: end.end, end: end.end }], times }); } cur = []; };
  for (let k = 0; k < toks.length; k++) {
    const a = toks[k], n = toks[k + 1], n2 = toks[k + 2];
    if (a.t === 'eof') break;
    const first = !k || toks[k - 1].line < a.line;
    if (first && a.up === 'GO' && (n.t === 'eof' || n.line > a.line)) { flush(); continue; }
    if (first && a.up === 'GO' && n.t === 'num' && (n2.t === 'eof' || n2.line > a.line)) { flush(Number(n.v)); k++; continue; }
    cur.push(a);
  }
  flush();
  return list;
}
