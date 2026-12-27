/* Builds vendor/editor.js, the code editor. Run it only to update the editor:
   npm i --no-save esbuild codemirror @codemirror/lang-python @codemirror/lang-sql @codemirror/lang-cpp @codemirror/lang-yaml @replit/codemirror-lang-csharp && node tools/build-editor.mjs */
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const from = process.env.EDITOR_PACKAGES || fileURLToPath(new URL('../', import.meta.url)), esbuild = createRequire(`${from}/x.js`)('esbuild');
const source = `
import { EditorState, Compartment, StateEffect, StateField, RangeSetBuilder } from '@codemirror/state';
import { EditorView, keymap, lineNumbers, drawSelection, highlightActiveLine, highlightActiveLineGutter, Decoration, placeholder } from '@codemirror/view';
import { defaultKeymap, history, historyKeymap, indentWithTab, indentMore, indentLess, undo, redo } from '@codemirror/commands';
import { syntaxHighlighting, HighlightStyle, indentOnInput, bracketMatching, indentUnit } from '@codemirror/language';
import { closeBrackets, closeBracketsKeymap, autocompletion, completionKeymap } from '@codemirror/autocomplete';
import { python } from '@codemirror/lang-python';
import { sql, PostgreSQL, MSSQL } from '@codemirror/lang-sql';
import { cpp } from '@codemirror/lang-cpp';
import { csharp } from '@replit/codemirror-lang-csharp';
import { yamlLanguage } from '@codemirror/lang-yaml';
import { LanguageSupport } from '@codemirror/language';
import { highlightCode, styleTags, tagHighlighter, tags as t } from '@lezer/highlight';

const langs = { py: () => python(), sql: (schema) => sql({ dialect: PostgreSQL, schema, upperCaseKeywords: true }), tsql: (schema) => sql({ dialect: MSSQL, schema, upperCaseKeywords: true, defaultSchema: 'dbo' }), cpp: () => cpp(), cs: () => csharp(), ci: () => new LanguageSupport(yamlLanguage.configure({ props: [styleTags({ 'Key/Literal Key/QuotedLiteral': t.keyword })] })) }; // anything else is plain text
const map = [
  { tag: [t.keyword, t.modifier, t.controlKeyword, t.operatorKeyword, t.definitionKeyword, t.moduleKeyword, t.self], class: 'k' }, { tag: [t.string, t.special(t.string), t.character], class: 's' },
  { tag: [t.number, t.bool, t.null, t.atom], class: 'n' }, { tag: [t.comment, t.lineComment, t.blockComment, t.docString], class: 'c' }, { tag: [t.function(t.variableName), t.function(t.propertyName), t.function(t.definition(t.variableName)), t.standard(t.name)], class: 'f' },
  { tag: [t.typeName, t.className, t.namespace], class: 't' }, { tag: [t.processingInstruction, t.meta], class: 'm' },
];
const classes = tagHighlighter(map.map((m) => ({ ...m, class: 'tok-' + m.class })));
const parsers = {}; const parser = (l) => (parsers[l] ||= langs[l]().language.parser);
export function highlight(code, lang) {
  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;'); if (!langs[lang]) return esc(code); let out = '';
  highlightCode(code, parser(lang).parse(code), classes, (text, cls) => { out += cls ? '<span class="' + cls + '">' + esc(text) + '</span>' : esc(text); }, () => { out += '\\n'; }); return out;
}
const mark = StateEffect.define(), marked = StateField.define({ create: () => Decoration.none, update(v, tr) { v = tr.docChanged ? Decoration.none : v.map(tr.changes); for (const e of tr.effects) if (e.is(mark)) { const b = new RangeSetBuilder(); if (e.value && e.value <= tr.state.doc.lines) { const l = tr.state.doc.line(e.value); b.add(l.from, l.from, Decoration.line({ class: 'cm-bad-line' })); } v = b.finish(); } return v; }, provide: (f) => EditorView.decorations.from(f) });
export function createEditor({ parent, doc = '', lang, schema, label, readOnly = false, onChange = () => {}, onRun = () => {}, onCheck = () => {}, hint = '' }) {
  const language = new Compartment(), locked = new Compartment(), unit = lang === 'cpp' || lang === 'cs' || lang === 'py' ? '    ' : '  ', known = langs[lang];
  const view = new EditorView({ parent, state: EditorState.create({ doc, extensions: [
    lineNumbers(), highlightActiveLineGutter(), history(), drawSelection(), ...(known ? [indentOnInput(), bracketMatching(), closeBrackets()] : [EditorView.lineWrapping]), autocompletion({ activateOnTyping: lang === 'sql' || lang === 'tsql', icons: false }), highlightActiveLine(), marked, indentUnit.of(unit), EditorState.tabSize.of(4),
    syntaxHighlighting(HighlightStyle.define(map.map((m) => ({ ...m, class: 'tok-' + m.class })))), language.of(known ? known(schema) : []), locked.of(EditorState.readOnly.of(readOnly)), placeholder(hint),
    keymap.of([{ key: 'Mod-Enter', run: () => (onRun(), true) }, { key: 'Mod-Shift-Enter', run: () => (onCheck(), true) }, ...closeBracketsKeymap, ...defaultKeymap, ...historyKeymap, ...completionKeymap, indentWithTab]),
    EditorView.updateListener.of((u) => { if (u.docChanged) onChange(u.state.doc.toString()); }), EditorView.contentAttributes.of({ 'aria-label': label || 'Code', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false' }),
  ] }) });
  return {
    view, get value() { return view.state.doc.toString(); }, set value(v) { view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: v } }); }, focus: () => view.focus(), destroy: () => view.destroy(),
    markLine: (n) => { view.dispatch({ effects: mark.of(n || 0) }); if (n && n <= view.state.doc.lines) view.dispatch({ effects: EditorView.scrollIntoView(view.state.doc.line(n).from, { y: 'nearest' }) }); }, lock: (on) => view.dispatch({ effects: locked.reconfigure(EditorState.readOnly.of(on)) }),
    insert: (text, back = 0) => { const r = view.state.selection.main; view.dispatch({ changes: { from: r.from, to: r.to, insert: text }, selection: { anchor: r.from + text.length - back }, userEvent: 'input.type' }); view.focus(); }, indent: () => { indentMore(view); view.focus(); }, dedent: () => { indentLess(view); view.focus(); }, undo: () => { undo(view); view.focus(); }, redo: () => { redo(view); view.focus(); },
  };
}`;
const r = await esbuild.build({ stdin: { contents: source, resolveDir: from, loader: 'js' }, bundle: true, minify: true, format: 'esm', target: 'es2022', outfile: fileURLToPath(new URL('../vendor/editor.js', import.meta.url)), legalComments: 'eof', metafile: true });
console.log('vendor/editor.js', Object.values(r.metafile.outputs)[0].bytes, 'bytes');
