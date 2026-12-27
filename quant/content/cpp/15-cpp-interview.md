---
title: C++ interview
about: The questions asked for C++ roles in trading, traps to read, and classics to write by hand
minutes: 50
---
C++ interviews at trading firms are special in one way: they go deep. "What does `std::vector` do when it is full?" is followed by "Why does it double?", and then by "When is that a problem?". This lesson collects what comes up most, all of it from the lessons before. Set a clock and answer aloud.

## Questions with a second question

| Question | The answer | What follows |
|---|---|---|
| What happens in `push_back` when the vector is full? | New memory, usually 1.5 to 2 times as large, elements are moved over, old memory is freed | All iterators and references are invalid. `reserve` avoids it |
| `map` or `unordered_map`? | Sorted tree with O(log n), or hash table with O(1) on average | For small tables a sorted vector beats both, because of the cache |
| What does `const` after a method mean? | It promises not to change the object | `mutable` for a cache or a mutex inside |
| `unique_ptr` or `shared_ptr`? | One owner, or a counter with several | The counter is atomic and costs time with every copy |
| What is a move? | Taking over the inside instead of copying it | The source is valid, but its value is not specified |
| Why `noexcept` on a move? | Otherwise `vector` copies when it grows, to be safe | |
| Stack or heap? | Automatic and very fast, or asked for while running | In the hot path nothing is asked for |

## Three sources of traps

Nearly all "what does this print" questions come from one of these three. Check them in this order:

1. **Lifetime.** Does a reference, a `string_view` or an iterator live longer than what it points to?
2. **Copies.** A missing `&`, `auto` without `&`, slicing, a lambda that captures by value.
3. **Types.** `unsigned` that drops below 0, `int` that is divided too early, `char` that is a number.

```cpp run
#include <iostream>
#include <vector>

int main() {
    std::vector<int> v = {1, 2, 3};
    int count = 0;
    auto add = [count]() mutable { return ++count; };
    add();
    add();
    std::cout << count << " " << add() << " ";
    std::cout << (v.size() - 4 > 0 ? "large" : "small") << " ";
    for (auto x : v) x *= 10;
    std::cout << v[0] << "\n";
}
```
```out
line 12: warning: variable 'x' set but not used
0 3 large 1
```

The lambda has its own copy of `count`. `size() - 4` is unsigned and becomes a huge number. And `auto x` is a copy in each round. This last one the compiler notices, and it warns.

## Classics to write by hand

These are asked on a whiteboard, because they show whether somebody has understood memory: a small `vector`, a string class, a `unique_ptr`, a shared counter, a ring buffer. For all of them the same list helps:

1. **What is owned?** Then you need a destructor.
2. **Can it be copied?** If you own memory: copy it, or forbid it.
3. **Can it be moved?** Take over the pointer, and leave the source empty.
4. **Assignment to itself**, and an exception in the middle: does the object stay valid?

If you own nothing directly and only have members such as `vector` and `unique_ptr`, you need none of this. That is the rule of zero, and in real code the right answer.

# Practice

## Follow the second question
medium | 5 | vector, map
kind: match
part: Questions with a second question
labels: true | false

True or false?

```pairs
After a push_back, every reference into the vector may be invalid => true | When it grows, the elements move to new memory
Inserting into a std::map makes iterators to other elements invalid => false | The nodes of the tree stay where they are
Inserting into an unordered_map can make iterators invalid => true | A rehash may happen. References to elements stay valid
clear() on a vector gives the memory back => false | The size becomes 0, the capacity stays
Reading a missing key with [] adds it to the map => true | Use find or contains if you only want to look
A moved-from std::string may be used again after you assign to it => true | It is valid, only its value is not specified
```

### Question
For each container: where do the elements lie, and what makes them move?

### Logic
1. A vector is one block. When it grows, all elements move.
2. A tree and a hash table have a node for each element, and nodes stay.
3. A rehash changes the order of the drawers, not the nodes.

### Code
"When are iterators invalid?" is among the top five questions for C++ roles. Learn it per container.

## Three small traps
medium | 5 | copies, unsigned
kind: trace
part: Three sources of traps

What does this print?

```cpp trace
#include <iostream>
#include <string>
#include <vector>

int main() {
    std::vector<std::string> v = {"a", "b"};
    for (auto s : v) s += "!";
    for (auto& s : v) s += "?";
    std::cout << v[0] << " ";

    int a = 7, b = 2;
    double d = a / b;
    std::cout << d << " ";

    char c = 'A' + 1;
    std::cout << c << " " << 'A' + 1 << "\n";
}
```
```out
a? 3 B 66
```

### Question
Which loop works on copies? In which type is the division done? What type does `'A' + 1` have?

### Logic
1. The first loop changes copies, the second one the elements.
2. 7 / 2 is 3 as whole numbers. Only then does it become a double.
3. `'A' + 1` is an int with the value 66. Put into a char, it is the letter B.

### Code
`std::cout << c + 1` surprises for the same reason. For a character, write `static_cast<char>(c + 1)`.

## The view that lives too long
medium | 6 | lifetime, string_view
kind: bug
part: Three sources of traps

`first_word` should give the first word of a line as a text of its own. With some callers it returns garbage. Click the line with the mistake, then repair the function.

```cpp given
#include <string>
#include <string_view>
```
```cpp buggy
std::string_view first_word(std::string line) { //!bug
    auto space = line.find(' ');
    if (space == std::string::npos) return line;
    return std::string_view(line).substr(0, space);
}
```
```cpp tests
std::string s = "buy one hundred shares of something";
first_word(s) == "buy"
first_word("averyveryverylongsinglewordwithoutspaces") == "averyveryverylongsinglewordwithoutspaces"
first_word("") == ""
std::is_same_v<decltype(first_word(s)), std::string>
```

### Question
Who owns the characters that the view points at? Until when does this owner live?

### Logic
1. `line` is a copy that belongs to the function. It is gone at the end.
2. The view then points at memory that has been freed.
3. Give back a `std::string`, which owns its characters.

### Code
```cpp
std::string first_word(const std::string& line) {
    return line.substr(0, line.find(' '));
}
```
`substr(0, npos)` gives the whole text, so the special case disappears. A function may return a view only if the caller owns the text, for example when it gets a `string_view` itself.

## Your own vector
hard | 20 | memory, rule of five
part: Classics to write by hand

Write a class `Vec` for `int` that manages its own memory with `new[]` and `delete[]`. It has `push_back(x)`, which doubles the memory when it is full (from 0 to 1), `size()`, `capacity()`, `operator[]`, a copy constructor, a move constructor and an assignment. Copies are independent. After a move, the source is empty.

```cpp given
#include <algorithm>
#include <cstddef>
#include <utility>
```
```cpp head
class Vec {
public:
    Vec();
    Vec(const Vec&);
    Vec(Vec&&) noexcept;
    Vec& operator=(Vec);
    ~Vec();
    void push_back(int x);
    std::size_t size() const;
    std::size_t capacity() const;
    int& operator[](std::size_t i);
};
```
```cpp tests
Vec v;
v.capacity() == 0
for (int i = 0; i < 5; ++i) v.push_back(i * i);
v.size() == 5
v.capacity() == 8
v[4] == 16
Vec c = v;
c[0] = 99;
v[0] == 0
Vec m = std::move(c);
m[0] == 99
c.size() == 0
v = m;
v[0] == 99
v = *&v;
v.size() == 5
c.push_back(7);
c[0] == 7
std::is_nothrow_move_constructible_v<Vec>
```

### Question
Which three fields are enough? In which order do you get new memory, copy, and free the old memory?

### Logic
1. Fields: pointer, size, capacity.
2. Growing: ask for new memory first, copy the elements, free the old one, then set the fields.
3. Copy constructor: memory of its own, copy the elements. Move constructor: take over the three fields, and set the source to empty.
4. `operator=(Vec other)` takes its parameter **by value** and swaps with it. That covers copy, move and assignment to itself in one line.

### Code
```cpp
class Vec {
    int* data_ = nullptr;
    std::size_t size_ = 0, cap_ = 0;

public:
    Vec() = default;

    Vec(const Vec& o) : data_(o.size_ ? new int[o.size_] : nullptr), size_(o.size_), cap_(o.size_) {
        std::copy(o.data_, o.data_ + size_, data_);
    }

    Vec(Vec&& o) noexcept
        : data_(std::exchange(o.data_, nullptr)), size_(std::exchange(o.size_, 0)), cap_(std::exchange(o.cap_, 0)) {}

    Vec& operator=(Vec o) {
        std::swap(data_, o.data_);
        std::swap(size_, o.size_);
        std::swap(cap_, o.cap_);
        return *this;
    }

    ~Vec() { delete[] data_; }

    void push_back(int x) {
        if (size_ == cap_) {
            std::size_t cap = cap_ ? cap_ * 2 : 1;
            int* bigger = new int[cap];
            std::copy(data_, data_ + size_, bigger);
            delete[] data_;
            data_ = bigger;
            cap_ = cap;
        }
        data_[size_++] = x;
    }

    std::size_t size() const { return size_; }
    std::size_t capacity() const { return cap_; }
    int& operator[](std::size_t i) { return data_[i]; }
};
```
Second question: "Why double, and not add 10?" With doubling, each element is moved only about once or twice on average, so `push_back` costs O(1) on average. With plus 10, n elements cost about n * n / 20 moves. The real vector uses memory without constructed objects, and that is worth mentioning.

## A shared counter
hard | 18 | shared_ptr, memory
part: Classics to write by hand

Write `Shared`, a simple `shared_ptr` for `int`. It is made from a `new int`. Copies share the number and a counter. `use_count()` gives the number of owners, `*p` the value. The last owner frees both. An empty one (`Shared()`) has a count of 0. Threads do not matter here.

```cpp given
#include <utility>
```
```cpp head
class Shared {
public:
    Shared();
    explicit Shared(int* p);
    Shared(const Shared&);
    Shared& operator=(const Shared&);
    ~Shared();
    int& operator*() const;
    int use_count() const;
};
```
```cpp tests
Shared a(new int(5));
a.use_count() == 1
int inside = 0;
{ Shared b = a; *b = 6; inside = a.use_count(); }
inside == 2
a.use_count() == 1
*a == 6
Shared c;
c.use_count() == 0
c = a;
c.use_count() == 2
c = c;
c.use_count() == 2
Shared d(new int(1));
d = a;
a.use_count() == 3
*d == 6
```

### Question
Where must the counter live, so that all owners see the same one? What does an assignment do with the old value?

### Logic
1. The counter is an `int` on the heap, and every owner has a pointer to it.
2. Copy: take over both pointers, and raise the counter.
3. Destructor: lower the counter, and free both when it reaches 0.
4. Assignment: make a copy of the other one, then swap. The old value is let go by the destructor of the copy.

### Code
```cpp
class Shared {
    int* p_ = nullptr;
    int* n_ = nullptr;

public:
    Shared() = default;
    explicit Shared(int* p) : p_(p), n_(new int(1)) {}
    Shared(const Shared& o) : p_(o.p_), n_(o.n_) {
        if (n_) ++*n_;
    }

    Shared& operator=(const Shared& o) {
        Shared copy(o);
        std::swap(p_, copy.p_);
        std::swap(n_, copy.n_);
        return *this;
    }

    ~Shared() {
        if (n_ && --*n_ == 0) {
            delete p_;
            delete n_;
        }
    }

    int& operator*() const { return *p_; }
    int use_count() const { return n_ ? *n_ : 0; }
};
```
Second question: "What is different in the real one?" The counter is atomic, there is a second counter for `weak_ptr`, and `make_shared` puts value and counters into one block. If `new int(1)` for the counter throws, this simple version loses `p`. Say that, too.

## Turn the words around
medium | 10 | strings, two pointers
part: Classics to write by hand

Write `turn_words(text)`, which turns the order of the words around **in the same memory**, without a second text. `"buy at market"` becomes `"market at buy"`. Between words there is exactly one space, and none at the ends.

```cpp given
#include <algorithm>
#include <string>
```
```cpp head
void turn_words(std::string& text)
```
```cpp tests
std::string a = "buy at market";
turn_words(a);
a == "market at buy"
std::string b = "one";
turn_words(b);
b == "one"
std::string c;
turn_words(c);
c.empty()
std::string d = "a bc";
turn_words(d);
d == "bc a"
```

### Question
What do you get if you turn around the whole text letter by letter? What is still wrong with it then?

### Logic
1. Reverse the whole text: `"tekram ta yub"`. The words are in the right order, but each one is backwards.
2. Reverse each word on its own.
3. A word ends at a space or at the end of the text.

### Code
```cpp
void turn_words(std::string& text) {
    std::reverse(text.begin(), text.end());
    auto start = text.begin();
    while (start != text.end()) {
        auto stop = std::find(start, text.end(), ' ');
        std::reverse(start, stop);
        start = stop == text.end() ? stop : stop + 1;
    }
}
```
You know this trick from rotating an array: reverse everything, then the parts. It needs O(n) time and no extra memory.

## What costs time here
medium | 5 | performance
kind: choice
part: Questions with a second question

This function runs a million times per second. What do you change first?

```cpp
int total(std::vector<int> v) {
    int sum = 0;
    for (int i = 0; i < v.size(); i++) sum += v[i];
    return sum;
}
```

```choices
+ Take v by const reference | Every call copies the whole vector, with new memory from the heap
- Write ++i instead of i++ | For an int the compiler makes the same code of both
- Store v.size() in a variable first | The compiler does that by itself in such a simple loop
- Use a pointer instead of v[i] | The machine code is the same
```

### Question
Which line does the most work without anybody noticing?

### Logic
1. A parameter by value copies.
2. A copy of a vector asks for memory and copies every element.
3. The other three are cosmetics.

### Code
Always look for memory from the heap first, then for work that is done twice, and only then for small things. And measure before and after.

## Which one is safe
hard | 6 | lifetime, iterators
kind: choice
part: Three sources of traps

`std::vector<int> v = {1, 2, 3, 4};` Which piece of code is correct and removes all even numbers?

```choices
+ std::erase_if(v, [](int x) { return x % 2 == 0; }); | One call since C++20, and no iterator in your hands
- for (auto it = v.begin(); it != v.end(); ++it) if (*it % 2 == 0) v.erase(it); | After erase, it is invalid. With 2, 4 in a row it also skips one
- std::remove_if(v.begin(), v.end(), [](int x) { return x % 2 == 0; }); | It only moves the good ones to the front. The size stays 4
- for (int& x : v) if (x % 2 == 0) v.pop_back(); | It removes at the end while going through, and the wrong ones
```

### Question
What does `erase` do to the iterator? And what does `remove_if` give back?

### Logic
1. `erase` returns the next valid iterator. If you do not use it, you go on with an invalid one.
2. `remove_if` gives back the new end. Without an `erase` behind it, nothing is removed.
3. `erase_if` does both.

### Code
Before C++20 the two are combined: `v.erase(std::remove_if(...), v.end())`. This "erase-remove idiom" is still a favourite question.
