/* The way through the course: which module comes when, and what each stage is for. */
import * as content from './content.js';
import * as store from './store.js';

export const STAGES = [
  { name: 'First code', goal: 'You can price a trade in Python, ask a table a clear question, and turn a word problem into steps.', modules: ['logic/words-to-steps', 'python/values-loops-functions', 'sql/select-filter-sort', 'python/strings-and-parsing', 'git/first-commit', 'python/lists-dicts-sets', 'sql/null-and-case', 'git/see-what-changed', 'logic/counting-and-hash-maps'] },
  { name: 'Trade data', goal: 'You can join orders to fills, clean what is broken, and structure a small program that others can read.', modules: ['python/comprehensions-and-generators', 'python/functions-closures-decorators', 'sql/group-and-aggregate', 'sql/joins', 'git/undo-before-commit', 'logic/two-pointers-and-windows', 'python/classes-and-dataclasses', 'sql/subqueries-and-ctes', 'python/errors-files-logging', 'git/branches', 'logic/stacks-and-queues', 'tsql/from-sql-to-tsql'] },
  { name: 'Time series', goal: 'You can build bars from ticks, rank and compare rows over time, and do it with whole arrays instead of loops.', modules: ['sql/window-ranking', 'python/numpy-arrays', 'sql/window-frames', 'python/pandas-tables', 'sql/dates-and-bars', 'git/merges-and-conflicts', 'python/pandas-time-series', 'logic/binary-search', 'logic/sorting-and-intervals', 'tsql/dates-and-conversions', 'tsql/variables-and-control-flow', 'python/speed-of-algorithms'] },
  { name: 'C++ foundations', goal: 'You know who owns every object, when it is copied and when it is freed.', modules: ['cpp/types-control-flow-functions', 'cpp/references-and-pointers', 'git/remotes', 'cpp/strings-and-vectors', 'cpp/memory-and-raii', 'cpp/classes-and-operators', 'git/team-flow', 'cpp/move-semantics', 'logic/recursion-and-backtracking'] },
  { name: 'Quant work', goal: 'You can price an option, test a strategy, and spot the look-ahead, the missing cost and the leak that make a result too good.', modules: ['python/statistics-for-returns', 'python/pricing-and-simulation', 'sql/gaps-and-islands', 'git/reset-revert-reflog', 'sql/as-of-joins', 'verify/point-in-time', 'python/a-backtest-from-scratch', 'sql/pnl-and-vwap', 'verify/costs-and-slippage', 'verify/leaks-in-features'] },
  { name: 'SQL Server at work', goal: 'You can write the procedures, merges and transactions a trading database runs on, and keep them fast.', modules: ['tsql/temp-tables', 'tsql/apply-and-windows', 'tsql/pivot-and-grouping-sets', 'sql/changing-data', 'tsql/output-update-merge', 'tsql/procedures-and-functions', 'git/rebase', 'tsql/errors-and-transactions', 'sql/recursive-lateral-json', 'tsql/dynamic-sql-cursors-triggers', 'sql/indexes-and-plans', 'tsql/speed-and-locking'] },
  { name: 'C# on .NET', goal: 'You can write the services a trading firm runs on Windows and .NET: typed, tested, and exact with money and time.', modules: ['cs/values-and-methods', 'cs/lists-and-text', 'cs/classes-records-structs', 'cs/null-and-exceptions', 'cs/interfaces-and-generics', 'git/interactive-rebase', 'cs/linq', 'cs/money-and-time', 'cs/async-and-await'] },
  { name: 'Fast C++', goal: 'You can build an order book, explain every allocation in it, and write a queue two threads can share.', modules: ['cpp/containers-and-iterators', 'cpp/algorithms-and-lambdas', 'logic/dynamic-programming', 'cpp/templates-and-concepts', 'git/stash-worktree-cherry-pick', 'cpp/polymorphism', 'git/finding-things', 'logic/graphs-and-grids', 'cpp/errors-and-undefined-behaviour', 'logic/heaps-and-streams', 'cpp/threads-and-atomics', 'cpp/low-latency', 'logic/bits-and-maths', 'cpp/order-book'] },
  { name: 'C# for trading systems', goal: 'You can share data between tasks, keep the garbage collector quiet, and build a gateway that others can test and run.', modules: ['cs/channels-and-locks', 'cs/memory-and-the-collector', 'cs/span-and-low-latency', 'cs/services-and-tests', 'git/tags-and-releases', 'cs/json-and-databases', 'cs/order-gateway', 'cs/csharp-interview'] },
  { name: 'Systems you can trust', goal: 'You can find the race, the leak and the silent failure, in your own code and in code an AI wrote.', modules: ['python/async-and-threads', 'systems/race-conditions', 'systems/locks-and-queues', 'python/testing-and-typing', 'systems/memory-and-copies', 'systems/profiling', 'git/how-git-stores-it', 'systems/failure-and-recovery', 'systems/clocks-and-consistency', 'verify/survivorship-and-bad-data', 'verify/overfitting', 'verify/audit-a-backtest', 'systems/review-ai-code'] },
  { name: 'Models in production', goal: 'You can put a model behind checks, watch it, and make sure a bad input never becomes a bad trade.', modules: ['reliable/data-contracts', 'reliable/watching-a-pipeline', 'reliable/drift-and-stale-data', 'reliable/fallbacks-and-kill-switches', 'reliable/wrapping-a-model', 'reliable/shipping-safely', 'git/git-for-quant-work'] },
  { name: 'Interview ready', goal: 'You solve mixed questions against the clock without opening help.', modules: ['logic/probability-by-code', 'git/rescue-exam'], mock: true },
];
/* From one user to many: a course with a tab of its own, in the order of its nine topics. */
export const TOPICS = [
  { name: 'Start from zero', goal: 'You know what happens between a click and the answer, can read and write small endpoints, and can ask a database for the right rows.', modules: ['multi/what-is-a-backend', 'multi/first-endpoints', 'multi/requests-and-responses', 'multi/database-from-zero'] },
  { name: 'What has to change', goal: 'You can say where one user is built in, which data belongs to whom, and what to decide before you start.', modules: ['multi/from-one-to-many'] },
  { name: 'Signing in', goal: 'You can recognise people between requests, keep their passwords safe, and end a session when it should end.', modules: ['multi/cookies-sessions-tokens', 'multi/passwords', 'multi/login-and-logout', 'multi/reset-lockout-2fa', 'multi/company-login'] },
  { name: 'Who may do what', goal: 'You can check on the server what somebody may do and whose row it is, also in lists and exports.', modules: ['multi/roles', 'multi/ownership'] },
  { name: 'The database', goal: 'You can give every row an owner without breaking what runs, and make the database a second lock.', modules: ['multi/tables-for-many-users', 'multi/procedures-and-shared-data'] },
  { name: 'FastAPI', goal: 'You can hand the current user to every endpoint and prove with tests that nobody sees the data of others.', modules: ['multi/fastapi-current-user', 'multi/fastapi-models-and-tests'] },
  { name: 'Live updates', goal: 'You can send news to exactly the people who want it.', modules: ['multi/live-updates'] },
  { name: 'Pages and admin panel', goal: 'You can show everybody the page that fits them, and give the admin the tools to manage people and features.', modules: ['multi/pages-per-role', 'multi/admin-panel'] },
  { name: 'Security and going live', goal: 'You know how sites like yours are attacked, and can switch over without locking anybody out.', modules: ['multi/attacks', 'multi/going-live'] },
  { name: 'The whole change', goal: 'You turn a site for one person into one for many, step by step, against tests that try to break in.', modules: ['multi/the-whole-change'] },
];
/* The full backend course. It shares its beginning and the part about signing in with the course above, so nothing is taught twice. */
export const BACKEND = [
  { name: 'Start from zero', goal: 'You know what happens between a click and the answer, can read and write small endpoints, and can ask a database for the right rows.', modules: ['multi/what-is-a-backend', 'multi/first-endpoints', 'multi/requests-and-responses', 'multi/database-from-zero'] },
  { name: 'What goes over the line', goal: 'You can read a request as raw text, answer it by hand, and say what a server, a framework and your own code each do.', modules: ['backend/http-by-hand', 'backend/from-bytes-to-an-app'] },
  { name: 'An API others can use', goal: 'You can design addresses, inputs, lists and errors that another programmer understands without asking you.', modules: ['backend/rest-resources', 'backend/data-models', 'backend/long-lists', 'backend/errors-and-versions'] },
  { name: 'A project that stays clean', goal: 'You can split a growing service into parts, start it with the right settings, and prove that it works.', modules: ['backend/project-structure', 'backend/settings-and-startup', 'backend/testing-an-api'] },
  { name: 'The database behind it', goal: 'You can design tables, use them from Python, and change them while people are working.', modules: ['backend/designing-tables', 'backend/database-from-python', 'backend/sqlalchemy', 'backend/transactions-and-races', 'backend/migrations'] },
  { name: 'Who are you, and may you', goal: 'You can sign people and programs in, check every row they touch, and know how APIs are attacked.', modules: ['multi/cookies-sessions-tokens', 'multi/passwords', 'multi/login-and-logout', 'multi/roles', 'multi/ownership', 'backend/keys-and-tokens', 'backend/attacks-on-apis'] },
  { name: 'Work that takes time', goal: 'You can call other services, survive when they do not answer, and never do the same thing twice.', modules: ['backend/async-endpoints', 'backend/calling-other-services', 'backend/doing-it-once', 'backend/background-jobs', 'backend/files-and-streams'] },
  { name: 'Fast and steady', goal: 'You can say what is slow, keep copies that are still true, and serve ten times more people.', modules: ['backend/caching', 'backend/scaling'] },
  { name: 'Running it', goal: 'You can see what the service is doing, find a problem before your users do, and release without a pause.', modules: ['backend/logs-metrics-health', 'backend/containers-and-releases'] },
  { name: 'Show what you can do', goal: 'You build an order service from an empty file, and answer the backend questions of an interview.', modules: ['backend/the-order-service', 'backend/backend-interview'] },
];
/* Data structures and algorithms, in the order in which one builds on the other. */
export const DSA = [
  { name: 'Count before you code', goal: 'You can say what a piece of code costs before you run it, and answer questions about a stretch of data without going through it each time.', modules: ['dsa/what-code-costs', 'dsa/arrays-and-running-totals'] },
  { name: 'Structures from the inside', goal: 'You can build a linked list, a queue and a hash table yourself, and say why the ready ones are fast.', modules: ['dsa/linked-lists', 'dsa/stacks-queues-rings', 'dsa/hash-tables'] },
  { name: 'Put things in order', goal: 'You can sort, search and always reach the best element, and know what each language does behind its sort.', modules: ['dsa/sorting-from-inside', 'dsa/searching-sorted-data', 'dsa/heaps-from-inside'] },
  { name: 'Trees', goal: 'You can walk through trees, keep prices sorted while they change, and find a text among millions.', modules: ['dsa/trees', 'dsa/search-trees', 'dsa/tries-and-text-search'] },
  { name: 'Graphs', goal: 'You can walk through a network of accounts, currencies or jobs, find circles, and connect everything at the lowest cost.', modules: ['dsa/walking-graphs', 'dsa/networks'] },
  { name: 'Decisions step by step', goal: 'You can tell when the best next step is enough, and when you need a table of all smaller answers.', modules: ['dsa/greedy', 'dsa/dp-tables', 'dsa/dp-for-trading'] },
  { name: 'Tools of a fast desk', goal: 'You can answer range questions on live data, build caches with fixed costs, and count streams that do not fit into memory.', modules: ['dsa/range-queries', 'dsa/caches-and-designs', 'dsa/small-memory-answers'] },
  { name: 'Project and interview', goal: 'You choose the right structure in a minute, and build the order book that trading firms ask for.', modules: ['dsa/fast-order-book'] },
];
export const COURSES = { multi: TOPICS, backend: BACKEND, dsa: DSA };
/* A module that two courses share belongs to the one that was opened last. */
let way = 'multi'; export const enter = (course) => { way = course; };
export const courseOf = (id) => [way, id.split('/')[0]].find((c) => COURSES[c]?.some((s) => s.modules.includes(id))) || '';
const flat = (stages = STAGES) => stages.flatMap((s) => s.modules).map((id) => content.module(id)).filter(Boolean), home = (id) => COURSES[courseOf(id)] || STAGES;
export const finished = (m) => m.questions.every((q) => ['solved', 'helped', 'code'].includes(store.statusOf(q.id)));
export const stageOf = (id) => home(id).find((s) => s.modules.includes(id));
/* Whether a module of this course has been opened, not counting those it shares with the other one. */
export const started = (id) => flat(COURSES[id]).some((m) => m.track === id && (store.lessonRead(m.id) || m.questions.some((q) => store.statusOf(q.id))));
export const nextUp = (stages) => flat(stages).find((m) => !finished(m));
export const begun = (stages) => flat(stages).some((m) => store.lessonRead(m.id) || m.questions.some((q) => store.statusOf(q.id)));
export function after(id) { const list = flat(home(id)), i = list.findIndex((m) => m.id === id); return list[i + 1] || null; }
