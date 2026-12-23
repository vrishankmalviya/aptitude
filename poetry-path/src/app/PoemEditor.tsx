import { liveQuery } from 'dexie';
import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useDictionary, useSettings } from '../components/hooks';
import { PoemResult } from '../components/PoemResult';
import { Empty, Loading, Note, Page } from '../components/ui';
import { db } from '../db/db';
import type { Dictionary } from '../engine/dictionary';
import * as poems from '../engine/poems';
import * as rhymes from '../engine/rhymes';
import { lineSyllables } from '../engine/syllables';
import { formsOf, tokens } from '../engine/text';
import { CHECKLIST, MAX_POEM } from '../shared/constants';
import type { Poem, Settings, Word } from '../shared/schemas';
import { poemImage, shareFile, shareText } from '../services/files';
import { isSpeechSupported, speak } from '../services/speech';

export function PoemEditorScreen() {
  const { id = '' } = useParams();
  const settings = useSettings();
  // Load the draft once. After that, the text box holds the newest text.
  const [loaded, setLoaded] = useState<{ id: string; poem: Poem | null; mine: Word[] }>();
  useEffect(() => { void Promise.all([db.poems.get(id), poems.myWords()]).then(([poem, mine]) => setLoaded({ id, poem: poem ?? null, mine })); }, [id]);
  if (!loaded || loaded.id !== id || !settings) return <Loading />;
  if (!loaded.poem) return <Page title="Poem" back="/poems"><Empty text="This poem was not found." to="/poems" action="See my poems" /></Page>;
  return <Editor key={id} poem={loaded.poem} mine={loaded.mine} settings={settings} />;
}

function Editor({ poem, mine, settings }: { poem: Poem; mine: Word[]; settings: Settings }) {
  const [text, setText] = useState(poem.draft);
  const [title, setTitle] = useState(poem.title);
  const [rhymeWord, setRhymeWord] = useState('');
  const [checklist, setChecklist] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [sure, setSure] = useState(false);
  const dict = useDictionary();
  const navigate = useNavigate();
  const versions = useLiveQuery(() => poems.versions(poem.id), [poem.id]);
  const latest = versions?.at(-1);

  // Autosave half a second after typing stops, and when leaving.
  const pending = useRef<(() => Promise<void>) | null>(null);
  // What the database holds. A different draft there comes from another device.
  const saved = useRef({ draft: poem.draft, title: poem.title });
  const writing = useRef(0);
  const flush = async () => {
    const run = pending.current;
    pending.current = null;
    writing.current++;
    try { await run?.(); } finally { writing.current--; }
  };
  useEffect(() => {
    if (text === saved.current.draft && title.trim() === saved.current.title) { pending.current = null; return; }
    pending.current = async () => { saved.current = { draft: text, title: title.trim() }; const r = await poems.save(poem.id, text, title.trim()); if (!r.ok) setError(r.error.message); };
    const timer = setTimeout(() => void flush(), 500);
    return () => clearTimeout(timer);
  }, [text, title, poem]);
  useEffect(() => {
    const sub = liveQuery(() => db.poems.get(poem.id)).subscribe((now) => {
      if (!now) return setError('This poem was deleted on another device.');
      // Never replace words the learner is typing now.
      if (pending.current || writing.current || (now.draft === saved.current.draft && now.title === saved.current.title)) return;
      saved.current = { draft: now.draft, title: now.title };
      setText(now.draft);
      setTitle(now.title);
    });
    return () => sub.unsubscribe();
  }, [poem.id]);
  useEffect(() => {
    const hide = () => { if (document.hidden) void flush(); };
    document.addEventListener('visibilitychange', hide);
    return () => { document.removeEventListener('visibilitychange', hide); void flush(); };
  }, []);

  async function check() {
    setBusy(true); setError('');
    await flush();
    const r = await poems.check(poem.id, checklist);
    if (r.ok) requestAnimationFrame(() => document.getElementById('result')?.scrollIntoView({ block: 'start' })); else setError(r.error.message);
    setBusy(false);
  }
  const name = title.trim() || poems.titleOf({ title: '', draft: text });

  return (
    <Page title={name} back="/poems">
      {poem.prompt && <p className="mb-4 text-soft">{poem.prompt}</p>}
      <label className="sr-only" htmlFor="title">Title</label>
      <input id="title" className="field mb-4" placeholder="Title (optional)" maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} />

      <Sheet text={text} setText={setText} dict={dict ?? null} mine={mine} />
      <p className="mt-2 text-sm text-soft">On the right: rhyme letter and syllables. Your learned words are underlined in green.{text.length > MAX_POEM - 200 && ` ${MAX_POEM - text.length} letters left.`}</p>
      {dict === null && <div className="mt-3"><Note tone="bad">Rhymes and syllables could not load. Go online once, then they work offline.</Note></div>}

      <RhymeHelper text={text} dict={dict ?? null} word={rhymeWord} setWord={setRhymeWord} />

      <section className="mt-8">
        <h2 className="text-2xl font-bold">Ask yourself</h2>
        <ul className="mt-2">
          {CHECKLIST.map((c) => (
            <li key={c.id} className="flex items-center gap-3">
              <label className="flex min-h-11 flex-1 items-center gap-3 py-1"><input type="checkbox" className="size-6 shrink-0 accent-btn" checked={!!checklist[c.id]} onChange={(e) => setChecklist({ ...checklist, [c.id]: e.target.checked })} />{c.text}</label>
              {c.id === 'aloud' && isSpeechSupported() && <button className="btn-text" disabled={!text.trim()} onClick={() => speak(text)}>Hear it</button>}
            </li>
          ))}
        </ul>
        {error && <div className="mt-3"><Note tone="bad">{error}</Note></div>}
        <button className="btn mt-4 w-full" disabled={busy || !text.trim()} onClick={() => void check()}>{busy ? 'Checking…' : 'Check poem'}</button>
      </section>

      {latest && (
        <section id="result" className="mt-8 scroll-mt-4" aria-live="polite">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4"><h2 className="text-2xl font-bold">Version {latest.version_no}</h2>
            {versions!.length > 1 && <Link className="btn-text" to={`/poems/${poem.id}/compare`}>Compare versions</Link>}</div>
          {latest.text !== text && <p className="text-soft">You changed the poem after this check.</p>}
          <div className="card mt-2 px-4"><PoemResult key={latest.id} check={latest.checks_json} hindi={settings.hindi_support} /></div>
        </section>
      )}

      <section className="mt-8 border-t border-line pt-5">
        <div className="flex flex-wrap gap-3">
          <button className="btn-line" disabled={!text.trim()} onClick={async () => { try { await shareFile(await poemImage(name, text, settings.name)); } catch { setNote('The picture could not be made.'); } }}>Share as a picture</button>
          <button className="btn-line" disabled={!text.trim()} onClick={async () => {
            try { if ((await shareText(name, `${title.trim() ? `${title.trim()}\n\n` : ''}${text.trim()}\n`)) === 'copied') setNote('Poem copied.'); } catch { setNote('The poem could not be shared.'); }
          }}>Share as text</button>
        </div>
        {note && <p role="status" className="mt-3 text-soft">{note}</p>}
        {sure ? (
          <div className="mt-4 grid gap-3 rounded-xl bg-penbg px-4 py-3">
            <p className="text-pen">Delete this poem and all its versions?</p>
            <div className="flex gap-3">
              <button className="btn" onClick={async () => { pending.current = null; const r = await poems.remove(poem.id); if (r.ok) void navigate('/poems'); else setError(r.error.message); }}>Delete</button>
              <button className="btn-line" onClick={() => setSure(false)}>Keep it</button>
            </div>
          </div>
        ) : <button className="btn-text mt-3 text-soft" onClick={() => setSure(true)}>Delete this poem</button>}
      </section>
    </Page>
  );
}

/** The writing area, with line numbers, rhyme letters, syllables and highlights. */
function Sheet({ text, setText, dict, mine }: { text: string; setText: (t: string) => void; dict: Dictionary | null; mine: Word[] }) {
  const forms = useMemo(() => new Set(mine.flatMap((w) => [...formsOf(w.word)])), [mine]);
  const rows = text.split('\n');
  const full = rows.filter((r) => r.trim());
  const scheme = dict ? rhymes.schemeOf(dict, full) : '';
  let n = 0;
  return (
    <div className="card px-4 py-4">
      <div className="sheet">
        <div className="under" aria-hidden="true">
          {rows.map((row, i) => {
            const at = row.trim() ? n++ : -1;
            return (
              <div key={i}>
                {at >= 0 && <span className="side left-0">{at + 1}</span>}
                {highlight(row, forms)}{'\u200b'}
                {at >= 0 && dict && <span className="side right-0">{scheme[at]} · {lineSyllables(dict, row)}</span>}
              </div>
            );
          })}
          <div />
        </div>
        <textarea aria-label="Your poem" value={text} maxLength={MAX_POEM} lang="en" spellCheck={false} autoCapitalize="sentences"
          placeholder="Write your first line" onChange={(e) => setText(e.target.value)} />
      </div>
    </div>
  );
}

function highlight(row: string, forms: Set<string>) {
  const out = [];
  let from = 0;
  for (const t of tokens(row)) {
    if (!forms.has(t.lower)) continue;
    out.push(row.slice(from, t.offset), <mark key={t.offset}>{t.text}</mark>);
    from = t.offset + t.text.length;
  }
  return [...out, row.slice(from)];
}

function RhymeHelper({ text, dict, word, setWord }: { text: string; dict: Dictionary | null; word: string; setWord: (w: string) => void }) {
  const [found, setFound] = useState<{ word: string; result: Awaited<ReturnType<typeof rhymes.find>> }>();
  useEffect(() => {
    let live = true;
    const w = word.trim();
    if (!w || !dict) return;
    const timer = setTimeout(() => void rhymes.find(w).then((result) => { if (live) setFound({ word: w, result }); }), 250);
    return () => { live = false; clearTimeout(timer); };
  }, [word, dict]);
  const lines = text.split('\n').filter((l) => l.trim());
  const scheme = dict ? rhymes.schemeOf(dict, lines) : '';
  const ends = lines.map((l, i) => ({ word: rhymes.lastWord(l), letter: scheme[i] })).filter((e, i, all) => e.word && all.findIndex((x) => x.word === e.word) === i);
  const show = word.trim() && found?.word === word.trim() ? found.result : null;
  return (
    <section className="mt-7">
      <h2 className="text-2xl font-bold">Find a rhyme</h2>
      {ends.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Last words of your lines">
          {ends.map((e) => <button key={e.word} aria-pressed={word === e.word} onClick={() => setWord(e.word)} className={`min-h-11 rounded-lg border-[1.5px] px-3 ${word === e.word ? 'border-btn bg-btn text-btnink' : 'border-line bg-card'}`}>{e.word} <span className="text-sm opacity-80">{e.letter}</span></button>)}
        </div>
      )}
      <label className="sr-only" htmlFor="rhyme">Word to rhyme with</label>
      <input id="rhyme" className="field mt-3" placeholder="Type a word, such as night" autoCapitalize="none" value={word} maxLength={40} onChange={(e) => setWord(e.target.value)} />
      <div aria-live="polite" className="mt-3">
        {show && (!show.ok ? <Note tone="bad">{show.error.message}</Note>
          : !show.value.learned.length && !show.value.others.length ? <p className="text-soft">No rhymes found. A poem does not have to rhyme.</p>
          : (
            <>
              {show.value.learned.length > 0 && <p className="mb-1"><span className="text-soft">Your words: </span><strong className="text-leaf">{show.value.learned.join(', ')}</strong></p>}
              <p>{show.value.others.join(', ')}</p>
            </>
          ))}
      </div>
    </section>
  );
}
