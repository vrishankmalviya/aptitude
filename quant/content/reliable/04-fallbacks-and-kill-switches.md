---
title: Fallbacks and kill switches
about: Decide in advance what happens when something fails, limit the damage, and be able to stop at once
minutes: 45
tables:
---
Things will fail. The question is only what the program does then: something you have thought about in peace, or something that happens to come out of the code. In trading the difference can be the whole company.

## Which way should it fail

Write down for each input what happens if it is missing. There are only a few choices:

| Missing | Sensible fallback | Why |
|---|---|---|
| live price of a share | do not trade this share | every guess can be traded against you |
| news score of the model | 0, "no opinion", and smaller positions | the other signals still work |
| yesterday's volatility | the value from the day before | it changes slowly |
| the position | stop everything | without it no limit can be checked |

The dangerous fallback is the one that looks like a normal value. If the price is missing and the code uses 0, the share looks free, and the program wants to buy all of it.

```py run
prices = {"AAPL": 190.5}

def shares_for(symbol, dollars, prices):
    price = prices.get(symbol, 0.01)          # "never divide by zero"
    return int(dollars / price)

print("AAPL:", shares_for("AAPL", 10_000, prices))
print("MSFT:", shares_for("MSFT", 10_000, prices))
```
```out
AAPL: 52
MSFT: 1000000
```

Somebody wanted to avoid a crash and has built something worse. `None` and an exception are honest. An invented number is not.

## The last good value, with an age

For things that change slowly, the last good value is a fine fallback, for a limited time. And the caller must be able to see that it is one:

```py run
class LastGood:
    def __init__(self, most_age):
        self.most_age, self.value, self.at = most_age, None, None

    def get(self, now, load):
        try:
            self.value, self.at = load(), now
            return self.value, "fresh"
        except (OSError, ValueError) as e:
            if self.at is None or now - self.at > self.most_age:
                raise RuntimeError("no value that is young enough") from e
            return self.value, f"{now - self.at} minutes old"

def broken():
    raise OSError("connection refused")

vol = LastGood(most_age=60)
print(vol.get(0, lambda: 0.21))
print(vol.get(45, broken))
try:
    print(vol.get(90, broken))
except RuntimeError as e:
    print(e)
```
```out
(0.21, 'fresh')
(0.21, '45 minutes old')
no value that is young enough
```

Count how often the fallback is used and show the number. A fallback that nobody notices becomes the normal state.

## A fuse

If a service is down, asking it again and again makes everything worse. You wait for each timeout, and the service cannot recover under the load. A **circuit breaker** works like the fuse at home:

- **closed**: everything normal. Errors in a row are counted.
- **open**: after too many errors, calls are refused at once, without trying.
- **half open**: after a while a single call may try. If it works, the breaker closes. If not, it opens again.

## Limits that know nothing about the strategy

The last check before an order leaves the house should be simple, small, and written by somebody else than the strategy. It does not ask whether the order is clever, only whether it can be right:

- not more than so many shares and so much money in one order
- the price not too far from the last market price
- the position after this order within its limit
- not more than so many orders per second
- not the same order twice

In the United States brokers have to have such checks. The [first case](https://www.sec.gov/news/press-release/2013-222) under that rule was Knight Capital.

## Forty-five minutes

In the last days of July 2012 Knight put new code on its order routers, a few servers each day. [One of the eight was forgotten](https://www.jrvarma.in/blog/Y2013/Knight-Capital.html), and nobody checked it a second time. The new code used a flag that had once had another meaning. When the flag was switched on for the opening of 1 August, seven servers did the right thing. On the eighth it woke up an old function that was no longer in use. This function was meant to stop once an order was filled, but a change in 2005 had broken that, and nobody had tested it since.

In 45 minutes the router sent more than four million orders while it tried to fill 212, and Knight lost over 460 million dollars.

What could have stopped it:

- a limit on orders per second or on the total position, anywhere behind the router
- a program that checks that all servers run the same code
- the deletion of code that nobody uses, and never a second meaning for an old flag
- one button that stops everything, and somebody who may press it without asking

## The red button

A kill switch is more than a flag. Think through what it has to do:

1. No new orders. The check sits at the **last** place before the exchange, not in the strategy.
2. Cancel all open orders, and wait for the confirmation.
3. Decide about the positions. Selling everything at once can be the worst thing you can do. "Stop and call a person" is often better.
4. Stay off. Only a person switches it on again, never a restart of the program.

It must also work if the strategy hangs, so it runs as a program of its own. And one thing more: if the switch itself cannot be read, that counts as **pressed**.

```py run
def may_trade(read_switch):
    try:
        return read_switch() == "on"             # anything else means no
    except Exception:
        return False

print(may_trade(lambda: "on"), may_trade(lambda: "off"), may_trade(lambda: ""), may_trade(lambda: 1 / 0))
```
```out
True False False False
```

## Smaller before nothing

Between "all" and "nothing" there are useful steps: trade half the size, only reduce positions, no new symbols. Write them down as states with clear conditions. Going down happens automatically and at once. Going up needs calm and, from the lowest step, a person. The practice set has this as a task.

## Try it on purpose

A fallback that has never run does not work. That is not pessimism, it is experience: the backup file has an old format, the password has changed, the alarm goes to somebody who left. So pull the plug on purpose, first in a test, then on a quiet day while everybody watches.

| Ask about each part | A good answer |
|---|---|
| what if it is missing? | a decision, written down |
| what if it is wrong, but plausible? | a limit behind it |
| who can stop it, how fast? | anybody on the desk, within seconds |
| does it start again by itself? | no |
| when did we last try this? | a date |

> "Your model service has just died in the middle of the day. What happens?" Say what the system does in the first second without any person: no new positions, open orders cancelled. Then the first minute with a person, and only then how you find the cause.

# Practice

## Zero is not a price
easy | 5 | missing values, fallbacks, debugging
kind: bug

If the feed has no price for a symbol, it sends `None`. The risk report then showed a position of 5 million dollars as harmless, and the limit check was happy. Click the line that hides the missing price, then fix the function: it should raise a `ValueError` whose text contains the symbol, but only if you really hold something of it.

```py buggy
def exposure(positions, prices):
    """Sum of the absolute values of all positions, in dollars."""
    total = 0.0
    for symbol, qty in positions.items():
        price = prices.get(symbol) or 0.0  #!bug
        total += abs(qty) * price
    return total
```
```py tests
exposure({"AAPL": 100, "MSFT": -50}, {"AAPL": 190.0, "MSFT": 410.0}) == 39500.0
exposure({}, {}) == 0.0
raises(ValueError, lambda: exposure({"AAPL": 100, "MSFT": 5000}, {"AAPL": 190.0, "MSFT": None}))
raises(ValueError, lambda: exposure({"AAPL": 100}, {}))
exposure({"AAPL": 100, "MSFT": 0}, {"AAPL": 190.0, "MSFT": None}) == 19000.0  # nothing held, nothing to worry about
def text_for(positions, prices):
    try:
        exposure(positions, prices)
    except ValueError as e:
        return str(e)
"MSFT" in text_for({"MSFT": -5000}, {"AAPL": 190.0})
```

### Question
What is `None or 0.0`? What does the position add to the sum then? For a risk report, is it better to be too low or to say "I do not know"?

### Logic
`or 0.0` turns a missing price into a price of zero. A position whose price is unknown then counts as no risk at all. That is the opposite of careful.

Get the price without a replacement. If the position is zero, go on, because its price does not matter. If the price is missing, raise an error that names the symbol.

### Code
```py
def exposure(positions, prices):
    """Sum of the absolute values of all positions, in dollars."""
    total = 0.0
    for symbol, qty in positions.items():
        if qty == 0:
            continue
        price = prices.get(symbol)
        if price is None:
            raise ValueError(f"no price for {symbol}, position {qty}")
        total += abs(qty) * price
    return total
```
`x or default` has a second trap: it also replaces a real 0, an empty text and an empty list. Write `if x is None` if you mean missing.

## A fuse for a service
medium | 11 | state machine, circuit breaker

Write a class `Breaker(limit, pause)`. Before each call the program asks `allow(now)`, and afterwards it reports `report(now, ok)`.

- **Closed** in the beginning: every call is allowed. After `limit` failures **in a row** it opens. A success sets the count back to 0.
- **Open**: nothing is allowed until `pause` seconds have passed since it opened. Then `allow` says yes **once**, for a trial, and no to everybody else until the result of the trial is reported.
- If the trial works, the breaker is closed again and the count is 0. If it fails, it opens for another `pause` from that moment.

Reports that arrive while it is open and no trial is running are ignored.

```py starter
class Breaker:
    def __init__(self, limit, pause):
        self.limit, self.pause = limit, pause

    def allow(self, now):
        return True

    def report(self, now, ok):
        pass
```
```py tests
b = Breaker(3, 10)
b.report(1, False); b.report(2, False); b.report(3, True); b.report(4, False); b.report(5, False)
b.allow(5) == True  # never three in a row
b.report(6, False)
b.allow(7) == False
b.report(8, True)
b.allow(9) == False  # a late answer does not close it
b.allow(15) == False
b.allow(16) == True  # the trial
b.allow(16) == False
b.allow(40) == False  # the trial has not come back yet
b.report(41, False)
b.allow(50) == False
b.allow(51) == True
b.report(52, True)
[b.allow(52), b.allow(52)] == [True, True]
b.report(53, False); b.report(54, False)
b.allow(54) == True  # the count started again at 0
b.report(55, False)
b.allow(55) == False
```
```cpp starter
class Breaker {
public:
    Breaker(int limit, long pause) : limit_(limit), pause_(pause) {}
    bool allow(long now) { return true; }
    void report(long now, bool ok) {}

private:
    int limit_;
    long pause_;
};
```
```cpp tests
Breaker b(3, 10);
b.report(1, false), b.report(2, false), b.report(3, true), b.report(4, false), b.report(5, false);
b.allow(5) == true  // never three in a row
b.report(6, false);
b.allow(7) == false
b.report(8, true);
b.allow(9) == false  // a late answer does not close it
b.allow(15) == false
b.allow(16) == true  // the trial
b.allow(16) == false
b.allow(40) == false  // the trial has not come back yet
b.report(41, false);
b.allow(50) == false
b.allow(51) == true
b.report(52, true);
b.allow(52) && b.allow(52)
b.report(53, false), b.report(54, false);
b.allow(54) == true  // the count started again at 0
b.report(55, false);
b.allow(55) == false
```

### Question
With `Breaker(3, 10)`: the third failure in a row comes at second 6. So from 6 on it is open. At 16 one call may try. While this call is on its way, all others hear no.

### Logic
1. There are three states. Remember which one it is, the number of failures in a row, and the time at which it opened.
2. `allow`: closed means yes. Open means no, unless the pause is over. Then change to "trial" and say yes. In the state "trial" always say no, because somebody else is already trying.
3. `report` while closed: a success sets the count to 0. A failure adds 1, and at the limit the breaker opens.
4. `report` during a trial: a success closes, with the count at 0. A failure opens again, with the new time.
5. `report` while open: a late answer of an old call. Ignore it.

### Code
```py
class Breaker:
    def __init__(self, limit, pause):
        self.limit, self.pause = limit, pause
        self.state, self.failed, self.opened = "closed", 0, 0

    def allow(self, now):
        if self.state == "open" and now - self.opened >= self.pause:
            self.state = "trial"
            return True
        return self.state == "closed"

    def report(self, now, ok):
        if self.state == "open":
            return
        if ok:
            self.state, self.failed = "closed", 0
            return
        self.failed += 1
        if self.state == "trial" or self.failed >= self.limit:
            self.state, self.opened = "open", now
```
```cpp
class Breaker {
public:
    Breaker(int limit, long pause) : limit_(limit), pause_(pause) {}

    bool allow(long now) {
        if (state_ == State::open && now - opened_ >= pause_) {
            state_ = State::trial;
            return true;
        }
        return state_ == State::closed;
    }

    void report(long now, bool ok) {
        if (state_ == State::open) return;
        if (ok) {
            state_ = State::closed;
            failed_ = 0;
        } else if (++failed_ >= limit_ || state_ == State::trial) {
            state_ = State::open;
            opened_ = now;
        }
    }

private:
    enum class State { closed, open, trial } state_ = State::closed;
    int limit_, failed_ = 0;
    long pause_, opened_ = 0;
};
```
One hole is left: if the trial never reports back, the breaker stays shut for ever. In real code the trial has a time limit, and a timeout counts as a failure.

## The last gate before the exchange
medium | 12 | risk limits, state

Write a class `Gate(max_qty, max_value, max_position, band)`. `check(symbol, side, qty, price, last)` looks at an order before it leaves. `side` is `"B"` or `"S"`, and `last` is the last market price. It returns `"ok"` or the first reason that applies:

1. `"bad order"` if the side is something else, or `qty`, `price` or `last` is not above 0.
2. `"too many shares"` if `qty` is above `max_qty`.
3. `"too much money"` if `qty * price` is above `max_value`.
4. `"price too far away"` if the distance between `price` and `last` is more than the share `band` of `last`.
5. `"position too large"` if the position after this order would be above `max_position` or below `-max_position`. The position per symbol starts at 0, and the gate counts each order that it lets through as filled.

```cpp starter
#include <string>

class Gate {
public:
    Gate(int max_qty, double max_value, int max_position, double band) {}
    std::string check(const std::string& symbol, char side, int qty, double price, double last) { return "ok"; }
};
```
```cpp tests
#include <limits>
const double nan = std::numeric_limits<double>::quiet_NaN();
Gate g(1000, 150000, 1500, 0.05);
g.check("AAPL", 'X', 100, 190, 190) == "bad order"
g.check("AAPL", 'B', -100, 190, 190) == "bad order"
g.check("AAPL", 'B', 100, nan, 190) == "bad order"
g.check("AAPL", 'B', 100, 190, nan) == "bad order"  // without a market price nothing can be checked
g.check("AAPL", 'B', 5000, 190, 190) == "too many shares"
g.check("AAPL", 'B', 1000, 190, 190) == "too much money"
g.check("AAPL", 'B', 100, 210, 190) == "price too far away"
g.check("AAPL", 'S', 100, 170, 190) == "price too far away"
g.check("AAPL", 'B', 700, 190, 190) == "ok"
g.check("AAPL", 'B', 700, 190, 190) == "ok"
g.check("AAPL", 'B', 101, 190, 190) == "position too large"
g.check("AAPL", 'B', 100, 190, 190) == "ok"  // exactly at the limit
g.check("MSFT", 'S', 300, 400, 400) == "ok"  // every symbol counts for itself
g.check("AAPL", 'S', 700, 190, 190) == "ok"
g.check("AAPL", 'B', 701, 190, 190) == "position too large"
```
```py starter
class Gate:
    def __init__(self, max_qty, max_value, max_position, band):
        pass

    def check(self, symbol, side, qty, price, last):
        return "ok"
```
```py tests
nan = float("nan")
g = Gate(1000, 150000, 1500, 0.05)
g.check("AAPL", "X", 100, 190, 190) == "bad order"
g.check("AAPL", "B", -100, 190, 190) == "bad order"
g.check("AAPL", "B", 100, nan, 190) == "bad order"
g.check("AAPL", "B", 100, 190, nan) == "bad order"  # without a market price nothing can be checked
g.check("AAPL", "B", 5000, 190, 190) == "too many shares"
g.check("AAPL", "B", 1000, 190, 190) == "too much money"
g.check("AAPL", "B", 100, 210, 190) == "price too far away"
g.check("AAPL", "S", 100, 170, 190) == "price too far away"
g.check("AAPL", "B", 700, 190, 190) == "ok"
g.check("AAPL", "B", 700, 190, 190) == "ok"
g.check("AAPL", "B", 101, 190, 190) == "position too large"
g.check("AAPL", "B", 100, 190, 190) == "ok"  # exactly at the limit
g.check("MSFT", "S", 300, 400, 400) == "ok"  # every symbol counts for itself
g.check("AAPL", "S", 700, 190, 190) == "ok"
g.check("AAPL", "B", 701, 190, 190) == "position too large"
```

### Question
After two orders for 700 shares each the position is 1,400. Another 101 would make 1,501, which is above 1,500. Another 100 is exactly 1,500 and may pass.

### Logic
1. Check the input first, and ask for what must be true: `qty > 0` and `price > 0` and `last > 0`. Then `nan` fails as well.
2. Go through the reasons in the given order and return at the first one that applies.
3. For the last rule compute the position **after** the order: plus for a purchase, minus for a sale. Compare its absolute value with the limit.
4. Only if everything is fine, store the new position. A refused order must not change anything.

### Code
```cpp
#include <cmath>
#include <string>
#include <unordered_map>

class Gate {
public:
    Gate(int max_qty, double max_value, int max_position, double band)
        : max_qty_(max_qty), max_position_(max_position), max_value_(max_value), band_(band) {}

    std::string check(const std::string& symbol, char side, int qty, double price, double last) {
        if ((side != 'B' && side != 'S') || !(qty > 0 && price > 0 && last > 0)) return "bad order";
        if (qty > max_qty_) return "too many shares";
        if (qty * price > max_value_) return "too much money";
        if (std::abs(price - last) > band_ * last) return "price too far away";
        const int after = position_[symbol] + (side == 'B' ? qty : -qty);
        if (std::abs(after) > max_position_) return "position too large";
        position_[symbol] = after;
        return "ok";
    }

private:
    int max_qty_, max_position_;
    double max_value_, band_;
    std::unordered_map<std::string, int> position_;
};
```
```py
class Gate:
    def __init__(self, max_qty, max_value, max_position, band):
        self.max_qty, self.max_value = max_qty, max_value
        self.max_position, self.band = max_position, band
        self.position = {}

    def check(self, symbol, side, qty, price, last):
        if side not in ("B", "S") or not (qty > 0 and price > 0 and last > 0):
            return "bad order"
        if qty > self.max_qty:
            return "too many shares"
        if qty * price > self.max_value:
            return "too much money"
        if abs(price - last) > self.band * last:
            return "price too far away"
        after = self.position.get(symbol, 0) + (qty if side == "B" else -qty)
        if abs(after) > self.max_position:
            return "position too large"
        self.position[symbol] = after
        return "ok"
```
The gate counts sent orders as filled. That is the careful way: it may refuse too much, but never too little. One question to discuss: if the position is already too large, should an order that makes it smaller pass? Yes, and this version does not allow it.

## One order slips through
medium | 6 | kill switch, race condition
kind: interleave

The strategy asks the kill switch, and then sends its order. At the same time somebody presses the button, which sets the switch and cancels all open orders. Find an order of steps after which an order is still open although the button was pressed and has done its work.

```threads
shared killed = false
shared open = 0
shared answer = null
goal The button has done its work, and an order is still open.
thread strategy
answer = killed | ask: was the button pressed?
open += answer ? 0 : 1 | send the order, if the answer was no
thread button
killed = true | set the switch
open = 0 | cancel all open orders
broken when open > 0
```

### Question
The strategy has already asked and heard "not pressed". What can happen between the answer and the order?

### Logic
1. Let the strategy ask first. The answer is "not pressed".
2. Now the whole work of the button happens: switch set, everything cancelled.
3. The strategy still believes its old answer and sends the order. Nobody will cancel it.

It is the gap between checking and acting, again. More checks in the strategy only make the gap smaller.

### Code
The check must sit where nothing can come between it and the sending. So one single place sends all orders, one after the other, and the button is just another message to **this** place:

```py
def sender(inbox, exchange):
    """The only place that talks to the exchange. inbox is a queue.Queue."""
    killed = False
    while True:
        kind, order = inbox.get()
        if kind == "stop":
            return
        if kind == "kill":
            killed = True
            while exchange.open_orders():
                exchange.cancel_all()
        elif not killed:
            exchange.send(order)
```
After the message `"kill"` no order can leave any more. Note the loop: cancel, and then ask what is still open, until the answer is "nothing". Many exchanges also offer to cancel everything if your connection breaks.

## One step down, one step up
hard | 15 | state machine, hysteresis, fallbacks

A trading system has three modes: `"full"`, `"reduce"` (it only makes positions smaller) and `"halt"`. Every minute it gets the health of all inputs as a list of texts, each `"ok"`, `"late"` or `"dead"`. Write a class `Modes(calm)` with a method `minute(health)` that returns the mode after this minute, and a method `rearm()` for a person. It starts in `"full"`. The rules:

1. If at least one input is dead, or at least half of them are late, the mode becomes `"halt"` at once.
2. If at least one input is late, a system in `"full"` goes to `"reduce"` at once.
3. From `"reduce"` it returns to `"full"` after `calm` minutes in a row in which all inputs were ok.
4. From `"halt"` it never leaves by itself. `rearm()` sets it to `"reduce"`, but only if in the last minute all inputs were ok. It returns whether it did so. In any other mode it does nothing and returns `False`. After it the calm minutes are counted from 0.

An empty list means that nobody knows anything. Treat it as dead.

```py starter
class Modes:
    def __init__(self, calm):
        self.calm = calm

    def minute(self, health):
        return "full"

    def rearm(self):
        return False
```
```py tests
ok, late, dead = ["ok"] * 5, ["ok"] * 4 + ["late"], ["ok"] * 4 + ["dead"]
m = Modes(3)
[m.minute(h) for h in (ok, late, ok, ok, late, ok, ok, ok, ok)] == ["full", "reduce", "reduce", "reduce", "reduce", "reduce", "reduce", "full", "full"]
m.minute(dead) == "halt"
[m.minute(ok) for _ in range(5)] == ["halt"] * 5  # never by itself
m.rearm() == True
[m.minute(ok) for _ in range(3)] == ["reduce", "reduce", "full"]  # the calm minutes in halt do not count
m.rearm() == False
m.minute(["ok", "late"]) == "halt"  # half of them
m.rearm() == False  # the last minute was not calm
m.minute(late) == "halt"
m.rearm() == False
m.minute(ok) == "halt"
m.rearm() == True
m.minute([]) == "halt"
Modes(1).minute(["late", "ok", "ok"]) == "reduce"
n = Modes(2)
n.rearm() == False
```

### Question
With `Modes(3)`, one late input sends the system to `"reduce"`. Two good minutes and then a late one: the count starts again. After three good minutes in a row it is back at `"full"`. A dead input stops it, and then a person is needed.

### Logic
1. In each minute first look at the health alone and put it into one of three classes: bad (dead inputs, half of them late, or an empty list), uneasy (at least one late) and calm.
2. Count the calm minutes in a row. Every other minute sets the count to 0.
3. Bad: the mode is `"halt"`, whatever it was before.
4. Uneasy: `"full"` becomes `"reduce"`. The other two stay as they are.
5. Calm: `"reduce"` becomes `"full"` if the count has reached `calm`. `"halt"` stays.
6. `rearm` needs to know whether the last minute was calm. That is so exactly if the count is above 0. Afterwards set the count to 0, so that the calm minutes in `"halt"` do not count.

### Code
```py
class Modes:
    def __init__(self, calm):
        self.calm, self.mode, self.quiet = calm, "full", 0

    def minute(self, health):
        late = health.count("late")
        if not health or "dead" in health or 2 * late >= len(health):
            self.mode, self.quiet = "halt", 0
        elif late:
            self.quiet = 0
            if self.mode == "full":
                self.mode = "reduce"
        else:
            self.quiet += 1
            if self.mode == "reduce" and self.quiet >= self.calm:
                self.mode = "full"
        return self.mode

    def rearm(self):
        if self.mode != "halt" or self.quiet == 0:
            return False
        self.mode, self.quiet = "reduce", 0
        return True
```
Down in one step, up in small ones, and out of the lowest only with a person. Most safety systems have this shape. If it could leave `"halt"` alone, a feed that comes and goes would switch your trading on and off all day.
