/* Colours for what a terminal shows, the way git itself uses them, and for scripts in the lessons. Gives back HTML. */
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'), on = (k, s) => `<span class="t-${k}">${esc(s)}</span>`;
/* The output of one command. */
export function paint(text) {
  let at = ''; const line = (l) => {
    if (/^diff --(git|cc|combined) /.test(l) || (at === 'head' && /^(index |--- |\+\+\+ |new file|deleted file|old mode|new mode|similarity|rename |copy |Binary )/.test(l))) { at = 'head'; return on('head', l); }
    if (/^@@+ .* @@+/.test(l)) { at = l.startsWith('@@@') ? 'both' : 'hunk'; const m = /^(@@+ .*? @@+)(.*)$/.exec(l); return on('at', m[1]) + esc(m[2]); }
    if (at === 'hunk' || at === 'both') { const mark = at === 'both' ? l.slice(0, 2) : l[0]; if (mark?.includes('+')) return on('add', l); if (mark?.includes('-')) return on('del', l); if (/^[ \\]/.test(l)) return esc(l); at = ''; }
    if (/^(Changes to be committed|Staged)/.test(l)) at = 'staged'; else if (/^(Changes not staged|Untracked files|Unmerged paths|Ignored files)/.test(l)) at = 'loose'; else if ((at === 'staged' || at === 'loose') && l.startsWith('\t')) return on(at === 'staged' ? 'add' : 'del', l);
    if (/^(fatal|error|bash|CONFLICT|Aborting|! \[|remote: error)/.test(l) || /^CONFLICT/.test(l)) return on('bad', l); if (/^(hint|warning):/.test(l)) return on('dim', l); if (/^(<{7}|={7}|>{7}|\|{7})( |$)/.test(l)) return on('at', l);
    let m = /^([*|\\/_ .-]*)(commit )([0-9a-f]{7,40})(.*)$/.exec(l); if (m) return `${esc(m[1])}${on('sha', m[2] + m[3])}${esc(m[4])}`;
    m = /^([*|\\/_ ]*)(\^?[0-9a-f]{7,40})(?= )( \([^)]*\))?(.*)$/.exec(l); if (m && (/\d/.test(m[2]) || m[2].length > 8)) return `${esc(m[1])}${on('sha', m[2])}${/HEAD|tag: |origin\/|^ \([\w./-]+(, [\w./-]+)*\)$/.test(m[3] || '') ? on('ref', m[3]) : esc(m[3] || '')}${esc(m[4])}`; return esc(l);
  }; return text.split('\n').map(line).join('\n');
}
/* One command line */
export function command(l) {
  let out = '', first = true; for (const m of l.matchAll(/(\s+)|("(?:[^"\\]|\\.)*"?|'[^']*'?)|(#.*$)|([|;&<>()]+)|((?:[^\s"'|;&<>()\\]|\\.)+)/gm)) {
    const [all, gap, quoted, note, sign, word] = m; if (gap) { out += esc(all); if (/\n/.test(gap)) first = true; continue; } if (note && /(^|\s)$/.test(l.slice(0, m.index))) { out += on('note', all); continue; } if (sign) { out += esc(all); if (/[|;&(]/.test(sign)) first = true; continue; }
    if (quoted) out += on('text', all); else if (word && first && !/=/.test(word)) { out += on('cmd', all); first = word === 'git' ? 'sub' : false; continue; } else if (first === 'sub' && !word?.startsWith('-')) out += on('cmd', all); else out += /^--?[\w-]/.test(all) ? on('opt', all) : esc(all); first = first === 'sub' && word?.startsWith('-') ? 'sub' : false;
  } return out;
}
/* A script as the lessons write it: commands, what was typed in an editor, answers. */
export const script = (text) => text.split('\n').map((l) => { const m = /^ {2}(\|) ?(.*)$/.exec(l); if (m) return `<span class="t-saved">${esc(m[2]) || ' '}</span>`; if (l === '  ---') return '<span class="t-saved t-dim">next editor</span>'; if (l.startsWith('  > ')) return `<span class="t-saved"><b>${esc(l.slice(4))}</b></span>`; return /^#/.test(l) ? `<span class="t-note">${esc(l)}</span>` : `<span class="t-line">${command(l) || ' '}</span>`; }).join('\n');
