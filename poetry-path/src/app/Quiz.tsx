import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { useSettings, useToday } from '../components/hooks';
import { QuestionCard } from '../components/QuestionCard';
import { Empty, Loading, Note, Page, Steps } from '../components/ui';
import { db } from '../db/db';
import { wordQuestion, wordTypes } from '../engine/questions';
import * as quizEngine from '../engine/quiz';
import * as reviews from '../engine/reviews';
import { weekStart } from '../shared/dates';
import type { Question, Quiz, Word } from '../shared/schemas';
import { isSpeechSupported } from '../services/speech';

export function ReviewScreen() {
  const today = useToday(), settings = useSettings();
  const [list, setList] = useState<{ q: Question; word: Word }[]>();
  // Make the questions once, so an answer does not change the list on screen.
  useEffect(() => {
    if (!today || !settings || list) return;
    void db.words.toArray().then((all) => {
      const types = wordTypes(isSpeechSupported());
      const done = today.set?.reviewed_ids.length ?? 0;
      setList(today.reviewsLeft.map((word, i) => ({ word, q: wordQuestion(word, types[(i + done) % types.length]!, all, today.day, settings.hindi_support) })));
    });
  }, [today, settings, list]);
  if (!list || !settings) return <Loading />;
  if (!list.length) return <Page title="Review" back="/today"><Empty text="No words to review now. Words come back 1, 3, 7, 14 and 30 days after you learn them." to="/today" action="Go to Today" /></Page>;
  return <ReviewRun list={list} hindi={settings.hindi_support} />;
}

function ReviewRun({ list, hindi }: { list: { q: Question; word: Word }[]; hindi: boolean }) {
  const [at, setAt] = useState(0);
  const [given, setGiven] = useState<string>();
  const [right, setRight] = useState(0);
  const [error, setError] = useState('');
  const navigate = useNavigate();
  const item = list[at];
  if (!item) {
    return (
      <Page title="Review done" back="/today">
        <p className="font-verse text-5xl">{right} of {list.length}</p>
        <p className="mt-2 text-lg text-soft">{right === list.length ? 'Every word was right. They will come back later.' : 'The words you missed will come back sooner.'}</p>
        <button className="btn mt-6" onClick={() => void navigate('/today')}>Go on</button>
      </Page>
    );
  }
  const ok = given === item.q.answer;
  return (
    <Page title="Review" back="/today">
      <Steps at={at} of={list.length} />
      <QuestionCard q={item.q} reveal {...(given !== undefined && { given })} onAnswer={async (a) => {
        setGiven(a);
        const r = await reviews.answer(item.word.id, a === item.q.answer);
        if (!r.ok) return setError(r.error.message);
        if (a === item.q.answer) setRight(right + 1);
      }} />
      {given !== undefined && (
        <div className="mt-5 grid gap-4">
          <Note tone={ok ? 'good' : 'bad'}><strong>{ok ? 'Right' : 'Not this time'}</strong></Note>
          <p><strong className="font-verse text-2xl font-normal">{item.word.word}</strong> {hindi && <span lang="hi">· {item.word.meaning_hi} </span>}· {item.word.meaning_en}<br /><span className="text-soft">{item.word.example}</span></p>
          {error && <Note tone="bad">{error}</Note>}
          <button className="btn" autoFocus onClick={() => { setAt(at + 1); setGiven(undefined); }}>{at + 1 < list.length ? 'Next' : 'See result'}</button>
        </div>
      )}
    </Page>
  );
}

export function QuizScreen() {
  const today = useToday();
  const [quiz, setQuiz] = useState<Quiz>();
  const [error, setError] = useState('');
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [at, setAt] = useState(0);
  const isQuizDay = today?.set?.kind === 'quiz';
  const day = today?.day;
  useEffect(() => {
    if (!isQuizDay || !day) return;
    void quizEngine.getWeekly(weekStart(day), { canListen: isSpeechSupported() }).then((r) => (r.ok ? setQuiz(r.value) : setError(r.error.message)));
  }, [isQuizDay, day]);
  if (!today) return <Loading />;
  if (!isQuizDay) return <Page title="Weekly quiz" back="/today"><Empty text="The quiz opens on Sunday." to="/today" action="Go to Today" /></Page>;
  if (!quiz) return error ? <Page title="Weekly quiz" back="/today"><Note tone="bad">{error}</Note></Page> : <Loading />;
  if (quiz.completed_at) return <QuizResult quiz={quiz} />;
  const q = quiz.questions_json[at]!, given = answers[q.id], last = at + 1 === quiz.questions_json.length;
  return (
    <Page title="Weekly quiz" back="/today">
      <Steps at={at} of={quiz.questions_json.length} />
      <QuestionCard q={q} {...(given !== undefined && { given })} onAnswer={(a) => setAnswers({ ...answers, [q.id]: a })} />
      {error && <div className="mt-4"><Note tone="bad">{error}</Note></div>}
      <div className="mt-6 flex gap-3">
        {at > 0 && <button className="btn-line" onClick={() => setAt(at - 1)}>Back</button>}
        <button className="btn flex-1" disabled={given === undefined} onClick={async () => {
          if (!last) return setAt(at + 1);
          const r = await quizEngine.submit(quiz.id, answers);
          if (r.ok) setQuiz(r.value); else setError(r.error.message);
        }}>{last ? 'See my score' : 'Next'}</button>
      </div>
    </Page>
  );
}

function QuizResult({ quiz }: { quiz: Quiz }) {
  const missed = quiz.questions_json.filter((q) => q.given !== q.answer);
  const good = (quiz.score ?? 0) / quiz.total >= 0.8;
  return (
    <Page title="Quiz result" back="/today">
      <p className="font-verse text-6xl">{quiz.score} of {quiz.total}</p>
      <p className="mt-2 text-lg text-soft">{!missed.length ? 'Every answer was right.' : `${good ? 'Good work.' : 'Aim for 15 or more next week.'} The words you missed come back tomorrow.`}</p>
      {missed.length > 0 && (
        <>
          <h2 className="mt-8 mb-2 text-xl font-bold">What you missed</h2>
          <ul className="card rows px-4">
            {missed.map((q) => (
              <li key={q.id} className="py-3">
                <p className="text-soft">{q.type === 'listen' ? 'You heard this word' : q.prompt}</p>
                <p><del className="text-pen">{q.given}</del> → <ins className="font-semibold text-leaf no-underline">{q.answer}</ins></p>
              </li>
            ))}
          </ul>
        </>
      )}
    </Page>
  );
}
