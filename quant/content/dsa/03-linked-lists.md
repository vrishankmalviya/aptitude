---
title: Linked lists
about: Chains of nodes, removing an order at once, and when an array is still better
minutes: 30
---
An exchange keeps the orders of one price in a queue. Orders come in at the end, are filled at the front, and are cancelled anywhere in the middle, thousands of times per second. In an array, each cancel moves everything behind it. A linked list removes any order in a few steps, and this module builds one.

| Word | In plain words |
|---|---|
| node | A small object with a value and the address of the next node |
| head, tail | The first and the last node |
| pointer, reference | A variable that says where an object is, not what is in it |

## A chain of nodes

```py run
class Node:
    def __init__(self, value, next=None):
        self.value = value
        self.next = next

c = Node(103)
b = Node(102, c)
a = Node(101, b)

node = a
while node:
    print(node.value, end=" -> ")
    node = node.next
print("end")

new = Node(999)
new.next = b.next
b.next = new
print(a.next.next.value, a.next.next.next.value)
```
```out
101 -> 102 -> 103 -> end
999 103
```

- `a.next` is not a copy of `b`. It is the same object under another name.
- The last node has `next = None`. In C++ it is `nullptr`, in C# `null`.
- Putting a node behind `b` takes two steps, no matter how long the chain is. The order of the two is important: first the new node looks at the rest, then `b` looks at the new node. The other way round, the rest is lost.
- There is no `a[5]`. To reach the sixth node you walk through five others: O(n).

## The guard at the front

Removing a node means: the one before it skips it. The first node has nobody before it, so it needs a special case. A **guard** node in front of the list takes this away:

```py run
class Node:
    def __init__(self, value, next=None):
        self.value, self.next = value, next

def without(head, value):
    guard = Node(None, head)
    before = guard
    while before.next:
        if before.next.value == value:
            before.next = before.next.next
        else:
            before = before.next
    return guard.next

node = without(Node(7, Node(7, Node(5, Node(7)))), 7)
print(node.value, node.next)
```
```out
5 None
```

`before` only moves on when nothing was removed, because the new neighbour could be a 7 as well. The result is `guard.next`, not `head`: the old head may be gone.

## Turn the arrows

To reverse a chain, each node has to look at the one before it. Three names are enough:

```py run
class Node:
    def __init__(self, value, next=None):
        self.value, self.next = value, next

def reverse(head):
    done = None
    while head:
        rest = head.next      # remember the rest
        head.next = done      # turn the arrow
        done = head           # this node is done
        head = rest           # go on with the rest
    return done

node = reverse(Node(1, Node(2, Node(3))))
while node:
    print(node.value, end=" ")
    node = node.next
```
```out
3 2 1
```

Learn these four lines by heart, and draw them once on paper. Interviewers ask for them in many variations, and nearly all mistakes come from doing the second line before the first.

## Slow and fast

Two pointers start together. One goes one step at a time, the other one two. When the fast one is at the end, the slow one is in the middle. And if the chain bites its own tail, the fast one never finds an end, but meets the slow one inside the circle:

```py run
class Node:
    def __init__(self, value, next=None):
        self.value, self.next = value, next

def has_circle(head):
    slow = fast = head
    while fast and fast.next:
        slow, fast = slow.next, fast.next.next
        if slow is fast:
            return True
    return False

c = Node(3)
a = Node(1, Node(2, c))
print(has_circle(a))
c.next = a.next
print(has_circle(a))
```
```out
False
True
```

Inside the circle the distance between the two shrinks by one with each round, so they must meet. This needs O(1) memory. A set of visited nodes works as well, with O(n) memory.

## Two directions, and a way in

With `prev` and `next` in each node, a node can take itself out: its two neighbours get connected. Together with a dictionary from id to node this is the queue of a price level: find the order in O(1), remove it in O(1).

```py run
class Node:
    def __init__(self, id):
        self.id, self.prev, self.next = id, self, self

guard = Node(None)
where = {}

def add(id):
    node = Node(id)
    node.prev, node.next = guard.prev, guard
    guard.prev.next = node
    guard.prev = node
    where[id] = node

def cancel(id):
    node = where.pop(id)
    node.prev.next = node.next
    node.next.prev = node.prev

for id in ["A", "B", "C"]:
    add(id)
cancel("B")
print(guard.next.id, guard.next.next.id, guard.prev.id)
```
```out
A C C
```

Here the guard sits between the end and the start, and the list is a ring. `guard.next` is the front, `guard.prev` the back. An empty list is a guard that looks at itself, and no line needs an `if`.

## When a list is worth it

| | Array | Linked list |
|---|---|---|
| element number i | O(1) | O(n) |
| remove a known element in the middle | O(n) | O(1) |
| read everything | very fast, neighbours in memory | slow, every step can be a jump in memory |
| memory per element | the value | the value, two addresses, and the overhead of an object |

A jump to memory that is not in the cache costs about 100 nanoseconds. In this time a processor adds up hundreds of neighbours in an array. So an array wins for reading, and even for inserting into short lists.

Ready versions: `std::list` in C++ and `LinkedList<T>` in C#. In Python, `collections.OrderedDict` has one inside. Fast systems put `prev` and `next` directly into the order object and take the objects from a pool, so no memory is requested while trading.

# Practice

## List or array
easy | 4 | linked lists
kind: match
part: When a list is worth it
labels: linked list | array

Which one fits better?

```pairs
The prices of a day, read from start to end for many statistics => array | Neighbours in memory are read many times faster.
Orders of one price, cancelled anywhere at any time, each found through its id => linked list | Taking out a known node costs a few steps.
The value of 10:30, one value per minute => array | The place is a calculation. A chain has no index.
A list of the least recently used entries, each use moves an entry to the front => linked list | Moving a known node costs O(1).
Twenty levels that are inserted in order => array | For so few elements, moving them is faster than walking through a chain.
```

### Question
Is the main work reading in order, reaching a number, or taking known elements out of the middle?

### Logic
1. Reading everything or by number: array.
2. Taking out or moving an element that you already have in your hand: linked list.

### Code
The words "that you already have in your hand" matter. If you have to search for the node first, the O(1) of the list is gone.

## Two names, one node
easy | 4 | references
kind: trace
part: A chain of nodes

What does this print?

```py trace
class Node:
    def __init__(self, value, next=None):
        self.value, self.next = value, next

a = Node(1, Node(2, Node(3)))
b = a.next
b.value = 20
a.next = b.next
print(a.next.value)
print(b.value, b.next.value)
```
```out
3
20 3
```

### Question
After `a.next = b.next`, who still knows the node with the 20?

### Logic
1. `b` is the second node. Its value becomes 20.
2. The first node now skips it and looks at the 3.
3. `b` itself has not changed. It still holds 20 and still looks at the 3.

### Code
The skipped node lives as long as somebody has a name for it. In C++ nobody cleans it up: remember it before you skip it, then `delete` it.

## Hang in a new node
easy | 3 | linked lists
kind: choice
part: A chain of nodes

`b` is a node in the middle of a chain, `new` is a new node. Which lines put `new` directly behind `b`?

```choices
- `b.next = new`, then `new.next = b.next` | After the first line `b.next` is `new` itself. The node looks at itself, and the rest is lost.
+ `new.next = b.next`, then `b.next = new` | First the new node takes hold of the rest, then the arrow is bent.
- `new.next = b`, then `b.next = new` | Now the two look at each other, a circle.
- `b = new`, then `new.next = b.next` | This only gives the name `b` to the new node. The chain does not change.
```

### Question
Which arrow is overwritten, and who needs its old value before?

### Logic
1. `b.next` will be overwritten. Its old value is the only way to the rest.
2. So it has to be stored in `new.next` first.

### Code
If you are not sure about the order, use one more name: `rest = b.next`, then both arrows. Nobody in an interview minds an extra variable.

## Into the right place
medium | 8 | linked lists, guard
part: The guard at the front

A chain holds prices in rising order. Write `insert(head, price)`: put a new node into the right place and return the head of the chain. Equal prices: the new one goes behind the old ones. The chain can be empty.

```py given
class Node:
    def __init__(self, value, next=None):
        self.value, self.next = value, next

def chain(values):
    head = None
    for v in reversed(values):
        head = Node(v, head)
    return head

def values(head):
    out = []
    while head:
        out.append(head.value)
        head = head.next
    return out
```
```py starter
def insert(head, price):
    return head
```
```py tests
values(insert(chain([10, 20, 40]), 30)) == [10, 20, 30, 40]
values(insert(chain([10, 20]), 5)) == [5, 10, 20]
values(insert(chain([10, 20]), 50)) == [10, 20, 50]
values(insert(None, 7)) == [7]
old = chain([10, 10, 20])
insert(old, 10).next.next is old.next.next  # behind the equal ones
values(old) == [10, 10, 10, 20]
```
```cpp given
#include <vector>

struct Node {
    int value;
    Node* next = nullptr;
};

Node* chain(const std::vector<int>& values) {
    Node* head = nullptr;
    for (size_t i = values.size(); i-- > 0;) head = new Node{values[i], head};
    return head;
}

std::vector<int> values(const Node* head) {
    std::vector<int> out;
    for (; head; head = head->next) out.push_back(head->value);
    return out;
}
```
```cpp starter
Node* insert(Node* head, int price) {
    return head;
}
```
```cpp tests
values(insert(chain({10, 20, 40}), 30)) == {10, 20, 30, 40}
values(insert(chain({10, 20}), 5)) == {5, 10, 20}
values(insert(chain({10, 20}), 50)) == {10, 20, 50}
values(insert(nullptr, 7)) == {7}
Node* old = chain({10, 10, 20});
Node* second = old->next;
insert(old, 10) == old
old->next == second  // the new one is behind the equal ones
values(old) == {10, 10, 10, 20}
```
```cs given
Node? Chain(int[] values)
{
    Node? head = null;
    foreach (int v in Enumerable.Reverse(values)) head = new Node(v, head);
    return head;
}

List<int> Values(Node? head)
{
    var result = new List<int>();
    for (; head != null; head = head.Next) result.Add(head.Value);
    return result;
}

public class Node(int value, Node? next = null)
{
    public int Value = value;
    public Node? Next = next;
}
```
```cs starter
Node? Insert(Node? head, int price)
{
    return head;
}
```
```cs tests
Values(Insert(Chain([10, 20, 40]), 30)) == [10, 20, 30, 40]
Values(Insert(Chain([10, 20]), 5)) == [5, 10, 20]
Values(Insert(Chain([10, 20]), 50)) == [10, 20, 50]
Values(Insert(null, 7)) == [7]
Node old = Chain([10, 10, 20])!;
Node second = old.Next!;
ReferenceEquals(Insert(old, 10), old)
ReferenceEquals(old.Next, second)  // the new one is behind the equal ones
Values(old) == [10, 10, 10, 20]
```

### Question
Behind which node does the new one belong? What if this would be before the first node?

### Logic
1. Put a guard in front of the head. Now every place has a node before it.
2. Walk on while the next node exists and its price is not larger than the new one.
3. The new node looks at `before.next`, then `before` looks at the new node.
4. Return `guard.next`.

### Code
```py
def insert(head, price):
    guard = Node(None, head)
    before = guard
    while before.next and before.next.value <= price:
        before = before.next
    before.next = Node(price, before.next)
    return guard.next
```
```cpp
Node* insert(Node* head, int price) {
    Node** link = &head;
    while (*link && (*link)->value <= price) link = &(*link)->next;
    *link = new Node{price, *link};
    return head;
}
```
```cs
Node? Insert(Node? head, int price)
{
    var guard = new Node(0, head);
    Node before = guard;
    while (before.Next != null && before.Next.Value <= price) before = before.Next;
    before.Next = new Node(price, before.Next);
    return guard.Next;
}
```
The C++ version uses another trick: a pointer to the arrow itself. The arrow can be `head` or the `next` of any node, so no guard is needed.

## Why return the guard
easy | 3 | linked lists, guard
kind: choice
part: The guard at the front

`without(head, value)` from the lesson ends with `return guard.next`. A colleague writes `return head` instead. When does this go wrong?

```choices
- When the value is not in the chain at all | Then nothing changes, and the old head is still the head.
- When the chain is empty | Then both are nothing.
+ When the first node has to go | `head` still names the removed node, and the caller keeps a chain with the value in it.
- When the last node is removed | The head stays the same in this case.
```

### Question
Can the node that was the first one before not be the first one after?

### Logic
1. The guard always looks at the current first node, because removals bend its arrow.
2. `head` is only a name for the node that was first at the beginning.

### Code
The same mistake appears when a function changes a chain and the caller goes on with the old name: `head = without(head, 7)`, not only `without(head, 7)`.

## The order of two lines
easy | 5 | linked lists
kind: bug
part: Turn the arrows

This should reverse a chain. For 1, 2, 3 it returns only the 1. Click the wrong line, then fix it.

```py given
class Node:
    def __init__(self, value, next=None):
        self.value, self.next = value, next

def values(head):
    out = []
    while head:
        out.append(head.value)
        head = head.next
    return out
```
```py buggy
def reverse(head):
    done = None
    while head:
        head.next, rest = done, head.next
        done = head
        head = head.next  #!bug
    return done
```
```py tests
values(reverse(Node(1, Node(2, Node(3))))) == [3, 2, 1]
values(reverse(Node(1))) == [1]
reverse(None) == None
```

### Question
Where does `head.next` point to after the arrow was turned?

### Logic
1. The first line turns the arrow and remembers the rest in the same step. This is right.
2. In the last line `head.next` is already the turned arrow. For the first node it is `None`, so the loop ends.
3. The way forward is in `rest`.

### Code
```py
def reverse(head):
    done = None
    while head:
        head.next, rest = done, head.next
        done = head
        head = rest
    return done
```
Python calculates the whole right side before it assigns anything. In C++ and C# you need separate lines, and `rest = head->next` has to be the first one.

## Reverse in groups
hard | 15 | linked lists, reversal
part: Turn the arrows

Write `reverse_groups(head, k)`: reverse the first `k` nodes, then the next `k`, and so on. If fewer than `k` nodes are left at the end, they stay as they are. 1, 2, 3, 4, 5 with `k = 2` becomes 2, 1, 4, 3, 5. Move the nodes, do not copy the values. O(1) extra memory.

```py given
class Node:
    def __init__(self, value, next=None):
        self.value, self.next = value, next

def chain(values):
    head = None
    for v in reversed(values):
        head = Node(v, head)
    return head

def values(head):
    out = []
    while head:
        out.append(head.value)
        head = head.next
    return out
```
```py starter
def reverse_groups(head, k):
    return head
```
```py tests
values(reverse_groups(chain([1, 2, 3, 4, 5]), 2)) == [2, 1, 4, 3, 5]
values(reverse_groups(chain([1, 2, 3, 4, 5, 6]), 3)) == [3, 2, 1, 6, 5, 4]
values(reverse_groups(chain([1, 2, 3]), 4)) == [1, 2, 3]
values(reverse_groups(chain([1, 2, 3]), 1)) == [1, 2, 3]
values(reverse_groups(chain([1, 2, 3]), 3)) == [3, 2, 1]
reverse_groups(None, 2) == None
first = chain([1, 2])
second = first.next
reverse_groups(first, 2) is second  # the nodes themselves move
```
```cpp given
#include <vector>

struct Node {
    int value;
    Node* next = nullptr;
};

Node* chain(const std::vector<int>& values) {
    Node* head = nullptr;
    for (size_t i = values.size(); i-- > 0;) head = new Node{values[i], head};
    return head;
}

std::vector<int> values(const Node* head) {
    std::vector<int> out;
    for (; head; head = head->next) out.push_back(head->value);
    return out;
}
```
```cpp starter
Node* reverse_groups(Node* head, int k) {
    return head;
}
```
```cpp tests
values(reverse_groups(chain({1, 2, 3, 4, 5}), 2)) == {2, 1, 4, 3, 5}
values(reverse_groups(chain({1, 2, 3, 4, 5, 6}), 3)) == {3, 2, 1, 6, 5, 4}
values(reverse_groups(chain({1, 2, 3}), 4)) == {1, 2, 3}
values(reverse_groups(chain({1, 2, 3}), 1)) == {1, 2, 3}
values(reverse_groups(chain({1, 2, 3}), 3)) == {3, 2, 1}
reverse_groups(nullptr, 2) == nullptr
Node* first = chain({1, 2});
Node* second = first->next;
reverse_groups(first, 2) == second
```
```cs given
Node? Chain(int[] values)
{
    Node? head = null;
    foreach (int v in Enumerable.Reverse(values)) head = new Node(v, head);
    return head;
}

List<int> Values(Node? head)
{
    var result = new List<int>();
    for (; head != null; head = head.Next) result.Add(head.Value);
    return result;
}

public class Node(int value, Node? next = null)
{
    public int Value = value;
    public Node? Next = next;
}
```
```cs starter
Node? ReverseGroups(Node? head, int k)
{
    return head;
}
```
```cs tests
Values(ReverseGroups(Chain([1, 2, 3, 4, 5]), 2)) == [2, 1, 4, 3, 5]
Values(ReverseGroups(Chain([1, 2, 3, 4, 5, 6]), 3)) == [3, 2, 1, 6, 5, 4]
Values(ReverseGroups(Chain([1, 2, 3]), 4)) == [1, 2, 3]
Values(ReverseGroups(Chain([1, 2, 3]), 1)) == [1, 2, 3]
Values(ReverseGroups(Chain([1, 2, 3]), 3)) == [3, 2, 1]
ReverseGroups(null, 2) == null
Node first = Chain([1, 2])!;
Node second = first.Next!;
ReferenceEquals(ReverseGroups(first, 2), second)
```

### Question
You can reverse a whole chain. For one group, what comes before it, and what comes after it?

### Logic
1. A guard in front. `before` is the last node that is already in the right place.
2. Look ahead: are there `k` more nodes? If not, you are done.
3. Reverse exactly `k` nodes. Start with `done` = the node behind the group, not with nothing. Then the end of the group is connected already.
4. `before` looks at the new start of the group. The old start is now its end and becomes the new `before`.

### Code
```py
def reverse_groups(head, k):
    guard = before = Node(None, head)
    while True:
        end = before
        for _ in range(k):
            end = end.next
            if not end:
                return guard.next
        first, done, node = before.next, end.next, before.next
        for _ in range(k):
            node.next, done, node = done, node, node.next
        before.next = done
        before = first
```
```cpp
Node* reverse_groups(Node* head, int k) {
    Node guard{0, head};
    Node* before = &guard;
    while (true) {
        Node* end = before;
        for (int i = 0; i < k; ++i) {
            end = end->next;
            if (!end) return guard.next;
        }
        Node *first = before->next, *done = end->next, *node = first;
        for (int i = 0; i < k; ++i) {
            Node* rest = node->next;
            node->next = done;
            done = node;
            node = rest;
        }
        before->next = done;
        before = first;
    }
}
```
```cs
Node? ReverseGroups(Node? head, int k)
{
    var guard = new Node(0, head);
    Node before = guard;
    while (true)
    {
        Node? end = before;
        for (int i = 0; i < k; i++)
        {
            end = end!.Next;
            if (end == null) return guard.Next;
        }
        Node first = before.Next!;
        Node? done = end!.Next, node = first;
        for (int i = 0; i < k; i++)
        {
            Node? rest = node!.Next;
            node.Next = done;
            done = node;
            node = rest;
        }
        before.Next = done;
        before = first;
    }
}
```
Each node is visited twice: once while looking ahead and once while turning. So it is O(n). This is a well-known hard question, and it consists only of three patterns: guard, look ahead, turn the arrows.

## Counted from the end
medium | 7 | linked lists, two pointers
part: Slow and fast

Write `from_end(head, k)`: the value of the k-th node from the end, where `k = 1` is the last one. If the chain has fewer than `k` nodes, return -1. Go through the chain only once and do not store the nodes.

```py given
class Node:
    def __init__(self, value, next=None):
        self.value, self.next = value, next

def chain(values):
    head = None
    for v in reversed(values):
        head = Node(v, head)
    return head
```
```py starter
def from_end(head, k):
    return -1
```
```py tests
from_end(chain([5, 6, 7, 8]), 1) == 8
from_end(chain([5, 6, 7, 8]), 3) == 6
from_end(chain([5, 6, 7, 8]), 4) == 5
from_end(chain([5, 6, 7, 8]), 5) == -1
from_end(None, 1) == -1
```
```cpp given
#include <vector>

struct Node {
    int value;
    Node* next = nullptr;
};

Node* chain(const std::vector<int>& values) {
    Node* head = nullptr;
    for (size_t i = values.size(); i-- > 0;) head = new Node{values[i], head};
    return head;
}
```
```cpp starter
int from_end(const Node* head, int k) {
    return -1;
}
```
```cpp tests
from_end(chain({5, 6, 7, 8}), 1) == 8
from_end(chain({5, 6, 7, 8}), 3) == 6
from_end(chain({5, 6, 7, 8}), 4) == 5
from_end(chain({5, 6, 7, 8}), 5) == -1
from_end(nullptr, 1) == -1
```
```cs given
Node? Chain(int[] values)
{
    Node? head = null;
    foreach (int v in Enumerable.Reverse(values)) head = new Node(v, head);
    return head;
}

public class Node(int value, Node? next = null)
{
    public int Value = value;
    public Node? Next = next;
}
```
```cs starter
int FromEnd(Node? head, int k)
{
    return -1;
}
```
```cs tests
FromEnd(Chain([5, 6, 7, 8]), 1) == 8
FromEnd(Chain([5, 6, 7, 8]), 3) == 6
FromEnd(Chain([5, 6, 7, 8]), 4) == 5
FromEnd(Chain([5, 6, 7, 8]), 5) == -1
FromEnd(null, 1) == -1
```

### Question
If one pointer is `k` nodes ahead of another one, where is the second when the first falls off the end?

### Logic
1. Send the first pointer `k` steps ahead. If it runs out of nodes before that, return -1.
2. Then move both, one step at a time, until the first one is behind the last node.
3. The second one is now `k` nodes before the end.

### Code
```py
def from_end(head, k):
    ahead = head
    for _ in range(k):
        if not ahead:
            return -1
        ahead = ahead.next
    while ahead:
        head, ahead = head.next, ahead.next
    return head.value
```
```cpp
int from_end(const Node* head, int k) {
    const Node* ahead = head;
    for (int i = 0; i < k; ++i) {
        if (!ahead) return -1;
        ahead = ahead->next;
    }
    while (ahead) {
        head = head->next;
        ahead = ahead->next;
    }
    return head->value;
}
```
```cs
int FromEnd(Node? head, int k)
{
    Node? ahead = head;
    for (int i = 0; i < k; i++)
    {
        if (ahead == null) return -1;
        ahead = ahead.Next;
    }
    while (ahead != null)
    {
        head = head!.Next;
        ahead = ahead.Next;
    }
    return head!.Value;
}
```
Two pointers with a fixed distance, or with different speeds, replace knowing the length.

## Where the circle starts
medium | 10 | linked lists, two pointers
part: Slow and fast

Because of a bug, the last node of a chain can point back to an earlier one. Write `circle_start(head)`: return the node where the circle begins, or nothing if there is no circle. Use O(1) memory.

Here is a fact that helps: when slow and fast have met, start a second slow pointer at the head. Both go one step at a time, and they meet at the start of the circle.

```py given
class Node:
    def __init__(self, value, next=None):
        self.value, self.next = value, next

def looped(n, back):
    """n nodes with the values 0, 1, ... The last one points back to number back, or to nothing."""
    nodes = [Node(i) for i in range(n)]
    for a, b in zip(nodes, nodes[1:]):
        a.next = b
    if back is not None:
        nodes[-1].next = nodes[back]
    return nodes[0]
```
```py starter
def circle_start(head):
    return head
```
```py tests
circle_start(looped(5, 2)).value == 2
circle_start(looped(1, 0)).value == 0
circle_start(looped(9, 8)).value == 8
circle_start(looped(100, 0)).value == 0
circle_start(looped(4, None)) == None
circle_start(None) == None
[circle_start(looped(12, b)).value for b in range(12)] == list(range(12))
```
```cpp given
#include <vector>

struct Node {
    int value;
    Node* next = nullptr;
};

// n nodes with the values 0, 1, ... The last one points back to number back, or to nothing if back is -1
Node* looped(int n, int back) {
    std::vector<Node*> nodes;
    for (int i = 0; i < n; ++i) nodes.push_back(new Node{i});
    for (int i = 0; i + 1 < n; ++i) nodes[i]->next = nodes[i + 1];
    if (back >= 0) nodes.back()->next = nodes[back];
    return nodes[0];
}
```
```cpp starter
Node* circle_start(Node* head) {
    return head;
}
```
```cpp tests
circle_start(looped(5, 2))->value == 2
circle_start(looped(1, 0))->value == 0
circle_start(looped(9, 8))->value == 8
circle_start(looped(100, 0))->value == 0
circle_start(looped(4, -1)) == nullptr
circle_start(nullptr) == nullptr
circle_start(looped(12, 5))->value == 5
circle_start(looped(12, 1))->value == 1
```
```cs given
// n nodes with the values 0, 1, ... The last one points back to number back, or to nothing if back is -1
Node Looped(int n, int back)
{
    Node[] nodes = [.. Enumerable.Range(0, n).Select(i => new Node(i))];
    for (int i = 0; i + 1 < n; i++) nodes[i].Next = nodes[i + 1];
    if (back >= 0) nodes[^1].Next = nodes[back];
    return nodes[0];
}

public class Node(int value)
{
    public int Value = value;
    public Node? Next;
}
```
```cs starter
Node? CircleStart(Node? head)
{
    return head;
}
```
```cs tests
CircleStart(Looped(5, 2))?.Value == 2
CircleStart(Looped(1, 0))?.Value == 0
CircleStart(Looped(9, 8))?.Value == 8
CircleStart(Looped(100, 0))?.Value == 0
CircleStart(Looped(4, -1)) == null
CircleStart(null) == null
CircleStart(Looped(12, 5))?.Value == 5
CircleStart(Looped(12, 1))?.Value == 1
```

### Question
What is the end of the search if there is no circle? What do you do right after the two have met?

### Logic
1. Slow one step, fast two steps. If fast reaches the end, there is no circle.
2. When they meet, start a new pointer at the head. Move it and slow together, one step each, until they are the same node.
3. Why this works: say there are `a` steps to the circle. When they meet, fast has made twice as many steps as slow, so the number of steps of slow is a multiple of the length of the circle. After `a` more steps slow has made `a` plus whole rounds, so it stands at the start of the circle. The new pointer gets there with its `a` steps as well.

### Code
```py
def circle_start(head):
    slow = fast = head
    while fast and fast.next:
        slow, fast = slow.next, fast.next.next
        if slow is fast:
            while head is not slow:
                head, slow = head.next, slow.next
            return head
    return None
```
```cpp
Node* circle_start(Node* head) {
    Node *slow = head, *fast = head;
    while (fast && fast->next) {
        slow = slow->next;
        fast = fast->next->next;
        if (slow == fast) {
            while (head != slow) {
                head = head->next;
                slow = slow->next;
            }
            return head;
        }
    }
    return nullptr;
}
```
```cs
Node? CircleStart(Node? head)
{
    Node? slow = head, fast = head;
    while (fast?.Next != null)
    {
        slow = slow!.Next;
        fast = fast.Next.Next;
        if (slow == fast)
        {
            while (head != slow)
            {
                head = head!.Next;
                slow = slow!.Next;
            }
            return head;
        }
    }
    return null;
}
```
The same trick finds a number that comes twice in an array without extra memory, and the length of the cycle of a random number generator.

## The queue of a price level
hard | 15 | linked lists, order book
part: Two directions, and a way in

Write the queue of one price level. `add(id, size)` puts an order at the end. `cancel(id)` removes it and returns whether it was there. `fill(size)` takes shares from the front: it returns the list of `(id, shares)` that were filled, in order. An order that is only partly filled stays at the front. `total()` is the sum of all open shares. Everything except the length of a fill costs O(1).

```py starter
class Level:
    def __init__(self):
        pass

    def add(self, id, size):
        pass

    def cancel(self, id):
        return False

    def fill(self, size):
        return []

    def total(self):
        return 0
```
```py tests
q = Level()
for id, size in [("A", 100), ("B", 50), ("C", 70)]: q.add(id, size)
q.total() == 220
q.cancel("B") == True
q.cancel("B") == False
q.fill(120) == [("A", 100), ("C", 20)]
q.total() == 50
q.cancel("A") == False  # it is filled
q.add("D", 10)
q.fill(1000) == [("C", 50), ("D", 10)]
q.total() == 0
q.fill(5) == []
big = Level()
for i in range(30000): big.add(i, 1)
within(0.5, lambda: [big.cancel(i) for i in range(29999, 0, -1)])
big.fill(9) == [(0, 1)]
```
```cpp starter
#include <string>
#include <utility>
#include <vector>

class Level {
public:
    void add(const std::string& id, int size) {}
    bool cancel(const std::string& id) { return false; }
    std::vector<std::pair<std::string, int>> fill(int size) { return {}; }
    int total() const { return 0; }
};
```
```cpp tests
Level q;
q.add("A", 100); q.add("B", 50); q.add("C", 70);
q.total() == 220
q.cancel("B")
!q.cancel("B")
q.fill(120) == {{"A", 100}, {"C", 20}}
q.total() == 50
!q.cancel("A")
q.add("D", 10);
q.fill(1000) == {{"C", 50}, {"D", 10}}
q.total() == 0
q.fill(5).empty()
Level big;
for (int i = 0; i < 30000; ++i) { big.add(std::to_string(i), 1); }
within(200, [&] { for (int i = 29999; i > 0; --i) big.cancel(std::to_string(i)); })
big.fill(9) == {{"0", 1}}
```
```cs starter
public class Level
{
    public void Add(string id, int size) { }
    public bool Cancel(string id) => false;
    public List<(string, int)> Fill(int size) => [];
    public int Total() => 0;
}
```
```cs tests
var q = new Level();
q.Add("A", 100); q.Add("B", 50); q.Add("C", 70);
q.Total() == 220
q.Cancel("B")
!q.Cancel("B")
q.Fill(120) == [("A", 100), ("C", 20)]
q.Total() == 50
!q.Cancel("A")
q.Add("D", 10);
q.Fill(1000) == [("C", 50), ("D", 10)]
q.Total() == 0
q.Fill(5).Count == 0
var big = new Level();
for (int i = 0; i < 30000; i++) { big.Add(i.ToString(), 1); }
Within(500, () => { for (int i = 29999; i > 0; i--) big.Cancel(i.ToString()); })
big.Fill(9) == [("0", 1)]
```

### Question
Which two structures work together, and what do both have to know when an order is gone?

### Logic
1. A list in both directions keeps the order of arrival. A dictionary leads from the id to the node.
2. A counter for the total, changed by every add, cancel and fill.
3. `cancel`: look up the node, take it out of the list **and** the dictionary, reduce the total.
4. `fill`: as long as shares are wanted and the list is not empty, take the smaller of what is wanted and what the front has. If the front is empty after this, remove it from both structures.

### Code
```py
class Node:
    def __init__(self, id, size):
        self.id, self.size = id, size
        self.prev = self.next = self

class Level:
    def __init__(self):
        self.guard, self.where, self.open = Node(None, 0), {}, 0

    def add(self, id, size):
        node, last = Node(id, size), self.guard.prev
        node.prev, node.next = last, self.guard
        last.next = self.guard.prev = node
        self.where[id] = node
        self.open += size

    def cancel(self, id):
        node = self.where.pop(id, None)
        if node is None:
            return False
        node.prev.next, node.next.prev = node.next, node.prev
        self.open -= node.size
        return True

    def fill(self, size):
        fills = []
        while size > 0 and self.guard.next is not self.guard:
            node = self.guard.next
            shares = min(size, node.size)
            fills.append((node.id, shares))
            size -= shares
            node.size -= shares
            self.open -= shares
            if node.size == 0:
                self.cancel(node.id)
        return fills

    def total(self):
        return self.open
```
```cpp
#include <algorithm>
#include <list>
#include <string>
#include <unordered_map>
#include <utility>
#include <vector>

class Level {
    struct Order { std::string id; int size; };
    std::list<Order> queue;
    std::unordered_map<std::string, std::list<Order>::iterator> where;
    int open = 0;

public:
    void add(const std::string& id, int size) {
        queue.push_back({id, size});
        where[id] = std::prev(queue.end());
        open += size;
    }
    bool cancel(const std::string& id) {
        auto it = where.find(id);
        if (it == where.end()) return false;
        open -= it->second->size;
        queue.erase(it->second);
        where.erase(it);
        return true;
    }
    std::vector<std::pair<std::string, int>> fill(int size) {
        std::vector<std::pair<std::string, int>> fills;
        while (size > 0 && !queue.empty()) {
            Order& front = queue.front();
            int shares = std::min(size, front.size);
            fills.push_back({front.id, shares});
            size -= shares;
            front.size -= shares;
            open -= shares;
            if (front.size == 0) {
                where.erase(front.id);
                queue.pop_front();
            }
        }
        return fills;
    }
    int total() const { return open; }
};
```
```cs
public class Level
{
    private class Order(string id, int size)
    {
        public readonly string Id = id;
        public int Size = size;
    }

    private readonly LinkedList<Order> queue = new();
    private readonly Dictionary<string, LinkedListNode<Order>> where = [];
    private int open;

    public void Add(string id, int size)
    {
        where[id] = queue.AddLast(new Order(id, size));
        open += size;
    }

    public bool Cancel(string id)
    {
        if (!where.Remove(id, out var node)) return false;
        queue.Remove(node);
        open -= node.Value.Size;
        return true;
    }

    public List<(string, int)> Fill(int size)
    {
        var fills = new List<(string, int)>();
        while (size > 0 && queue.First is { } node)
        {
            Order front = node.Value;
            int shares = Math.Min(size, front.Size);
            fills.Add((front.Id, shares));
            size -= shares;
            front.Size -= shares;
            open -= shares;
            if (front.Size == 0) Cancel(front.Id);
        }
        return fills;
    }

    public int Total() => open;
}
```
In C++, the iterators of `std::list` stay valid while other elements come and go. The iterators of a `std::vector` do not. This is why the dictionary may store them.

## The half removed node
medium | 5 | linked lists
kind: bug
part: Two directions, and a way in

A ring with a guard. After some removals, walking backwards shows orders that are long gone. Click the wrong line, then fix it.

```py given
class Node:
    def __init__(self, id):
        self.id, self.prev, self.next = id, self, self

def ring(ids):
    guard = Node(None)
    for id in ids:
        node = Node(id)
        node.prev, node.next = guard.prev, guard
        guard.prev.next = node
        guard.prev = node
    return guard

def ids(guard, way):
    out, node = [], getattr(guard, way)
    while node is not guard and len(out) < 9:
        out.append(node.id)
        node = getattr(node, way)
    return out
```
```py buggy
def remove(node):
    before = node.prev
    after = node.next
    before.next = after
    node.prev = after  #!bug
```
```py tests
g = ring("ABC")
_ = remove(g.next.next)
ids(g, "next") == ["A", "C"]
ids(g, "prev") == ["C", "A"]
_ = remove(g.next)
_ = remove(g.next)
ids(g, "prev") == []
```

### Question
Two arrows point at the node that leaves. Which ones?

### Logic
1. `before.next` and `after.prev` point at it. Both must be bent.
2. The last line changes an arrow of the node that leaves. That helps nobody.

### Code
```py
def remove(node):
    before = node.prev
    after = node.next
    before.next = after
    after.prev = before
```
A good test for such code walks through the list in both directions and compares. One direction alone would have passed here.

## Slower than expected
medium | 4 | memory, cache
kind: choice
part: When a list is worth it

Adding up one million sizes takes 0.4 milliseconds with a `std::vector<int>` and 30 milliseconds with a `std::list<int>`. Both do one million additions. Where does the time go?

```choices
- The list copies each element before the addition | Neither of them copies elements to a new place.
- The list has to search each element from the start | The loop follows the arrows. It never starts again.
+ Nearly every step waits for memory | The nodes are spread over the memory. The array brings 16 numbers with each load.
- The compiler cannot add numbers in a list | It can. It only cannot do several at once.
```

### Question
What does the processor have to do before it knows the address of the next number?

### Logic
1. In an array the next address is known, and the data is loaded already.
2. In a list the next address is inside the node. Only when it has arrived can the next load begin.

### Code
O(n) and O(n) can differ by a factor of 50. The O notation says how the time grows, not how long it takes. In interviews for trading systems, mention both.
