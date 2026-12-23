---
title: Threads and atomics
about: Data races, locks, waiting, and handing data from one thread to another without a lock
minutes: 45
---
A trading system does several things at the same time: read the market, decide, send orders, write logs. Threads share memory, and that is what makes them fast and dangerous. A mistake here may show up once a week. So you need rules, not luck.

A browser page cannot start C++ threads. The examples in this module were recorded on a real machine, and each has a link to run it online. The practice questions work here as usual.

## The race

```cpp native races
#include <iostream>
#include <thread>

int position = 0;

[[gnu::noinline]] void on_fill(int qty) { position += qty; }

int main() {
    auto work = [] { for (int i = 0; i < 1'000'000; ++i) on_fill(1); };
    {
        std::jthread a(work), b(work);
    }                                       // both have finished here
    std::cout << position << "\n";
}
```
```out 84cfb8
1246301
```

Two million fills, and hundreds of thousands are lost. `position += qty` is three steps: read, add, write. If both threads read 5, both write 6.

When two threads use the same variable, at least one of them writes, and nothing orders the two, that is a **data race**. In C++ this is undefined behaviour. It is not only a wrong number: the compiler may assume it never happens.

`volatile` does not help. It is meant for hardware registers and says nothing about threads.

## A lock

```cpp native
#include <iostream>
#include <mutex>
#include <thread>

class Position {
public:
    void on_fill(int qty) {
        std::lock_guard lock(mutex_);        // released at the end of the scope
        qty_ += qty;
        volume_ += qty > 0 ? qty : -qty;
    }
    std::pair<int, int> read() const {
        std::lock_guard lock(mutex_);
        return {qty_, volume_};
    }
private:
    mutable std::mutex mutex_;
    int qty_ = 0, volume_ = 0;               // only touched under mutex_
};

int main() {
    Position p;
    {
        std::jthread a([&] { for (int i = 0; i < 100'000; ++i) p.on_fill(1); });
        std::jthread b([&] { for (int i = 0; i < 100'000; ++i) p.on_fill(-1); });
    }
    const auto [qty, volume] = p.read();
    std::cout << qty << " " << volume << "\n";
}
```
```out c60ff9
0 200000
```

- Every access takes the lock, also the reading ones. A reader without the lock could see a new `qty_` with an old `volume_`.
- The lock protects **a rule about the data**, here "both numbers belong together". Two functions that each lock are not one safe step together: between "is there enough?" and "take it", somebody else can take it.
- Keep the locked part short. Do not call unknown code, write files or send messages while you hold a lock.

## Two locks

If one thread takes A and then B, and another takes B and then A, both can end up waiting forever. That is a **deadlock**. `std::scoped_lock` takes several at once in a safe way:

```cpp
void transfer(Account& from, Account& to, long cents) {
    if (&from == &to) return;                          // the same lock twice would hang
    std::scoped_lock lock(from.mutex, to.mutex);
    from.cash -= cents;
    to.cash += cents;
}
```

The other cure is a fixed order, for example always the smaller account number first.

## Waiting for something

A thread that waits for work should sleep, not look again and again. A condition variable does that:

```cpp native
#include <condition_variable>
#include <deque>
#include <iostream>
#include <mutex>
#include <optional>
#include <thread>

class Queue {
public:
    void push(int x) {
        { std::lock_guard lock(mutex_); items_.push_back(x); }
        ready_.notify_one();
    }
    void close() {
        { std::lock_guard lock(mutex_); closed_ = true; }
        ready_.notify_all();
    }
    std::optional<int> pop() {
        std::unique_lock lock(mutex_);
        ready_.wait(lock, [this] { return !items_.empty() || closed_; });
        if (items_.empty()) return std::nullopt;        // closed, and nothing left
        const int x = items_.front();
        items_.pop_front();
        return x;
    }
private:
    std::mutex mutex_;
    std::condition_variable ready_;
    std::deque<int> items_;
    bool closed_ = false;
};

int main() {
    Queue q;
    long sum = 0;
    {
        std::jthread consumer([&] { while (const auto x = q.pop()) sum += *x; });
        for (int i = 1; i <= 1000; ++i) q.push(i);
        q.close();
    }
    std::cout << sum << "\n";
}
```
```out 161fdd
500500
```

`wait` gives the lock back while it sleeps and takes it again when it wakes up. It can wake up without a reason, or another thread may have been faster. So always wait with a condition, never with a bare `wait(lock)`.

## Atomics

For a single number a lock is more than you need. Operations on a `std::atomic` cannot be torn apart:

```cpp native
#include <atomic>
#include <iostream>
#include <thread>

int main() {
    std::atomic<int> right = 0, wrong = 0;
    {
        auto work = [&] {
            for (int i = 0; i < 1'000'000; ++i) {
                right.fetch_add(1);
                wrong = wrong + 1;          // two atomic steps, and a gap between them
            }
        };
        std::jthread a(work), b(work);
    }
    std::cout << right << (wrong < 2'000'000 ? ", but wrong has lost some\n" : "\n");
}
```
```out 1057da
2000000, but wrong has lost some
```

The second line has no data race, every step is atomic. It is still wrong. That is a **race condition**: the result depends on the timing. No tool can find it for you, because only you know what the result should be.

When the new value depends on the old one in a way that `fetch_add` cannot express, use `compare_exchange`: "if it is still what I saw, replace it, otherwise tell me what it is now". Then try again in a loop.

## Order between threads

Processors and compilers reorder reads and writes, as long as **one** thread cannot notice. Another thread can. To hand over data, the writer publishes with *release* and the reader looks with *acquire*:

```cpp native
#include <atomic>
#include <iostream>
#include <thread>

double price = 0;                                   // plain data
std::atomic<bool> ready = false;

int main() {
    std::jthread writer([] {
        price = 190.25;
        ready.store(true, std::memory_order_release);     // everything above is visible first
    });
    std::jthread reader([] {
        while (!ready.load(std::memory_order_acquire)) {}
        std::cout << price << "\n";                       // sees 190.25, always
    });
}
```
```out 1a72d2
190.25
```

| Order | Meaning | Use |
|---|---|---|
| `relaxed` | only the operation itself is atomic | counters, statistics |
| `release` / `acquire` | what was written before the store is visible after the load | hand over data |
| `seq_cst` | one order for all threads, the default | whenever you are not sure |

Start with the default. Weaken it only where you have measured a gain and can explain why it is still right.

## What it costs

Measured on a cloud server with four cores at 2.3 GHz, in nanoseconds for one operation:

| Operation | One thread | Four threads |
|---|---|---|
| `fetch_add` on one atomic | 6 | 110 |
| lock, add, unlock | 18 | 190 |
| four atomics, one per thread, side by side | 6 | 110 |
| four atomics, each on its own cache line | 6 | 6 to 10 |

The third line is a surprise: nobody shares a variable, but it is as slow as sharing. Memory moves between cores in **cache lines** of 64 bytes. Neighbours on one line slow each other down. This is **false sharing**, and `alignas(64)` cures it.

The best way to share is not to. Give each thread its own data, and combine the results at the end.

## Tools

`std::jthread` joins in its destructor and can be asked to stop. A `std::thread` that is destroyed without `join` ends the program. Run your tests with `-fsanitize=thread`. It finds data races that happen in the run, even when the result was right by luck.

> A classic pair: "data race" and "race condition". The first is unprotected access to memory and is undefined behaviour. The second is wrong logic about timing, and it exists in databases and web services as well. The atomic counter above has the second without the first.

# Practice

## One fill is lost
easy | 5 | data race, lost update
kind: interleave

Two threads each add their fill to the same position. Run the steps in an order in which one of the fills gets lost.

```threads
shared position = 0
shared a = null
shared b = null
goal Both fills are booked, but the position ends below 150.
thread A
a = position | read position into a register
a = a + 100 | add 100 in the register
position = a | write the register back
thread B
b = position | read position into a register
b = b + 50 | add 50 in the register
position = b | write the register back
broken when position !== 150
```

### Question
A single `position += 100` is three steps for the processor. What must happen between the read and the write of one thread?

### Logic
1. Let A read the 0.
2. Before A writes, let B read as well. It also sees 0.
3. Now both add and both write. The second write replaces the first.

The final value is that of the thread that wrote last. The other fill has disappeared.

### Code
```cpp
#include <atomic>

std::atomic<int> position = 0;

void on_fill(int qty) {
    position.fetch_add(qty);        // read, add and write in one step
}
```
A mutex works too, and you need one as soon as a second value belongs to the position.

## Ready too early
medium | 6 | memory order, publishing
kind: interleave

One thread writes a price and then sets a flag. Without the right memory order, the flag can become visible **before** the price. The steps of the writer are listed as another thread may see them. Find an order in which the reader uses a price that is not there yet.

```threads
shared price = 0
shared ready = false
shared used = null
goal The reader sees the flag and works with a price of 0.
thread writer
ready = true | ready = true, already visible to others
price = 190 | price = 190, visible a little later
thread reader
[ready] ready = ready | while (!ready) {} has ended
used = price | send an order at price
broken when used === 0
```

### Question
The reader waits for the flag. When is it allowed to go on, and what does it find?

### Logic
1. The flag becomes visible first.
2. The reader's loop ends at once.
3. It reads the price before that is visible, and gets 0.

In the source code the writer sets the price first. Without an order between the threads, that does not count for the reader. A store with `release`, together with a load with `acquire`, promises: whoever sees the flag also sees everything that was written before it.

### Code
```cpp
#include <atomic>

double price = 0;
std::atomic<bool> ready = false;

void publish(double p) {
    price = p;
    ready.store(true, std::memory_order_release);
}

double wait_for_price() {
    while (!ready.load(std::memory_order_acquire)) {}
    return price;
}
```
On ordinary Intel and AMD processors a store does not overtake another store, so the mistake often stays hidden there. The compiler may still swap the two. On ARM, which is in phones, Macs and many cloud servers, the processor does it as well.

## Wait for a job
medium | 9 | condition variables, queues
kind: order

Put the lines of `pop` in order. It waits until there is a job or the queue was closed. After closing, the jobs that are left are still handed out, and only then comes `nullopt`. Two lines do not belong.

```cpp given
#include <condition_variable>
#include <deque>
#include <mutex>
#include <optional>

class Jobs {
public:
    void push(int job) {
        { std::lock_guard lock(mutex_); jobs_.push_back(job); }
        ready_.notify_one();
    }
    void close() {
        { std::lock_guard lock(mutex_); closed_ = true; }
        ready_.notify_all();
    }
    std::optional<int> pop();

private:
    std::mutex mutex_;
    std::condition_variable ready_;
    std::deque<int> jobs_;
    bool closed_ = false;
};
```
```cpp extra
    std::lock_guard lock(mutex_);
    if (closed_) return std::nullopt;
```
```cpp tests
Jobs q;
q.push(1);
q.push(2);
q.pop() == 1
q.close();
q.pop() == 2  // still there after closing
q.pop() == std::nullopt
q.pop() == std::nullopt
```

### Question
Three things can be true when `pop` wakes up: there is a job, the queue is closed but jobs are left, or it is closed and empty. Which line deals with which case?

### Logic
1. Take the lock in a form that `wait` can open and close again. That is `unique_lock`, not `lock_guard`.
2. Wait until there is a job or the queue is closed.
3. If there is nothing in the queue now, it must have been closed. Return nothing.
4. Otherwise take the first job out and return it. This also happens when the queue is closed, so no job is lost.

### Code
```cpp
std::optional<int> Jobs::pop() {
    std::unique_lock lock(mutex_);
    ready_.wait(lock, [this] { return !jobs_.empty() || closed_; });
    if (jobs_.empty()) return std::nullopt;
    const int job = jobs_.front();
    jobs_.pop_front();
    return job;
}
```
Asking `closed_` instead of `jobs_.empty()` after the wait throws away the jobs that are left. In a trading system these could be the last cancels of the day.

## Woken up for nothing
medium | 9 | condition variables, spurious wake-up, debugging
kind: bug

`take` waits for a number and returns it. In rare cases the program crashes on an empty queue. The test below uses a condition variable that sometimes wakes up without a reason, as real ones may do. Click the line that is wrong, then fix the function.

```cpp given
#include <deque>
#include <functional>
#include <mutex>
#include <stdexcept>
#include <vector>

struct Signal {                                   // stands for std::condition_variable
    std::vector<std::function<void()>> while_asleep;     // what happens during each wait
    std::size_t waits = 0;
    void wait(std::unique_lock<std::mutex>& lock) {
        if (waits == while_asleep.size()) throw std::logic_error("waits forever");
        lock.unlock();
        while_asleep[waits++]();
        lock.lock();
    }
};

struct Inbox {
    std::mutex mutex;
    Signal ready;
    std::deque<int> items;
};
```
```cpp buggy
int take(Inbox& in) {
    std::unique_lock lock(in.mutex);
    if (in.items.empty())  //!bug
        in.ready.wait(lock);
    const int x = in.items.at(0);
    in.items.pop_front();
    return x;
}
```
```cpp tests
Inbox a;
a.items = {7};
take(a) == 7
a.ready.waits == 0  // something was there, no need to wait
Inbox b;
b.ready.while_asleep = {[&] { b.items.push_back(8); }};
take(b) == 8
Inbox c;
c.ready.while_asleep = {[] {}, [] {}, [&] { c.items.push_back(9); }};
take(c) == 9  // woken up twice for nothing
c.ready.waits == 3
```

### Question
`wait` has returned. What does that tell you about the queue?

### Logic
Nothing. The thread may have woken up without a reason, which the standard allows. Or a second consumer was faster and has taken the item. "I was woken up" and "there is something" are two different statements.

So ask again after every wake-up. An `if` asks once, a `while` asks until it is true.

### Code
```cpp
int take(Inbox& in) {
    std::unique_lock lock(in.mutex);
    while (in.items.empty()) in.ready.wait(lock);
    const int x = in.items.at(0);
    in.items.pop_front();
    return x;
}
```
With the real `std::condition_variable` write `ready.wait(lock, [&] { return !items.empty(); })`. This form contains the loop, so you cannot forget it.

## Room for eight counters
easy | 5 | cache lines, false sharing
kind: number
answer: 512
unit: bytes

Eight threads each count messages in their own `std::atomic<long>` of 8 bytes. All counters are in one array that starts at the beginning of a cache line. A cache line has 64 bytes. How large must the array be so that no two threads share a line?

### Question
Packed closely, all eight counters fit into one line, 8 times 8 bytes, and every thread slows down all others.

### Logic
1. No two counters may be on the same line, so each needs a line of its own.
2. Of each line only 8 bytes are used, 56 are empty on purpose.
3. Eight lines of 64 bytes.

### Code
```cpp
#include <atomic>
#include <iostream>

struct alignas(64) Counter { std::atomic<long> n{0}; };

int main() {
    std::cout << sizeof(Counter[8]) << "\n";
}
```
`alignas(64)` also makes the size of the struct a multiple of 64, so an array of them works. In the table above this changes 110 nanoseconds into less than 10.

## The highest price without a lock
hard | 12 | compare_exchange, lock-free

Several threads report prices, and an atomic holds the highest one. Write `raise_to(high, price)`: afterwards `high` must be at least `price`, and it must never go down. Use `load` and `compare_exchange_weak`.

`compare_exchange_weak(expected, desired)` stores `desired` only if the value is still equal to `expected`, and returns whether it did. If not, it writes the current value into `expected`. It may also fail for no reason.

The checks use an atomic in which "another thread" changes the value at the worst moment.

```cpp given
#include <atomic>
#include <functional>
#include <vector>

struct Busy {                                     // behaves like std::atomic<long>
    long value;
    std::vector<std::function<void(long&)>> others;      // what other threads do before each exchange
    int tries = 0;
    long load() const { return value; }
    bool compare_exchange_weak(long& expected, long desired) {
        const std::size_t i = tries++;
        if (i < others.size()) others[i](value);
        if (i < others.size() && value == expected) return false;      // fails for no reason
        if (value != expected) { expected = value; return false; }
        value = desired;
        return true;
    }
};
```
```cpp starter
template <class Atomic>
void raise_to(Atomic& high, long price) {
    long seen = high.load();
    if (seen < price) high.compare_exchange_weak(seen, price);
}
```
```cpp tests
std::atomic<long> h{100};
raise_to(h, 120);
h.load() == 120
raise_to(h, 110);
h.load() == 120  // never down
Busy a{100, {[](long& v) { v = 130; }}};
raise_to(a, 120);
a.value == 130  // somebody else was higher in the meantime
Busy b{100, {[](long& v) { v = 110; }}};
raise_to(b, 120);
b.value == 120  // somebody else was faster, but lower
Busy c{100, {[](long&) {}, [](long&) {}}};
raise_to(c, 120);
c.value == 120  // failed twice for no reason
Busy d{100, {}};
raise_to(d, 90);
d.tries == 0  // nothing to do, so do not write
```
```cpp alt
template <class Atomic>
void raise_to(Atomic& high, long price) {
    long seen = high.load();
    for (;;) {
        if (seen >= price) return;
        if (high.compare_exchange_weak(seen, price)) return;
    }
}
```

### Question
You see 100 and want to write 120. In between, another thread writes 130. If you now simply write your 120, the highest price goes **down**.

### Logic
1. Load the value you see.
2. As long as your price is higher than what you see, try to exchange.
3. If the exchange works, you are done.
4. If it fails, `expected` now holds the value of the other thread. Ask the question again with this value: is my price still higher?
5. If it is not, there is nothing to do any more.

### Code
```cpp
template <class Atomic>
void raise_to(Atomic& high, long price) {
    long seen = high.load();
    while (seen < price && !high.compare_exchange_weak(seen, price)) {}
}
```
Every lock-free update has this form: read, compute, try, and start over if somebody was faster. The part people forget is to check the condition **again** after a failure.

## One queue, two threads
hard | 18 | lock-free, ring buffer, memory order, interview
uses: memory_order_release, memory_order_acquire

One thread only pushes, another one only pops. Write `SpscQueue<T, N>` for this case, without a lock and without the heap. `N` is a power of two. `push` returns `false` when it is full, `pop` returns `nullopt` when it is empty.

Write the memory orders explicitly. The checks here run in one thread, so they prove the logic but not the orders. Read the explanation for that part.

```cpp starter
#include <array>
#include <atomic>
#include <cstddef>
#include <optional>

template <class T, std::size_t N>
class SpscQueue {
public:
    bool push(const T& x) { return false; }
    std::optional<T> pop() { return std::nullopt; }

private:
    std::array<T, N> data_{};
    alignas(64) std::atomic<std::size_t> head_{0};   // next to read, written by the consumer
    alignas(64) std::atomic<std::size_t> tail_{0};   // next to write, written by the producer
};
```
```cpp tests
SpscQueue<int, 4> q;
q.pop() == std::nullopt
(q.push(1) && q.push(2) && q.push(3) && q.push(4)) == true
q.push(5) == false
q.pop() == 1
q.push(5) == true
q.pop() == 2
q.pop() == 3
q.pop() == 4
q.pop() == 5
q.pop() == std::nullopt
bool ok = true;
for (int i = 0; i < 1000; ++i) ok = ok && q.push(i) && q.pop() == i;
ok == true
allocs_in([] { SpscQueue<int, 256> p; p.push(1); p.pop(); }) == 0
sizeof(SpscQueue<char, 2>) >= 128  // the two counters are on different cache lines
```

### Question
Each counter is written by one side only: `tail_` by the producer, `head_` by the consumer. The other side only reads it. That is why no lock is needed.

### Logic
1. `push`: read your own `tail_`. Nobody else writes it, so `relaxed` is enough.
2. Read the other side's `head_` with **acquire**. If the distance is `N`, the queue is full.
3. Write the element into its place. Then store `tail_ + 1` with **release**. This is the moment when the consumer may see the element.
4. `pop` is the mirror image: own `head_` relaxed, `tail_` with acquire. If they are equal, the queue is empty.
5. Take the element out, then store `head_ + 1` with release. This is the moment when the producer may use the place again.
6. The counters only go up. The place is the counter `& (N - 1)`.

### Code
```cpp
#include <array>
#include <atomic>
#include <cstddef>
#include <optional>

template <class T, std::size_t N>
class SpscQueue {
    static_assert(N > 0 && (N & (N - 1)) == 0, "N must be a power of two");

public:
    bool push(const T& x) {
        const auto tail = tail_.load(std::memory_order_relaxed);
        if (tail - head_.load(std::memory_order_acquire) == N) return false;
        data_[tail & (N - 1)] = x;
        tail_.store(tail + 1, std::memory_order_release);
        return true;
    }
    std::optional<T> pop() {
        const auto head = head_.load(std::memory_order_relaxed);
        if (head == tail_.load(std::memory_order_acquire)) return std::nullopt;
        const T x = data_[head & (N - 1)];
        head_.store(head + 1, std::memory_order_release);
        return x;
    }

private:
    std::array<T, N> data_{};
    alignas(64) std::atomic<std::size_t> head_{0};
    alignas(64) std::atomic<std::size_t> tail_{0};
};
```
This is one of the most common questions for low-latency roles. Expect three follow-ups. Why release and acquire? Without them the consumer could see the new `tail_` before the element. Why `alignas(64)`? Without it the two sides share a cache line. What if there are two producers? Then this queue is wrong, because both would write to the same place.
