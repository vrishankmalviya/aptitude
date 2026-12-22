import type { ReactNode } from 'react';
import type { PoemCheck } from '../shared/schemas';
import { MistakeList } from './Mistakes';

function Row({ title, children }: { title: string; children: ReactNode }) {
  return <div className="py-3"><h3 className="font-semibold">{title}</h3><div>{children}</div></div>;
}

/** What the check measured. It never says if the poem is good. */
export function PoemResult({ check: c, short, hindi = false }: { check: PoemCheck; short?: boolean; hindi?: boolean }) {
  const odd = new Set(c.long_or_short_lines);
  return (
    <div className="rows">
      <Row title="Rhyme scheme"><span className="font-verse text-2xl tracking-widest break-all">{c.rhyme_scheme}</span></Row>
      <Row title="Syllables in each line">
        <p className="flex flex-wrap gap-x-3">{c.lines.map((l) => <span key={l.line} className={odd.has(l.line) ? 'font-semibold text-pen' : ''}>{l.syllables}</span>)}</p>
        {odd.size > 0 && <p className="text-soft">{odd.size === 1 ? 'Line' : 'Lines'} {[...odd].join(', ')}: much longer or shorter than the rest.</p>}
      </Row>
      <Row title="Weak words">
        {c.weak_words.length ? <ul>{c.weak_words.map((w, i) => <li key={i}>Line {w.line}: <span className="font-semibold text-pen">{w.word}</span>{w.options.length > 0 && <> · try {w.options.join(', ')}</>}</li>)}</ul> : <span className="text-soft">None</span>}
      </Row>
      {c.repeated_words.length > 0 && <Row title="Used 3 times or more">{c.repeated_words.join(', ')}</Row>}
      <Row title={`Your words used: ${c.learned_words_used.length}`}>{c.learned_words_used.join(', ') || <span className="text-soft">Try one from My words.</span>}</Row>
      <Row title="Grammar and spelling">
        {!c.grammar_checked ? <span className="text-soft">Grammar not checked: try again later.</span>
          : !c.grammar.length ? <span className="text-soft">No mistakes found</span>
          : short ? `${c.grammar.length} found` : <MistakeList items={c.grammar} hindi={hindi} />}
      </Row>
    </div>
  );
}
