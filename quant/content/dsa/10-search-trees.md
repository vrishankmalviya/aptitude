---
title: Search trees
about: Prices that stay sorted while they change, and every question about neighbours
minutes: 30
---
A sorted array answers "which price is next?" quickly, but every new price moves half of the array. A heap takes new prices quickly, but knows only the best one. A search tree does both: it stays sorted while elements come and go. `std::map` in C++ and `SortedDictionary` in C# are such trees, and many order books are built on them.

| Word | In plain words |
|---|---|
| search tree | A binary tree with everything smaller on the left and everything larger on the right |
| floor | The largest key that is at most x |
| ceiling | The smallest key that is at least x |
| balanced | The tree repairs itself so that it never gets much higher than log₂(n) |

## Smaller left, larger right

```py run
class Node:
    def __init__(self, key):
        self.key, self.left, self.right = key, None, None

def insert(node, key):
    if node is None:
        return Node(key)
    if key < node.key:
        node.left = insert(node.left, key)
    elif key > node.key:
        node.right = insert(node.right, key)
    return node

def show(node, level=0):
    if node:
        show(node.right, level + 1)
        print("    " * level + str(node.key))
        show(node.left, level + 1)

root = None
for price in [100, 98, 103, 99, 105, 97]:
    root = insert(root, price)
show(root)
```
```out
        105
    103
100
        99
    98
        97
```

Turn your head to the left to see the tree. Searching works like binary search: compare, go to one side, and forget the other one. The rule holds for the **whole** side and not only for the child: everything below 98 on its right side must be larger than 98 and still smaller than 100.

## Neighbours

This is what you use a search tree for. To find the floor of x, go down as in a search. Each time you go to the right, the node you leave is a candidate:

```py run
class Node:
    def __init__(self, key, left=None, right=None):
        self.key, self.left, self.right = key, left, right

def floor(node, x):
    best = None
    while node:
        if node.key == x:
            return x
        if node.key < x:
            best = node.key       # fits, but there could be a larger one
            node = node.right
        else:
            node = node.left
    return best

root = Node(100, Node(98, Node(97), Node(99)), Node(103, None, Node(105)))
print(floor(root, 104), floor(root, 98), floor(root, 90))
```
```out
103 98 None
```

| | C++ `std::map` / `std::set` | C# `SortedSet<T>` | Python |
|---|---|---|---|
| ceiling of x | `lower_bound(x)` | `GetViewBetween(x, max).Min` | no tree is included |
| first after x | `upper_bound(x)` | | a list and `bisect`, or the package `sortedcontainers` |
| floor of x | `upper_bound(x)`, then one step back | `GetViewBetween(min, x).Max` | |
| best price | `begin()`, `rbegin()` | `Min`, `Max` | |

C# `SortedDictionary` has no neighbour search at all. In Python, `bisect.insort` into a sorted list is O(n) for moving the elements, but this move is so fast that it is a good choice up to about 100,000 elements.

## Removing a node

Three cases:

1. No child: take it away.
2. One child: the child takes its place.
3. Two children: put the **next larger key** in its place. This is the leftmost node on the right side. It has no left child, so removing it from there is case 1 or 2.

```py run
class Node:
    def __init__(self, key, left=None, right=None):
        self.key, self.left, self.right = key, left, right

def remove(node, key):
    if node is None:
        return None
    if key < node.key:
        node.left = remove(node.left, key)
    elif key > node.key:
        node.right = remove(node.right, key)
    elif node.left is None or node.right is None:
        return node.left or node.right
    else:
        successor = node.right
        while successor.left:
            successor = successor.left
        node.key = successor.key
        node.right = remove(node.right, successor.key)
    return node

def keys(node):
    return keys(node.left) + [node.key] + keys(node.right) if node else []

root = Node(100, Node(98, Node(97), Node(99)), Node(103, None, Node(105)))
root = remove(root, 100)
print(root.key, keys(root))
```
```out
103 [97, 98, 99, 103, 105]
```

Look at the pattern `node.left = remove(node.left, key)`: the function returns the new top of the part it was given. So no case needs to know its parent.

## When the tree becomes a list

```py run
def height_after(keys):
    children, height = {}, 1
    root = keys[0]
    for key in keys[1:]:
        node, depth = root, 1
        while True:
            side = (node, key > node)
            depth += 1
            if side not in children:
                children[side] = key
                break
            node = children[side]
        height = max(height, depth)
    return height

import random
random.seed(4)
mixed = list(range(500))
random.shuffle(mixed)
print("mixed order: ", height_after(mixed))
print("sorted order:", height_after(list(range(500))))
```
```out
mixed order:  22
sorted order: 500
```

If the keys arrive in order, each one goes to the right of the last one, and the search is as slow as in a list. Prices that rise all morning do exactly this. Real search trees repair themselves after each step. The tool for this is the **rotation**: a child moves up, its parent moves down, and the order of the keys stays the same.

```text
      50                30
     /  \              /  \
   30    70    ->    20    50
  /  \                    /  \
20    40                40    70
```

Only two arrows change. Look at the 40: it was to the right of 30 and to the left of 50, and it still is.

- **Red-black trees** (`std::map`, `SortedDictionary`, `SortedSet`) allow a height of at most 2 * log₂(n).
- **AVL trees** are stricter and a bit better for reading.
- **B-trees** put hundreds of keys into one node, so that one access to the disk or one cache line is used well. Every database index is one.

You will not have to write a complete red-black tree in an interview. But you should be able to do one rotation and to say why it is needed.

## Which one is number k

If each node also stores how many nodes are below it, the tree can answer "which is the k-th smallest?" and "how many are smaller than x?" in O(log n). Go down and count what you leave on the left:

```py run
class Node:
    def __init__(self, key, left=None, right=None):
        self.key, self.left, self.right = key, left, right
        self.size = 1 + (left.size if left else 0) + (right.size if right else 0)

def smaller_than(node, x):
    count = 0
    while node:
        if x <= node.key:
            node = node.left
        else:
            count += 1 + (node.left.size if node.left else 0)
            node = node.right
    return count

root = Node(100, Node(98, Node(97), Node(99)), Node(103, None, Node(105)))
print(smaller_than(root, 100), smaller_than(root, 104), smaller_than(root, 0))
```
```out
3 5 0
```

This is how a live ranking works, for example "this spread is wider than 97 percent of today's spreads".

# Practice

## Build it on paper
easy | 4 | search trees
kind: choice
part: Smaller left, larger right

The keys 50, 30, 40, 20, 60 are inserted into an empty search tree in this order. Where does the 40 end up?

```choices
- Left child of 50 | This place is taken by 30, which came earlier.
+ Right child of 30 | 40 is smaller than 50, so left. It is larger than 30, so right.
- Left child of 60 | 60 comes later, and it lies on the other side of 50.
- Right child of 20 | 20 comes later. Nothing moves when it arrives.
```

### Question
Start at the root for each key. At which comparisons do you go left, and where right?

### Logic
1. 50 is the root, 30 goes to its left.
2. 40: left of 50, right of 30. This place is free.

### Code
A new key always becomes a leaf. The place depends on the order in which the keys came.

## Is it really a search tree
medium | 9 | search trees, recursion
part: Smaller left, larger right

Write `is_search_tree(root)`: true if for every node **all** keys on the left are smaller and all keys on the right are larger.

```py given
class Node:
    def __init__(self, key, left=None, right=None):
        self.key, self.left, self.right = key, left, right
```
```py starter
def is_search_tree(root):
    if root is None:
        return True
    if root.left and root.left.key >= root.key:
        return False
    if root.right and root.right.key <= root.key:
        return False
    return is_search_tree(root.left) and is_search_tree(root.right)
```
```py tests
is_search_tree(None) == True
is_search_tree(Node(5, Node(3, Node(1), Node(4)), Node(8))) == True
is_search_tree(Node(5, Node(3, None, Node(6)), Node(8))) == False  # 6 is on the left of 5
is_search_tree(Node(5, Node(3), Node(8, Node(4)))) == False
is_search_tree(Node(5, Node(5))) == False
is_search_tree(Node(5, None, Node(5))) == False
is_search_tree(Node(-10**18, None, Node(10**18))) == True
```
```cpp given
struct Node {
    long long key;
    const Node* left = nullptr;
    const Node* right = nullptr;
};
```
```cpp starter
bool is_search_tree(const Node* root) {
    if (!root) return true;
    if (root->left && root->left->key >= root->key) return false;
    if (root->right && root->right->key <= root->key) return false;
    return is_search_tree(root->left) && is_search_tree(root->right);
}
```
```cpp tests
Node n1{1}, n3{3}, n4{4}, n5{5}, n6{6}, n8{8};
Node l{3, &n1, &n4}, good{5, &l, &n8};
is_search_tree(nullptr)
is_search_tree(&good)
Node l2{3, nullptr, &n6}, bad{5, &l2, &n8};
!is_search_tree(&bad)
Node r2{8, &n4}, bad2{5, &n3, &r2};
!is_search_tree(&bad2)
Node same{5, &n5}, same2{5, nullptr, &n5};
!is_search_tree(&same)
!is_search_tree(&same2)
Node last{std::numeric_limits<long long>::max()}, first{std::numeric_limits<long long>::min(), nullptr, &last};
is_search_tree(&first)
```
```cs given
public record Node(long Key, Node? Left = null, Node? Right = null);
```
```cs starter
bool IsSearchTree(Node? root)
{
    if (root == null) return true;
    if (root.Left?.Key >= root.Key) return false;
    if (root.Right?.Key <= root.Key) return false;
    return IsSearchTree(root.Left) && IsSearchTree(root.Right);
}
```
```cs tests
IsSearchTree(null)
IsSearchTree(new Node(5, new Node(3, new Node(1), new Node(4)), new Node(8)))
!IsSearchTree(new Node(5, new Node(3, null, new Node(6)), new Node(8)))
!IsSearchTree(new Node(5, new Node(3), new Node(8, new Node(4))))
!IsSearchTree(new Node(5, new Node(5)))
!IsSearchTree(new Node(5, null, new Node(5)))
IsSearchTree(new Node(long.MinValue, null, new Node(long.MaxValue)))
```

### Question
Which values may a node have that lies to the left of 5 and to the right of 3?

### Logic
1. Each node gets a lower and an upper limit from above. At the root there are no limits.
2. The key must lie strictly between them.
3. Going left, the own key becomes the upper limit. Going right, it becomes the lower limit.
4. "No limit" should not be a number, because the number itself could be a key. Use nothing: `None`, `nullptr`, `null`.

### Code
```py
def is_search_tree(root, low=None, high=None):
    if root is None:
        return True
    if low is not None and root.key <= low or high is not None and root.key >= high:
        return False
    return is_search_tree(root.left, low, root.key) and is_search_tree(root.right, root.key, high)
```
```cpp
bool within_limits(const Node* n, const long long* low, const long long* high) {
    if (!n) return true;
    if ((low && n->key <= *low) || (high && n->key >= *high)) return false;
    return within_limits(n->left, low, &n->key) && within_limits(n->right, &n->key, high);
}

bool is_search_tree(const Node* root) {
    return within_limits(root, nullptr, nullptr);
}
```
```cs
bool IsSearchTree(Node? root)
{
    static bool Check(Node? n, long? low, long? high) =>
        n == null || !(n.Key <= low) && !(n.Key >= high) && Check(n.Left, low, n.Key) && Check(n.Right, n.Key, high);

    return Check(root, null, null);
}
```
The starter compares only with the direct children. It is the most common wrong answer to this common question. Another right way: walk inorder and check that each key is larger than the last one.

## The next quote after a time
medium | 7 | search trees, neighbours
part: Neighbours

Write `ceiling(root, x)`: the smallest key that is at least `x`, or -1. All keys are positive. Go down only once.

```py given
class Node:
    def __init__(self, key, left=None, right=None):
        self.key, self.left, self.right = key, left, right
```
```py starter
def ceiling(root, x):
    return -1
```
```py tests
root = Node(100, Node(98, Node(95), Node(99)), Node(103, None, Node(107)))
[ceiling(root, x) for x in (90, 95, 96, 98, 100, 101, 104, 107)] == [95, 95, 98, 98, 100, 103, 107, 107]
ceiling(root, 108) == -1
ceiling(None, 5) == -1
```
```cpp given
struct Node {
    int key;
    const Node* left = nullptr;
    const Node* right = nullptr;
};
```
```cpp starter
int ceiling(const Node* root, int x) {
    return -1;
}
```
```cpp tests
Node n95{95}, n99{99}, n107{107}, n98{98, &n95, &n99}, n103{103, nullptr, &n107}, root{100, &n98, &n103};
std::vector<int> found;
for (int x : {90, 95, 96, 98, 100, 101, 104, 107}) { found.push_back(ceiling(&root, x)); }
found == {95, 95, 98, 98, 100, 103, 107, 107}
ceiling(&root, 108) == -1
ceiling(nullptr, 5) == -1
```
```cs given
public record Node(int Key, Node? Left = null, Node? Right = null);
```
```cs starter
int Ceiling(Node? root, int x)
{
    return -1;
}
```
```cs tests
var root = new Node(100, new Node(98, new Node(95), new Node(99)), new Node(103, null, new Node(107)));
new[] { 90, 95, 96, 98, 100, 101, 104, 107 }.Select(x => Ceiling(root, x)).ToArray() == [95, 95, 98, 98, 100, 103, 107, 107]
Ceiling(root, 108) == -1
Ceiling(null, 5) == -1
```

### Question
You are at 100 and look for the ceiling of 99. Can 100 be the answer? Can there be a better one, and where?

### Logic
1. If the key of the node is at least x, it is a candidate. A better one can only be on the left.
2. If it is smaller than x, the answer can only be on the right.
3. The last candidate is the best one, because each new one is smaller.

### Code
```py
def ceiling(root, x):
    best = -1
    while root:
        if root.key >= x:
            best = root.key
            root = root.left
        else:
            root = root.right
    return best
```
```cpp
int ceiling(const Node* root, int x) {
    int best = -1;
    while (root) {
        if (root->key >= x) {
            best = root->key;
            root = root->left;
        } else {
            root = root->right;
        }
    }
    return best;
}
```
```cs
int Ceiling(Node? root, int x)
{
    int best = -1;
    while (root != null)
    {
        if (root.Key >= x)
        {
            best = root.Key;
            root = root.Left;
        }
        else root = root.Right;
    }
    return best;
}
```
It is the pattern "first place where it becomes true" from binary search, on a tree.

## No overlapping halts
medium | 10 | ordered map, intervals
part: Neighbours

Trading halts are booked one after the other. A halt goes from `start` up to, but not including, `end`. Write a class with `book(start, end)`: if the halt overlaps no earlier one, store it and return true, otherwise return false. Use the ready sorted structure of your language, and look only at the neighbours.

```py starter
class Halts:
    def book(self, start, end):
        return True
```
```py tests
h = Halts()
[h.book(10, 20), h.book(15, 25), h.book(20, 30), h.book(5, 10)] == [True, False, True, True]
[h.book(4, 6), h.book(29, 40), h.book(0, 100), h.book(12, 13)] == [False] * 4
[h.book(30, 31), h.book(0, 5), h.book(0, 5)] == [True, True, False]
big = Halts()
within(1.0, lambda: all([big.book(i * 7919 % 20011 * 10, i * 7919 % 20011 * 10 + 10) for i in range(20000)]))
big.book(5, 6) == False
```
```cpp starter
class Halts {
public:
    bool book(int start, int end) { return true; }
};
```
```cpp tests
Halts h;
h.book(10, 20)
!h.book(15, 25)
h.book(20, 30)
h.book(5, 10)
!h.book(4, 6)
!h.book(29, 40)
!h.book(0, 100)
!h.book(12, 13)
h.book(30, 31)
h.book(0, 5)
!h.book(0, 5)
Halts big;
bool all = true;
within(300, [&] { for (long long i = 0; i < 20000; ++i) { int s = static_cast<int>(i * 7919 % 20011 * 10); all = all && big.book(s, s + 10); } })
all
```
```cs starter
public class Halts
{
    public bool Book(int start, int end) => true;
}
```
```cs tests
var h = new Halts();
h.Book(10, 20)
!h.Book(15, 25)
h.Book(20, 30)
h.Book(5, 10)
!h.Book(4, 6)
!h.Book(29, 40)
!h.Book(0, 100)
!h.Book(12, 13)
h.Book(30, 31)
h.Book(0, 5)
!h.Book(0, 5)
```

### Question
All stored halts are free of overlaps. Which of them can touch the new one?

### Logic
1. Keep the halts sorted by start.
2. The one before: the last one with a start `<= start`. It must end at or before the new start.
3. The one after: the first one with a larger start. It must begin at or after the new end.
4. All others are further away. If both are fine, insert.

### Code
```py
from bisect import bisect_right

class Halts:
    def __init__(self):
        self.starts, self.ends = [], []

    def book(self, start, end):
        i = bisect_right(self.starts, start)
        if i > 0 and self.ends[i - 1] > start:
            return False
        if i < len(self.starts) and self.starts[i] < end:
            return False
        self.starts.insert(i, start)
        self.ends.insert(i, end)
        return True
```
```cpp
#include <iterator>
#include <map>

class Halts {
    std::map<int, int> halts;    // start -> end

public:
    bool book(int start, int end) {
        auto after = halts.upper_bound(start);
        if (after != halts.end() && after->first < end) return false;
        if (after != halts.begin() && std::prev(after)->second > start) return false;
        halts.emplace_hint(after, start, end);
        return true;
    }
};
```
```cs
public class Halts
{
    private readonly SortedSet<(int start, int end)> halts = [];

    public bool Book(int start, int end)
    {
        var before = halts.GetViewBetween((int.MinValue, 0), (start, int.MaxValue));
        if (before.Count > 0 && before.Max.end > start) return false;
        var after = halts.GetViewBetween((start, int.MaxValue), (int.MaxValue, 0));
        if (after.Count > 0 && after.Min.start < end) return false;
        return halts.Add((start, end));
    }
}
```
In C#, `Count` on a view counts all its elements, O(n). For large sets use `Max` and `Min` directly: for an empty view they return the default value, so you need another way to notice "nothing there", for example an end of 0 that never appears.

## Remove the best price
medium | 9 | search trees
part: Removing a node

Write `pop_smallest(root)`: remove the smallest key from a search tree that is not empty. Return the new root, which can be empty. In Python return the pair `(key, new root)`. In C++ and C# only the new root is returned. Do not copy keys, only change arrows.

```py given
class Node:
    def __init__(self, key, left=None, right=None):
        self.key, self.left, self.right = key, left, right

def keys(node):
    return keys(node.left) + [node.key] + keys(node.right) if node else []
```
```py starter
def pop_smallest(root):
    return root.key, None
```
```py tests
root = Node(100, Node(98, Node(95, None, Node(97)), Node(99)), Node(103))
key, root = pop_smallest(root)
(key, keys(root)) == (95, [97, 98, 99, 100, 103])
key, root = pop_smallest(root)
(key, keys(root)) == (97, [98, 99, 100, 103])
only = Node(5, None, Node(8, Node(7)))
key, rest = pop_smallest(only)
(key, rest.key, keys(rest)) == (5, 8, [7, 8])
pop_smallest(Node(1)) == (1, None)
```
```cpp given
#include <vector>

struct Node {
    int key;
    Node* left = nullptr;
    Node* right = nullptr;
};

std::vector<int> keys(const Node* n) {
    if (!n) return {};
    std::vector<int> out = keys(n->left), right = keys(n->right);
    out.push_back(n->key);
    out.insert(out.end(), right.begin(), right.end());
    return out;
}
```
```cpp starter
Node* pop_smallest(Node* root) {
    return root;
}
```
```cpp tests
Node n97{97}, n95{95, nullptr, &n97}, n99{99}, n98{98, &n95, &n99}, n103{103}, n100{100, &n98, &n103};
Node* root = pop_smallest(&n100);
keys(root) == {97, 98, 99, 100, 103}
root = pop_smallest(root);
keys(root) == {98, 99, 100, 103}
Node n7{7}, n8{8, &n7}, n5{5, nullptr, &n8}, one{1};
pop_smallest(&n5) == &n8
keys(&n8) == {7, 8}
pop_smallest(&one) == nullptr
```
```cs given
List<int> Keys(Node? n) => n == null ? [] : [.. Keys(n.Left), n.Key, .. Keys(n.Right)];

public class Node(int key, Node? left = null, Node? right = null)
{
    public int Key = key;
    public Node? Left = left, Right = right;
}
```
```cs starter
Node? PopSmallest(Node root)
{
    return root;
}
```
```cs tests
Node? root = new Node(100, new Node(98, new Node(95, null, new Node(97)), new Node(99)), new Node(103));
root = PopSmallest(root!);
Keys(root) == [97, 98, 99, 100, 103]
root = PopSmallest(root!);
Keys(root) == [98, 99, 100, 103]
var only = new Node(5, null, new Node(8, new Node(7)));
Node? rest = PopSmallest(only);
rest?.Key == 8
Keys(rest) == [7, 8]
PopSmallest(new Node(1)) == null
```

### Question
Where is the smallest key? Can this node have a left child, and can it have a right one?

### Logic
1. Go to the left as long as possible.
2. The node there has no left child, but maybe a right side.
3. This right side takes its place. If the node was the root, the right side is the new root.

### Code
```py
def pop_smallest(root):
    if root.left is None:
        return root.key, root.right
    key, root.left = pop_smallest(root.left)
    return key, root
```
```cpp
Node* pop_smallest(Node* root) {
    if (!root->left) return root->right;
    root->left = pop_smallest(root->left);
    return root;
}
```
```cs
Node? PopSmallest(Node root)
{
    if (root.Left == null) return root.Right;
    root.Left = PopSmallest(root.Left);
    return root;
}
```
The recursion hides all special cases: each call returns the new top of its part, and the caller hangs it in.

## The successor
easy | 3 | search trees
kind: choice
part: Removing a node

A node with two children is removed. The lesson puts the next larger key into its place. Which other key would do as well?

```choices
- The key of the left child | Keys that are larger than it can be on the left side, to its right.
- The key of the right child | Smaller keys can be to its left, and they would then be on the wrong side.
+ The next smaller key | It is the rightmost one on the left side. All others on the left are smaller than it, all on the right are larger.
- The key of any leaf | It must lie exactly between the two sides.
```

### Question
Which keys lie between "everything on the left" and "everything on the right"?

### Logic
1. The new key must be larger than all others on the left and smaller than all others on the right.
2. Only two keys can do this: the largest on the left and the smallest on the right.

### Code
In sorted order these are the two direct neighbours of the removed key.

## The slow afternoon
medium | 4 | search trees, balance
kind: choice
part: When the tree becomes a list

A colleague has written a simple search tree for order ids. In the test with random ids it was fast. In production the ids are 1, 2, 3 and so on. After 100,000 orders each insert takes a millisecond. What is the best repair?

```choices
- Use a faster language | A factor of 50 at most, and it only moves the problem to later in the day.
- Delete old ids more often | It hides the reason, and the tree is still a list.
+ Use the balanced tree of the library | It repairs itself with rotations. For ids alone, a hash table is even better.
- Sort the ids before inserting | They are sorted. That is the problem.
```

### Question
What does the tree look like when each new key is larger than all others?

### Logic
1. Each key goes to the right of the last one. The tree is a list with 100,000 levels.
2. The shape must not depend on the order of the input.

### Code
Test data in random order hides this mistake. Always test with sorted data as well, and with data in falling order.

## Turn to the right
medium | 7 | search trees, rotation
part: When the tree becomes a list

Write `rotate_right(root)`: the left child of the root moves up and becomes the new root, the old root becomes its right child. The order of all keys must stay the same. Return the new root. The left child exists.

```py given
class Node:
    def __init__(self, key, left=None, right=None):
        self.key, self.left, self.right = key, left, right

def shape(node):
    return (node.key, shape(node.left), shape(node.right)) if node else None
```
```py starter
def rotate_right(root):
    return root
```
```py tests
root = Node(50, Node(30, Node(20), Node(40)), Node(70))
shape(rotate_right(root)) == (30, (20, None, None), (50, (40, None, None), (70, None, None)))
shape(rotate_right(Node(2, Node(1)))) == (1, None, (2, None, None))
chain = Node(3, Node(2, Node(1)))
shape(rotate_right(chain)) == (2, (1, None, None), (3, None, None))
```
```cpp given
#include <string>

struct Node {
    int key;
    Node* left = nullptr;
    Node* right = nullptr;
};

std::string shape(const Node* n) {
    return n ? "(" + shape(n->left) + std::to_string(n->key) + shape(n->right) + ")" : "";
}
```
```cpp starter
Node* rotate_right(Node* root) {
    return root;
}
```
```cpp tests
Node n20{20}, n40{40}, n70{70}, n30{30, &n20, &n40}, n50{50, &n30, &n70};
shape(&n50) == "(((20)30(40))50(70))"
Node* top = rotate_right(&n50);
top == &n30
shape(top) == "((20)30((40)50(70)))"
Node n1{1}, n2{2, &n1};
shape(rotate_right(&n2)) == "(1(2))"
Node a{1}, b{2, &a}, c{3, &b};
shape(rotate_right(&c)) == "((1)2(3))"
```
```cs given
string Shape(Node? n) => n == null ? "" : $"({Shape(n.Left)}{n.Key}{Shape(n.Right)})";

public class Node(int key, Node? left = null, Node? right = null)
{
    public int Key = key;
    public Node? Left = left, Right = right;
}
```
```cs starter
Node RotateRight(Node root)
{
    return root;
}
```
```cs tests
Shape(RotateRight(new Node(50, new Node(30, new Node(20), new Node(40)), new Node(70)))) == "((20)30((40)50(70)))"
Shape(RotateRight(new Node(2, new Node(1)))) == "(1(2))"
Shape(RotateRight(new Node(3, new Node(2, new Node(1))))) == "((1)2(3))"
```

### Question
The left child gets a new right child, the old root. What happens to the right child it had before? Between which two keys does it lie?

### Logic
1. Call the left child `top`. Its old right side is larger than `top` and smaller than the root.
2. So it fits as the new **left** side of the root, whose left place has just become free.
3. Then the root becomes the right child of `top`. Return `top`.

### Code
```py
def rotate_right(root):
    top = root.left
    root.left = top.right
    top.right = root
    return top
```
```cpp
Node* rotate_right(Node* root) {
    Node* top = root->left;
    root->left = top->right;
    top->right = root;
    return top;
}
```
```cs
Node RotateRight(Node root)
{
    Node top = root.Left!;
    root.Left = top.Right;
    top.Right = root;
    return top;
}
```
Three lines, and the last test shows what they are good for: a chain of three becomes a balanced tree.

## The k-th best price
medium | 8 | search trees, order statistics
part: Which one is number k

Each node knows the `size` of its part of the tree, itself included. Write `kth(root, k)`: the k-th smallest key, where `k = 1` is the smallest one. `k` is always valid. Do not visit all nodes, only one path from the top to the bottom.

```py given
class Node:
    visits = 0
    def __init__(self, key, left=None, right=None):
        self._key, self.left, self.right = key, left, right
        self.size = 1 + (left.size if left else 0) + (right.size if right else 0)
    @property
    def key(self):
        Node.visits += 1
        return self._key

def balanced(lo, hi):
    if lo > hi:
        return None
    mid = (lo + hi) // 2
    return Node(mid, balanced(lo, mid - 1), balanced(mid + 1, hi))
```
```py starter
def kth(root, k):
    return root.key
```
```py tests
root = balanced(1, 10)
[kth(root, k) for k in range(1, 11)] == list(range(1, 11))
kth(Node(7), 1) == 7
kth(Node(7, None, Node(9)), 2) == 9
big = balanced(1, 20000)
Node.visits = 0
kth(big, 15000) == 15000
Node.visits <= 20  # one path, not the whole tree
```
```cpp given
struct Node {
    int key;
    const Node* left = nullptr;
    const Node* right = nullptr;
    int size = 1;
};

Node* balanced(int lo, int hi) {
    if (lo > hi) return nullptr;
    int mid = (lo + hi) / 2;
    return new Node{mid, balanced(lo, mid - 1), balanced(mid + 1, hi), hi - lo + 1};
}
```
```cpp starter
int kth(const Node* root, int k) {
    return root->key;
}
```
```cpp tests
Node* root = balanced(1, 10);
std::vector<int> all;
for (int k = 1; k <= 10; ++k) { all.push_back(kth(root, k)); }
all == {1, 2, 3, 4, 5, 6, 7, 8, 9, 10}
Node seven{7};
kth(&seven, 1) == 7
Node* big = balanced(1, 100000);
bool good = true;
within(100, [&] { for (int k = 1; k <= 100000; k += 10) good = good && kth(big, k) == k; })
good
```
```cs given
Node? Balanced(int lo, int hi)
{
    if (lo > hi) return null;
    int mid = (lo + hi) / 2;
    return new Node(mid, Balanced(lo, mid - 1), Balanced(mid + 1, hi), hi - lo + 1);
}

public record Node(int Key, Node? Left = null, Node? Right = null, int Size = 1);
```
```cs starter
int Kth(Node root, int k)
{
    return root.Key;
}
```
```cs tests
Node root = Balanced(1, 10)!;
Enumerable.Range(1, 10).Select(k => Kth(root, k)).ToArray() == [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]
Kth(new Node(7), 1) == 7
Node big = Balanced(1, 20_000)!;
Within(300, () => { for (int k = 1; k <= 20_000; k += 10) Kth(big, k); })
Kth(big, 15_000) == 15_000
```

### Question
How many keys are smaller than the root? What does this tell you about the place of the root itself?

### Logic
1. The left side has `s` nodes, 0 if it is empty. So the root is number `s + 1`.
2. If `k` is `s + 1`: found.
3. If `k` is smaller, go left with the same `k`.
4. If it is larger, go right and look there for number `k - s - 1`, because you leave so many behind.

### Code
```py
def kth(root, k):
    while True:
        before = root.left.size if root.left else 0
        if k == before + 1:
            return root.key
        if k <= before:
            root = root.left
        else:
            k -= before + 1
            root = root.right
```
```cpp
int kth(const Node* root, int k) {
    while (true) {
        int before = root->left ? root->left->size : 0;
        if (k == before + 1) return root->key;
        if (k <= before) {
            root = root->left;
        } else {
            k -= before + 1;
            root = root->right;
        }
    }
}
```
```cs
int Kth(Node root, int k)
{
    while (true)
    {
        int before = root.Left?.Size ?? 0;
        if (k == before + 1) return root.Key;
        if (k <= before) root = root.Left!;
        else
        {
            k -= before + 1;
            root = root.Right!;
        }
    }
}
```
`std::map` and `SortedSet` do not store the sizes, so they cannot do this. If the keys are small whole numbers, a Fenwick tree does the same job and is shorter. It comes later in this course.

## Rank of a spread
easy | 3 | order statistics
kind: choice
part: Which one is number k

You keep all spreads of the day in a tree with sizes. `smaller_than(root, 0.04)` returns 9,700, and the tree has 10,000 entries. What do you know?

```choices
- 0.04 is in the tree | The function counts the smaller ones, whether 0.04 is there or not.
- The average spread is below 0.04 | A few very wide spreads can lift the average above it.
+ 97 percent of the spreads are smaller than 0.04 | 9,700 of 10,000.
- 300 spreads are larger than 0.04 | Some of the 300 can be exactly 0.04.
```

### Question
Which three groups are there compared with 0.04?

### Logic
1. Smaller: 9,700. Equal or larger: together 300.
2. How many are equal is not known.

### Code
Two calls give the exact number of equal ones: `smaller_than(x + one tick) - smaller_than(x)`.
