---
title: Walking through graphs
about: Find circles, follow a shock through a network, and plan jobs that depend on each other
minutes: 30
---
Accounts that send money to each other, currencies that can be exchanged, signals that need other signals: all of these are graphs. Unlike a tree, a graph can have circles, and there is no top. This module gives you the two ways to walk through any graph, and four questions that are answered while walking.

| Word | In plain words |
|---|---|
| node, edge | A thing, and a connection between two things |
| directed | The edges are arrows: A needs B does not mean B needs A |
| neighbours of A | All nodes that you reach from A over one edge |
| cycle | A way along the edges that comes back to its start |

## Store it as neighbours

```py run
edges = [("EUR", "USD"), ("USD", "JPY"), ("EUR", "GBP")]

near = {}
for a, b in edges:
    near.setdefault(a, []).append(b)
    near.setdefault(b, []).append(a)      # leave this out for arrows
print(near)
```
```out
{'EUR': ['USD', 'GBP'], 'USD': ['EUR', 'JPY'], 'JPY': ['USD'], 'GBP': ['EUR']}
```

| | Memory | "Is there an edge from a to b?" | "All neighbours of a" |
|---|---|---|---|
| table of neighbours | nodes + edges | look through the neighbours of a | at once |
| matrix n * n | n² | O(1) | O(n) |
| list of edges | edges | O(edges) | O(edges) |

Nearly always take the table of neighbours. The matrix is good for up to a few thousand nodes when nearly everything is connected, such as correlations. If the nodes are numbered from 0, use an array of lists instead of a dictionary.

Let V be the number of nodes and E the number of edges. Walking through everything costs O(V + E): each node once, each edge once or twice.

## In waves

**Breadth first**: a queue, and a note of what you have seen. The nodes are reached in the order of their distance. You can also start at **several** nodes at once, simply put all of them into the queue at the beginning:

```py run
from collections import deque

owes = {"A": ["B", "C"], "B": ["D"], "C": ["D"], "D": ["E"], "F": ["E"]}
day = {"A": 0, "F": 0}          # these two fail on day 0
queue = deque(day)
while queue:
    bank = queue.popleft()
    for other in owes.get(bank, []):
        if other not in day:
            day[other] = day[bank] + 1
            queue.append(other)
print(day)
```
```out
{'A': 0, 'F': 0, 'B': 1, 'C': 1, 'E': 1, 'D': 2}
```

- Write the note when you **put** a node into the queue, not when you take it out. Otherwise it gets in several times.
- `day` does two jobs: distance and "seen already".
- E is hit on day 1, through F, although the way from A takes 3 days.

## Nodes that you do not see

A graph does not have to be stored anywhere. "What can I do from here?" is enough. Then the nodes are situations, and the edges are moves:

```py run
from collections import deque

def fewest_moves(start, goal, moves, limit):
    steps, queue = {start: 0}, deque([start])
    while queue:
        now = queue.popleft()
        if now == goal:
            return steps[now]
        for m in moves:
            then = now + m
            if 0 <= then <= limit and then not in steps:
                steps[then] = steps[now] + 1
                queue.append(then)
    return -1

print(fewest_moves(0, 7, [5, -3], 10), fewest_moves(0, 7, [4, 2], 10))
```
```out
3 -1
```

This is the trick behind many puzzles in interviews. Ask: what describes a situation completely? This is the node. How many situations are there? This is the cost.

## In, and back out

**Depth first**: go on from each node as far as possible, then come back. For arrows, give each node one of three states: new, **open** (we are still inside it), done. If you meet an open node, you have found a cycle:

```py run
needs = {"signal": ["average", "volume"], "average": ["price"], "volume": ["filter"], "filter": ["signal"]}
state = {}

def visit(node, path):
    state[node] = "open"
    for other in needs.get(node, []):
        if state.get(other) == "open":
            print("circle:", path[path.index(other):] + [other])
        elif other not in state:
            visit(other, path + [other])
    state[node] = "done"

visit("signal", ["signal"])
```
```out
circle: ['signal', 'volume', 'filter', 'signal']
```

Two states are not enough. If you reach a node that is **done**, this is no cycle, only a second way to the same place.

## In the right order

Jobs that depend on each other need an order in which each job comes after everything it needs. Count for each job how many things it still waits for. Start with those that wait for nothing. When a job is done, all that wait for it wait for one thing less:

```py run
from collections import deque

needs = {"load": [], "clean": ["load"], "signal": ["clean"], "risk": ["clean"], "orders": ["signal", "risk"]}
waiting = {job: len(n) for job, n in needs.items()}
used_by = {}
for job, n in needs.items():
    for x in n:
        used_by.setdefault(x, []).append(job)

queue, order = deque(j for j in needs if waiting[j] == 0), []
while queue:
    job = queue.popleft()
    order.append(job)
    for other in used_by.get(job, []):
        waiting[other] -= 1
        if waiting[other] == 0:
            queue.append(other)
print(order, "complete" if len(order) == len(needs) else "there is a circle")
```
```out
['load', 'clean', 'signal', 'risk', 'orders'] complete
```

If some jobs are never reached, they are in a cycle or wait for one. Along this order you can also calculate things: when is each job finished at the earliest, which chain is the longest, how many ways lead to a node.

# Practice

## Which storage
easy | 4 | graphs
kind: match
part: Store it as neighbours
labels: table of neighbours | matrix | list of edges

Which storage fits the task?

```pairs
2 million accounts, each has traded with about 20 others => table of neighbours | A matrix would have 4 million million cells.
The correlations of 500 stocks, each with each => matrix | Everything is connected with everything.
Sort all connections by their cost and go through them once => list of edges | Nobody asks for the neighbours of a node.
Follow the money from one account to the next => table of neighbours | At each node you need all neighbours.
```

### Question
Which question is asked again and again: all neighbours of a node, one exact pair, or simply all edges?

### Logic
1. Walking: table of neighbours.
2. Nearly all pairs exist: matrix.
3. One pass over all edges: the list.

### Code
You can build one from the other in O(V + E). It is normal to receive a list of edges and to make a table of neighbours in the first four lines.

## The best connected account
easy | 7 | graphs, degree
part: Store it as neighbours

`trades` is a list of pairs of accounts that traded with each other. Write `best_connected(trades)`: the account that traded with the largest number of **different** others. With equal numbers, take the one that comes first in the alphabet. There is at least one trade, and nobody trades with themselves.

```py starter
def best_connected(trades):
    return trades[0][0]
```
```py tests
best_connected([("a", "b"), ("c", "b"), ("b", "d")]) == "b"
best_connected([("a", "b"), ("b", "a"), ("a", "b"), ("c", "d"), ("d", "e")]) == "d"  # the same partner counts once
best_connected([("z", "y")]) == "y"
```
```cpp starter
#include <string>
#include <utility>
#include <vector>

std::string best_connected(const std::vector<std::pair<std::string, std::string>>& trades) {
    return trades[0].first;
}
```
```cpp tests
best_connected({{"a", "b"}, {"c", "b"}, {"b", "d"}}) == "b"
best_connected({{"a", "b"}, {"b", "a"}, {"a", "b"}, {"c", "d"}, {"d", "e"}}) == "d"
best_connected({{"z", "y"}}) == "y"
```
```cs starter
string BestConnected(List<(string a, string b)> trades)
{
    return trades[0].a;
}
```
```cs tests
BestConnected([("a", "b"), ("c", "b"), ("b", "d")]) == "b"
BestConnected([("a", "b"), ("b", "a"), ("a", "b"), ("c", "d"), ("d", "e")]) == "d"
BestConnected([("z", "y")]) == "y"
```

### Question
Which kind of collection holds each neighbour only once?

### Logic
1. A table from account to a **set** of neighbours. Each trade adds two entries, one in each direction.
2. Take the account with the largest set.
3. For equal sizes, the smaller name: go through the names in order and only change when a set is really larger.

### Code
```py
def best_connected(trades):
    near = {}
    for a, b in trades:
        near.setdefault(a, set()).add(b)
        near.setdefault(b, set()).add(a)
    return max(sorted(near), key=lambda x: len(near[x]))
```
```cpp
#include <map>
#include <set>
#include <string>
#include <utility>
#include <vector>

std::string best_connected(const std::vector<std::pair<std::string, std::string>>& trades) {
    std::map<std::string, std::set<std::string>> near;
    for (const auto& [a, b] : trades) {
        near[a].insert(b);
        near[b].insert(a);
    }
    std::string best;
    size_t most = 0;
    for (const auto& [name, others] : near)
        if (others.size() > most) {
            most = others.size();
            best = name;
        }
    return best;
}
```
```cs
string BestConnected(List<(string a, string b)> trades)
{
    var near = new Dictionary<string, HashSet<string>>();
    void Add(string a, string b)
    {
        if (!near.TryGetValue(a, out var others)) near[a] = others = [];
        others.Add(b);
    }

    foreach (var (a, b) in trades)
    {
        Add(a, b);
        Add(b, a);
    }
    return near.OrderByDescending(p => p.Value.Count).ThenBy(p => p.Key, StringComparer.Ordinal).First().Key;
}
```
The number of neighbours is called the degree of a node. In networks of accounts, a very high degree is often the first sign of a broker, or of something that compliance should look at.

## In which wave
easy | 4 | breadth first
kind: trace
part: In waves

What does this print?

```py trace
from collections import deque
near = {1: [2, 3], 2: [4], 3: [4, 5], 4: [6], 5: [6], 6: []}
seen, queue = {1}, deque([1])
while queue:
    n = queue.popleft()
    print(n, end=" ")
    for x in near[n]:
        if x not in seen:
            seen.add(x)
            queue.append(x)
```
```out
1 2 3 4 5 6
```

### Question
Which nodes are in the queue after 1 has been handled? Who puts the 4 in, and is it put in again?

### Logic
1. 1 puts in 2 and 3. 2 puts in 4.
2. 3 sees that 4 is known, and puts in 5.
3. 4 puts in 6. 5 finds nothing new.

### Code
If `seen.add` stood after `popleft`, the 4 and the 6 would be printed twice.

## How far does the shock go
medium | 9 | breadth first, network
part: In waves

`owes` is a list of pairs `(a, b)`: if bank `a` fails, bank `b` loses money and fails one day later. Banks are numbered from 0 to `n - 1`. Write `days_to_fail(n, owes, first)`: for each bank the day on which it fails, when all banks in `first` fail on day 0. A bank that survives gets -1.

```py starter
def days_to_fail(n, owes, first):
    return [-1] * n
```
```py tests
days_to_fail(6, [(0, 1), (1, 2), (3, 2), (2, 4)], [0]) == [0, 1, 2, -1, 3, -1]
days_to_fail(6, [(0, 1), (1, 2), (3, 2), (2, 4)], [0, 3]) == [0, 1, 1, 0, 2, -1]
days_to_fail(3, [(0, 1), (1, 0), (1, 1)], [1]) == [1, 0, -1]
days_to_fail(2, [], []) == [-1, -1]
line = [(i, i + 1) for i in range(4999)]
days_to_fail(5000, line, [0])[-1] == 4999
within(0.8, lambda: days_to_fail(5000, line, [0]))
```
```cpp starter
#include <utility>
#include <vector>

std::vector<int> days_to_fail(int n, const std::vector<std::pair<int, int>>& owes, const std::vector<int>& first) {
    return std::vector<int>(n, -1);
}
```
```cpp tests
std::vector<std::pair<int, int>> owes{{0, 1}, {1, 2}, {3, 2}, {2, 4}}, line;
days_to_fail(6, owes, {0}) == {0, 1, 2, -1, 3, -1}
days_to_fail(6, owes, {0, 3}) == {0, 1, 1, 0, 2, -1}
days_to_fail(3, {{0, 1}, {1, 0}, {1, 1}}, {1}) == {1, 0, -1}
days_to_fail(2, {}, {}) == {-1, -1}
for (int i = 0; i < 19999; ++i) { line.push_back({i, i + 1}); }
within(100, [&] { days_to_fail(20000, line, {0}); })
days_to_fail(20000, line, {0}).back() == 19999
```
```cs starter
int[] DaysToFail(int n, List<(int a, int b)> owes, int[] first)
{
    return [.. Enumerable.Repeat(-1, n)];
}
```
```cs tests
List<(int, int)> owes = [(0, 1), (1, 2), (3, 2), (2, 4)];
DaysToFail(6, owes, [0]) == [0, 1, 2, -1, 3, -1]
DaysToFail(6, owes, [0, 3]) == [0, 1, 1, 0, 2, -1]
DaysToFail(3, [(0, 1), (1, 0), (1, 1)], [1]) == [1, 0, -1]
DaysToFail(2, [], []) == [-1, -1]
var line = Enumerable.Range(0, 19_999).Select(i => (i, i + 1)).ToList();
Within(300, () => DaysToFail(20_000, line, [0]))
DaysToFail(20_000, line, [0])[^1] == 19_999
```

### Question
If you started one search per failed bank, how would you combine the results? Can one search do it at once?

### Logic
1. Build the table of neighbours from the pairs.
2. The result starts with -1 everywhere and 0 for the first ones. Put all first ones into the queue.
3. Take a bank out. Each neighbour that still has -1 fails one day later. Put it into the queue.

### Code
```py
from collections import deque

def days_to_fail(n, owes, first):
    near = [[] for _ in range(n)]
    for a, b in owes:
        near[a].append(b)
    day = [-1] * n
    for bank in first:
        day[bank] = 0
    queue = deque(first)
    while queue:
        bank = queue.popleft()
        for other in near[bank]:
            if day[other] < 0:
                day[other] = day[bank] + 1
                queue.append(other)
    return day
```
```cpp
#include <queue>
#include <utility>
#include <vector>

std::vector<int> days_to_fail(int n, const std::vector<std::pair<int, int>>& owes, const std::vector<int>& first) {
    std::vector<std::vector<int>> near(n);
    for (auto [a, b] : owes) near[a].push_back(b);
    std::vector<int> day(n, -1);
    std::queue<int> queue;
    for (int bank : first) {
        day[bank] = 0;
        queue.push(bank);
    }
    while (!queue.empty()) {
        int bank = queue.front();
        queue.pop();
        for (int other : near[bank])
            if (day[other] < 0) {
                day[other] = day[bank] + 1;
                queue.push(other);
            }
    }
    return day;
}
```
```cs
int[] DaysToFail(int n, List<(int a, int b)> owes, int[] first)
{
    var near = Enumerable.Range(0, n).Select(_ => new List<int>()).ToArray();
    foreach (var (a, b) in owes) near[a].Add(b);
    int[] day = [.. Enumerable.Repeat(-1, n)];
    foreach (int bank in first) day[bank] = 0;
    var queue = new Queue<int>(first);
    while (queue.TryDequeue(out int bank))
        foreach (int other in near[bank])
            if (day[other] < 0)
            {
                day[other] = day[bank] + 1;
                queue.Enqueue(other);
            }
    return day;
}
```
One search from many starts costs the same as from one. Real models of contagion add amounts: a bank only fails when its losses are larger than its capital.

## The fewest orders
medium | 9 | breadth first, states
part: Nodes that you do not see

You hold `start` lots and want to hold `goal`. A broker accepts only certain order sizes, positive for buy, negative for sell. Between two orders the position must stay between 0 and `limit`. Each size can be used as often as you like. Write `orders(start, goal, sizes, limit)`: the sizes of the orders in the right order, as few as possible, or an empty list if it is impossible or nothing is to be done. With several shortest ways, any one is fine.

```py starter
def orders(start, goal, sizes, limit):
    return []
```
```py tests
def good(start, goal, sizes, limit, count):
    way, now = orders(start, goal, sizes, limit), start
    for s in way:
        now += s
        if s not in sizes or not 0 <= now <= limit: return "wrong order"
    return now == goal and len(way) == count
good(0, 7, [5, -3], 10, 3) == True
good(3, 4, [10, -3], 11, 4) == True
good(5, 5, [1], 9, 0) == True
orders(0, 7, [4, 2], 10) == []
orders(0, 9, [10, -1], 9) == []  # 10 would be over the limit
good(0, 5000, [1, 7, 50], 5000, 100) == True
```
```cpp starter
#include <vector>

std::vector<int> orders(int start, int goal, const std::vector<int>& sizes, int limit) {
    return {};
}
```
```cpp tests
auto good = [](int start, int goal, std::vector<int> sizes, int limit, size_t count) { auto way = orders(start, goal, sizes, limit); int now = start; for (int s : way) { now += s; if (now < 0 || now > limit || !std::ranges::contains(sizes, s)) return false; } return now == goal && way.size() == count; };
good(0, 7, {5, -3}, 10, 3)
good(3, 4, {10, -3}, 11, 4)
good(5, 5, {1}, 9, 0)
orders(0, 7, {4, 2}, 10).empty()
orders(0, 9, {10, -1}, 9).empty()  // 10 would be over the limit
good(0, 5000, {1, 7, 50}, 5000, 100)
```
```cs starter
List<int> Orders(int start, int goal, int[] sizes, int limit)
{
    return [];
}
```
```cs tests
bool Good(int start, int goal, int[] sizes, int limit, int count) { var way = Orders(start, goal, sizes, limit); int now = start; foreach (int s in way) { now += s; if (now < 0 || now > limit || !sizes.Contains(s)) return false; } return now == goal && way.Count == count; }
Good(0, 7, [5, -3], 10, 3)
Good(3, 4, [10, -3], 11, 4)
Good(5, 5, [1], 9, 0)
Orders(0, 7, [4, 2], 10) == []
Orders(0, 9, [10, -1], 9) == []  // 10 would be over the limit
Good(0, 5000, [1, 7, 50], 5000, 100)
```

### Question
What is a node here, and what is an edge? How do you get the way back when you have arrived?

### Logic
1. A node is a position from 0 to `limit`. An edge is an order.
2. Search in waves from `start`. For each position that you reach for the first time, write down the order that led to it. This is also the note "seen".
3. When you are at the goal, go back: subtract the order that led here, until you are at the start. Then turn the list round.

### Code
```py
from collections import deque

def orders(start, goal, sizes, limit):
    came_by, queue = {start: 0}, deque([start])
    while queue and goal not in came_by:
        now = queue.popleft()
        for s in sizes:
            if 0 <= now + s <= limit and now + s not in came_by:
                came_by[now + s] = s
                queue.append(now + s)
    if goal not in came_by:
        return []
    way = []
    while goal != start:
        way.append(came_by[goal])
        goal -= came_by[goal]
    return way[::-1]
```
```cpp
#include <algorithm>
#include <queue>
#include <vector>

std::vector<int> orders(int start, int goal, const std::vector<int>& sizes, int limit) {
    std::vector<int> came_by(limit + 1, 0);
    std::vector<bool> seen(limit + 1, false);
    std::queue<int> queue;
    queue.push(start);
    seen[start] = true;
    while (!queue.empty()) {
        int now = queue.front();
        queue.pop();
        for (int s : sizes) {
            int then = now + s;
            if (then < 0 || then > limit || seen[then]) continue;
            seen[then] = true;
            came_by[then] = s;
            queue.push(then);
        }
    }
    std::vector<int> way;
    if (!seen[goal]) return way;
    for (; goal != start; goal -= came_by[goal]) way.push_back(came_by[goal]);
    std::reverse(way.begin(), way.end());
    return way;
}
```
```cs
List<int> Orders(int start, int goal, int[] sizes, int limit)
{
    var cameBy = new Dictionary<int, int> { [start] = 0 };
    var queue = new Queue<int>([start]);
    while (queue.TryDequeue(out int now) && !cameBy.ContainsKey(goal))
        foreach (int s in sizes)
            if (now + s >= 0 && now + s <= limit && cameBy.TryAdd(now + s, s)) queue.Enqueue(now + s);
    var way = new List<int>();
    if (!cameBy.ContainsKey(goal)) return way;
    for (; goal != start; goal -= cameBy[goal]) way.Add(cameBy[goal]);
    way.Reverse();
    return way;
}
```
Storing "how did I get here" for each node is the general way to turn a distance into a route.

## What is a situation
easy | 3 | breadth first, states
kind: choice
part: Nodes that you do not see

The same task, with one new rule: at most two sell orders are allowed in the whole sequence. What is a node now?

```choices
- The position, exactly as before | Two ways to the same position can differ: one has used up its sell orders, the other has not.
- The list of all orders so far | This is right, but there are far more lists than needed.
+ The position and the sell orders used | Everything that decides what is possible from here.
- The number of orders so far | That is the distance, the search counts it anyway.
```

### Question
You stand at position 5. What else must you know to say which moves are allowed?

### Logic
1. A node must hold everything that matters for the future, and nothing else.
2. The number of nodes is now (limit + 1) * 3.

### Code
Adding a small counter to the node is a standard move: fuel left, coupons used, conversions made. If the counter gets large, the graph does too.

## Name the circle
medium | 11 | depth first, cycles
part: In, and back out

`needs` says for each signal which other signals it needs. Write `find_circle(needs)`: a list of signals in which each one needs the next one, and the last one is the same as the first. If there is no circle, return an empty list. If there are several, any one is fine.

```py starter
def find_circle(needs):
    return []
```
```py tests
def good(needs):
    c = find_circle(needs)
    return len(c) > 1 and c[0] == c[-1] and all(b in needs.get(a, []) for a, b in zip(c, c[1:]))
good({"a": ["b"], "b": ["c"], "c": ["a"]}) == True
good({"x": ["a"], "a": ["b"], "b": ["a"]}) == True  # x is not part of the circle
good({"a": ["a"]}) == True
find_circle({"a": ["b", "c"], "b": ["d"], "c": ["d"], "d": []}) == []  # two ways, no circle
find_circle({}) == []
good({"p": ["q"], "q": [], "r": ["s"], "s": ["t"], "t": ["r"]}) == True
ladder = {i: [i + 1, i + 2] for i in range(300)}
find_circle(ladder) == []
```
```cpp starter
#include <map>
#include <string>
#include <vector>

using Needs = std::map<std::string, std::vector<std::string>>;

std::vector<std::string> find_circle(const Needs& needs) {
    return {};
}
```
```cpp tests
auto good = [](const Needs& needs) { auto c = find_circle(needs); if (c.size() < 2 || c.front() != c.back()) return false; for (size_t i = 0; i + 1 < c.size(); ++i) if (!needs.contains(c[i]) || !std::ranges::contains(needs.at(c[i]), c[i + 1])) return false; return true; };
good({{"a", {"b"}}, {"b", {"c"}}, {"c", {"a"}}})
good({{"x", {"a"}}, {"a", {"b"}}, {"b", {"a"}}})
good({{"a", {"a"}}})
find_circle({{"a", {"b", "c"}}, {"b", {"d"}}, {"c", {"d"}}, {"d", {}}}).empty()
find_circle({}).empty()
good({{"p", {"q"}}, {"q", {}}, {"r", {"s"}}, {"s", {"t"}}, {"t", {"r"}}})
Needs ladder;
for (int i = 0; i < 300; ++i) { ladder[std::to_string(i)] = {std::to_string(i + 1), std::to_string(i + 2)}; }
find_circle(ladder).empty()
```
```cs starter
List<string> FindCircle(Dictionary<string, string[]> needs)
{
    return [];
}
```
```cs tests
bool Good(Dictionary<string, string[]> needs) { var c = FindCircle(needs); return c.Count > 1 && c[0] == c[^1] && c.Zip(c.Skip(1)).All(p => needs.GetValueOrDefault(p.First, []).Contains(p.Second)); }
Good(new() { ["a"] = ["b"], ["b"] = ["c"], ["c"] = ["a"] })
Good(new() { ["x"] = ["a"], ["a"] = ["b"], ["b"] = ["a"] })
Good(new() { ["a"] = ["a"] })
FindCircle(new() { ["a"] = ["b", "c"], ["b"] = ["d"], ["c"] = ["d"], ["d"] = [] }) == []
FindCircle([]) == []
Good(new() { ["p"] = ["q"], ["q"] = [], ["r"] = ["s"], ["s"] = ["t"], ["t"] = ["r"] })
var ladder = Enumerable.Range(0, 300).ToDictionary(i => i.ToString(), i => new[] { (i + 1).ToString(), (i + 2).ToString() });
FindCircle(ladder) == []
```

### Question
You are inside "a", went to "b", and see an arrow back to "a". How do you know that "a" is still open? And which nodes belong to the circle?

### Logic
1. Keep the path of the open nodes as a list, and a set of finished nodes.
2. Visiting a node: if it is on the path, the circle is the part of the path from there, plus the node itself.
3. If it is finished, there is nothing to find.
4. Otherwise put it on the path, visit all it needs, take it off the path and mark it as finished.
5. Start a visit from every signal, because the graph can have separate parts.

### Code
```py
def find_circle(needs):
    path, done = [], set()

    def visit(node):
        if node in path:
            return path[path.index(node):] + [node]
        if node in done:
            return []
        path.append(node)
        for other in needs.get(node, []):
            circle = visit(other)
            if circle:
                return circle
        path.pop()
        done.add(node)
        return []

    for node in needs:
        circle = visit(node)
        if circle:
            return circle
    return []
```
```cpp
#include <algorithm>
#include <map>
#include <set>
#include <string>
#include <vector>

using Needs = std::map<std::string, std::vector<std::string>>;

class Walk {
    const Needs& needs;
    std::vector<std::string> path;
    std::set<std::string> done;

public:
    explicit Walk(const Needs& n) : needs(n) {}

    std::vector<std::string> visit(const std::string& node) {
        if (auto at = std::ranges::find(path, node); at != path.end()) {
            std::vector<std::string> circle(at, path.end());
            circle.push_back(node);
            return circle;
        }
        if (done.contains(node)) return {};
        path.push_back(node);
        if (auto it = needs.find(node); it != needs.end())
            for (const auto& other : it->second)
                if (auto circle = visit(other); !circle.empty()) return circle;
        path.pop_back();
        done.insert(node);
        return {};
    }
};

std::vector<std::string> find_circle(const Needs& needs) {
    Walk walk(needs);
    for (const auto& [node, _] : needs)
        if (auto circle = walk.visit(node); !circle.empty()) return circle;
    return {};
}
```
```cs
List<string> FindCircle(Dictionary<string, string[]> needs)
{
    var path = new List<string>();
    var done = new HashSet<string>();

    List<string> Visit(string node)
    {
        int at = path.IndexOf(node);
        if (at >= 0) return [.. path.Skip(at), node];
        if (done.Contains(node)) return [];
        path.Add(node);
        foreach (string other in needs.GetValueOrDefault(node, []))
            if (Visit(other) is { Count: > 0 } circle) return circle;
        path.RemoveAt(path.Count - 1);
        done.Add(node);
        return [];
    }

    foreach (string node in needs.Keys)
        if (Visit(node) is { Count: > 0 } circle) return circle;
    return [];
}
```
Without `done` the answer would be the same, but the ladder in the last test would take longer than the age of the universe: each node would be visited again on each way that leads to it. Searching the path from its start is O(length). For very long paths keep the state in a table as in the lesson.

## Two states are not enough
easy | 4 | depth first, cycles
kind: choice
part: In, and back out

A check for circles only knows "seen" and "not seen". It reports a circle whenever an arrow leads to a seen node. For which graph is the report wrong?

```choices
- a needs b, b needs a | This is a circle, and it is reported.
- a needs a | A circle with one node, and it is reported.
+ a needs b and c, both need d | d is reached a second time through c. That is only a second way.
- a needs b, b needs c, c needs d | Nothing is seen twice, so nothing is reported.
```

### Question
In which graph can you reach a node on two ways without ever coming back to where you were?

### Logic
1. The node d is finished when c looks at it.
2. A circle needs an arrow to a node that is still open.

### Code
For graphs **without** arrows two states are enough. There, a second way to a seen node really is a circle, as long as you do not count the edge you came from.

## When is everything ready
medium | 11 | topological order, critical path
part: In the right order

Each job has a duration and a list of jobs that must be finished before it. Any number of jobs can run at the same time. Write `finish(jobs)`: the earliest time at which everything is finished, starting at time 0. If the jobs wait for each other in a circle, return -1.

```py starter
def finish(jobs):
    return sum(duration for duration, needs in jobs.values())
```
```py tests
finish({"load": (5, []), "clean": (3, ["load"]), "signal": (4, ["clean"]), "risk": (10, ["load"]), "orders": (1, ["signal", "risk"])}) == 16
finish({"a": (7, []), "b": (2, [])}) == 7
finish({"a": (1, ["b"]), "b": (1, ["a"]), "c": (9, [])}) == -1
finish({}) == 0
finish({"c": (1, ["b"]), "b": (1, ["a"]), "a": (1, [])}) == 3
finish({"x": (3, ["x"])}) == -1
```
```cpp starter
#include <map>
#include <string>
#include <vector>

struct Job { int duration; std::vector<std::string> needs; };

int finish(const std::map<std::string, Job>& jobs) {
    return 0;
}
```
```cpp tests
finish({{"load", {5, {}}}, {"clean", {3, {"load"}}}, {"signal", {4, {"clean"}}}, {"risk", {10, {"load"}}}, {"orders", {1, {"signal", "risk"}}}}) == 16
finish({{"a", {7, {}}}, {"b", {2, {}}}}) == 7
finish({{"a", {1, {"b"}}}, {"b", {1, {"a"}}}, {"c", {9, {}}}}) == -1
finish({}) == 0
finish({{"c", {1, {"b"}}}, {"b", {1, {"a"}}}, {"a", {1, {}}}}) == 3
finish({{"x", {3, {"x"}}}}) == -1
```
```cs starter
int Finish(Dictionary<string, (int duration, string[] needs)> jobs)
{
    return 0;
}
```
```cs tests
Finish(new() { ["load"] = (5, []), ["clean"] = (3, ["load"]), ["signal"] = (4, ["clean"]), ["risk"] = (10, ["load"]), ["orders"] = (1, ["signal", "risk"]) }) == 16
Finish(new() { ["a"] = (7, []), ["b"] = (2, []) }) == 7
Finish(new() { ["a"] = (1, ["b"]), ["b"] = (1, ["a"]), ["c"] = (9, []) }) == -1
Finish([]) == 0
Finish(new() { ["c"] = (1, ["b"]), ["b"] = (1, ["a"]), ["a"] = (1, []) }) == 3
Finish(new() { ["x"] = (3, ["x"]) }) == -1
```

### Question
When can a job start, if you know when each job that it needs is finished?

### Logic
1. Bring the jobs into an order as in the lesson.
2. A job starts at the latest end of all jobs it needs, or at 0. It ends after its duration.
3. When you take a job out of the queue, all it needs is finished. Its end can be calculated, and handed on to those that wait for it.
4. If fewer jobs were handled than there are, there is a circle: -1.
5. The answer is the largest end.

### Code
```py
from collections import deque

def finish(jobs):
    waiting = {job: len(needs) for job, (_, needs) in jobs.items()}
    used_by = {}
    for job, (_, needs) in jobs.items():
        for n in needs:
            used_by.setdefault(n, []).append(job)
    start = {job: 0 for job in jobs}
    queue, done, last = deque(j for j in jobs if waiting[j] == 0), 0, 0
    while queue:
        job = queue.popleft()
        done += 1
        end = start[job] + jobs[job][0]
        last = max(last, end)
        for other in used_by.get(job, []):
            start[other] = max(start[other], end)
            waiting[other] -= 1
            if waiting[other] == 0:
                queue.append(other)
    return last if done == len(jobs) else -1
```
```cpp
#include <algorithm>
#include <map>
#include <queue>
#include <string>
#include <vector>

struct Job { int duration; std::vector<std::string> needs; };

int finish(const std::map<std::string, Job>& jobs) {
    std::map<std::string, int> waiting, start;
    std::map<std::string, std::vector<std::string>> used_by;
    std::queue<std::string> queue;
    for (const auto& [name, job] : jobs) {
        waiting[name] = static_cast<int>(job.needs.size());
        for (const auto& n : job.needs) used_by[n].push_back(name);
        if (job.needs.empty()) queue.push(name);
    }
    size_t done = 0;
    int last = 0;
    while (!queue.empty()) {
        std::string name = queue.front();
        queue.pop();
        ++done;
        int end = start[name] + jobs.at(name).duration;
        last = std::max(last, end);
        for (const auto& other : used_by[name]) {
            start[other] = std::max(start[other], end);
            if (--waiting[other] == 0) queue.push(other);
        }
    }
    return done == jobs.size() ? last : -1;
}
```
```cs
int Finish(Dictionary<string, (int duration, string[] needs)> jobs)
{
    var waiting = jobs.ToDictionary(j => j.Key, j => j.Value.needs.Length);
    var usedBy = jobs.SelectMany(j => j.Value.needs, (j, n) => (n, j.Key)).ToLookup(p => p.n, p => p.Key);
    var start = jobs.Keys.ToDictionary(j => j, _ => 0);
    var queue = new Queue<string>(jobs.Keys.Where(j => waiting[j] == 0));
    int done = 0, last = 0;
    while (queue.TryDequeue(out string? job))
    {
        done++;
        int end = start[job] + jobs[job].duration;
        last = Math.Max(last, end);
        foreach (string other in usedBy[job])
        {
            start[other] = Math.Max(start[other], end);
            if (--waiting[other] == 0) queue.Enqueue(other);
        }
    }
    return done == jobs.Count ? last : -1;
}
```
The chain that decides the result, here load, risk, orders, is called the critical path. Making any other job faster changes nothing.

## Faster, but where
easy | 3 | critical path
kind: choice
part: In the right order

load takes 5 minutes, then clean (3) and risk (10) run at the same time. signal (4) needs clean, and orders (1) needs signal and risk. You can make one job twice as fast. Which one helps the most?

```choices
- load, from 5 to 2.5 | It saves 2.5 minutes: everything waits for it.
- signal, from 4 to 2 | orders waits for risk anyway, until minute 15.
+ risk, from 10 to 5 | orders can start at minute 12 instead of 15.
- clean, from 3 to 1.5 | This branch is finished at minute 12 already and waits for risk.
```

### Question
Which chain is the longest? How long is the second longest?

### Logic
1. load, risk, orders: 5 + 10 + 1 = 16.
2. load, clean, signal, orders: 5 + 3 + 4 + 1 = 13.
3. With risk = 5 the first chain takes 11, and now the second one with 13 decides. This saves 3 minutes.
4. With load = 2.5 the total is 13.5. This saves 2.5.

### Code
After each improvement look again: the longest chain can be a different one now. This is the same rule as with profiling.

## Two teams
medium | 9 | graphs, two colours
part: In waves

Some accounts must not be handled by the same person. `conflicts` holds pairs of accounts, numbered from 0 to `n - 1`. Write `two_teams(n, conflicts)`: true if all accounts can be split between two people without a conflict.

```py starter
def two_teams(n, conflicts):
    return True
```
```py tests
two_teams(4, [(0, 1), (1, 2), (2, 3), (3, 0)]) == True
two_teams(3, [(0, 1), (1, 2), (2, 0)]) == False
two_teams(5, [(3, 4)]) == True
two_teams(6, [(0, 1), (2, 3), (3, 4), (4, 2)]) == False  # the problem is in a separate part
two_teams(1, []) == True
two_teams(2, [(1, 1)]) == False
two_teams(3, [(1, 0), (2, 1)]) == True
```
```cpp starter
#include <utility>
#include <vector>

bool two_teams(int n, const std::vector<std::pair<int, int>>& conflicts) {
    return true;
}
```
```cpp tests
two_teams(4, {{0, 1}, {1, 2}, {2, 3}, {3, 0}})
!two_teams(3, {{0, 1}, {1, 2}, {2, 0}})
two_teams(5, {{3, 4}})
!two_teams(6, {{0, 1}, {2, 3}, {3, 4}, {4, 2}})
two_teams(1, {})
!two_teams(2, {{1, 1}})
two_teams(3, {{1, 0}, {2, 1}})
```
```cs starter
bool TwoTeams(int n, List<(int a, int b)> conflicts)
{
    return true;
}
```
```cs tests
TwoTeams(4, [(0, 1), (1, 2), (2, 3), (3, 0)])
!TwoTeams(3, [(0, 1), (1, 2), (2, 0)])
TwoTeams(5, [(3, 4)])
!TwoTeams(6, [(0, 1), (2, 3), (3, 4), (4, 2)])
TwoTeams(1, [])
!TwoTeams(2, [(1, 1)])
TwoTeams(3, [(1, 0), (2, 1)])
```

### Question
If account 0 goes to the first person, what follows for its neighbours? And for their neighbours?

### Logic
1. Put any account without a team into team 1. All its neighbours must go to team 2, their neighbours to team 1, and so on.
2. Walk through the graph and give out the teams. If a neighbour has the **same** team as you, it is impossible.
3. Do this for each separate part of the graph.

### Code
```py
def two_teams(n, conflicts):
    near = [[] for _ in range(n)]
    for a, b in conflicts:
        near[a].append(b)
        near[b].append(a)
    team = [0] * n
    for first in range(n):
        if team[first]:
            continue
        team[first] = 1
        stack = [first]
        while stack:
            a = stack.pop()
            for b in near[a]:
                if team[b] == team[a]:
                    return False
                if not team[b]:
                    team[b] = -team[a]
                    stack.append(b)
    return True
```
```cpp
#include <utility>
#include <vector>

bool two_teams(int n, const std::vector<std::pair<int, int>>& conflicts) {
    std::vector<std::vector<int>> near(n);
    for (auto [a, b] : conflicts) {
        near[a].push_back(b);
        near[b].push_back(a);
    }
    std::vector<int> team(n, 0), stack;
    for (int first = 0; first < n; ++first) {
        if (team[first]) continue;
        team[first] = 1;
        stack.push_back(first);
        while (!stack.empty()) {
            int a = stack.back();
            stack.pop_back();
            for (int b : near[a]) {
                if (team[b] == team[a]) return false;
                if (!team[b]) {
                    team[b] = -team[a];
                    stack.push_back(b);
                }
            }
        }
    }
    return true;
}
```
```cs
bool TwoTeams(int n, List<(int a, int b)> conflicts)
{
    var near = conflicts.Concat(conflicts.Select(c => (a: c.b, b: c.a))).ToLookup(c => c.a, c => c.b);
    var team = new int[n];
    var stack = new Stack<int>();
    for (int first = 0; first < n; first++)
    {
        if (team[first] != 0) continue;
        team[first] = 1;
        stack.Push(first);
        while (stack.TryPop(out int a))
            foreach (int b in near[a])
            {
                if (team[b] == team[a]) return false;
                if (team[b] != 0) continue;
                team[b] = -team[a];
                stack.Push(b);
            }
    }
    return true;
}
```
Such a graph is called bipartite. It is impossible exactly when there is a circle with an odd number of nodes. With three teams the same question becomes one of the really hard ones, for which no fast method is known.
