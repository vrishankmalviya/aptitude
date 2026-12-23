---
title: References, pointers and lifetime
about: Who owns a value, who only looks at it, and what happens when it is gone
minutes: 35
---
In Python every name points to an object, and nobody asks when the object dies. In C++ you decide both. Most serious C++ bugs come from this one topic, so take your time here.

## A copy, unless you say otherwise

```cpp run
#include <iostream>

struct Position { int qty = 0; double cash = 0; };

void by_value(Position p)      { p.qty += 100; }   // changes its own copy
void by_reference(Position& p) { p.qty += 100; }   // changes yours

int main() {
    Position pos;
    by_value(pos);
    std::cout << pos.qty << "\n";
    by_reference(pos);
    std::cout << pos.qty << "\n";
}
```
```out
0
100
```

A reference, written with `&`, is a second name for an existing object. It must be bound when it is created and can never point to something else later.

| Parameter | It says |
|---|---|
| `int qty`, `double px` | small value, just copy it |
| `const Order& o` | I only look, and I do not want to copy |
| `Order& o` | I will change yours |
| `const Order* o` | there may be no order at all |
| `Order o` | I need a copy of my own |

## Loops copy too

`for (auto o : orders)` copies every order, and changes to `o` are lost. Write `const auto&` to look and `auto&` to change:

```cpp run
#include <iostream>
#include <string>
#include <vector>

struct Order { std::string symbol; int qty; };

int main() {
    std::vector<Order> orders{{"AAPL", 100}, {"MSFT", 50}};
    for (auto o : orders)  o.qty = 0;       // changes copies
    std::cout << orders[0].qty << "\n";
    for (auto& o : orders) o.qty *= 2;      // changes the orders
    std::cout << orders[0].qty << "\n";
}
```
```out
100
200
```

## Pointers

A pointer holds the address of an object. `&x` takes an address, `*p` goes there, and `p->qty` is short for `(*p).qty`. Unlike a reference, a pointer can be `nullptr`, "points to nothing", and can be changed to point elsewhere.

```cpp run
#include <iostream>
#include <string_view>
#include <vector>

struct Quote { std::string_view symbol; double bid, ask; };

const Quote* find(const std::vector<Quote>& quotes, std::string_view symbol) {
    for (const Quote& q : quotes)
        if (q.symbol == symbol) return &q;
    return nullptr;
}

int main() {
    const std::vector<Quote> quotes{{"AAPL", 190.1, 190.2}, {"MSFT", 411.9, 412.0}};
    if (const Quote* q = find(quotes, "MSFT")) std::cout << q->bid << "\n";
    if (!find(quotes, "XOM")) std::cout << "no quote\n";
}
```
```out
411.9
no quote
```

Going through a null pointer is undefined behaviour. This page stops the program. On a server you usually get a crash, "segmentation fault".

`const` can stand in two places. `const Quote* p` may not change the quote. `Quote* const p` may not point elsewhere. Read it from right to left.

## Arrays, steps and span

Adding 1 to a pointer moves it by one **element**, not by one byte. A plain array turns into a pointer to its first element when you pass it, and its length is lost. That is why `std::span` exists: a pointer and a length in one small object. It works for arrays, vectors and parts of them, and copies nothing.

```cpp run
#include <iostream>
#include <span>
#include <vector>

double average(std::span<const double> x) {
    double sum = 0;
    for (double v : x) sum += v;
    return x.empty() ? 0 : sum / x.size();
}

int main() {
    std::vector<double> prices{190, 191, 192, 200};
    const double* p = prices.data();
    std::cout << *p << " " << *(p + 2) << "\n";
    std::cout << average(prices) << " " << average(std::span(prices).first(3)) << "\n";
}
```
```out
190 192
193.25 191
```

## Nobody keeps the object alive

A reference or a pointer does not own anything. If the object goes away first, it **dangles**. Three ways this happens all the time:

- A function returns a reference to its own local variable. The compiler warns.
- A `std::string_view` points into a temporary string that is gone at the end of the line.
- A vector grows. It moves its elements to a larger block, and every reference, pointer and iterator into the old block is dead.

```cpp run fails
#include <iostream>
#include <vector>

int main() {
    std::vector<int> qtys{100};
    int& first = qtys[0];
    qtys.push_back(200);        // no room left: everything moves
    first = 999;                // writes into the old block
    std::cout << qtys[0] << "\n";
}
```
```out
100
Use after free: something wrote to memory that had already been deleted.
```

The runtime on this page fills freed memory with a pattern and checks it later, so you get a message. A normal program prints 100, and the 999 lands in memory that may belong to somebody else by now. Real teams use the AddressSanitizer for this, `-fsanitize=address`.

> "When do you use a pointer and when a reference?" Reference if there is always an object, pointer if there may be none or if it must point elsewhere later. Then talk about ownership: neither of them owns anything.

# Practice

## Copies and references
easy | 5 | references, copies
kind: trace

What does this program print?

```cpp trace
#include <iostream>
#include <vector>

int touch(int a, int& b) { a += 10; b += 10; return a; }

int main() {
    int x = 1, y = 2;
    int& r = y;
    const int z = touch(x, y);
    r += 1;
    std::cout << x << " " << y << " " << z << "\n";
    std::vector<int> v{1, 2, 3};
    for (auto e : v) e *= 2;
    for (auto& e : v) e += 1;
    std::cout << v[0] << v[1] << v[2] << "\n";
}
```
```out
1 13 11
234
```

### Question
Keep a table with the values of `x`, `y`, `z`. Remember that `r` is another name for `y`.

### Logic
1. `touch` gets a copy of `x` and `y` itself. Inside, `a` becomes 11 and `y` becomes 12. It returns 11.
2. `r += 1` changes `y` to 13.
3. The first loop changes copies, so the vector stays 1 2 3.
4. The second loop changes the elements: 2 3 4.

### Code
```cpp
#include <iostream>

int main() {
    std::cout << "1 13 11\n" << "234\n";
}
```
The missing `&` in a loop is one of the quietest bugs in C++. Nothing crashes, and the work is simply lost.

## Apply a fill
easy | 6 | references, structs

A `Position` has `qty` (shares) and `cash`. Write `apply_fill(pos, qty, price)`, which changes the position of the caller: `qty` is positive for a buy and negative for a sell, and the cash moves the other way.

```cpp given
struct Position { int qty = 0; double cash = 0; };
```
```cpp starter
void apply_fill(Position pos, int qty, double price) {
}
```
```cpp tests
Position p;
apply_fill(p, 100, 190.0);
p.qty == 100
p.cash == -19000
apply_fill(p, -40, 200.0);
p.qty == 60  // sold 40
p.cash == -11000
```

### Question
After buying 100 at 190 the caller's position must show 100 shares and -19,000 in cash. The starter compiles and changes nothing. Why?

### Logic
1. The starter takes the position by value, so it works on a copy. Take it by reference.
2. Add the quantity.
3. Subtract quantity times price from the cash. For a sell the quantity is negative, so the cash goes up by itself.

### Code
```cpp
void apply_fill(Position& pos, int qty, double price) {
    pos.qty += qty;
    pos.cash -= qty * price;
}
```
Some teams avoid reference parameters that are changed, because `apply_fill(p, 100, 190)` does not show that `p` changes. They make it a member function, `p.apply_fill(100, 190)`.

## The first order forgets
medium | 8 | dangling, vectors, debugging
kind: bug

`split_order` cuts an order into pieces of at most `max_qty` and stores all of them in `book`. The first piece should carry the note `"first"`, but often the note is missing. Click the line that creates the problem, then fix the function.

```cpp given
#include <string>
#include <vector>

struct Piece { int qty; std::string note; };
```
```cpp buggy
std::vector<Piece> split_order(int qty, int max_qty) {
    std::vector<Piece> book;
    book.push_back({qty < max_qty ? qty : max_qty, ""});
    Piece& first = book[0];  //!bug
    for (int left = qty - first.qty; left > 0; left -= max_qty)
        book.push_back({left < max_qty ? left : max_qty, ""});
    first.note = "first";
    return book;
}
```
```cpp tests
split_order(250, 100).size() == 3
split_order(250, 100)[0].note == "first"
split_order(250, 100)[2].qty == 50
split_order(80, 100)[0].note == "first"  // only one piece
split_order(1000, 10)[0].note == "first"
split_order(1000, 10).size() == 100
```

### Question
With a single piece it works. With more, the note is lost. What happens to `first` when the vector grows?

### Logic
`push_back` may move all pieces to a larger block. The reference still names the place in the old block, which has been freed. The note is written into dead memory.

Do not hold on to a reference while the vector can grow. Go through the index when you need the element, or set the note right at the start.

### Code
```cpp
std::vector<Piece> split_order(int qty, int max_qty) {
    std::vector<Piece> book;
    book.push_back({qty < max_qty ? qty : max_qty, "first"});
    for (int left = qty - book[0].qty; left > 0; left -= max_qty)
        book.push_back({left < max_qty ? left : max_qty, ""});
    return book;
}
```
`book.reserve(n)` before the loop also keeps the block in place, as long as `n` is right. That makes the code correct today and wrong again after somebody changes the count. An index never has this problem.

## Find the price level
medium | 9 | pointers, span, binary search

A side of the book is an array of levels, sorted by price from low to high, each price once. Write `find_level(levels, price)`, which returns a pointer to the level with exactly this price, or `nullptr`. Do it in O(log n).

```cpp given
#include <cstdint>
#include <span>
#include <vector>

struct Level { std::int64_t price; int qty; };
```
```cpp starter
const Level* find_level(std::span<const Level> levels, std::int64_t price) {
    return nullptr;
}
```
```cpp tests
const std::vector<Level> book{{100, 5}, {101, 7}, {105, 1}, {110, 9}};
find_level(book, 101)->qty == 7
find_level(book, 100)->qty == 5  // the first
find_level(book, 110)->qty == 9  // the last
find_level(book, 104) == nullptr
find_level(book, 99) == nullptr
find_level(book, 111) == nullptr
find_level({}, 1) == nullptr  // an empty side
find_level(book, 105) == &book[2]  // a pointer into the book, not to a copy
```

### Question
In the book 100, 101, 105, 110, the price 104 does not exist, so the answer is "nothing", which a pointer can express.

### Logic
1. Keep the part of the array that can still contain the price, as two positions `lo` and `hi`. `hi` is one past the end.
2. Look at the middle. If its price is too small, continue in the right half, otherwise in the left half including the middle.
3. At the end `lo` is the first level with a price that is not smaller.
4. Check that this position exists and that its price is equal. Return its address.

### Code
```cpp
const Level* find_level(std::span<const Level> levels, std::int64_t price) {
    std::size_t lo = 0, hi = levels.size();
    while (lo < hi) {
        const std::size_t mid = lo + (hi - lo) / 2;
        if (levels[mid].price < price) lo = mid + 1;
        else hi = mid;
    }
    return lo < levels.size() && levels[lo].price == price ? &levels[lo] : nullptr;
}
```
```cpp alt
#include <algorithm>

const Level* find_level(std::span<const Level> levels, std::int64_t price) {
    const auto it = std::ranges::lower_bound(levels, price, {}, &Level::price);
    return it != levels.end() && it->price == price ? &*it : nullptr;
}
```
Dereferencing the result of a search without checking for "not found" is a classic crash. The check `lo < levels.size()` must come first, because `&&` stops at the first false part.

## Reverse a linked list
medium | 10 | linked list, pointers, interview

A list is made of nodes, each with a value and a pointer to the next one. Write `reverse(head)`, which turns the direction around and returns the new head. Do not create any nodes.

```cpp given
#include <vector>

struct Node { int value; Node* next; };

inline Node* make_list(const std::vector<int>& v) {
    Node* head = nullptr;
    for (auto it = v.rbegin(); it != v.rend(); ++it) head = new Node{*it, head};
    return head;
}
inline std::vector<int> values(const Node* n) {
    std::vector<int> out;
    for (; n && out.size() < 1000; n = n->next) out.push_back(n->value);
    return out;
}
```
```cpp starter
Node* reverse(Node* head) {
    return head;
}
```
```cpp tests
values(reverse(make_list({1, 2, 3, 4}))) == {4, 3, 2, 1}
values(reverse(make_list({7}))) == {7}
reverse(nullptr) == nullptr
Node* two = make_list({1, 2});
allocs_in([&] { two = reverse(two); }) == 0  // no new nodes
values(two) == {2, 1}
```

### Question
1 → 2 → 3 becomes 3 → 2 → 1. Every arrow is turned around, and the old last node is the new head.

### Logic
1. Walk along the list with two pointers: `prev` is the part that is already reversed, `head` the node you are at.
2. Remember the next node **first**, because you are about to overwrite the only arrow that leads to it.
3. Point the current node back to `prev`.
4. Move both pointers one step on.
5. When there is no current node any more, `prev` is the new head.

### Code
```cpp
Node* reverse(Node* head) {
    Node* prev = nullptr;
    while (head) {
        Node* next = head->next;
        head->next = prev;
        prev = head;
        head = next;
    }
    return prev;
}
```
Draw three boxes and move the arrows on paper before you write the code. Interviewers watch whether you handle the empty list and a single node without being asked.

## Cancel an order in the queue
hard | 14 | linked list, pointer to pointer, ownership

The orders waiting at one price form a linked list, oldest first. Write `cancel(head, id)`, which removes the order with this id from the list, frees it, and returns `true`. If there is no such order, it returns `false` and changes nothing. The first order can be the one to go.

```cpp given
#include <vector>

struct Order { int id; int qty; Order* next; };

inline Order* make_queue(const std::vector<int>& ids) {
    Order* head = nullptr;
    for (auto it = ids.rbegin(); it != ids.rend(); ++it) head = new Order{*it, 100, head};
    return head;
}
inline std::vector<int> ids(const Order* o) {
    std::vector<int> out;
    for (; o && out.size() < 1000; o = o->next) out.push_back(o->id);
    return out;
}
```
```cpp starter
bool cancel(Order*& head, int id) {
    return false;
}
```
```cpp tests
Order* q = make_queue({1, 2, 3, 4});
cancel(q, 3) == true
ids(q) == {1, 2, 4}
cancel(q, 1) == true  // the head itself
ids(q) == {2, 4}
cancel(q, 9) == false
ids(q) == {2, 4}
leaked_by([&] { cancel(q, 4); }) == -1  // one block fewer than before
ids(q) == {2}
cancel(q, 2) == true
q == nullptr
cancel(q, 2) == false  // an empty queue
```

### Question
Removing 3 from 1 → 2 → 3 → 4 means: 2 points to 4, and the memory of 3 is freed. If 1 is removed, `head` itself must change.

### Logic
The usual solution treats the head as a special case. There is a neater one. Do not walk over the nodes, but over the **arrows**:

1. Keep a pointer to the arrow you came from. At the start that is `head` itself, later the `next` of the node before.
2. While the arrow leads to a node with another id, move on to that node's own arrow.
3. If the arrow leads nowhere, the order does not exist.
4. Otherwise let the arrow skip the node, and free the node.

### Code
```cpp
bool cancel(Order*& head, int id) {
    Order** link = &head;
    while (*link && (*link)->id != id) link = &(*link)->next;
    if (!*link) return false;
    Order* gone = *link;
    *link = gone->next;
    delete gone;
    return true;
}
```
```cpp alt
bool cancel(Order*& head, int id) {
    Order* prev = nullptr;
    for (Order* o = head; o; prev = o, o = o->next) {
        if (o->id != id) continue;
        (prev ? prev->next : head) = o->next;
        delete o;
        return true;
    }
    return false;
}
```
Read `gone->next` before you delete `gone`. The other way round is a use after free. Order books avoid the walk altogether: they keep a map from id to node and store a pointer in both directions, so a cancel takes constant time.
