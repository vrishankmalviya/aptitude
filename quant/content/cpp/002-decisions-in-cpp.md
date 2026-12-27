---
title: Decisions
about: Compare values, let the program choose with if and else, and join conditions
minutes: 20
---
Until now every line of your programs ran, one after the other. Now the program chooses: buy or wait, accept the order or refuse it. Almost every mistake in trading code sits in a condition, at the exact limit. So you also learn to test that limit.

## Compare two values

A comparison is a question with the answer true or false. The answer is a value of the type `bool`:

```cpp run
#include <iostream>

int main() {
    int price = 100;
    bool cheap = price < 90;
    std::cout << cheap << "\n";
    std::cout << (price == 100) << " " << (price != 100) << " " << (price >= 100) << "\n";
}
```
```out
0
1 0 1
```

| Sign | Asks |
|---|---|
| `==` | are both equal? |
| `!=` | are they different? |
| `<` and `>` | is it smaller, is it larger? |
| `<=` and `>=` | smaller or equal, larger or equal? |

`=` puts a value into a box, `==` asks a question. Mixing them up is the oldest mistake in C++, and the compiler often says nothing.

## if and else

```cpp run
#include <iostream>
#include <string>

std::string advice(int price) {
    if (price < 90) {
        return "buy";
    } else if (price > 110) {
        return "sell";
    } else {
        return "wait";
    }
}

int main() {
    std::cout << advice(80) << " " << advice(120) << " " << advice(100) << "\n";
    std::cout << advice(90) << "\n";
}
```
```out
buy sell wait
wait
```

- The condition stands in round brackets. If it is true, the block in `{ }` behind it runs.
- `else if` is only asked when everything above it was false.
- `else` catches everything that is left. You may leave it out when nothing should happen.
- Only **one** of the blocks runs, the first one that fits. So the order matters.

Look at the last line of the output. 90 is not below 90, so the answer is "wait". When you test a condition, always try three values: just below the limit, exactly at it, and just above.

## Join conditions

```cpp run
#include <iostream>

bool allowed(int quantity, bool market_open, bool is_admin) {
    return quantity > 0 && (market_open || is_admin);
}

int main() {
    std::cout << allowed(10, true, false) << allowed(10, false, false) << allowed(10, false, true) << allowed(0, true, true) << "\n";
}
```
```out
1010
```

- `&&` means **and**: both sides must be true.
- `||` means **or**: one true side is enough, and both may be true.
- `!` means **not**: `!market_open` is true when the market is closed.
- `&&` binds more tightly than `||`. Write brackets anyway, then nobody has to remember it.

"Between 90 and 110" needs two questions: `price >= 90 && price <= 110`. The short form `90 <= price <= 110` from school compiles, but it is always true. C++ first works out `90 <= price`, gets 0 or 1, and then asks whether that is at most 110.

C++ stops as soon as the answer is certain. In `quantity != 0 && total / quantity > 5` nothing is divided when the quantity is 0. The first question protects the second one.

## Choose one of two values

For a small choice there is a short form, `condition ? value if true : value if false`:

```cpp run
#include <iostream>

int larger(int a, int b) {
    return a > b ? a : b;
}

int main() {
    std::cout << larger(3, 9) << " " << larger(7, 7) << "\n";
}
```
```out
9 7
```

Read it as "is a larger than b? Then a, otherwise b". Use it only when it fits into one short line.

When one value is compared with several fixed ones, `switch` reads better than a chain of `else if`:

```cpp run
#include <iostream>

int sign(char side) {
    switch (side) {
        case 'B': return 1;
        case 'S': return -1;
        default: return 0;
    }
}

int main() {
    std::cout << sign('B') << " " << sign('S') << " " << sign('x') << "\n";
}
```
```out
1 -1 0
```

Each `case` here ends with `return`. If it does not, it needs a `break;`, or the program simply runs on into the next case.

# Practice

## True or false
easy | 3 | comparisons
kind: trace
part: Compare two values

What does this print? Remember how a `bool` looks when it is printed.

```cpp trace
#include <iostream>

int main() {
    int a = 5;
    int b = 7;
    std::cout << (a < b) << (a == b) << (a != b) << (a >= 5) << "\n";
}
```
```out
1011
```

### Question
Answer four small questions, one after the other, each with 1 for true or 0 for false.

### Logic
1. 5 is smaller than 7.
2. 5 is not equal to 7, so `==` is false and `!=` is true.
3. `>=` is also true when both are equal.

### Code
Nothing stands between the four answers, so they are printed as one row of digits.

## Is it even
easy | 3 | comparisons, remainder
part: Compare two values

Write `is_even(n)`, which is true when a number can be divided by 2 without a rest.

```cpp head
bool is_even(int n)
```
```cpp tests
is_even(4) == true
is_even(7) == false
is_even(0) == true
is_even(-3) == false
```

### Question
What is left when you divide 4 by 2, and what is left for 7?

### Logic
1. `n % 2` is the rest.
2. The number is even when this rest is equal to 0.
3. The comparison is already a `bool`, so you can return it directly.

### Code
```cpp
bool is_even(int n) {
    return n % 2 == 0;
}
```
You do not need `if (n % 2 == 0) return true; else return false;`. The comparison itself is the answer. Asking `n % 2 == 1` instead is a trap: for -3 the rest is -1.

## Every number is large
easy | 5 | conditions
kind: bug
part: if and else

`size_name` should say "small" below 100 shares, "medium" from 100 to 999, and "large" from 1000 on. For 5000 it says "medium". Click the line with the mistake, then repair the function.

```cpp given
#include <string>
```
```cpp buggy
std::string size_name(int shares) {
    if (shares < 100) {
        return "small";
    } else if (shares >= 100) { //!bug
        return "medium";
    } else {
        return "large";
    }
}
```
```cpp tests
size_name(5000) == "large"
size_name(99) == "small"
size_name(100) == "medium"
size_name(999) == "medium"
size_name(1000) == "large"
```

### Question
Which block does 5000 reach first? Can any number ever reach the last block?

### Logic
1. The blocks are asked from top to bottom, and the first one that fits wins.
2. 5000 is at least 100, so it stops at "medium".
3. The second question has to ask for the upper limit. That it is at least 100 is already known there.

### Code
```cpp
std::string size_name(int shares) {
    if (shares < 100) {
        return "small";
    } else if (shares < 1000) {
        return "medium";
    } else {
        return "large";
    }
}
```
In a chain, each question may use what the ones above have already ruled out. That makes the conditions shorter, and there can be no gap between two groups.

## Fee with three levels
easy | 6 | conditions
part: if and else

A broker takes 5 dollars for up to 100 shares, 8 dollars for up to 1000, and 12 dollars for more. Write `broker_fee(shares)`.

```cpp head
int broker_fee(int shares)
```
```cpp tests
broker_fee(1) == 5
broker_fee(100) == 5
broker_fee(101) == 8
broker_fee(1000) == 8
broker_fee(1001) == 12
```

### Question
"Up to 100" includes the 100. Which comparison includes the limit?

### Logic
1. Ask from the small end: at most 100?
2. If not, at most 1000?
3. Everything else costs 12.

### Code
```cpp
int broker_fee(int shares) {
    if (shares <= 100) return 5;
    if (shares <= 1000) return 8;
    return 12;
}
```
Because `return` ends the function, no `else` is needed. A block with one statement may go without `{ }`, as long as it stays in the same line.

## Which condition is right
easy | 4 | conditions, logic
kind: choice
part: Join conditions

A price is fine when it lies between 90 and 110, with both limits included. Which conditions say this? Pick every one that is right.

```choices
+ price >= 90 && price <= 110 | Both questions must be true, and both limits are included
+ !(price < 90 || price > 110) | Not outside. This is the same thing, said the other way round
- price >= 90 || price <= 110 | With "or" every number fits. 500 is at least 90, and that is enough
- 90 <= price <= 110 | It compiles, but C++ compares 0 or 1 with 110, so it is always true
- price > 90 && price < 110 | The two limits themselves are left out
```

### Question
Try each condition with 90, with 100 and with 500.

### Logic
1. "Between" means two questions, and both must be true.
2. "Not between" means below or above.
3. Try the limit itself. That tells `>` and `>=` apart.

### Code
When you turn an "and" around with "not", it becomes an "or", and each part turns around too. You will use this often to make conditions easier to read.

## May this order go out
easy | 5 | conditions, logic
part: Join conditions

Write `may_send(quantity, limit, halted)`. An order may go out when the quantity is above 0, is not above the limit, and trading is not halted.

```cpp head
bool may_send(int quantity, int limit, bool halted)
```
```cpp tests
may_send(100, 500, false) == true
may_send(500, 500, false) == true
may_send(501, 500, false) == false
may_send(0, 500, false) == false
may_send(100, 500, true) == false
```

### Question
There are three rules, and all three must hold. What sign joins them?

### Logic
1. `quantity > 0`
2. `quantity <= limit`, because the limit itself is allowed.
3. `!halted`
4. Join them with `&&`.

### Code
```cpp
bool may_send(int quantity, int limit, bool halted) {
    return quantity > 0 && quantity <= limit && !halted;
}
```
Write such a rule as a list of things that must be true. "It is refused if" lists with `||` are harder to read, and a forgotten case lets a wrong order through instead of stopping a right one.

## Safe division
easy | 5 | conditions, division
part: Join conditions

Write `is_expensive(total, shares, limit)`. It is true when the price per share, `total / shares`, is above the limit. With 0 shares there is no price, and the answer is false. Dividing a whole number by 0 stops the program.

```cpp head
bool is_expensive(int total, int shares, int limit)
```
```cpp tests
is_expensive(1000, 10, 50) == true
is_expensive(1000, 10, 100) == false
is_expensive(1000, 0, 50) == false
is_expensive(0, 5, 0) == false
```

### Question
In which order do you have to ask the two questions so that nothing is ever divided by 0?

### Logic
1. First ask whether `shares` is different from 0.
2. Join the second question with `&&`. When the first one is false, the second is not worked out at all.

### Code
```cpp
bool is_expensive(int total, int shares, int limit) {
    return shares != 0 && total / shares > limit;
}
```
Turn the two around and the program stops for 0 shares. The order of the parts of an `&&` is part of its meaning.

## The distance of two prices
easy | 4 | conditions
part: Choose one of two values

Write `distance(a, b)`: how far two prices are apart, never negative.

```cpp head
int distance(int a, int b)
```
```cpp tests
distance(10, 3) == 7
distance(3, 10) == 7
distance(5, 5) == 0
distance(-2, 2) == 4
```

### Question
If you always subtract b from a, the answer is sometimes negative. When?

### Logic
1. When a is larger, the answer is `a - b`.
2. Otherwise it is `b - a`.

### Code
```cpp
int distance(int a, int b) {
    return a > b ? a - b : b - a;
}
```
The library has `std::abs(a - b)` for this. Knowing how to write it yourself is what the interviewer wants to see.

## Fall through
easy | 4 | switch
kind: trace
part: Choose one of two values

What does this print? Look for the `break`.

```cpp trace
#include <iostream>

int main() {
    char side = 'B';
    switch (side) {
        case 'B': std::cout << "buy ";
        case 'S': std::cout << "sell "; break;
        default: std::cout << "unknown ";
    }
    std::cout << "done\n";
}
```
```out
buy sell done
```

### Question
The program jumps to `case 'B'`. What stops it from running on?

### Logic
1. It jumps to the case that fits and prints "buy ".
2. There is no `break`, so it runs on into the next case.
3. There it finds a `break` and leaves the `switch`.

### Code
Forgetting `break` compiles without an error. That is why many people prefer `return` in each case, as in the lesson.

## The middle of three
medium | 8 | conditions
part: Choose one of two values

Write `middle_of(a, b, c)`, which gives the value that is neither the largest nor the smallest. Some feeds send three prices, and the middle one is the one to trust.

```cpp head
int middle_of(int a, int b, int c)
```
```cpp tests
middle_of(1, 2, 3) == 2
middle_of(3, 1, 2) == 2
middle_of(2, 3, 1) == 2
middle_of(5, 5, 9) == 5
middle_of(9, 5, 5) == 5
middle_of(4, 4, 4) == 4
```

### Question
When is `a` the middle one? Write this as a condition. Then the same for `b`. What is left?

### Logic
1. `a` is in the middle when it lies between b and c. There are two ways: b, a, c or c, a, b.
2. If not, ask the same about `b`.
3. If neither, it is `c`.
4. Equal values are allowed, so use `<=`.

### Code
```cpp
int middle_of(int a, int b, int c) {
    if ((b <= a && a <= c) || (c <= a && a <= b)) return a;
    if ((a <= b && b <= c) || (c <= b && b <= a)) return b;
    return c;
}
```
With `<` instead of `<=` the case 5, 5, 9 goes wrong. Equal values are the first thing to try on any condition with an order in it.

## Is it a leap year
medium | 7 | conditions, remainder
part: Join conditions

A year is a leap year when it can be divided by 4. Years that can be divided by 100 are an exception and are none, unless they can also be divided by 400. Write `is_leap(year)`.

```cpp head
bool is_leap(int year)
```
```cpp tests
is_leap(2024) == true
is_leap(2023) == false
is_leap(1900) == false
is_leap(2000) == true
is_leap(2100) == false
```

### Question
2024 yes, 2023 no, 1900 no, 2000 yes. Which rule decides each of them?

### Logic
1. Divisible by 400: yes, always.
2. Otherwise divisible by 100: no.
3. Otherwise: divisible by 4?

### Code
```cpp
bool is_leap(int year) {
    if (year % 400 == 0) return true;
    if (year % 100 == 0) return false;
    return year % 4 == 0;
}
```
Ask for the rarest exception first. Then each line can be read alone. In one line it is `year % 400 == 0 || (year % 4 == 0 && year % 100 != 0)`.
