import { useCallback, useEffect, useState } from 'react';
import { createHashRouter, isRouteErrorResponse, Link, Navigate, NavLink, Outlet, useMatches, useRouteError } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { useOnline, useSettings } from '../components/hooks';
import { Loading, MistakesIcon, PoemsIcon, ProgressIcon, TodayIcon, WordsIcon } from '../components/ui';
import { loadSeed } from '../db/seed';
import { startSync } from '../services/sync';
import { setVoice } from '../services/speech';
import { LessonScreen, LessonsScreen } from './Lessons';
import { AddCorrectionScreen, MistakesScreen, RuleScreen } from './MistakesScreens';
import { NewWordsScreen, SentencesScreen } from './Practice';
import { PoemEditorScreen } from './PoemEditor';
import { ComparePoemScreen, PoemsScreen } from './Poems';
import { ProgressScreen } from './ProgressScreen';
import { QuizScreen, ReviewScreen } from './Quiz';
import { SettingsScreen } from './SettingsScreen';
import { SetupScreen } from './Setup';
import { TodayScreen } from './TodayScreen';
import { WordScreen, WordsScreen } from './Words';

const tabs = [
  { to: '/today', name: 'Today', Icon: TodayIcon },
  { to: '/words', name: 'Words', Icon: WordsIcon },
  { to: '/poems', name: 'Poems', Icon: PoemsIcon },
  { to: '/mistakes', name: 'Mistakes', Icon: MistakesIcon },
  { to: '/progress', name: 'Progress', Icon: ProgressIcon },
];

function Shell() {
  const settings = useSettings();
  const online = useOnline();
  const showTabs = useMatches().some((m) => (m.handle as { tabs?: boolean } | undefined)?.tabs);
  useEffect(() => { if (settings) setVoice(settings.voice); }, [settings]);
  if (!settings) return <Loading />;
  if (!settings.setup_done) return <SetupScreen />;
  return (
    <>
      {showTabs && (
        <nav aria-label="Sections" className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-card pb-[env(safe-area-inset-bottom)] sm:static sm:border-t-0 sm:border-b">
          <ul className="mx-auto flex max-w-2xl">
            {tabs.map(({ to, name, Icon }) => (
              <li key={to} className="flex-1">
                <NavLink to={to} className={({ isActive }) => `flex min-h-14 flex-col items-center justify-center text-sm sm:flex-row sm:gap-2 ${isActive ? 'font-bold text-ink shadow-[inset_0_3px_0_currentColor] sm:shadow-[inset_0_-3px_0_currentColor]' : 'text-soft'}`}>
                  <Icon className="size-6" />{name}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
      )}
      {!online && <p role="status" className="bg-penbg px-4 py-1.5 text-center text-sm text-pen">You are offline. Everything works except grammar checks.</p>}
      <Outlet />
    </>
  );
}

function Problem() {
  const error = useRouteError();
  const missing = isRouteErrorResponse(error) && error.status === 404;
  return (
    <main className="mx-auto max-w-md px-6 py-16">
      <h1 className="font-verse text-3xl">{missing ? 'This page does not exist' : 'Something went wrong'}</h1>
      <p className="mt-3 text-soft">{missing ? 'The link may be old.' : 'Your words and poems are still saved.'}</p>
      <Link to="/today" reloadDocument={!missing} className="btn mt-6">Go to Today</Link>
    </main>
  );
}

const tabbed = { tabs: true };
export const routes = [
  {
    path: '/', element: <Shell />, errorElement: <Problem />,
    children: [
      { index: true, element: <Navigate to="/today" replace /> },
      { path: 'today', element: <TodayScreen />, handle: tabbed },
      { path: 'learn', element: <NewWordsScreen /> },
      { path: 'write', element: <SentencesScreen /> },
      { path: 'review', element: <ReviewScreen /> },
      { path: 'quiz', element: <QuizScreen /> },
      { path: 'words', element: <WordsScreen />, handle: tabbed },
      { path: 'words/:id', element: <WordScreen /> },
      { path: 'poems', element: <PoemsScreen />, handle: tabbed },
      { path: 'poems/lessons', element: <LessonsScreen /> },
      { path: 'poems/lessons/:id', element: <LessonScreen /> },
      { path: 'poems/:id', element: <PoemEditorScreen /> },
      { path: 'poems/:id/compare', element: <ComparePoemScreen /> },
      { path: 'mistakes', element: <MistakesScreen />, handle: tabbed },
      { path: 'mistakes/add', element: <AddCorrectionScreen /> },
      { path: 'mistakes/:id', element: <RuleScreen /> },
      { path: 'progress', element: <ProgressScreen />, handle: tabbed },
      { path: 'settings', element: <SettingsScreen /> },
    ],
  },
];

export function App() {
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [router] = useState(() => createHashRouter(routes));
  const load = useCallback(() => {
    loadSeed().then(() => {
      setState('ready');
      // Ask the browser not to clear this site's data.
      void navigator.storage?.persist?.();
    }, (e) => { console.error(e); setState('failed'); });
  }, []);
  useEffect(load, [load]);
  useEffect(() => (state === 'ready' ? startSync() : undefined), [state]);
  if (state === 'loading') return <Loading />;
  if (state === 'failed') {
    return (
      <main className="mx-auto max-w-md px-6 py-16">
        <h1 className="font-verse text-3xl">The words could not load</h1>
        <p className="mt-3 text-soft">Connect to the internet for the first visit. After that, the app works offline. Private windows may also block saving.</p>
        <button className="btn mt-6" onClick={() => { setState('loading'); load(); }}>Try again</button>
      </main>
    );
  }
  return <RouterProvider router={router} />;
}
