---
title: Your first C++ program
about: Print something, give values a name, calculate, and write your first answers
minutes: 25
---
This is the very beginning. You need to know nothing. After this lesson you can read a small C++ program, store values, calculate with them, and answer your first coding questions.

A program is a list of instructions for the computer. You write it as text. A second program, the **compiler**, checks this text and turns it into something the computer can run. If it finds a mistake, it tells you the line, and nothing runs. That is good news: many mistakes never leave your desk.

| Word | In plain words |
|---|---|
| compiler | Reads your code, refuses what makes no sense, and builds the program |
| statement | One instruction. It ends with `;` |
| variable | A box with a name. A value lies in it |
| type | What kind of value fits into the box: a whole number, a text and so on |

## The first program

Press Run. The first time takes a moment, because the compiler is being loaded into your browser.

```cpp run
#include <iostream>

int main() {
    std::cout << "Hello, market\n";
    std::cout << "2 trades today\n";
}
```
```out
Hello, market
2 trades today
```

Line by line:

- `#include <iostream>` fetches a part of the standard library, here the part that can print. Without this line the compiler does not know `std::cout`.
- `int main() {` is where every program starts. Everything between `{` and `}` belongs to it.
- `std::cout << "..."` sends a text to the screen. Read `<<` as "put this out". `std::` means "from the standard library".
- `\n` means "go to the next line". Without it the next text would stand right behind.
- Every statement ends with `;`. It is the full stop of C++.

You can put out several things in one go, and text behind `//` is a note for people that the compiler skips:

```cpp run
#include <iostream>

int main() {
    // three things, one after the other
    std::cout << "AAPL" << " " << 190 << "\n";
}
```
```out
AAPL 190
```

Now press Edit, change the number, and run it again. You cannot break anything here.

## Values with a name

A program has to remember things: a price, a quantity, a symbol. You give a value a name, and in C++ you also say its **type**:

```cpp run
#include <iostream>
#include <string>

int main() {
    std::string symbol = "AAPL";
    int quantity = 100;
    double price = 190.25;
    char side = 'B';
    bool is_open = true;

    std::cout << symbol << " " << quantity << " " << price << " " << side << " " << is_open << "\n";
}
```
```out
AAPL 100 190.25 B 1
```

| Type | What fits in | Example |
|---|---|---|
| `int` | a whole number | `100`, `-7` |
| `double` | a number with a fraction | `190.25` |
| `std::string` | a text, in double quotes | `"AAPL"` |
| `char` | one single character, in single quotes | `'B'` |
| `bool` | yes or no | `true`, `false` |

A `bool` prints as `1` for true and `0` for false.

The type comes first, then the name, then `=` and the value. You write the type only once, when the box is made. After that you use the name alone, and you may put a new value in:

```cpp run
#include <iostream>

int main() {
    int position = 100;
    position = 250;
    position = position + 50;
    std::cout << position << "\n";
}
```
```out
300
```

`=` does not mean "is equal". It means: **work out the right side, then put the result into the box on the left.** So `position = position + 50` is not nonsense. It takes 250 out, adds 50, and puts 300 back. The old value is gone.

## Calculate

`+`, `-`, `*` and `/` do what you expect, and brackets work as in school. There is one surprise, and it is the most common beginner mistake in C++:

```cpp run
#include <iostream>

int main() {
    std::cout << 7 / 2 << "\n";
    std::cout << 7 % 2 << "\n";
    std::cout << 7.0 / 2 << "\n";
}
```
```out
3
1
3.5
```

- Two **whole** numbers give a whole number. `7 / 2` is `3`, and the rest is thrown away. It is not rounded.
- `%` gives exactly this rest: 7 is 3 times 2, and 1 is left. You will use it more often than you think, for example to ask "is this number even?"
- If at least one side has a fraction type, you get the fraction. `7.0` is a `double`, `7` is an `int`.

When both values lie in `int` boxes, turn one of them into a `double` first:

```cpp run
#include <iostream>

int main() {
    int filled = 45;
    int ordered = 60;
    double rate = static_cast<double>(filled) / ordered;
    std::cout << rate << "\n";
}
```
```out
0.75
```

`static_cast<double>(filled)` means "this value as a `double`". The box `filled` itself stays an `int`.

Changing a value by a step is so common that there are short forms. `x += 5` is the same as `x = x + 5`, and `++x` adds 1. There are also `-=`, `*=`, `/=` and `--x`.

## How you answer here

In a coding round nobody asks you to print something. You get the head of a **function**, and you write what happens inside. This is a finished one:

```cpp run
#include <iostream>

int cost(int quantity, int price) {
    return quantity * price;
}

int main() {
    std::cout << cost(100, 19) << "\n";
    std::cout << cost(3, 50) << "\n";
}
```
```out
1900
150
```

- `int cost(int quantity, int price)` says: this is called `cost`, it gets two whole numbers, and it gives back a whole number (the first `int`).
- `return` hands back the result and ends the function.
- `cost(100, 19)` uses it. 100 goes into `quantity`, 19 goes into `price`.

In the questions you see the head under "Write this". You write this line, then `{`, your statements, and `}`. Then press Check. You do not need `main` and you do not print anything. Later there is a whole lesson about functions. For now this shape is enough.

# Practice

## Read the first lines
easy | 2 | output, reading code
kind: trace
part: The first program

Type exactly what this prints.

```cpp trace
#include <iostream>

int main() {
    std::cout << "buy" << " " << "sell\n";
    std::cout << "hold";
    std::cout << "!\n";
}
```
```out
buy sell
hold!
```

### Question
Go through the three statements in order. Where does a new line begin, and where not?

### Logic
1. A new line only begins where `\n` stands.
2. The second statement has none, so the third goes on in the same line.

### Code
`std::cout` never starts a new line by itself. This is different from `print` in Python.

## What the compiler refuses
easy | 2 | compiler, statements
kind: choice
part: The first program

Which line does the compiler accept?

```choices
+ std::cout << "ready\n"; | Everything is there: the name with std::, <<, a text in double quotes and the ; at the end
- std::cout << "ready\n" | The ; at the end is missing. The compiler would complain about the line below, because it is still waiting for the end of this one
- cout << "ready\n"; | Without std:: the compiler does not know the name
- std::cout << ready\n; | A text needs double quotes. Without them ready is the name of a variable that does not exist
- std::cout < "ready\n"; | A single < means "less than". Putting out needs two of them
```

### Question
Look at three things in each line: the name, the quotes, and the end.

### Logic
1. The name is `std::cout`, with `std::`.
2. Text stands in double quotes.
3. Each statement ends with `;`.

### Code
When the compiler names a line and that line looks fine, look at the line **above**. A missing `;` is noticed one line too late.

## Choose the type
easy | 3 | types
kind: match
part: Values with a name
labels: int | double | std::string | char | bool

Which type fits best?

```pairs
The number of shares in an order => int | Shares are counted in whole numbers
The price 190.25 => double | It has a fraction
The symbol "MSFT" => std::string | More than one character, in double quotes
The side 'S' => char | One character in single quotes
Is the market open? => bool | There are only two answers, yes and no
The average of five prices => double | An average of whole numbers can have a fraction
The name of a trader => std::string | It is a text
```

### Question
Ask for each line: is it counted, measured, written, or a yes or no?

### Logic
1. Counted things are `int`, measured things are `double`.
2. A text is a `std::string`, one character can be a `char`.
3. If the only answers are yes and no, it is a `bool`.

### Code
Later you will see that exact money is better kept as a whole number of cents. For now `double` is fine for prices.

## Three boxes
easy | 3 | variables, assignment
kind: trace
part: Values with a name

What does this print?

```cpp trace
#include <iostream>

int main() {
    int a = 5;
    int b = a;
    a = 8;
    b = b + 1;
    std::cout << a << " " << b << "\n";
}
```
```out
8 6
```

### Question
Draw two boxes, a and b. Go down line by line and write the new value into the box.

### Logic
1. `int b = a;` copies the value 5 into b. From then on the two boxes have nothing to do with each other.
2. a becomes 8. b still holds 5.
3. b becomes 5 + 1.

### Code
`b = a` copies a value once. It does not tie the two together. Drawing boxes like this is the skill behind every coding round.

## Swap two prices
easy | 5 | variables, assignment
kind: bug
part: Values with a name

This function gets two prices and should give back `first * 1000 + second` after swapping them. For 7 and 3 the answer is 3007. It gives 3003. Click the line with the mistake, then repair the function.

```cpp buggy
int swapped(int first, int second) {
    first = second; //!bug
    second = first;
    return first * 1000 + second;
}
```
```cpp tests
swapped(7, 3) == 3007
swapped(1, 2) == 2001
swapped(5, 5) == 5005
```

### Question
Go through it with 7 and 3. What lies in both boxes after the first line?

### Logic
1. `first = second` puts 3 into `first`. The 7 is gone, nobody has it any more.
2. So put the 7 aside first, in a third box.
3. Then fill `first`, and take the 7 from the third box for `second`.

### Code
```cpp
int swapped(int first, int second) {
    int kept = first;
    first = second;
    second = kept;
    return first * 1000 + second;
}
```
A value that is written over is gone for good. C++ also has a ready `std::swap(a, b)`, and it does exactly this.

## What is left over
easy | 3 | division, remainder
kind: trace
part: Calculate

What does this print?

```cpp trace
#include <iostream>

int main() {
    std::cout << 17 / 5 << " " << 17 % 5 << "\n";
    std::cout << 3 / 4 << " " << 3 % 4 << "\n";
    std::cout << 10 - 2 * 3 << "\n";
}
```
```out
3 2
0 3
4
```

### Question
How often does 5 fit into 17 completely, and what remains? How often does 4 fit into 3?

### Logic
1. 5 fits into 17 three times, that is 15, and 2 remain.
2. 4 does not fit into 3 at all, so 0 times, and all 3 remain.
3. `*` comes before `-`.

### Code
`3 / 4` is 0 and not 0.75. Percentages that are always 0 come from exactly this.

## Lots of one hundred
easy | 4 | division, remainder
part: Calculate

Shares are often traded in lots of 100. Write `odd_shares(shares)`, which says how many shares are left over when you fill as many complete lots as possible.

```cpp head
int odd_shares(int shares)
```
```cpp tests
odd_shares(350) == 50
odd_shares(400) == 0
odd_shares(99) == 99
odd_shares(0) == 0
```

### Question
350 shares are 3 lots of 100, and 50 shares are left. Which sign gives you what is left?

### Logic
1. A lot has 100 shares.
2. The rest of a division is given by `%`.
3. Hand it back with `return`.

### Code
```cpp
int odd_shares(int shares) {
    return shares % 100;
}
```
`shares / 100` would be the number of complete lots. The two always belong together: `shares / 100 * 100 + shares % 100` is `shares` again.

## The average that lost a half
easy | 5 | division, types
part: Calculate

Write `middle(low, high)`, which gives the value exactly between two whole numbers. Between 3 and 4 it is 3.5.

```cpp head
double middle(int low, int high)
```
```cpp tests
middle(3, 4) == 3.5
middle(10, 20) == 15
middle(1, 2) == 1.5
middle(-3, 0) == -1.5
```

### Question
Add both and divide by two. The result has to keep its fraction, although both inputs are whole numbers.

### Logic
1. `low + high` is a whole number.
2. Whole number divided by whole number throws the fraction away.
3. So divide by `2.0`, not by `2`.

### Code
```cpp
double middle(int low, int high) {
    return (low + high) / 2.0;
}
```
`return (low + high) / 2;` gives 3 for 3 and 4. That the function gives back a `double` does not help: the fraction is lost before.

## Cost of an order
easy | 4 | functions, arithmetic
part: How you answer here

Write `order_cost(quantity, price, fee)`: the quantity times the price, plus a fixed fee.

```cpp head
double order_cost(int quantity, double price, double fee)
```
```cpp tests
order_cost(100, 10.5, 1) == 1051
order_cost(1, 200, 0) == 200
order_cost(0, 99.5, 2.5) == 2.5
```

### Question
Three values come in, one goes out. For 100 shares at 10.5 with a fee of 1: 1050 + 1.

### Logic
1. Write the head as it is shown, then `{`.
2. Multiply, then add the fee. `*` comes first by itself.
3. Hand the result back with `return`, and close with `}`.

### Code
```cpp
double order_cost(int quantity, double price, double fee) {
    return quantity * price + fee;
}
```
An `int` times a `double` gives a `double`, so nothing is lost here.

## Minutes since the open
easy | 6 | arithmetic, functions
part: How you answer here

The market opens at 9:30. Write `since_open(hour, minute)`, which says how many minutes have passed since then. At 10:00 it is 30.

```cpp head
int since_open(int hour, int minute)
```
```cpp tests
since_open(10, 0) == 30
since_open(9, 30) == 0
since_open(16, 0) == 390
since_open(9, 0) == -30
```

### Question
It is hard to subtract times. It is easy to subtract minutes. How many minutes after midnight is 10:00, and how many is 9:30?

### Logic
1. Turn the time into minutes since midnight: hour times 60 plus minute.
2. 9:30 is 9 * 60 + 30 = 570.
3. Subtract.

### Code
```cpp
int since_open(int hour, int minute) {
    int now = hour * 60 + minute;
    int open = 9 * 60 + 30;
    return now - open;
}
```
Two steps with a name are easier to read than one long line. Turning everything into the smallest unit first is a trick that works for times, money and distances.

## Gain in percent
medium | 6 | arithmetic, functions
part: How you answer here

Write `gain_percent(bought, sold)`. If you buy at 80 and sell at 100, you have gained 25 percent.

```cpp head
double gain_percent(int bought, int sold)
```
```cpp tests
gain_percent(80, 100) == 25
gain_percent(100, 80) == -20
gain_percent(8, 9) == 12.5
gain_percent(50, 50) == 0
```

### Question
The gain is 20. How much is this compared with the 80 you paid?

### Logic
1. The difference is `sold - bought`.
2. Compare it with what you paid: divide by `bought`.
3. Percent means times 100. Take care that no fraction gets lost on the way.

### Code
```cpp
double gain_percent(int bought, int sold) {
    return 100.0 * (sold - bought) / bought;
}
```
`100.0` stands in front, so everything after it is worked out with fractions. `(sold - bought) / bought * 100.0` would be 0 for 80 and 100, because the division comes first and both sides are whole numbers.

## Turn a number around
medium | 8 | division, remainder
part: How you answer here

Write `turned(n)` for a number with exactly three digits. It gives back the digits in the other direction: 123 becomes 321.

```cpp head
int turned(int n)
```
```cpp tests
turned(123) == 321
turned(907) == 709
turned(555) == 555
turned(120) == 21  // 021 is 21
```

### Question
You need the three digits one by one. The last digit is the rest when you divide by 10. How do you get rid of it afterwards?

### Logic
1. `n % 10` is the last digit.
2. `n / 10` is the number without its last digit.
3. With both you get the middle digit and the first digit too.
4. Put them together: the last digit counts hundreds now.

### Code
```cpp
int turned(int n) {
    int last = n % 10;
    int middle = n / 10 % 10;
    int first = n / 100;
    return last * 100 + middle * 10 + first;
}
```
`% 10` reads the last digit and `/ 10` removes it. With a loop, which comes soon, the same two steps work for numbers of any length. This is a classic of coding rounds.
