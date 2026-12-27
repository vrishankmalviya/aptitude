---
title: Recursion from zero
about: A function that calls itself, understood with paper before you write it
minutes: 25
---
Trees, sorting and many hard questions are built on one idea: a function that calls itself. It has a reputation for being difficult. It is not, if you do two things: understand once what happens in memory, and then stop thinking about it.

## The task inside the task

You stand in a line and want to know your place. You cannot see the front. So you ask the person in front of you: "What is your place?" That person does the same. The first one in line knows the answer without asking: "1". Then the answers travel back, and everybody adds 1.

That is **recursion**. There are always two parts:

1. **The smallest case**, which is answered at once. Here: the first person.
2. **The step**: solve the same task for a slightly smaller case, and do a little work on the answer. Here: ask in front, add 1.

```cpp run
#include <iostream>

int sum_to(int n) {
    if (n == 0) return 0;
    return n + sum_to(n - 1);
}

int main() {
    std::cout << sum_to(4) << "\n";
}
```
```out
10
```
```cs run same
int SumTo(int n)
{
    if (n == 0) return 0;
    return n + SumTo(n - 1);
}

Console.WriteLine(SumTo(4));
```
```out
10
```
```py run same
def sum_to(n):
    if n == 0:
        return 0
    return n + sum_to(n - 1)

print(sum_to(4))
```
```out
10
```

Read it as a sentence: "The sum up to n is n plus the sum up to n - 1. And the sum up to 0 is 0."

## What happens in memory

Each call gets a sheet of paper of its own, with its own `n`. The sheets are put on a pile, the **call stack**:

```
sum_to(4)  waits for  4 + ?
  sum_to(3)  waits for  3 + ?
    sum_to(2)  waits for  2 + ?
      sum_to(1)  waits for  1 + ?
        sum_to(0)  gives 0
      gives 1 + 0 = 1
    gives 2 + 1 = 3
  gives 3 + 3 = 6
gives 4 + 6 = 10
```

On the way down nothing is added yet, all calls are waiting. Only when the smallest case answers do the sheets come off the pile, the last one first.

You can see both ways when you print before and after the call:

```cpp run
#include <iostream>

void walk(int n) {
    if (n == 0) return;
    std::cout << "down " << n << "\n";
    walk(n - 1);
    std::cout << "up " << n << "\n";
}

int main() {
    walk(3);
}
```
```out
down 3
down 2
down 1
up 1
up 2
up 3
```
```cs run same
void Walk(int n)
{
    if (n == 0) return;
    Console.WriteLine($"down {n}");
    Walk(n - 1);
    Console.WriteLine($"up {n}");
}

Walk(3);
```
```out
down 3
down 2
down 1
up 1
up 2
up 3
```
```py run same
def walk(n):
    if n == 0:
        return
    print("down", n)
    walk(n - 1)
    print("up", n)

walk(3)
```
```out
down 3
down 2
down 1
up 1
up 2
up 3
```

The pile has a limited height. If the smallest case is missing, or is never reached, the pile grows until the program stops with a **stack overflow**. So 100,000 calls inside each other are too many in most languages. For a simple sum, a loop is the better choice.

## Trust the smaller answer

Do not follow every call in your head. That works for 4, and it drives you mad for 40. Use this recipe instead:

1. **What does the function promise?** One sentence, such as "gives the sum of the list from place i on".
2. **Smallest case**: when is the answer clear without any work?
3. **Trust**: assume the call with the smaller case already gives the right answer.
4. **Step**: what do you have to add to get your own answer?

For a list, "smaller" often means "from the next place on":

```cpp run
#include <iostream>
#include <vector>

// the largest value from place i on
int largest(const std::vector<int>& v, int i) {
    if (i == std::ssize(v) - 1) return v[i];
    int rest = largest(v, i + 1);
    return v[i] > rest ? v[i] : rest;
}

int main() {
    std::cout << largest({5, 9, 2, 7}, 0) << "\n";
}
```
```out
9
```
```cs run same
// the largest value from place i on
int Largest(int[] v, int i)
{
    if (i == v.Length - 1) return v[i];
    int rest = Largest(v, i + 1);
    return Math.Max(v[i], rest);
}

Console.WriteLine(Largest([5, 9, 2, 7], 0));
```
```out
9
```
```py run same
# the largest value from place i on
def largest(v, i):
    if i == len(v) - 1:
        return v[i]
    rest = largest(v, i + 1)
    return max(v[i], rest)

print(largest([5, 9, 2, 7], 0))
```
```out
9
```

## When recursion wins

For sums and lists a loop is simpler. Recursion wins when a task splits into **several** smaller ones of the same kind. A folder holds files and other folders. A portfolio holds stocks and other portfolios. With loops you would need as many loops as there are levels, and you do not know how many there are.

"In how many ways can you climb n steps, taking 1 or 2 at a time?" The last move was a 1 or a 2. So the ways for n are the ways for n - 1 plus the ways for n - 2:

```cpp run
#include <iostream>

int calls = 0;

int ways(int n) {
    ++calls;
    if (n <= 1) return 1;
    return ways(n - 1) + ways(n - 2);
}

int main() {
    std::cout << ways(5) << " ways, " << calls << " calls\n";
    calls = 0;
    std::cout << ways(25) << " ways, " << calls << " calls\n";
}
```
```out
8 ways, 15 calls
121393 ways, 242785 calls
```
```cs run same
int calls = 0;

int Ways(int n)
{
    calls++;
    if (n <= 1) return 1;
    return Ways(n - 1) + Ways(n - 2);
}

Console.WriteLine($"{Ways(5)} ways, {calls} calls");
calls = 0;
Console.WriteLine($"{Ways(25)} ways, {calls} calls");
```
```out
8 ways, 15 calls
121393 ways, 242785 calls
```
```py run same
calls = 0

def ways(n):
    global calls
    calls += 1
    if n <= 1:
        return 1
    return ways(n - 1) + ways(n - 2)

print(ways(5), "ways,", calls, "calls")
calls = 0
print(ways(25), "ways,", calls, "calls")
```
```out
8 ways, 15 calls
121393 ways, 242785 calls
```

Short code, but look at the number of calls. The same small cases are worked out again and again. The cure is to write down answers you already have. This is called **memoization**, and it is the door to dynamic programming later in the course.

# Practice

## What comes back
easy | 4 | recursion, dry run
kind: trace
part: What happens in memory

What does this print? Draw the pile of sheets.

```cpp trace
#include <iostream>

int f(int n) {
    if (n <= 1) return 1;
    return n * f(n - 1);
}

int main() {
    std::cout << f(4) << " " << f(1) << "\n";
}
```
```out
24 1
```

### Question
Which call answers first? What does the call above it do with this answer?

### Logic
1. f(4) waits for f(3), f(3) for f(2), f(2) for f(1).
2. f(1) gives 1. Then 2 * 1, 3 * 2 and 4 * 6.

### Code
This is the factorial. In a sentence: "n factorial is n times the factorial of n - 1, and that of 1 is 1."

## Before or after the call
easy | 4 | recursion, call stack
kind: trace
part: What happens in memory

What does this print?

```cpp trace
#include <iostream>

void show(int n) {
    if (n == 0) return;
    show(n / 10);
    std::cout << n % 10 << " ";
}

int main() {
    show(507);
    std::cout << "\n";
}
```
```out
5 0 7
```

### Question
Which call prints first: the one with 507 or the one with 5?

### Logic
1. Each call first calls the next one, and only then prints.
2. So the deepest call, with n = 5, prints first.
3. Then come 50, which prints 0, and 507, which prints 7.

### Code
A loop with `% 10` gives the digits from right to left. Here the call stack turns them around for you, without a list.

## Why does it not stop
easy | 4 | recursion, base case
kind: choice
part: The task inside the task

`int half(int n) { if (n == 1) return 0; return 1 + half(n / 2); }` works for 8. For which input does it never reach its smallest case?

```choices
+ 0 | 0 / 2 is 0 again, so it stays at 0 and never gets to 1
- 1 | This is the smallest case itself
- 7 | 7, 3, 1. It gets there
- 1000 | 1000, 500, 250, 125, 62, 31, 15, 7, 3, 1. It gets there
```

### Question
Follow n for each input until it is 1. For which one does it stop changing?

### Logic
1. Halving any number of at least 1 leads to 1 in the end.
2. 0 stays 0.
3. `n <= 1` as the condition would catch it.

### Code
Make the smallest case a little wider than needed: `<=` instead of `==`. It costs nothing and catches inputs you did not think of.

## Power
easy | 6 | recursion
part: The task inside the task

Write a function that gives `base` to the power of `exp`, with recursion and without a loop. `exp` is 0 or more. Anything to the power of 0 is 1.

```cpp head
long long power(int base, int exp)
```
```cpp tests
power(2, 10) == 1024
power(5, 0) == 1
power(-3, 3) == -27
power(10, 9) == 1000000000
```
```cs head
long Power(int b, int exp)
```
```cs tests
Power(2, 10) == 1024
Power(5, 0) == 1
Power(-3, 3) == -27
Power(10, 9) == 1000000000
```
```py head
def power(base, exp):
```
```py tests
power(2, 10) == 1024
power(5, 0) == 1
power(-3, 3) == -27
power(10, 9) == 1000000000
```

### Question
Say it as a sentence: 2 to the power of 10 is 2 times what?

### Logic
1. Smallest case: `exp` is 0, the answer is 1.
2. Trust that the call with `exp - 1` is right.
3. Step: multiply it by the base.

### Code
```cpp
long long power(int base, int exp) {
    if (exp == 0) return 1;
    return base * power(base, exp - 1);
}
```
```cs
long Power(int b, int exp)
{
    if (exp == 0) return 1;
    return b * Power(b, exp - 1);
}
```
```py
def power(base, exp):
    if exp == 0:
        return 1
    return base * power(base, exp - 1)
```
It gets better: 2 to the power of 10 is (2 to the power of 5) squared. With this, 1,000 steps become about 10. You will do that in a later lesson.

## Count in a list
easy | 6 | recursion, lists
part: Trust the smaller answer

Write a function that counts how many values from place `i` on are above 0. Use recursion, no loop. It is called with `i` = 0 for the whole list.

```cpp given
#include <vector>
```
```cpp head
int gains(const std::vector<int>& v, int i)
```
```cpp tests
gains({5, -2, 3, 0}, 0) == 2
gains({}, 0) == 0
gains({-1, -1}, 0) == 0
gains({5, -2, 3, 0}, 1) == 1
```
```cs head
int Gains(int[] v, int i)
```
```cs tests
Gains([5, -2, 3, 0], 0) == 2
Gains([], 0) == 0
Gains([-1, -1], 0) == 0
Gains([5, -2, 3, 0], 1) == 1
```
```py head
def gains(v, i):
```
```py tests
gains([5, -2, 3, 0], 0) == 2
gains([], 0) == 0
gains([-1, -1], 0) == 0
gains([5, -2, 3, 0], 1) == 1
```

### Question
How many gains are there from a place behind the end? If you know the number from i + 1 on, what do you add?

### Logic
1. Smallest case: i is the length of the list. Nothing is left, so 0.
2. Trust `gains(v, i + 1)`.
3. Add 1 if `v[i]` is above 0.

### Code
```cpp
int gains(const std::vector<int>& v, int i) {
    if (i == std::ssize(v)) return 0;
    return (v[i] > 0 ? 1 : 0) + gains(v, i + 1);
}
```
```cs
int Gains(int[] v, int i)
{
    if (i == v.Length) return 0;
    return (v[i] > 0 ? 1 : 0) + Gains(v, i + 1);
}
```
```py
def gains(v, i):
    if i == len(v):
        return 0
    return (1 if v[i] > 0 else 0) + gains(v, i + 1)
```
"Nothing left" is mostly the best smallest case. It covers the empty list without a special check.

## The answer that gets lost
easy | 5 | recursion
kind: bug
part: Trust the smaller answer

`contains(v, x, i)` should say whether x appears from place i on. It finds x only at the first place. Click the line with the mistake, then repair the function.

```cpp given
#include <vector>
```
```cpp buggy
bool contains(const std::vector<int>& v, int x, int i) {
    if (i == std::ssize(v)) return false;
    if (v[i] == x) return true;
    contains(v, x, i + 1); //!bug
    return false;
}
```
```cpp tests
contains({4, 7, 9}, 9, 0) == true
contains({4, 7, 9}, 4, 0) == true
contains({4, 7, 9}, 5, 0) == false
contains({}, 5, 0) == false
```

### Question
The deeper call finds x and answers "true". Who receives this answer, and what happens to it?

### Logic
1. The line calls the function and throws the answer away.
2. After that the function always says false.
3. Hand the answer up: `return contains(...)`.

### Code
```cpp
bool contains(const std::vector<int>& v, int x, int i) {
    if (i == std::ssize(v)) return false;
    if (v[i] == x) return true;
    return contains(v, x, i + 1);
}
```
A forgotten `return` in front of the recursive call is the most common mistake with recursion. In Python the function would then give `None`.

## Reads the same, with recursion
medium | 7 | recursion, strings
part: Trust the smaller answer

Write a function that says whether the part of a text from `left` to `right` (both included) reads the same from both sides. No loop.

```cpp given
#include <string>
```
```cpp head
bool mirror(const std::string& s, int left, int right)
```
```cpp tests
mirror("level", 0, 4) == true
mirror("abba", 0, 3) == true
mirror("trade", 0, 4) == false
mirror("xabay", 1, 3) == true
mirror("", 0, -1) == true
```
```cs head
bool Mirror(string s, int left, int right)
```
```cs tests
Mirror("level", 0, 4) == true
Mirror("abba", 0, 3) == true
Mirror("trade", 0, 4) == false
Mirror("xabay", 1, 3) == true
Mirror("", 0, -1) == true
```
```py head
def mirror(s, left, right):
```
```py tests
mirror("level", 0, 4) == True
mirror("abba", 0, 3) == True
mirror("trade", 0, 4) == False
mirror("xabay", 1, 3) == True
mirror("", 0, -1) == True
```

### Question
If the two outer letters are equal, which smaller task is left? When is nothing left to compare?

### Logic
1. Smallest case: `left` is not before `right`. There is at most one letter, so yes.
2. If the outer letters differ, no.
3. Otherwise the answer is that of the inner part, from left + 1 to right - 1.

### Code
```cpp
bool mirror(const std::string& s, int left, int right) {
    if (left >= right) return true;
    return s[left] == s[right] && mirror(s, left + 1, right - 1);
}
```
```cs
bool Mirror(string s, int left, int right)
{
    if (left >= right) return true;
    return s[left] == s[right] && Mirror(s, left + 1, right - 1);
}
```
```py
def mirror(s, left, right):
    if left >= right:
        return True
    return s[left] == s[right] and mirror(s, left + 1, right - 1)
```
Because of `&&`, the smaller task is not even started when the outer letters differ.

## Remember the answers
medium | 9 | recursion, memoization
part: When recursion wins

You climb a staircase and may take 1, 2 or 3 steps at a time. Write a function that gives the number of ways for `n` steps. For 0 steps there is one way: do nothing. n goes up to 35, and it must be fast.

```cpp given
#include <vector>
```
```cpp head
long long climb(int n)
```
```cpp tests
climb(3) == 4
climb(0) == 1
climb(5) == 13
climb(35) == 1132436852
within(100, [&] { climb(35); })
```
```cs head
long Climb(int n)
```
```cs tests
Climb(3) == 4
Climb(0) == 1
Climb(5) == 13
Climb(35) == 1132436852
```
```py head
def climb(n):
```
```py tests
climb(3) == 4
climb(0) == 1
climb(5) == 13
climb(35) == 1132436852
```

### Question
What can the last move have been? Which answers are worked out again and again?

### Logic
1. The last move was 1, 2 or 3 steps. So add up the ways for n - 1, n - 2 and n - 3.
2. Smallest cases: 0 steps give 1 way, fewer than 0 give none.
3. Keep every answer in a list or dictionary. Before you calculate, look whether it is there.
4. Or go upwards with a loop and carry only the last three answers.

### Code
```cpp
long long climb(int n, std::vector<long long>& known) {
    if (n < 0) return 0;
    if (n == 0) return 1;
    if (known[n] != 0) return known[n];
    return known[n] = climb(n - 1, known) + climb(n - 2, known) + climb(n - 3, known);
}

long long climb(int n) {
    std::vector<long long> known(n + 1, 0);
    return climb(n, known);
}
```
```cs
long Climb(int n)
{
    Dictionary<int, long> known = new() { [0] = 1 };

    long Go(int k)
    {
        if (k < 0) return 0;
        if (known.TryGetValue(k, out long ways)) return ways;
        return known[k] = Go(k - 1) + Go(k - 2) + Go(k - 3);
    }

    return Go(n);
}
```
```py
def climb(n):
    known = {0: 1}

    def go(k):
        if k < 0:
            return 0
        if k not in known:
            known[k] = go(k - 1) + go(k - 2) + go(k - 3)
        return known[k]

    return go(n)
```
Without the memory, n = 35 needs more than a billion calls. With it, about 100. You have just written your first dynamic programming solution.

## How many levels
medium | 5 | recursion, nested data
kind: choice
part: When recursion wins

A portfolio can hold stocks and other portfolios, and those can hold portfolios again. You want the total value. Why is recursion the natural choice?

```choices
+ The number of levels inside is unknown | One function handles each level by calling itself for the ones inside
- Recursion is always faster than a loop | A call costs a little more than a round of a loop
- Loops cannot add up money | They can. The problem is the unknown number of levels
- Recursion needs no memory | Each waiting call needs a sheet on the pile
```

### Question
Try to write it with loops. How many loops inside each other would you need?

### Logic
1. One loop handles one level.
2. The number of levels is unknown, so the number of loops would be as well.
3. The value of an inner portfolio is the same question again, only smaller.

### Code
Such nested data is called a tree. The lessons about trees use exactly this recipe: trust the answer for the smaller tree, and add your own part.
