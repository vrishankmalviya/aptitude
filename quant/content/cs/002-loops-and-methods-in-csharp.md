---
title: Loops and methods in C#
about: Repeat work, cut it into methods, and see what C# lets a method hand back
minutes: 20
---
Loops look the same in C# as in C++. So this lesson goes through them quickly, with many short tasks, and then shows what C# can do with methods: defaults, named arguments, several results at once.

## Three loops

```cs run
for (int i = 0; i < 4; i++)
{
    Console.Write($"{i} ");
}
Console.WriteLine();

int money = 1000;
int days = 0;
while (money > 500)
{
    money -= money / 10;
    days++;
}
Console.WriteLine($"{days} days, {money} left");

foreach (char c in "AAPL")
{
    Console.Write($"{c}.");
}
Console.WriteLine();
```
```out
0 1 2 3
7 days, 480 left
A.A.P.L.
```

- `for`: a counter is made, the condition is checked before each round, and the counter grows after each round. `i < 4` with a start at 0 means four rounds.
- `while`: as long as the condition is true. Something in the block must bring the end closer.
- `foreach`: one round for each element, here for each character of a text. You need no index, so you cannot get it wrong.

`break` ends the loop, `continue` goes to the next round, `return` ends the whole method.

## The four loops you always need

Count, sum up, find the best, find the first. Almost every task is one of them:

```cs run
int CountSevens(int n)
{
    int count = 0;
    while (n > 0)
    {
        if (n % 10 == 7) count++;
        n /= 10;
    }
    return count;
}

int FirstDivisor(int n)
{
    for (int i = 2; i < n; i++)
    {
        if (n % i == 0) return i;
    }
    return n;
}

Console.WriteLine($"{CountSevens(7707)} {FirstDivisor(35)} {FirstDivisor(13)}");
```
```out
3 5 13
```

- Counting: a box with 0 **before** the loop, one step inside, `return` **after** it.
- Searching: `return` inside the loop as soon as it is found, and a second `return` after the loop for "not found".

If a loop gives a wrong result, write down the boxes round by round on paper. This dry run finds the mistake faster than staring at the code.

## Methods that are pleasant to call

```cs run
decimal Fee(decimal value, decimal rate = 0.001m, decimal minimum = 1m)
{
    return Math.Max(value * rate, minimum);
}

decimal Square(decimal x) => x * x;

Console.WriteLine(Fee(5000m));
Console.WriteLine(Fee(5000m, 0.002m));
Console.WriteLine(Fee(500m, minimum: 0.1m));
Console.WriteLine(Square(1.5m));
```
```out
5.000
10.000
0.500
2.25
```

- `rate = 0.001m` is a default. The call may leave it out.
- `minimum: 0.1m` names the parameter in the call. So you can skip the ones before it, and the reader knows what the number means.
- `=> x * x;` is the short form for a method that only consists of one `return`.
- `void` in front of a method means that it gives nothing back.

## Several results at once

C# can return a few values together, without a struct. This is called a **tuple**:

```cs run
(int hours, int minutes) Split(int total)
{
    return (total / 60, total % 60);
}

var t = Split(135);
Console.WriteLine($"{t.hours}:{t.minutes}");

(int h, int m) = Split(61);
Console.WriteLine($"{h} and {m}");

int a = 3, b = 8;
(a, b) = (b, a);
Console.WriteLine($"{a} {b}");
```
```out
2:15
1 and 1
8 3
```

The parts have names, so you can read them with a dot, or take the tuple apart into variables. The last lines show the shortest way to swap two values.

| C++ | C# |
|---|---|
| `for (char c : text)` | `foreach (char c in text)` |
| a small `struct` for two results | a tuple |
| `int& n` | `ref int n`, and it is rarely needed |

# Practice

## Count the rounds
easy | 3 | for loop
kind: trace
part: Three loops

What does this print?

```cs trace
int sum = 0;
for (int i = 10; i > 0; i -= 3)
{
    Console.Write($"{i} ");
    sum += i;
}
Console.WriteLine(sum);
```
```out
10 7 4 1 22
```

### Question
Write down every value of i for which the condition is true.

### Logic
1. 10, 7, 4, 1. The next one is -2, and -2 is not above 0.
2. The sum is 22.

### Code
A counter does not have to hit the limit exactly. That is why you compare with `>` and not with `!= 0`, which would never end here.

## Which loop
easy | 3 | loops
kind: match
part: Three loops
labels: for | while | foreach

Which loop fits best?

```pairs
Print every character of a text => foreach | You need each element and no position
Divide a number by 10 until it is 0 => while | You know when to stop, not how many rounds there are
Compare each price with the one of the day before => for | You need the index to get at the neighbour
Read messages until one says stop => while | Nobody knows how many will come
Do something exactly 12 times => for | The number of rounds is known
Add up all prices of a list => foreach | Only the elements matter
```

### Question
Do you know the number of rounds? Do you need the position?

### Logic
1. Only the elements: foreach.
2. A number of rounds, or a position: for.
3. Only a condition for the end: while.

### Code
All three can do the same work. The right one tells the reader what kind of repetition it is.

## Sum of squares
easy | 4 | loops, sums
part: The four loops you always need

Write `SumOfSquares(n)`: 1*1 + 2*2 + ... + n*n.

```cs head
int SumOfSquares(int n)
```
```cs tests
SumOfSquares(3) == 14
SumOfSquares(1) == 1
SumOfSquares(0) == 0
SumOfSquares(10) == 385
```

### Question
What is the start value of the box, and how much is added in the round with i?

### Logic
1. A box with 0 before the loop.
2. For i from 1 to n, n included, add `i * i`.
3. Return the box after the loop.

### Code
```cs
int SumOfSquares(int n)
{
    int sum = 0;
    for (int i = 1; i <= n; i++) sum += i * i;
    return sum;
}
```
If only one instruction belongs to the loop, you may leave out the brackets.

## The early no
easy | 5 | loops, early exit
kind: bug
part: The four loops you always need

`IsPrime(9)` says true. Click the line with the mistake, then repair the method.

```cs buggy
bool IsPrime(int n)
{
    if (n < 2) return false;
    for (int i = 2; i * i <= n; i++)
    {
        if (n % i == 0) return false;
        else return true; //!bug
    }
    return true;
}
```
```cs tests
IsPrime(9) == false
IsPrime(7) == true
IsPrime(2) == true
IsPrime(1) == false
IsPrime(25) == false
```

### Question
How many divisors does the method try for n = 9 before it answers?

### Logic
1. 9 cannot be divided by 2, so the method says "prime" after the first round.
2. One divisor is enough for no. For yes, all of them have to be tried.
3. So the yes may only come after the loop, and there it already is.

### Code
```cs
bool IsPrime(int n)
{
    if (n < 2) return false;
    for (int i = 2; i * i <= n; i++)
    {
        if (n % i == 0) return false;
    }
    return true;
}
```
A `return` in both branches of an `if` inside a loop means that the loop never gets to a second round.

## How long until zero
medium | 6 | while loop
part: The four loops you always need

Take a number above 0. If it is even, halve it. If it is odd, multiply it by 3 and add 1. Write `Steps(n)`: how many steps does it take until the number is 1?

```cs head
int Steps(int n)
```
```cs tests
Steps(1) == 0
Steps(6) == 8
Steps(8) == 3
Steps(27) == 111
```

### Question
Do you know the number of rounds before? What is the condition for going on?

### Logic
1. While n is not 1: choose one of the two rules, and count the step.
2. Return the counter.
3. 27 climbs up to 9,232 on the way, which still fits into an int.

### Code
```cs
int Steps(int n)
{
    int steps = 0;
    while (n != 1)
    {
        n = n % 2 == 0 ? n / 2 : 3 * n + 1;
        steps++;
    }
    return steps;
}
```
Nobody has proved that this ends for every number. It is called the Collatz problem, and it is a popular warm-up.

## Call it right
easy | 3 | default arguments
kind: choice
part: Methods that are pleasant to call

The head is `void Send(string symbol, int quantity = 100, bool urgent = false)`. Which calls compile? Pick every one that is right.

```choices
+ Send("AAPL"); | Both of the others have a default
+ Send("AAPL", urgent: true); | The name lets you skip the quantity
- Send("AAPL", true); | The second place is the quantity, and a bool does not fit into an int
- Send(quantity: 50); | The symbol has no default, so it must be given
- Send("AAPL", 50, true, false); | There are only three parameters
```

### Question
Which parameters must always be given? What happens to a value without a name?

### Logic
1. Without a name, values go in from left to right.
2. With a name you can skip parameters that have a default.
3. A parameter without a default must be there.

### Code
Name a `true` or `false` in a call even when you do not have to. `Send("AAPL", 50, true)` tells the reader nothing.

## A price that is rounded to the tick
medium | 6 | methods, decimal
part: Methods that are pleasant to call

Prices on an exchange move in steps, called ticks. Write `ToTick(price, tick, up)`. It gives the largest multiple of the tick that is not above the price. If `up` is true, it gives the smallest multiple that is not below it. The defaults are a tick of 0.05 and `up` = false. Prices are never negative.

```cs head
decimal ToTick(decimal price, decimal tick = 0.05m, bool up = false)
```
```cs tests
ToTick(10.03m) == 10.00m
ToTick(10.03m, up: true) == 10.05m
ToTick(10.05m, up: true) == 10.05m
ToTick(7.9m, 0.25m) == 7.75m
ToTick(0.04m) == 0m
```

### Question
How many complete ticks fit into the price? When do you need one more?

### Logic
1. `price / tick` is a decimal with a fraction. `Math.Floor` cuts it down, `Math.Ceiling` goes up.
2. Multiply the number of ticks by the tick.

### Code
```cs
decimal ToTick(decimal price, decimal tick = 0.05m, bool up = false)
{
    decimal ticks = up ? Math.Ceiling(price / tick) : Math.Floor(price / tick);
    return ticks * tick;
}
```
With `double` this goes wrong: 10.05 / 0.05 is not exactly 201 there, and rounding up could give one tick too many.

## Minutes and seconds
easy | 4 | tuples
part: Several results at once

Write `Clock(seconds)`, which gives a tuple with the hours, minutes and seconds.

```cs head
(int hours, int minutes, int seconds) Clock(int total)
```
```cs tests
Clock(3661) == (1, 1, 1)
Clock(59) == (0, 0, 59)
Clock(7200) == (2, 0, 0)
Clock(3600).hours == 1
```

### Question
How many complete hours are in it, and how many seconds are left after that?

### Logic
1. The hours are `total / 3600`.
2. The rest is `total % 3600`. Its minutes are that divided by 60.
3. The seconds are `total % 60`.

### Code
```cs
(int hours, int minutes, int seconds) Clock(int total)
{
    return (total / 3600, total % 3600 / 60, total % 60);
}
```
Two tuples are equal when all their parts are equal. So the checks can compare them directly.

## Best and worst digit
medium | 7 | tuples, best so far
part: Several results at once

Write `Digits(n)`, which gives the smallest and the largest digit of a number that is not negative.

```cs head
(int low, int high) Digits(int n)
```
```cs tests
Digits(5072) == (0, 7)
Digits(4) == (4, 4)
Digits(0) == (0, 0)
Digits(999) == (9, 9)
Digits(1000) == (0, 1)
```

### Question
You carry two boxes. What should be in them before the first round? Which digit do you know already?

### Logic
1. Start both boxes with the last digit, `n % 10`.
2. While n is above 0, take the last digit, compare it with both boxes, then remove it.
3. For 0 the loop does not run, and both boxes hold 0.

### Code
```cs
(int low, int high) Digits(int n)
{
    int low = n % 10, high = n % 10;
    while (n > 0)
    {
        int digit = n % 10;
        low = Math.Min(low, digit);
        high = Math.Max(high, digit);
        n /= 10;
    }
    return (low, high);
}
```
Start "best so far" with a real element, never with 0. If `low` started at 0, it could never be anything else.
