---
title: Networks
about: Groups that grow, the cheapest way to connect everything, and the best route with its stations
minutes: 30
---
Now the connections have a cost: a fee, a delay, a distance. The questions become "which accounts belong together after each new trade?", "what is the cheapest way to connect everything?" and "what is the best route, station by station?". For each of them there is one method that you should be able to write from memory.

| Word | In plain words |
|---|---|
| weight | The cost of an edge |
| component | A group of nodes that are connected, directly or through others |
| spanning tree | Just enough edges to connect all nodes, without a circle |
| relax | Look whether a way becomes better by going over this edge |

## Groups that grow together

Walking through the graph tells you the groups **once**. If new connections arrive all the time, use **union-find**. Each node points to another node of its group, and the last one is the boss of the group:

```py run
boss = list(range(6))
size = [1] * 6

def find(x):
    while boss[x] != x:
        boss[x] = boss[boss[x]]      # a shortcut for the next time
        x = boss[x]
    return x

def join(a, b):
    a, b = find(a), find(b)
    if a == b:
        return False                 # they were in one group already
    if size[a] < size[b]:
        a, b = b, a
    boss[b] = a                      # the smaller group goes under the larger one
    size[a] += size[b]
    return True

print(join(0, 1), join(2, 3), join(1, 3), join(0, 2))
print(find(3) == find(0), find(4) == find(0), size[find(3)])
```
```out
True True True False
True False 4
```

With the shortcut and "small under large", each call costs practically O(1). Two things make it so useful: `join` tells you whether something new was connected, and the boss is a place where you can keep facts about the group, such as its size or its total exposure.

What it cannot do: take a connection away again.

## Connect everything as cheaply as possible

You have a list of possible lines with costs. Which ones do you take, so that everything is connected and the sum is as small as possible? **Kruskal's method**: go through the lines from cheap to expensive, and take each one that connects two different groups.

```py run
lines = [(4, "NY", "LON"), (9, "NY", "TKY"), (7, "LON", "FRA"), (3, "FRA", "ZRH"), (8, "NY", "FRA"), (6, "LON", "TKY")]
boss = {}

def find(x):
    boss.setdefault(x, x)
    while boss[x] != x:
        x = boss[x]
    return x

total = 0
for cost, a, b in sorted(lines):
    if find(a) != find(b):
        boss[find(a)] = find(b)
        total += cost
        print(cost, a, b)
print("total", total)
```
```out
3 FRA ZRH
4 NY LON
6 LON TKY
7 LON FRA
total 20
```

Sorting costs O(E log E), the rest is nearly free. It is one of the rare cases where always taking the cheapest step gives the best result.

On trading desks this is used for correlations: distance = small when two stocks move together. The spanning tree shows the skeleton of the market. If you leave out the k - 1 longest lines, you get k clusters.

## The route, not only its length

Dijkstra's method always continues from the node that is closest to the start. To get the route, note for each node **where you came from** whenever its distance improves:

```py run
import heapq

roads = {"A": {"B": 4, "C": 1}, "C": {"B": 2, "D": 7}, "B": {"D": 3}, "D": {}}
best, came_from, heap = {"A": 0}, {}, [(0, "A")]
while heap:
    d, x = heapq.heappop(heap)
    if d > best[x]:
        continue                     # an old entry, there was a better one
    for y, cost in roads[x].items():
        if d + cost < best.get(y, float("inf")):
            best[y] = d + cost
            came_from[y] = x
            heapq.heappush(heap, (d + cost, y))

way, x = ["D"], "D"
while x != "A":
    x = came_from[x]
    way.append(x)
print(best["D"], way[::-1])
```
```out
6 ['A', 'C', 'B', 'D']
```

- Cost: O(E log V).
- It only works if no edge has a **negative** cost. Once a node is taken from the heap, its distance is final, and a negative edge would break this promise.
- The same loop answers other questions if you change how costs are combined: the **widest** route (the smallest edge on the way should be as large as possible), or the most reliable one (multiply probabilities).

## Limited steps, negative costs

Sometimes the number of edges is limited: "at most 3 conversions". Then work in rounds. After round k you know the best cost with at most k edges:

```py run
edges = [("USD", "EUR", 5), ("USD", "GBP", 1), ("GBP", "CHF", 1), ("CHF", "EUR", 1)]
cost = {"USD": 0}
for round in range(1, 4):
    new = dict(cost)
    for a, b, c in edges:
        if a in cost and cost[a] + c < new.get(b, float("inf")):
            new[b] = cost[a] + c
    cost = new
    print(round, cost)
```
```out
1 {'USD': 0, 'EUR': 5, 'GBP': 1}
2 {'USD': 0, 'EUR': 5, 'GBP': 1, 'CHF': 2}
3 {'USD': 0, 'EUR': 3, 'GBP': 1, 'CHF': 2}
```

Look at `new = dict(cost)`: each round reads only the results of the round before. Without the copy, one round could use several edges in a row.

This is the method of Bellman and Ford, O(rounds * E). It also works with negative costs. If something still gets better after V - 1 rounds, there is a circle with a negative sum: going round it makes you richer and richer. The logic gym uses this to find arbitrage between currencies.

## All pairs at once

For small networks (up to about 400 nodes) three loops give the best cost between **every** pair:

```py run
INF = float("inf")
d = [[0, 3, INF, 7],
     [8, 0, 2, INF],
     [5, INF, 0, 1],
     [2, INF, INF, 0]]
n = 4
for k in range(n):
    for i in range(n):
        for j in range(n):
            d[i][j] = min(d[i][j], d[i][k] + d[k][j])
for row in d:
    print(row)
```
```out
[0, 3, 5, 6]
[5, 0, 2, 3]
[3, 6, 0, 1]
[2, 5, 7, 0]
```

After round k, all ways that change only at the nodes 0 to k are taken into account. So `k` must be the **outer** loop. This is the Floyd-Warshall method.

| Question | Method | Cost |
|---|---|---|
| all edges cost the same | breadth first | O(V + E) |
| costs are not negative | Dijkstra | O(E log V) |
| negative costs, or at most k edges | Bellman-Ford | O(k * E) |
| every pair | Floyd-Warshall | O(V³) |

# Practice

## Pick the method
easy | 4 | shortest paths, choosing
kind: match
part: All pairs at once
labels: breadth first | Dijkstra | Bellman-Ford | Floyd-Warshall | union-find

Which method fits the task best?

```pairs
The fastest route for an order between two of 5,000 servers, each line has a delay => Dijkstra | Costs are not negative, one start.
The cheapest exchange with at most 3 conversions => Bellman-Ford | Three rounds.
A table with the best rate between each two of 40 currencies => Floyd-Warshall | 40³ is only 64,000 steps.
After each new link: how many separate groups are left? => union-find | The number falls by one whenever a join is new.
The fewest stations between two accounts => breadth first | Each edge counts the same.
```

### Question
Is there a cost, a limit on the steps, one start or all pairs, or only the question who belongs together?

### Logic
1. No costs: breadth first.
2. Costs, one start: Dijkstra. With a limit or with negative costs: Bellman-Ford.
3. All pairs in a small network: Floyd-Warshall.
4. Groups that only grow: union-find.

### Code
In an interview, saying why Dijkstra does **not** fit, because of a negative cost or a limit, is worth as much as the code.

## Which loop is outside
easy | 3 | shortest paths
kind: choice
part: All pairs at once

Somebody writes the three loops in the order `i`, `j`, `k`, with `k` inside. What happens?

```choices
- The result is the same, only slower | The number of steps is the same. The result is not.
- It runs for ever | Three simple loops always end.
+ Some distances stay too large | Ways over several stations need results that are not there yet.
- Some distances become too small | Every value belongs to a real way, so it is never too small.
```

### Question
With `k` inside, the pair (0, 1) is finished before any other pair is looked at. What may still be missing at this moment?

### Logic
1. The way from 0 to 1 may go over 2 and 3. For this you need the distance from 2 to 1, or from 0 to 3, with its stations.
2. These are improved only later, and nobody comes back to (0, 1).

### Code
Memory aid: the station in the middle is the outer loop.

## How many groups after each link
medium | 9 | union-find
part: Groups that grow together

There are `n` accounts, numbered from 0. Links arrive one by one. Write `groups(n, links)`: after each link, the number of separate groups.

```py starter
def groups(n, links):
    return []
```
```py tests
groups(5, [(0, 1), (2, 3), (1, 0), (1, 3), (4, 4)]) == [4, 3, 3, 2, 2]
groups(3, []) == []
groups(2, [(0, 1), (0, 1)]) == [1, 1]
line = [(i, i + 1) for i in range(29999)]
groups(30000, line)[-1] == 1
within(1.0, lambda: groups(30000, line))
within(1.0, lambda: groups(30000, line[::-1]))
```
```cpp starter
#include <utility>
#include <vector>

std::vector<int> groups(int n, const std::vector<std::pair<int, int>>& links) {
    return {};
}
```
```cpp tests
groups(5, {{0, 1}, {2, 3}, {1, 0}, {1, 3}, {4, 4}}) == {4, 3, 3, 2, 2}
groups(3, {}).empty()
groups(2, {{0, 1}, {0, 1}}) == {1, 1}
std::vector<std::pair<int, int>> line, back;
for (int i = 0; i < 99999; ++i) { line.push_back({i, i + 1}); }
back.assign(line.rbegin(), line.rend());
groups(100000, line).back() == 1
within(200, [&] { groups(100000, line); groups(100000, back); })
```
```cs starter
int[] Groups(int n, List<(int a, int b)> links)
{
    return [];
}
```
```cs tests
Groups(5, [(0, 1), (2, 3), (1, 0), (1, 3), (4, 4)]) == [4, 3, 3, 2, 2]
Groups(3, []) == []
Groups(2, [(0, 1), (0, 1)]) == [1, 1]
var line = Enumerable.Range(0, 29_999).Select(i => (i, i + 1)).ToList();
var back = Enumerable.Reverse(line).ToList();
Groups(30_000, line)[^1] == 1
Within(500, () => { Groups(30_000, line); Groups(30_000, back); })
```

### Question
By how much does the number of groups change with one link? When does it not change?

### Logic
1. At the beginning everybody is alone: `n` groups.
2. A link between two different groups makes one group out of two: one less.
3. A link inside a group changes nothing. `find(a) == find(b)` tells you.

### Code
```py
def groups(n, links):
    boss, size = list(range(n)), [1] * n

    def find(x):
        while boss[x] != x:
            boss[x] = boss[boss[x]]
            x = boss[x]
        return x

    result = []
    for a, b in links:
        a, b = find(a), find(b)
        if a != b:
            if size[a] < size[b]:
                a, b = b, a
            boss[b] = a
            size[a] += size[b]
            n -= 1
        result.append(n)
    return result
```
```cpp
#include <numeric>
#include <utility>
#include <vector>

std::vector<int> groups(int n, const std::vector<std::pair<int, int>>& links) {
    std::vector<int> boss(n), size(n, 1), result;
    std::iota(boss.begin(), boss.end(), 0);
    auto find = [&](int x) {
        while (boss[x] != x) x = boss[x] = boss[boss[x]];
        return x;
    };
    for (auto [a, b] : links) {
        a = find(a);
        b = find(b);
        if (a != b) {
            if (size[a] < size[b]) std::swap(a, b);
            boss[b] = a;
            size[a] += size[b];
            --n;
        }
        result.push_back(n);
    }
    return result;
}
```
```cs
int[] Groups(int n, List<(int a, int b)> links)
{
    int[] boss = [.. Enumerable.Range(0, n)], size = [.. Enumerable.Repeat(1, n)];

    int Find(int x)
    {
        while (boss[x] != x) x = boss[x] = boss[boss[x]];
        return x;
    }

    var result = new List<int>();
    foreach (var link in links)
    {
        int a = Find(link.a), b = Find(link.b);
        if (a != b)
        {
            if (size[a] < size[b]) (a, b) = (b, a);
            boss[b] = a;
            size[a] += size[b];
            n--;
        }
        result.Add(n);
    }
    return [.. result];
}
```
To handle links that **disappear**, go through the day backwards: then every disappearing link becomes a new one. This trick is asked surprisingly often.

## The forgotten boss
easy | 5 | union-find
kind: bug
part: Groups that grow together

Some accounts that are linked do not show up in the same group. Click the wrong line, then fix it.

```py buggy
def same_group(n, links, x, y):
    boss = list(range(n))

    def find(a):
        while boss[a] != a:
            a = boss[a]
        return a

    for a, b in links:
        boss[a] = find(b)  #!bug
    return find(x) == find(y)
```
```py tests
same_group(4, [(0, 1), (0, 2)], 1, 2) == True
same_group(4, [(0, 1), (2, 3)], 0, 3) == False
same_group(4, [(0, 1), (2, 3), (0, 2)], 1, 3) == True
same_group(3, [(0, 1), (1, 0)], 0, 1) == True
```

### Question
After the link (0, 1), account 0 points to 1. What happens to this arrow with the link (0, 2)?

### Logic
1. `boss[a] = ...` overwrites the arrow of account 0. The connection to 1 is lost.
2. Not the account itself, but the boss of its group must go under the other boss.

### Code
```py
def same_group(n, links, x, y):
    boss = list(range(n))

    def find(a):
        while boss[a] != a:
            a = boss[a]
        return a

    for a, b in links:
        boss[find(a)] = find(b)
    return find(x) == find(y)
```
The rule: only bosses get a new arrow. If you see `boss[a] =` with a node that did not come out of `find`, look twice.

## The skeleton of the market
medium | 11 | spanning tree, union-find
part: Connect everything as cheaply as possible

`distance` is a list of `(d, a, b)`: stocks `a` and `b` (numbers from 0 to `n - 1`) have the distance `d`. Write `clusters(n, distance, k)`: connect the closest stocks first, and stop when only `k` groups are left. Return for each stock the smallest number in its group. `k` groups can always be reached.

```py starter
def clusters(n, distance, k):
    return list(range(n))
```
```py tests
near = [(9, 0, 3), (1, 0, 1), (2, 3, 4), (8, 1, 2), (3, 2, 3)]
clusters(5, near, 5) == [0, 1, 2, 3, 4]
clusters(5, near, 3) == [0, 0, 2, 3, 3]
clusters(5, near, 2) == [0, 0, 2, 2, 2]
clusters(5, near, 1) == [0, 0, 0, 0, 0]
clusters(3, [(1, 2, 1), (2, 1, 2), (5, 0, 2)], 2) == [0, 1, 1]
clusters(3, [(1, 2, 1), (2, 1, 2), (5, 0, 2)], 1) == [0, 0, 0]  # the second line is inside a group
```
```cpp starter
#include <vector>

struct Line { double d; int a, b; };

std::vector<int> clusters(int n, std::vector<Line> distance, int k) {
    return std::vector<int>(n, 0);
}
```
```cpp tests
std::vector<Line> near{{9, 0, 3}, {1, 0, 1}, {2, 3, 4}, {8, 1, 2}, {3, 2, 3}};
clusters(5, near, 5) == {0, 1, 2, 3, 4}
clusters(5, near, 3) == {0, 0, 2, 3, 3}
clusters(5, near, 2) == {0, 0, 2, 2, 2}
clusters(5, near, 1) == {0, 0, 0, 0, 0}
clusters(3, {{1, 2, 1}, {2, 1, 2}, {5, 0, 2}}, 2) == {0, 1, 1}
clusters(3, {{1, 2, 1}, {2, 1, 2}, {5, 0, 2}}, 1) == {0, 0, 0}
```
```cs starter
int[] Clusters(int n, List<(double d, int a, int b)> distance, int k)
{
    return new int[n];
}
```
```cs tests
List<(double, int, int)> near = [(9, 0, 3), (1, 0, 1), (2, 3, 4), (8, 1, 2), (3, 2, 3)];
Clusters(5, near, 5) == [0, 1, 2, 3, 4]
Clusters(5, near, 3) == [0, 0, 2, 3, 3]
Clusters(5, near, 2) == [0, 0, 2, 2, 2]
Clusters(5, near, 1) == [0, 0, 0, 0, 0]
Clusters(3, [(1, 2, 1), (2, 1, 2), (5, 0, 2)], 2) == [0, 1, 1]
Clusters(3, [(1, 2, 1), (2, 1, 2), (5, 0, 2)], 1) == [0, 0, 0]
```

### Question
Kruskal's method goes from many groups to one. When do you have to stop to get `k` groups?

### Logic
1. Sort by distance. Start with `n` groups.
2. For each pair: if there are only `k` groups left, stop. If the two are in different groups, join them and count down.
3. For the result: always put the larger boss under the smaller one. Then `find(x)` is the smallest number of the group.

### Code
```py
def clusters(n, distance, k):
    boss = list(range(n))

    def find(x):
        while boss[x] != x:
            boss[x] = boss[boss[x]]
            x = boss[x]
        return x

    left = n
    for _, a, b in sorted(distance):
        if left == k:
            break
        a, b = find(a), find(b)
        if a != b:
            boss[max(a, b)] = min(a, b)
            left -= 1
    return [find(x) for x in range(n)]
```
```cpp
#include <algorithm>
#include <numeric>
#include <vector>

struct Line { double d; int a, b; };

std::vector<int> clusters(int n, std::vector<Line> distance, int k) {
    std::vector<int> boss(n);
    std::iota(boss.begin(), boss.end(), 0);
    auto find = [&](int x) {
        while (boss[x] != x) x = boss[x] = boss[boss[x]];
        return x;
    };
    std::ranges::sort(distance, {}, &Line::d);
    int left = n;
    for (const Line& line : distance) {
        if (left == k) break;
        int a = find(line.a), b = find(line.b);
        if (a == b) continue;
        boss[std::max(a, b)] = std::min(a, b);
        --left;
    }
    for (int x = 0; x < n; ++x) boss[x] = find(x);
    return boss;
}
```
```cs
int[] Clusters(int n, List<(double d, int a, int b)> distance, int k)
{
    int[] boss = [.. Enumerable.Range(0, n)];

    int Find(int x)
    {
        while (boss[x] != x) x = boss[x] = boss[boss[x]];
        return x;
    }

    int left = n;
    foreach (var line in distance.OrderBy(l => l.d))
    {
        if (left == k) break;
        int a = Find(line.a), b = Find(line.b);
        if (a == b) continue;
        boss[Math.Max(a, b)] = Math.Min(a, b);
        left--;
    }
    return [.. Enumerable.Range(0, n).Select(Find)];
}
```
From a correlation `r` you get a distance with `sqrt(2 * (1 - r))`: 0 for stocks that move exactly together, 2 for exact opposites. In statistics this method is called single linkage.

## Take the cheapest line
easy | 3 | spanning tree
kind: number
part: Connect everything as cheaply as possible
answer: 12
unit:

Four data centres A, B, C, D. Possible lines with costs: A-B 3, B-C 4, A-C 2, C-D 7, B-D 9. What does the cheapest network cost that connects all four?

### Question
Go from cheap to expensive. Which line would connect two that are connected already?

### Logic
1. A-C with 2. Then A-B with 3.
2. B-C with 4: both are in the group already, leave it out.
3. C-D with 7. Now all are connected.

### Code
```py
print(2 + 3 + 7)
```
With n nodes it is always n - 1 lines. Here it was 3, so you can stop.

## The route of the order
medium | 11 | dijkstra
part: The route, not only its length

`lines` is a table from a place to its neighbours with the delay in microseconds. Write `route(lines, start, goal)`: the list of places on the fastest way, with start and goal. If there is no way, return an empty list. With equally fast ways, any one is fine.

```py starter
def route(lines, start, goal):
    return [start, goal]
```
```py tests
lines = {"desk": {"hubA": 5, "hubB": 2}, "hubB": {"hubA": 1, "nyse": 9}, "hubA": {"nyse": 4}, "nyse": {}}
route(lines, "desk", "nyse") == ["desk", "hubB", "hubA", "nyse"]
route(lines, "desk", "desk") == ["desk"]
route(lines, "nyse", "desk") == []
route(lines, "hubA", "nyse") == ["hubA", "nyse"]
circle = {"a": {"b": 1}, "b": {"a": 1, "c": 5}, "c": {}}
route(circle, "a", "c") == ["a", "b", "c"]
grid = {(r, c): {(r + 1, c): 1 + (r * c) % 7, (r, c + 1): 1 + (r + c) % 5} for r in range(60) for c in range(60)}
grid |= {(60, c): {} for c in range(61)} | {(r, 60): {} for r in range(60)}
len(route(grid, (0, 0), (59, 59))) == 119
```
```cpp starter
#include <map>
#include <string>
#include <vector>

using Lines = std::map<std::string, std::map<std::string, int>>;

std::vector<std::string> route(const Lines& lines, const std::string& start, const std::string& goal) {
    return {start, goal};
}
```
```cpp tests
Lines lines{{"desk", {{"hubA", 5}, {"hubB", 2}}}, {"hubB", {{"hubA", 1}, {"nyse", 9}}}, {"hubA", {{"nyse", 4}}}, {"nyse", {}}};
route(lines, "desk", "nyse") == {"desk", "hubB", "hubA", "nyse"}
route(lines, "desk", "desk") == {"desk"}
route(lines, "nyse", "desk").empty()
route(lines, "hubA", "nyse") == {"hubA", "nyse"}
route({{"a", {{"b", 1}}}, {"b", {{"a", 1}, {"c", 5}}}, {"c", {}}}, "a", "c") == {"a", "b", "c"}
```
```cs starter
List<string> Route(Dictionary<string, Dictionary<string, int>> lines, string start, string goal)
{
    return [start, goal];
}
```
```cs tests
Dictionary<string, Dictionary<string, int>> lines = new() { ["desk"] = new() { ["hubA"] = 5, ["hubB"] = 2 }, ["hubB"] = new() { ["hubA"] = 1, ["nyse"] = 9 }, ["hubA"] = new() { ["nyse"] = 4 }, ["nyse"] = [] };
Route(lines, "desk", "nyse") == ["desk", "hubB", "hubA", "nyse"]
Route(lines, "desk", "desk") == ["desk"]
Route(lines, "nyse", "desk") == []
Route(lines, "hubA", "nyse") == ["hubA", "nyse"]
Route(new() { ["a"] = new() { ["b"] = 1 }, ["b"] = new() { ["a"] = 1, ["c"] = 5 }, ["c"] = [] }, "a", "c") == ["a", "b", "c"]
```

### Question
When do you know from where a place is reached best? Can this change later?

### Logic
1. Dijkstra as in the lesson: a heap with (time, place), the best times so far, and a table `came_from`.
2. Whenever a time improves, write down the place you came from, too. It can be overwritten later by a better one.
3. If the goal has no best time, there is no way.
4. Go back from the goal over `came_from` to the start, and turn the list round.

### Code
```py
import heapq

def route(lines, start, goal):
    best, came_from, heap = {start: 0}, {}, [(0, start)]
    while heap:
        d, x = heapq.heappop(heap)
        if x == goal:
            break
        if d > best[x]:
            continue
        for y, cost in lines[x].items():
            if d + cost < best.get(y, float("inf")):
                best[y], came_from[y] = d + cost, x
                heapq.heappush(heap, (d + cost, y))
    if goal not in best:
        return []
    way = [goal]
    while way[-1] != start:
        way.append(came_from[way[-1]])
    return way[::-1]
```
```cpp
#include <algorithm>
#include <functional>
#include <map>
#include <queue>
#include <string>
#include <utility>
#include <vector>

using Lines = std::map<std::string, std::map<std::string, int>>;

std::vector<std::string> route(const Lines& lines, const std::string& start, const std::string& goal) {
    using Entry = std::pair<int, std::string>;
    std::map<std::string, int> best{{start, 0}};
    std::map<std::string, std::string> came_from;
    std::priority_queue<Entry, std::vector<Entry>, std::greater<Entry>> heap;
    heap.push({0, start});
    while (!heap.empty()) {
        auto [d, x] = heap.top();
        heap.pop();
        if (x == goal) break;
        if (d > best[x]) continue;
        for (const auto& [y, cost] : lines.at(x)) {
            auto it = best.find(y);
            if (it != best.end() && it->second <= d + cost) continue;
            best[y] = d + cost;
            came_from[y] = x;
            heap.push({d + cost, y});
        }
    }
    if (!best.contains(goal)) return {};
    std::vector<std::string> way{goal};
    while (way.back() != start) way.push_back(came_from[way.back()]);
    std::ranges::reverse(way);
    return way;
}
```
```cs
List<string> Route(Dictionary<string, Dictionary<string, int>> lines, string start, string goal)
{
    var best = new Dictionary<string, int> { [start] = 0 };
    var cameFrom = new Dictionary<string, string>();
    var heap = new PriorityQueue<string, int>();
    heap.Enqueue(start, 0);
    while (heap.TryDequeue(out string? x, out int d))
    {
        if (x == goal) break;
        if (d > best[x]) continue;
        foreach (var (y, cost) in lines[x])
        {
            if (best.TryGetValue(y, out int known) && known <= d + cost) continue;
            best[y] = d + cost;
            cameFrom[y] = x;
            heap.Enqueue(y, d + cost);
        }
    }
    if (!best.ContainsKey(goal)) return [];
    List<string> way = [goal];
    while (way[^1] != start) way.Add(cameFrom[way[^1]]);
    way.Reverse();
    return way;
}
```
You may stop when the goal comes **out of the heap**, not already when it is found for the first time. In the first test the first way to nyse takes 11, the best one 7.

## The widest route
hard | 12 | dijkstra, bottleneck
part: The route, not only its length

A large order goes through a chain of brokers. Each connection has a limit, and the order cannot be larger than the smallest limit on its way. Write `widest(limits, start, goal)`: the largest order that can get through on one route, or 0 if there is none. `limits` is a table from a broker to its neighbours with the limits. Start and goal are different.

```py starter
def widest(limits, start, goal):
    return limits[start].get(goal, 0)
```
```py tests
limits = {"a": {"b": 10, "c": 50}, "c": {"b": 40, "d": 5}, "b": {"d": 30}, "d": {}}
widest(limits, "a", "d") == 30  # a, c, b, d
widest(limits, "a", "b") == 40
widest(limits, "d", "a") == 0
widest({"a": {"b": 7}, "b": {"a": 9}}, "a", "b") == 7
```
```cpp starter
#include <map>
#include <string>

using Limits = std::map<std::string, std::map<std::string, int>>;

int widest(const Limits& limits, const std::string& start, const std::string& goal) {
    return 0;
}
```
```cpp tests
Limits limits{{"a", {{"b", 10}, {"c", 50}}}, {"c", {{"b", 40}, {"d", 5}}}, {"b", {{"d", 30}}}, {"d", {}}};
widest(limits, "a", "d") == 30
widest(limits, "a", "b") == 40
widest(limits, "d", "a") == 0
widest({{"a", {{"b", 7}}}, {"b", {{"a", 9}}}}, "a", "b") == 7
```
```cs starter
int Widest(Dictionary<string, Dictionary<string, int>> limits, string start, string goal)
{
    return 0;
}
```
```cs tests
Dictionary<string, Dictionary<string, int>> limits = new() { ["a"] = new() { ["b"] = 10, ["c"] = 50 }, ["c"] = new() { ["b"] = 40, ["d"] = 5 }, ["b"] = new() { ["d"] = 30 }, ["d"] = [] };
Widest(limits, "a", "d") == 30
Widest(limits, "a", "b") == 40
Widest(limits, "d", "a") == 0
Widest(new() { ["a"] = new() { ["b"] = 7 }, ["b"] = new() { ["a"] = 9 } }, "a", "b") == 7
```

### Question
In Dijkstra you add the costs and continue from the smallest sum. What do you do here in place of adding, and from which node do you continue?

### Logic
1. The width of a way is the smallest limit on it. Going over one more connection: `min(width so far, limit)`.
2. Larger is better. So always continue from the node with the **largest** width: a max-heap.
3. The start has an unlimited width.
4. When the goal comes out of the heap, its width is the answer. If the heap gets empty before that: 0.

### Code
```py
import heapq

def widest(limits, start, goal):
    done, heap = set(), [(-float("inf"), start)]
    while heap:
        width, x = heapq.heappop(heap)
        if x == goal:
            return -width
        if x in done:
            continue
        done.add(x)
        for y, limit in limits[x].items():
            if y not in done:
                heapq.heappush(heap, (max(width, -limit), y))
    return 0
```
```cpp
#include <algorithm>
#include <limits>
#include <map>
#include <queue>
#include <set>
#include <string>
#include <utility>

using Limits = std::map<std::string, std::map<std::string, int>>;

int widest(const Limits& limits, const std::string& start, const std::string& goal) {
    std::set<std::string> done;
    std::priority_queue<std::pair<int, std::string>> heap;
    heap.push({std::numeric_limits<int>::max(), start});
    while (!heap.empty()) {
        auto [width, x] = heap.top();
        heap.pop();
        if (x == goal) return width;
        if (!done.insert(x).second) continue;
        for (const auto& [y, limit] : limits.at(x))
            if (!done.contains(y)) heap.push({std::min(width, limit), y});
    }
    return 0;
}
```
```cs
int Widest(Dictionary<string, Dictionary<string, int>> limits, string start, string goal)
{
    var done = new HashSet<string>();
    var heap = new PriorityQueue<string, int>();
    heap.Enqueue(start, -int.MaxValue);
    while (heap.TryDequeue(out string? x, out int negative))
    {
        if (x == goal) return -negative;
        if (!done.Add(x)) continue;
        foreach (var (y, limit) in limits[x])
            if (!done.Contains(y)) heap.Enqueue(y, -Math.Min(-negative, limit));
    }
    return 0;
}
```
Why does the greedy step still work? Going on can only make a way narrower, never wider. Dijkstra needs exactly this: a longer way is never better than its beginning.

## At most k conversions
medium | 10 | bellman-ford
part: Limited steps, negative costs

`rates` is a list of `(from, to, rate)`: one unit of `from` gives `rate` units of `to`. Write `best_rate(rates, a, b, k)`: how many units of `b` you can get for one unit of `a` with at most `k` conversions, or 0 if it is not possible. `a` and `b` are different.

```py starter
def best_rate(rates, a, b, k):
    return max((r for x, y, r in rates if (x, y) == (a, b)), default=0)
```
```py tests
rates = [("USD", "EUR", 0.5), ("USD", "GBP", 0.5), ("GBP", "EUR", 1.25), ("EUR", "CHF", 2.0), ("GBP", "CHF", 2.0)]
[best_rate(rates, "USD", "EUR", k) for k in (0, 1, 2, 3)] == [0, 0.5, 0.625, 0.625]
[best_rate(rates, "USD", "CHF", k) for k in (1, 2, 3)] == [0, 1.0, 1.25]
best_rate(rates, "CHF", "USD", 9) == 0
best_rate([("A", "B", 2.0), ("B", "A", 1.0)], "A", "B", 5) == 8  # round and round
```
```cpp starter
#include <string>
#include <vector>

struct Rate { std::string from, to; double rate; };

double best_rate(const std::vector<Rate>& rates, const std::string& a, const std::string& b, int k) {
    return 0;
}
```
```cpp tests
std::vector<Rate> rates{{"USD", "EUR", 0.5}, {"USD", "GBP", 0.5}, {"GBP", "EUR", 1.25}, {"EUR", "CHF", 2.0}, {"GBP", "CHF", 2.0}};
best_rate(rates, "USD", "EUR", 0) == 0.0
best_rate(rates, "USD", "EUR", 1) == 0.5
best_rate(rates, "USD", "EUR", 2) == 0.625
best_rate(rates, "USD", "CHF", 1) == 0.0
best_rate(rates, "USD", "CHF", 2) == 1.0
best_rate(rates, "USD", "CHF", 3) == 1.25
best_rate(rates, "CHF", "USD", 9) == 0.0
best_rate({{"A", "B", 2.0}, {"B", "A", 1.0}}, "A", "B", 5) == 8.0
```
```cs starter
double BestRate(List<(string from, string to, double rate)> rates, string a, string b, int k)
{
    return 0;
}
```
```cs tests
List<(string, string, double)> rates = [("USD", "EUR", 0.5), ("USD", "GBP", 0.5), ("GBP", "EUR", 1.25), ("EUR", "CHF", 2.0), ("GBP", "CHF", 2.0)];
BestRate(rates, "USD", "EUR", 0) == 0.0
BestRate(rates, "USD", "EUR", 1) == 0.5
BestRate(rates, "USD", "EUR", 2) == 0.625
BestRate(rates, "USD", "CHF", 1) == 0.0
BestRate(rates, "USD", "CHF", 2) == 1.0
BestRate(rates, "USD", "CHF", 3) == 1.25
BestRate(rates, "CHF", "USD", 9) == 0.0
BestRate([("A", "B", 2.0), ("B", "A", 1.0)], "A", "B", 5) == 8.0
```

### Question
If you know the best amount of every currency after at most k - 1 conversions, how do you get the amounts after k?

### Logic
1. A table: currency to the best amount. At the beginning you have 1 of `a`.
2. In each of `k` rounds, copy the table. For each rate, look whether `old amount of from * rate` is more than the new amount of `to`.
3. Read from the old table, write to the new one. Otherwise a round could do several conversions.
4. Multiplying rates takes the place of adding costs, and larger is better.

### Code
```py
def best_rate(rates, a, b, k):
    amount = {a: 1.0}
    for _ in range(k):
        new = dict(amount)
        for x, y, rate in rates:
            new[y] = max(new.get(y, 0), amount.get(x, 0) * rate)
        amount = new
    return amount.get(b, 0)
```
```cpp
#include <algorithm>
#include <map>
#include <string>
#include <vector>

struct Rate { std::string from, to; double rate; };

double best_rate(const std::vector<Rate>& rates, const std::string& a, const std::string& b, int k) {
    std::map<std::string, double> amount{{a, 1.0}};
    for (int i = 0; i < k; ++i) {
        auto next = amount;
        for (const Rate& r : rates) {
            auto it = amount.find(r.from);
            if (it != amount.end()) next[r.to] = std::max(next[r.to], it->second * r.rate);
        }
        amount = std::move(next);
    }
    return amount[b];
}
```
```cs
double BestRate(List<(string from, string to, double rate)> rates, string a, string b, int k)
{
    var amount = new Dictionary<string, double> { [a] = 1 };
    for (int i = 0; i < k; i++)
    {
        var next = new Dictionary<string, double>(amount);
        foreach (var (from, to, rate) in rates)
            next[to] = Math.Max(next.GetValueOrDefault(to), amount.GetValueOrDefault(from) * rate);
        amount = next;
    }
    return amount.GetValueOrDefault(b);
}
```
In the last test the amount doubles with each round trip: A, B, A, B, A, B. Such a circle is free money, and the limit `k` is the only thing that stops the search from going on for ever.

## Why not Dijkstra
easy | 3 | shortest paths
kind: choice
part: Limited steps, negative costs

Some connections pay you a rebate, so their cost is negative. There is no circle with a negative sum. Why can Dijkstra give a wrong answer?

```choices
- The heap cannot store negative numbers | It can compare any numbers.
- It would run for ever | Without a negative circle it ends.
+ It finishes a node too early | A detour with a rebate at its end can be cheaper than the way that looked best.
- It cannot find routes with more than one edge | It finds routes of any length.
```

### Question
A node comes out of the heap with cost 5. Why does Dijkstra believe that nothing better will come?

### Logic
1. All other ways cost at least 5 already, and with costs of at least 0 they can only get more expensive.
2. With a cost of -3 at the end, a way over 6 becomes 3.

### Code
A common wrong repair: add 3 to every edge so that none is negative. Ways with many edges then become more expensive than ways with few, and the best route changes.
