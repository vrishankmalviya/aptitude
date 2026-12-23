---
title: Memory and RAII
about: Destructors, smart pointers, and why good C++ code hardly ever says delete
minutes: 35
---
C++ has no garbage collector. It has something better for trading: you know exactly when each object dies. This module shows how to use that, so memory, files and locks are always given back.

## Two places for objects

Local variables live on the **stack**. Creating one costs almost nothing, and it disappears at the closing brace. Objects made with `new` live on the **heap** until somebody calls `delete`. Asking for heap memory takes much longer, and the time varies.

```cpp run
#include <iostream>

double* make_prices(int n) { return new double[n]{}; }

int main() {
    double* p = make_prices(3);
    p[0] = 190.25;
    std::cout << p[0] << "\n";
}                                   // p disappears, the memory does not
```
```out
190.25
Note: 1 block (24 bytes) allocated with new was never deleted.
```

The runtime on this page counts, so you see the leak. A service that leaks 40 bytes per message at 100,000 messages per second fills 14 GB in an hour.

## The destructor

When an object goes away, its destructor runs. Locals are destroyed in the **reverse** order of their creation. This happens on every way out of the block: at the end, on `return`, and also when an exception flies through.

```cpp run
#include <iostream>
#include <string>

struct Trace {
    std::string name;
    explicit Trace(std::string n) : name(std::move(n)) { std::cout << "open " << name << "\n"; }
    ~Trace() { std::cout << "close " << name << "\n"; }
};

int check(int qty) {
    Trace a("a");
    if (qty <= 0) return -1;
    Trace b("b");
    return qty;
}

int main() {
    check(5);
    std::cout << "--\n";
    check(0);
}
```
```out
open a
open b
close b
close a
--
open a
close a
```

## RAII

Take a resource in the constructor and give it back in the destructor. Then nobody can forget it. The idea has an ugly name, "resource acquisition is initialization", and it is the most important habit in C++. The library is full of it: `std::vector` for memory, `std::ofstream` for files, `std::lock_guard` for locks.

## unique_ptr: one owner

`std::unique_ptr` owns an object on the heap and deletes it in its destructor. It is as small and as fast as a plain pointer. It cannot be copied, because then there would be two owners, but you can hand it over with `std::move`.

```cpp run
#include <iostream>
#include <memory>
#include <string>

struct Strategy {
    std::string name;
    ~Strategy() { std::cout << name << " deleted\n"; }
};

void run_once(std::unique_ptr<Strategy> s) { std::cout << "running " << s->name << "\n"; }

int main() {
    auto a = std::make_unique<Strategy>("mean reversion");
    auto b = std::move(a);                       // b owns it now
    std::cout << (a ? "a owns" : "a is empty") << "\n";
    run_once(std::move(b));                      // handed over, deleted inside
    std::cout << "back in main\n";
}
```
```out
a is empty
running mean reversion
mean reversion deleted
back in main
```

A function that only **uses** the object takes `const Strategy&`, not a smart pointer. A smart pointer in the signature is a statement about ownership.

## shared_ptr: the last one closes the door

`std::shared_ptr` counts its owners. The object dies with the last of them. The counter is changed atomically, which costs time when several threads copy the pointer. Use it when several parts really share an object and nobody knows who finishes last, for example a snapshot of a book that many readers hold.

Two objects that own each other never die, because each keeps the other's count above zero. Make one direction a `std::weak_ptr`. It does not count, and `lock()` tells you whether the object still exists:

```cpp run
#include <iostream>
#include <memory>

struct Book { int depth = 5; };

int main() {
    std::weak_ptr<Book> seen;
    {
        auto book = std::make_shared<Book>();
        auto reader = book;
        seen = book;
        std::cout << "owners " << book.use_count() << "\n";
        if (auto b = seen.lock()) std::cout << "depth " << b->depth << "\n";
    }
    std::cout << (seen.expired() ? "gone" : "still there") << "\n";
}
```
```out
owners 2
depth 5
gone
```

## The rule of zero

If every member of your class cleans up after itself, you do not write a destructor, a copy constructor or a move constructor at all. That is the normal case. Only a class whose **job** is to manage one resource writes them, and then all of them. The next modules come back to this.

| You need | Use |
|---|---|
| a list of things | `std::vector` |
| one object, one owner | a plain member, or `std::unique_ptr` |
| maybe an object | `std::optional` |
| shared, last one cleans up | `std::shared_ptr` |
| only look | reference, pointer, `span`, `string_view` |
| `new` and `delete` | inside a class that does nothing else |

> The question "how do you avoid memory leaks?" has a one-word answer, RAII, followed by an example. Do not answer "I am careful with delete".

# Practice

## Who dies first
easy | 5 | destructors, scope
kind: trace

What does this program print?

```cpp trace
#include <iostream>

struct T {
    char c;
    explicit T(char x) : c(x) { std::cout << '+' << c; }
    ~T() { std::cout << '-' << c; }
};

void f() {
    T a('a');
    {
        T b('b');
    }
    T c('c');
}

int main() {
    T m('m');
    f();
    std::cout << '|';
    for (int i = 0; i < 2; ++i) T x('x');
    std::cout << "\n";
}
```
```out
+m+a+b-b+c-c-a|+x-x+x-x
-m
```

### Question
A `+` is printed when an object is made and a `-` when it dies. Watch where each block ends. The object `m` dies after the line break.

### Logic
1. `m` is created first and stays until the end of `main`.
2. In `f`, `a` is created, then `b`. The inner block ends at once, so `b` dies before `c` is created.
3. At the end of `f` the rest dies in reverse order: `c`, then `a`.
4. Each round of the loop has its own `x`.
5. After the line break, `m` dies.

### Code
```cpp
#include <iostream>

int main() {
    std::cout << "+m+a+b-b+c-c-a|+x-x+x-x\n-m";
}
```
Reverse order makes sense: a later object may use an earlier one, so it has to go first.

## Put it back
medium | 9 | RAII, exceptions

Write a class template `Restore<T>` that remembers the value of a variable and puts it back when the scope ends, however it ends. `Restore r(x, 5);` sets `x` to 5 and restores the old value later. It must not be possible to copy it.

```cpp starter
template <class T>
class Restore {
public:
    Restore(T& target, T temporary) { target = temporary; }
};
```
```cpp tests
int limit = 100;
{ Restore r(limit, 5); if (limit != 5) limit = -1; }
limit == 100
auto thrower = [&] { Restore r(limit, 7); throw std::runtime_error("boom"); };
throws<std::runtime_error>(thrower)
limit == 100  // also after an exception
{ Restore a(limit, 1); { Restore b(limit, 2); } if (limit != 1) limit = -2; }
limit == 100  // nested
std::is_copy_constructible_v<Restore<int>> == false
std::is_copy_assignable_v<Restore<int>> == false
```

### Question
Somebody raises a limit for a few lines, and an exception in the middle leaves it raised for the rest of the day. The class should make that impossible.

### Logic
1. The constructor stores where the variable is, as a reference, and what it was.
2. Then it sets the new value.
3. The destructor writes the old value back.
4. A copy would restore twice, at two different moments. Delete the copy constructor and the copy assignment.

### Code
```cpp
template <class T>
class Restore {
public:
    Restore(T& target, T temporary) : target_(target), old_(target) { target_ = temporary; }
    ~Restore() { target_ = old_; }
    Restore(const Restore&) = delete;
    Restore& operator=(const Restore&) = delete;

private:
    T& target_;
    T old_;
};
```
Give such objects a name. `Restore(limit, 5);` without a name creates an object that dies at the semicolon, and the old value is back at once. The same mistake with `std::lock_guard` gives you a lock that protects nothing.

## A leak on the way out
medium | 9 | leaks, unique_ptr, debugging
kind: bug

`best_price` copies the prices into a buffer, sorts it and returns the largest. For some inputs it leaks memory. Click the line that causes the leak, then fix the function so that it cannot leak on any path.

```cpp given
#include <algorithm>
#include <stdexcept>
#include <vector>
```
```cpp buggy
int best_price(const std::vector<int>& prices) {
    int* buffer = new int[prices.size() + 1];
    std::copy(prices.begin(), prices.end(), buffer);
    if (prices.empty()) return 0;  //!bug
    std::sort(buffer, buffer + prices.size());
    const int best = buffer[prices.size() - 1];
    if (best < 0) { delete[] buffer; throw std::invalid_argument("negative price"); }
    delete[] buffer;
    return best;
}
```
```cpp tests
best_price({3, 9, 4}) == 9
best_price({}) == 0
const std::vector<int> none, some{3, 9, 4}, bad{-5};
leaked_by([&] { best_price(some); }) == 0
leaked_by([&] { best_price(none); }) == 0  // the short way out
throws<std::invalid_argument>([&] { best_price(bad); })
leaked_by([&] { try { best_price(bad); } catch (const std::exception&) {} }) == 0
```

### Question
There are three ways out of this function. On which of them is `delete[]` missing?

### Logic
You could add another `delete[]`. Then the function has three of them, and the next person who adds a `return` forgets the fourth. Let an object own the buffer. Its destructor runs on every way out, also when something in the middle throws.

### Code
```cpp
int best_price(const std::vector<int>& prices) {
    if (prices.empty()) return 0;
    std::vector<int> buffer = prices;
    std::sort(buffer.begin(), buffer.end());
    const int best = buffer.back();
    if (best < 0) throw std::invalid_argument("negative price");
    return best;
}
```
Of course no buffer is needed at all here, `*std::max_element(…)` would do. In real code that is often the best fix for a leak: remove the reason to allocate.

## Parent and child
medium | 9 | shared_ptr, weak_ptr, cycles
kind: bug

A parent order knows its child orders, and each child knows its parent. The code works, but the memory is never freed. Click the line that has to change, then fix it. The function `parent_id` must still work, and must return -1 when the parent is gone.

```cpp given
#include <memory>
#include <vector>
```
```cpp buggy
struct Order {
    int id = 0;
    std::vector<std::shared_ptr<Order>> children;
    std::shared_ptr<Order> parent;  //!bug
};

std::shared_ptr<Order> make_family(int id, int n) {
    auto p = std::make_shared<Order>();
    p->id = id;
    for (int i = 1; i <= n; ++i) {
        auto c = std::make_shared<Order>();
        c->id = id * 100 + i;
        c->parent = p;
        p->children.push_back(c);
    }
    return p;
}

int parent_id(const Order& o) {
    return o.parent ? o.parent->id : -1;
}
```
```cpp tests
make_family(7, 3)->children.size() == 3
auto family = make_family(7, 3);
parent_id(*family->children[1]) == 7
parent_id(*family) == -1  // the parent has none
leaked_by([] { make_family(1, 5); }) == 0
auto orphan = make_family(9, 1)->children[0];
orphan->id == 901
parent_id(*orphan) == -1  // its parent is gone
```

### Question
Count the owners of the parent after `make_family` has returned and the caller has dropped the result. Who still holds it?

### Logic
Every child owns its parent, and the parent owns every child. When the caller lets go, the counts do not fall to zero. The circle keeps itself alive.

Decide who really owns whom: the parent owns its children. The way back is only a look, so it must not count. Make it a `weak_ptr` and ask with `lock()` whether the parent is still there.

### Code
```cpp
struct Order {
    int id = 0;
    std::vector<std::shared_ptr<Order>> children;
    std::weak_ptr<Order> parent;
};

std::shared_ptr<Order> make_family(int id, int n) {
    auto p = std::make_shared<Order>();
    p->id = id;
    for (int i = 1; i <= n; ++i) {
        auto c = std::make_shared<Order>();
        c->id = id * 100 + i;
        c->parent = p;
        p->children.push_back(c);
    }
    return p;
}

int parent_id(const Order& o) {
    const auto p = o.parent.lock();
    return p ? p->id : -1;
}
```
Call `lock()` once and keep the result. Between `expired()` and a later use, another thread could drop the last owner.

## Write your own unique_ptr
hard | 16 | smart pointers, move, interview
avoid: unique_ptr, shared_ptr

Write `Owner<T>`, a small version of `std::unique_ptr`:

- `Owner<T>(T* p)` takes ownership, and `Owner<T>()` is empty.
- It deletes the object in the destructor.
- It can be moved, but not copied. After a move the source is empty.
- `get()`, `*`, `->` and use in `if` work. `release()` gives up ownership and returns the pointer. `reset(p)` deletes the old object and takes the new one, `nullptr` by default.

```cpp starter
template <class T>
class Owner {
public:
    explicit Owner(T* p = nullptr) : p_(p) {}

    T* get() const { return p_; }
    T& operator*() const { return *p_; }
    T* operator->() const { return p_; }
    explicit operator bool() const { return false; }
    T* release() { return nullptr; }
    void reset(T* = nullptr) {}

private:
    T* p_;
};
```
```cpp tests
leaked_by([] { Owner<int> a(new int(5)); }) == 0
Owner<std::string> s(new std::string("AAPL"));
s->size() == 4
*s == "AAPL"
Owner<std::string> t(std::move(s));
s.get() == nullptr  // moved away
*t == "AAPL"
leaked_by([] { Owner<int> a(new int(1)), b(new int(2)); a = std::move(b); }) == 0  // the old 1 must be deleted
leaked_by([] { Owner<int> a(new int(1)); a = std::move(a); }) == 0  // moved to itself
leaked_by([] { Owner<int> a(new int(1)); a.reset(new int(2)); a.reset(); }) == 0
leaked_by([] { Owner<int> a(new int(1)); delete a.release(); }) == 0
(Owner<int>() ? 1 : 0) == 0
(Owner<int>(new int(3)) ? 1 : 0) == 1
std::is_copy_constructible_v<Owner<int>> == false
std::is_nothrow_move_constructible_v<Owner<int>> == true
```

### Question
One rule decides everything: at any time, exactly one `Owner` is responsible for the object, and it deletes it exactly once.

### Logic
1. Destructor: delete the pointer. Deleting `nullptr` is allowed and does nothing.
2. No copies: two owners would delete twice.
3. Move constructor: take the pointer and set the source to `nullptr`.
4. Move assignment: you may already own something, which must be deleted. And somebody may assign an object to itself. `reset(other.release())` handles both: first the source gives up its pointer, then the old object is replaced.
5. In `reset`, take the new pointer first and then delete the old one.
6. Mark the moves `noexcept`, so that a vector uses them when it grows.

### Code
```cpp
#include <utility>

template <class T>
class Owner {
public:
    explicit Owner(T* p = nullptr) noexcept : p_(p) {}
    ~Owner() { delete p_; }

    Owner(const Owner&) = delete;
    Owner& operator=(const Owner&) = delete;

    Owner(Owner&& other) noexcept : p_(other.release()) {}
    Owner& operator=(Owner&& other) noexcept {
        reset(other.release());
        return *this;
    }

    T* get() const noexcept { return p_; }
    T& operator*() const { return *p_; }
    T* operator->() const noexcept { return p_; }
    explicit operator bool() const noexcept { return p_ != nullptr; }

    T* release() noexcept { return std::exchange(p_, nullptr); }
    void reset(T* p = nullptr) noexcept { delete std::exchange(p_, p); }

private:
    T* p_;
};
```
`std::exchange(a, b)` stores `b` in `a` and returns the old `a`. It makes move code short and hard to get wrong. Why is `operator bool` explicit? Without that word, `owner + 1` would compile and mean 2.
