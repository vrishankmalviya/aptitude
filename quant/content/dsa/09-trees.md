---
title: Trees
about: Walk through any tree, collect answers from the bottom, and find the common boss
minutes: 30
---
A firm has desks, a desk has books, a book has positions. A formula has parts, and each part has parts of its own. All of this is a tree, and nearly every question about a tree has the same short solution: ask the children first, then combine their answers.

| Word | In plain words |
|---|---|
| root | The one node at the top, it has no parent |
| leaf | A node without children |
| depth of a node | How many steps it is away from the root |
| height of a tree | The number of levels |
| binary tree | Each node has at most two children, called left and right |

## Ask the children first

```py run
firm = {
    "firm": ["rates", "equity"],
    "equity": ["us", "asia"],
}
risk = {"rates": 40, "us": 25, "asia": 10}

def total(name, level=0):
    result = risk.get(name, 0) + sum(total(c, level + 1) for c in firm.get(name, []))
    print("  " * level + name, result)
    return result

total("firm")
```
```out
  rates 40
    us 25
    asia 10
  equity 35
firm 75
75
```

Look at the order of the lines: `equity` is printed after `us` and `asia`, because it had to wait for them. The recipe for such a function:

1. What is the answer for a node without children?
2. If I already had the answers of all children, how do I get mine?
3. Write exactly this down. Do not try to follow all the calls in your head.

Each node is visited once: O(n). The memory is the height of the tree, because this many calls wait for each other.

## Three orders for a binary tree

```py run
class Node:
    def __init__(self, value, left=None, right=None):
        self.value, self.left, self.right = value, left, right

#      50
#     /  \
#   30    70
#  /  \
# 20  40
root = Node(50, Node(30, Node(20), Node(40)), Node(70))

def walk(node, when):
    if node is None:
        return []
    left, right = walk(node.left, when), walk(node.right, when)
    if when == "before": return [node.value] + left + right
    if when == "between": return left + [node.value] + right
    return left + right + [node.value]

for when in ["before", "between", "after"]:
    print(f"{when:8}", walk(root, when))
```
```out
before   [50, 30, 20, 40, 70]
between  [20, 30, 40, 50, 70]
after    [20, 40, 30, 70, 50]
```

| Order | Name | For |
|---|---|---|
| node, left, right | preorder | copy or save a tree: the parent exists before its children |
| left, node, right | inorder | a search tree gives its values sorted |
| left, right, node | postorder | sums, sizes, deleting: the children are done first |

## Level by level

With a queue in place of recursion you see the nodes from top to bottom. The trick: before each round, look how many nodes are in the queue. These are exactly the nodes of one level.

```py run
from collections import deque

children = {"firm": ["rates", "equity"], "equity": ["us", "asia"], "us": ["tech"]}
queue = deque(["firm"])
while queue:
    level = [queue.popleft() for _ in range(len(queue))]
    print(level)
    for name in level:
        queue.extend(children.get(name, []))
```
```out
['firm']
['rates', 'equity']
['us', 'asia']
['tech']
```

Use this for everything with "nearest", "per level" or "shortest way from the root".

## Two different answers

Sometimes a node must tell its parent something other than what you are looking for. Example: the longest path between any two nodes. It may bend at any node: down on the left and down on the right. But to the parent, a node can only offer **one** side:

```py run
class Node:
    def __init__(self, left=None, right=None):
        self.left, self.right = left, right

def longest_path(root):
    best = 0
    def height(node):                      # what the parent needs
        nonlocal best
        if node is None:
            return 0
        left, right = height(node.left), height(node.right)
        best = max(best, left + right)     # what we are looking for
        return 1 + max(left, right)
    height(root)
    return best

print(longest_path(Node(Node(Node(), Node(Node())), Node())))
```
```out
4
```

One pass, O(n). People who calculate the height again for each node get O(n²). So always ask: what do I return, and what do I only remember?

## The common boss

The lowest node that has both `a` and `b` below it (or is one of them) is called the lowest common ancestor. For a binary tree there is a surprisingly short answer:

```py run
class Node:
    def __init__(self, name, left=None, right=None):
        self.name, self.left, self.right = name, left, right

def common(node, a, b):
    if node is None or node.name in (a, b):
        return node
    left, right = common(node.left, a, b), common(node.right, a, b)
    return node if left and right else left or right

root = Node("firm", Node("rates"), Node("equity", Node("us"), Node("asia")))
print(common(root, "us", "asia").name, common(root, "us", "rates").name, common(root, "us", "equity").name)
```
```out
equity firm equity
```

If something comes back from both sides, this node is the place where the two ways part. If only one side has something, pass it on.

# Practice

## In which order
easy | 5 | trees, traversal
kind: trace
part: Three orders for a binary tree

What does this print?

```py trace
tree = {"A": ("B", "C"), "B": (None, "D"), "C": (None, None), "D": (None, None)}
def show(name):
    if name is None: return
    left, right = tree[name]
    show(left)
    print(name, end=" ")
    show(right)
show("A")
```
```out
B D A C
```

### Question
A has the children B and C. B has only a right child D. What is printed before A?

### Logic
1. First everything to the left of A: the tree of B.
2. B has no left child, so B itself comes first, then D.
3. Then A, then C.

### Code
This is inorder. If you move the `print` line up or down, you get the other two orders.

## Which order fits
easy | 4 | trees, traversal
kind: match
part: Three orders for a binary tree
labels: node first | node between | node last

When should the node itself be handled: before its children, between the left and the right one, or after them?

```pairs
Print an outline: the desk, and below it its books, indented => node first | The heading comes before its parts.
Calculate the profit of each desk from the profits of its books => node last | The parts must be known first.
Print a search tree of prices from low to high => node between | Everything smaller, then the price, then everything larger.
Delete a folder with everything in it => node last | A folder can only go when it is empty.
Evaluate the formula (a + b) * (c - d) stored as a tree => node last | You need both values before you can multiply.
```

### Question
Does a node need the results of its children, do the children need the node, or does it stand between them?

### Logic
1. The parent uses results: last.
2. The parent has to be there first: first.
3. Sorted output of a search tree: between.

### Code
For trees with more than two children, "between" makes no sense. Only the other two are left.

## Risk per desk
easy | 8 | trees, recursion
part: Ask the children first

`parent` says for each unit to which unit it belongs, the top unit has none. `risk` has the risk of some units themselves. Write `totals(parent, risk)`: for every unit its own risk plus the risk of everything below it. In Python, `parent` is a dictionary with `None` for the top. In C++ and C# the top has an empty text.

```py starter
def totals(parent, risk):
    return dict(risk)
```
```py tests
parent = {"firm": None, "rates": "firm", "equity": "firm", "us": "equity", "asia": "equity"}
t = totals(parent, {"rates": 40, "us": 25, "asia": 10, "equity": 1})
[t["us"], t["equity"], t["rates"], t["firm"]] == [25, 36, 40, 76]
len(t) == 5
totals({"firm": None}, {}) == {"firm": 0}
totals({"a": "b", "b": "c", "c": None}, {"a": 1}) == {"a": 1, "b": 1, "c": 1}
```
```cpp starter
#include <map>
#include <string>

std::map<std::string, int> totals(const std::map<std::string, std::string>& parent, const std::map<std::string, int>& risk) {
    return risk;
}
```
```cpp tests
std::map<std::string, std::string> parent{{"firm", ""}, {"rates", "firm"}, {"equity", "firm"}, {"us", "equity"}, {"asia", "equity"}};
auto t = totals(parent, {{"rates", 40}, {"us", 25}, {"asia", 10}, {"equity", 1}});
t["us"] == 25
t["equity"] == 36
t["rates"] == 40
t["firm"] == 76
t.size() == 5u
totals({{"a", "b"}, {"b", "c"}, {"c", ""}}, {{"a", 1}}) == {{"a", 1}, {"b", 1}, {"c", 1}}
```
```cs starter
Dictionary<string, int> Totals(Dictionary<string, string> parent, Dictionary<string, int> risk)
{
    return risk;
}
```
```cs tests
var parent = new Dictionary<string, string> { ["firm"] = "", ["rates"] = "firm", ["equity"] = "firm", ["us"] = "equity", ["asia"] = "equity" };
var t = Totals(parent, new() { ["rates"] = 40, ["us"] = 25, ["asia"] = 10, ["equity"] = 1 });
t.GetValueOrDefault("us") == 25
t.GetValueOrDefault("equity") == 36
t.GetValueOrDefault("rates") == 40
t.GetValueOrDefault("firm") == 76
t.Count == 5
var u = Totals(new() { ["a"] = "b", ["b"] = "c", ["c"] = "" }, new() { ["a"] = 1 });
u.GetValueOrDefault("a") == 1
u.GetValueOrDefault("c") == 1
```

### Question
You are given the way up. Which direction does the recursion need?

### Logic
1. Turn the table round: for each unit the list of its children.
2. A function: the total of a unit is its own risk (0 if there is none) plus the totals of its children. Write it down in the result.
3. Call it for the top unit.

### Code
```py
def totals(parent, risk):
    children, result = {}, {}
    for unit, above in parent.items():
        children.setdefault(above, []).append(unit)

    def total(unit):
        result[unit] = risk.get(unit, 0) + sum(total(c) for c in children.get(unit, []))
        return result[unit]

    for top in children[None]:
        total(top)
    return result
```
```cpp
#include <functional>
#include <map>
#include <string>
#include <vector>

std::map<std::string, int> totals(const std::map<std::string, std::string>& parent, const std::map<std::string, int>& risk) {
    std::map<std::string, std::vector<std::string>> children;
    std::map<std::string, int> result;
    for (const auto& [unit, above] : parent) children[above].push_back(unit);

    std::function<int(const std::string&)> total = [&](const std::string& unit) {
        auto it = risk.find(unit);
        int sum = it == risk.end() ? 0 : it->second;
        if (auto below = children.find(unit); below != children.end())
            for (const auto& c : below->second) sum += total(c);
        return result[unit] = sum;
    };
    for (const auto& top : children[""]) total(top);
    return result;
}
```
```cs
Dictionary<string, int> Totals(Dictionary<string, string> parent, Dictionary<string, int> risk)
{
    var children = parent.ToLookup(p => p.Value, p => p.Key);
    var result = new Dictionary<string, int>();

    int Total(string unit) => result[unit] = risk.GetValueOrDefault(unit) + children[unit].Sum(Total);

    foreach (string top in children[""]) Total(top);
    return result;
}
```
Another way without recursion: go up from each unit and add its risk to every unit on the way. This is O(n * height), short to write, and good enough for a real firm.

## How deep is it
easy | 3 | trees, recursion
kind: choice
part: Ask the children first

`height(node)` should return the number of levels. The first line is `if node is None: return 0`. Which second line is right?

```choices
- `return height(node.left) + height(node.right)` | Without the 1 the result is always 0.
- `return max(height(node.left), height(node.right))` | The own level is missing. This is 0 as well.
+ `return 1 + max(height(node.left), height(node.right))` | The deeper child, and one level for the node itself.
- `return 1 + height(node.left) + height(node.right)` | This counts all nodes, not the levels.
```

### Question
If the left child has 3 levels and the right one 5, how many do I have?

### Logic
1. The deeper side counts: 5.
2. Plus my own level: 6.

### Code
Compare the third and the fourth line. `max` gives the height, `+` gives the number of nodes. This is all the difference between two typical questions.

## The largest position per level
easy | 7 | trees, breadth first
part: Level by level

Write `level_max(root)`: a list with the largest value of each level, from top to bottom. An empty tree gives an empty list.

```py given
class Node:
    def __init__(self, value, left=None, right=None):
        self.value, self.left, self.right = value, left, right
```
```py starter
def level_max(root):
    return []
```
```py tests
level_max(Node(1, Node(3, Node(5), Node(2)), Node(9, None, Node(4)))) == [1, 9, 5]
level_max(Node(-7, Node(-9), Node(-8))) == [-7, -8]
level_max(Node(5)) == [5]
level_max(None) == []
```
```cpp given
struct Node {
    int value;
    Node* left = nullptr;
    Node* right = nullptr;
};
```
```cpp starter
#include <vector>

std::vector<int> level_max(const Node* root) {
    return {};
}
```
```cpp tests
Node a{5}, b{2}, c{4};
Node d{3, &a, &b}, e{9, nullptr, &c};
Node f{1, &d, &e};
level_max(&f) == {1, 9, 5}
Node g{-9}, h{-8};
Node i{-7, &g, &h};
level_max(&i) == {-7, -8}
level_max(&a) == {5}
level_max(nullptr).empty()
```
```cs given
public record Node(int Value, Node? Left = null, Node? Right = null);
```
```cs starter
List<int> LevelMax(Node? root)
{
    return [];
}
```
```cs tests
LevelMax(new Node(1, new Node(3, new Node(5), new Node(2)), new Node(9, null, new Node(4)))) == [1, 9, 5]
LevelMax(new Node(-7, new Node(-9), new Node(-8))) == [-7, -8]
LevelMax(new Node(5)) == [5]
LevelMax(null) == []
```

### Question
How do you know when one level ends and the next one begins?

### Logic
1. A list with the nodes of the current level, at first only the root, if there is one.
2. Write down the largest value of this list.
3. Build the list of all their children. It is the next level. Stop when it is empty.

### Code
```py
def level_max(root):
    level, result = [root] if root else [], []
    while level:
        result.append(max(n.value for n in level))
        level = [c for n in level for c in (n.left, n.right) if c]
    return result
```
```cpp
#include <algorithm>
#include <vector>

std::vector<int> level_max(const Node* root) {
    std::vector<const Node*> level, next;
    std::vector<int> result;
    if (root) level.push_back(root);
    while (!level.empty()) {
        int best = level[0]->value;
        next.clear();
        for (const Node* n : level) {
            best = std::max(best, n->value);
            if (n->left) next.push_back(n->left);
            if (n->right) next.push_back(n->right);
        }
        result.push_back(best);
        level.swap(next);
    }
    return result;
}
```
```cs
List<int> LevelMax(Node? root)
{
    var result = new List<int>();
    List<Node> level = root == null ? [] : [root];
    while (level.Count > 0)
    {
        result.Add(level.Max(n => n.Value));
        level = [.. level.SelectMany(n => new[] { n.Left, n.Right }).OfType<Node>()];
    }
    return result;
}
```
Two lists are often easier to read than one queue and a counter. The cost is the same.

## The queue in the middle
easy | 3 | trees, breadth first
kind: choice
part: Level by level

A tree has 1,000 levels with one node each, a long chain. Another one has 20 levels and a million nodes, half of them in the last level. How much memory do the two ways of walking need?

```choices
- Recursion needs less memory for both | For the chain, 1,000 calls wait for each other.
- Level by level needs less memory for both | For the wide tree, half a million nodes are in the queue at once.
+ Chain: level by level is better. Wide tree: recursion | The queue holds one level, the recursion one path from top to bottom.
- Both ways always need the same | They do the same work, but they keep different nodes in memory.
```

### Question
What is kept at the same time: one path from the root, or one level?

### Logic
1. Recursion: as many calls as the tree has levels.
2. Queue: as many nodes as the widest level has.

### Code
Python stops at about 1,000 calls inside each other. For deep trees you write the recursion with a stack of your own.

## Is it balanced
medium | 9 | trees, recursion
part: Two different answers

A tree is balanced if for **every** node the heights of its two sides differ by at most 1. Write `balanced(root)`. Visit each node only once.

```py given
class Node:
    def __init__(self, left=None, right=None):
        self.left, self.right = left, right

def chain(n):
    node = None
    for _ in range(n):
        node = Node(node, None)
    return node

def full(levels):
    return Node(full(levels - 1), full(levels - 1)) if levels else None
```
```py starter
def balanced(root):
    return True
```
```py tests
balanced(None) == True
balanced(Node(Node(), None)) == True
balanced(chain(3)) == False
balanced(Node(chain(3), chain(3))) == False  # the root looks fine, its children are not
balanced(Node(full(3), full(2))) == True
balanced(Node(full(3), full(1))) == False
balanced(Node(full(1), full(3))) == False
balanced(Node(chain(3), None)) == False
balanced(Node(None, chain(3))) == False
within(0.6, lambda: balanced(full(14)))
```
```cpp given
#include <initializer_list>
#include <memory>

struct Node {
    std::shared_ptr<Node> left, right;
};
using Tree = std::shared_ptr<Node>;

Tree node(Tree left = nullptr, Tree right = nullptr) { return std::make_shared<Node>(Node{left, right}); }
Tree chain(int n) { return n ? node(chain(n - 1)) : nullptr; }
Tree full(int levels) { return levels ? node(full(levels - 1), full(levels - 1)) : nullptr; }
```
```cpp starter
bool balanced(const Tree& root) {
    return true;
}
```
```cpp tests
balanced(nullptr)
balanced(node(node()))
!balanced(chain(3))
!balanced(node(chain(3), chain(3)))
balanced(node(full(3), full(2)))
!balanced(node(full(3), full(1)))
!balanced(node(full(1), full(3)))
!balanced(node(chain(3)))
!balanced(node(nullptr, chain(3)))
```
```cs given
Node? Chain(int n) => n == 0 ? null : new Node(Chain(n - 1));
Node? Full(int levels) => levels == 0 ? null : new Node(Full(levels - 1), Full(levels - 1));

public record Node(Node? Left = null, Node? Right = null);
```
```cs starter
bool Balanced(Node? root)
{
    return true;
}
```
```cs tests
Balanced(null)
Balanced(new Node(new Node()))
!Balanced(Chain(3))
!Balanced(new Node(Chain(3), Chain(3)))
Balanced(new Node(Full(3), Full(2)))
!Balanced(new Node(Full(3), Full(1)))
!Balanced(new Node(Full(1), Full(3)))
!Balanced(new Node(Chain(3)))
!Balanced(new Node(null, Chain(3)))
```

### Question
What does the parent need from a node: "balanced or not", or the height? Can one number say both?

### Logic
1. A helper returns the height, or -1 for "something below is not balanced".
2. If one side says -1, pass -1 on.
3. If the heights differ by more than 1, return -1. Otherwise 1 + the larger one.
4. The tree is balanced if the helper does not return -1 for the root.

### Code
```py
def balanced(root):
    def height(node):
        if node is None:
            return 0
        left, right = height(node.left), height(node.right)
        if left < 0 or right < 0 or abs(left - right) > 1:
            return -1
        return 1 + max(left, right)

    return height(root) >= 0
```
```cpp
#include <algorithm>
#include <cstdlib>

int height(const Tree& t) {
    if (!t) return 0;
    int left = height(t->left), right = height(t->right);
    if (left < 0 || right < 0 || std::abs(left - right) > 1) return -1;
    return 1 + std::max(left, right);
}

bool balanced(const Tree& root) {
    return height(root) >= 0;
}
```
```cs
bool Balanced(Node? root)
{
    static int Height(Node? node)
    {
        if (node == null) return 0;
        int left = Height(node.Left), right = Height(node.Right);
        if (left < 0 || right < 0 || Math.Abs(left - right) > 1) return -1;
        return 1 + Math.Max(left, right);
    }

    return Height(root) >= 0;
}
```
A number that cannot appear otherwise, such as -1, carries the second answer. In larger programs return a pair, it says more clearly what is meant.

## The best chain of desks
hard | 14 | trees, recursion
part: Two different answers

Each node has a profit, which can be negative. A path goes from any node to any other node along the lines of the tree, it uses each node at most once, and it has at least one node. Write `best_path(root)`: the largest sum of profits on any path.

```py given
class Node:
    def __init__(self, value, left=None, right=None):
        self.value, self.left, self.right = value, left, right
```
```py starter
def best_path(root):
    return root.value
```
```py tests
best_path(Node(1, Node(2), Node(3))) == 6
best_path(Node(-10, Node(9), Node(20, Node(15), Node(7)))) == 42
best_path(Node(-3)) == -3
best_path(Node(-3, Node(-2), Node(-5))) == -2
best_path(Node(5, Node(-4, Node(10), Node(1)), None)) == 11
best_path(Node(2, Node(-1), Node(-9))) == 2
best_path(Node(-9, Node(5, Node(-1), Node(-2)), None)) == 5
```
```cpp given
struct Node {
    int value;
    const Node* left = nullptr;
    const Node* right = nullptr;
};
```
```cpp starter
int best_path(const Node* root) {
    return root->value;
}
```
```cpp tests
Node two{2}, three{3}, a{1, &two, &three};
best_path(&a) == 6
Node n9{9}, n15{15}, n7{7}, n20{20, &n15, &n7}, b{-10, &n9, &n20};
best_path(&b) == 42
Node m3{-3}, m2{-2}, m5{-5}, c{-3, &m2, &m5};
best_path(&m3) == -3
best_path(&c) == -2
Node n10{10}, n1{1}, m4{-4, &n10, &n1}, d{5, &m4, nullptr};
best_path(&d) == 11
Node m1{-1}, n5{5, &m1, &m2}, e{-9, &n5, nullptr};
best_path(&e) == 5
```
```cs given
public record Node(int Value, Node? Left = null, Node? Right = null);
```
```cs starter
int BestPath(Node root)
{
    return root.Value;
}
```
```cs tests
BestPath(new Node(1, new Node(2), new Node(3))) == 6
BestPath(new Node(-10, new Node(9), new Node(20, new Node(15), new Node(7)))) == 42
BestPath(new Node(-3)) == -3
BestPath(new Node(-3, new Node(-2), new Node(-5))) == -2
BestPath(new Node(5, new Node(-4, new Node(10), new Node(1)))) == 11
BestPath(new Node(2, new Node(-1), new Node(-9))) == 2
BestPath(new Node(-9, new Node(5, new Node(-1), new Node(-2)))) == 5
```

### Question
Every path has one highest node. What can the path look like at this node? And what can this node offer to its parent?

### Logic
1. A helper returns the best sum of a path that **starts at this node and goes down**. This is what the parent can use.
2. A side with a negative sum is left out: count it as 0.
3. At this node the best path with a bend is `value + left + right`. Remember the largest one over all nodes.
4. Return `value + max(left, right)`, because the path of the parent can only go down one side.
5. Start the memory with the value of the root, not with 0.

### Code
```py
def best_path(root):
    best = root.value

    def down(node):
        nonlocal best
        if node is None:
            return 0
        left, right = max(0, down(node.left)), max(0, down(node.right))
        best = max(best, node.value + left + right)
        return node.value + max(left, right)

    down(root)
    return best
```
```cpp
#include <algorithm>

int down(const Node* node, int& best) {
    if (!node) return 0;
    int left = std::max(0, down(node->left, best)), right = std::max(0, down(node->right, best));
    best = std::max(best, node->value + left + right);
    return node->value + std::max(left, right);
}

int best_path(const Node* root) {
    int best = root->value;
    down(root, best);
    return best;
}
```
```cs
int BestPath(Node root)
{
    int best = root.Value;

    int Down(Node? node)
    {
        if (node == null) return 0;
        int left = Math.Max(0, Down(node.Left)), right = Math.Max(0, Down(node.Right));
        best = Math.Max(best, node.Value + left + right);
        return node.Value + Math.Max(left, right);
    }

    Down(root);
    return best;
}
```
It is the longest path from the lesson with other numbers. In interviews this is called "maximum path sum" and counts as hard, but only if you do not know the idea with the two answers.

## Who approves the trade
medium | 8 | trees, common ancestor
part: The common boss

`boss` says for each person who their boss is, the head has nobody (`None` in Python, an empty text in C++ and C#). A trade between two people must be approved by the lowest person who is above both of them. If one of them is above the other, it is this person. Write `approver(boss, a, b)`.

```py starter
def approver(boss, a, b):
    return a
```
```py tests
boss = {"Mia": None, "Ben": "Mia", "Asha": "Mia", "Noor": "Asha", "Tom": "Asha", "Eva": "Noor"}
approver(boss, "Noor", "Tom") == "Asha"
approver(boss, "Eva", "Tom") == "Asha"
approver(boss, "Eva", "Ben") == "Mia"
approver(boss, "Eva", "Asha") == "Asha"
approver(boss, "Asha", "Eva") == "Asha"
approver(boss, "Ben", "Ben") == "Ben"
approver(boss, "Mia", "Eva") == "Mia"
```
```cpp starter
#include <map>
#include <string>

std::string approver(const std::map<std::string, std::string>& boss, std::string a, std::string b) {
    return a;
}
```
```cpp tests
std::map<std::string, std::string> boss{{"Mia", ""}, {"Ben", "Mia"}, {"Asha", "Mia"}, {"Noor", "Asha"}, {"Tom", "Asha"}, {"Eva", "Noor"}};
approver(boss, "Noor", "Tom") == "Asha"
approver(boss, "Eva", "Tom") == "Asha"
approver(boss, "Eva", "Ben") == "Mia"
approver(boss, "Eva", "Asha") == "Asha"
approver(boss, "Asha", "Eva") == "Asha"
approver(boss, "Ben", "Ben") == "Ben"
approver(boss, "Mia", "Eva") == "Mia"
```
```cs starter
string Approver(Dictionary<string, string> boss, string a, string b)
{
    return a;
}
```
```cs tests
var boss = new Dictionary<string, string> { ["Mia"] = "", ["Ben"] = "Mia", ["Asha"] = "Mia", ["Noor"] = "Asha", ["Tom"] = "Asha", ["Eva"] = "Noor" };
Approver(boss, "Noor", "Tom") == "Asha"
Approver(boss, "Eva", "Tom") == "Asha"
Approver(boss, "Eva", "Ben") == "Mia"
Approver(boss, "Eva", "Asha") == "Asha"
Approver(boss, "Asha", "Eva") == "Asha"
Approver(boss, "Ben", "Ben") == "Ben"
Approver(boss, "Mia", "Eva") == "Mia"
```

### Question
If you write down everybody above Eva, starting with Eva, how do you find the answer for Tom?

### Logic
1. Go up from `a` and put every name into a set, `a` included.
2. Go up from `b`, starting with `b` itself. The first name that is in the set is the answer.
3. The head is above everybody, so there is always an answer.

### Code
```py
def approver(boss, a, b):
    above = set()
    while a is not None:
        above.add(a)
        a = boss[a]
    while b not in above:
        b = boss[b]
    return b
```
```cpp
#include <map>
#include <set>
#include <string>

std::string approver(const std::map<std::string, std::string>& boss, std::string a, std::string b) {
    std::set<std::string> above;
    for (; !a.empty(); a = boss.at(a)) above.insert(a);
    while (!above.contains(b)) b = boss.at(b);
    return b;
}
```
```cs
string Approver(Dictionary<string, string> boss, string a, string b)
{
    var above = new HashSet<string>();
    for (; a != ""; a = boss[a]) above.Add(a);
    while (!above.Contains(b)) b = boss[b];
    return b;
}
```
It is the same as "where do two chains meet" with linked lists: a tree seen from below is a set of chains that join.

## Which side answers
medium | 4 | trees, common ancestor
kind: choice
part: The common boss

`common(node, a, b)` from the lesson is asked for "us" and "tokyo", but there is no unit "tokyo" in the tree. What does it return?

```choices
- Nothing, because one of them is missing | The function never checks whether it has seen both.
- The root of the tree | The root only answers when something comes back from both sides.
+ The node "us" | It is found, nothing comes from any other side, and it is passed up to the top.
- It runs for ever | Each node is visited at most once.
```

### Question
What comes back from the side with "us", and what from all the others?

### Logic
1. At "us" the function returns the node at once.
2. Every node above gets one answer and one nothing, and passes the answer on.

### Code
So the short version is only right if both are in the tree. In an interview say this out loud, and offer to count the hits. This remark is often worth more than the code.

## Work out a formula
medium | 10 | trees, recursion
part: Ask the children first

A signal is stored as a tree. A leaf is a number or the name of a value. Any other node is `(sign, left, right)` with one of the signs `+ - * /`. Write `evaluate(tree, values)`. Division by zero gives 0.

In C++ and C# a node has the text `what`: a sign, a name or a number, and two children, which are empty for a leaf.

```py starter
def evaluate(tree, values):
    return 0
```
```py tests
evaluate(7, {}) == 7
evaluate("bid", {"bid": 99}) == 99
mid = ("/", ("+", "bid", "ask"), 2)
evaluate(mid, {"bid": 99, "ask": 101}) == 100
evaluate(("*", ("-", "last", mid), 10), {"bid": 99, "ask": 101, "last": 103}) == 30
evaluate(("/", 5, ("-", 1, 1)), {}) == 0
evaluate(("-", ("-", 10, 3), 2), {}) == 5
```
```cpp given
#include <memory>
#include <string>

struct Node {
    std::string what;
    std::shared_ptr<Node> left, right;
};
using Tree = std::shared_ptr<Node>;

Tree node(std::string what, Tree left = nullptr, Tree right = nullptr) {
    return std::make_shared<Node>(Node{what, left, right});
}
```
```cpp starter
#include <map>

double evaluate(const Tree& tree, const std::map<std::string, double>& values) {
    return 0;
}
```
```cpp tests
std::map<std::string, double> v{{"bid", 99}, {"ask", 101}, {"last", 103}};
evaluate(node("7"), v) == 7.0
evaluate(node("bid"), v) == 99.0
Tree mid = node("/", node("+", node("bid"), node("ask")), node("2"));
evaluate(mid, v) == 100.0
evaluate(node("*", node("-", node("last"), mid), node("10")), v) == 30.0
evaluate(node("/", node("5"), node("-", node("1"), node("1"))), v) == 0.0
evaluate(node("-", node("-", node("10"), node("3")), node("2")), v) == 5.0
```
```cs given
public record Node(string What, Node? Left = null, Node? Right = null);
```
```cs starter
double Evaluate(Node tree, Dictionary<string, double> values)
{
    return 0;
}
```
```cs tests
var v = new Dictionary<string, double> { ["bid"] = 99, ["ask"] = 101, ["last"] = 103 };
Evaluate(new Node("7"), v) == 7.0
Evaluate(new Node("bid"), v) == 99.0
var mid = new Node("/", new Node("+", new Node("bid"), new Node("ask")), new Node("2"));
Evaluate(mid, v) == 100.0
Evaluate(new Node("*", new Node("-", new Node("last"), mid), new Node("10")), v) == 30.0
Evaluate(new Node("/", new Node("5"), new Node("-", new Node("1"), new Node("1"))), v) == 0.0
Evaluate(new Node("-", new Node("-", new Node("10"), new Node("3")), new Node("2")), v) == 5.0
```

### Question
How does a node get the two numbers that it needs for its sign?

### Logic
1. A leaf: look the name up in `values`, or take the number.
2. Otherwise evaluate the left side, then the right side.
3. Combine the two with the sign. For `/` look at the right value first.

### Code
```py
def evaluate(tree, values):
    if isinstance(tree, str):
        return values[tree]
    if not isinstance(tree, tuple):
        return tree
    sign, left, right = tree
    a, b = evaluate(left, values), evaluate(right, values)
    if sign == "+":
        return a + b
    if sign == "-":
        return a - b
    if sign == "*":
        return a * b
    return a / b if b else 0
```
```cpp
#include <map>

double evaluate(const Tree& tree, const std::map<std::string, double>& values) {
    if (!tree->left) {
        auto it = values.find(tree->what);
        return it != values.end() ? it->second : std::stod(tree->what);
    }
    double a = evaluate(tree->left, values), b = evaluate(tree->right, values);
    switch (tree->what[0]) {
        case '+': return a + b;
        case '-': return a - b;
        case '*': return a * b;
        default: return b == 0 ? 0 : a / b;
    }
}
```
```cs
double Evaluate(Node tree, Dictionary<string, double> values)
{
    if (tree.Left == null || tree.Right == null)
        return values.TryGetValue(tree.What, out double v) ? v : double.Parse(tree.What, System.Globalization.CultureInfo.InvariantCulture);
    double a = Evaluate(tree.Left, values), b = Evaluate(tree.Right, values);
    return tree.What switch
    {
        "+" => a + b,
        "-" => a - b,
        "*" => a * b,
        _ => b == 0 ? 0 : a / b,
    };
}
```
Databases, spreadsheets and strategy builders store formulas this way. The user types a text, a parser makes the tree, and this function runs once per tick.
