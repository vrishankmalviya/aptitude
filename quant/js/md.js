/* The small part of Markdown the lessons use, turned into HTML. */
export const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export function inline(src) {
  const code = []; let s = src.replace(/`` (.+?) ``|`([^`]+)`/g, (_, a, b) => `\u0001${code.push(esc((a ?? b).replace(/\\\|/g, '|'))) - 1}\u0001`);
  s = esc(s).replace(/\\\|/g, '|').replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+|#[^)\s]+)\)/g, (_, t, u) => `<a href="${u}"${u[0] === '#' ? '' : ' target="_blank" rel="noopener"'}>${t}</a>`).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/(^|[\s(])\*([^\s*][^*]*?)\*(?=[\s).,;:!?]|$)/g, '$1<em>$2</em>');
  return s.replace(/\u0001(\d+)\u0001/g, (_, i) => `<code>${code[i]}</code>`);
}
const cells = (l) => l.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map((c) => inline(c.trim()));
export function md(src) {
  const L = src.split('\n'), out = []; let i = 0; const special = /^(#{2,4} |[-*] |\d+\. |> |\||\s*$)/;
  const list = (indent) => {
    const kind = /^\s*\d+\. /.test(L[i]) ? 'ol' : 'ul', from = kind === 'ol' ? Number(/\d+/.exec(L[i])[0]) : 1; let html = `<${kind}${from > 1 ? ` start="${from}"` : ''}>`;
    while (i < L.length) {
      const m = /^(\s*)([-*]|\d+\.) (.*)$/.exec(L[i]); if (!m || m[1].length < indent) break; let body = m[3]; i++; let inner = '';
      while (i < L.length && L[i].trim() && (/^(\s*)/.exec(L[i])[1].length > indent)) { if (/^\s*([-*]|\d+\.) /.test(L[i])) inner += list(/^(\s*)/.exec(L[i])[1].length); else body += ` ${L[i++].trim()}`; }
      html += `<li>${inline(body)}${inner}</li>`; if (!L[i]?.trim() && new RegExp(`^\\s{${indent}}([-*]|\\d+\\.) `).test(L[i + 1] || '')) i++;
    }
    return `${html}</${kind}>`;
  };
  while (i < L.length) {
    const l = L[i]; let m;
    if (!l.trim()) { i++; continue; }
    if ((m = /^(#{2,4}) (.*)$/.exec(l))) { out.push(`<h${m[1].length}>${inline(m[2])}</h${m[1].length}>`); i++; continue; }
    if (/^([-*]|\d+\.) /.test(l)) { out.push(list(0)); continue; }
    if (l.startsWith('> ')) { const q = []; while (i < L.length && L[i].startsWith('>')) q.push(L[i++].replace(/^> ?/, '')); out.push(`<aside class="aside">${md(q.join('\n'))}</aside>`); continue; }
    if (l.startsWith('|')) { const rows = []; while (i < L.length && L[i].startsWith('|')) rows.push(L[i++]); const head = cells(rows[0]); out.push(`<div class="scroll"><table class="grid"><thead><tr>${head.map((c) => `<th>${c}</th>`).join('')}</tr></thead><tbody>${rows.slice(/^\|[\s:|-]+\|?$/.test(rows[1] || '') ? 2 : 1).map((r) => `<tr>${cells(r).map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`); continue; }
    const p = [l]; i++; while (i < L.length && !special.test(L[i])) p.push(L[i++]); out.push(`<p>${inline(p.join(' '))}</p>`);
  }
  return out.join('\n');
}
