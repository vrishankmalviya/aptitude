---
title: Counting and hash maps
about: Replace "look through everything again" with one question to a table
minutes: 30
---
Many slow programs do the same thing: for each element, they search through all the others. With a hundred thousand elements that is five billion comparisons. A hash map, `dict` in Python and `std::unordered_map` in C++, answers "have I seen this before?" in one step. This is the single most useful idea in coding interviews.

## How to recognise it

Listen for these words: *how many times*, *the first that repeats*, *is there a partner that*, *belongs to the same group*, *the most common*. In all of them the slow solution looks back, again and again. Ask yourself: **what would I like to look up?** That becomes the key.

## Count

```py run
symbols = ["AAPL", "MSFT", "AAPL", "XOM", "AAPL", "MSFT"]

counts = {}
for s in symbols:
    counts[s] = counts.get(s, 0) + 1
print(counts)
print(max(counts, key=counts.get))
```
```out
{'AAPL': 3, 'MSFT': 2, 'XOM': 1}
AAPL
```

`counts.get(s, 0)` means "the count so far, or 0 if there is none yet". `collections.Counter(symbols)` does all of this in one call. Know both, because interviewers like to see the long form.

## Have I seen it?

If you only need yes or no, a `set` is enough. The order of the two steps matters. First ask, then add. Otherwise every element finds itself:

```py run
ids = [7, 3, 9, 3, 7]

seen = set()
for i in ids:
    if i in seen:
        print("first repeat:", i)
        break
    seen.add(i)
```
```out
first repeat: 3
```

## The partner

Two prices should add up to 50. The slow way tries all pairs. But when you hold a 20, you know exactly what you need, a 30. So ask the table for it:

```py run
prices, target = [30, 10, 20, 40], 50

place = {}
for i, p in enumerate(prices):
    if target - p in place:
        print("positions", place[target - p], "and", i)
        break
    place[p] = i
```
```out
positions 0 and 2
```

The trick is to turn "is there a pair" into "is there **this one** number".

## Groups

Things belong together when they have the same key. So the whole work is to find a key that is equal exactly when it should be. Two baskets with the same symbols in a different order get the same key if you sort the symbols first:

```py run
baskets = [["MSFT", "AAPL"], ["XOM"], ["AAPL", "MSFT"]]

groups = {}
for b in baskets:
    key = tuple(sorted(b))
    groups.setdefault(key, []).append(b)
print(len(groups), "different baskets")
```
```out
2 different baskets
```

A key must not be changeable. That is why it is a tuple and not a list.

## Totals in a table

Which stretch of days has a profit of exactly 5? The profit of a stretch is the difference of two running totals: the total at its end minus the total just before its start. So when the total is now 8, look for an earlier total of 3:

```py run
daily, target = [3, 4, -2, 3, 1], 5

seen = {0: 1}                # before the first day the total is 0
total = found = 0
for d in daily:
    total += d
    found += seen.get(total - target, 0)
    seen[total] = seen.get(total, 0) + 1
print(found, "stretches")
```
```out
2 stretches
```

Check it by hand. The running totals are 0, 3, 7, 5, 8, 9. Two of them have a total 5 larger later on: 0 and 5, 3 and 8. So the stretches are 3, 4, -2 and 4, -2, 3.

| Question | Key | Value |
|---|---|---|
| how often | the thing itself | its count |
| first repeat | the thing itself | nothing, a set is enough |
| pair with a sum | the number | its position |
| groups | what the members have in common | the list of members |
| stretch with a sum | the running total | how often it occurred |

> Say the price of the trick: it needs memory for up to n entries. Then name the alternative, sorting, which needs no table but O(n log n) time. Choosing between the two is a typical follow-up.

# Practice

## The id that comes twice
easy | 6 | sets, duplicates

Order ids should be unique. Write `first_repeat(ids)`, which returns the first id that has already appeared before, or nothing if all are different (`None` in Python, `std::nullopt` in C++).

```py starter
def first_repeat(ids):
    return None
```
```py tests
first_repeat([7, 3, 9, 3, 7]) == 3  # the 3 repeats before the 7 does
first_repeat([1, 2, 3]) == None
first_repeat([]) == None
first_repeat([5, 5]) == 5
within(1, lambda: first_repeat(list(range(300000))))
```
```cpp starter
#include <optional>
#include <vector>

std::optional<int> first_repeat(const std::vector<int>& ids) {
    return std::nullopt;
}
```
```cpp tests
first_repeat({7, 3, 9, 3, 7}) == 3  // the 3 repeats before the 7 does
first_repeat({1, 2, 3}) == std::nullopt
first_repeat({}) == std::nullopt
first_repeat({5, 5}) == 5
std::vector<int> many(100000);
std::iota(many.begin(), many.end(), 0);
within(800, [&] { first_repeat(many); })
```

### Question
In 7, 3, 9, 3, 7 the second 3 comes at position 3 and the second 7 at position 4. So 3 is the first repeat.

### Logic
1. Keep a set of the ids you have seen.
2. For each id, first ask whether it is in the set. If yes, this is the answer.
3. If not, put it in.
4. If you reach the end, there is no repeat.

### Code
```py
def first_repeat(ids):
    seen = set()
    for i in ids:
        if i in seen:
            return i
        seen.add(i)
    return None
```
```cpp
#include <optional>
#include <unordered_set>
#include <vector>

std::optional<int> first_repeat(const std::vector<int>& ids) {
    std::unordered_set<int> seen;
    for (int i : ids)
        if (!seen.insert(i).second) return i;
    return std::nullopt;
}
```
In C++, `insert` tells you whether the element was new, so one call asks and adds. A Python list instead of a set gives the same answers, but `in` then searches the whole list each time.

## The busiest symbol
easy | 7 | counting, ties

Write `busiest(symbols)`, which returns the symbol that appears most often. If several are equally frequent, return the one that comes first in the alphabet. The list is never empty.

```py starter
def busiest(symbols):
    return symbols[0]
```
```py tests
busiest(["AAPL", "MSFT", "AAPL"]) == "AAPL"
busiest(["XOM", "MSFT", "XOM", "MSFT"]) == "MSFT"  # a tie
busiest(["GLD"]) == "GLD"
busiest(["B", "C", "A"]) == "A"
```
```cpp starter
#include <string>
#include <vector>

std::string busiest(const std::vector<std::string>& symbols) {
    return symbols[0];
}
```
```cpp tests
busiest({"AAPL", "MSFT", "AAPL"}) == "AAPL"
busiest({"XOM", "MSFT", "XOM", "MSFT"}) == "MSFT"  // a tie
busiest({"GLD"}) == "GLD"
busiest({"B", "C", "A"}) == "A"
```

### Question
Count first, then choose. XOM and MSFT both appear twice, and M comes before X.

### Logic
1. Count every symbol in a table.
2. Go through the table and remember the best one.
3. "Better" means: a higher count, or the same count and earlier in the alphabet.

If you go through the symbols in alphabetical order, the second rule takes care of itself: replace the best only when the count is strictly higher.

### Code
```py
def busiest(symbols):
    counts = {}
    for s in symbols:
        counts[s] = counts.get(s, 0) + 1
    return min(counts, key=lambda s: (-counts[s], s))
```
```cpp
#include <map>
#include <string>
#include <vector>

std::string busiest(const std::vector<std::string>& symbols) {
    std::map<std::string, int> counts;
    for (const auto& s : symbols) ++counts[s];
    std::string best;
    int most = 0;
    for (const auto& [symbol, n] : counts)
        if (n > most) { best = symbol; most = n; }
    return best;
}
```
Always ask what should happen in a tie. If nobody defined it, two correct programs give different answers, and somebody will spend an afternoon looking for the difference.

## Trades that cancel out
medium | 8 | hash maps, pairs

Write `cancelling_pairs(trades)`, which returns the number of pairs of different trades whose sizes add up to 0. The number can be large, so do not list the pairs.

```py starter
def cancelling_pairs(trades):
    return 0
```
```py tests
cancelling_pairs([5, -5, 3]) == 1
cancelling_pairs([5, -5, 5, -5, 3]) == 4  # each 5 with each -5
cancelling_pairs([0, 0, 0]) == 3
cancelling_pairs([1, 2, 3]) == 0
cancelling_pairs([]) == 0
cancelling_pairs([1] * 50000 + [-1] * 50000) == 2500000000
```
```cpp starter
#include <vector>

long long cancelling_pairs(const std::vector<int>& trades) {
    return 0;
}
```
```cpp tests
cancelling_pairs({5, -5, 3}) == 1
cancelling_pairs({5, -5, 5, -5, 3}) == 4  // each 5 with each -5
cancelling_pairs({0, 0, 0}) == 3
cancelling_pairs({1, 2, 3}) == 0
cancelling_pairs({}) == 0
std::vector<int> many(50000, 1);
many.resize(100000, -1);
cancelling_pairs(many) == 2500000000
```

### Question
In 5, -5, 5, -5, 3 there are two 5s and two -5s. Every 5 can be paired with every -5, so four pairs.

### Logic
1. Go through the trades and keep a table: how often has each size appeared so far?
2. The current trade forms a pair with every earlier trade of the opposite size. So add the count of the opposite size to the result.
3. Then count the current trade itself.

Each pair is counted exactly once, at its later member. That also makes the zeros right: the third 0 finds two earlier ones.

### Code
```py
def cancelling_pairs(trades):
    seen = {}
    pairs = 0
    for t in trades:
        pairs += seen.get(-t, 0)
        seen[t] = seen.get(t, 0) + 1
    return pairs
```
```cpp
#include <unordered_map>
#include <vector>

long long cancelling_pairs(const std::vector<int>& trades) {
    std::unordered_map<int, long long> seen;
    long long pairs = 0;
    for (int t : trades) {
        if (const auto it = seen.find(-t); it != seen.end()) pairs += it->second;
        ++seen[t];
    }
    return pairs;
}
```
If you count first and look afterwards, every 0 pairs up with itself. Two and a half billion pairs do not fit into an `int`, so the C++ version returns `long long`.

## The same basket twice
medium | 8 | grouping, keys

Each basket is a list of symbols. Two baskets are the same if they hold the same symbols the same number of times, in any order. Write `largest_group(baskets)`, which returns how many baskets are in the largest group of equal ones. For no baskets at all return 0.

```py starter
def largest_group(baskets):
    return 0
```
```py tests
largest_group([["A", "B"], ["C"], ["B", "A"]]) == 2
largest_group([["A", "A"], ["A"]]) == 1  # not the same: the A counts twice
largest_group([["AB"], ["A", "B"]]) == 1
largest_group([[], ["A"], []]) == 2
largest_group([]) == 0
```
```cpp starter
#include <string>
#include <vector>

int largest_group(const std::vector<std::vector<std::string>>& baskets) {
    return 0;
}
```
```cpp tests
largest_group({{"A", "B"}, {"C"}, {"B", "A"}}) == 2
largest_group({{"A", "A"}, {"A"}}) == 1  // not the same: the A counts twice
largest_group({{"AB"}, {"A", "B"}}) == 1
largest_group({{}, {"A"}, {}}) == 2
largest_group({}) == 0
```

### Question
`["A", "B"]` and `["B", "A"]` are the same basket. You could compare every basket with every other one. A good key makes that unnecessary.

### Logic
1. Find a form that is equal for equal baskets: sort the symbols.
2. Use this form as the key and count how often it occurs.
3. The answer is the largest count.

Do not join the symbols into one text without a separator. `["AB"]` and `["A", "B"]` would both become `AB`.

### Code
```py
def largest_group(baskets):
    counts = {}
    for b in baskets:
        key = tuple(sorted(b))
        counts[key] = counts.get(key, 0) + 1
    return max(counts.values(), default=0)
```
```cpp
#include <algorithm>
#include <map>
#include <string>
#include <vector>

int largest_group(const std::vector<std::vector<std::string>>& baskets) {
    std::map<std::vector<std::string>, int> counts;
    int largest = 0;
    for (auto b : baskets) {
        std::sort(b.begin(), b.end());
        largest = std::max(largest, ++counts[b]);
    }
    return largest;
}
```
Here the C++ loop copies each basket on purpose, because it sorts the copy. `std::map` can use a vector as a key without a hash function of your own.

## The stretch that adds up
hard | 12 | running totals, hash maps

`daily` holds the profit of each day, which can be negative. Write `stretches(daily, target)`, which returns the number of stretches of one or more days in a row that add up to exactly `target`. Do it in one pass.

```py starter
def stretches(daily, target):
    count = 0
    for start in range(len(daily)):
        total = 0
        for d in daily[start:]:
            total += d
            if total == target:
                count += 1
    return count
```
```py tests
stretches([3, 4, -2, 3, 1], 5) == 2  # 3+4-2 and 4-2+3
stretches([1, 1, 1], 2) == 2
stretches([0, 0, 0], 0) == 6
stretches([5], 5) == 1  # from the very first day
stretches([1, 2], 9) == 0
stretches([], 0) == 0
within(0.5, lambda: stretches([1, -1] * 4000, 0))  # a few weeks of minute data
```
```cpp starter
#include <vector>

long long stretches(const std::vector<int>& daily, long long target) {
    long long count = 0;
    for (std::size_t start = 0; start < daily.size(); ++start) {
        long long total = 0;
        for (std::size_t i = start; i < daily.size(); ++i)
            if ((total += daily[i]) == target) ++count;
    }
    return count;
}
```
```cpp tests
stretches({3, 4, -2, 3, 1}, 5) == 2  // 3+4-2 and 4-2+3
stretches({1, 1, 1}, 2) == 2
stretches({0, 0, 0}, 0) == 6
stretches({5}, 5) == 1  // from the very first day
stretches({1, 2}, 9) == 0
stretches({}, 0) == 0
std::vector<int> many;
for (int i = 0; i < 25000; ++i) many.push_back(1), many.push_back(-1);
within(200, [&] { stretches(many, 0); })
```

### Question
In 3, 4, -2, 3, 1 with target 5 there are two: 3 + 4 - 2 and 4 - 2 + 3. The starter gives the right number, but it looks at every start with every end. For 8,000 minutes that is 32 million sums.

### Logic
1. Keep the running total. The sum of a stretch is the total at its end minus the total just before its start.
2. At each day ask: which earlier total would make the difference exactly `target`? It is the total now minus the target.
3. Keep a table of how often each total has occurred. Add the count of the one you need.
4. Then add the current total to the table.
5. Before the first day the total is 0. Put that in at the start, or you miss every stretch that begins on the first day.

### Code
```py
def stretches(daily, target):
    seen = {0: 1}
    total = count = 0
    for d in daily:
        total += d
        count += seen.get(total - target, 0)
        seen[total] = seen.get(total, 0) + 1
    return count
```
```cpp
#include <unordered_map>
#include <vector>

long long stretches(const std::vector<int>& daily, long long target) {
    std::unordered_map<long long, long long> seen{{0, 1}};
    long long total = 0, count = 0;
    for (int d : daily) {
        total += d;
        if (const auto it = seen.find(total - target); it != seen.end()) count += it->second;
        ++seen[total];
    }
    return count;
}
```
People often try a moving window here. With negative numbers that fails: making the window longer can make the sum smaller, so you never know which end to move.

## The longest chain of ids
hard | 12 | sets, sequences

The ids arrive in any order, and some may be missing. Write `longest_chain(ids)`, which returns the length of the longest chain of ids that follow each other without a gap, such as 1, 2, 3, 4. It must take O(n), so do not sort.

```py starter
def longest_chain(ids):
    return 0
```
```py tests
longest_chain([100, 4, 200, 1, 3, 2]) == 4  # 1, 2, 3, 4
longest_chain([5]) == 1
longest_chain([]) == 0
longest_chain([1, 1, 2, 2]) == 2  # doubles do not make it longer
longest_chain([-1, 0, 1]) == 3
longest_chain([10, 30, 20]) == 1
within(1.5, lambda: longest_chain(list(range(200000))))  # one long chain
```
```cpp starter
#include <vector>

int longest_chain(const std::vector<int>& ids) {
    return 0;
}
```
```cpp tests
longest_chain({100, 4, 200, 1, 3, 2}) == 4  // 1, 2, 3, 4
longest_chain({5}) == 1
longest_chain({}) == 0
longest_chain({1, 1, 2, 2}) == 2  // doubles do not make it longer
longest_chain({-1, 0, 1}) == 3
longest_chain({10, 30, 20}) == 1
std::vector<int> many(100000);
std::iota(many.begin(), many.end(), 0);
within(1000, [&] { longest_chain(many); })  // one long chain
```

### Question
In 100, 4, 200, 1, 3, 2 the ids 1, 2, 3, 4 form a chain of four. They do not stand next to each other in the list.

### Logic
1. Put all ids into a set. Now "is there a next one?" takes one step.
2. From each id you could walk upwards as long as the next id exists. But from the middle of a chain you walk the same way again and again.
3. So start only where a chain **begins**. An id is a beginning if the id before it does not exist.
4. From there walk up and count. Every chain is walked only once, so the work is O(n) in total.

### Code
```py
def longest_chain(ids):
    have = set(ids)
    longest = 0
    for i in have:
        if i - 1 in have:
            continue
        end = i
        while end + 1 in have:
            end += 1
        longest = max(longest, end - i + 1)
    return longest
```
```cpp
#include <algorithm>
#include <unordered_set>
#include <vector>

int longest_chain(const std::vector<int>& ids) {
    const std::unordered_set<int> have(ids.begin(), ids.end());
    int longest = 0;
    for (int i : have) {
        if (have.contains(i - 1)) continue;
        int end = i;
        while (have.contains(end + 1)) ++end;
        longest = std::max(longest, end - i + 1);
    }
    return longest;
}
```
A loop inside a loop is not always O(n²). Ask how often the inner step runs in **total**. Here each id is visited at most twice. Being able to explain that is half of the question.
