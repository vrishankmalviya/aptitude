---
title: Structs, references and pointers
about: Put values that belong together into one box, and decide who works on a copy and who on the original
minutes: 25
---
Two things are missing until you can read real C++ code. First: a trade is not one number, it is a symbol, a quantity and a price that belong together. Second: sometimes a function should work on **your** box and not on a copy of it. This second point is what makes C++ different from most other languages, so take your time with it.

## Values that belong together

```cpp run
#include <iostream>
#include <string>
#include <vector>

struct Trade {
    std::string symbol;
    int quantity;
    double price;
};

double value(const Trade& t) {
    return t.quantity * t.price;
}

int main() {
    Trade t = {"AAPL", 100, 190.5};
    t.quantity = 50;
    std::cout << t.symbol << " " << value(t) << "\n";

    std::vector<Trade> day = {{"MSFT", 10, 400}, {"AAPL", 20, 190}};
    double total = 0;
    for (const Trade& x : day) total += value(x);
    std::cout << total << "\n";
}
```
```out
AAPL 9525
7800
```

- `struct Trade { ... };` makes a new **type**. It says which boxes every trade has. Note the `;` at the end.
- `Trade t = {...}` makes one trade. The values go in from top to bottom.
- `t.quantity` is the box `quantity` inside of t. The dot means "of this one".
- A struct is a type like `int`. You can put it into a vector, hand it to a function, and return it.

Until now a function could only give back one value. With a struct it can give back several: make a struct for the answer.

## A second name for the same box

You have seen that a function works on a copy. An `&` behind the type changes this:

```cpp run
#include <iostream>

void add_copy(int n) { n += 10; std::cout << "copy " << n << ", "; }
void add_real(int& n) { n += 10; }

int main() {
    int position = 100;
    add_copy(position);
    std::cout << position << " ";
    add_real(position);
    std::cout << position << "\n";
}
```
```out
copy 110, 100 110
```

`int& n` is a **reference**: no new box, only a second name for the box that was handed over. Whatever happens to `n` happens to `position`.

| You write | The function gets | Use it when |
|---|---|---|
| `Trade t` | its own copy | the value is small, or you want to change it without anybody noticing |
| `Trade& t` | your box, and may change it | changing it is the point of the function |
| `const Trade& t` | your box, only to look at | it is large, and copying would cost time |

`const` is a promise that the compiler enforces. So `const std::vector<int>& prices` finally makes sense: the list is not copied, and the function cannot change it.

The same happens in loops. `for (Trade t : day)` makes a copy in each round, and changes to it are lost. `for (Trade& t : day)` works on the elements themselves.

## A pointer knows where a box is

Every box lies somewhere in memory, and this place has a number, the **address**. A pointer is a box that holds such an address:

```cpp run
#include <iostream>

int main() {
    int price = 100;
    int* p = &price;
    std::cout << *p << "\n";
    *p = 120;
    std::cout << price << "\n";

    p = nullptr;
    std::cout << (p == nullptr ? "points nowhere" : "points at something") << "\n";
}
```
```out
100
120
points nowhere
```

- `int* p` is a pointer to an `int`.
- `&price` means "the address of price". (Yes, the same sign as for references. In front of a name in an expression it asks for the address.)
- `*p` means "the box that p points at". You can read it and write it.
- `nullptr` means "points nowhere". Using `*p` then is an error that stops the program.

How is that different from a reference? A pointer can point **nowhere**, and it can be moved to **another** box later. A reference always belongs to one box. So use a reference when you can, and a pointer when "nothing" is a possible answer:

```cpp run
#include <iostream>
#include <string>
#include <vector>

struct Order { int id; int quantity; };

Order* find(std::vector<Order>& orders, int id) {
    for (Order& o : orders) {
        if (o.id == id) return &o;
    }
    return nullptr;
}

int main() {
    std::vector<Order> orders = {{1, 100}, {2, 50}};
    Order* o = find(orders, 2);
    if (o != nullptr) o->quantity = 75;
    std::cout << orders[1].quantity << " " << (find(orders, 9) == nullptr) << "\n";
}
```
```out
75 1
```

`o->quantity` is short for `(*o).quantity`: go to where o points, then take the box `quantity`.

One rule keeps you out of trouble: **a pointer or a reference must not live longer than the box.** When a function ends, its own boxes are gone, so never give back a reference or a pointer to one of them. Who owns a box, and for how long, is the topic of the later C++ lessons.

# Practice

## Read a struct
easy | 3 | structs
kind: trace
part: Values that belong together

What does this print?

```cpp trace
#include <iostream>

struct Quote { int bid; int ask; };

int main() {
    Quote a = {99, 101};
    Quote b = a;
    b.bid = 100;
    std::cout << a.bid << " " << b.bid << " " << b.ask - b.bid << "\n";
}
```
```out
99 100 1
```

### Question
Draw a and b as two large boxes with two small boxes in each. What does `Quote b = a` do?

### Logic
1. `b = a` copies the whole struct, both small boxes.
2. After that only `b.bid` changes.
3. `b.ask` is still the copied 101.

### Code
In C# and Python an assignment like this often gives you two names for the **same** object. In C++ it is always a copy, unless you ask for something else.

## Width of a candle
easy | 5 | structs
part: Values that belong together

A `Candle` holds the open, high, low and close of a day. Write `is_wide(c, limit)`: is the distance between high and low larger than the limit?

```cpp given
struct Candle {
    int open;
    int high;
    int low;
    int close;
};
```
```cpp head
bool is_wide(const Candle& c, int limit)
```
```cpp tests
is_wide({100, 110, 95, 105}, 10) == true
is_wide({100, 105, 95, 100}, 10) == false
is_wide({100, 100, 100, 100}, 0) == false
```

### Question
Which two of the four boxes do you need, and how do you get at them?

### Logic
1. `c.high - c.low` is the distance.
2. "Larger than" does not include the limit.

### Code
```cpp
bool is_wide(const Candle& c, int limit) {
    return c.high - c.low > limit;
}
```
Without the struct, the function would need four numbers of the same type in the right order. Nobody notices when two of them are swapped.

## Two answers at once
easy | 7 | structs, best so far
part: Values that belong together

Write `range_of(prices)`, which gives the lowest and the highest price in one go. The list has at least one element.

```cpp given
#include <vector>

struct Range {
    int low;
    int high;
    bool operator==(const Range&) const = default;   // so that the checks can compare two of them
};
```
```cpp head
Range range_of(const std::vector<int>& prices)
```
```cpp tests
range_of({101, 99, 104}) == Range{99, 104}
range_of({5}) == Range{5, 5}
range_of({-1, -9, -3}) == Range{-9, -1}
```

### Question
You know the loop for the best one so far. Now you carry two boxes, and they already belong together.

### Logic
1. Make a `Range` with the first price in both boxes.
2. Go through the prices. A lower one replaces `low`, a higher one replaces `high`.
3. Return the struct.

### Code
```cpp
Range range_of(const std::vector<int>& prices) {
    Range r = {prices[0], prices[0]};
    for (int p : prices) {
        if (p < r.low) r.low = p;
        if (p > r.high) r.high = p;
    }
    return r;
}
```
A function that returns a small struct with good names beats one that prints two numbers or fills two boxes of the caller.

## Copy or original
easy | 4 | references
kind: trace
part: A second name for the same box

What does this print?

```cpp trace
#include <iostream>

void change(int a, int& b) {
    a = 7;
    b = 7;
}

int main() {
    int x = 1;
    int y = 2;
    change(x, y);
    int& z = x;
    z = 5;
    std::cout << x << " " << y << "\n";
}
```
```out
5 7
```

### Question
Which of the four names a, b, z and x belong to the same box?

### Logic
1. `a` is a copy. Changing it does nothing to x.
2. `b` is a second name for y, so y becomes 7.
3. `z` is a second name for x, so `z = 5` changes x.

### Code
A reference can never be moved to another box. `z = y;` later would not make z a name of y, it would copy the value of y into x.

## Which parameter fits
easy | 4 | references, const
kind: match
part: A second name for the same box
labels: by value | by reference | by const reference

How should the function take its parameter?

```pairs
Print a list of a million prices => by const reference | Copying a million prices only to look at them costs time for nothing
Raise the quantity of an order that the caller has => by reference | The change has to arrive at the caller
The square of an int => by value | An int is as cheap to copy as a reference
Compare two long texts => by const reference | Only looking, and a text can be long
Sort the list of the caller => by reference | The list itself is to change
Is a char a digit => by value | A single character is tiny
```

### Question
Ask two things. Should the caller see a change? If not, is copying expensive?

### Logic
1. The caller should see the change: reference.
2. Only looking at something large: const reference.
3. Only looking at something tiny: value.

### Code
A plain reference without `const` tells the reader "I am going to change this". Use it only when it is true.

## The discount that did nothing
easy | 6 | references, loops
kind: bug
part: A second name for the same box

`cut(orders, percent)` should lower the price of every order. Afterwards all prices are the same as before. Click the line with the mistake, then repair the function.

```cpp given
#include <vector>

struct Order { int id; int price; };
```
```cpp buggy
void cut(std::vector<Order>& orders, int percent) {
    for (Order o : orders) { //!bug
        o.price -= o.price * percent / 100;
    }
}
```
```cpp tests
std::vector<Order> list = {{1, 200}, {2, 50}};
cut(list, 10);
list[0].price == 180
list[1].price == 45
```

### Question
The parameter is a reference, so the list is the real one. What is `o` in each round?

### Logic
1. `Order o` makes a copy of the element in each round.
2. The price of the copy goes down, then the copy is gone.
3. `o` has to be a second name for the element.

### Code
```cpp
void cut(std::vector<Order>& orders, int percent) {
    for (Order& o : orders) {
        o.price -= o.price * percent / 100;
    }
}
```
One missing `&`, no warning, and no effect. When a change "does not arrive", look for a copy.

## Swap for real
easy | 5 | references
part: A second name for the same box

Write `exchange(a, b)`, which swaps the values in two boxes of the caller.

```cpp head
void exchange(int& a, int& b)
```
```cpp tests
int x = 3, y = 8;
exchange(x, y);
x == 8
y == 3
int z = 5;
exchange(z, z);
z == 5
```

### Question
You have swapped before, with a third box. What has to change so that the caller sees it?

### Logic
1. The parameters are references, so you work on the boxes of the caller.
2. Put a aside, copy b into a, put the old value into b.

### Code
```cpp
void exchange(int& a, int& b) {
    int kept = a;
    a = b;
    b = kept;
}
```
There is a trick with adding and subtracting that needs no third box. With `exchange(z, z)` it gives 0. The simple way is right here.

## Follow the pointer
easy | 5 | pointers
kind: trace
part: A pointer knows where a box is

What does this print?

```cpp trace
#include <iostream>

int main() {
    int a = 10;
    int b = 20;
    int* p = &a;
    *p = 15;
    p = &b;
    *p += 1;
    std::cout << a << " " << b << " " << *p << "\n";
}
```
```out
15 21 21
```

### Question
Draw a and b as boxes and p as an arrow. Which lines move the arrow, and which change a box?

### Logic
1. `p = ...` moves the arrow. `*p = ...` changes the box at its tip.
2. First the arrow points at a, and a becomes 15.
3. Then it points at b, and b becomes 21.

### Code
With the star you talk about the box, without it about the arrow. This one sentence explains most code with pointers.

## The cheapest offer, or none
medium | 8 | pointers, best so far
part: A pointer knows where a box is

Write `cheapest(offers, needed)`. It gives a pointer to the offer with the lowest price among those with at least `needed` shares. When there is none, it gives `nullptr`. Of equal prices, take the first.

```cpp given
#include <vector>

struct Offer { int price; int shares; };
```
```cpp head
const Offer* cheapest(const std::vector<Offer>& offers, int needed)
```
```cpp tests
const std::vector<Offer> list = {{105, 500}, {101, 50}, {103, 200}, {103, 900}};
cheapest(list, 100) == &list[2]
cheapest(list, 10) == &list[1]
cheapest(list, 1000) == nullptr
cheapest({}, 1) == nullptr
```

### Question
This is "the best so far", but at the start there may be no best one. How can a pointer say that?

### Logic
1. `best` starts as `nullptr`: nothing found yet.
2. Go through the offers by reference. Skip those with too few shares.
3. If there is no best one yet, or this one is cheaper, let `best` point at it.
4. Return `best`. If nothing fitted, it is still `nullptr`.

### Code
```cpp
const Offer* cheapest(const std::vector<Offer>& offers, int needed) {
    const Offer* best = nullptr;
    for (const Offer& o : offers) {
        if (o.shares < needed) continue;
        if (best == nullptr || o.price < best->price) best = &o;
    }
    return best;
}
```
`best == nullptr ||` protects the second question, because `best->price` is only read when there is something. If you write `for (Offer o : offers)`, the pointer points at a copy that is gone when the round ends.

## What must never be returned
medium | 4 | references, lifetime
kind: choice
part: A pointer knows where a box is

Which function gives back something that is no longer there?

```choices
+ int& f() { int x = 5; return x; } | x belongs to the function and is gone when it ends. The reference is a name for nothing
- int f() { int x = 5; return x; } | The value is copied out before x disappears
- int& f(std::vector<int>& v) { return v[0]; } | The element belongs to the list of the caller, and the list is still there
- const Trade& f(const Trade& t) { return t; } | It gives back the box it was handed, as long as the caller keeps that box
```

### Question
For each function, ask who owns the box, and whether that owner is still there after the call.

### Logic
1. A box made inside a function ends with the function.
2. A copy of its value may leave, a reference to it may not.
3. References to boxes of the caller are fine.

### Code
The compiler warns about the simple form of this mistake. In longer code it does not see it, so you have to.

## Merge the fills
medium | 10 | structs, vectors, references
part: Values that belong together

An order can be filled in several pieces. Write `positions(fills)`: for each symbol one `Fill` with the sum of its quantities, in the order in which the symbols appear for the first time.

```cpp given
#include <string>
#include <vector>

struct Fill {
    std::string symbol;
    int quantity;
    bool operator==(const Fill&) const = default;
};
```
```cpp head
std::vector<Fill> positions(const std::vector<Fill>& fills)
```
```cpp tests
positions({{"A", 5}, {"B", 2}, {"A", 3}}) == {{"A", 8}, {"B", 2}}
positions({{"A", 5}, {"A", -5}}) == {{"A", 0}}
positions({}) == {}
positions({{"C", 1}, {"B", 1}, {"A", 1}, {"B", 4}}) == {{"C", 1}, {"B", 5}, {"A", 1}}
```

### Question
A new fill comes. Is its symbol in the result already? What do you do in each case? A small helper makes this readable.

### Logic
1. A helper looks for a symbol in the result list and gives a pointer to it, or `nullptr`.
2. For each fill: if the helper finds something, add the quantity there.
3. Otherwise hang a copy of the fill onto the result.

### Code
```cpp
Fill* find(std::vector<Fill>& list, const std::string& symbol) {
    for (Fill& f : list) {
        if (f.symbol == symbol) return &f;
    }
    return nullptr;
}

std::vector<Fill> positions(const std::vector<Fill>& fills) {
    std::vector<Fill> result;
    for (const Fill& f : fills) {
        if (Fill* known = find(result, f.symbol)) known->quantity += f.quantity;
        else result.push_back(f);
    }
    return result;
}
```
`if (Fill* known = ...)` makes the pointer and asks at once whether it points somewhere. For thousands of symbols this gets slow, because each fill searches the whole list. The DSA course shows how a hash table solves it.
