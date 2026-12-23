---
title: From words to steps
about: A method for starting a coding question when your mind is blank
minutes: 30
---
Most people who get stuck in a coding question know enough of the language. They start typing before they know what the program should do. This module gives you a fixed way to begin, and you will use it in every question from here on.

You do not need to know Python yet. Read the code below like plain sentences. The next module explains every sign in it.

## Five moves

1. **Say it back.** What comes in, what goes out? One sentence each.
2. **Do a small example by hand.** Four or five numbers, on paper.
3. **Watch what you did.** What came first, what did you repeat, what did you have to remember?
4. **Write the steps** as short sentences.
5. **Translate** each sentence into code. Then try the odd cases.

The third move is the important one. Your hands already know how to solve the question. You only have to look at them.

## Try it: the largest trade

In: a list of trade sizes. Out: the largest one. Take 40, 90, 25, 70 and pretend you can see only one number at a time, as if they were on cards.

You look at 40 and remember it. Then 90: larger, so you remember 90 instead. Then 25: no. Then 70: no. No more cards, so the answer is 90.

Now write down what you did, one line for each sentence:

```py run
trades = [40, 90, 25, 70]

largest = trades[0]          # remember the first one
for t in trades:             # look at each card
    if t > largest:          # is it larger than the one I remember?
        largest = t          # then remember this one instead
print(largest)               # no more cards: say it
```
```out
90
```

## What do I have to remember?

This is the question that opens most simple exercises. Once you know what to remember, you also know where to start and what to do with each new element:

| You want | Remember | Start with |
|---|---|---|
| a sum | the total so far | 0 |
| how many | a count | 0 |
| the largest | the best so far | the first element |
| did it ever happen | yes or no | no |
| the change from day to day | the value of the day before | the first element |
| how long without a break | the length of the current run, and the best run | 0 and 0 |

Often you need two things at once. The largest rise from one day to the next needs the day before **and** the best rise so far:

```py run
prices = [100, 103, 101, 108, 107]

before = prices[0]
best = 0
for p in prices[1:]:             # all days except the first
    rise = p - before
    if rise > best:
        best = rise
    print(p, rise, best)
    before = p                   # today becomes yesterday
```
```out
103 3 3
101 -2 3
108 7 7
107 -1 7
```

## Make a table

The program above prints a row for each day: the price, the rise, the best so far. That table is the best tool you have. When your code does something odd, do not stare at it. Write one column for each thing it remembers, one row for each round, and fill it in by hand. The first wrong row shows you the mistake.

## Cut it into pieces

"On how many days did the price close above the average?" is two questions in one. First you need the average, and for that you must have seen all days. Only then can you count. So you go through the list twice:

```py run
prices = [100, 103, 101, 108, 107]

total = 0
for p in prices:
    total = total + p
average = total / len(prices)
print("average", average)        # check the first piece before you go on

days = 0
for p in prices:
    if p > average:
        days = days + 1
print("days above", days)
```
```out
average 103.8
days above 2
```

If a question feels too large, look for the point where one part must be finished before the next can begin. Solve the first part, print its result, and only then continue.

## When you are stuck

- Make it smaller. What is the answer for one element? For two?
- Make it easier. Drop one condition, solve that, and put the condition back in.
- Try everything. Write the slow version that checks all possibilities. It is a real answer, and it shows you what is being done twice.
- Start from the end. What would you need to know just before the last step?

## The odd cases

Before you say "done", try these: an empty list, a single element, all elements equal, negative numbers, and the answer standing first or last. Most hidden tests, here and in interviews, check exactly these.

> In an interview, do the five moves aloud. Someone who hears your steps can help you when one is wrong. Someone who watches you type in silence cannot.

# Practice

## By hand first
easy | 4 | method, average price
kind: number
answer: 10.9

An order for 1,000 shares is filled in three parts: 400 shares at 10, 300 at 11 and 300 at 12. What is the average price per share? Work it out on paper.

### Question
The average price is not (10 + 11 + 12) / 3. More shares were bought at 10 than at the other prices, so 10 must count more.

### Logic
1. What did everything cost? 400 times 10 is 4,000. 300 times 11 is 3,300. 300 times 12 is 3,600. Together 10,900.
2. How many shares? 1,000.
3. Money divided by shares: 10.9.

Look at what you remembered on the way: two totals, one for the money and one for the shares. That is exactly what the program needs.

### Code
```py
money = 0
shares = 0
for qty, price in [(400, 10), (300, 11), (300, 12)]:
    money = money + qty * price
    shares = shares + qty
print(money / shares)
```
This number has a name, volume-weighted average price or VWAP. You will meet it in every track of this app.

## Follow the loop
easy | 5 | tracing, loops
kind: trace

Fill in a table by hand. What does this program print?

```py trace
total = 0
last = 0
for qty in [5, -2, 4, -7]:
    total = total + qty
    if qty < 0:
        last = total
    print(qty, total, last)
```
```out
5 5 0
-2 3 3
4 7 3
-7 0 0
```

### Question
Three columns: `qty`, `total`, `last`. One row for each number in the list.

### Logic
1. 5: total 5. Not negative, so `last` stays 0.
2. -2: total 3. Negative, so `last` becomes 3.
3. 4: total 7. `last` stays 3.
4. -7: total 0. Negative, so `last` becomes 0.

In words: `total` is the position after each trade, `last` is the position after the most recent sell.

### Code
The line `last = total` stands further to the right than `if`, so it runs only when the condition is true. The `print` stands level with the `if`, so it runs every time.

## Count the up days
easy | 6 | method, loops
kind: order

The list holds one closing price per day. How many days closed higher than the day before? Put the lines in order. Two of them do not belong.

```py extra
            count = p
    count = prices[0]
```
```py tests
up_days([100, 101, 99, 100]) == 2
up_days([5]) == 0
up_days([3, 2, 1]) == 0
up_days([1, 1, 2]) == 1
```

### Question
For 100, 101, 99, 100 the answer is 2: the second day and the last one. You need the day before to judge a day.

### Logic
1. Two things to remember: how many up days so far, and yesterday's price.
2. Start with 0 and with the first price.
3. Go through the other days. If today is higher than yesterday, count one more.
4. In **every** round, today becomes yesterday, whether it was an up day or not.
5. After the last day, give back the count.

### Code
```py
def up_days(prices):
    count = 0
    before = prices[0]
    for p in prices[1:]:
        if p > before:
            count = count + 1
        before = p
    return count
```
If the line `before = p` is inside the `if`, yesterday only changes on up days, and you compare with the wrong price from then on.

## Never above zero
easy | 6 | odd cases, debugging
kind: bug

The function should return the largest of the daily changes. On a good week it works. Click the line that is wrong, then fix the function.

```py buggy
def largest_change(changes):
    best = 0  #!bug
    for c in changes:
        if c > best:
            best = c
    return best
```
```py tests
largest_change([2, 5, 1]) == 5
largest_change([-3, -1, -2]) == -1
largest_change([-4]) == -4
largest_change([0, -1]) == 0
```

### Question
Try the changes -3, -1, -2 by hand. The answer should be -1. What does the program remember at the start?

### Logic
It starts with 0, and no change in this week is larger than 0. So 0 stays until the end, a number that is not even in the list.

"The largest so far" must start with something that is really there: the first element.

### Code
```py
def largest_change(changes):
    best = changes[0]
    for c in changes:
        if c > best:
            best = c
    return best
```
The same mistake with the smallest value often looks like `lowest = 0` or `lowest = 999999`. Both work until the data goes past them.

## Position after every trade
easy | 7 | running total

`trades` holds the shares of each trade, positive for a buy and negative for a sell. Write `positions(trades)`, which returns the position after each trade.

```py starter
def positions(trades):
    result = []
    return result
```
```py tests
positions([100, 50, -30]) == [100, 150, 120]
positions([]) == []
positions([-10]) == [-10]  # sold first
positions([5, -5, 5]) == [5, 0, 5]
```
```cpp starter
#include <vector>

std::vector<int> positions(const std::vector<int>& trades) {
    return {};
}
```
```cpp tests
positions({100, 50, -30}) == {100, 150, 120}
positions({}).empty()
positions({-10}) == {-10}  // sold first
positions({5, -5, 5}) == {5, 0, 5}
```

### Question
After buying 100, buying 50 and selling 30, you hold 100, then 150, then 120. The result has one number for each trade.

### Logic
1. Remember what you hold now. At the start that is 0.
2. For each trade, add it to what you hold. A sell is negative, so adding is always right.
3. Write down the new number.
4. At the end give back the whole list of notes.

### Code
```py
def positions(trades):
    result = []
    held = 0
    for t in trades:
        held = held + t
        result.append(held)
    return result
```
```cpp
#include <vector>

std::vector<int> positions(const std::vector<int>& trades) {
    std::vector<int> result;
    int held = 0;
    for (int t : trades) {
        held += t;
        result.push_back(held);
    }
    return result;
}
```
Do not add up all trades from the start for every position. It gives the right numbers, but for a million trades it takes 500 billion steps.

## The longest winning streak
medium | 8 | runs, loops

`results` holds the profit of each day. Write `longest_streak(results)`, which returns the largest number of days in a row with a profit above 0.

```py starter
def longest_streak(results):
    return 0
```
```py tests
longest_streak([5, 3, -1, 2, 2, 2]) == 3
longest_streak([1, 1, 1]) == 3  # the streak ends with the list
longest_streak([-1, 0, -2]) == 0
longest_streak([]) == 0
longest_streak([4, 4, -1, 4]) == 2  # the longest comes first
longest_streak([1, 0, 1]) == 1  # 0 is not a win
```
```cpp starter
#include <vector>

int longest_streak(const std::vector<int>& results) {
    return 0;
}
```
```cpp tests
longest_streak({5, 3, -1, 2, 2, 2}) == 3
longest_streak({1, 1, 1}) == 3  // the streak ends with the list
longest_streak({-1, 0, -2}) == 0
longest_streak({}) == 0
longest_streak({4, 4, -1, 4}) == 2  // the longest comes first
longest_streak({1, 0, 1}) == 1  // 0 is not a win
```

### Question
In 5, 3, -1, 2, 2, 2 there is a streak of two and one of three. The answer is 3.

### Logic
1. Remember two numbers: how long the current streak is, and the longest so far.
2. On a day with a profit the current streak grows by one.
3. On any other day it falls back to 0.
4. After every day compare the current streak with the longest one.

Comparing on **every** day also covers a streak that runs until the end of the list.

### Code
```py
def longest_streak(results):
    current = 0
    longest = 0
    for r in results:
        if r > 0:
            current = current + 1
        else:
            current = 0
        longest = max(longest, current)
    return longest
```
```cpp
#include <algorithm>
#include <vector>

int longest_streak(const std::vector<int>& results) {
    int current = 0, longest = 0;
    for (int r : results) {
        current = r > 0 ? current + 1 : 0;
        longest = std::max(longest, current);
    }
    return longest;
}
```
A common slip is to compare only when a streak breaks. Then the last streak is forgotten.

## The worst fall
medium | 10 | drawdown, running maximum

You could have bought at any price in the list and watched it fall afterwards. Write `worst_fall(prices)`, which returns the largest fall from a price to a **later** price. If prices never fall, return 0.

```py starter
def worst_fall(prices):
    return 0
```
```py tests
worst_fall([100, 120, 90, 110, 80]) == 40
worst_fall([80, 90, 100]) == 0
worst_fall([100, 70, 130, 110]) == 30  # not from 130 to 70, that is backwards
worst_fall([5]) == 0
worst_fall([]) == 0
worst_fall([10, 10, 10]) == 0
within(1, lambda: worst_fall(list(range(200000, 0, -1))))  # one pass is enough
```
```cpp starter
#include <vector>

int worst_fall(const std::vector<int>& prices) {
    return 0;
}
```
```cpp tests
worst_fall({100, 120, 90, 110, 80}) == 40
worst_fall({80, 90, 100}) == 0
worst_fall({100, 70, 130, 110}) == 30  // not from 130 to 70, that is backwards
worst_fall({5}) == 0
worst_fall({}) == 0
worst_fall({10, 10, 10}) == 0
std::vector<int> long_fall(200000);
std::iota(long_fall.rbegin(), long_fall.rend(), 0);
within(300, [&] { worst_fall(long_fall); })  // one pass is enough
```

### Question
In 100, 120, 90, 110, 80 the worst fall is from 120 to 80, which is 40. The high must come before the low, so "largest minus smallest" is wrong.

### Logic
1. Stand on one day and look back. The worst fall that **ends today** starts at the highest price so far.
2. So remember the highest price so far.
3. Each day compute how far today is below it, and remember the largest of these falls.
4. Take today's price into the highest price as well.

You never have to look back through the list. One remembered number replaces it.

### Code
```py
def worst_fall(prices):
    highest = 0
    worst = 0
    for p in prices:
        highest = max(highest, p)
        worst = max(worst, highest - p)
    return worst
```
```cpp
#include <algorithm>
#include <vector>

int worst_fall(const std::vector<int>& prices) {
    int highest = 0, worst = 0;
    for (int p : prices) {
        highest = std::max(highest, p);
        worst = std::max(worst, highest - p);
    }
    return worst;
}
```
In finance this is the maximum drawdown, usually given in percent of the high. Here the highest price may start with 0, because prices are never below 0. For a list of profits that would be the mistake from the question before.
