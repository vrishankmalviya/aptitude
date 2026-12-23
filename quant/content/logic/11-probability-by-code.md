---
title: Probability by code
about: Dice, cards, walks and streams, the brainteasers of quant interviews, solved with a few lines
minutes: 40
---
Quant interviews are full of dice, coins and cards. There are three ways to an answer: list all cases, think one step ahead, or let the computer play. If you know all three, you can solve a question one way and check it another way. This also makes you calm in the interview, because you can tell whether your number is plausible.

## List all cases

If all cases are equally likely, the probability is the number of good cases divided by the number of all cases. Two dice, a sum of at least 10:

```py run
from itertools import product

cases = list(product(range(1, 7), repeat=2))
good = [c for c in cases if sum(c) >= 10]
print(len(good), "of", len(cases), good)
```
```out
6 of 36 [(4, 6), (5, 5), (5, 6), (6, 4), (6, 5), (6, 6)]
```

The mistake to avoid: (4, 6) and (6, 4) are two cases. The possible sums 2 to 12 are **not** equally likely.

## Let the computer play

If there are too many cases, play the game many times and count:

```py run
import random

random.seed(7)
def trial():
    return random.randint(1, 6) + random.randint(1, 6) >= 10

for n in (100, 10_000, 200_000):
    share = sum(trial() for _ in range(n)) / n
    error = (share * (1 - share) / n) ** 0.5
    print(f"{n:7d} games: {share:.4f} give or take {error:.4f}")
```
```out
    100 games: 0.1800 give or take 0.0384
  10000 games: 0.1646 give or take 0.0037
 200000 games: 0.1659 give or take 0.0008
```

The exact answer is 1/6 = 0.1667. The error shrinks with the **root** of the number of games. For one more digit you need a hundred times as many. Always give the error together with the estimate.

## Think one step ahead

How many tosses does it take on average until heads comes up twice in a row? Ask what the next toss does. Let `a` be the average number still needed when the last toss was not heads, and `b` when it was heads:

- From `a`: one toss, then with probability 1/2 you are in `b`, otherwise again in `a`.
- From `b`: one toss, then with probability 1/2 you are done, otherwise back in `a`.

So `a = 1 + b/2 + a/2` and `b = 1 + a/2`. You can solve this on paper. Or start with any numbers and put them in again and again:

```py run
a = b = 0.0
for _ in range(200):
    a, b = 1 + b / 2 + a / 2, 1 + a / 2
print(a, b)
```
```out
5.999999999999998 3.999999999999999
```

The answer is 6. Most people guess 4. This way of thinking, "one step, then the same question from a new state", solves random walks, card games and option trees.

## When you may decide

If the player has a choice, work from the end. A die may be rolled twice, and you get the last number. What is that worth? The second roll is worth 3.5 on average. So keep the first if it is more than 3.5, otherwise roll again:

```py run
last = sum(range(1, 7)) / 6
first = sum(max(roll, last) for roll in range(1, 7)) / 6
print(last, first)
```
```out
3.5 4.25
```

At each point the value is the larger of "stop now" and "go on". An American option is priced in exactly this way.

## When you learn something

One day in a hundred is a crash day. An alarm rings on 90 percent of the crash days and on 5 percent of the others. It rings. How likely is a crash? Do not juggle with formulas, imagine 10,000 days:

- 100 crash days, the alarm rings on 90 of them.
- 9,900 other days, it rings on 495.

Of 585 alarms, 90 are real. That is 15 percent. Rare things stay unlikely, even after a good test. This is Bayes' rule, and it is why most "discovered" trading signals are false.

| The question | Way |
|---|---|
| few equally likely cases | list them |
| how long until, what is the chance to reach | one step ahead, equations between states |
| best strategy, what is the game worth | from the end, the larger of stop and go on |
| given that something happened | count in a crowd of 10,000 |
| anything, as a check | simulate, with an error |

> Say an estimate before you compute: "a bit more than 3.5, surely below 6". Then compute. If the result lies outside your own bounds, you have found a mistake before the interviewer does.

# Practice

## The check rings
easy | 5 | Bayes, conditional probability
kind: number
answer: 39.26
tolerance: 0.1
unit: percent

2 percent of all trades contain an error. An automatic check flags 95 percent of the wrong trades, and by mistake also 3 percent of the good ones. A trade is flagged. How likely is it, in percent, that it really contains an error?

### Question
Imagine 10,000 trades. How many are wrong, how many are good, and how many of each are flagged?

### Logic
1. 200 trades are wrong. 95 percent of them are flagged, that is 190.
2. 9,800 are good. 3 percent of them are flagged, that is 294.
3. Together 484 are flagged, and 190 of them are really wrong.
4. 190 / 484 = 39.26 percent.

### Code
```py
wrong, good = 200, 9800
caught, false_alarms = wrong * 0.95, good * 0.03
print(round(100 * caught / (caught + false_alarms), 2))
```
More than half of the alarms are false, although the check looks excellent. To improve it, reduce the 3 percent. Raising the 95 hardly matters.

## Up to three rolls
medium | 7 | expected value, optimal stopping
kind: number
answer: 4.6667
tolerance: 0.005

You may roll a die up to three times. After each roll you can stop and take its number in dollars, or roll again and lose it. What is the game worth on average if you play perfectly?

### Question
With one roll it is worth 3.5. With more rolls it must be more, and it can never be more than 6.

### Logic
1. Begin at the end. The last roll is worth 3.5.
2. Before that you have two rolls left. Keep a 4, 5 or 6, otherwise roll again: (4 + 5 + 6 + 3.5 + 3.5 + 3.5) / 6 = 4.25.
3. With three rolls left, going on is worth 4.25. So keep only a 5 or a 6: (5 + 6 + 4 times 4.25) / 6 = 28 / 6 = 4.6667.

### Code
```py
value = 0
for _ in range(3):
    value = sum(max(roll, value) for roll in range(1, 7)) / 6
print(round(value, 4))
```
The start with 0 is right: with no rolls left the game is worth nothing, so the first round gives 3.5. The more rolls you have left, the pickier you should be.

## All six faces
medium | 7 | expected value, coupon collector
kind: number
answer: 14.7
tolerance: 0.05

You roll a die until every number from 1 to 6 has appeared at least once. How many rolls does that take on average?

### Question
The first roll always brings a new number. The last missing one can take a long time.

### Logic
1. Split the game into six waits: from no number to one, from one to two, and so on.
2. If `k` numbers are still missing, a roll brings a new one with probability `k / 6`.
3. If something happens with probability `p` at each try, it takes `1 / p` tries on average. So this wait takes `6 / k` rolls.
4. Add up: 6/6 + 6/5 + 6/4 + 6/3 + 6/2 + 6/1 = 14.7.

### Code
```py
print(round(sum(6 / missing for missing in range(1, 7)), 2))
```
The last number alone takes 6 rolls on average, more than the first three together. "Waits add up" is allowed because averages can always be added, even when the parts depend on each other.

## The chance to reach the goal
medium | 11 | random walk, gambler's ruin

You start with `start` dollars. In each round you win one dollar with probability `p` and lose one otherwise. You stop when you have `goal` dollars or nothing. Write `chance(start, goal, p)`, the probability that you reach the goal. It must be right to at least six digits.

```py starter
def chance(start, goal, p):
    return start / goal
```
```py tests
near(chance(5, 10, 0.5), 0.5, 1e-6)
near(chance(1, 3, 0.5), 1 / 3, 1e-6)
near(chance(5, 10, 0.49), 0.450159, 1e-6)
near(chance(50, 100, 0.49), 0.119175, 1e-6)  # a small disadvantage adds up
near(chance(10, 20, 0.45), 0.118501, 1e-6)
chance(0, 10, 0.5) == 0
chance(10, 10, 0.3) == 1
```
```cpp starter
double chance(int start, int goal, double p) {
    return static_cast<double>(start) / goal;
}
```
```cpp tests
near(chance(5, 10, 0.5), 0.5, 1e-6)
near(chance(1, 3, 0.5), 1.0 / 3, 1e-6)
near(chance(5, 10, 0.49), 0.450159, 1e-6)
near(chance(50, 100, 0.49), 0.119175, 1e-6)  // a small disadvantage adds up
near(chance(10, 20, 0.45), 0.118501, 1e-6)
chance(0, 10, 0.5) == 0
chance(10, 10, 0.3) == 1
```

### Question
With a fair coin, 50 dollars become 100 in half of all games. With a chance of 49 percent per round it is only 12 percent of the games. Many rounds turn a small disadvantage into a large one.

### Logic
1. Let `c(i)` be the chance when you own `i` dollars. One step ahead: `c(i) = p * c(i + 1) + (1 - p) * c(i - 1)`, with `c(0) = 0` and `c(goal) = 1`.
2. Rewrite it with differences: the step from `i` to `i + 1` is the step from `i - 1` to `i`, multiplied by `(1 - p) / p`.
3. So the steps are 1, r, r², r³ and so on, up to a common factor, with `r = (1 - p) / p`.
4. The chance is the sum of the first `start` steps divided by the sum of all `goal` steps.

That sum works for a fair coin too, where all steps are equal and the answer is `start / goal`.

### Code
```py
def chance(start, goal, p):
    r = (1 - p) / p
    step, total, until_start = 1.0, 0.0, 0.0
    for i in range(goal):
        if i == start:
            until_start = total
        total += step
        step *= r
    return 1.0 if start == goal else until_start / total
```
```cpp
double chance(int start, int goal, double p) {
    const double r = (1 - p) / p;
    double step = 1, total = 0, until_start = 0;
    for (int i = 0; i < goal; ++i) {
        if (i == start) until_start = total;
        total += step;
        step *= r;
    }
    return start == goal ? 1.0 : until_start / total;
}
```
The closed formula is `(1 - r ** start) / (1 - r ** goal)`, but it divides by zero for a fair coin. The other lesson: if the odds are against you, play few large rounds rather than many small ones. If they are in your favour, do the opposite. That is why firms with a tiny edge trade very often.

## The shuffle that is not fair
medium | 9 | shuffling, equal chances, debugging
kind: bug

The function should put the cards into a random order, and every order should be equally likely. It is not. Click the line that is wrong, then fix the function. `rand(n)` returns one of 0 to `n - 1`, all equally likely. The checks go through every possible course of the random numbers.

```py given
from fractions import Fraction

def every_course(play):
    """The exact chance of each result of play(rand), found by trying all random numbers."""
    chances, todo = {}, [()]
    while todo:
        script, used, weight = todo.pop(), 0, Fraction(1)
        class More(Exception): pass
        def rand(n):
            nonlocal used, weight
            if used == len(script):
                todo.extend(script + (i,) for i in range(n))
                raise More
            used, weight = used + 1, weight / n
            return script[used - 1]
        try:
            result = play(rand)
        except More:
            continue
        chances[result] = chances.get(result, 0) + weight
    return chances
```
```py buggy
def shuffled(cards, rand):
    cards = list(cards)
    for i in range(len(cards)):
        j = rand(len(cards))  #!bug
        cards[i], cards[j] = cards[j], cards[i]
    return cards
```
```py tests
two = every_course(lambda rand: "".join(shuffled("AB", rand)));
two == {"AB": Fraction(1, 2), "BA": Fraction(1, 2)}
three = every_course(lambda rand: "".join(shuffled("ABC", rand)));
len(three) == 6
set(three.values()) == {Fraction(1, 6)}
len(every_course(lambda rand: "".join(shuffled("ABCD", rand)))) == 24
shuffled([], lambda n: 0) == []
```

### Question
Three cards have 6 orders. How many different courses can the random numbers of the buggy version take? Can that number be split evenly into 6?

### Logic
Three draws with three possibilities each make 27 equally likely courses. 27 cannot be divided by 6, so some orders must come up more often than others.

A fair shuffle needs a number of courses that is exactly the number of orders. Fix one place after the other: for the last place choose among all cards, for the one before among the remaining ones, and so on. That gives 3 times 2 times 1 = 6 courses, one for each order.

In the loop from the front this means: card `i` may swap with one of the places 0 to `i`.

### Code
```py
def shuffled(cards, rand):
    cards = list(cards)
    for i in range(len(cards)):
        j = rand(i + 1)
        cards[i], cards[j] = cards[j], cards[i]
    return cards
```
This is the shuffle of Fisher and Yates. In 1999 researchers found such an uneven shuffle in the software of online poker rooms. It had a second, worse mistake: the random numbers started from the clock, so there were only 86.4 million possible decks, and the researchers could work out everybody's cards. In real code call `random.shuffle` or `std::shuffle`.

## A fair pick from a stream
medium | 11 | reservoir sampling, streams

Trades arrive one by one, and you do not know how many there will be. At the end you want one of them, all equally likely, and you can remember only one trade at a time. Write `pick(stream, rand)`. `rand(n)` returns one of 0 to `n - 1`, all equally likely. The stream has at least one trade and can be read only once.

```py given
from fractions import Fraction

def every_course(play):
    """The exact chance of each result of play(rand), found by trying all random numbers."""
    chances, todo = {}, [()]
    while todo:
        script, used, weight = todo.pop(), 0, Fraction(1)
        class More(Exception): pass
        def rand(n):
            nonlocal used, weight
            if used == len(script):
                todo.extend(script + (i,) for i in range(n))
                raise More
            used, weight = used + 1, weight / n
            return script[used - 1]
        try:
            result = play(rand)
        except More:
            continue
        chances[result] = chances.get(result, 0) + weight
    return chances
```
```py starter
def pick(stream, rand):
    for x in stream:
        if rand(2) == 0:
            return x
    return x
```
```py tests
every_course(lambda rand: pick(iter("A"), rand)) == {"A": 1}
two = every_course(lambda rand: pick(iter("AB"), rand));
two == {"A": Fraction(1, 2), "B": Fraction(1, 2)}
four = every_course(lambda rand: pick(iter("ABCD"), rand));
set(four.values()) == {Fraction(1, 4)}  # all equally likely
len(four) == 4
```
```cpp given
#include <functional>
#include <map>
#include <string>
#include <vector>

using Rand = std::function<int(int)>;

// The exact chance of each result, found by trying all random numbers.
inline std::map<char, double> every_course(const std::function<char(const Rand&)>& play) {
    std::map<char, double> chances;
    std::vector<std::vector<int>> todo{{}};
    while (!todo.empty()) {
        const std::vector<int> script = todo.back();
        todo.pop_back();
        std::size_t used = 0;
        double weight = 1;
        struct More {};
        try {
            const char result = play([&](int n) {
                if (used == script.size()) {
                    for (int i = 0; i < n; ++i) { todo.push_back(script); todo.back().push_back(i); }
                    throw More{};
                }
                weight /= n;
                return script[used++];
            });
            chances[result] += weight;
        } catch (const More&) {}
    }
    return chances;
}
```
```cpp starter
char pick(const std::string& stream, const Rand& rand) {
    for (char x : stream)
        if (rand(2) == 0) return x;
    return stream.back();
}
```
```cpp tests
near(every_course([](const Rand& r) { return pick("A", r); })['A'], 1)
auto two = every_course([](const Rand& r) { return pick("AB", r); });
near(two['A'], 0.5)
near(two['B'], 0.5)
auto four = every_course([](const Rand& r) { return pick("ABCD", r); });
four.size() == 4
near(four['A'], 0.25)  // all equally likely
near(four['B'], 0.25)
near(four['C'], 0.25)
near(four['D'], 0.25)
```

### Question
If you knew the number of trades, you would draw one number. You do not know it. The starter takes the first trade far too often.

### Logic
1. Remember the first trade. If the stream ended here, it would be right.
2. When the second one comes, replace the remembered trade with probability 1/2. Now both are equally likely.
3. When the third one comes, replace with probability 1/3. The two others share the remaining 2/3 equally, so all three have 1/3.
4. In general the trade number `n` replaces the remembered one with probability `1 / n`.
5. At every moment all trades so far are equally likely. So it does not matter when the stream ends.

### Code
```py
def pick(stream, rand):
    chosen = None
    for n, x in enumerate(stream, 1):
        if rand(n) == 0:
            chosen = x
    return chosen
```
```cpp
char pick(const std::string& stream, const Rand& rand) {
    char chosen = 0;
    int n = 0;
    for (char x : stream)
        if (rand(++n) == 0) chosen = x;
    return chosen;
}
```
To keep `k` trades instead of one, take the first `k`. Then trade number `n` gets in with probability `k / n` and replaces a random one of the `k`. The proof is the same sentence.

## Red pays, black costs
hard | 14 | optimal stopping, dynamic programming, interview

A shuffled deck lies face down. You turn the cards one by one. A red card pays you one dollar, a black one costs you one dollar. You may stop at any time, also before the first card. Write `deck_value(red, black)`, the average gain with perfect play for a deck with that many cards of each colour.

```py starter
def deck_value(red, black):
    return max(0, red - black)
```
```py tests
deck_value(1, 0) == 1
deck_value(0, 5) == 0  # do not even start
near(deck_value(1, 1), 0.5)  # stop after a red card, otherwise go on
near(deck_value(2, 2), 2 / 3)
near(deck_value(26, 26), 2.6244755, 1e-6)  # a full deck
near(deck_value(1, 3), 0)
within(1.5, lambda: deck_value(120, 120))
```
```cpp starter
#include <algorithm>

double deck_value(int red, int black) {
    return std::max(0, red - black);
}
```
```cpp tests
deck_value(1, 0) == 1
deck_value(0, 5) == 0  // do not even start
near(deck_value(1, 1), 0.5)  // stop after a red card, otherwise go on
near(deck_value(2, 2), 2.0 / 3)
near(deck_value(26, 26), 2.6244755, 1e-6)  // a full deck
near(deck_value(1, 3), 0)
within(300, [] { deck_value(500, 500); })
```

### Question
One red and one black card. If the red one comes first you have 1 and stop. If the black one comes first you have -1, but then the red one must follow, so you go on and end with 0. On average 0.5, although the deck is balanced.

### Logic
1. What happened before does not matter for the rest of the game. The state is only how many red and black cards are left.
2. Let `v(r, b)` be what the **rest** is worth. Stopping is worth 0 from here on.
3. Going on: with probability `r / (r + b)` a red card comes, which pays 1 and leads to `v(r - 1, b)`. With probability `b / (r + b)` a black one comes, which costs 1 and leads to `v(r, b - 1)`.
4. The value is the larger of 0 and this average.
5. Without red cards the value is 0. Without black cards it is `r`: take them all.
6. Fill a table from few cards to many. A row needs only the row before it.

### Code
```py
def deck_value(red, black):
    row = [0.0] * (black + 1)                     # no red cards left
    for r in range(1, red + 1):
        new = [float(r)]                          # no black cards left
        for b in range(1, black + 1):
            go_on = (r * (1 + row[b]) + b * (new[b - 1] - 1)) / (r + b)
            new.append(max(0.0, go_on))
        row = new
    return row[black]
```
```cpp
#include <algorithm>
#include <vector>

double deck_value(int red, int black) {
    std::vector<double> v(black + 1, 0.0);             // no red cards left
    for (int r = 1; r <= red; ++r) {
        v[0] = r;                                      // no black cards left
        for (int b = 1; b <= black; ++b)
            v[b] = std::max(0.0, (r * (1 + v[b]) + b * (v[b - 1] - 1)) / (r + b));
    }
    return v[black];
}
```
The balanced deck is worth 2.62 dollars, because you may stop and the deck may not. A right without an obligation always has a value. That is what an option is.
