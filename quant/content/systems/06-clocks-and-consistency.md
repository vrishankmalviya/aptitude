---
title: Clocks and consistency
about: Two clocks never agree, and two copies are never equally old
minutes: 40
tables:
---
"What was the price when we sent the order?" sounds like a simple question. To answer it you must know whose clock was used, in which unit and time zone, and how old your copy of the price was. Each of these has cost firms money.

## Two kinds of clock

The **wall clock** tells the date and time. Somebody sets it, and it can jump, even backwards. The **steady clock** only runs forward. It has no date, but it is right for durations:

```py run
import time

start = time.monotonic()                 # a steady clock
time.sleep(0.05)
print("took more than 0.04 seconds:", time.monotonic() - start > 0.04)
print("never goes backwards:", time.get_clock_info("monotonic").monotonic)
print("the wall clock may:  ", time.get_clock_info("time").adjustable or not time.get_clock_info("time").monotonic)
```
```out
took more than 0.04 seconds: True
never goes backwards: True
the wall clock may:   True
```

In C++ they are `std::chrono::system_clock` and `std::chrono::steady_clock`. The rule: a timeout, a pause or a measured time never uses the wall clock. A time that you store or show to a human always does.

## Two machines never agree

Each computer has its own clock, and they drift apart. With the usual correction over the network they differ by milliseconds, with special hardware by much less. European rules ask for [100 microseconds](https://safran-navigation-timing.com/mifid-ii-clock-sync-requirements) from firms that trade at high frequency.

So a fill can carry an **earlier** time than its order, if two machines wrote them down. Nothing is broken. But never sort events of two machines by time and believe the order. Use the sequence numbers of the exchange, or an id that points to the cause.

## A time is a number with a unit

A computer keeps a time as the number of seconds, milliseconds, microseconds or nanoseconds since 1 January 1970. The unit is not written next to it. Count the digits: today it is 10, 13, 16 or 19.

And the number needs enough room:

```py run
import math

now = 1_772_000_000.123456789                     # seconds as a float
print("a float is this coarse:", round(math.ulp(now) * 1e9, 1), "ns")
print("after a trip through a float:", int(1_772_000_000_123_456_789 / 1e9 * 1e9))
```
```out
a float is this coarse: 238.4 ns
after a trip through a float: 1772000000123456768
```

Nanoseconds belong into a 64-bit whole number. Know your tools: Python's `datetime` stops at microseconds, `datetime` in SQL Server rounds to steps of about 3 milliseconds, and its `datetime2` goes down to 100 nanoseconds.

## Store UTC, show local time

An offset such as "New York is 5 hours behind" is true for some weeks and wrong for others. And the continents do not switch on the same day:

```py run
from datetime import datetime
from zoneinfo import ZoneInfo

for day in (6, 9, 30):
    opening = datetime(2026, 3, day, 9, 30, tzinfo=ZoneInfo("America/New_York"))
    print(f"{opening:%d %B}: New York opens at",
          f"{opening.astimezone(ZoneInfo('UTC')):%H:%M} UTC,",
          f"{opening.astimezone(ZoneInfo('Europe/London')):%H:%M} in London")
```
```out
06 March: New York opens at 14:30 UTC, 14:30 in London
09 March: New York opens at 13:30 UTC, 13:30 in London
30 March: New York opens at 13:30 UTC, 14:30 in London
```

For three weeks in March everything between New York and London happens an hour earlier, seen from London. Strategies, reports and night jobs fail on exactly these days. Name the zone, never the offset, and let the library know the rules.

In autumn one hour happens **twice**. On 1 November 2026 there are two different moments with the local time 01:30 in New York. Stored in local time, nobody can tell them apart.

## Some data comes late

The time at which something happened and the time at which you hear of it are different things. A bar for 10:00 to 10:01 is finished at 10:01, but trades of that minute may still arrive a second later.

So you have to decide how long to wait. A short wait gives quick bars that are sometimes wrong, a long one gives correct bars that come late. Write the rule down, count what still arrives after it, and look at this count every day. If your research uses the corrected bars and your strategy sees the quick ones, you have a leak.

## The copy is a little older

Large databases have one machine for writing and several copies for reading. The copies follow a moment later. So this can happen: you book a trade, you ask for the position, and the trade is not there.

The same is true for every cache. Three rules help:

1. Decisions about money read from the original.
2. Every copy carries its own time, so that the reader sees how old it is.
3. If you have just written something, use what you have written, not what the copy says.

## Three times for each message

Write down when the exchange sent it, when it reached your machine, and when you were done with it. Then the differences tell you who is slow:

| Grows | Means |
|---|---|
| arrived minus sent | the line, or one of the clocks |
| done minus arrived | your program |
| sent minus the message before | nothing happens in the market, or the feed is dead |

> "How do you measure the time from a price to your order?" On **one** machine, with one steady clock, as close to the network as possible, and you report percentiles. If somebody subtracts the times of two machines, ask how well the two clocks agree.

# Practice

## How fine is a double
medium | 5 | floating point, timestamps
kind: number
answer: 238.42
tolerance: 0.6
unit: nanoseconds

Your program stores times as seconds since 1970 in a `double`. In 2026 this is about 1.77 billion. A double has 53 binary digits. How many nanoseconds lie between one such number and the next?

### Question
A double can only store certain numbers. Near 1.77 billion, how far apart are they?

### Logic
1. 1.77 billion lies between 2 to the power of 30 (1.07 billion) and 2 to the power of 31 (2.15 billion).
2. In this range the 53 binary digits start at the place worth 2^30. The last one is worth 2^(30 - 52) = 2^(-22).
3. 2^(-22) seconds = 0.000000238 seconds = 238 nanoseconds.

### Code
```py
import math

print(math.ulp(1.77e9) * 1e9)
```
Two trades that are 100 nanoseconds apart can get the same time. In a hash table or in a sort, this changes the order of events. For whole nanoseconds use a 64-bit integer.

## Seconds or nanoseconds
easy | 7 | timestamps, units

A time comes from another system as a whole number since 1 January 1970, but nobody knows in which unit. Write `to_ns(t)`, which returns it in nanoseconds. For all years from 2002 to 2261, seconds have 10 digits, milliseconds 13, microseconds 16 and nanoseconds 19. Anything else is an error: raise `ValueError` in Python, throw `std::invalid_argument` in C++.

```py starter
def to_ns(t):
    return t
```
```py tests
to_ns(1772000000) == 1772000000000000000
to_ns(1772000000123) == 1772000000123000000
to_ns(1772000000123456) == 1772000000123456000
to_ns(1772000000123456789) == 1772000000123456789
raises(ValueError, lambda: to_ns(20260309))  # a date written as a number
raises(ValueError, lambda: to_ns(0))
raises(ValueError, lambda: to_ns(-1772000000))
```
```cpp starter
#include <cstdint>

std::int64_t to_ns(std::int64_t t) {
    return t;
}
```
```cpp tests
to_ns(1772000000) == 1772000000000000000
to_ns(1772000000123) == 1772000000123000000
to_ns(1772000000123456) == 1772000000123456000
to_ns(1772000000123456789) == 1772000000123456789
throws<std::invalid_argument>([] { to_ns(20260309); })  // a date written as a number
throws<std::invalid_argument>([] { to_ns(0); })
throws<std::invalid_argument>([] { to_ns(-1772000000); })
```

### Question
1772000000 has 10 digits, so it is in seconds, and you multiply by a billion. 20260309 has 8 digits. It is probably the date 2026-03-09, and to read it as a time would give a day in 1970.

### Logic
1. Try the four units: a factor of a billion for seconds, a million for milliseconds, a thousand for microseconds, and one for nanoseconds.
2. For each unit there is a range of valid numbers. In seconds it goes from 1,000,000,000 up to, but not including, 10,000,000,000. For the next units both limits are a thousand times higher.
3. If the number is in the range, multiply it and return.
4. If no range fits, it is an error. Never guess.

### Code
```py
def to_ns(t):
    low, factor = 10 ** 9, 10 ** 9
    while factor:
        if low <= t < 10 * low:
            return t * factor
        low, factor = low * 1000, factor // 1000
    raise ValueError(f"not a time in a known unit: {t}")
```
```cpp
#include <cstdint>
#include <stdexcept>
#include <string>

std::int64_t to_ns(std::int64_t t) {
    constexpr std::int64_t thousand = 1000, million = 1'000'000, billion = 1'000'000'000;
    struct Unit { std::int64_t lowest, factor; };
    for (const auto& [lowest, factor] : {Unit{billion, billion}, Unit{billion * thousand, million},
                                         Unit{billion * million, thousand}, Unit{billion * billion, 1}})
        if (t >= lowest && t / 10 < lowest) return t * factor;
    throw std::invalid_argument("not a time in a known unit: " + std::to_string(t));
}
```
The C++ version compares `t / 10` with the lower limit, because ten times the last limit does not fit into 64 bits. Nanoseconds themselves fit until the year 2262. Better than any test of the digits is a name that says it: `sent_ns`, `created_ms`.

## Minus fifty-nine minutes
easy | 6 | clocks, durations, debugging
kind: bug

The stopwatch measures how long a data load takes. One night in autumn it reported minus 59 minutes, and the alarm for slow loads stayed silent. `clock.wall()` returns the time of day, `clock.steady()` a counter that only runs forward, both in seconds. Click the wrong line, then fix the class.

```py given
class FakeClock:
    """A clock for tests. The wall clock can be set, the steady one cannot."""
    def __init__(self, wall=7200.0, steady=500.0):
        self._wall, self._steady = wall, steady

    def wall(self): return self._wall
    def steady(self): return self._steady

    def passes(self, seconds):
        self._wall += seconds
        self._steady += seconds

    def somebody_sets_it(self, by):
        self._wall += by
```
```py buggy
class Stopwatch:
    def __init__(self, clock):
        self.now = clock.wall  #!bug
        self.start = self.now()

    def seconds(self):
        """Seconds since the start."""
        return self.now() - self.start
```
```py tests
c = FakeClock(); w = Stopwatch(c)
c.passes(60)
w.seconds() == 60
c.somebody_sets_it(-3600)
w.seconds() == 60  # setting the clock takes no time
c.passes(5)
w.seconds() == 65
```

### Question
The clock of the machine was set back by an hour while the load was running. Which of the two clocks notices that?

### Logic
The wall clock is a statement about the date. It changes when somebody corrects it, and it can go backwards. A duration needs a clock that only moves forward, so use `clock.steady`.

### Code
```py
class Stopwatch:
    def __init__(self, clock):
        self.now = clock.steady
        self.start = self.now()

    def seconds(self):
        """Seconds since the start."""
        return self.now() - self.start
```
In real Python that is `time.monotonic()` or `time.perf_counter()`, in C++ `std::chrono::steady_clock`. The same mistake with `datetime.now()` in local time happens every autumn, on every machine.

## When New York opens
medium | 9 | time zones, AT TIME ZONE
lang: sql
tables: prices

The exchange opens at 09:30 in New York. Your servers run on UTC. For each trading day of AAPL in `prices`, show `trade_date` and the opening as a UTC timestamp called `open_utc`, sorted by day. It must also be right after the clocks have changed in March.

### Question
In winter, 09:30 in New York is 14:30 UTC. From 9 March 2026 on it is 13:30. The rows you see are all from the winter. The hidden rows are from March.

### Logic
1. Add the time of day to the date. That gives a timestamp without a zone: 09:30 on that day, nothing more.
2. Say where this is meant: `AT TIME ZONE 'America/New_York'`. Now it is an exact moment.
3. Show this moment as seen from UTC: again `AT TIME ZONE`, with `'UTC'`.

The same words do two different things. Applied to a time without a zone they give it one, applied to a moment they show it in a zone.

### Code
```sql
SELECT trade_date,
       (trade_date + TIME '09:30') AT TIME ZONE 'America/New_York' AT TIME ZONE 'UTC' AS open_utc
FROM prices
WHERE symbol = 'AAPL'
ORDER BY trade_date;
```
`+ INTERVAL '5 hours'` gives the same answer all winter, and is wrong from 9 March 2026 on. In SQL Server the words are the same, but the zone is called `'Eastern Standard Time'`, in summer too.

## Asking the copy
easy | 5 | replication, consistency
kind: interleave

The program stores its new position 100 in the main database and then reads it back. But the read goes to a copy that follows a moment later. Find an order in which the program believes that it has no position.

```threads
shared main = 0
shared copy = 0
shared seen = -1
goal The program does not see what it has just written.
thread the program
main = 100 | write position = 100 to the main database
seen = copy | read the position from the copy
thread the copy
copy = main | catch up with the main database
broken when seen !== 100
```

### Question
What is in the copy between the writing and the catching up?

### Logic
1. The program writes 100 into the main database.
2. Before the copy has caught up, the program reads. The copy still says 0.
3. Now the copy catches up, too late.

It also goes wrong if the copy catches up **before** the write. Then it has nothing to copy yet.

### Code
```py
class Positions:
    """Reads from the copy, but never something older than its own last write."""
    def __init__(self, main, copy):
        self.main, self.copy, self.version = main, copy, 0

    def store(self, qty):
        self.version = self.main.write(qty)          # returns the new version number

    def load(self):
        version, qty = self.copy.read()
        return qty if version >= self.version else self.main.read()[1]
```
The number tells the program whether the copy is new enough for it. For limits and orders skip the copy completely and ask the main database.

## Where the clock ran backwards
medium | 8 | LAG, sequence numbers
lang: tsql

`feed_log` holds messages with the sequence number of the exchange and the time that our machine wrote next to it. The numbers are always right. Find every message whose time is **earlier** than that of the message before it. Show `seq`, the time of the message before as `previous_time`, `received`, and how many milliseconds the clock went back as `ms_back`, sorted by `seq`.

```tsql setup
CREATE TABLE feed_log (seq int NOT NULL PRIMARY KEY, received datetime2(3) NOT NULL);
INSERT INTO feed_log VALUES
(1, '2026-01-05 14:30:00.120'), (2, '2026-01-05 14:30:00.480'), (3, '2026-01-05 14:30:01.005'),
(4, '2026-01-05 14:30:00.250'), (5, '2026-01-05 14:30:00.900'), (7, '2026-01-05 14:30:00.900'),
(8, '2026-01-05 14:30:00.875'), (9, '2026-01-05 14:30:02.000');
```

### Question
Message 4 has the time 00.250, but message 3 before it has 01.005. The clock was set back by at least 755 milliseconds. Message 7 has the same time as 5, and that is fine.

### Logic
1. Sort by the sequence number, not by the time. The time is what you want to check.
2. `LAG` gives each row the time of the row before. The number 6 is missing, and `LAG` simply takes 5.
3. Keep the rows whose own time is smaller. A window function cannot stand in `WHERE`, so compute it in a CTE first.
4. `DATEDIFF_BIG` or `DATEDIFF` in milliseconds from the own time to the earlier row gives a positive number.

### Code
```tsql
WITH steps AS (
    SELECT seq, received, LAG(received) OVER (ORDER BY seq) AS previous_time
    FROM feed_log
)
SELECT seq, previous_time, received, DATEDIFF(millisecond, received, previous_time) AS ms_back
FROM steps
WHERE received < previous_time
ORDER BY seq;
```
Run such a check once a day on every machine that writes times. And when you sort events for a backtest, sort by the sequence number first.

## Bars that wait for latecomers
hard | 16 | event time, watermarks, windows

Trades arrive with the time at which they **happened**, and some arrive late. Write a class `Bars(size, lateness)`:

- Bars begin at multiples of `size`. A trade at time `t` belongs to the bar that begins at `t - t % size`.
- After each trade, compute the watermark: the largest trade time seen so far, minus `lateness`. Every bar whose end (`start + size`) is not later than the watermark is finished.
- `add(time, qty)` returns the bars that this trade has finished, as `(start, total)`, the oldest first. Only bars with at least one trade exist.
- A trade for a bar that is already finished is not used. It is counted in `too_late`.
- `flush()` finishes and returns all other bars.

```py starter
class Bars:
    def __init__(self, size, lateness):
        self.size, self.lateness, self.too_late = size, lateness, 0

    def add(self, time, qty):
        return []

    def flush(self):
        return []
```
```py tests
b = Bars(60, 5)
b.add(10, 100) == []
b.add(61, 50) == []  # the first bar could still get latecomers until 65
b.add(58, 30) == []  # one of them
b.add(65, 5) == [(0, 130)]
b.add(59, 999) == []  # too late
b.too_late == 1
b.add(200, 1) == [(60, 55)]
b.flush() == [(180, 1)]
c = Bars(10, 0)
c.add(9, 1) == []
c.add(35, 2) == [(0, 1)]
c.add(31, 3) == []
c.add(29, 4) == []  # no trade came for 20 to 30, but the time is over
c.too_late == 1
c.flush() == [(30, 5)]
```
```cpp given
#include <map>
#include <utility>
#include <vector>

using Done = std::vector<std::pair<long, long>>;      // start and total
```
```cpp starter
class Bars {
public:
    Bars(long size, long lateness) : size_(size), lateness_(lateness) {}
    Done add(long time, long qty) { return {}; }
    Done flush() { return {}; }
    long too_late = 0;

private:
    long size_, lateness_;
};
```
```cpp tests
Bars b(60, 5);
b.add(10, 100).empty()
b.add(61, 50).empty()  // the first bar could still get latecomers until 65
b.add(58, 30).empty()  // one of them
b.add(65, 5) == Done{{0, 130}}
b.add(59, 999).empty()  // too late
b.too_late == 1
b.add(200, 1) == Done{{60, 55}}
b.flush() == Done{{180, 1}}
Bars c(10, 0);
c.add(9, 1).empty()
c.add(35, 2) == Done{{0, 1}}
c.add(31, 3).empty()
c.add(29, 4).empty()  // no trade came for 20 to 30, but the time is over
c.too_late == 1
c.flush() == Done{{30, 5}}
```

### Question
With a size of 60 and a lateness of 5, the bar from 0 to 60 stays open until somebody has seen a trade at 65 or later. The trade at 58 arrives after the one at 61, and still counts. The trade at 59 arrives after 65, and does not.

### Logic
1. Keep the open bars in a table from start to total, and the largest time seen.
2. For a new trade compute the start of its bar. If the end of this bar is not later than the **current** watermark, the bar is finished: count the trade as too late.
3. Otherwise add its quantity to the bar.
4. Raise the largest time if the trade is newer, and compute the new watermark.
5. Take out all open bars whose end is not later than the watermark, the oldest first.
6. Before the first trade there is no watermark. Start with minus infinity.

### Code
```py
class Bars:
    def __init__(self, size, lateness):
        self.size, self.lateness, self.too_late = size, lateness, 0
        self.open, self.watermark = {}, float("-inf")

    def add(self, time, qty):
        start = time - time % self.size
        if start + self.size <= self.watermark:
            self.too_late += 1
            return []
        self.open[start] = self.open.get(start, 0) + qty
        self.watermark = max(self.watermark, time - self.lateness)
        return self._finish(self.watermark)

    def flush(self):
        return self._finish(float("inf"))

    def _finish(self, until):
        ready = sorted(s for s in self.open if s + self.size <= until)
        return [(s, self.open.pop(s)) for s in ready]
```
```cpp
#include <algorithm>
#include <limits>

class Bars {
public:
    Bars(long size, long lateness) : size_(size), lateness_(lateness) {}

    Done add(long time, long qty) {
        const long start = time - time % size_;
        if (start + size_ <= watermark_) {
            ++too_late;
            return {};
        }
        open_[start] += qty;
        watermark_ = std::max(watermark_, time - lateness_);
        return finish(watermark_);
    }
    Done flush() { return finish(std::numeric_limits<long>::max()); }

    long too_late = 0;

private:
    Done finish(long until) {
        Done out;
        while (!open_.empty() && open_.begin()->first + size_ <= until) {
            out.push_back(*open_.begin());
            open_.erase(open_.begin());
        }
        return out;
    }

    long size_, lateness_, watermark_ = std::numeric_limits<long>::min();
    std::map<long, long> open_;
};
```
If nothing is traded, the watermark stands still and the last bar never ends. So real systems also let a clock push it forward. Tools such as Flink and Kafka Streams have exactly these two settings: the size of the window, and how long it waits.
