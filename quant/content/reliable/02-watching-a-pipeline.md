---
title: Watching a pipeline
about: Know that it runs, that it is on time, and that its numbers make sense, before anybody asks
minutes: 40
tables:
---
A program that crashes loudly is easy. Somebody sees it and repairs it. The expensive failures are quiet: the job that has not started since Tuesday, the feed that repeats its last price, the model that uses its default value for everything. This module is about making silence loud.

## Silence is an alarm

Most monitoring waits for bad news. But a job that never starts sends no bad news. So turn it around: each job reports that it is **done**, and a second program complains if the report does not come in time.

```py run
def silent(expected, last_seen, now):
    """expected: job -> how many minutes may pass between two reports."""
    never = float("-inf")
    return [job for job, limit in expected.items() if now - last_seen.get(job, never) > limit]

expected = {"prices": 10, "positions": 5, "risk": 60}
last_seen = {"prices": 598, "positions": 540}           # minutes since midnight
print(silent(expected, last_seen, now=600))
```
```out
['positions', 'risk']
```

`positions` has been quiet for an hour, and `risk` has never reported at all. The second case is the important one: the function goes through the list of what **should** be there, not through what has arrived.

The program that watches must not run on the same machine as the jobs. Otherwise they die together, and nobody says a word.

## Four numbers for each step

You do not need a large system to start. Let each step write one row when it ends:

1. when it ended
2. how long it took
3. how many rows came in and how many went out
4. how many rows were put aside

With these four you can answer nearly every question of the next morning, above all this one: "In which step did it go wrong?"

## Trust the data, not the job

"Success" only means that the program did not crash. Perhaps it loaded yesterday's file once more. So ask the **result**: what is the newest date in the table?

```sql run
CREATE TABLE loaded (symbol text, trade_date date);
INSERT INTO loaded VALUES ('AAPL', '2026-01-08'), ('AAPL', '2026-01-09'), ('MSFT', '2026-01-08'), ('MSFT', '2026-01-09'),
                          ('XOM', '2026-01-08');

SELECT symbol, MAX(trade_date) AS newest,
       DATE '2026-01-09' - MAX(trade_date) AS days_behind
FROM loaded
GROUP BY symbol
ORDER BY days_behind DESC, symbol;
```
```out
CREATE TABLE
INSERT 5
| symbol | newest | days_behind |
| XOM | 2026-01-08 | 1 |
| AAPL | 2026-01-09 | 0 |
| MSFT | 2026-01-09 | 0 |
```

The table as a whole is up to date. XOM is not. Look at the parts, never only at the total.

## Compare with the usual

"More than 10,000 rows" is a limit that is wrong next year. Better limits come from the last weeks: the median of the same weekday, the usual duration, the usual share of missing values. Use the median, because one bad day must not move it. And think of the calendar: half days, holidays and the last Friday of the quarter are strange and correct.

## An alarm is a letter to a person

Every alarm wakes somebody up or teaches somebody to ignore alarms. On 1 August 2012 Knight Capital lost more than 460 million dollars in 45 minutes. Before the market opened that morning, its system had sent [97 emails](https://www.sec.gov/news/press-release/2013-222) that pointed to the mistake. They were not designed as alarms, and nobody acted on them.

A good alarm says four things: what is wrong, since when, how bad it is, and what to do first. If there is nothing to do, it belongs in a report and not in the night.

- Alarm on what hurts ("orders wait 2 seconds"), not on what might be a cause ("the processor is busy").
- One problem, one alarm. If the network is down, nobody needs 300 messages.
- Not at the first blip, and not off at the first good value. The practice set has this as a task.

## A budget for failures

"It must always work" is not a goal, because it cannot be reached. Agree on a number. Then you know how much failure you can afford, and you can spend it on purpose, for example on a risky release:

| Works | Down per 30 days |
|---|---|
| 99% | 7.2 hours |
| 99.9% | 43 minutes |
| 99.99% | 4.3 minutes |

If the budget of the month is used up, stop changing things and repair.

## Logs you can ask

Write one event per line, as data and not as prose, and give each order an id that it keeps through all programs. Then its whole story is one search away:

```py run
import json

log = []
def event(order_id, step, **facts):
    log.append(json.dumps({"order": order_id, "step": step, **facts}))

event("a-17", "signal", score=0.8)
event("a-18", "signal", score=0.3)
event("a-17", "risk", ok=True, position=300)
event("a-17", "sent", venue="X", ms=1.9)
event("a-18", "risk", ok=False, reason="limit")

for line in log:
    if json.loads(line)["order"] == "a-17":
        print(line)
```
```out
{"order": "a-17", "step": "signal", "score": 0.8}
{"order": "a-17", "step": "risk", "ok": true, "position": 300}
{"order": "a-17", "step": "sent", "venue": "X", "ms": 1.9}
```

| If you want to know | Look at |
|---|---|
| does it run at all? | time since the last report |
| is it on time? | end of the job, age of the newest data |
| is it complete? | rows in, rows out, rows put aside |
| does it make sense? | medians and shares against the last weeks |
| what happened to **this** order? | the log, by id |

> "The strategy lost money today. Is it a bug or the market?" Do not guess. Say that you go through the steps in order (data, features, signal, orders, fills, costs) and look for the first number that is not like the days before. For this answer the numbers must already be there.

# Practice

## Three nines
easy | 4 | availability, error budget
kind: number
answer: 43.2
tolerance: 0.05
unit: minutes

You have promised that the risk service works 99.9 percent of the time. How many minutes may it be down in a month of 30 days?

### Question
What share of the time may it be down? How many minutes does the month have?

### Logic
1. 30 days have 30 times 24 times 60 = 43,200 minutes.
2. 0.1 percent may be lost.
3. 43,200 times 0.001 = 43.2 minutes.

### Code
```py
print(30 * 24 * 60 * (1 - 0.999))
```
A person who has to wake up, open a laptop and understand the problem needs most of that for a single incident. From three nines on, the first reaction must come from a program.

## The symbols that went quiet
medium | 9 | LEFT JOIN, freshness
lang: sql
tables: instruments, prices

The price table looks fine as a whole. Find the instruments that it has forgotten. Show each `symbol` of `instruments` whose newest `trade_date` in `prices` is **older** than the newest date of the whole table, or which has no prices at all. Add `last_day` and `days_behind`, both `NULL` if there are no prices. Those without any prices come first, then the largest gap, then the symbol.

### Question
The newest date of the whole table is the measure for everybody. A symbol whose own newest date is the same is fine and does not appear. A symbol that has never had a price is the worst case, and a normal join would not even show it.

### Logic
1. Start with `instruments`, because it knows who should be there.
2. `LEFT JOIN` the prices, group by symbol, and take the newest date. Without prices it is `NULL`.
3. Get the newest date of the whole table with a small subquery.
4. Subtract the dates. In Postgres the difference of two dates is a number of days.
5. Keep the groups whose date is missing or smaller. A comparison with `NULL` is not true, so you must ask for `IS NULL` yourself.

### Code
```sql
SELECT i.symbol,
       MAX(p.trade_date) AS last_day,
       (SELECT MAX(trade_date) FROM prices) - MAX(p.trade_date) AS days_behind
FROM instruments i
LEFT JOIN prices p ON p.symbol = i.symbol
GROUP BY i.symbol
HAVING MAX(p.trade_date) IS NULL
    OR MAX(p.trade_date) < (SELECT MAX(trade_date) FROM prices)
ORDER BY days_behind DESC NULLS FIRST, i.symbol;
```
In Postgres `DESC` puts `NULL` first anyway. Write `NULLS FIRST` all the same, so that the reader knows it is wanted.

## It got faster when it broke
medium | 9 | metrics, survivorship, debugging
kind: bug

Every minute the monitor computes how long the pricing service takes for 90 percent of the requests. One day half of the requests got no answer at all, and the chart showed the **best** value of the year. A request without an answer has `None`. Click the line that hides the problem, then fix the function: such a request counts with the full time limit.

```py buggy
def p90(times, limit):
    """times: milliseconds per request, None if there was no answer within `limit`.
    Returns the time that 90 percent of the requests stay within."""
    values = sorted(t for t in times if t is not None)  #!bug
    if not values:
        return None
    return values[-(-len(values) * 9 // 10) - 1]
```
```py tests
p90([5, 1, 2, 3, 4, 6, 7, 8, 9, 10], 1000) == 9
p90([5, None, 2, None, 3, None, 2, None, 4, None], 1000) == 1000
p90([None] * 5, 1000) == 1000  # the service is dead
p90([3] * 19 + [None], 1000) == 3
p90([], 1000) == None  # nobody asked
p90([7], 1000) == 7
```

### Question
If the service dies completely, which requests are left in `values`? What does the monitor show then?

### Logic
The function throws away all requests without an answer. These are exactly the bad ones. What remains are the quick survivors, and so the number gets better while the service gets worse.

A request without an answer did not take zero time and did not take no time. It took **at least** the limit. So put the limit in its place, and then compute as before. An empty minute, with no requests at all, is a different case and stays `None`.

### Code
```py
def p90(times, limit):
    """times: milliseconds per request, None if there was no answer within `limit`.
    Returns the time that 90 percent of the requests stay within."""
    values = sorted(limit if t is None else t for t in times)
    if not values:
        return None
    return values[-(-len(values) * 9 // 10) - 1]
```
It is survivorship bias again, this time in a monitor. Also show the share of requests without an answer as a number of its own. And decide what an empty minute means: in the middle of the trading day, no requests at all is an alarm too.

## An alarm with patience
medium | 10 | state machine, hysteresis

A single bad value should not wake anybody, and a single good one should not end the alarm. Write a class `Alarm(on_after, off_after)`. `feed(bad)` gets one measurement at a time. It returns `"on"` when `on_after` bad ones have come in a row and the alarm was off, `"off"` when `off_after` good ones have come in a row and the alarm was on, and otherwise `None` (Python) or an empty text (C++).

```py starter
class Alarm:
    def __init__(self, on_after, off_after):
        self.on_after, self.off_after = on_after, off_after

    def feed(self, bad):
        return "on" if bad else "off"
```
```py tests
a = Alarm(3, 2)
[a.feed(x) for x in (True, True, False, True, True, True, True)] == [None, None, None, None, None, "on", None]
[a.feed(x) for x in (False, True, False, False, False)] == [None, None, None, "off", None]
b = Alarm(1, 1)
[b.feed(x) for x in (False, True, True, False)] == [None, "on", None, "off"]
c = Alarm(2, 5)
[c.feed(True), c.feed(True)] + [c.feed(False) for _ in range(5)] == [None, "on", None, None, None, None, "off"]
```
```cpp starter
#include <string>

class Alarm {
public:
    Alarm(int on_after, int off_after) : on_after_(on_after), off_after_(off_after) {}
    std::string feed(bool bad) { return bad ? "on" : "off"; }

private:
    int on_after_, off_after_;
};
```
```cpp tests
#include <vector>
auto run = [](Alarm& a, std::vector<bool> values) { std::string out; for (bool v : values) { const std::string s = a.feed(v); out += s.empty() ? "." : s; } return out; };
Alarm a(3, 2);
run(a, {true, true, false, true, true, true, true}) == ".....on."
run(a, {false, true, false, false, false}) == "...off."
Alarm b(1, 1);
run(b, {false, true, true, false}) == ".on.off"
Alarm c(2, 5);
run(c, {true, true, false, false, false, false, false}) == ".on....off"
```

### Question
With `Alarm(3, 2)`: two bad values, then a good one. The count starts again. Then three bad ones in a row, and the third one switches the alarm on. The fourth bad one says nothing new.

### Logic
1. Remember whether the alarm is on, and how many values in a row speak **against** the present state.
2. While the alarm is off, bad values speak against it. While it is on, good values do.
3. If a value agrees with the present state, set the count to 0.
4. Otherwise add 1. When the count reaches the limit for this direction, change the state, set the count to 0, and report the new state.

### Code
```py
class Alarm:
    def __init__(self, on_after, off_after):
        self.on_after, self.off_after = on_after, off_after
        self.on, self.against = False, 0

    def feed(self, bad):
        if bad == self.on:
            self.against = 0
            return None
        self.against += 1
        if self.against < (self.off_after if self.on else self.on_after):
            return None
        self.on, self.against = not self.on, 0
        return "on" if self.on else "off"
```
```cpp
#include <string>

class Alarm {
public:
    Alarm(int on_after, int off_after) : on_after_(on_after), off_after_(off_after) {}

    std::string feed(bool bad) {
        if (bad == on_) {
            against_ = 0;
            return "";
        }
        if (++against_ < (on_ ? off_after_ : on_after_)) return "";
        on_ = !on_;
        against_ = 0;
        return on_ ? "on" : "off";
    }

private:
    int on_after_, off_after_, against_ = 0;
    bool on_ = false;
};
```
Two different limits, one for on and one for off, are called hysteresis. A thermostat works the same way. The price is time: an alarm after three bad minutes comes two minutes later. For a wrong position two minutes are too long, so use 1 there.

## Started, but never finished
medium | 10 | NOT EXISTS, monitoring
lang: tsql

Jobs write into `job_log` when they start and when they end. It is now `2026-01-05 19:00`. Find the runs that have started and not ended, and have been going on for **more than** 30 minutes. Show `job_name`, `run_id`, `started_at` and `minutes_running`, the longest first.

```tsql setup
CREATE TABLE job_log (job_name varchar(20) NOT NULL, run_id int NOT NULL, event varchar(10) NOT NULL, logged_at datetime2(0) NOT NULL);
INSERT INTO job_log VALUES
('load prices', 1, 'start', '2026-01-05 18:00'), ('load prices', 1, 'end', '2026-01-05 18:04'),
('load fills', 2, 'start', '2026-01-05 18:05'),
('positions', 3, 'start', '2026-01-05 18:20'), ('positions', 3, 'end', '2026-01-05 18:55'),
('risk', 4, 'start', '2026-01-05 18:30'),
('report', 5, 'start', '2026-01-05 18:45'),
('load fx', 6, 'start', '2026-01-04 18:10'), ('load fx', 6, 'error', '2026-01-04 18:12');
```
```tsql hidden
INSERT INTO job_log VALUES ('margin', 7, 'start', '2026-01-05 18:29'), ('limits', 8, 'start', '2026-01-05 18:28');
```

### Question
Run 2 has been going on for 55 minutes. Run 4 started exactly 30 minutes ago, which is not more than 30. Run 6 wrote an error and never an end. It counts as not ended, and it is the worst case in the list.

### Logic
1. Take all rows with the event `start`.
2. For each, ask whether there is **no** row with the event `end` and the same run. That is `NOT EXISTS`.
3. Compute the minutes between the start and the given time with `DATEDIFF`, and keep those above 30.
4. Sort by the start: the oldest has been running longest.

### Code
```tsql
DECLARE @now datetime2(0) = '2026-01-05 19:00';

SELECT s.job_name, s.run_id, s.logged_at AS started_at,
       DATEDIFF(minute, s.logged_at, @now) AS minutes_running
FROM job_log AS s
WHERE s.event = 'start'
  AND NOT EXISTS (SELECT 1 FROM job_log AS e WHERE e.run_id = s.run_id AND e.event = 'end')
  AND DATEDIFF(minute, s.logged_at, @now) > 30
ORDER BY s.logged_at;
```
A report about finished runs shows none of them. For a monitor the interesting rows are always the missing ones, so you will often need `NOT EXISTS` or a `LEFT JOIN`.

## The day it began
hard | 14 | LATERAL, median, anomaly detection
lang: sql

`job_runs` holds for each job and day how many rows were loaded. For each job find the **first** day on which it loaded less than half of the usual number. The usual number is the median of the five runs before, and it only counts if there are at least three earlier runs. Show `job`, `run_date`, `rows_loaded` and `usual`, sorted by job. Jobs without such a day do not appear.

```sql setup
CREATE TABLE job_runs (job varchar(20), run_date date, rows_loaded integer);
INSERT INTO job_runs VALUES
('prices', '2026-01-05', 5000), ('prices', '2026-01-06', 5010), ('prices', '2026-01-07', 4990), ('prices', '2026-01-08', 5020), ('prices', '2026-01-09', 2600),
('prices', '2026-01-12', 2400), ('prices', '2026-01-13', 2300), ('prices', '2026-01-14', 2200),
('fills', '2026-01-05', 900), ('fills', '2026-01-06', 100), ('fills', '2026-01-07', 950), ('fills', '2026-01-08', 870), ('fills', '2026-01-09', 910), ('fills', '2026-01-12', 400), ('fills', '2026-01-13', 390),
('fx', '2026-01-05', 12), ('fx', '2026-01-06', 12), ('fx', '2026-01-07', 12), ('fx', '2026-01-08', 12),
('news', '2026-01-05', 300), ('news', '2026-01-06', 20), ('news', '2026-01-07', 10);
```
```sql hidden
INSERT INTO job_runs
SELECT job, DATE '2026-01-04' + n::integer, loaded
FROM (VALUES ('half', ARRAY[100, 100, 100, 50, 49]), ('early', ARRAY[100, 100, 100, 10]), ('longer', ARRAY[10, 10, 10, 100, 100, 100, 40])) AS j (job, l),
     unnest(l) WITH ORDINALITY AS u (loaded, n)
ORDER BY n DESC;
```

### Question
For `prices` the usual number on 9 January is 5005, and 2600 is more than half of it. On 12 January it loads 2400, which is less than half of 5000. So 12 January is the day. For `fills` the bad 6 January does not count, because there was only one run before it. For `news` there are never three earlier runs when it breaks.

### Logic
1. For each run you need its five runs before. A window with `ROWS BETWEEN 5 PRECEDING AND 1 PRECEDING` would fit, but Postgres has no median as a window function.
2. So use `LATERAL`: a subquery that runs once for each row and may use its values. Inside, take the earlier runs of the same job, the newest first, at most five.
3. Over these compute the median with `percentile_cont(0.5)` and count them.
4. Keep the runs with at least three earlier ones and fewer rows than half of the median.
5. Of these take the first day per job with `DISTINCT ON`.

### Code
```sql
SELECT DISTINCT ON (r.job) r.job, r.run_date, r.rows_loaded, before.usual
FROM job_runs r
CROSS JOIN LATERAL (
    SELECT percentile_cont(0.5) WITHIN GROUP (ORDER BY last_five.rows_loaded) AS usual, COUNT(*) AS runs
    FROM (
        SELECT b.rows_loaded
        FROM job_runs b
        WHERE b.job = r.job AND b.run_date < r.run_date
        ORDER BY b.run_date DESC
        LIMIT 5
    ) last_five
) before
WHERE before.runs >= 3
  AND r.rows_loaded < before.usual / 2
ORDER BY r.job, r.run_date;
```
Look at `prices` again. After three bad days the median itself is low, and the monitor falls silent, because bad has become usual. So compare with runs that were **good**, or keep the alarm on until a person says that the new level is right.
