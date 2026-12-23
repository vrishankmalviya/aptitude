---
title: Move semantics
about: Hand over the contents instead of copying them, and know when it really happens
minutes: 30
---
A vector with a million prices can be copied, which touches eight megabytes. Or it can be moved: the new object takes over the pointer, and the old one is left empty. That costs three assignments. This module shows how to get the second kind.

## What a move is

```cpp run
#include <iostream>
#include <vector>

int main() {
    std::vector<double> a(1'000'000, 190.0);
    const double* where = a.data();
    std::vector<double> b = std::move(a);
    std::cout << (b.data() == where ? "same memory" : "copied") << "\n";
    std::cout << a.size() << " " << b.size() << "\n";
}
```
```out
same memory
0 1000000
```

`std::move` moves nothing. It is a cast that says: "you may take the contents of this object". The work is done by the **move constructor** of the type. After a move the source is still a valid object, but do not count on its value. Assign something new or let it die.

## When it happens by itself

You rarely have to write `std::move`. The compiler moves when it can see that the source is about to disappear:

- a temporary: `v.push_back(make_order())`
- a local variable that is returned: `return result;`

Often it goes further and builds the object right where it is needed, without any move. So never write `return std::move(result);`. It is not faster and can prevent this.

## Counting copies

```cpp run
#include <iostream>
#include <utility>
#include <vector>

struct Tracked {
    Tracked() = default;
    Tracked(const Tracked&) { std::cout << "copy "; }
    Tracked(Tracked&&) noexcept { std::cout << "move "; }
};

Tracked make() { Tracked t; return t; }
void sink(Tracked) {}

int main() {
    std::cout << "return: ";         Tracked a = make();          std::cout << "\n";
    std::cout << "pass: ";           sink(a);                     std::cout << "\n";
    std::cout << "pass with move: "; sink(std::move(a));          std::cout << "\n";
    std::cout << "pass temporary: "; sink(make());                std::cout << "\n";
    const Tracked c;
    std::cout << "move from const: "; sink(std::move(c));         std::cout << "\n";
}
```
```out
return:
pass: copy
pass with move: move
pass temporary:
move from const: copy
```

The last line is the interesting one. You cannot take the contents of a constant object, so it is copied, and nobody tells you. Do not make a variable `const` if you want to move it later.

## Take by value and move

If a function wants to **keep** its argument, take it by value and move it into place. The caller decides whether that means a copy or a move:

```cpp run
#include <iostream>
#include <string>
#include <utility>

class Order {
public:
    explicit Order(std::string note) : note_(std::move(note)) {}
    const std::string& note() const { return note_; }
private:
    std::string note_;
};

int main() {
    std::string text = "a long text that does not fit into the string itself";
    Order copy(text);                    // text is copied, then moved
    Order moved(std::move(text));        // moved twice, no copy
    std::cout << copy.note().size() << " " << moved.note().size() << " " << text.size() << "\n";
}
```
```out
52 52 0
```

## Writing your own

Take the contents, and leave the source empty so that its destructor does no harm. `std::exchange` does both in one step:

```cpp
class Buffer {
    std::size_t n_ = 0;
    double* data_ = nullptr;
public:
    Buffer(Buffer&& o) noexcept
        : n_(std::exchange(o.n_, 0)), data_(std::exchange(o.data_, nullptr)) {}
};
```

`noexcept` is more than decoration. When a vector grows, it moves its elements only if the move cannot throw. Otherwise it **copies** them, because a failure in the middle would leave half of them lost. One missing word can make a program many times slower.

## Passing on what you got

`T&&` in a template takes everything: constant or not, temporary or not. `std::forward<T>(x)` passes it on in the same state. `emplace_back` works this way. It builds the element in place from the arguments you give it:

```cpp run
#include <iostream>
#include <memory>
#include <string>
#include <utility>

struct Order {
    std::string symbol; int qty;
    Order(std::string s, int q) : symbol(std::move(s)), qty(q) {}
};

template <class T, class... Args>
std::unique_ptr<T> create(Args&&... args) {
    return std::unique_ptr<T>(new T(std::forward<Args>(args)...));
}

int main() {
    auto o = create<Order>("AAPL", 100);
    std::cout << o->symbol << " " << o->qty << "\n";
}
```
```out
AAPL 100
```

| You write | What happens |
|---|---|
| `b = a;` | copy |
| `b = std::move(a);` | move, if the type has one and `a` is not const |
| `return local;` | built in place or moved |
| `f(const T&)` | no copy, only look |
| `f(T)` and `std::move` inside | keep it |

> "What does std::move do?" It casts, it does not move. Then the three follow-ups: what state is the source in, why `noexcept`, and why not `return std::move(x)`.

# Practice

## Copy or move
medium | 6 | copies, moves
kind: trace

For each line, decide whether the object is copied (`C`), moved (`M`) or neither. What does the program print?

```cpp trace
#include <iostream>
#include <utility>
#include <vector>

struct T {
    T() = default;
    T(const T&) { std::cout << 'C'; }
    T(T&&) noexcept { std::cout << 'M'; }
};

T make() { return T{}; }
void look(const T&) {}
void keep(T) {}

int main() {
    T a = make();       std::cout << '|';
    look(a);            std::cout << '|';
    keep(a);            std::cout << '|';
    keep(std::move(a)); std::cout << '|';
    std::vector<T> v;
    v.reserve(3);
    v.push_back(a);     std::cout << '|';
    v.push_back(T{});   std::cout << '|';
    v.emplace_back();   std::cout << "|\n";
}
```
```out
||C|M|C|M||
```

### Question
Between two bars stands what one line did. Some lines print nothing.

### Logic
1. A returned temporary is built directly in `a`: nothing.
2. A constant reference only looks: nothing.
3. By value from a named object: copy.
4. By value with `std::move`: move.
5. `push_back` of a named object: copy. Of a temporary: move into the vector.
6. `emplace_back` builds the element in the vector: nothing.

### Code
```cpp
#include <iostream>

int main() {
    std::cout << "||C|M|C|M||\n";
}
```
The vector has reserved its space. Without `reserve` there would be extra moves each time it grows.

## A buffer that can move
medium | 12 | move constructor, rule of five

The class `Buffer` owns an array from `new[]`. It can be created and destroyed. Add a move constructor and a move assignment, and forbid copies. After a move the source has size 0 and holds nothing. Nothing may leak, also when the target already holds data.

```cpp starter
#include <cstddef>
#include <utility>

class Buffer {
public:
    explicit Buffer(std::size_t n) : n_(n), data_(new double[n]{}) {}
    ~Buffer() { delete[] data_; }

    std::size_t size() const { return n_; }
    double* data() const { return data_; }

private:
    std::size_t n_;
    double* data_;
};
```
```cpp tests
leaked_by([] { Buffer a(10), b(5); b = std::move(a); }) == 0
Buffer a(10);
double* p = a.data();
Buffer b(std::move(a));
b.data() == p  // taken over, not copied
b.size() == 10
a.size() == 0
a.data() == nullptr
Buffer c(3);
c = std::move(b);
c.data() == p
b.size() == 0
allocs_in([&] { Buffer d(std::move(c)); c = std::move(d); }) == 0
c.size() == 10
std::is_copy_constructible_v<Buffer> == false
std::is_nothrow_move_constructible_v<Buffer> == true
std::is_nothrow_move_assignable_v<Buffer> == true
```

### Question
After `b = std::move(a)`, `b` has the old block of `a`, `a` is empty, and the block that `b` had before must be freed.

### Logic
1. Move constructor: take size and pointer, and put 0 and `nullptr` into the source.
2. The destructor of the source then deletes `nullptr`, which does nothing.
3. Move assignment: the target may own a block. The simplest safe way is to **swap** both members. The old block goes to the source and is freed when that dies. But the task says the source must be empty, so build a temporary from the source first and swap with it.
4. Both are `noexcept`.
5. Delete the copy functions.

### Code
```cpp
#include <cstddef>
#include <utility>

class Buffer {
public:
    explicit Buffer(std::size_t n) : n_(n), data_(new double[n]{}) {}
    ~Buffer() { delete[] data_; }

    Buffer(const Buffer&) = delete;
    Buffer& operator=(const Buffer&) = delete;

    Buffer(Buffer&& o) noexcept : n_(std::exchange(o.n_, 0)), data_(std::exchange(o.data_, nullptr)) {}
    Buffer& operator=(Buffer&& o) noexcept {
        Buffer taken(std::move(o));
        std::swap(n_, taken.n_);
        std::swap(data_, taken.data_);
        return *this;
    }

    std::size_t size() const { return n_; }
    double* data() const { return data_; }

private:
    std::size_t n_;
    double* data_;
};
```
The temporary `taken` leaves with the old block of the target and frees it. This also survives `a = std::move(a)`. Declaring a move already removes the compiler's copy, but writing `= delete` tells the reader.

## The slow vector
medium | 8 | noexcept, vector growth, debugging
kind: bug

`Book` holds a large snapshot. It has a move constructor, and still a growing `std::vector<Book>` copies every element. Click the line that is to blame, then fix it.

```cpp given
#include <utility>
#include <vector>

inline int copies = 0;
```
```cpp buggy
struct Book {
    std::vector<double> levels;
    Book() : levels(100) {}
    Book(const Book& o) : levels(o.levels) { ++copies; }
    Book(Book&& o) : levels(std::move(o.levels)) {}  //!bug
    Book& operator=(const Book&) = default;
};
```
```cpp tests
std::vector<Book> v(1);
copies = 0;
for (int i = 0; i < 100; ++i) v.emplace_back();
copies == 0  // growing must not copy
v[0].levels.size() == 100
copies = 0;
Book taken = std::move(v[0]);
copies == 0
taken.levels.size() == 100
```

### Question
The move constructor exists and works. Why does the vector not use it when it moves to a larger block?

### Logic
While a vector grows, its elements are in two places. If a move threw an exception in the middle, some elements would be gone from the old block, and the vector could not go back. So it moves only when the type **promises** that a move cannot fail. Without the promise it copies.

Moving a `std::vector` member cannot throw, so give the promise.

### Code
```cpp
struct Book {
    std::vector<double> levels;
    Book() : levels(100) {}
    Book(const Book& o) : levels(o.levels) { ++copies; }
    Book(Book&& o) noexcept : levels(std::move(o.levels)) {}
    Book& operator=(const Book&) = default;
};
```
If the class did not count its copies, it would need none of these functions. The moves that the compiler writes are `noexcept` whenever all members allow it. That is another reason for the rule of zero.

## Collect without copying
medium | 9 | move, parameters, allocations

A `Batch` collects messages. `add(msg)` stores one. When the caller hands over a temporary or uses `std::move`, the text must not be copied. `take()` returns all collected messages and leaves the batch empty, without copying any of them.

```cpp starter
#include <string>
#include <vector>

class Batch {
public:
    Batch() { messages_.reserve(16); }
    void add(const std::string& msg) { messages_.push_back(msg); }
    std::vector<std::string> take() { return messages_; }
    std::size_t size() const { return messages_.size(); }

private:
    std::vector<std::string> messages_;
};
```
```cpp tests
Batch b;
std::string big(1000, 'x'), other(1000, 'y');
allocs_in([&] { b.add(std::move(big)); }) == 0
allocs_in([&] { b.add(other); }) == 1  // a named string is copied once
other.size() == 1000  // and stays as it was
b.size() == 2
std::vector<std::string> got;
allocs_in([&] { got = b.take(); }) == 0
got.size() == 2
got[0].size() == 1000
b.size() == 0  // empty after take
b.add("again");
b.take() == {"again"}
```

### Question
A caller who does not need the text any more should pay nothing. A caller who still needs it pays for exactly one copy.

### Logic
1. `add` wants to keep the string. Take it by value, so that the caller decides: a named string is copied into the parameter, a moved one is moved.
2. Move the parameter into the vector.
3. `take` moves the vector out of the member. A moved-from vector is only "valid", so make sure that it is empty: exchange it with an empty one.

### Code
```cpp
#include <string>
#include <utility>
#include <vector>

class Batch {
public:
    Batch() { messages_.reserve(16); }
    void add(std::string msg) { messages_.push_back(std::move(msg)); }
    std::vector<std::string> take() { return std::exchange(messages_, {}); }
    std::size_t size() const { return messages_.size(); }

private:
    std::vector<std::string> messages_;
};
```
After `take` the batch has lost its reserved space. In a program that runs in cycles, keep two vectors and swap them: one is filled while the other is processed, and neither has to grow again.

## Forward everything
hard | 13 | templates, perfect forwarding, object pool

Write `Slot<T>`, a place for at most one object **inside** the slot itself, without the heap. `emplace(args...)` builds a `T` from any arguments and passes them on without extra copies. If there is an object already, it is destroyed first. `reset()` destroys the object, `has()` says whether there is one, and `*slot` gives access. The destructor cleans up.

```cpp starter
#include <cstddef>
#include <new>
#include <utility>

template <class T>
class Slot {
public:
    template <class... Args>
    T& emplace(Args&&... args) { return **this; }
    void reset() {}
    bool has() const { return false; }
    T& operator*() { return *reinterpret_cast<T*>(space_); }

private:
    alignas(T) std::byte space_[sizeof(T)]{};
};
```
```cpp tests
struct Probe { int* alive; std::unique_ptr<int> p; int a; Probe(int* n, std::unique_ptr<int> q, int x) : alive(n), p(std::move(q)), a(x) { ++*alive; } Probe(const Probe&) = delete; ~Probe() { --*alive; } };
int alive = 0;
Slot<Probe> s;
s.has() == false
s.emplace(&alive, std::make_unique<int>(7), 3);
s.has() == true
(*s).a == 3
*(*s).p == 7  // the unique_ptr was moved, a copy would not compile
alive == 1
s.emplace(&alive, nullptr, 4);
alive == 1  // the first one was destroyed
(*s).a == 4
s.reset();
alive == 0
s.has() == false
s.reset();
alive == 0  // twice does no harm
{ Slot<Probe> t; t.emplace(&alive, nullptr, 1); }
alive == 0  // the destructor cleans up
allocs_in([] { Slot<int> n; n.emplace(5); }) == 0
leaked_by([] { Slot<std::string> n; n.emplace(500, 'x'); n.emplace("short"); }) == 0
```

### Question
The slot has raw space of the right size. You decide when an object starts to live in it and when it ends.

### Logic
1. Keep a flag that says whether an object lives in the space.
2. `emplace` first destroys an old object. Then it builds the new one **in** the space with placement new: `new (address) T(...)`. The arguments are forwarded, so a temporary is moved and a named object copied.
3. Set the flag only after the construction worked. If it throws, the slot stays empty.
4. `reset` calls the destructor by hand if the flag is set, and clears the flag.
5. The slot's own destructor calls `reset`. Forbid copies.

### Code
```cpp
#include <cstddef>
#include <new>
#include <utility>

template <class T>
class Slot {
public:
    Slot() = default;
    Slot(const Slot&) = delete;
    Slot& operator=(const Slot&) = delete;
    ~Slot() { reset(); }

    template <class... Args>
    T& emplace(Args&&... args) {
        reset();
        T* p = ::new (static_cast<void*>(space_)) T(std::forward<Args>(args)...);
        has_ = true;
        return *p;
    }
    void reset() {
        if (has_) {
            has_ = false;
            (**this).~T();
        }
    }
    bool has() const { return has_; }
    T& operator*() { return *std::launder(reinterpret_cast<T*>(space_)); }

private:
    alignas(T) std::byte space_[sizeof(T)];
    bool has_ = false;
};
```
`std::optional` works like this inside, and so does every object pool. `alignas` matters: a `double` at an odd address is slow on some processors and forbidden on others.
