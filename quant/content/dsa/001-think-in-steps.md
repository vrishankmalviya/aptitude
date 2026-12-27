---
title: Think in steps
about: Turn a task into steps, check them by hand on paper, and only then write code
minutes: 25
---
DSA stands for **data structures and algorithms**. That sounds large, and it means two simple things. A data structure is a way to put things away, like a list, a drawer with labels or a pile. An algorithm is a list of steps, like a recipe. This course teaches both from the very beginning, and you write every piece yourself.

You need the first lessons of one language: variables, `if`, loops, lists and functions. Each example here can be seen in C++, C# and Python. Choose one language with the buttons above the code and stay with it.

## From a sentence to steps

Beginners look at a task and try to write the code at once. That fails, because it is two problems at the same time: finding the idea, and saying it in a language. Separate them. **Four steps, every time:**

1. **Say it in your own words**: what goes in, what comes out?
2. **Do it by hand** on a small example. Watch what your eyes and your fingers do.
3. **Write down the steps**, so exactly that somebody without a brain could follow them.
4. **Write the code**, one line per step.

Take this task: "Give the largest price of a list." By hand, with 5, 9, 2, 7: you do not see the 9 "at once". You go from left to right and remember the best one so far. So the steps are:

1. Remember the first price as the best.
2. Look at each price. If it is higher than the best, remember it instead.
3. At the end, what you remember is the answer.

Now the code is only a translation:

```cpp run
#include <iostream>
#include <vector>

int largest(const std::vector<int>& prices) {
    int best = prices[0];
    for (int p : prices) {
        if (p > best) best = p;
    }
    return best;
}

int main() {
    std::cout << largest({5, 9, 2, 7}) << "\n";
}
```
```out
9
```
```cs run same
int Largest(int[] prices)
{
    int best = prices[0];
    foreach (int p in prices)
    {
        if (p > best) best = p;
    }
    return best;
}

Console.WriteLine(Largest([5, 9, 2, 7]));
```
```out
9
```
```py run same
def largest(prices):
    best = prices[0]
    for p in prices:
        if p > best:
            best = p
    return best

print(largest([5, 9, 2, 7]))
```
```out
9
```

## The dry run

A **dry run** means: you play the computer, with a pencil. Make a table with one column for each variable and one row for each round. It feels slow. It is the fastest way to understand code, and interviewers love to see it.

For `largest` with 5, 9, 2, 7:

| round | p | is p > best? | best afterwards |
|---|---|---|---|
| start | | | 5 |
| 1 | 5 | no | 5 |
| 2 | 9 | yes | 9 |
| 3 | 2 | no | 9 |
| 4 | 7 | no | 9 |

Do a dry run in three situations: when you do not understand an example, when your code gives a wrong answer, and before you say "finished" in an interview.

## The small cases that break code

Code that works for 5, 9, 2, 7 can still be wrong. Test these on purpose, they find most mistakes:

| Case | Why it breaks things |
|---|---|
| empty list | `prices[0]` does not exist |
| one element | There is no neighbour and no second best |
| all equal | `>` or `>=` suddenly matters |
| the answer is at the first or the last place | The loop starts too late or ends too early |
| negative numbers | A box that started at 0 is never replaced |

Ask about the empty list before you start. In an interview this is one of the best questions you can ask: "Can the list be empty, and what should I return then?"

## Five loops that solve most easy questions

| Name | Box before the loop | In each round |
|---|---|---|
| sum | `sum = 0` | add the element |
| count | `count = 0` | add 1 if the condition holds |
| best so far | the first element | replace it if the new one is better |
| search | none | return as soon as it is found, "not found" after the loop |
| build | an empty list | add an element to it |

When you read a task, ask: which of the five is it? "How many days were above 100?" is count. "On which day did it first fall?" is search. "Give all orders above the limit" is build. Many tasks are two of them, one after the other.

# Practice

## Put the recipe in order
easy | 3 | steps
kind: order
part: From a sentence to steps

The task: "How many prices are above the average?" Put the steps in order.

```steps
Add up all prices
Divide the sum by the number of prices to get the average
Set a counter to 0
Go through the prices again, and add 1 to the counter for each one above the average
Return the counter
```

### Question
Can you compare the first price with the average before you have seen the last one?

### Logic
1. The average needs all prices, so a whole loop has to run first.
2. Only then can the comparison begin, in a second loop.
3. So this is a sum, followed by a count.

### Code
Two loops one after the other are fine. They are not slower in any way that matters, as you will see in the lesson about cost.

## Which loop is it
easy | 4 | patterns
kind: match
part: Five loops that solve most easy questions
labels: sum | count | best so far | search | build

Which of the five loops solves the task?

```pairs
How much did we pay in fees today => sum | One number that grows with every trade
How many orders were rejected => count | A condition, and 1 for each time it holds
What was the lowest price of the day => best so far | Remember the lowest one on the way
Give all trades of the symbol AAPL => build | The answer is a list
On which day was the loss above 1,000 for the first time => search | You may stop as soon as you have it
Is there an order without a price => search | One such order is enough for the answer yes
Double each quantity => build | A new list with one element for each old one
```

### Question
Look at the answer first. Is it one number, one element, yes or no, or a list?

### Logic
1. A list comes out: build.
2. "First" or "is there": search.
3. "Highest", "lowest", "longest": best so far.
4. "How many": count. "How much": sum.

### Code
If you can name the loop, the code is almost written. Practise naming it in the first ten seconds.

## Play the computer
easy | 4 | dry run
kind: trace
part: The dry run

What does this print? Make a table with the columns p, a and b.

```cpp trace
#include <iostream>
#include <vector>

int main() {
    std::vector<int> prices = {4, 7, 6, 9};
    int a = 0;
    int b = prices[0];
    for (int p : prices) {
        if (p > b) a = a + 1;
        b = p;
    }
    std::cout << a << " " << b << "\n";
}
```
```out
2 9
```

### Question
What does b hold at the start of each round, compared with p?

### Logic
1. b is always the price of the round before.
2. a grows when the price is higher than the one before: at 7 and at 9.
3. At the end b is the last price.

### Code
So a counts the days on which the price rose. Good names, such as `rises` and `previous`, would have told you that without a table.

## Find the first rise
easy | 6 | search
part: Five loops that solve most easy questions

Write a function that gives the index of the first price that is higher than the one before it. If there is none, it gives -1.

```cpp given
#include <vector>
```
```cpp head
int first_rise(const std::vector<int>& prices)
```
```cpp tests
first_rise({5, 4, 4, 6, 9}) == 3
first_rise({1, 2}) == 1
first_rise({3, 2, 1}) == -1
first_rise({7}) == -1
first_rise({}) == -1
```
```cs head
int FirstRise(int[] prices)
```
```cs tests
FirstRise([5, 4, 4, 6, 9]) == 3
FirstRise([1, 2]) == 1
FirstRise([3, 2, 1]) == -1
FirstRise([7]) == -1
FirstRise([]) == -1
```
```py head
def first_rise(prices):
```
```py tests
first_rise([5, 4, 4, 6, 9]) == 3
first_rise([1, 2]) == 1
first_rise([3, 2, 1]) == -1
first_rise([7]) == -1
first_rise([]) == -1
```

### Question
Which of the five loops is it? With which index can you start, if you need the price before?

### Logic
1. It is a search: return inside the loop, -1 after it.
2. Start with index 1, because index 0 has nothing before it.
3. For the empty list and for one element, the loop does not run, and -1 is the right answer.

### Code
```cpp
int first_rise(const std::vector<int>& prices) {
    for (int i = 1; i < std::ssize(prices); ++i) {
        if (prices[i] > prices[i - 1]) return i;
    }
    return -1;
}
```
```cs
int FirstRise(int[] prices)
{
    for (int i = 1; i < prices.Length; i++)
    {
        if (prices[i] > prices[i - 1]) return i;
    }
    return -1;
}
```
```py
def first_rise(prices):
    for i in range(1, len(prices)):
        if prices[i] > prices[i - 1]:
            return i
    return -1
```
Two of the five checks are small cases from the table above. They came out right without a special `if`. That is a sign of a good loop.

## The best that is never found
easy | 5 | best so far, negative numbers
kind: bug
part: The small cases that break code

`best_result` gives the best daily result. In a bad week with only losses it is wrong. Click the line with the mistake, then repair the function.

```cpp given
#include <vector>
```
```cpp buggy
int best_result(const std::vector<int>& results) {
    int best = 0; //!bug
    for (int r : results) {
        if (r > best) best = r;
    }
    return best;
}
```
```cpp tests
best_result({-5, -2, -9}) == -2
best_result({3, 8, 1}) == 8
best_result({-4}) == -4
best_result({0, -1}) == 0
```

### Question
Do a dry run for -5, -2, -9. When does `best` change?

### Logic
1. No loss is larger than 0, so `best` stays 0.
2. 0 is not even in the list.
3. Start with an element that really exists: the first one.

### Code
```cpp
int best_result(const std::vector<int>& results) {
    int best = results[0];
    for (int r : results) {
        if (r > best) best = r;
    }
    return best;
}
```
The function now needs at least one element. If the list may be empty, that is a question for the person who gave you the task.

## Which test finds it
medium | 4 | testing
kind: choice
part: The small cases that break code

Somebody wrote a function for the second highest price. It starts with `first = second = prices[0]` and then goes on correctly from the second element. Which input shows that it is wrong?

```choices
+ 9, 5, 2 | first and second both start at 9. Neither 5 nor 2 is larger, so the answer stays 9 instead of 5
- 2, 5, 9 | 5 replaces first, 2 becomes second. Then 9 replaces first, and 5 becomes second. Right
- 5, 9, 2 | 9 becomes first, and 5 becomes second. Right
- 4, 4, 4 | The answer 4 is right, because the 4 is there more than once
```

### Question
In which order do the values have to come so that the start value is never replaced?

### Logic
1. The wrong start value 9 sits in `second` as well.
2. It is only pushed out when something larger comes.
3. So the largest value has to be at the first place.

### Code
"The answer is at the first or the last place" is one of the cases from the table. Try the extreme places first when you look for an input that breaks code.

## Above the average
easy | 7 | sum, count
part: From a sentence to steps

Write the function whose steps you put in order above: how many prices are above the average? For the empty list the answer is 0. Be careful with whole numbers when you divide.

```cpp given
#include <vector>
```
```cpp head
int above_average(const std::vector<int>& prices)
```
```cpp tests
above_average({1, 2, 6}) == 1
above_average({5, 5, 5}) == 0
above_average({1, 2}) == 1
above_average({}) == 0
above_average({0, 10, 10, 10}) == 3
```
```cs head
int AboveAverage(int[] prices)
```
```cs tests
AboveAverage([1, 2, 6]) == 1
AboveAverage([5, 5, 5]) == 0
AboveAverage([1, 2]) == 1
AboveAverage([]) == 0
AboveAverage([0, 10, 10, 10]) == 3
```
```py head
def above_average(prices):
```
```py tests
above_average([1, 2, 6]) == 1
above_average([5, 5, 5]) == 0
above_average([1, 2]) == 1
above_average([]) == 0
above_average([0, 10, 10, 10]) == 3
```

### Question
Which two loops run one after the other? What happens if you divide by the number of elements of an empty list?

### Logic
1. Empty list: return 0 first.
2. Sum up everything, then divide as a number with a fraction.
3. Count the prices above it.
4. Or without dividing: `p * n > sum` asks the same question with whole numbers.

### Code
```cpp
int above_average(const std::vector<int>& prices) {
    int sum = 0, n = std::ssize(prices), count = 0;
    for (int p : prices) sum += p;
    for (int p : prices) {
        if (p * n > sum) ++count;
    }
    return count;
}
```
```cs
int AboveAverage(int[] prices)
{
    if (prices.Length == 0) return 0;
    int sum = 0, count = 0;
    foreach (int p in prices) sum += p;
    double average = (double)sum / prices.Length;
    foreach (int p in prices)
    {
        if (p > average) count++;
    }
    return count;
}
```
```py
def above_average(prices):
    if not prices:
        return 0
    average = sum(prices) / len(prices)
    return sum(1 for p in prices if p > average)
```
In C++ and C#, `sum / n` with whole numbers would cut off the fraction. For 1 and 2 the average would be 1 instead of 1.5.

## Keep the good ones
easy | 6 | build
part: Five loops that solve most easy questions

Write a function that gives a new list with only those prices that are higher than **all** prices before them. The first one always counts. From 3, 1, 4, 4, 6 comes 3, 4, 6.

```cpp given
#include <vector>
```
```cpp head
std::vector<int> new_highs(const std::vector<int>& prices)
```
```cpp tests
new_highs({3, 1, 4, 4, 6}) == {3, 4, 6}
new_highs({5, 4, 3}) == {5}
new_highs({}) == {}
new_highs({-3, -2, -2}) == {-3, -2}
```
```cs head
List<int> NewHighs(int[] prices)
```
```cs tests
NewHighs([3, 1, 4, 4, 6]) == [3, 4, 6]
NewHighs([5, 4, 3]) == [5]
NewHighs([]) == []
NewHighs([-3, -2, -2]) == [-3, -2]
```
```py head
def new_highs(prices):
```
```py tests
new_highs([3, 1, 4, 4, 6]) == [3, 4, 6]
new_highs([5, 4, 3]) == [5]
new_highs([]) == []
new_highs([-3, -2, -2]) == [-3, -2]
```

### Question
Two of the five loops run together here. You compare a price with "all before it". Which single number stands for all of them?

### Logic
1. "Higher than all before" means "higher than the highest so far".
2. That highest one is the last element of the new list, because each new high is put there.
3. If the new list is empty, or the price is above its last element, add the price.

### Code
```cpp
std::vector<int> new_highs(const std::vector<int>& prices) {
    std::vector<int> result;
    for (int p : prices) {
        if (result.empty() || p > result.back()) result.push_back(p);
    }
    return result;
}
```
```cs
List<int> NewHighs(int[] prices)
{
    List<int> result = [];
    foreach (int p in prices)
    {
        if (result.Count == 0 || p > result[^1]) result.Add(p);
    }
    return result;
}
```
```py
def new_highs(prices):
    result = []
    for p in prices:
        if not result or p > result[-1]:
            result.append(p)
    return result
```
Somebody without this idea compares every price with all before it. That is a loop inside a loop, and the next lesson shows what it costs.

## Best day to buy and sell
medium | 10 | best so far
part: The dry run

You may buy once and sell once on a later day. Write a function that gives the highest possible profit. If no profit is possible, it gives 0. Before you write code, do 7, 1, 5, 3, 6, 4 by hand.

```cpp given
#include <vector>
```
```cpp head
int best_profit(const std::vector<int>& prices)
```
```cpp tests
best_profit({7, 1, 5, 3, 6, 4}) == 5
best_profit({7, 6, 4, 3}) == 0
best_profit({}) == 0
best_profit({2, 9, 1, 5}) == 7
best_profit({1, 2}) == 1
```
```cs head
int BestProfit(int[] prices)
```
```cs tests
BestProfit([7, 1, 5, 3, 6, 4]) == 5
BestProfit([7, 6, 4, 3]) == 0
BestProfit([]) == 0
BestProfit([2, 9, 1, 5]) == 7
BestProfit([1, 2]) == 1
```
```py head
def best_profit(prices):
```
```py tests
best_profit([7, 1, 5, 3, 6, 4]) == 5
best_profit([7, 6, 4, 3]) == 0
best_profit([]) == 0
best_profit([2, 9, 1, 5]) == 7
best_profit([1, 2]) == 1
```

### Question
Suppose you sell today. On which of the days before would you have wanted to buy?

### Logic
1. If you sell today, the best day to buy was the cheapest one so far. So carry the lowest price so far.
2. The profit of today is today's price minus that lowest price. Carry the best profit so far as well.
3. Two boxes, one loop. For each price, first check the profit, then the lowest price.

### Code
```cpp
int best_profit(const std::vector<int>& prices) {
    if (prices.empty()) return 0;
    int lowest = prices[0], best = 0;
    for (int p : prices) {
        if (p - lowest > best) best = p - lowest;
        if (p < lowest) lowest = p;
    }
    return best;
}
```
```cs
int BestProfit(int[] prices)
{
    if (prices.Length == 0) return 0;
    int lowest = prices[0], best = 0;
    foreach (int p in prices)
    {
        best = Math.Max(best, p - lowest);
        lowest = Math.Min(lowest, p);
    }
    return best;
}
```
```py
def best_profit(prices):
    if not prices:
        return 0
    lowest, best = prices[0], 0
    for p in prices:
        best = max(best, p - lowest)
        lowest = min(lowest, p)
    return best
```
Congratulations, this is a real interview question. "Highest price minus lowest price" is the typical wrong answer: in 2, 9, 1, 5 the lowest price comes after the highest one.
