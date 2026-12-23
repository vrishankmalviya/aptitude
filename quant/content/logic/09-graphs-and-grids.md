---
title: Graphs and grids
about: Points and connections, the shortest way, groups, and the order of jobs
minutes: 40
---
Currencies with exchange rates, jobs that wait for other jobs, accounts that send money to each other: all of these are points with connections, and that is what a **graph** is. The word sounds like mathematics. In code it is a table that says, for each point, which others you can reach from it.

```py run
pairs = [("EUR", "USD"), ("USD", "JPY"), ("USD", "GBP"), ("CHF", "EUR")]

to = {}
for a, b in pairs:
    to.setdefault(a, []).append(b)
    to.setdefault(b, []).append(a)          # leave this out if it only goes one way
print(to)
```
```out
{'EUR': ['USD', 'CHF'], 'USD': ['EUR', 'JPY', 'GBP'], 'JPY': ['USD'], 'GBP': ['USD'], 'CHF': ['EUR']}
```

Two ways to walk through a graph solve most questions. Both keep a set of the points already seen, so that they do not run in circles.

## Level by level

Start at one point, then visit everything one step away, then everything two steps away. Whoever is reached first is reached on the shortest way. A **queue** does this by itself, because it serves in the order of arrival. The name is breadth-first search, BFS:

```py run
from collections import deque

to = {"EUR": ["USD", "CHF"], "USD": ["EUR", "JPY", "GBP"], "JPY": ["USD"], "GBP": ["USD"], "CHF": ["EUR"]}

steps = {"CHF": 0}
queue = deque(["CHF"])
while queue:
    here = queue.popleft()
    for there in to[here]:
        if there not in steps:                   # seen for the first time
            steps[there] = steps[here] + 1
            queue.append(there)
print(steps)
```
```out
{'CHF': 0, 'EUR': 1, 'USD': 2, 'JPY': 3, 'GBP': 3}
```

Mark a point when you **put it into** the queue, not when you take it out. Otherwise it gets in many times.

Whenever a question asks for the *fewest steps* and every step counts the same, the answer is BFS.

## Everything that belongs together

Sometimes you do not care about the distance, only about who is connected to whom. Then any order will do. Start at a point, collect everything you can reach, and you have one group. Then start again at a point that has not been seen:

```py run
links = {"A": ["B"], "B": ["A", "C"], "C": ["B"], "D": ["E"], "E": ["D"], "F": []}

seen, groups = set(), []
for start in links:
    if start in seen:
        continue
    group, todo = [], [start]
    seen.add(start)
    while todo:
        here = todo.pop()
        group.append(here)
        for there in links[here]:
            if there not in seen:
                seen.add(there)
                todo.append(there)
    groups.append(sorted(group))
print(groups)
```
```out
[['A', 'B', 'C'], ['D', 'E'], ['F']]
```

With a stack instead of a queue this is depth-first search, DFS. You can also write it as a recursive function.

## Which job first

Prices must be loaded before returns can be computed, and returns before the report. Repeat: take a job that waits for nobody, do it, and strike it off the lists of the others. If at some point every job waits for another one, there is a circle, and no order exists. This is called topological sorting:

```py run
from collections import deque

needs = {"report": ["returns", "risk"], "risk": ["returns"], "returns": ["prices"], "prices": []}

waits = {job: len(before) for job, before in needs.items()}
unlocks = {job: [] for job in needs}
for job, before in needs.items():
    for b in before:
        unlocks[b].append(job)

ready = deque(job for job, n in waits.items() if n == 0)
order = []
while ready:
    job = ready.popleft()
    order.append(job)
    for nxt in unlocks[job]:
        waits[nxt] -= 1
        if waits[nxt] == 0:
            ready.append(nxt)
print(order if len(order) == len(needs) else "there is a circle")
```
```out
['prices', 'returns', 'risk', 'report']
```

## Grids

A table of cells is a graph too. The neighbours of a cell are the ones above, below, left and right. You do not need to build a table of connections, you compute them:

```py
for dr, dc in ((1, 0), (-1, 0), (0, 1), (0, -1)):
    r, c = row + dr, col + dc
    if 0 <= r < rows and 0 <= c < cols:
        ...
```

## When steps have a price

If the connections have different costs, the first way you find need not be the cheapest. Replace the queue by a **heap** that always gives you the cheapest point so far. That is Dijkstra's algorithm. It needs costs that are not negative. With negative costs you repeat "can any connection improve something?" as many times as there are points, which is the algorithm of Bellman and Ford.

| The question asks for | Use |
|---|---|
| fewest steps | BFS with a queue |
| is it reachable, which groups | DFS or BFS, any order |
| an order with "before" | topological sort |
| cheapest way, costs 0 or more | Dijkstra with a heap |
| costs can be negative, or is there a circle that pays | Bellman-Ford |

> The first sentence of your answer should name the points and the connections: "the points are currencies, a connection is a pair that I can trade". After that, one of the five rows above is nearly always the solution.

# Practice

## The fewest conversions
easy | 10 | BFS, shortest path

`pairs` lists the currency pairs you can trade, in both directions. Write `conversions(pairs, start, goal)`, which returns the smallest number of trades to get from one currency to the other, or -1 if there is no way.

```py starter
def conversions(pairs, start, goal):
    return -1
```
```py tests
fx = [("EUR", "USD"), ("USD", "JPY"), ("USD", "GBP"), ("CHF", "EUR"), ("BRL", "ARS")];
conversions(fx, "CHF", "JPY") == 3
conversions(fx, "JPY", "CHF") == 3  # it works in both directions
conversions(fx, "EUR", "EUR") == 0
conversions(fx, "EUR", "BRL") == -1
conversions(fx, "EUR", "XXX") == -1  # nobody trades it
conversions(fx + [("CHF", "JPY")], "EUR", "JPY") == 2
```
```cpp starter
#include <string>
#include <utility>
#include <vector>

int conversions(const std::vector<std::pair<std::string, std::string>>& pairs, const std::string& start, const std::string& goal) {
    return -1;
}
```
```cpp tests
std::vector<std::pair<std::string, std::string>> fx{{"EUR", "USD"}, {"USD", "JPY"}, {"USD", "GBP"}, {"CHF", "EUR"}, {"BRL", "ARS"}};
conversions(fx, "CHF", "JPY") == 3
conversions(fx, "JPY", "CHF") == 3  // it works in both directions
conversions(fx, "EUR", "EUR") == 0
conversions(fx, "EUR", "BRL") == -1
conversions(fx, "EUR", "XXX") == -1  // nobody trades it
fx.emplace_back("CHF", "JPY");
conversions(fx, "EUR", "JPY") == 2
```

### Question
From CHF to JPY: CHF to EUR, EUR to USD, USD to JPY. Three trades.

### Logic
1. The points are currencies, the connections are pairs. Build a table that lists the neighbours of each currency.
2. Every trade counts the same, and you want the fewest. So walk level by level with a queue.
3. Remember for each currency how many trades it took. A currency that already has a number is not visited again.
4. When you reach the goal, return its number. If the queue runs empty before that, there is no way.

### Code
```py
from collections import deque

def conversions(pairs, start, goal):
    to = {}
    for a, b in pairs:
        to.setdefault(a, []).append(b)
        to.setdefault(b, []).append(a)
    steps = {start: 0}
    queue = deque([start])
    while queue:
        here = queue.popleft()
        if here == goal:
            return steps[here]
        for there in to.get(here, []):
            if there not in steps:
                steps[there] = steps[here] + 1
                queue.append(there)
    return -1
```
```cpp
#include <queue>
#include <string>
#include <unordered_map>
#include <utility>
#include <vector>

int conversions(const std::vector<std::pair<std::string, std::string>>& pairs, const std::string& start, const std::string& goal) {
    std::unordered_map<std::string, std::vector<std::string>> to;
    for (const auto& [a, b] : pairs) {
        to[a].push_back(b);
        to[b].push_back(a);
    }
    std::unordered_map<std::string, int> steps{{start, 0}};
    std::queue<std::string> queue;
    queue.push(start);
    while (!queue.empty()) {
        const std::string here = queue.front();
        queue.pop();
        if (here == goal) return steps[here];
        for (const auto& there : to[here])
            if (steps.emplace(there, steps[here] + 1).second) queue.push(there);
    }
    return -1;
}
```
`emplace` does nothing if the currency has a number already and tells you so. In the C++ version `here` must be a copy, because `pop` destroys the element at the front.

## Accounts that belong together
medium | 10 | connected components, union-find

If two accounts have ever sent money to each other, they are linked, and links add up: if A is linked to B and B to C, all three form a group. Write `groups(n, transfers)` for the accounts 0 to `n - 1`. It returns the sizes of all groups, from large to small.

```py starter
def groups(n, transfers):
    return [1] * n
```
```py tests
groups(6, [(0, 1), (1, 2), (3, 4)]) == [3, 2, 1]
groups(3, []) == [1, 1, 1]
groups(4, [(0, 1), (2, 3), (1, 2)]) == [4]
groups(3, [(0, 1), (1, 0), (0, 0)]) == [2, 1]
groups(0, []) == []
within(2, lambda: groups(100000, [(i, i + 1) for i in range(99999)]))  # one long chain
```
```cpp starter
#include <utility>
#include <vector>

std::vector<int> groups(int n, const std::vector<std::pair<int, int>>& transfers) {
    return std::vector<int>(n, 1);
}
```
```cpp tests
groups(6, {{0, 1}, {1, 2}, {3, 4}}) == {3, 2, 1}
groups(3, {}) == {1, 1, 1}
groups(4, {{0, 1}, {2, 3}, {1, 2}}) == {4}
groups(3, {{0, 1}, {1, 0}, {0, 0}}) == {2, 1}
groups(0, {}).empty()
std::vector<std::pair<int, int>> chain;
for (int i = 0; i < 99999; ++i) chain.emplace_back(i, i + 1);
within(500, [&] { groups(100000, chain); })  // one long chain
```

### Question
With transfers between 0 and 1, 1 and 2, 3 and 4, the groups are {0, 1, 2}, {3, 4} and {5}.

### Logic
There are two good ways. With a walk: start at every account that has not been seen, collect everything reachable, and count.

The other way is worth knowing, because it also works when the transfers arrive one by one. It is called **union-find**:

1. Every account points to a representative, at first to itself.
2. To find the representative of an account, follow the pointers until one points to itself.
3. For a transfer, find both representatives. If they differ, let one point to the other.
4. On the way, shorten the path: let each account point directly to a later one. This keeps the paths short.
5. At the end, count how often each representative occurs.

### Code
```py
from collections import Counter

def groups(n, transfers):
    leader = list(range(n))

    def find(x):
        while leader[x] != x:
            leader[x] = leader[leader[x]]
            x = leader[x]
        return x

    for a, b in transfers:
        leader[find(a)] = find(b)
    return sorted(Counter(find(x) for x in range(n)).values(), reverse=True)
```
```cpp
#include <algorithm>
#include <functional>
#include <numeric>
#include <utility>
#include <vector>

std::vector<int> groups(int n, const std::vector<std::pair<int, int>>& transfers) {
    std::vector<int> leader(n), size(n, 0), out;
    std::iota(leader.begin(), leader.end(), 0);
    const auto find = [&](int x) {
        while (leader[x] != x) x = leader[x] = leader[leader[x]];
        return x;
    };
    for (const auto& [a, b] : transfers) leader[find(a)] = find(b);
    for (int x = 0; x < n; ++x) ++size[find(x)];
    for (int s : size)
        if (s > 0) out.push_back(s);
    std::sort(out.begin(), out.end(), std::greater{});
    return out;
}
```
A recursive walk through a chain of 100,000 accounts would overflow the stack. Both loops here have no such limit.

## Which job first
medium | 11 | topological sort, cycles

`needs` lists pairs: the first job can only run after the second one is finished. Write `run_order(jobs, needs)`, which returns an order in which all jobs can run, one after the other. If several jobs are ready, take the one that comes first in the alphabet. If there is a circle, return an empty list.

```py starter
def run_order(jobs, needs):
    return sorted(jobs)
```
```py tests
run_order(["report", "prices", "returns"], [("returns", "prices"), ("report", "returns")]) == ["prices", "returns", "report"]
run_order(["b", "a", "c"], []) == ["a", "b", "c"]
run_order(["a", "b"], [("a", "b"), ("b", "a")]) == []
run_order(["a", "b", "c", "d"], [("a", "d"), ("b", "d")]) == ["c", "d", "a", "b"]
run_order([], []) == []
run_order(["a", "b"], [("a", "b"), ("a", "b")]) == ["b", "a"]  # the same pair twice
```
```cpp starter
#include <algorithm>
#include <string>
#include <utility>
#include <vector>

std::vector<std::string> run_order(std::vector<std::string> jobs, const std::vector<std::pair<std::string, std::string>>& needs) {
    std::sort(jobs.begin(), jobs.end());
    return jobs;
}
```
```cpp tests
run_order({"report", "prices", "returns"}, {{"returns", "prices"}, {"report", "returns"}}) == {"prices", "returns", "report"}
run_order({"b", "a", "c"}, {}) == {"a", "b", "c"}
run_order({"a", "b"}, {{"a", "b"}, {"b", "a"}}).empty()
run_order({"a", "b", "c", "d"}, {{"a", "d"}, {"b", "d"}}) == {"c", "d", "a", "b"}
run_order({}, {}).empty()
run_order({"a", "b"}, {{"a", "b"}, {"a", "b"}}) == {"b", "a"}  // the same pair twice
```

### Question
The report needs the returns, the returns need the prices. The only possible order is prices, returns, report.

### Logic
1. Count for each job how many others it is waiting for.
2. Also store the other direction: which jobs wait for this one.
3. All jobs with a count of 0 are ready. Keep them in a heap, so that you always get the first in the alphabet.
4. Take a ready job, append it to the order, and reduce the count of everybody who waits for it. Whoever reaches 0 becomes ready.
5. If the order is shorter than the list of jobs at the end, the missing ones wait for each other in a circle.

### Code
```py
import heapq

def run_order(jobs, needs):
    waits = {j: 0 for j in jobs}
    unlocks = {j: [] for j in jobs}
    for job, before in needs:
        waits[job] += 1
        unlocks[before].append(job)
    ready = [j for j in jobs if waits[j] == 0]
    heapq.heapify(ready)
    order = []
    while ready:
        job = heapq.heappop(ready)
        order.append(job)
        for nxt in unlocks[job]:
            waits[nxt] -= 1
            if waits[nxt] == 0:
                heapq.heappush(ready, nxt)
    return order if len(order) == len(jobs) else []
```
```cpp
#include <map>
#include <set>
#include <string>
#include <utility>
#include <vector>

std::vector<std::string> run_order(std::vector<std::string> jobs, const std::vector<std::pair<std::string, std::string>>& needs) {
    std::map<std::string, int> waits;
    std::map<std::string, std::vector<std::string>> unlocks;
    for (const auto& j : jobs) waits[j] = 0;
    for (const auto& [job, before] : needs) {
        ++waits[job];
        unlocks[before].push_back(job);
    }
    std::set<std::string> ready;
    for (const auto& [job, n] : waits)
        if (n == 0) ready.insert(job);
    std::vector<std::string> order;
    while (!ready.empty()) {
        const std::string job = *ready.begin();
        ready.erase(ready.begin());
        order.push_back(job);
        for (const auto& next : unlocks[job])
            if (--waits[next] == 0) ready.insert(next);
    }
    if (order.size() != jobs.size()) order.clear();
    return order;
}
```
Every scheduler for data pipelines, such as Airflow, does this. It is also why such tools insist that the jobs form a graph without circles.

## Clusters on a heat map
medium | 10 | grids, DFS

A heat map shows profit by price and volatility. Cells with a loss are marked `1`, all others `0`. Loss cells that touch above, below, left or right form a cluster. Write `largest_cluster(grid)`, which returns the number of cells in the largest one.

```py starter
def largest_cluster(grid):
    return sum(sum(row) for row in grid)
```
```py tests
largest_cluster([[1, 1, 0], [0, 1, 0], [1, 0, 1]]) == 3
largest_cluster([[0, 0], [0, 0]]) == 0
largest_cluster([[1, 0], [0, 1]]) == 1  # corners do not touch
largest_cluster([[1, 1, 1], [1, 0, 1], [1, 1, 1]]) == 8
largest_cluster([]) == 0
within(3, lambda: largest_cluster([[1] * 300 for _ in range(300)]))
```
```cpp starter
#include <vector>

int largest_cluster(std::vector<std::vector<int>> grid) {
    int all = 0;
    for (const auto& row : grid)
        for (int cell : row) all += cell;
    return all;
}
```
```cpp tests
largest_cluster({{1, 1, 0}, {0, 1, 0}, {1, 0, 1}}) == 3
largest_cluster(std::vector<std::vector<int>>(2, std::vector<int>(2, 0))) == 0
largest_cluster({{1, 0, 0}, {0, 1, 0}}) == 1  // corners do not touch
largest_cluster({{1, 1, 1}, {1, 0, 1}, {1, 1, 1}}) == 8
largest_cluster(std::vector<std::vector<int>>{}) == 0
within(500, [] { largest_cluster(std::vector<std::vector<int>>(400, std::vector<int>(400, 1))); })
```

### Question
In the first grid the two cells at the top and the one below form a cluster of three. The two others stand alone.

### Logic
1. Go over all cells. When you find a loss cell that has not been counted, a new cluster begins.
2. From there collect everything connected: keep a list of cells to visit, take one out, count it, and add its neighbours that are loss cells and new.
3. Mark a cell as counted at the moment you add it to the list. The simplest mark is to set it to 0.
4. Compare the size of each cluster with the largest so far.

### Code
```py
def largest_cluster(grid):
    todo_grid = [row[:] for row in grid]
    best = 0
    for r, row in enumerate(todo_grid):
        for c, cell in enumerate(row):
            if not cell:
                continue
            size, todo = 0, [(r, c)]
            todo_grid[r][c] = 0
            while todo:
                y, x = todo.pop()
                size += 1
                for ny, nx in ((y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)):
                    if 0 <= ny < len(todo_grid) and 0 <= nx < len(row) and todo_grid[ny][nx]:
                        todo_grid[ny][nx] = 0
                        todo.append((ny, nx))
            best = max(best, size)
    return best
```
```cpp
#include <algorithm>
#include <utility>
#include <vector>

int largest_cluster(std::vector<std::vector<int>> grid) {
    const int rows = static_cast<int>(grid.size()), cols = rows ? static_cast<int>(grid[0].size()) : 0;
    int best = 0;
    std::vector<std::pair<int, int>> todo;
    const auto add = [&](int r, int c) {
        if (r < 0 || r >= rows || c < 0 || c >= cols || !grid[r][c]) return;
        grid[r][c] = 0;
        todo.emplace_back(r, c);
    };
    for (int r = 0; r < rows; ++r)
        for (int c = 0; c < cols; ++c) {
            int size = 0;
            add(r, c);
            while (!todo.empty()) {
                const auto [y, x] = todo.back();
                todo.pop_back();
                ++size;
                add(y + 1, x), add(y - 1, x), add(y, x + 1), add(y, x - 1);
            }
            best = std::max(best, size);
        }
    return best;
}
```
The function changes a **copy** of the grid. Wiping out the caller's data is a side effect that nobody expects. In Python `[row[:] for row in grid]` is needed, because `grid[:]` would copy only the outer list.

## The cheapest route
hard | 14 | Dijkstra, heaps

Moving money between accounts costs a fee that depends on the direction. Each route is `(from, to, fee)` with a fee of 0 or more. Write `cheapest(routes, start, goal)`, which returns the smallest total fee, or -1 if the goal cannot be reached.

```py starter
def cheapest(routes, start, goal):
    return -1
```
```py tests
r = [("A", "B", 10), ("A", "C", 3), ("C", "B", 4), ("B", "D", 2), ("C", "D", 8)];
cheapest(r, "A", "D") == 9  # A C B D
cheapest(r, "A", "B") == 7
cheapest(r, "D", "A") == -1  # one way only
cheapest(r, "A", "A") == 0
cheapest([], "X", "Y") == -1
cheapest([("A", "B", 5), ("A", "B", 2)], "A", "B") == 2
```
```cpp given
#include <string>
#include <vector>

struct Route { std::string from, to; int fee; };
```
```cpp starter
int cheapest(const std::vector<Route>& routes, const std::string& start, const std::string& goal) {
    return -1;
}
```
```cpp tests
const std::vector<Route> r{{"A", "B", 10}, {"A", "C", 3}, {"C", "B", 4}, {"B", "D", 2}, {"C", "D", 8}};
cheapest(r, "A", "D") == 9  // A C B D
cheapest(r, "A", "B") == 7
cheapest(r, "D", "A") == -1  // one way only
cheapest(r, "A", "A") == 0
cheapest({}, "X", "Y") == -1
cheapest({{"A", "B", 5}, {"A", "B", 2}}, "A", "B") == 2
```

### Question
The direct route from A to B costs 10. Through C it costs 3 + 4 = 7, although it has one step more. So the fewest steps are not the cheapest way.

### Logic
1. Keep a heap of places with the total fee to get there. At the start it holds the start with 0.
2. Take out the place with the **smallest** fee. Nothing cheaper can lead there any more, because every other way is already more expensive, and fees are never negative. So its fee is final.
3. If it is the goal, you are done.
4. Otherwise put all its neighbours in, with the fee so far plus the fee of the route.
5. A place can be in the heap several times. When it comes out the second time, skip it.

### Code
```py
import heapq

def cheapest(routes, start, goal):
    to = {}
    for a, b, fee in routes:
        to.setdefault(a, []).append((b, fee))
    heap = [(0, start)]
    done = set()
    while heap:
        cost, here = heapq.heappop(heap)
        if here == goal:
            return cost
        if here in done:
            continue
        done.add(here)
        for there, fee in to.get(here, []):
            if there not in done:
                heapq.heappush(heap, (cost + fee, there))
    return -1
```
```cpp
#include <functional>
#include <queue>
#include <unordered_map>
#include <unordered_set>
#include <utility>

int cheapest(const std::vector<Route>& routes, const std::string& start, const std::string& goal) {
    std::unordered_map<std::string, std::vector<std::pair<std::string, int>>> to;
    for (const Route& r : routes) to[r.from].emplace_back(r.to, r.fee);
    using Item = std::pair<int, std::string>;
    std::priority_queue<Item, std::vector<Item>, std::greater<>> heap;
    heap.emplace(0, start);
    std::unordered_set<std::string> done;
    while (!heap.empty()) {
        const auto [cost, here] = heap.top();
        heap.pop();
        if (here == goal) return cost;
        if (!done.insert(here).second) continue;
        for (const auto& [there, fee] : to[here])
            if (!done.contains(there)) heap.emplace(cost + fee, there);
    }
    return -1;
}
```
Checking for the goal when you **see** it instead of when you take it out returns 10 for the first way to B. Only what comes out of the heap is final.

## Free money
hard | 16 | arbitrage, Bellman-Ford

`rates` holds `(from, to, rate)`: for one unit of the first currency you get `rate` units of the second. Write `has_arbitrage(currencies, rates)`, which says whether there is a circle of trades that ends with more than it started with. Ignore gains below one millionth.

```py starter
def has_arbitrage(currencies, rates):
    table = {(a, b): r for a, b, r in rates}
    return any(r * table.get((b, a), 0) > 1.000001 for (a, b), r in table.items())
```
```py tests
has_arbitrage(["USD", "EUR", "GBP"], [("USD", "EUR", 0.9), ("EUR", "GBP", 0.9), ("GBP", "USD", 1.3)]) == True  # 1.053
has_arbitrage(["USD", "EUR", "GBP"], [("USD", "EUR", 0.9), ("EUR", "GBP", 0.9), ("GBP", "USD", 1.2)]) == False
has_arbitrage(["USD", "EUR"], [("USD", "EUR", 0.9), ("EUR", "USD", 1.2)]) == True
has_arbitrage(["USD", "EUR"], [("USD", "EUR", 0.5), ("EUR", "USD", 2.0)]) == False  # exactly even
has_arbitrage(["USD"], []) == False
has_arbitrage(["A", "B", "C", "D"], [("A", "B", 1.0), ("B", "C", 2.0), ("C", "D", 1.0), ("D", "B", 0.6)]) == True  # a circle that does not contain A
```
```cpp given
#include <string>
#include <vector>

struct Rate { std::string from, to; double rate; };
```
```cpp starter
bool has_arbitrage(const std::vector<std::string>& currencies, const std::vector<Rate>& rates) {
    for (const Rate& a : rates)
        for (const Rate& b : rates)
            if (a.from == b.to && a.to == b.from && a.rate * b.rate > 1.000001) return true;
    return false;
}
```
```cpp tests
has_arbitrage({"USD", "EUR", "GBP"}, {{"USD", "EUR", 0.9}, {"EUR", "GBP", 0.9}, {"GBP", "USD", 1.3}}) == true  // 1.053
has_arbitrage({"USD", "EUR", "GBP"}, {{"USD", "EUR", 0.9}, {"EUR", "GBP", 0.9}, {"GBP", "USD", 1.2}}) == false
has_arbitrage({"USD", "EUR"}, {{"USD", "EUR", 0.9}, {"EUR", "USD", 1.2}}) == true
has_arbitrage({"USD", "EUR"}, {{"USD", "EUR", 0.5}, {"EUR", "USD", 2.0}}) == false  // exactly even
has_arbitrage({"USD"}, {}) == false
has_arbitrage({"A", "B", "C", "D"}, {{"A", "B", 1.0}, {"B", "C", 2.0}, {"C", "D", 1.0}, {"D", "B", 0.6}}) == true  // a circle that does not contain A
```

### Question
0.9 times 0.9 times 1.3 is 1.053. One dollar becomes 1.053 dollars, again and again. The starter only looks at circles of two trades.

### Logic
1. Imagine you own one unit of **every** currency. Let `best[c]` be the largest amount of currency `c` you can hold so far.
2. Go through all rates: if `best[from] * rate` is more than `best[to]`, you have found a better way to that currency. Improve it.
3. The best way without a circle has at most `n - 1` trades for `n` currencies. So after `n - 1` rounds over all rates nothing should improve any more.
4. If the `n`-th round still improves something, a circle that pays is at work.
5. "Improves" means by more than one millionth. Otherwise rounding errors look like free money.

### Code
```py
def has_arbitrage(currencies, rates):
    best = dict.fromkeys(currencies, 1.0)
    for _ in range(len(currencies)):
        improved = False
        for a, b, rate in rates:
            if best[a] * rate > best[b] * 1.000001:
                best[b] = best[a] * rate
                improved = True
        if not improved:
            return False
    return True
```
```cpp
#include <unordered_map>

bool has_arbitrage(const std::vector<std::string>& currencies, const std::vector<Rate>& rates) {
    std::unordered_map<std::string, double> best;
    for (const auto& c : currencies) best[c] = 1;
    for (std::size_t round = 0; round < currencies.size(); ++round) {
        bool improved = false;
        for (const Rate& r : rates)
            if (best[r.from] * r.rate > best[r.to] * 1.000001) {
                best[r.to] = best[r.from] * r.rate;
                improved = true;
            }
        if (!improved) return false;
    }
    return true;
}
```
The textbook version takes minus the logarithm of each rate. Then products become sums, and a circle that pays becomes a circle with a negative total. It is the same algorithm. In real markets, use the bid or the ask depending on the direction, and nearly all of the free money disappears.
