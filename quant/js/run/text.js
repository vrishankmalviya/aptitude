/* Results as plain text: what "out" blocks in the lessons hold, and what "trace" answers are compared with. */
import { shown } from './compare.js';

export function errorText(e, lang) {
  if (lang === 'tsql') return `Msg ${e.number}, Level ${e.severity ?? 16}, State ${e.state ?? 1}${e.proc ? `, Procedure ${e.proc}` : ''}, Line ${e.line}\n${e.message}`;
  if (lang === 'sql') return `ERROR: ${e.message}${e.detail ? `\nDETAIL: ${e.detail}` : ''}${e.hint ? `\nHINT: ${e.hint}` : ''}`;
  return e.text || e.message;
}
export function toText(out, lang) {
  let s = ''; const line = (t) => { if (s && !s.endsWith('\n')) s += '\n'; s += `${t}\n`; };
  for (const x of out) {
    if (x.type === 'text' || x.type === 'err') s += x.text;
    else if (x.type === 'rows') { line(`| ${x.columns.map((c) => c || '(no name)').join(' | ')} |`); for (const r of x.rows) line(`| ${r.map((v) => shown(v).replace(/\|/g, '¦').replace(/\n/g, '⏎')).join(' | ')} |`); if (!x.rows.length) line('(no rows)'); }
    else if (x.type === 'error') line(errorText(x, lang)); else if (x.type === 'chart') line(JSON.stringify(x));
    else if (x.type === 'count' && lang === 'tsql' && /^\(\d+ rows? affected\)$/.test(x.text)) continue; else line(x.text);
  }
  return s.replace(/[ \t]+$/gm, '').trimEnd();
}
