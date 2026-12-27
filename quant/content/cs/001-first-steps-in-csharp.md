---
title: First steps in C#
about: Print, keep values, calculate with exact money and decide, from the very first line
minutes: 20
---
C# is the language of .NET, the platform of Microsoft. Banks and trading firms use it for order screens, risk checks, reports and services around SQL Server. You need nothing for this lesson. If you did the first C++ lessons, you will be quick: the ideas are the same, and most signs too. A small table at the end of each part shows what is different.

## The first program

```cs run
Console.WriteLine("Hello, market");
Console.Write("2 trades ");
Console.WriteLine("today");
```
```out
Hello, market
2 trades today
```

- `Console.WriteLine` prints something and ends the line. `Console.Write` prints without ending it.
- Text stands in double quotes. Every instruction ends with `;`.
- The program runs from top to bottom.
- `// ...` is a comment. The computer skips it, it is for people.

| C++ | C# |
|---|---|
| `#include` on top, code in `main` | You may start with the first instruction |
| `std::cout << "a\n";` | `Console.WriteLine("a");` |

## Boxes with a type

```cs run
string symbol = "AAPL";
int quantity = 100;
double yield = 1.5;
decimal price = 190.25m;
bool isOpen = true;
char side = 'B';

quantity = quantity + 50;
Console.WriteLine($"{symbol} {quantity} at {price}, open: {isOpen}");
```
```out
line 3: warning: The variable 'yield' is assigned but its value is never used. (CS0219)
line 6: warning: The variable 'side' is assigned but its value is never used. (CS0219)
AAPL 150 at 190.25, open: True
```

A variable is a box with a name. The type in front says what may go in: `int` for whole numbers, `double` and `decimal` for numbers with a fraction, `bool` for true or false, `string` for text, `char` for one character.

- `=` means "put the right side into the box on the left". The old value is gone.
- `$"..."` is a text with holes. What stands in `{ }` is filled in. You will use it all the time.
- C# does not let you read a box that never got a value. The compiler refuses the program, which saves you from a whole group of C++ mistakes.

Instead of the type you may write `var`, for example `var quantity = 100;`. The compiler takes the type from the right side, and it stays fixed.

## Calculate, and stay exact

```cs run
Console.WriteLine(7 / 2);
Console.WriteLine(7 % 2);
Console.WriteLine(7 / 2.0);
Console.WriteLine(0.1 + 0.2);
Console.WriteLine(0.1m + 0.2m);
```
```out
3
1
3.5
0.30000000000000004
0.3
```

- Two whole numbers give a whole number: `7 / 2` is 3, the fraction is cut off. `%` is the rest.
- As soon as one side is a `double`, the result has a fraction.
- `double` cannot store 0.1 exactly, so tiny errors appear. `decimal` counts in tens like you do. **Money is a `decimal`**, and its numbers end with an `m`.

Short forms: `quantity += 10;` adds 10, `count++;` adds 1. Rounding: `Math.Round(price, 2)`. The larger of two: `Math.Max(a, b)`.

A text does not become a number by itself. `int.Parse("250")` makes the number, and `250.ToString()` makes the text.

## Decide, and answer with a method

```cs run
string Side(int position)
{
    if (position > 0)
    {
        return "long";
    }
    else if (position < 0)
    {
        return "short";
    }
    return "flat";
}

Console.WriteLine(Side(100));
Console.WriteLine(Side(-5));
Console.WriteLine(Side(0));
```
```out
long
short
flat
```

A function is called a **method** in C#. The head says what comes out (`string`), the name, and what goes in (`int position`). `return` hands the answer back and ends the method.

- The conditions are checked from top to bottom, and the first true one wins.
- Compare with `==`, `!=`, `<`, `<=`, `>`, `>=`. Join with `&&` (and), `||` (or), and turn around with `!`.
- `condition ? a : b` chooses between two values in one line.
- Unlike C++, an `if` only accepts a `bool`. The mistake `if (x = 5)` does not compile.

The checks in this app call your method with several inputs and compare what it returns. So write the method, and let it return the answer instead of printing it.

| C++ | C# |
|---|---|
| `std::string`, `std::max(a, b)` | `string`, `Math.Max(a, b)` |
| `"a == b"` compares text | The same, `==` compares text by its content |
| names like `is_open` | methods like `IsOpen`, variables like `isOpen` |

# Practice

## Print two lines
easy | 3 | output
kind: trace
part: The first program

What does this print?

```cs trace
Console.Write("A");
Console.WriteLine("B");
Console.Write("C");
```
```out
AB
C
```

### Question
Which of the three instructions ends the line?

### Logic
1. `Write` leaves the cursor in the line.
2. `WriteLine` prints and then ends the line.
3. So the C stands in the second line.

### Code
In C++ you would write `"\n"` where the line should end. That works in C# as well.

## What is wrong here
easy | 3 | syntax
kind: choice
part: The first program

`Console.Writeline("Hi")` does not compile. What has to change? Pick every one that is right.

```choices
+ The L must be large: WriteLine | C# sees large and small letters as different, so Writeline is an unknown name
+ A semicolon is missing at the end | Every instruction ends with one
- The quotes must be single ones | Single quotes are for one character, a char
- The line needs an include above it | That is C++. Console is known in C# without one
```

### Question
Compare the line with the examples above, sign by sign.

### Logic
1. Look at the name: large and small letters count.
2. Look at the end of the line.

### Code
The compiler names the line and the problem. Read its first message, fix it, and run again. Later messages are often only a result of the first.

## Follow the boxes
easy | 3 | variables
kind: trace
part: Boxes with a type

What does this print?

```cs trace
int a = 5;
int b = a;
a = a + 1;
b = b * 2;
Console.WriteLine($"{a} {b}");
```
```out
6 10
```

### Question
Does b change when a changes?

### Logic
1. `int b = a` copies the 5.
2. After that they are two separate boxes.
3. a becomes 6, b becomes 10.

### Code
Numbers are copied. With objects of a class it will be different, and you will see that in the OOP lessons.

## Which type
easy | 3 | types
kind: match
part: Boxes with a type
labels: int | decimal | double | bool | string

Which type fits best?

```pairs
The number of shares in an order => int | A whole number
The price of a share in dollars => decimal | Money has to be exact
The measured temperature of a machine => double | A measured value is never exact, and double is fast
Whether the market is open => bool | Two possible values
An account number such as 00471 => string | You never calculate with it, and an int would lose the zeros in front
The fee of an order => decimal | Money again
```

### Question
Ask first: do I calculate with it? Then: does it have a fraction? Then: does it have to be exact?

### Logic
1. Yes or no: bool.
2. Not for calculating: string.
3. Whole: int. Exact fraction: decimal. Measured fraction: double.

### Code
The rule "money is decimal" is asked in almost every C# interview.

## Average of three prices
easy | 5 | arithmetic, decimal
part: Calculate, and stay exact

Write the method `Average(a, b, c)` for three prices. Round the result to two decimals.

```cs head
decimal Average(decimal a, decimal b, decimal c)
```
```cs tests
Average(1m, 2m, 3m) == 2m
Average(10m, 10m, 11m) == 10.33m
Average(0.1m, 0.2m, 0.3m) == 0.2m
```

### Question
In which order does the computer calculate, and where do you need brackets?

### Logic
1. Add up all three first, so the sum needs brackets.
2. Divide by 3.
3. `Math.Round(value, 2)` rounds.

### Code
```cs
decimal Average(decimal a, decimal b, decimal c)
{
    return Math.Round((a + b + c) / 3, 2);
}
```
You may write the 3 without an `m`, because a whole number fits into a decimal without losing anything. `3.0` would not compile, it is a double.

## The share that is always zero
easy | 4 | integer division
kind: bug
part: Calculate, and stay exact

`Percent(part, whole)` should give the share in percent, with its fraction. For 1 of 8 that is 12.5. Click the line with the mistake, then repair the method.

```cs buggy
double Percent(int part, int whole)
{
    double share = part / whole; //!bug
    return share * 100;
}
```
```cs tests
Percent(1, 8) == 12.5
Percent(1, 2) == 50
Percent(3, 3) == 100
```

### Question
Which types stand left and right of the `/`? When does the fraction get lost?

### Logic
1. Both are `int`, so 1 / 8 is 0. Only then is the 0 put into a `double`.
2. One side has to be a `double` before the division.
3. `(double)part` turns the value into a double.

### Code
```cs
double Percent(int part, int whole)
{
    double share = (double)part / whole;
    return share * 100;
}
```
`part * 100.0 / whole` works as well, because the first step already gives a double.

## Side of a trade
easy | 4 | conditions
part: Decide, and answer with a method

Write `Better(side, first, second)`. For the side `'B'` (you buy) it gives the lower of the two prices, for any other side the higher one.

```cs head
decimal Better(char side, decimal first, decimal second)
```
```cs tests
Better('B', 10m, 11m) == 10m
Better('S', 10m, 11m) == 11m
Better('B', 12m, 11m) == 11m
Better('S', 5m, 5m) == 5m
```

### Question
There are two questions: which side, and which price. Which library methods answer the second one?

### Logic
1. When the side is `'B'`, return `Math.Min`.
2. Otherwise return `Math.Max`.

### Code
```cs
decimal Better(char side, decimal first, decimal second)
{
    return side == 'B' ? Math.Min(first, second) : Math.Max(first, second);
}
```
`'B'` is a char and `"B"` is a string. Comparing the two does not compile.

## The fee table
medium | 7 | conditions, decimal
part: Decide, and answer with a method

A broker takes 0.10 per share for up to 1,000 shares, and 0.05 per share for each share above that. The fee is never below 5 and never above 200. Write `Fee(shares)`.

```cs head
decimal Fee(int shares)
```
```cs tests
Fee(100) == 10m
Fee(10) == 5m
Fee(1000) == 100m
Fee(1500) == 125m
Fee(100000) == 200m
```

### Question
Work out 1,500 shares by hand. How many cost 0.10, and how many 0.05?

### Logic
1. The first part has at most 1,000 shares: `Math.Min(shares, 1000)`.
2. The second part is what is left above 1,000, and never below 0.
3. Add up both parts, then hold the result between 5 and 200.

### Code
```cs
decimal Fee(int shares)
{
    int first = Math.Min(shares, 1000);
    int rest = Math.Max(shares - 1000, 0);
    decimal fee = first * 0.10m + rest * 0.05m;
    return Math.Clamp(fee, 5m, 200m);
}
```
`Math.Clamp` holds a value between two limits. With `Max` and `Min` you can build the same.

## Is the order allowed
medium | 6 | conditions, bool
part: Decide, and answer with a method

Write `Check(quantity, price, limit)`. It gives the text `"bad quantity"` if the quantity is not above 0, `"bad price"` if the price is not above 0, `"too large"` if quantity times price is above the limit, and otherwise `"ok"`. Check in this order.

```cs head
string Check(int quantity, decimal price, decimal limit)
```
```cs tests
Check(100, 10m, 5000m) == "ok"
Check(0, 10m, 5000m) == "bad quantity"
Check(10, 0m, 5000m) == "bad price"
Check(100, 50.01m, 5000m) == "too large"
Check(-1, -1m, 5000m) == "bad quantity"
```

### Question
Which answers can you give at once, without looking at the rest?

### Logic
1. One `if` with a `return` for each reason, in the order of the text.
2. Whoever gets through all of them is ok.

### Code
```cs
string Check(int quantity, decimal price, decimal limit)
{
    if (quantity <= 0) return "bad quantity";
    if (price <= 0) return "bad price";
    if (quantity * price > limit) return "too large";
    return "ok";
}
```
"Not above 0" is `<= 0`. Such early returns are called guards. They keep the code flat, without one `if` inside the other.
