---
title: The fast order book
about: The final project: choose every structure for a reason, build it, and prove that it is right
minutes: 60
---
Now everything comes together. You build a limit order book the way a fast trading system does it, and you practise how to explain such a design in an interview. The first part repeats how to find the right idea for any question.

## Which idea fits

Most interview questions are one of a few patterns in disguise. Look for these words:

| You read | Think of |
|---|---|
| "sorted", "the first time that", "smallest X so that it works" | binary search |
| "a stretch of neighbouring elements", "last n seconds" | window, running totals |
| "the next larger one", "matching brackets" | stack |
| "the k largest", "always the smallest next" | heap |
| "seen before", "count per symbol", "pairs with sum" | dictionary |
| "steps from A to B", "groups that belong together" | graph search, union-find |
| "how many ways", "the best plan", "at most k trades" | table of smaller answers |
| "sum or maximum of a range, with changes" | Fenwick tree, segment tree |
| "O(1) for everything" | dictionary plus a second structure |

And the size of the input tells you the cost that is allowed: 20 elements allow 2ⁿ, 500 allow n³, 5,000 allow n², a million allows n log n.

How to go through a question, in this order:

1. **Repeat** it in your own words and ask about limits: how large, how often, can values be equal, can it be empty?
2. Do a **small example** by hand.
3. Say the **simple solution** and its cost. It is a safe start.
4. Find what is **done again and again**, and remove it with a structure.
5. **Code** it, with clear names.
6. **Test** aloud: the small example, empty, one element, all equal.

A correct simple solution is worth more than a clever half one.

## What a book must do

Count what happens on a real feed: about half of the messages add an order, nearly the other half cancel one, and only a few percent are trades. Between all of them somebody asks for the best price. So **add, cancel and best price** must be fast. "List all orders" may be slow.

| Task | How often | Structure |
|---|---|---|
| Find the level of a price | every add | array, one place per tick |
| Find an order by id | every cancel | dictionary, or an array if ids are dense |
| Take an order out of the middle | every cancel | linked list |
| Oldest order of a level | every trade | front of the same list |
| Shares of a level | often | one number per level |
| Best price | always | one number per side, moved when needed |

## One place per tick

Prices are multiples of a tick, and during a day they stay in a range. So the place of a price is a subtraction, not a search:

```py run
lowest, tick = 9000, 1                      # prices in cents: whole numbers, never floats
shares = [0] * 2000                         # 90.00 to 109.99

for price, size in [(10012, 300), (10015, 100), (10012, 50)]:
    shares[(price - lowest) // tick] += size
print(shares[10012 - lowest], shares[10013 - lowest])
```
```out
350 0
```

A sorted map needs about 10 comparisons in 10 different places of memory. The array needs one jump, and neighbouring prices lie side by side, so they are in the cache already.

The best ask is one number. A new order can only make it better: one comparison. If the best level becomes empty, walk up to the next one with shares:

```py run
asks = {5: 100, 6: 40, 9: 70}
shares = [asks.get(i, 0) for i in range(12)]
best = 5

shares[5] = 0                               # the best level was sold out
while best < len(shares) and shares[best] == 0:
    best += 1
print("best:", best)
shares[6] = 0
while best < len(shares) and shares[best] == 0:
    best += 1
print("best:", best)
```
```out
best: 6
best: 9
```

This loop looks dangerous, but the next used level is nearly always one or two ticks away. For thin markets with large holes, a row of bits finds the next level in one or two steps.

## A list without pointers

The orders of a level stand in a linked list. In place of node objects, use a few arrays, and let the **number of the order** be the address:

```py run
# order number:      1    2    3    4
size  = [0,        100,  50,  70,  30]
next_ = [0,          2,   3,   4,   0]      # 0 means: nobody
prev  = [0,          0,   1,   2,   3]
first, last = 1, 4                          # of this level

def cancel(i):
    global first, last
    if prev[i]: next_[prev[i]] = next_[i]
    else: first = next_[i]
    if next_[i]: prev[next_[i]] = prev[i]
    else: last = prev[i]

cancel(2)
cancel(1)
i, line = first, []
while i:
    line.append((i, size[i]))
    i = next_[i]
print(line, "first:", first, "last:", last)
```
```out
[(3, 70), (4, 30)] first: 3 last: 4
```

No allocation per order, small numbers in place of 8 byte pointers, and everything close together. The order numbers of an exchange are often rising numbers, so even the dictionary can go. Free places are reused with a list of free numbers.

## Prove that it is right

Fast code has more places where a mistake can hide. So always write the **slow** version too, in five simple lines, send random events to both, and compare after each one:

```py run
import random

def check(fast, slow, rounds, seed):
    rng = random.Random(seed)
    for step in range(rounds):
        x = rng.randrange(6)
        a, b = fast(x), slow(x)
        if a != b:
            return f"step {step}: fast says {a}, slow says {b}"
    return "no difference"

total, count = 0, {}
def fast(x):
    global total
    count[x] = count.get(x, 0) + 1
    if count[x] < 4: total += x             # a planted mistake: forgets the fourth and later ones
    return total
seen = []
def slow(x):
    seen.append(x)
    return sum(seen)
print(check(fast, slow, 1000, seed=1))
```
```out
step 9: fast says 21, slow says 24
```

Use a small range of values, so that rare cases happen often: 6 prices, not 6,000. Use a fixed seed, so that the mistake comes back when you search for it. This is the strongest test you can write in ten lines, and it works just as well for code that an AI wrote.

# Practice

## Name the pattern
easy | 6 | patterns, interview
kind: match
part: Which idea fits
labels: binary search | window | heap | dictionary | table of smaller answers | graph search

What is the main idea?

```pairs
Smallest capital with which the strategy survives all 500 days => binary search | "Smallest X so that it works", and more capital never hurts.
Largest number of messages in any 100 milliseconds => window | A stretch of neighbouring elements, two pointers.
Merge the price files of 300 exchanges into one by time => heap | Always the smallest next out of 300 candidates.
Two trades of the day whose sizes sum up to exactly 10,000 => dictionary | For each one, ask whether the missing part was seen.
Largest profit with at most 4 trades => table of smaller answers | A limited number of trades is a part of the state.
Fewest conversions from yen to a small currency => graph search | Fewest steps from A to B: breadth first.
```

### Question
Which words in each line describe the shape of the question, without the trading story around it?

### Logic
1. Take the story away: what is given, what is asked?
2. Look for the words in the table of the lesson.

### Code
Practise this without code: read a question, name the pattern and the cost within one minute, then check. Ten questions a day in this way teach more than one that takes the whole evening.

## The first two minutes
easy | 3 | interview
kind: choice
part: Which idea fits

The question: "Find the two trades with the closest prices." You see an O(n log n) solution at once. What do you do first?

```choices
- Write the code at once, before the idea is gone | You may solve the wrong question, and nobody can follow you.
- Explain that this is a well-known question | It does not show how you think.
+ Ask how many trades there are and what happens with equal prices | The answers decide the solution. Equal prices mean distance 0.
- Start with the tests for all possible errors | Too early. First agree on what is asked.
```

### Question
What could be different from what you imagine, and would change your solution?

### Logic
1. Size, equal values, order, missing input: these four are nearly always worth a question.
2. Then say your plan in two sentences, and only then write.

### Code
Interviewers leave out details on purpose, to see whether you ask.

## From price to place
easy | 5 | arrays, floats
kind: bug
part: One place per tick

Sometimes the shares land one level too low. Click the wrong line, then fix it.

```py buggy
def place(price, lowest, tick):
    distance = price - lowest
    return int(distance / tick)  #!bug
```
```py tests
place(100.29, 100.0, 0.01) == 29
place(100.0, 100.0, 0.01) == 0
place(100.05, 100.0, 0.05) == 1
place(101.13, 100.0, 0.01) == 113
```

### Question
What does Python print for `(100.29 - 100.0) / 0.01`?

### Logic
1. The result is something like 28.999999999999204, because 0.01 and 100.29 have no exact form in binary.
2. `int` cuts off everything after the point, so 28.
3. Round to the nearest whole number.

### Code
```py
def place(price, lowest, tick):
    distance = price - lowest
    return round(distance / tick)
```
Even better: turn the prices into whole ticks once, when they enter the system, and never calculate with floats after that.

## When not to use it
easy | 3 | arrays, design
kind: choice
part: One place per tick

For which instrument is an array with one place per tick a bad choice?

```choices
- A share around 100 dollars, tick 1 cent, limits of 20 percent per day | 4,000 places. Perfect.
- A bond future with 32nds as ticks | A small range, and it never moves far in a day.
+ A coin at 60,000 dollars, tick 1 cent, orders between 1 and 1,000,000 dollars | 100 million places, nearly all of them empty.
- An index future around 5,000 points, tick 0.25, limits of 7 percent | About 2,800 places.
```

### Question
How many places does each array need?

### Logic
1. The range divided by the tick.
2. A few thousand places fit into the cache. A hundred million do not even fit into some machines.

### Code
A common way out: an array for the levels around the middle, where nearly everything happens, and a sorted map for the orders far away. When the price moves away, shift the window.

## Keep the best price
medium | 10 | order book, arrays
part: One place per tick

Write the bid side of a book with levels `0` to `n - 1`. `change(level, shares)` adds shares (negative: takes away). `best()` returns the highest level with shares, or -1. `best` must be O(1).

```py starter
class Bids:
    def __init__(self, n):
        self.shares = [0] * n

    def change(self, level, shares):
        self.shares[level] += shares

    def best(self):
        return max((i for i, s in enumerate(self.shares) if s), default=-1)
```
```py tests
b = Bids(10)
b.best() == -1
b.change(3, 100)
b.best() == 3
b.change(7, 50); b.change(5, 20)
b.best() == 7
b.change(7, -20)
b.best() == 7
b.change(7, -30)
b.best() == 5
b.change(3, -100)
b.best() == 5
b.change(5, -20)
b.best() == -1
b.change(0, 1)
b.best() == 0
big = Bids(5000)
big.change(2500, 1)
within(0.5, lambda: [(big.change(2501, 1), big.best(), big.change(2501, -1), big.best()) for i in range(10000)])
```
```cpp starter
#include <vector>

class Bids {
public:
    explicit Bids(int n) {}
    void change(int level, int shares) {}
    int best() const { return -1; }
};
```
```cpp tests
Bids b(10);
b.best() == -1
b.change(3, 100);
b.best() == 3
b.change(7, 50); b.change(5, 20);
b.best() == 7
b.change(7, -20);
b.best() == 7
b.change(7, -30);
b.best() == 5
b.change(3, -100);
b.best() == 5
b.change(5, -20);
b.best() == -1
b.change(0, 1);
b.best() == 0
```
```cs starter
public class Bids(int n)
{
    public void Change(int level, int shares) { }
    public int Best() => -1;
}
```
```cs tests
var b = new Bids(10);
b.Best() == -1
b.Change(3, 100);
b.Best() == 3
b.Change(7, 50); b.Change(5, 20);
b.Best() == 7
b.Change(7, -20);
b.Best() == 7
b.Change(7, -30);
b.Best() == 5
b.Change(3, -100);
b.Best() == 5
b.Change(5, -20);
b.Best() == -1
b.Change(0, 1);
b.Best() == 0
```

### Question
When can a change make the best price higher? When can it make it lower?

### Logic
1. If shares are added above the best level, this level is the new best.
2. If the best level is empty after the change, walk down until you find a level with shares or reach -1.
3. All other changes do not matter for the best price.

### Code
```py
class Bids:
    def __init__(self, n):
        self.shares, self.top = [0] * n, -1

    def change(self, level, shares):
        self.shares[level] += shares
        if self.shares[level] and level > self.top:
            self.top = level
        while self.top >= 0 and not self.shares[self.top]:
            self.top -= 1

    def best(self):
        return self.top
```
```cpp
#include <vector>

class Bids {
    std::vector<int> shares;
    int top = -1;

public:
    explicit Bids(int n) : shares(n, 0) {}
    void change(int level, int amount) {
        shares[level] += amount;
        if (shares[level] && level > top) top = level;
        while (top >= 0 && !shares[top]) --top;
    }
    int best() const { return top; }
};
```
```cs
public class Bids(int n)
{
    private readonly int[] shares = new int[n];
    private int top = -1;

    public void Change(int level, int amount)
    {
        shares[level] += amount;
        if (shares[level] != 0 && level > top) top = level;
        while (top >= 0 && shares[top] == 0) top--;
    }

    public int Best() => top;
}
```
Every step down was paid for by an earlier jump up. But one large jump up and a cancel, repeated again and again, make it slow. This is a real attack pattern, and the row of bits protects against it.

## Follow the numbers
easy | 5 | linked list, arrays
kind: trace
part: A list without pointers

What does this print?

```py trace
next_ = [0, 3, 0, 4, 2]
prev  = [0, 0, 4, 1, 3]
first = 1

i = 3                      # take order 3 out
next_[prev[i]] = next_[i]
prev[next_[i]] = prev[i]

i = first
while i:
    print(i, end=" ")
    i = next_[i]
print()
print(prev[4])
```
```out
1 4 2
1
```

### Question
In which order do the four orders stand before the change?

### Logic
1. Start at 1, then `next_[1]` = 3, then 4, then 2, then 0: 1, 3, 4, 2.
2. Order 3 stands between 1 and 4. After the change 1 points to 4, and 4 points back to 1.

### Code
The entries of order 3 itself still point to 1 and 4. This does not hurt, as long as nobody reads them. Many errors in such code come from exactly this: an order is cancelled twice.

## Shares ahead of me
medium | 12 | order book, queue position
part: What a book must do

Your order waits at a price level. How many shares are filled before yours? `events` is what happened at this level, in time order:

- `("add", id, size)`: a new order at the end of the line
- `("cancel", id)`: an order leaves the line
- `("trade", size)`: shares are taken from the front of the line

Write `ahead(events, mine)`: the number of shares before the order `mine` after all events, or -1 if your order is not in the line any more (or never was). `mine` is added at most once. A trade never takes more than what is there.

```py starter
def ahead(events, mine):
    return -1
```
```py tests
line = [("add", 1, 100), ("add", 2, 50), ("add", 7, 30), ("add", 3, 500)]
ahead(line, 7) == 150
ahead(line + [("cancel", 1)], 7) == 50
ahead(line + [("cancel", 3)], 7) == 150
ahead(line + [("trade", 120)], 7) == 30
ahead(line + [("trade", 120), ("cancel", 2)], 7) == 0
ahead(line + [("trade", 160)], 7) == 0  # partly filled, but still in the line
ahead(line + [("trade", 180)], 7) == -1
ahead(line + [("cancel", 7)], 7) == -1
ahead(line, 99) == -1
ahead(line + [("trade", 120), ("cancel", 1)], 7) == 30  # order 1 was filled already, the cancel came too late
many = [("add", i, 1) for i in range(20000)] + [("cancel", i) for i in range(0, 19000, 2)]
within(1.0, lambda: ahead(many, 19999))
ahead(many, 19999) == 10499
```
```cpp given
#include <string>
#include <vector>

struct Event { std::string kind; int id; int size; };
```
```cpp starter
long long ahead(const std::vector<Event>& events, int mine) {
    return -1;
}
```
```cpp tests
std::vector<Event> line{{"add", 1, 100}, {"add", 2, 50}, {"add", 7, 30}, {"add", 3, 500}};
auto with = [&](std::vector<Event> more) { auto all = line; all.insert(all.end(), more.begin(), more.end()); return ahead(all, 7); };
with({}) == 150
with({{"cancel", 1, 0}}) == 50
with({{"cancel", 3, 0}}) == 150
with({{"trade", 0, 120}}) == 30
with({{"trade", 0, 120}, {"cancel", 2, 0}}) == 0
with({{"trade", 0, 160}}) == 0  // partly filled, but still in the line
with({{"trade", 0, 180}}) == -1
with({{"cancel", 7, 0}}) == -1
ahead(line, 99) == -1
with({{"trade", 0, 120}, {"cancel", 1, 0}}) == 30  // order 1 was filled already
```
```cs given
public record Event(string Kind, int Id, int Size);
```
```cs starter
long Ahead(List<Event> events, int mine)
{
    return -1;
}
```
```cs tests
List<Event> line = [new("add", 1, 100), new("add", 2, 50), new("add", 7, 30), new("add", 3, 500)];
long With(params Event[] more) => Ahead([.. line, .. more], 7);
With() == 150L
With(new Event("cancel", 1, 0)) == 50L
With(new Event("cancel", 3, 0)) == 150L
With(new Event("trade", 0, 120)) == 30L
With(new Event("trade", 0, 120), new Event("cancel", 2, 0)) == 0L
With(new Event("trade", 0, 160)) == 0L  // partly filled, but still in the line
With(new Event("trade", 0, 180)) == -1L
With(new Event("cancel", 7, 0)) == -1L
Ahead(line, 99) == -1L
With(new Event("trade", 0, 120), new Event("cancel", 1, 0)) == 30L  // order 1 was filled already
```

### Question
Which events matter for you before your order arrives, and which ones after it?

### Logic
1. Keep the line in order, as id and size left. A dictionary in Python keeps the order in which the ids came.
2. `add`: put it at the end. After your own order you can ignore new ones, but it does no harm to keep them.
3. `cancel`: take it out, if it is still there.
4. `trade`: take shares from the first one. If it is empty, remove it and go on with the next.
5. At the end: if yours is not there, -1. Otherwise add up all sizes before it.

### Code
```py
from collections import OrderedDict

def ahead(events, mine):
    line = OrderedDict()
    for kind, *rest in events:
        if kind == "add":
            line[rest[0]] = rest[1]
        elif kind == "cancel":
            line.pop(rest[0], None)
        else:
            left = rest[0]
            while left:
                first = next(iter(line))
                taken = min(left, line[first])
                left -= taken
                line[first] -= taken
                if not line[first]:
                    del line[first]
    if mine not in line:
        return -1
    total = 0
    for id, size in line.items():
        if id == mine:
            return total
        total += size
```
```cpp
#include <algorithm>
#include <list>
#include <unordered_map>

long long ahead(const std::vector<Event>& events, int mine) {
    std::list<Event> line;
    std::unordered_map<int, std::list<Event>::iterator> at;
    for (const Event& e : events) {
        if (e.kind == "add") {
            line.push_back(e);
            at[e.id] = std::prev(line.end());
        } else if (e.kind == "cancel") {
            if (auto it = at.find(e.id); it != at.end()) {
                line.erase(it->second);
                at.erase(it);
            }
        } else {
            for (int left = e.size; left > 0 && !line.empty();) {
                Event& first = line.front();
                int taken = std::min(left, first.size);
                left -= taken;
                first.size -= taken;
                if (first.size == 0) {
                    at.erase(first.id);
                    line.pop_front();
                }
            }
        }
    }
    if (!at.contains(mine)) return -1;
    long long total = 0;
    for (const Event& e : line) {
        if (e.id == mine) break;
        total += e.size;
    }
    return total;
}
```
```cs
long Ahead(List<Event> events, int mine)
{
    var line = new LinkedList<Event>();
    var at = new Dictionary<int, LinkedListNode<Event>>();
    foreach (var e in events)
    {
        if (e.Kind == "add") at[e.Id] = line.AddLast(e);
        else if (e.Kind == "cancel")
        {
            if (at.Remove(e.Id, out var node)) line.Remove(node);
        }
        else
        {
            for (int left = e.Size; left > 0 && line.First is { } first;)
            {
                int taken = Math.Min(left, first.Value.Size);
                left -= taken;
                first.Value = first.Value with { Size = first.Value.Size - taken };
                if (first.Value.Size == 0)
                {
                    at.Remove(first.Value.Id);
                    line.RemoveFirst();
                }
            }
        }
    }
    if (!at.ContainsKey(mine)) return -1;
    return line.TakeWhile(e => e.Id != mine).Sum(e => (long)e.Size);
}
```
The place in the line is worth money: the first ones get filled in quiet moments, the last ones mostly when the price runs through them. Many feeds only send the total per level. Then you must guess whether a cancel was in front of you or behind you.

## Where do the messages go
easy | 3 | order book, design
kind: choice
part: What a book must do

A colleague made trades three times faster and slowed down cancels a little: from 60 to 90 nanoseconds. On the real feed the whole book got slower. Why?

```choices
- Trades are slower on a real feed than in a test | They got three times faster there too.
+ Cancels are nearly half of all messages, trades only a few percent | A small loss on the frequent case outweighs a large win on the rare one.
- Three times faster is not enough to notice | It would be, if trades were frequent.
- Real feeds contain more levels than test data | This would affect all kinds of messages.
```

### Question
Take 100 messages: 48 adds, 47 cancels, 5 trades. How many nanoseconds are lost, and how many are won?

### Logic
1. Lost: 47 * 30 = 1,410.
2. Won, if a trade took 150 and now takes 50: 5 * 100 = 500.

### Code
Always count first how often each operation happens. Then choose the structure.

## The first difference
medium | 10 | testing, verification
part: Prove that it is right

Write `first_difference(make_fast, make_slow, events)`. `make_fast()` and `make_slow()` each create a new, empty object with the methods `change(level, shares)` and `best()`. Send the same events `(level, shares)` to both, and compare `best()` after each one. Return the number of events that are needed to show the first difference, or 0 if there is none. If the fast one throws an error in `change` or `best`, this counts as a difference too.

```py given
class Slow:
    def __init__(self): self.d = {}
    def change(self, level, shares): self.d[level] = self.d.get(level, 0) + shares
    def best(self): return max((l for l, s in self.d.items() if s), default=-1)

class Lazy(Slow):                       # forgets to walk down
    def __init__(self): super().__init__(); self.top = -1
    def change(self, level, shares): super().change(level, shares); self.top = max(self.top, level)
    def best(self): return self.top

class Small(Slow):                      # an array that is too short
    def __init__(self): self.a = [0] * 5
    def change(self, level, shares): self.a[level] += shares
    def best(self): return max((i for i, s in enumerate(self.a) if s), default=-1)
```
```py starter
def first_difference(make_fast, make_slow, events):
    return 0
```
```py tests
events = [(3, 10), (4, 5), (4, -5), (2, 1), (6, 1)]
first_difference(Slow, Slow, events) == 0
first_difference(Lazy, Slow, events) == 3
first_difference(Small, Slow, events) == 5  # it throws an error at level 6
first_difference(Lazy, Slow, events[:2]) == 0
first_difference(Lazy, Slow, []) == 0
[first_difference(Lazy, Slow, events), first_difference(Lazy, Slow, events)] == [3, 3]  # new objects each time
```

### Question
What must be true of both objects at the beginning? Which of the two are you allowed to trust?

### Logic
1. Create both.
2. For each event, with its number from 1: change the slow one, then ask for its best price.
3. Do the same with the fast one, inside `try`. An error is a difference.
4. If the answers differ, return the number.

### Code
```py
def first_difference(make_fast, make_slow, events):
    fast, slow = make_fast(), make_slow()
    for number, (level, shares) in enumerate(events, 1):
        slow.change(level, shares)
        want = slow.best()
        try:
            fast.change(level, shares)
            got = fast.best()
        except Exception:
            return number
        if got != want:
            return number
    return 0
```
The next step is to make the example smaller: leave out events one after the other, and keep the shorter list as long as the difference is still there. Often 3 events of 1,000 remain, and then the mistake is easy to see.

## The test that finds nothing
easy | 3 | testing, verification
kind: choice
part: Prove that it is right

A random test sends a million events to the fast and the slow book: prices from 1 to 100,000, ids from 1 to a billion, 1 share per order. It never finds a difference. Later, cancels turn out to be broken. What is the best change to the test?

```choices
- Send a hundred million events | The rare case stays rare, and the test takes hours.
- Use a new seed for every run | Then a mistake that was found once may not come back.
+ Use very few prices and ids | Then cancels hit real orders, and several orders share a level.
- Test only cancels, no other events | Without orders in the book there is nothing to cancel.
```

### Question
How often does a random id out of a billion belong to an order that is in the book?

### Logic
1. Nearly every cancel in this test asks for an order that does not exist. So the real cancel is never tried.
2. With 6 prices and 400 ids, everything happens: empty levels, the first, the last and the only order of a level, cancels after a fill.

### Code
Count in the test how often each case happened. A test that never reached a case says nothing about it.

## The project: the fast book
hard | 30 | order book, linked list, arrays, project
part: A list without pointers

Build the ask side of a book with levels `0` to `levels - 1`. Order ids are different numbers from 1 to `orders`.

- `add(id, level, size)`: a new order at the end of the line of its level.
- `cancel(id)`: takes the order out, returns `False` if it is not in the book.
- `best()`: the lowest level with orders, or -1.
- `shares(level)`: all shares of the level.
- `take(limit, size)`: a buy order takes shares from the lowest level upwards, but not above level `limit`. In each level the oldest order comes first. Returns the list of fills `(id, size)`. An order that is taken completely leaves the book.

All methods must be O(1), apart from the walk to the next level and one step per fill. A line can have 100,000 orders.

```py starter
class FastBook:
    def __init__(self, levels, orders):
        pass

    def add(self, id, level, size):
        pass

    def cancel(self, id):
        return False

    def best(self):
        return -1

    def shares(self, level):
        return 0

    def take(self, limit, size):
        return []
```
```py tests
b = FastBook(10, 100)
[b.best(), b.take(9, 5), b.cancel(1)] == [-1, [], False]
b.add(1, 5, 100); b.add(2, 5, 50); b.add(3, 7, 30); b.add(4, 5, 20)
[b.best(), b.shares(5), b.shares(7), b.shares(6)] == [5, 170, 30, 0]
b.take(4, 10) == []  # the limit is below the best price
b.take(5, 40) == [(1, 40)]
[b.cancel(2), b.cancel(2)] == [True, False]
[b.shares(5), b.best()] == [80, 5]
b.take(9, 90) == [(1, 60), (4, 20), (3, 10)]
[b.best(), b.shares(5), b.shares(7)] == [7, 0, 20]
[b.cancel(1), b.cancel(3), b.best()] == [False, True, -1]
b.add(5, 2, 10); b.add(6, 2, 20); b.add(7, 2, 30)
[b.cancel(7), b.cancel(5)] == [True, True]
b.add(8, 2, 5); b.add(9, 0, 1)
b.take(2, 100) == [(9, 1), (6, 20), (8, 5)]
import random
def compare(seed):
    rng, fast, line = random.Random(seed), FastBook(6, 400), []
    for id in range(1, 401):
        what = rng.random()
        if what < 0.55:
            level, size = rng.randrange(6), rng.randrange(1, 5); fast.add(id, level, size); line.append([level, id, size])
        elif what < 0.85:
            old = rng.randrange(1, id + 1); there = [o for o in line if o[1] == old]; line = [o for o in line if o[1] != old]
            if fast.cancel(old) != bool(there): return id
        else:
            limit, size, fills = rng.randrange(6), rng.randrange(1, 12), []
            for o in sorted(line):
                if o[0] <= limit and size:
                    n = min(size, o[2]); size -= n; o[2] -= n; fills.append((o[1], n))
            line = [o for o in line if o[2]]
            if [tuple(f) for f in fast.take(limit, sum(n for _, n in fills) + size)] != fills: return id
        if fast.best() != min((o[0] for o in line), default=-1): return id
        if any(fast.shares(l) != sum(o[2] for o in line if o[0] == l) for l in range(6)): return id
    return 0
[compare(seed) for seed in range(8)] == [0] * 8  # against a slow book, with random events
big = FastBook(10, 40000)
for i in range(1, 40001): big.add(i, 5, 1)
within(0.6, lambda: [big.cancel(i) for i in range(10000, 30000)])
[big.shares(5), big.take(5, 10000)[-1]] == [20000, (30000, 1)]
```
```cpp starter
#include <utility>
#include <vector>

class FastBook {
public:
    FastBook(int levels, int orders) {}
    void add(int id, int level, int size) {}
    bool cancel(int id) { return false; }
    int best() const { return -1; }
    long long shares(int level) const { return 0; }
    std::vector<std::pair<int, int>> take(int limit, int size) { return {}; }
};
```
```cpp tests
FastBook b(10, 100);
b.best() == -1
b.take(9, 5).empty()
b.cancel(1) == false
b.add(1, 5, 100); b.add(2, 5, 50); b.add(3, 7, 30); b.add(4, 5, 20);
b.best() == 5
b.shares(5) == 170
b.shares(6) == 0
b.take(4, 10).empty()
b.take(5, 40) == {{1, 40}}
b.cancel(2) == true
b.cancel(2) == false
b.shares(5) == 80
b.take(9, 90) == {{1, 60}, {4, 20}, {3, 10}}
b.best() == 7
b.shares(7) == 20
b.cancel(1) == false
b.cancel(3) == true
b.best() == -1
b.add(5, 2, 10); b.add(6, 2, 20); b.add(7, 2, 30);
b.cancel(7) == true
b.cancel(5) == true
b.add(8, 2, 5); b.add(9, 0, 1);
b.take(2, 100) == {{9, 1}, {6, 20}, {8, 5}}
b.best() == -1
FastBook big(10, 200000);
for (int i = 1; i <= 200000; ++i) { big.add(i, 5, 1); }
within(100, [&] { for (int i = 50000; i < 150000; ++i) big.cancel(i); })
big.shares(5) == 100000
big.take(5, 50000).back() == std::pair{150000, 1}
```
```cs starter
public class FastBook(int levels, int orders)
{
    public void Add(int id, int level, int size) { }
    public bool Cancel(int id) => false;
    public int Best() => -1;
    public long Shares(int level) => 0;
    public List<(int id, int size)> Take(int limit, int size) => [];
}
```
```cs tests
var b = new FastBook(10, 100);
b.Best() == -1
b.Take(9, 5).Count == 0
b.Cancel(1) == false
b.Add(1, 5, 100); b.Add(2, 5, 50); b.Add(3, 7, 30); b.Add(4, 5, 20);
b.Best() == 5
b.Shares(5) == 170L
b.Shares(6) == 0L
b.Take(4, 10).Count == 0
b.Take(5, 40) == [(1, 40)]
b.Cancel(2) == true
b.Cancel(2) == false
b.Shares(5) == 80L
b.Take(9, 90) == [(1, 60), (4, 20), (3, 10)]
b.Best() == 7
b.Shares(7) == 20L
b.Cancel(1) == false
b.Cancel(3) == true
b.Best() == -1
b.Add(5, 2, 10); b.Add(6, 2, 20); b.Add(7, 2, 30);
b.Cancel(7) == true
b.Cancel(5) == true
b.Add(8, 2, 5); b.Add(9, 0, 1);
b.Take(2, 100) == [(9, 1), (6, 20), (8, 5)]
b.Best() == -1
var big = new FastBook(10, 100_000);
for (int i = 1; i <= 100_000; i++) { big.Add(i, 5, 1); }
Within(200, () => { for (int i = 20_000; i < 80_000; i++) big.Cancel(i); })
big.Shares(5) == 40_000L
big.Take(5, 20_000)[^1] == (80_000, 1)
```

### Question
Write down the arrays before you write any method: which ones have one place per level, and which ones one place per order? How do you see that an order is not in the book?

### Logic
1. Per order: `level`, `size`, `next`, `prev`. Size 0 means: not in the book. Number 0 means: nobody.
2. Per level: `first`, `last`, `total`.
3. One private method `unlink(id)`: joins the two neighbours, or changes `first` and `last` if there is no neighbour. Then size = 0. Both `cancel` and `take` use it.
4. `add`: join it to `last`, and compare its level with the best one.
5. The best level: after shares are gone, walk up while `total` is 0. `n` means that there is no level.
6. `take`: while size is left and the best level is not above the limit, look at the first order there and take the smaller amount. If the order is empty, unlink it.

### Code
```py
class FastBook:
    def __init__(self, levels, orders):
        self.levels, self.top = levels, levels                 # top == levels: the book is empty
        self.level, self.size = [0] * (orders + 1), [0] * (orders + 1)
        self.next, self.prev = [0] * (orders + 1), [0] * (orders + 1)
        self.first, self.last, self.total = [0] * levels, [0] * levels, [0] * levels

    def _walk(self):
        while self.top < self.levels and not self.total[self.top]:
            self.top += 1

    def _unlink(self, id):
        level, before, after = self.level[id], self.prev[id], self.next[id]
        if before: self.next[before] = after
        else: self.first[level] = after
        if after: self.prev[after] = before
        else: self.last[level] = before
        self.total[level] -= self.size[id]
        self.size[id] = 0

    def add(self, id, level, size):
        before = self.last[level]
        self.level[id], self.size[id], self.prev[id], self.next[id] = level, size, before, 0
        if before: self.next[before] = id
        else: self.first[level] = id
        self.last[level] = id
        self.total[level] += size
        self.top = min(self.top, level)

    def cancel(self, id):
        if not self.size[id]:
            return False
        self._unlink(id)
        self._walk()
        return True

    def best(self):
        return self.top if self.top < self.levels else -1

    def shares(self, level):
        return self.total[level]

    def take(self, limit, size):
        fills = []
        while size and self.top < self.levels and self.top <= limit:
            id = self.first[self.top]
            n = min(size, self.size[id])
            fills.append((id, n))
            size -= n
            self.size[id] -= n
            self.total[self.top] -= n
            if not self.size[id]:
                self._unlink(id)
                self._walk()
        return fills
```
```cpp
#include <algorithm>
#include <utility>
#include <vector>

class FastBook {
    struct Order { int level = 0, size = 0, next = 0, prev = 0; };
    struct Level { int first = 0, last = 0; long long total = 0; };
    std::vector<Order> orders;
    std::vector<Level> levels;
    int top;                                                    // levels.size(): the book is empty

    void walk() {
        while (top < static_cast<int>(levels.size()) && levels[top].total == 0) ++top;
    }
    void unlink(int id) {
        Order& o = orders[id];
        Level& l = levels[o.level];
        (o.prev ? orders[o.prev].next : l.first) = o.next;
        (o.next ? orders[o.next].prev : l.last) = o.prev;
        l.total -= o.size;
        o.size = 0;
    }

public:
    FastBook(int levels, int orders) : orders(orders + 1), levels(levels), top(levels) {}
    void add(int id, int level, int size) {
        Level& l = levels[level];
        orders[id] = {level, size, 0, l.last};
        (l.last ? orders[l.last].next : l.first) = id;
        l.last = id;
        l.total += size;
        top = std::min(top, level);
    }
    bool cancel(int id) {
        if (orders[id].size == 0) return false;
        unlink(id);
        walk();
        return true;
    }
    int best() const { return top < static_cast<int>(levels.size()) ? top : -1; }
    long long shares(int level) const { return levels[level].total; }
    std::vector<std::pair<int, int>> take(int limit, int size) {
        std::vector<std::pair<int, int>> fills;
        while (size > 0 && best() >= 0 && top <= limit) {
            int id = levels[top].first, n = std::min(size, orders[id].size);
            fills.emplace_back(id, n);
            size -= n;
            orders[id].size -= n;
            levels[top].total -= n;
            if (orders[id].size == 0) {
                unlink(id);
                walk();
            }
        }
        return fills;
    }
};
```
```cs
public class FastBook(int levels, int orders)
{
    private struct Order { public int Level, Size, Next, Prev; }
    private struct Level { public int First, Last; public long Total; }

    private readonly Order[] order = new Order[orders + 1];
    private readonly Level[] level = new Level[levels];
    private int top = levels;                                   // levels: the book is empty

    private void Walk()
    {
        while (top < level.Length && level[top].Total == 0) top++;
    }

    private void Unlink(int id)
    {
        ref Order o = ref order[id];
        ref Level l = ref level[o.Level];
        if (o.Prev != 0) order[o.Prev].Next = o.Next; else l.First = o.Next;
        if (o.Next != 0) order[o.Next].Prev = o.Prev; else l.Last = o.Prev;
        l.Total -= o.Size;
        o.Size = 0;
    }

    public void Add(int id, int at, int size)
    {
        ref Level l = ref level[at];
        order[id] = new Order { Level = at, Size = size, Prev = l.Last };
        if (l.Last != 0) order[l.Last].Next = id; else l.First = id;
        l.Last = id;
        l.Total += size;
        top = Math.Min(top, at);
    }

    public bool Cancel(int id)
    {
        if (order[id].Size == 0) return false;
        Unlink(id);
        Walk();
        return true;
    }

    public int Best() => top < level.Length ? top : -1;

    public long Shares(int at) => level[at].Total;

    public List<(int id, int size)> Take(int limit, int size)
    {
        var fills = new List<(int, int)>();
        while (size > 0 && top < level.Length && top <= limit)
        {
            int id = level[top].First, n = Math.Min(size, order[id].Size);
            fills.Add((id, n));
            size -= n;
            order[id].Size -= n;
            level[top].Total -= n;
            if (order[id].Size == 0)
            {
                Unlink(id);
                Walk();
            }
        }
        return fills;
    }
}
```
You can now explain each line of this class: arrays by tick for the levels, a linked list in arrays for the time priority, one number for the best price, the id as the address, and a random test against a slow book as the proof. This is a complete answer to one of the most frequent design questions in this field.
