/* The way through the course: which module comes when, and what each stage is for. */
import * as content from './content.js';
import * as store from './store.js';

export const STAGES = [
  { name: 'First code', goal: 'You can price a trade in Python, ask a table a clear question, and turn a word problem into steps.', modules: ['logic/words-to-steps', 'python/values-loops-functions', 'sql/select-filter-sort', 'python/strings-and-parsing', 'git/first-commit', 'python/lists-dicts-sets', 'sql/null-and-case', 'git/see-what-changed', 'logic/counting-and-hash-maps'] },
  { name: 'Trade data', goal: 'You can join orders to fills, clean what is broken, and structure a small program that others can read.', modules: ['python/comprehensions-and-generators', 'python/functions-closures-decorators', 'sql/group-and-aggregate', 'sql/joins', 'logic/two-pointers-and-windows', 'python/classes-and-dataclasses', 'sql/subqueries-and-ctes', 'python/errors-files-logging', 'logic/stacks-and-queues', 'tsql/from-sql-to-tsql'] },
  { name: 'Time series', goal: 'You can build bars from ticks, rank and compare rows over time, and do it with whole arrays instead of loops.', modules: ['sql/window-ranking', 'python/numpy-arrays', 'sql/window-frames', 'python/pandas-tables', 'sql/dates-and-bars', 'python/pandas-time-series', 'logic/binary-search', 'logic/sorting-and-intervals', 'tsql/dates-and-conversions', 'tsql/variables-and-control-flow', 'python/speed-of-algorithms'] },
  { name: 'C++ foundations', goal: 'You know who owns every object, when it is copied and when it is freed.', modules: ['cpp/types-control-flow-functions', 'cpp/references-and-pointers', 'cpp/strings-and-vectors', 'cpp/memory-and-raii', 'cpp/classes-and-operators', 'cpp/move-semantics', 'logic/recursion-and-backtracking'] },
  { name: 'Quant work', goal: 'You can price an option, test a strategy, and spot the look-ahead, the missing cost and the leak that make a result too good.', modules: ['python/statistics-for-returns', 'python/pricing-and-simulation', 'sql/gaps-and-islands', 'sql/as-of-joins', 'verify/point-in-time', 'python/a-backtest-from-scratch', 'sql/pnl-and-vwap', 'verify/costs-and-slippage', 'verify/leaks-in-features'] },
  { name: 'SQL Server at work', goal: 'You can write the procedures, merges and transactions a trading database runs on, and keep them fast.', modules: ['tsql/temp-tables', 'tsql/apply-and-windows', 'tsql/pivot-and-grouping-sets', 'sql/changing-data', 'tsql/output-update-merge', 'tsql/procedures-and-functions', 'tsql/errors-and-transactions', 'sql/recursive-lateral-json', 'tsql/dynamic-sql-cursors-triggers', 'sql/indexes-and-plans', 'tsql/speed-and-locking'] },
  { name: 'Fast C++', goal: 'You can build an order book, explain every allocation in it, and write a queue two threads can share.', modules: ['cpp/containers-and-iterators', 'cpp/algorithms-and-lambdas', 'logic/dynamic-programming', 'cpp/templates-and-concepts', 'cpp/polymorphism', 'logic/graphs-and-grids', 'cpp/errors-and-undefined-behaviour', 'logic/heaps-and-streams', 'cpp/threads-and-atomics', 'cpp/low-latency', 'logic/bits-and-maths', 'cpp/order-book'] },
  { name: 'Systems you can trust', goal: 'You can find the race, the leak and the silent failure, in your own code and in code an AI wrote.', modules: ['python/async-and-threads', 'systems/race-conditions', 'systems/locks-and-queues', 'python/testing-and-typing', 'systems/memory-and-copies', 'systems/profiling', 'systems/failure-and-recovery', 'systems/clocks-and-consistency', 'verify/survivorship-and-bad-data', 'verify/overfitting', 'verify/audit-a-backtest', 'systems/review-ai-code'] },
  { name: 'Models in production', goal: 'You can put a model behind checks, watch it, and make sure a bad input never becomes a bad trade.', modules: ['reliable/data-contracts', 'reliable/watching-a-pipeline', 'reliable/drift-and-stale-data', 'reliable/fallbacks-and-kill-switches', 'reliable/wrapping-a-model', 'reliable/shipping-safely'] },
  { name: 'Interview ready', goal: 'You solve mixed questions against the clock without opening help.', modules: ['logic/probability-by-code'], mock: true },
];
/* From one user to many: a course with a tab of its own, in the order of its nine topics. */
export const TOPICS = [
];
const flat = (stages = STAGES) => stages.flatMap((s) => s.modules).map((id) => content.module(id)).filter(Boolean), home = (id) => (TOPICS.some((s) => s.modules.includes(id)) ? TOPICS : STAGES);
export const finished = (m) => m.questions.every((q) => ['solved', 'helped', 'code'].includes(store.statusOf(q.id)));
export const stageOf = (id) => home(id).find((s) => s.modules.includes(id));
export const nextUp = (stages) => flat(stages).find((m) => !finished(m));
export const begun = (stages) => flat(stages).some((m) => store.lessonRead(m.id) || m.questions.some((q) => store.statusOf(q.id)));
export function after(id) { const list = flat(home(id)), i = list.findIndex((m) => m.id === id); return list[i + 1] || null; }
