import { useState } from 'react';
import * as mistakes from '../engine/mistakes';
import type { MistakeItem } from '../shared/schemas';

/** The fixed correction format: mistake → correction, then the rule. */
export function Correction({ wrong, right, rule, ruleHi, hindi }: { wrong: string; right: string; rule: string; ruleHi?: string; hindi: boolean }) {
  return (
    <>
      <p>
        <span aria-hidden="true">✏️ </span>
        {wrong && <><del className="font-semibold text-pen decoration-2">{wrong}</del>{right && <span aria-label="should be"> → </span>}</>}
        {right && <ins className="font-semibold text-leaf no-underline">{right}</ins>}
      </p>
      {rule && <p className="mt-1"><span aria-hidden="true">💡 </span>{rule}</p>}
      {hindi && ruleHi && <p lang="hi" className="ml-7 text-soft">{ruleHi}</p>}
    </>
  );
}

export function MistakeList({ items, hindi }: { items: (MistakeItem & { line?: number })[]; hindi: boolean }) {
  const [ignored, setIgnored] = useState<MistakeItem[]>([]);
  const [error, setError] = useState('');
  const left = items.filter((m) => !ignored.includes(m));
  if (!left.length && !error) return null;
  return (
    <ul className="rows">
      {left.map((m, i) => (
        <li key={i} className="py-3">
          {m.line && <p className="text-sm text-soft">Line {m.line}</p>}
          <Correction wrong={m.wrong} right={m.suggestions.join(' / ')} rule={m.rule} hindi={hindi} {...(m.rule_hi && { ruleHi: m.rule_hi })} />
          {m.lt_rule_id && (
            <button className="btn-text text-sm text-soft" onClick={async () => {
              const r = await mistakes.ignore(m);
              if (r.ok) setIgnored([...ignored, m]); else setError(r.error.message);
            }}>Ignore this</button>
          )}
        </li>
      ))}
      {error && <li className="py-3 text-pen">{error}</li>}
    </ul>
  );
}
