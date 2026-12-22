import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useSettings } from '../components/hooks';
import { Correction } from '../components/Mistakes';
import { QuestionCard } from '../components/QuestionCard';
import { Empty, Loading, Note, Page } from '../components/ui';
import { db } from '../db/db';
import * as mistakes from '../engine/mistakes';
import { ruleQuestions } from '../engine/questions';
import * as rules from '../engine/rules';
import { dayOf, showDay } from '../shared/dates';

const times = (n: number) => (n === 1 ? 'once' : `${n} times`);
/** LanguageTool rules without a lesson of ours show their own message. */
const nameOf = (title: string | undefined, note: string) => title ?? (note || 'Grammar note');

export function MistakesScreen() {
  const data = useLiveQuery(async () => ({ list: await mistakes.summary(), rules: await rules.list() }), []);
  if (!data) return <Loading />;
  return (
    <Page title="My mistakes">
      <Link to="/mistakes/add" className="btn mb-5">Add a correction</Link>
      {data.list.length ? (
        <ul className="card rows px-4">
          {data.list.map(({ rule_id, count, last }) => (
            <li key={rule_id}>
              <Link to={`/mistakes/${encodeURIComponent(rule_id)}`} className="flex min-h-16 items-center justify-between gap-4 py-3">
                <span>
                  <span className="block text-lg leading-snug font-semibold">{nameOf(data.rules.find((r) => r.rule_id === rule_id)?.title, last.note)}</span>
                  <span className="text-soft"><del>{last.wrong_text.slice(0, 40)}</del>{last.correct_text && ` → ${last.correct_text.slice(0, 40)}`}</span>
                </span>
                <span className="shrink-0 text-pen">{times(count)}</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : <Empty text="No mistakes yet. When a check finds one, its rule and practice questions will be here." />}
    </Page>
  );
}

export function RuleScreen() {
  const { id = '' } = useParams();
  const settings = useSettings();
  const [round, setRound] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const data = useLiveQuery(async () => ({
    rule: await rules.get(id), log: (await db.mistakes.where('rule_id').equals(id).sortBy('created_at')).reverse(),
  }), [id]);
  if (!data || !settings) return <Loading />;
  const { rule, log } = data;
  if (!rule && !log.length) return <Page title="Rule" back="/mistakes"><Empty text="This rule was not found." to="/mistakes" action="See my mistakes" /></Page>;
  const questions = ruleQuestions(id, rule, log, `practice${round}`).slice(0, 3);
  const all = questions.length > 0 && questions.every((q) => answers[q.id] !== undefined);
  return (
    <Page title={rule?.title ?? 'Grammar note'} back="/mistakes">
      <p className="text-xl">{rule?.explanation_en ?? log[0]!.note}</p>
      {settings.hindi_support && rule?.explanation_hi && <p lang="hi" className="mt-1 text-lg text-soft">{rule.explanation_hi}</p>}
      {rule?.example && <p className="card mt-4 px-4 py-3 font-verse text-xl">{rule.example}</p>}
      {questions.length > 0 && (
        <section className="mt-9">
          <h2 className="mb-4 text-2xl font-bold">Practice</h2>
          <div className="grid gap-9">
            {questions.map((q) => <QuestionCard key={`${round}${q.id}`} q={q} reveal {...(answers[q.id] !== undefined && { given: answers[q.id]! })} onAnswer={(a) => setAnswers({ ...answers, [q.id]: a })} />)}
          </div>
          {all && (
            <div className="mt-6 grid gap-3">
              <Note tone={questions.every((q) => answers[q.id] === q.answer) ? 'good' : 'plain'}>{questions.filter((q) => answers[q.id] === q.answer).length} of {questions.length} right</Note>
              <button className="btn-line" onClick={() => { setAnswers({}); setRound(round + 1); }}>Practise again</button>
            </div>
          )}
        </section>
      )}
      {log.length > 0 && (
        <section className="mt-9">
          <h2 className="mb-2 text-2xl font-bold">Your mistakes</h2>
          <ul className="card rows px-4">
            {log.slice(0, 20).map((m) => (
              <li key={m.id} className="py-3">
                <Correction wrong={m.wrong_text} right={m.correct_text} rule="" hindi={false} />
                <p className="text-sm text-soft">{showDay(dayOf(new Date(m.created_at), settings.timezone))}{m.source === 'manual' && ' · added by you'}{m.source === 'manual' && m.note && ` · ${m.note}`}</p>
              </li>
            ))}
          </ul>
        </section>
      )}
    </Page>
  );
}

export function AddCorrectionScreen() {
  const list = useLiveQuery(() => rules.list(), []);
  const navigate = useNavigate();
  const [f, setF] = useState({ wrong: '', right: '', rule: '', note: '', title: '', explain: '' });
  const [error, setError] = useState('');
  if (!list) return <Loading />;
  const bind = (key: keyof typeof f) => ({ value: f[key], onChange: (e: { target: { value: string } }) => setF({ ...f, [key]: e.target.value }) });
  return (
    <Page title="Add a correction" back="/mistakes">
      <p className="mb-5 text-soft">Did a teacher, a book or a chat correct you? Save it here, so you can practise it.</p>
      <form className="grid gap-5" onSubmit={async (e) => {
        e.preventDefault();
        let rule_id = f.rule;
        if (rule_id === 'new') {
          const made = await rules.create({ title: f.title, explanation_en: f.explain, example: `${f.wrong.trim()} → ${f.right.trim()}` });
          if (!made.ok) return setError(made.error.message);
          rule_id = made.value.rule_id;
        }
        const r = await mistakes.add({ wrong_text: f.wrong, correct_text: f.right, rule_id, note: f.note });
        if (r.ok) void navigate('/mistakes'); else setError(r.error.message);
      }}>
        <label className="grid gap-1.5 font-semibold">What I wrote<textarea required rows={2} maxLength={500} className="field font-normal" {...bind('wrong')} /></label>
        <label className="grid gap-1.5 font-semibold">Correct version<textarea required rows={2} maxLength={500} className="field font-normal" {...bind('right')} /></label>
        <label className="grid gap-1.5 font-semibold">Rule
          <select required className="field font-normal" {...bind('rule')}>
            <option value="" disabled>Choose a rule</option>
            {list.map((r) => <option key={r.rule_id} value={r.rule_id}>{r.title}</option>)}
            <option value="new">Make a new rule…</option>
          </select>
        </label>
        {f.rule === 'new' && (
          <>
            <label className="grid gap-1.5 font-semibold">Name of the new rule<input required maxLength={80} className="field font-normal" {...bind('title')} /></label>
            <label className="grid gap-1.5 font-semibold">The rule in one short sentence<input required maxLength={300} className="field font-normal" {...bind('explain')} /></label>
          </>
        )}
        <label className="grid gap-1.5 font-semibold">Note (optional)<input maxLength={300} className="field font-normal" {...bind('note')} /></label>
        {error && <Note tone="bad">{error}</Note>}
        <button className="btn">Save</button>
      </form>
    </Page>
  );
}
