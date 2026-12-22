---
title: Bits and number tricks
about: Remainders, primes, fast powers and single bits, the small tools that make hard questions short
minutes: 30
---
Some questions look impossible until you know one fact about numbers. This module collects those facts. There are not many, and every one of them is a few lines long.

## Remainders

`a % n` is what remains after dividing, and it always lies between 0 and `n - 1` when both are positive. Everything that goes in circles is a remainder: places in a ring buffer, days of the week, every tenth message.

```py run
print(17 % 5, divmod(17, 5))
print([i % 3 for i in range(8)])
print(-7 % 3, -7 // 3)
```
```out
2 (3, 2)
[0, 1, 2, 0, 1, 2, 0, 1]
2 -3
```

Careful with negative numbers. In Python `-7 % 3` is 2, in C++ it is -1. If you need a result from 0 to `n - 1` in C++, write `((a % n) + n) % n`.

## The common divisor

Two numbers have the same common divisors as the smaller one and the remainder. So replace again and again until the remainder is 0. The idea is more than 2,000 years old and still in use:

```py run
def gcd(a, b):
    while b:
        a, b = b, a % b
        print(a, b)
    return a

gcd(700, 450)
```
```out
450 250
250 200
200 50
50 0
50
```

The library has it: `math.gcd` in Python, `std::gcd` in `<numeric>`. The smallest common multiple is `a * b / gcd(a, b)`. In C++ divide first, `a / gcd(a, b) * b`, so that nothing overflows.

## Primes, all at once

To find all primes up to `n`, do not test each number. Write them all down and cross out the multiples of each prime:

```py run
n = 30
prime = [False, False] + [True] * (n - 1)
for p in range(2, int(n ** 0.5) + 1):
    if prime[p]:
        for m in range(p * p, n + 1, p):
            prime[m] = False
print([i for i, yes in enumerate(prime) if yes])
```
```out
[2, 3, 5, 7, 11, 13, 17, 19, 23, 29]
```

You may begin at `p * p`, because smaller multiples have a smaller factor and are crossed out already. For the same reason you can stop at the root of `n`.

## Fast powers

For `x` to the power of 1,000,000 you do not need a million multiplications. Square, and halve the exponent: `x^10 = (x^2)^5`, and `x^5 = x * (x^2)^2`. Twenty rounds are enough for a million. The same trick works for everything you can multiply, including matrices.

## Bits

A whole number is a row of switches. Each has its own value: 1, 2, 4, 8, 16. Exchanges pack many yes-or-no facts into one number this way:

```py run
HALTED, AUCTION, ODD_LOT, LATE = 1, 2, 4, 8

flags = AUCTION | LATE              # switch on both
print(flags, format(flags, "04b"))
print(bool(flags & LATE), bool(flags & HALTED))
flags &= ~LATE                      # switch one off
flags ^= ODD_LOT                    # turn one over
print(format(flags, "04b"), 1 << 5, 40 >> 3)
```
```out
10 1010
True False
0110 32 5
```

| Expression | Meaning |
|---|---|
| `x & (1 << i)` | is bit `i` on? |
| `x \| (1 << i)` | switch it on |
| `x & ~(1 << i)` | switch it off |
| `x ^ (1 << i)` | turn it over |
| `x & (x - 1)` | switch off the lowest bit that is on |
| `x > 0 and x & (x - 1) == 0` | is it a power of two? |
| `x << k`, `x >> k` | times, or divided by, 2 to the power of `k` |

In C++ `x & 1 == 0` does **not** mean what you think: `==` binds more tightly than `&`, so it compares 1 with 0 first. In Python it is the other way round. Do not learn this by heart. Write brackets: `(x & 1) == 0`.

## XOR: twice is never

`a ^ a` is 0, and the order does not matter. So if you combine many numbers with XOR, everything that appears twice disappears:

```py run
total = 0
for x in [7, 3, 9, 3, 7]:
    total ^= x
print(total)
```
```out
9
```

> These tricks are asked less often than people fear. If one comes up, explain **why** it works. `x & (x - 1)`: subtracting 1 turns the lowest 1 into 0 and all zeros behind it into ones, and the "and" keeps only what was on before.

# Practice

## Read the bits
easy | 5 | bits, tracing
kind: trace

What does this program print?

```py trace
x = 12
print(x & 4, x & 2, x | 3, x ^ 4)
count = 0
while x:
    x = x & (x - 1)
    count += 1
    print(x)
print(count)
```
```out
4 0 15 8
8
0
2
```

### Question
12 is 8 + 4, in bits `1100`. Work with the bits, not with the decimal number.

### Logic
1. `1100 & 0100` is 4. `1100 & 0010` is 0. `1100 | 0011` is `1111`, 15. `1100 ^ 0100` is `1000`, 8.
2. In the loop: 12 & 11 is `1100 & 1011` = `1000`, 8. The lowest 1 is gone.
3. 8 & 7 is `1000 & 0111` = 0. The loop ends.
4. Two rounds, because 12 has two bits that are on.

### Code
The loop runs once for every bit that is on, not once for every bit. In real code use `x.bit_count()` in Python and `std::popcount` in C++.

## The common lot size
easy | 6 | greatest common divisor

All your orders were made of whole lots, but nobody knows the size of a lot any more. Write `largest_lot(quantities)`, which returns the largest number that divides all quantities. Ignore the sign. Zeros do not restrict anything. For an empty list, or only zeros, return 0.

```py starter
def largest_lot(quantities):
    return min(quantities)
```
```py tests
largest_lot([700, 450, 300]) == 50
largest_lot([-200, 300]) == 100
largest_lot([7, 5]) == 1
largest_lot([0, 40]) == 40
largest_lot([]) == 0
largest_lot([0, 0]) == 0
largest_lot([12]) == 12
```
```cpp starter
#include <algorithm>
#include <vector>

int largest_lot(const std::vector<int>& quantities) {
    return quantities.empty() ? 0 : *std::min_element(quantities.begin(), quantities.end());
}
```
```cpp tests
largest_lot({700, 450, 300}) == 50
largest_lot({-200, 300}) == 100
largest_lot({7, 5}) == 1
largest_lot({0, 40}) == 40
largest_lot({}) == 0
largest_lot({0, 0}) == 0
largest_lot({12}) == 12
```

### Question
700, 450 and 300 can all be divided by 50, and by nothing larger.

### Logic
1. The greatest common divisor of many numbers can be computed in pairs: take that of the first two, then of the result and the third, and so on.
2. For a pair, replace `(a, b)` by `(b, a % b)` until `b` is 0.
3. Start with 0. The common divisor of 0 and any number is that number. This handles the first element, the zeros and the empty list at once.

### Code
```py
def largest_lot(quantities):
    lot = 0
    for q in quantities:
        a, b = lot, abs(q)
        while b:
            a, b = b, a % b
        lot = a
    return lot
```
```cpp
#include <numeric>
#include <vector>

int largest_lot(const std::vector<int>& quantities) {
    int lot = 0;
    for (int q : quantities) lot = std::gcd(lot, q);
    return lot;
}
```
`math.gcd(*quantities)` does it in one call. A good starting value, one that changes nothing, saves special cases: 0 for a sum, 1 for a product, 0 for the common divisor.

## Read the flags
easy | 7 | bit flags

A message carries several facts in one number: bit 0 stands for the first name, bit 1 for the second, and so on. Write `decode(value, names)`, which returns the names whose bits are on, in the order of `names`. Bits without a name are ignored.

```py starter
def decode(value, names):
    return []
```
```py tests
N = ["halted", "auction", "odd lot", "late"];
decode(10, N) == ["auction", "late"]
decode(0, N) == []
decode(15, N) == N
decode(16, N) == []  # a bit without a name
decode(17, N) == ["halted"]
```
```cpp starter
#include <cstdint>
#include <string>
#include <vector>

std::vector<std::string> decode(std::uint32_t value, const std::vector<std::string>& names) {
    return {};
}
```
```cpp tests
const std::vector<std::string> N{"halted", "auction", "odd lot", "late"};
decode(10, N) == {"auction", "late"}
decode(0, N).empty()
decode(15, N) == N
decode(16, N).empty()  // a bit without a name
decode(17, N) == {"halted"}
```

### Question
10 is 8 + 2. The bits 1 and 3 are on, and these stand for "auction" and "late".

### Logic
1. Go through the names with their positions.
2. For position `i`, shift the number `i` places to the right. The bit you want is now the last one.
3. Keep only this bit with `& 1`. If it is 1, take the name.

### Code
```py
def decode(value, names):
    return [name for i, name in enumerate(names) if value >> i & 1]
```
```cpp
#include <cstdint>
#include <string>
#include <vector>

std::vector<std::string> decode(std::uint32_t value, const std::vector<std::string>& names) {
    std::vector<std::string> out;
    for (std::size_t i = 0; i < names.size() && i < 32; ++i)
        if (value >> i & 1) out.push_back(names[i]);
    return out;
}
```
In C++, shifting a 32-bit number by 32 or more is undefined, so the loop must stop there. In real code, bits without a name deserve a warning: the exchange may have added something new.

## The order without a partner
medium | 7 | XOR, constant memory
uses: \^

Every order id appears twice in the log, once when it was sent and once when it was confirmed. One id appears only once. Write `unconfirmed(ids)`, which finds it in one pass and with a single number of memory.

```py starter
def unconfirmed(ids):
    for i in ids:
        if ids.count(i) == 1:
            return i
```
```py tests
unconfirmed([7, 3, 9, 3, 7]) == 9
unconfirmed([5]) == 5
unconfirmed([1, 2, 1]) == 2
unconfirmed([0, 4, 4]) == 0
unconfirmed(list(range(1000)) + list(range(999))) == 999
```
```cpp starter
#include <algorithm>
#include <vector>

int unconfirmed(const std::vector<int>& ids) {
    for (int i : ids)
        if (std::count(ids.begin(), ids.end(), i) == 1) return i;
    return 0;
}
```
```cpp tests
unconfirmed({7, 3, 9, 3, 7}) == 9
unconfirmed({5}) == 5
unconfirmed({1, 2, 1}) == 2
unconfirmed({0, 4, 4}) == 0
```

### Question
In 7, 3, 9, 3, 7 only the 9 has no partner. The starter counts each id by going through the whole list, and a set would need memory for half of them.

### Logic
1. XOR of a number with itself is 0, and XOR with 0 changes nothing.
2. The order in which you combine numbers does not matter. So in the XOR of all ids each pair cancels out, wherever its two members stand.
3. What remains is the id without a partner.

### Code
```py
def unconfirmed(ids):
    rest = 0
    for i in ids:
        rest ^= i
    return rest
```
```cpp
#include <vector>

int unconfirmed(const std::vector<int>& ids) {
    int rest = 0;
    for (int i : ids) rest ^= i;
    return rest;
}
```
This only works if exactly one id is alone. With two of them you get their XOR, which tells you in which bits they differ. Split all ids into two groups by one of these bits, and you have the easy question twice.

## A huge power
medium | 9 | fast powers, modulo
avoid: \bpow\b

Write `power(base, exponent, modulus)`, which returns the remainder of `base` to the power of `exponent` when divided by `modulus`. The exponent can be as large as a billion billions. The modulus is between 1 and 2 billion.

```py starter
def power(base, exponent, modulus):
    result = 1
    for _ in range(min(exponent, 1000)):
        result = result * base % modulus
    return result
```
```py tests
power(2, 10, 1000) == 24
power(3, 0, 7) == 1
power(5, 3, 1) == 0  # everything is 0 modulo 1
power(7, 10 ** 18, 1000000007) == power(7, 10 ** 18 % 1000000006, 1000000007)
power(2, 1000000006, 1000000007) == 1
power(1999999999, 2, 2000000000) == 1
```
```cpp starter
long long power(long long base, long long exponent, long long modulus) {
    long long result = 1;
    for (long long i = 0; i < exponent && i < 1000; ++i) result = result * base % modulus;
    return result;
}
```
```cpp tests
power(2, 10, 1000) == 24
power(3, 0, 7) == 1
power(5, 3, 1) == 0  // everything is 0 modulo 1
power(2, 1000000006, 1000000007) == 1
power(7, 1000000000000000000, 1000000007) == power(7, 1000000000000000000 % 1000000006, 1000000007)
power(1999999999, 2, 2000000000) == 1
```

### Question
2 to the power of 10 is 1,024, and the remainder modulo 1,000 is 24. For large exponents the power itself has far too many digits to write down.

### Logic
1. You may take the remainder after **every** multiplication. The final remainder stays the same, and the numbers stay small.
2. Look at the exponent in bits. 10 is `1010`, so `x^10` is `x^8` times `x^2`.
3. Keep a square that is squared in every round: `x`, `x^2`, `x^4`, `x^8`.
4. If the last bit of the exponent is 1, multiply the result by the current square. Then drop this bit.
5. An exponent of a billion billions has 60 bits, so 60 rounds are enough.

### Code
```py
def power(base, exponent, modulus):
    result = 1 % modulus
    square = base % modulus
    while exponent:
        if exponent & 1:
            result = result * square % modulus
        square = square * square % modulus
        exponent >>= 1
    return result
```
```cpp
long long power(long long base, long long exponent, long long modulus) {
    long long result = 1 % modulus, square = base % modulus;
    while (exponent > 0) {
        if (exponent & 1) result = result * square % modulus;
        square = square * square % modulus;
        exponent >>= 1;
    }
    return result;
}
```
In C++ the product of two numbers below 2 billion is below 4 billion billions and fits into a `long long`. For a larger modulus you need `__int128`. In Python the built-in `pow(base, exponent, modulus)` does exactly this.

## How many primes
medium | 9 | sieve, primes

Write `count_primes(n)`, which returns how many primes there are from 2 up to and including `n`.

```py starter
def count_primes(n):
    count = 0
    for x in range(2, n + 1):
        if all(x % d for d in range(2, x)):
            count += 1
    return count
```
```py tests
count_primes(10) == 4  # 2, 3, 5, 7
count_primes(2) == 1
count_primes(1) == 0
count_primes(0) == 0
count_primes(100) == 25
within(0.3, lambda: count_primes(12000))
count_primes(12000) == 1438
```
```cpp starter
int count_primes(int n) {
    int count = 0;
    for (int x = 2; x <= n; ++x) {
        bool prime = true;
        for (int d = 2; d < x && prime; ++d) prime = x % d != 0;
        count += prime;
    }
    return count;
}
```
```cpp tests
count_primes(10) == 4  // 2, 3, 5, 7
count_primes(2) == 1
count_primes(1) == 0
count_primes(0) == 0
count_primes(100) == 25
within(150, [] { count_primes(100000); })
count_primes(100000) == 9592
```

### Question
Up to 10 there are four: 2, 3, 5 and 7. The starter tries every possible divisor of every number.

### Logic
1. Write down all numbers from 0 to `n` and mark them as prime, except 0 and 1.
2. Go through them. If a number is still marked, it is a prime. Cross out all its multiples, beginning with its square.
3. You can stop when the square is larger than `n`.
4. Count what is still marked.

The number of crossings is about `n * log(log(n))`. For `n` up to a hundred million, that is less than three times `n`.

### Code
```py
def count_primes(n):
    if n < 2:
        return 0
    prime = bytearray([1]) * (n + 1)
    prime[0] = prime[1] = 0
    p = 2
    while p * p <= n:
        if prime[p]:
            prime[p * p::p] = bytes(len(range(p * p, n + 1, p)))
        p += 1
    return sum(prime)
```
```cpp
#include <algorithm>
#include <vector>

int count_primes(int n) {
    if (n < 2) return 0;
    std::vector<bool> prime(n + 1, true);
    prime[0] = prime[1] = false;
    for (long long p = 2; p * p <= n; ++p)
        if (prime[p])
            for (long long m = p * p; m <= n; m += p) prime[m] = false;
    return static_cast<int>(std::count(prime.begin(), prime.end(), true));
}
```
To test a **single** number, try the divisors up to its root. The sieve pays off when you need many. In C++ `p` is a `long long`, because `p * p` overflows an `int` from 46,341 on.

## The exact root
hard | 11 | binary search, overflow, exact arithmetic
avoid: sqrt, \*\*, \bpow\b, double, float

Write `whole_root(n)`, which returns the largest whole number whose square is not larger than `n`, for `n` from 0 up to a billion billions. Use whole numbers only: a `double` has 16 digits, and here you need up to 18.

```py starter
def whole_root(n):
    r = 0
    while (r + 1) * (r + 1) <= n and r < 100000:
        r += 1
    return r
```
```py tests
whole_root(0) == 0
whole_root(1) == 1
whole_root(8) == 2
whole_root(9) == 3
whole_root(999999999999999999) == 999999999  # one below a square
whole_root(1000000000000000000) == 1000000000
whole_root(999999998000000001) == 999999999
```
```cpp starter
long long whole_root(long long n) {
    long long r = 0;
    while ((r + 1) * (r + 1) <= n && r < 100000) ++r;
    return r;
}
```
```cpp tests
whole_root(0) == 0
whole_root(1) == 1
whole_root(8) == 2
whole_root(9) == 3
whole_root(999999999999999999) == 999999999  // one below a square
whole_root(1000000000000000000) == 1000000000
whole_root(999999998000000001) == 999999999
```

### Question
The root of 8 is 2.83, so the answer is 2. For a billion billions minus one the true root is 999,999,999.9999999995. A `double` rounds that up to 1,000,000,000, which is wrong by one.

### Logic
1. "Is the square of `r` larger than `n`?" is no, no, no, then yes, yes. So search for the first yes. The answer is the number before it.
2. The answer is at most a billion, because `n` is at most a billion billions. So the first yes lies between 1 and a billion and one.
3. That takes 30 rounds.
4. The square of a billion and one still fits into 64 bits. If you start with `n` as the upper end, the square of the middle overflows.

### Code
```py
def whole_root(n):
    lo, hi = 1, 10 * 100000000 + 1
    while lo < hi:
        mid = (lo + hi) // 2
        if mid * mid > n:
            hi = mid
        else:
            lo = mid + 1
    return lo - 1
```
```cpp
long long whole_root(long long n) {
    long long lo = 1, hi = 1'000'000'001;
    while (lo < hi) {
        const long long mid = lo + (hi - lo) / 2;
        if (mid * mid > n) hi = mid;
        else lo = mid + 1;
    }
    return lo - 1;
}
```
Python has `math.isqrt`, which is exact for numbers of any size. Prices in whole ticks follow the same idea: stay with whole numbers as long as you can, and round once, at the end.
