---
title: Loops
about: Repeat work with for and while, and learn the four small loops behind most answers
minutes: 25
---
A computer is worth its money because it repeats things without getting tired: every trade of the day, every price of the year. A loop says what to repeat and when to stop. In this lesson you also meet the four loops that you will write again and again: **count, sum up, find the best, find the first**. Most coding questions are made of these.

## The for loop

```cpp run
#include <iostream>

int main() {
    for (int i = 0; i < 4; ++i) {
        std::cout << i << " ";
    }
    std::cout << "done\n";
}
```
```out
0 1 2 3 done
```

There are three parts in the brackets, with `;` between them:

1. `int i = 0` runs once, before everything. It makes a counter.
2. `i < 4` is asked before **every** round. If it is false, the loop is over.
3. `++i` runs after every round and adds 1.

So the block runs for i = 0, 1, 2 and 3. That is four rounds, and 4 itself is not among them. Programmers count from 0, and "smaller than n" means "exactly n times".

The parts can be anything. This one counts down in steps of 5:

```cpp run
#include <iostream>

int main() {
    for (int price = 100; price >= 85; price -= 5) {
        std::cout << price << " ";
    }
    std::cout << "\n";
}
```
```out
100 95 90 85
```

## Collect something on the way

A loop alone only repeats. To get an answer out of it, you need a box **outside** the loop, which each round changes a little:

```cpp run
#include <iostream>

int sum_to(int n) {
    int sum = 0;
    for (int i = 1; i <= n; ++i) {
        sum += i;
    }
    return sum;
}

int main() {
    std::cout << sum_to(4) << "\n";
}
```
```out
10
```

Go through it by hand. This table is called a **dry run**, and it is the best way to understand any loop:

| round | i | sum before | sum after |
|---|---|---|---|
| 1 | 1 | 0 | 1 |
| 2 | 2 | 1 | 3 |
| 3 | 3 | 3 | 6 |
| 4 | 4 | 6 | 10 |

Three places decide whether such a loop is right:

- The box starts **before** the loop, with a value that changes nothing: 0 for a sum, 1 for a product.
- Inside the loop it is updated, never made anew. `int sum = 0;` inside the block would forget everything in each round.
- `return` comes **after** the loop. Inside it would end everything in the first round.

Counting is the same with an `if`: the box starts at 0, and it grows by 1 only when the condition holds.

## while: repeat until something happens

Use `for` when you know how many rounds there are. Use `while` when you only know when to stop:

```cpp run
#include <iostream>

int main() {
    int money = 1000;
    int days = 0;
    while (money > 500) {
        money = money - money / 10;
        ++days;
    }
    std::cout << days << " days, " << money << " left\n";
}
```
```out
7 days, 480 left
```

`while` only has the condition. It is asked before each round. **Something in the block must bring the end closer**, here `money` gets smaller. If you forget that, the loop never ends, and here the page stops it after a while.

The digits of a number are the classic use. `% 10` reads the last digit, `/ 10` removes it, and when nothing is left the loop ends:

```cpp run
#include <iostream>

int main() {
    int n = 5072;
    while (n > 0) {
        std::cout << n % 10 << " ";
        n /= 10;
    }
    std::cout << "\n";
}
```
```out
2 7 0 5
```

## Stop early, skip one

```cpp run
#include <iostream>

int main() {
    for (int i = 1; i <= 10; ++i) {
        if (i % 2 == 0) continue;
        if (i > 7) break;
        std::cout << i << " ";
    }
    std::cout << "\n";
}
```
```out
1 3 5 7
```

- `continue` ends this **round** and goes on with the next one.
- `break` ends the whole **loop**.
- `return` ends the whole **function**, and with it every loop in it. "Find the first" is mostly a `return` inside a loop, and a second `return` after it for "there is none".

# Practice

## How many rounds
easy | 3 | for loop, dry run
kind: number
part: The for loop
answer: 6
unit: rounds

How many times does the block of this loop run?

```cpp
for (int i = 2; i <= 12; i += 2) {
    // ...
}
```

### Question
Write down every value that i has while the condition is true.

### Logic
1. It starts at 2 and grows by 2.
2. The condition is `<=`, so 12 is still allowed.
3. Count the values: 2, 4, 6, 8, 10, 12.

### Code
```cpp
#include <iostream>

int main() {
    int rounds = 0;
    for (int i = 2; i <= 12; i += 2) ++rounds;
    std::cout << rounds << "\n";
}
```
With `<` it would be five rounds. Being wrong by one round is so common that it has a name of its own, the off-by-one error.

## Count down
easy | 3 | for loop
kind: trace
part: The for loop

What does this print?

```cpp trace
#include <iostream>

int main() {
    for (int i = 5; i > 1; --i) {
        std::cout << i * 10 << " ";
    }
    std::cout << "go\n";
}
```
```out
50 40 30 20 go
```

### Question
What is the first value of i, and what is the last one for which the condition is true?

### Logic
1. i starts at 5 and gets smaller by 1.
2. For i = 1 the condition `i > 1` is false, so the last round has i = 2.
3. Ten times the value is printed.

### Code
The text "go" stands after the loop, so it is printed once.

## Multiply up
easy | 5 | loops, product
part: Collect something on the way

Write `factorial(n)`: the product 1 * 2 * 3 up to n. For 4 it is 24. For 0 it is 1.

```cpp head
int factorial(int n)
```
```cpp tests
factorial(4) == 24
factorial(1) == 1
factorial(0) == 1
factorial(6) == 720
```

### Question
It is like the sum, with `*` instead of `+`. With which value must the box start so that it changes nothing?

### Logic
1. A box `product` starts with 1. With 0 everything would stay 0.
2. Go from 1 to n, with n included, and multiply.
3. Return the box after the loop.

### Code
```cpp
int factorial(int n) {
    int product = 1;
    for (int i = 2; i <= n; ++i) {
        product *= i;
    }
    return product;
}
```
For 0 and 1 the loop does not run at all, and the 1 from the start is the answer. A good start value makes special cases disappear.

## Count what divides
easy | 6 | loops, counting, remainder
part: Collect something on the way

Write `divisors(n)`, which counts the numbers from 1 to n that divide n without a rest. 6 has four: 1, 2, 3 and 6.

```cpp head
int divisors(int n)
```
```cpp tests
divisors(6) == 4
divisors(7) == 2
divisors(1) == 1
divisors(36) == 9
```

### Question
Ask every number from 1 to n the same question. What is it, and what happens when the answer is yes?

### Logic
1. A box `count` starts at 0.
2. Go from 1 to n.
3. When `n % i` is 0, add 1 to the box.

### Code
```cpp
int divisors(int n) {
    int count = 0;
    for (int i = 1; i <= n; ++i) {
        if (n % i == 0) ++count;
    }
    return count;
}
```
A number with exactly two divisors is a prime number, so you could now write `is_prime` in one line.

## The sum that forgets
easy | 5 | loops, scope
kind: bug
part: Collect something on the way

`even_sum(n)` should add up the even numbers from 1 to n. For 10 that is 30. Click the line with the mistake, then repair the function.

```cpp buggy
int even_sum(int n) {
    int sum = 0;
    for (int i = 1; i <= n; ++i) {
        if (i % 2 == 0) sum = i; //!bug
    }
    return sum;
}
```
```cpp tests
even_sum(10) == 30
even_sum(3) == 2
even_sum(1) == 0
even_sum(4) == 6
```

### Question
Do a dry run for n = 4. What lies in `sum` after i = 2, and what after i = 4?

### Logic
1. After i = 2 the box holds 2. That is right.
2. After i = 4 it should hold 6, but the line writes 4 over it.
3. The new value has to be the old value plus i.

### Code
```cpp
int even_sum(int n) {
    int sum = 0;
    for (int i = 1; i <= n; ++i) {
        if (i % 2 == 0) sum += i;
    }
    return sum;
}
```
For n = 2 or 3 the wrong version is right by luck. Test a loop with an input that needs at least two rounds of real work.

## Sum of the digits
easy | 6 | while loop, digits
part: while: repeat until something happens

Write `digit_sum(n)` for a number that is not negative. For 5072 it is 14.

```cpp head
int digit_sum(int n)
```
```cpp tests
digit_sum(5072) == 14
digit_sum(9) == 9
digit_sum(0) == 0
digit_sum(1000) == 1
```

### Question
Which sign reads the last digit, and which removes it? When is there no digit left?

### Logic
1. A box `sum` starts at 0.
2. While n is above 0: add `n % 10`, then divide n by 10.
3. Return the box.

### Code
```cpp
int digit_sum(int n) {
    int sum = 0;
    while (n > 0) {
        sum += n % 10;
        n /= 10;
    }
    return sum;
}
```
For 0 the loop never runs, and the answer 0 is right. Changing `n` is fine: the function has a copy of its own.

## Years until it doubles
medium | 6 | while loop
part: while: repeat until something happens

You put in `start` dollars and get `rate` percent interest each year, on everything that is there. Write `years_to_double(start, rate)`: after how many years do you have at least twice as much?

```cpp head
int years_to_double(double start, double rate)
```
```cpp tests
years_to_double(100, 10) == 8
years_to_double(100, 100) == 1
years_to_double(500, 7) == 11
years_to_double(1, 50) == 2
```

### Question
You do not know the number of rounds before. What do you know instead?

### Logic
1. Keep the goal, `2 * start`, and a box `money` that starts at `start`.
2. While money is below the goal, let one year pass: money grows by `rate` percent, the counter by 1.
3. Return the counter.

### Code
```cpp
int years_to_double(double start, double rate) {
    double money = start;
    int years = 0;
    while (money < 2 * start) {
        money += money * rate / 100;
        ++years;
    }
    return years;
}
```
The rule of 72 gives a good guess without a computer: 72 divided by the rate. For 7 percent that is a little more than 10 years. Interviewers like it.

## Turn any number around
medium | 7 | while loop, digits
part: while: repeat until something happens

Write `reversed(n)` for a number that is not negative, of any length. 1234 becomes 4321.

```cpp head
int reversed(int n)
```
```cpp tests
reversed(1234) == 4321
reversed(7) == 7
reversed(120) == 21
reversed(0) == 0
reversed(900001) == 100009
```

### Question
You take digits from the right end of n, one by one. How do you hang a digit onto the right end of the result?

### Logic
1. `result * 10 + digit` moves everything one place to the left and puts the digit at the end.
2. Start with a result of 0.
3. While n is above 0, take its last digit, hang it on, and remove it from n.

### Code
```cpp
int reversed(int n) {
    int result = 0;
    while (n > 0) {
        result = result * 10 + n % 10;
        n /= 10;
    }
    return result;
}
```
A dry run for 1234: result is 4, then 43, then 432, then 4321. With this function you can also ask whether a number reads the same from both sides: `n == reversed(n)`.

## Is it prime
medium | 7 | loops, early exit
part: Stop early, skip one

Write `is_prime(n)`. A prime number is larger than 1 and can only be divided by 1 and by itself.

```cpp head
bool is_prime(int n)
```
```cpp tests
is_prime(7) == true
is_prime(9) == false
is_prime(2) == true
is_prime(1) == false
is_prime(0) == false
is_prime(1000003) == true
```

### Question
One divisor is enough to say no. When are you allowed to say yes?

### Logic
1. Numbers below 2 are not prime.
2. Go through the possible divisors from 2 on. If one divides n, return false at once.
3. If the loop ends without finding one, return true, **after** the loop.
4. You can stop when `i * i` is larger than n. If there were a divisor above that, its partner would be below it.

### Code
```cpp
bool is_prime(int n) {
    if (n < 2) return false;
    for (int i = 2; i * i <= n; ++i) {
        if (n % i == 0) return false;
    }
    return true;
}
```
For 1,000,003 this takes 1,000 rounds instead of a million. A `return true` inside the loop, in an `else`, is the typical mistake: it would say yes after looking at 2 only.

## First day above the goal
medium | 6 | loops, early exit
part: Stop early, skip one

A price starts at `start` and changes by `step` each day. Write `first_day(start, step, goal, days)`: on which day is it at or above the goal for the first time? Day 0 is the start itself. If it does not happen until day `days`, the answer is -1.

```cpp head
int first_day(int start, int step, int goal, int days)
```
```cpp tests
first_day(100, 5, 112, 10) == 3
first_day(100, 5, 100, 10) == 0
first_day(100, 5, 150, 10) == 10
first_day(100, 5, 151, 10) == -1
first_day(100, -5, 105, 10) == -1
```

### Question
Which days do you have to look at, from the first to the last? What do you do when you find one, and what when you find none?

### Logic
1. Go from day 0 to day `days`, both included.
2. If the price has reached the goal, return this day.
3. Otherwise add the step to the price.
4. After the loop, return -1.

### Code
```cpp
int first_day(int start, int step, int goal, int days) {
    int price = start;
    for (int day = 0; day <= days; ++day) {
        if (price >= goal) return day;
        price += step;
    }
    return -1;
}
```
"Return at once when found, return -1 after the loop" is the shape of every search. The test with day 0 and the one with the last day are the two that fail most often.

## The largest common divisor
hard | 9 | while loop, remainder
part: while: repeat until something happens

Write `common(a, b)`, the largest number that divides both a and b. For 48 and 36 it is 12. Both are above 0, and they can be large, so do not try every number.

```cpp head
int common(int a, int b)
```
```cpp tests
common(48, 36) == 12
common(36, 48) == 12
common(17, 5) == 1
common(100, 10) == 10
common(1000000000, 999999999) == 1
```

### Question
If a number divides both 48 and 36, does it also divide what is left when you divide 48 by 36?

### Logic
1. What divides a and b also divides the rest `a % b`. So you may go on with b and the rest, which are smaller.
2. 48 and 36 become 36 and 12, then 12 and 0.
3. When the second number is 0, the first one is the answer.

### Code
```cpp
int common(int a, int b) {
    while (b != 0) {
        int rest = a % b;
        a = b;
        b = rest;
    }
    return a;
}
```
This is more than 2,000 years old and still one of the most asked questions. It needs a box for the rest, because a and b change one after the other. In the library it is `std::gcd`.
