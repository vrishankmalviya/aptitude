/* The practice desk: one set of tables, written out for Postgres and for SQL Server. Every price is made up.
   Variant 'b' holds different rows of the same shape. Answers are checked against both, so a hard-coded result fails.
   The rows of 'b' are stored in no particular order, so a query that forgets to sort does not look right by luck. */

const T = (pg, ms = pg) => ({ pg, ms });
const TEXT = (n) => T(`varchar(${n})`), INT = T('integer', 'INT'), DATE = T('date', 'DATE'), TS = T('timestamp(3)', 'DATETIME2(3)'), PX = T('numeric(10,2)', 'DECIMAL(10,2)');
export const TABLES = {
  instruments: { about: 'What the desk can trade', cols: { symbol: TEXT(10), name: TEXT(40), sector: [TEXT(20)], currency: T('char(3)'), lot_size: INT, tick_size: T('numeric(6,4)', 'DECIMAL(6,4)'), listed_on: DATE }, pk: ['symbol'] },
  traders: { about: 'Who trades, and who they report to', cols: { trader_id: INT, name: TEXT(30), desk: TEXT(20), manager_id: [INT], hired_on: DATE }, pk: ['trader_id'] },
  orders: { about: 'One row per order. limit_price is NULL for a market order', cols: { order_id: INT, trader_id: INT, symbol: TEXT(10), side: TEXT(4), qty: INT, limit_price: [PX], status: TEXT(10), placed_at: TS }, pk: ['order_id'], fk: { trader_id: 'traders', symbol: 'instruments' } },
  fills: { about: 'One row per execution. An order can fill in several pieces, or not at all', cols: { fill_id: INT, order_id: INT, qty: INT, price: PX, fee: [T('numeric(8,2)', 'DECIMAL(8,2)')], filled_at: TS }, pk: ['fill_id'], fk: { order_id: 'orders' } },
  quotes: { about: 'Best bid and ask, one row each time either changes', cols: { symbol: TEXT(10), quoted_at: TS, bid: PX, ask: PX }, pk: ['symbol', 'quoted_at'] },
  ticks: { about: 'Every trade printed on the exchange', cols: { tick_id: INT, symbol: TEXT(10), traded_at: TS, price: PX, qty: INT }, pk: ['tick_id'] },
  prices: { about: 'Daily bars, already adjusted for share splits. Some days are missing', cols: { symbol: TEXT(10), trade_date: DATE, open_px: PX, high_px: PX, low_px: PX, close_px: PX, volume: [INT] }, pk: ['symbol', 'trade_date'] },
  fundamentals: { about: 'Earnings per share. reported_on is the day the number became public, and a period can be restated', cols: { symbol: TEXT(10), period_end: DATE, reported_on: DATE, eps: T('numeric(8,2)', 'DECIMAL(8,2)') }, pk: ['symbol', 'period_end', 'reported_on'] },
  index_members: { about: 'When each symbol was in the index. removed_on is NULL while it still is', cols: { symbol: TEXT(10), added_on: DATE, removed_on: [DATE] }, pk: ['symbol', 'added_on'] },
  splits: { about: 'Share splits. ratio 4 means each share became four on ex_date', cols: { symbol: TEXT(10), ex_date: DATE, ratio: INT }, pk: ['symbol', 'ex_date'] },
  fx_rates: { about: 'US dollars per unit of currency', cols: { currency: T('char(3)'), rate_date: DATE, usd_rate: T('numeric(10,6)', 'DECIMAL(10,6)') }, pk: ['currency', 'rate_date'] },
  accounts: { about: 'Cash per account. Cash may not go below zero', cols: { account_id: INT, owner: TEXT(30), cash: T('numeric(12,2)', 'DECIMAL(12,2)') }, pk: ['account_id'], check: 'cash >= 0' },
  // The website of the multi-user course. People, addresses and alerts are made up as well.
  users: { about: 'Who can sign in. is_active is 0 for somebody who was switched off', cols: { user_id: INT, email: TEXT(80), name: TEXT(40), is_active: T('smallint', 'BIT'), created_on: DATE }, pk: ['user_id'] },
  roles: { about: 'What somebody can be', cols: { role_id: INT, name: TEXT(20) }, pk: ['role_id'] },
  user_roles: { about: 'Which user has which roles', cols: { user_id: INT, role_id: INT }, pk: ['user_id', 'role_id'], fk: { user_id: 'users', role_id: 'roles' } },
  price_alerts: { about: 'Tell this user when the price gets above or below a limit. fired_at is NULL while it waits', cols: { alert_id: INT, user_id: INT, symbol: TEXT(10), direction: TEXT(5), price: PX, fired_at: [TS] }, pk: ['alert_id'], fk: { user_id: 'users' } },
  watchlist: { about: 'The symbols a user follows', cols: { user_id: INT, symbol: TEXT(10), added_on: DATE }, pk: ['user_id', 'symbol'], fk: { user_id: 'users' } },
  signals: { about: 'What the rules of the desk found. Worked out once, the same for everybody', cols: { signal_id: INT, rule_name: TEXT(20), symbol: TEXT(10), fired_at: TS }, pk: ['signal_id'] },
  subscriptions: { about: 'Which user wants to see the signals of which rule', cols: { user_id: INT, rule_name: TEXT(20) }, pk: ['user_id', 'rule_name'], fk: { user_id: 'users' } },
  sessions: { about: 'One row per signed-in browser', cols: { session_id: TEXT(20), user_id: INT, created_at: TS, expires_at: TS }, pk: ['session_id'], fk: { user_id: 'users' } },
  audit_log: { about: 'Who changed what, and when', cols: { log_id: INT, at: TS, actor_id: INT, action: TEXT(20), target: TEXT(40) }, pk: ['log_id'], fk: { actor_id: 'users' } },
};

const rng = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const day = (iso, n = 0) => { const d = new Date(`${iso}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const weekdays = (from, n, skip = []) => { const out = []; for (let d = from; out.length < n; d = day(d, 1)) { const w = new Date(`${d}T00:00:00Z`).getUTCDay(); if (w && w < 6 && !skip.includes(d)) out.push(d); } return out; };
const at = (d, sec) => `${d} ${[Math.floor(sec / 3600), Math.floor(sec / 60) % 60, Math.floor(sec) % 60].map((x) => String(x).padStart(2, '0')).join(':')}${sec % 1 ? `.${String(Math.round((sec % 1) * 1000)).padStart(3, '0')}` : ''}`;
const r2 = (x) => Math.round(x * 100) / 100;

const INSTRUMENTS = [
  ['AAPL', 'Apple', 'Tech', 'USD', 1, 0.01, '1980-12-12'], ['MSFT', 'Microsoft', 'Tech', 'USD', 1, 0.01, '1986-03-13'], ['NVDA', 'Nvidia', 'Tech', 'USD', 1, 0.01, '1999-01-22'],
  ['JPM', 'JPMorgan Chase', 'Banks', 'USD', 1, 0.01, '1980-03-17'], ['XOM', 'Exxon Mobil', 'Energy', 'USD', 1, 0.01, '1920-03-25'], ['SHEL', 'Shell', 'Energy', 'GBP', 1, 0.005, '2005-07-20'],
  ['GLD', 'Gold Trust', null, 'USD', 1, 0.01, '2004-11-18'], ['SAP', 'SAP', 'Tech', 'EUR', 1, 0.02, '1988-11-04'],
];
const TRADERS = [[1, 'Asha', 'Equities', null, '2015-04-01'], [2, 'Ben', 'Equities', 1, '2018-09-17'], [3, 'Chen', 'Equities', 1, '2020-01-06'], [4, 'Dina', 'Macro', null, '2012-06-11'], [5, 'Eli', 'Macro', 4, '2021-03-01'], [6, 'Farah', 'Equities', 2, '2024-08-05'], [7, 'Gus', 'Macro', 4, '2025-11-03']];

/* order: id, trader, symbol, side, qty, limit, status, day index (or a full time), seconds after midnight, then fills [qty, price, fee, seconds later (or a full time)] */
const ORDERS = {
  a: [
    [101, 2, 'AAPL', 'BUY', 100, 190.50, 'FILLED', 0, 34215, [[60, 190.40, 0.60, 2], [40, 190.50, 0.40, 9]]], [102, 3, 'MSFT', 'BUY', 50, null, 'FILLED', 0, 34260, [[50, 412.10, 0.50, 1]]],
    [103, 2, 'XOM', 'BUY', 300, 105.00, 'PARTIAL', 0, 36000, [[120, 104.95, 1.20, 30]]], [104, 5, 'GLD', 'BUY', 80, null, 'FILLED', 0, 50400, [[80, 185.20, null, 3]]],
    [105, 3, 'MSFT', 'SELL', 20, 415.00, 'CANCELLED', 1, 34500, []], [106, 2, 'AAPL', 'SELL', 60, 192.00, 'FILLED', 1, 39600, [[60, 192.05, 0.60, 5]]],
    [107, 6, 'NVDA', 'BUY', 40, 130.00, 'FILLED', 1, 41400, [[25, 129.90, 0.25, 4], [15, 130.00, 0.15, 11]]], [108, 1, 'JPM', 'BUY', 150, null, 'FILLED', 2, 34230, [[150, 201.30, 1.50, 2]]],
    [109, 5, 'GLD', 'SELL', 30, 186.00, 'FILLED', 2, 45000, [[30, 186.10, null, 60]]], [110, 3, 'XOM', 'SELL', 100, null, 'FILLED', 2, 54000, [[70, 106.20, 0.70, 1], [30, 106.15, 0.30, 2]]],
    [111, 6, 'NVDA', 'BUY', 60, 128.50, 'NEW', 3, 34300, []], [112, 2, 'AAPL', 'BUY', 30, null, 'FILLED', 3, 38000, [[30, 189.75, 0.30, 1]]],
    [113, 3, 'MSFT', 'BUY', 50, 409.00, 'FILLED', 5, 34800, [[50, 408.80, 0.50, 20]]], [114, 1, 'JPM', 'SELL', 50, 204.00, 'FILLED', 5, 52200, [[50, 204.25, 0.50, 8]]],
    [115, 5, 'GLD', 'BUY', 20, null, 'FILLED', 6, 36600, [[20, 184.90, 0.10, 2]]], [116, 2, 'XOM', 'SELL', 20, 107.00, 'CANCELLED', 6, 37200, []],
    [117, 6, 'NVDA', 'SELL', 40, null, 'FILLED', 8, 34210, [[40, 134.60, 0.40, 1]]], [118, 3, 'MSFT', 'SELL', 80, 411.00, 'PARTIAL', 8, 40000, [[30, 411.20, 0.30, 15], [20, 411.00, 0.20, 400]]],
    [119, 2, 'AAPL', 'SELL', 70, 195.00, 'FILLED', 20, 34900, [[70, 195.40, 0.70, 3]]], [120, 1, 'JPM', 'BUY', 25, null, 'FILLED', 21, 34260, [[25, 203.10, 0.25, 1]]],
  ],
  b: [
    [201, 3, 'NVDA', 'BUY', 10, null, 'FILLED', 0, 34205, [[10, 131.00, null, 1]]], [202, 3, 'NVDA', 'SELL', 10, 131.00, 'FILLED', 0, 34206, [[10, 131.00, 0.10, 1]]], [203, 2, 'AAPL', 'BUY', 5, 189.00, 'CANCELLED', 0, 43000, []],
    [204, 6, 'SAP', 'BUY', 200, 150.00, 'FILLED', 1, 36000, [[100, 149.90, 1.00, 1], [50, 149.95, 0.50, 2], [50, 150.00, 0.50, 3]]], [205, 6, 'XOM', 'SELL', 90, null, 'FILLED', 1, 36010, [[90, 105.50, 0.90, 1]]], [206, 1, 'GLD', 'BUY', 70, 185.00, 'NEW', 2, 50000, []],
    [207, 2, 'AAPL', 'BUY', 40, null, 'FILLED', 2, 50100, [[40, 188.25, 0.40, 4]]], [208, 5, 'GLD', 'BUY', 70, 186.00, 'PARTIAL', 4, 34200, [[35, 185.90, 0.35, 7]]], [209, 2, 'MSFT', 'SELL', 15, null, 'FILLED', 4, 57599, [[15, 409.90, null, 1]]],
    [210, 2, 'AAPL', 'SELL', 40, 191.00, 'FILLED', 7, 34200, [[40, 191.10, 0.40, 2]]], [211, 3, 'SHEL', 'BUY', 500, 26.50, 'CANCELLED', 7, 40000, []], [212, 6, 'SAP', 'SELL', 80, null, 'FILLED', 22, 36000, [[80, 155.25, 0.80, 2]]], [213, 5, 'GLD', 'SELL', 35, null, 'FILLED', 22, 36100, [[35, 188.00, 0.35, 1]]],
    // Rows that sit exactly on a limit, tie with another one, or came in late. They tell a right query from a nearly right one.
    [214, 5, 'AAPL', 'BUY', 5, 100.00, 'NEW', '2026-03-01 00:00:00', 0, []], [215, 2, 'AAPL', 'BUY', 5, 100.50, 'NEW', '2026-03-08 00:00:00', 0, []], [216, 7, 'GLD', 'BUY', 35, 186.00, 'FILLED', 3, 36000, [[35, 185.90, 0.35, 7]]],
    [217, 7, 'GLD', 'SELL', 35, null, 'FILLED', 21, 36000, [[35, 188.00, 0.35, 1]]], [218, 3, 'AAPL', 'SELL', 10, 178.50, 'CANCELLED', '2026-03-06 00:00:00', 0, []], [219, 3, 'AAPL', 'SELL', 10, 178.00, 'CANCELLED', 4, 50000, []],
    [220, 3, 'AAPL', 'SELL', 10, 190.00, 'NEW', '2026-03-07 00:00:00', 0, []], [221, 1, 'MSFT', 'BUY', 20, 410.00, 'FILLED', 0, 86398, [[10, 409.80, 0.10, '2026-03-03 00:00:00'], [10, 409.90, 0.10, '2026-03-04 00:00:00']]],
    [222, 2, 'AAPL', 'SELL', 40, 192.00, 'NEW', 5, 34200, []], [223, 6, 'NVDA', 'BUY', 25, null, 'FILLED', 1, 34200, [[25, 131.60, 0.25, 1]]], [224, 2, 'AAPL', 'SELL', 15, 195.00, 'CANCELLED', '2026-04-01 00:00:00', 0, []],
    [225, 3, 'NVDA', 'BUY', 11, 131.10, 'FILLED', 0, 34240, [[7, 131.02, 0.07, 1], [4, 131.05, 0.04, 2]]], [226, 4, 'JPM', 'BUY', 10, null, 'FILLED', 3, 40000, [[10, 200.00, null, 1]]], [227, 4, 'JPM', 'SELL', 10, null, 'FILLED', 6, 40000, [[10, 201.00, null, 1]]],
    [228, 4, 'SHEL', 'BUY', 500, 26.00, 'CANCELLED', 8, 40000, []], [229, 4, 'SHEL', 'BUY', 400, 25.00, 'NEW', 8, 40000, []], [230, 1, 'NVDA', 'BUY', 40, 136.51, 'NEW', 10, 40000, []], [231, 1, 'GLD', 'BUY', 79, null, 'CANCELLED', 11, 40000, []], [232, 4, 'GLD', 'BUY', 135, null, 'PARTIAL', 12, 40000, [[35, 186.20, 0.35, 1]]],
  ],
};

/* The rows of the website: in 'b' somebody has no alert at all, somebody has two roles, and the biggest user_id is not the newest user. */
const SITE = {
  a: {
    users: [[1, 'mia@desk.example', 'Mia', 1, '2026-01-02'], [2, 'ben@desk.example', 'Ben', 1, '2026-01-05'], [3, 'asha@desk.example', 'Asha', 1, '2026-01-05'], [4, 'noor@desk.example', 'Noor', 0, '2026-01-07'], [5, 'leo@desk.example', 'Leo', 1, '2026-01-12']],
    roles: [[1, 'admin'], [2, 'user']], user_roles: [[1, 1], [1, 2], [2, 2], [3, 2], [4, 2]],
    price_alerts: [[55, 1, 'AAPL', 'above', 200, null], [56, 2, 'MSFT', 'below', 400, '2026-01-08 10:15:00'], [57, 3, 'AAPL', 'above', 195, null], [58, 2, 'NVDA', 'above', 140, null], [59, 3, 'GLD', 'below', 180, null], [60, 2, 'AAPL', 'above', 195, null], [61, 4, 'XOM', 'above', 110, null], [62, 1, 'NVDA', 'below', 125, '2026-01-09 14:02:00']],
    watchlist: [[1, 'AAPL', '2026-01-02'], [1, 'NVDA', '2026-01-03'], [2, 'MSFT', '2026-01-05'], [2, 'NVDA', '2026-01-06'], [2, 'AAPL', '2026-01-08'], [3, 'AAPL', '2026-01-05'], [3, 'GLD', '2026-01-09'], [4, 'XOM', '2026-01-07']],
    signals: [[901, 'breakout', 'AAPL', '2026-01-12 09:31:00'], [902, 'volume', 'NVDA', '2026-01-12 09:40:00'], [903, 'breakout', 'GLD', '2026-01-12 10:05:00'], [904, 'gap', 'MSFT', '2026-01-12 10:05:00'], [905, 'volume', 'AAPL', '2026-01-12 11:20:00']],
    subscriptions: [[1, 'breakout'], [1, 'gap'], [1, 'volume'], [2, 'volume'], [3, 'breakout'], [4, 'gap']],
    sessions: [['s-3f9a', 2, '2026-01-12 08:55:00', '2026-01-12 16:55:00'], ['s-71c0', 1, '2026-01-12 07:30:00', '2026-01-12 15:30:00'], ['s-a4d2', 2, '2026-01-10 09:00:00', '2026-01-10 17:00:00'], ['s-c8e1', 3, '2026-01-12 09:10:00', '2026-01-12 17:10:00'], ['s-e05b', 4, '2026-01-12 09:00:00', '2026-01-12 17:00:00']],
    audit_log: [[1, '2026-01-05 09:00:00', 1, 'create_user', 'user:2'], [2, '2026-01-05 09:02:00', 1, 'create_user', 'user:3'], [3, '2026-01-07 11:30:00', 1, 'create_user', 'user:4'], [4, '2026-01-12 09:20:00', 1, 'switch_off', 'user:4']],
  },
  b: {
    users: [[1, 'mia@desk.example', 'Mia', 1, '2026-02-02'], [2, 'ben@desk.example', 'Ben', 0, '2026-02-10'], [3, 'asha@desk.example', 'Asha', 1, '2026-02-03'], [6, 'omar@desk.example', 'Omar', 1, '2026-02-20'], [7, 'tess@desk.example', 'Tess', 1, '2026-02-04'], [8, 'ravi@desk.example', 'Ravi', 0, '2026-02-21']],
    roles: [[1, 'admin'], [2, 'user'], [3, 'analyst']], user_roles: [[1, 1], [2, 2], [3, 2], [3, 3], [6, 1], [6, 2], [8, 1]],
    price_alerts: [[70, 3, 'AAPL', 'above', 200, null], [71, 3, 'AAPL', 'below', 200, null], [72, 1, 'SAP', 'above', 160, '2026-03-03 09:30:00'], [73, 2, 'AAPL', 'above', 200, null], [74, 7, 'GLD', 'below', 180, '2026-03-04 12:00:00'], [75, 7, 'NVDA', 'above', 140, null], [76, 3, 'MSFT', 'above', 420, '2026-03-05 15:59:59'], [77, 2, 'NVDA', 'above', 139.99, null], [78, 1, 'NVDA', 'above', 140, null], [79, 3, 'NVDA', 'above', 140, null]],
    watchlist: [[3, 'AAPL', '2026-02-03'], [3, 'MSFT', '2026-02-03'], [3, 'NVDA', '2026-02-28'], [1, 'SAP', '2026-02-02'], [2, 'AAPL', '2026-02-10'], [2, 'NVDA', '2026-02-11'], [7, 'GLD', '2026-02-04'], [7, 'NVDA', '2026-02-04'], [8, 'AAPL', '2026-02-21']],
    signals: [[950, 'volume', 'GLD', '2026-03-10 09:30:00'], [951, 'gap', 'AAPL', '2026-03-10 09:30:00'], [952, 'volume', 'NVDA', '2026-03-10 13:00:00'], [953, 'breakout', 'NVDA', '2026-03-10 13:00:00'], [954, 'gap', 'SAP', '2026-03-10 15:45:00'], [955, 'reversal', 'AAPL', '2026-03-10 15:50:00']],
    subscriptions: [[1, 'gap'], [3, 'gap'], [3, 'volume'], [2, 'breakout'], [7, 'reversal'], [7, 'volume'], [7, 'breakout'], [8, 'gap']],
    sessions: [['s-0a11', 3, '2026-03-10 07:00:00', '2026-03-10 15:00:00'], ['s-0b22', 3, '2026-03-10 09:00:00', '2026-03-10 17:00:00'], ['s-0c33', 2, '2026-03-10 09:00:00', '2026-03-10 17:00:00'], ['s-0d44', 6, '2026-03-09 09:00:00', '2026-03-09 17:00:00'], ['s-0e55', 7, '2026-03-10 04:00:00', '2026-03-10 12:00:00']],
    audit_log: [[10, '2026-02-10 09:00:00', 1, 'create_user', 'user:2'], [11, '2026-02-20 10:00:00', 6, 'create_user', 'user:8'], [12, '2026-03-01 10:00:00', 6, 'switch_off', 'user:2'], [13, '2026-03-02 10:00:00', 1, 'change_role', 'user:6']],
  },
};
export function rows(variant = 'a') {
  const b = variant === 'b', next = rng(b ? 77 : 20260105), days = weekdays(b ? '2026-03-02' : '2026-01-05', 24, b ? [] : ['2026-01-19']);
  const out = { instruments: INSTRUMENTS.map((r) => [...r]), traders: TRADERS.map((r) => [...r]) };
  if (b) { out.instruments.find((r) => r[0] === 'JPM')[2] = null; out.traders = [[1, 'Asha', 'Rates', null, '2015-04-01'], [2, 'Ben', 'Equities', 1, '2018-09-17'], [3, 'Chen', 'Equities', 2, '2020-01-06'], [4, 'Dina', 'Macro', 1, '2020-01-06'], [5, 'Eli', 'Macro', 4, '2021-03-01'], [6, 'Farah', 'Equities', 3, '2024-08-05'], [7, 'Gus', 'Rates', null, '2025-11-03'], [8, 'Hana', 'Equities', 6, '2026-02-02']]; }
  out.orders = []; out.fills = []; const when = (d, sec) => (typeof d === 'string' ? d : at(days[d], sec));
  for (const [id, tr, sym, side, qty, lim, status, d, sec, fills] of ORDERS[variant]) { out.orders.push([id, tr, sym, side, qty, lim, status, when(d, sec)]); for (const [q, p, fee, later] of fills) out.fills.push([0, id, q, p, fee, typeof later === 'string' ? later : when(d, sec + later)]); }
  out.fills.sort((x, y) => (x[5] < y[5] ? -1 : x[5] > y[5] ? 1 : 0)).forEach((f, i) => { f[0] = (b ? 901 : 501) + i; }); // numbered in time order
  // Daily bars: a random walk, with a missing day, a missing volume and a repeated close.
  const start = b ? { AAPL: [188, 0.1], NVDA: [131, -0.2], GLD: [185.5, 0.1], SAP: [150, 0], XOM: [105, 0.1] } : { AAPL: [190, 0.24], MSFT: [411.5, -0.05], NVDA: [130, 0.35], XOM: [105, 0.09], GLD: [185.2, 0.03] }; const vol = { AAPL: 0.012, MSFT: 0.01, NVDA: 0.022, XOM: 0.011, GLD: 0.006, SAP: 0.014 };
  out.prices = [];
  for (const [sym, [s0, drift]] of Object.entries(start)) {
    let c = s0;
    days.forEach((d, i) => {
      const v0 = vol[sym], pull = (s0 + drift * i - c) * 0.35, o = r2(c * (1 + (next() - 0.5) * v0 * 0.6)); c = i % 11 === 10 ? c : r2(o + pull + o * (next() - 0.5) * v0 * 2); if (b && sym === 'AAPL' && i === 7) c = o;
      const hi = r2(Math.max(o, c) * (1 + next() * v0 * 0.5)), lo = r2(Math.min(o, c) * (1 - next() * v0 * 0.5)), v = Math.round((sym === 'AAPL' ? 52000 : sym === 'NVDA' ? 91000 : 21000) * (0.7 + next() * 0.7));
      if ((sym === 'XOM' && i === 6) || (sym === 'GLD' && (i === 3 || i === 12 || i === 13)) || (sym === 'SAP' && i > 0) || (b && sym === 'GLD' && i === 17)) return; if (b && sym === 'XOM' && (i < 1 || i > 20)) return;
      out.prices.push([sym, d, o, hi, lo, c, (sym === 'NVDA' && i === 4) || (sym === 'GLD' && i === 9) ? null : v]);
    });
  }
  if (b) { // the two highest closes of NVDA are each reached twice, and it rose on as many days as AAPL
    const of = (s) => out.prices.filter((r) => r[0] === s), nvda = of('NVDA'), ups = (l) => l.filter((r) => r[5] > r[2]).length, put = (r, c) => { r[5] = c; r[3] = Math.max(r[3], c); r[4] = Math.min(r[4], c); };
    const [first, second] = [...new Set(nvda.map((r) => r[5]))].sort((x, y) => y - x), free = nvda.filter((r) => r[5] < second); put(free.at(-1), first); put(free.at(-3), second);
    for (const r of nvda) { const d = ups(of('AAPL')) - ups(nvda); if (d > 0 && r[5] <= r[2]) r[2] = r2(r[5] - 0.1); else if (d < 0 && r[5] > r[2]) r[2] = r2(r[5] + 0.1); r[3] = Math.max(r[3], r[2]); r[4] = Math.min(r[4], r[2]); }
  }
  // Quotes for the first days, uneven in time, with one landing exactly on a fill.
  out.quotes = []; const qs = b ? [['NVDA', 131], ['AAPL', 188.2], ['GLD', 185.8]] : [['AAPL', 190.4], ['MSFT', 412], ['XOM', 105]];
  for (const [sym, p0] of qs) for (const d of [0, 1, 2]) { let p = p0 * (1 + d * 0.004), t = 34200; for (let k = 0; k < 6; k++) { out.quotes.push([sym, at(days[d], t), r2(p - 0.02 - next() * 0.05), r2(p + 0.02 + next() * 0.05)]); t += k === 0 && !b && d === 0 && sym === 'AAPL' ? 17 : 5 + Math.floor(next() * next() * 9000); p *= 1 + (next() - 0.5) * 0.004; } }
  if (b) out.quotes.push(['SAP', at(days[1], 35701), 149.80, 150.00], ['MSFT', at(days[2], 0), 409.80, 410.00]); // exactly five minutes before a fill, exactly at a fill
  // Exchange prints: a few busy minutes, some empty ones, and two prints in the same millisecond.
  out.ticks = []; let tid = b ? 5000 : 1000;
  for (const [sym, p0, n] of b ? [['NVDA', 131, 14], ['SAP', 150, 9]] : [['AAPL', 190.4, 22], ['MSFT', 412, 14]]) { let p = p0, t = 34200; for (let k = 0; k < n; k++) { const sap = b && sym === 'SAP'; if (k !== 5 && !(sap && (k === 1 || k === n - 1))) t += k === 8 ? 190 : sap && k === 3 ? 60 : Math.round(next() * 45000) / 1000; p = r2(p * (1 + (next() - 0.5) * 0.0016)); out.ticks.push([++tid, sym, at(days[0], Math.round(t * 1000) / 1000), p, b && k === 5 ? 900 : 10 * (1 + Math.floor(next() * 20))]); } }
  out.fundamentals = b ? [['AAPL', '2025-09-30', '2026-03-03', 1.40], ['AAPL', '2025-12-31', '2026-03-04', 2.10], ['AAPL', '2025-12-31', '2026-03-12', 2.05], ['NVDA', '2025-12-31', '2026-03-02', 0.90], ['GLD', '2025-12-31', '2026-03-31', 0]]
    : [['AAPL', '2025-06-30', '2025-07-31', 1.40], ['AAPL', '2025-09-30', '2025-10-30', 1.46], ['AAPL', '2025-12-31', '2026-01-15', 2.18], ['AAPL', '2025-09-30', '2026-01-28', 1.31], ['MSFT', '2025-09-30', '2025-10-24', 3.30], ['MSFT', '2025-12-31', '2026-01-22', 3.42], ['NVDA', '2025-10-31', '2025-11-20', 0.78], ['XOM', '2025-09-30', '2025-10-31', 1.92], ['XOM', '2025-12-31', '2026-02-02', 1.67], ['XOM', '2025-12-31', '2026-02-05', 1.60]];
  out.index_members = b ? [['AAPL', '2026-03-03', null], ['MSFT', '2026-03-10', null], ['SHEL', '2010-01-04', '2026-03-05'], ['NVDA', '2026-03-05', null], ['GLD', '2015-01-05', '2018-01-05'], ['GLD', '2026-03-10', null]] : [['AAPL', '1982-11-30', null], ['MSFT', '1994-06-01', null], ['XOM', '1957-03-04', '2026-01-14'], ['NVDA', '2026-01-14', null], ['JPM', '1975-06-30', null], ['SHEL', '2005-07-20', '2020-08-31'], ['SHEL', '2026-01-20', null]];
  out.splits = b ? [['AAPL', '2026-03-10', 2], ['AAPL', '2026-03-24', 5]] : [['NVDA', '2026-01-14', 4], ['AAPL', '2026-01-27', 2]];
  out.fx_rates = weekdays(b ? '2026-03-02' : '2026-01-05', 10).flatMap((d, i) => [['EUR', d, 1.08 + i * 0.0015], ['GBP', d, 1.27 - i * 0.002]].filter(([c]) => !(c === 'GBP' && i % 4 === 2)).map(([c, dd, r]) => [c, dd, Math.round(r * 1e6) / 1e6]));
  out.accounts = b ? [[1, 'Asha', 40], [2, 'Ben', 0], [3, 'Chen', 900.5], [4, 'Dina', 200], [5, 'Eli', 200.5], [6, 'Farah', 249.5], [7, 'Gus', 250]] : [[1, 'Asha', 1000], [2, 'Ben', 250], [3, 'Chen', 75.5]];
  Object.assign(out, SITE[variant]);
  return out;
}

const sqlValue = (v) => (v === null ? 'NULL' : typeof v === 'number' ? String(v) : `'${v.replace(/'/g, "''")}'`);
/* Tables a question needs, parents first. */
export function closure(names) { const out = []; const add = (n) => { if (!TABLES[n]) throw new Error(`Unknown table ${n}`); Object.values(TABLES[n].fk || {}).forEach(add); if (!out.includes(n)) out.push(n); }; names.forEach(add); return out; }
const mixed = (list, seed) => { const next = rng(seed), l = [...list]; for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(next() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; };
/* mix 0 stores the rows of 'b' shuffled, mix 1 backwards. */
export function ddl(dialect, names, variant = 'a', mix = 0) {
  const data = rows(variant); if (variant === 'b') for (const n of closure(names)) data[n] = mix ? data[n].reverse() : mixed(data[n], 11 + n.length); const ms = dialect === 'tsql', key = ms ? 'ms' : 'pg', pre = ms ? 'dbo.' : '';
  return closure(names).map((n) => {
    const t = TABLES[n]; const cols = Object.entries(t.cols).map(([c, d]) => `  ${c} ${(Array.isArray(d) ? d[0] : d)[key]}${ms || !Array.isArray(d) ? (Array.isArray(d) ? ' NULL' : ' NOT NULL') : ''}`);
    cols.push(`  CONSTRAINT pk_${n} PRIMARY KEY (${t.pk.join(', ')})`); for (const [c, ref] of Object.entries(t.fk || {})) cols.push(`  CONSTRAINT fk_${n}_${c} FOREIGN KEY (${c}) REFERENCES ${pre}${ref} (${TABLES[ref].pk[0]})`); if (t.check) cols.push(`  CONSTRAINT ck_${n} CHECK (${t.check})`);
    return `CREATE TABLE ${pre}${n} (\n${cols.join(',\n')}\n);\nINSERT INTO ${pre}${n} (${Object.keys(t.cols).join(', ')}) VALUES\n${data[n].map((r) => `  (${r.map(sqlValue).join(', ')})`).join(',\n')};`;
  }).join('\n');
}
/* What the page shows about a table. */
export const describe = (dialect, name) => ({ name, about: TABLES[name].about, cols: Object.entries(TABLES[name].cols).map(([c, d]) => ({ name: c, type: (Array.isArray(d) ? d[0] : d)[dialect === 'tsql' ? 'ms' : 'pg'], optional: Array.isArray(d), key: TABLES[name].pk.includes(c) })) });
/* Rows as the database would print them: 190.50 and not 190.5. */
export const preview = (name) => { const cols = Object.values(TABLES[name].cols).map((d) => Number(/,\s*(\d+)\)/.exec((Array.isArray(d) ? d[0] : d).pg)?.[1])); return { columns: Object.keys(TABLES[name].cols), rows: rows('a')[name].map((r) => r.map((v, i) => (typeof v === 'number' && cols[i] ? v.toFixed(cols[i]) : v))) }; };
