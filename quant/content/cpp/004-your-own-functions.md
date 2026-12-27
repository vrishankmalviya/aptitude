---
title: Functions of your own
about: Cut a problem into small named pieces, and know which names live where
minutes: 20
---
You have been writing functions since the first lesson. Now you learn why they are the most important tool you have. A hard question becomes easy when you cut it into two or three pieces, give each piece a name, and write them one by one. Interviewers look for exactly this.

## In, out and nothing

```cpp run
#include <iostream>
#include <string>

double fee(double value) {
    return value * 0.001;
}

void show(std::string name, double amount) {
    std::cout << name << ": " << amount << "\n";
}

int main() {
    double value = 5000;
    show("value", value);
    show("fee", fee(value));
}
```
```out
value: 5000
fee: 5
```

- `fee` gets a value and **gives one back**. A call like `fee(value)` stands for its result, so you can use it anywhere a number fits, even inside another call.
- `show` gives nothing back. Its type is `void`. It does something instead: it prints.
- The names in the head are called parameters. They are boxes of the function, filled when it is called, in the same order.

A function must stand **above** the place where it is used, because the compiler reads from top to bottom. If you want it below, write its head with a `;` at the top. This is called a declaration.

Printing and returning are not the same. A function that prints its result is useless for the next one, which wants to calculate with it. In this app and in every coding round: return, do not print.

## A copy goes in

```cpp run
#include <iostream>

void try_to_double(int quantity) {
    quantity = quantity * 2;
    std::cout << "inside: " << quantity << "\n";
}

int main() {
    int quantity = 100;
    try_to_double(quantity);
    std::cout << "outside: " << quantity << "\n";
}
```
```out
inside: 200
outside: 100
```

The function gets a **copy** of the value. It may do with it what it likes, the box outside does not change. Both boxes are called `quantity`, but they are two different boxes. If the result matters, return it: `quantity = doubled(quantity);`.

There is a way to hand over the box itself. You learn it in the lesson about structs and references.

## Where a name lives

A variable lives from the line where it is made to the closing `}` of its block. After that it is gone:

```cpp run fails
#include <iostream>

int main() {
    for (int i = 0; i < 3; ++i) {
        int square = i * i;
    }
    std::cout << square << "\n";
}
```
```out
line 7: use of undeclared identifier 'square'
```

- `i` and `square` only exist inside the loop. If you need a value afterwards, make its box **before** the loop.
- Each round makes a new `square`.
- This is called the **scope** of a name. Keep it as small as you can. Then nobody can use a value by mistake far away from where it belongs.

## Cut a problem into pieces

"Add up all prime numbers up to n" sounds hard. Say it in two sentences: go through all numbers and add those that are prime. Is this number prime? Each sentence becomes a function:

```cpp run
#include <iostream>

bool is_prime(int n) {
    if (n < 2) return false;
    for (int i = 2; i * i <= n; ++i) {
        if (n % i == 0) return false;
    }
    return true;
}

int prime_sum(int limit) {
    int sum = 0;
    for (int n = 2; n <= limit; ++n) {
        if (is_prime(n)) sum += n;
    }
    return sum;
}

int main() {
    std::cout << prime_sum(10) << "\n";
}
```
```out
17
```

While you write `prime_sum`, you do not think about how primes are found. You trust the name. While you write `is_prime`, you do not think about sums. **One thought at a time** is the whole secret.

Two habits help. Name a function after what it gives (`is_prime`, `fee`, `days_left`). And when you catch yourself writing a comment such as "now work out the fee", make a function called `fee` instead.

One more tool: a parameter can have a **default**, which is used when the call leaves it out. And two functions may share a name when their parameters differ:

```cpp run
#include <iostream>

double fee(double value, double rate = 0.001) { return value * rate; }
int larger(int a, int b) { return a > b ? a : b; }
int larger(int a, int b, int c) { return larger(larger(a, b), c); }

int main() {
    std::cout << fee(5000) << " " << fee(5000, 0.002) << " " << larger(3, 9, 5) << "\n";
}
```
```out
5 10 9
```

# Practice

## Follow the calls
easy | 4 | functions, dry run
kind: trace
part: In, out and nothing

What does this print?

```cpp trace
#include <iostream>

int half(int n) { return n / 2; }
int twice(int n) { return n * 2; }

int main() {
    std::cout << twice(half(7)) << " " << half(twice(7)) << "\n";
}
```
```out
6 7
```

### Question
Work out the inner call first. What does it give, and what goes into the outer one?

### Logic
1. `half(7)` is 3, because the fraction is cut off. Twice that is 6.
2. `twice(7)` is 14, and half of it is 7.

### Code
The order of two steps can change the result. With whole numbers, divide as late as possible.

## What is wrong with this function
easy | 3 | functions, return
kind: choice
part: In, out and nothing

`int square(int n) { std::cout << n * n; }` is called as `int x = square(5);`. What is the problem?

```choices
+ Nothing is returned, so x gets garbage | A function that promises an int has to return one. Reading the missing result is undefined behaviour
- The multiplication n * n needs brackets | The multiplication is fine as it is
- A function must not print anything | It may. It just must not be the only thing that happens with the result
- The function needs to be void | Then `int x = square(5);` would not compile, because there would be no result at all
```

### Question
The head promises an `int`. Where does the function hand one over?

### Logic
1. Printing sends text to the screen. The caller gets nothing of it.
2. `x` waits for a value that is handed back.

### Code
Most compilers only warn about this, and the program starts anyway. Read warnings as if they were errors.

## The box that stays the same
easy | 4 | functions, copies
kind: trace
part: A copy goes in

What does this print?

```cpp trace
#include <iostream>

int add_ten(int n) {
    n = n + 10;
    return n;
}

int main() {
    int n = 5;
    add_ten(n);
    std::cout << n << " ";
    n = add_ten(n);
    std::cout << n << "\n";
}
```
```out
5 15
```

### Question
What happens with the result of the first call? Does anybody keep it?

### Logic
1. The function changes its own copy. The `n` in `main` stays 5.
2. The first result is thrown away.
3. The second result is put into `n`.

### Code
Calling a function for its result and then not using the result is a common mistake. You can write `[[nodiscard]]` in front of a function, and the compiler will warn about it.

## A box for the result
easy | 3 | functions, copies
kind: choice
part: A copy goes in

`void add_fee(double amount) { amount = amount + 5; }`. After `double cost = 100; add_fee(cost);` the box `cost` still holds 100. What do you change so that it holds 105?

```choices
+ Return amount + 5, and write cost = add_fee(cost); | The result comes back as a value, and you decide where it goes
- Call the box outside amount as well | The same name does not make it the same box. The function still has its own copy
- Call add_fee(cost) twice | Both calls work on a copy that is thrown away
- Print amount inside the function | Then you see 105 on the screen, and cost still holds 100
```

### Question
Which box did the function change, and who can still see that box after the call?

### Logic
1. The function works on a copy, and the copy is gone when it ends.
2. So the new value has to travel back.
3. `return` is the way back, and `=` puts it into the box.

### Code
Functions that get values and return values are the easiest to test: the same input always gives the same output, and nothing else changes.

## Which name exists here
easy | 4 | scope
kind: choice
part: Where a name lives

Which of these compile? Pick every one that is right.

```choices
+ int sum = 0; for (int i = 0; i < 3; ++i) { sum += i; } return sum; | sum is made before the loop, so it is still there after it
+ for (int i = 0; i < 3; ++i) {} for (int i = 0; i < 5; ++i) {} | Two loops, two different i. The first one is gone when the second one begins
- for (int i = 0; i < 3; ++i) {} return i; | i belongs to the loop. After it, the name does not exist
- if (true) { int x = 1; } return x; | x ends at the closing bracket of the if
- int a = 1; int a = 2; return a; | The same name twice in the same block. To change it, leave out the second int
```

### Question
For each name, find the `{` it was made in, and the matching `}`.

### Logic
1. A name lives until the end of its block.
2. A counter made in the head of a `for` belongs to the loop.
3. In one block a name can only be made once.

### Code
When the compiler says "use of undeclared identifier", look for a name that was made in an inner block, or for a typing mistake.

## The counter that starts again
easy | 5 | scope, loops
kind: bug
part: Where a name lives

`count_sevens(n)` counts how many digits of n are a 7. It never gives more than 1. Click the line with the mistake, then repair the function.

```cpp buggy
int count_sevens(int n) {
    int result = 0;
    while (n > 0) {
        int count = 0; //!bug
        if (n % 10 == 7) ++count;
        if (count > result) result = count;
        n /= 10;
    }
    return result;
}
```
```cpp tests
count_sevens(7707) == 3
count_sevens(123) == 0
count_sevens(7) == 1
count_sevens(70) == 1
```

### Question
How long does the box `count` live? What does it hold at the start of the second round?

### Logic
1. `count` is made inside the loop, so every round has a new one with 0 in it.
2. The box has to be made before the loop.
3. Then a second box for the result is not needed at all.

### Code
```cpp
int count_sevens(int n) {
    int count = 0;
    while (n > 0) {
        if (n % 10 == 7) ++count;
        n /= 10;
    }
    return count;
}
```
The box `result` was a repair that hid the real mistake. When you need a strange extra variable, look for the cause first.

## Which piece comes first
easy | 4 | functions, planning
kind: order
part: Cut a problem into pieces

You want to know how many days of a year are trading days. Put the way of working into the right order.

```steps
Say the problem in one sentence, with what goes in and what comes out
Do a small example by hand and watch what you do
Give each thing you did a name, such as is_weekend and is_holiday
Write the small functions and test each one alone
Write the function that uses them all
```

### Question
What can you do before you write any code, and what needs the other pieces to be there?

### Logic
1. First understand, then try by hand.
2. The steps of the hand work become the names.
3. Small pieces first, because the large one calls them.

### Code
Some people write the large function first and pretend that the small ones exist. That works too, and it is a good way to find out which pieces you need.

## Numbers that read the same backwards
medium | 7 | functions, digits
part: Cut a problem into pieces

Write `count_mirrors(limit)`: how many numbers from 1 to `limit` read the same from both sides? 7, 22 and 131 do. `reversed` is already there for you.

```cpp given
int reversed(int n) {
    int result = 0;
    while (n > 0) {
        result = result * 10 + n % 10;
        n /= 10;
    }
    return result;
}
```
```cpp head
int count_mirrors(int limit)
```
```cpp tests
count_mirrors(9) == 9
count_mirrors(10) == 9
count_mirrors(22) == 11
count_mirrors(200) == 28
```

### Question
Half of the work is done. What question do you ask each number, using `reversed`?

### Logic
1. This is the "count" loop: a box with 0, all numbers from 1 to the limit, plus 1 when the condition holds.
2. The condition: the number is equal to its own reversed form.

### Code
```cpp
int count_mirrors(int limit) {
    int count = 0;
    for (int n = 1; n <= limit; ++n) {
        if (n == reversed(n)) ++count;
    }
    return count;
}
```
You did not need to know how `reversed` works. Its name and its head were enough.

## Tax in steps
medium | 8 | functions, conditions
part: Cut a problem into pieces

A tax has three steps. The first 10,000 are free. What lies between 10,000 and 50,000 is taxed at 20 percent, and everything above 50,000 at 40 percent. Write `tax(income)`. A helper that gives the part of the income between two borders makes this short.

```cpp head
double tax(double income)
```
```cpp tests
tax(10000) == 0
tax(20000) == 2000
tax(50000) == 8000
tax(60000) == 12000
tax(0) == 0
```

### Question
How much of an income of 60,000 lies between 10,000 and 50,000? How much of an income of 20,000? And of 5,000?

### Logic
1. A helper `between(income, low, high)`: at or below `low` it gives 0, at or above `high` the whole step, otherwise `income - low`.
2. The tax is 0.2 times the middle part plus 0.4 times the upper part.
3. For the upper part, subtract 50,000 and never go below 0.

### Code
```cpp
double between(double income, double low, double high) {
    if (income <= low) return 0;
    if (income >= high) return high - low;
    return income - low;
}

double tax(double income) {
    return 0.2 * between(income, 10000, 50000) + 0.4 * between(income, 50000, 1e18);
}
```
Fees of brokers and exchanges work in the same way. Without the helper you get three branches, each with its own arithmetic, and one of them is usually wrong.

## Default and overload
medium | 5 | default arguments, overloading
part: In, out and nothing

Write two functions with the name `round_up`. `round_up(value, step)` gives the smallest multiple of `step` that is not below `value`. If the step is left out, it is 100. All values are 0 or more. The second one, `round_up(value, step, times)`, multiplies the result by `times`.

```cpp head
int round_up(int value, int step = 100)
int round_up(int value, int step, int times)
```
```cpp tests
round_up(250) == 300
round_up(300) == 300
round_up(7, 5) == 10
round_up(0) == 0
round_up(7, 5, 3) == 30
```

### Question
250 is not a multiple of 100. How many complete steps fit in, and when do you need one more?

### Logic
1. `value / step` is the number of complete steps.
2. If there is a rest, one more is needed.
3. The second function calls the first one and multiplies.

### Code
```cpp
int round_up(int value, int step = 100) {
    int steps = value / step;
    if (value % step != 0) ++steps;
    return steps * step;
}

int round_up(int value, int step, int times) {
    return round_up(value, step) * times;
}
```
Many people write `(value + step - 1) / step * step` in one line. It is the same thing, and good to recognise.

## The perfect numbers
medium | 8 | functions, loops
part: Cut a problem into pieces

A number is perfect when its divisors, without the number itself, add up to the number: 6 = 1 + 2 + 3. Write `next_perfect(n)`, which gives the first perfect number that is larger than n. You may use as many helpers as you like.

```cpp head
int next_perfect(int n)
```
```cpp tests
next_perfect(1) == 6
next_perfect(6) == 28
next_perfect(28) == 496
next_perfect(500) == 8128
```

### Question
There are two thoughts in this task. Which question do you ask one number, and what do you do until the answer is yes?

### Logic
1. A helper `is_perfect(n)`: add up all numbers below n that divide it, compare the sum with n.
2. Start with the number after n. While it is not perfect, go to the next one.
3. Divisors come in pairs, so trying up to the root is enough. This makes it fast.

### Code
```cpp
bool is_perfect(int n) {
    int sum = 1;
    for (int i = 2; i * i <= n; ++i) {
        if (n % i == 0) {
            sum += i;
            if (i != n / i) sum += n / i;
        }
    }
    return n > 1 && sum == n;
}

int next_perfect(int n) {
    ++n;
    while (!is_perfect(n)) ++n;
    return n;
}
```
The second function reads like the sentence in the task. That is how you know the cut was in the right place.
