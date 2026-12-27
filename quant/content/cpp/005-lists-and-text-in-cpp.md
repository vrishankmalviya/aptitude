---
title: Lists and text
about: Keep many values in a vector, go through them, and work on text character by character
minutes: 25
---
One price is a number. A day of prices is a list. From here on, almost every question gives you a list or a text and asks something about it. The good news: you already know the loops. Only the box is new.

| Word | In plain words |
|---|---|
| `std::vector` | A row of boxes of the same type that can grow. The list of C++ |
| element | One value in it |
| index | The number of a place. The first one is 0 |

## A row of boxes

```cpp run
#include <iostream>
#include <vector>

int main() {
    std::vector<int> prices = {101, 99, 104};
    std::cout << prices[0] << " " << prices[2] << "\n";
    std::cout << prices.size() << " prices\n";

    prices[1] = 100;
    prices.push_back(107);
    std::cout << prices[1] << " " << prices.size() << " " << prices.back() << "\n";
}
```
```out
101 104
3 prices
100 4 107
```

- `std::vector<int>` is a vector whose elements are `int`. In `< >` stands what the boxes hold.
- `prices[0]` is the **first** element. With three elements the last one is `prices[2]`, which is always `size() - 1`.
- `push_back` hangs a new element onto the end. `back()` reads the last one.

What happens with `prices[10]` when there are only four? C++ does not check it for you. You read memory that does not belong to you, and anything can happen. This page notices it and stops the program. With `prices.at(10)` C++ checks as well, and reports an error.

To get a vector with a fixed number of equal values, write `std::vector<int> v(5, 0)`: five zeros.

## Go through all of them

```cpp run
#include <iostream>
#include <vector>

int main() {
    std::vector<int> prices = {101, 99, 104};

    int sum = 0;
    for (int p : prices) {
        sum += p;
    }
    std::cout << sum << "\n";

    for (int i = 1; i < std::ssize(prices); ++i) {
        std::cout << prices[i] - prices[i - 1] << " ";
    }
    std::cout << "\n";
}
```
```out
304
-2 5
```

There are two ways, and you choose by one question: **do I need the position?**

- No: `for (int p : prices)` gives you the elements one after the other. Read it as "for each p in prices". Nothing can go wrong with the index.
- Yes, for example to compare with the neighbour: count with an index. This loop starts at 1, because the first price has no neighbour before it.
- `std::ssize(prices)` is the number of elements as a normal `int`-like number. `prices.size()` gives a type without negative numbers, and mixing the two makes the compiler warn you.

When a function gets a vector, write the parameter as `const std::vector<int>& prices`. For now read it as "a list that I only look at". The next lesson explains the `&`.

## The best one so far

To find the largest value, you carry the best one you have seen, and replace it when a better one comes:

```cpp run
#include <iostream>
#include <vector>

int highest(const std::vector<int>& prices) {
    int best = prices[0];
    for (int p : prices) {
        if (p > best) best = p;
    }
    return best;
}

int main() {
    std::cout << highest({101, 99, 104, 103}) << " " << highest({-5, -2, -9}) << "\n";
}
```
```out
104 -2
```

Start with the first element and not with 0. With 0, the second list would give 0, a number that is not even in it.

"The best so far" works for the smallest value, for the longest text, for the largest jump, and many hard questions later are this loop with one more box.

## Build a new list

```cpp run
#include <iostream>
#include <vector>

std::vector<int> above(const std::vector<int>& prices, int limit) {
    std::vector<int> result;
    for (int p : prices) {
        if (p > limit) result.push_back(p);
    }
    return result;
}

int main() {
    for (int p : above({101, 99, 104, 95}, 100)) std::cout << p << " ";
    std::cout << "\n";
}
```
```out
101 104
```

The pattern is the same as for a sum: an empty box before the loop, one step inside, `return` after it. Here the box is a list.

## Text is a row of characters

```cpp run
#include <iostream>
#include <string>

int main() {
    std::string s = "AAPL 190";
    std::cout << s.size() << " " << s[0] << " " << s.substr(5, 3) << " " << s.find(' ') << "\n";

    int digits = 0;
    for (char c : s) {
        if (c >= '0' && c <= '9') ++digits;
    }
    std::cout << digits << " digits\n";

    s += "!";
    std::cout << s << " " << std::stoi("190") + 1 << " " << std::to_string(42) + "0" << "\n";
}
```
```out
8 A 190 4
3 digits
AAPL 190! 191 420
```

- A `std::string` behaves like a vector of `char`: `s[0]`, `s.size()`, `for (char c : s)`.
- `s.substr(5, 3)` cuts out 3 characters from index 5 on. `s.find(' ')` gives the index of the first space.
- Characters are numbers inside, and the digits stand next to each other. So `c >= '0' && c <= '9'` asks "is it a digit?", and `c - '0'` turns `'7'` into the number 7.
- `std::stoi` turns a text into a number, `std::to_string` a number into a text. `+` joins two texts.

# Practice

## Which index
easy | 3 | vectors, index
kind: trace
part: A row of boxes

What does this print?

```cpp trace
#include <iostream>
#include <vector>

int main() {
    std::vector<int> v = {4, 8, 15};
    v[0] = v[2];
    v.push_back(v[0] + v[1]);
    std::cout << v[0] << " " << v[3] << " " << v.size() << "\n";
}
```
```out
15 23 4
```

### Question
Draw the row of boxes with the index above each one. Then change it line by line.

### Logic
1. The list is 4, 8, 15 with the indexes 0, 1, 2.
2. `v[0] = v[2]` copies 15 into the first box.
3. The new element is 15 + 8, and it gets the index 3.

### Code
The size is always one more than the last index. Most mistakes with lists come from this one.

## The last index
easy | 3 | vectors, index
kind: choice
part: A row of boxes

`v` is a vector with at least one element. Which expressions give the last element? Pick every one that is right.

```choices
+ v[v.size() - 1] | With 5 elements the last index is 4
+ v.back() | The library has a name for it, and it is the clearest way
- v[v.size()] | One place behind the end. This box does not belong to the vector
- v[-1] | This works in Python. In C++ it reads memory in front of the vector
- v.size() - 1 | This is the index, not the element
```

### Question
Think of a vector with exactly three elements. Which indexes exist?

### Logic
1. The indexes are 0, 1 and 2.
2. So the last one is the size minus 1.
3. Tell the place apart from what lies in it.

### Code
On an empty vector none of these is allowed. Ask `v.empty()` first when the list can be empty.

## Add up the losses
easy | 5 | vectors, sums
part: Go through all of them

Write `losses(results)`, which adds up only the negative numbers of a list. For 50, -20, 10, -5 it is -25.

```cpp given
#include <vector>
```
```cpp head
int losses(const std::vector<int>& results)
```
```cpp tests
losses({50, -20, 10, -5}) == -25
losses({1, 2, 3}) == 0
losses({}) == 0
losses({-7}) == -7
```

### Question
It is the sum loop with a condition. Do you need the position of an element?

### Logic
1. A box `sum` starts at 0.
2. Go through all elements. When one is below 0, add it.
3. Return the box after the loop.

### Code
```cpp
int losses(const std::vector<int>& results) {
    int sum = 0;
    for (int r : results) {
        if (r < 0) sum += r;
    }
    return sum;
}
```
The empty list needs no special case: the loop runs zero times, and the 0 from the start is right.

## Is the list in order
easy | 6 | vectors, neighbours
part: Go through all of them

Write `in_order(v)`: is every element at least as large as the one before it?

```cpp given
#include <vector>
```
```cpp head
bool in_order(const std::vector<int>& v)
```
```cpp tests
in_order({1, 2, 2, 5}) == true
in_order({1, 3, 2}) == false
in_order({7}) == true
in_order({}) == true
in_order({2, 1}) == false
```

### Question
How many pairs of neighbours are there in a list with four elements? One wrong pair is enough for which answer?

### Logic
1. Compare each element with the one before it. This needs an index that starts at 1.
2. If one is smaller than the one before, return false at once.
3. After the loop nothing was wrong, so return true.

### Code
```cpp
bool in_order(const std::vector<int>& v) {
    for (int i = 1; i < std::ssize(v); ++i) {
        if (v[i] < v[i - 1]) return false;
    }
    return true;
}
```
If you start at 0, `v[i - 1]` reads in front of the list. If you compare with `v[i + 1]`, the loop has to end one earlier. Choose one of the two and stay with it.

## One step too far
easy | 5 | vectors, off by one
kind: bug
part: Go through all of them

`count_up` counts how often a price is higher than the one before. The program stops with an error. Click the line with the mistake, then repair the function.

```cpp given
#include <vector>
```
```cpp buggy
int count_up(const std::vector<int>& prices) {
    int count = 0;
    for (int i = 0; i < std::ssize(prices); ++i) { //!bug
        if (prices[i + 1] > prices[i]) ++count;
    }
    return count;
}
```
```cpp tests
count_up({1, 2, 3, 2, 5}) == 3
count_up({3, 2, 1}) == 0
count_up({5}) == 0
count_up({}) == 0
```

### Question
What is the largest value of i, and which element does the next line read then?

### Logic
1. With five elements the last i is 4.
2. `prices[i + 1]` is then `prices[5]`, one place behind the end.
3. The loop has to stop one round earlier.

### Code
```cpp
int count_up(const std::vector<int>& prices) {
    int count = 0;
    for (int i = 0; i + 1 < std::ssize(prices); ++i) {
        if (prices[i + 1] > prices[i]) ++count;
    }
    return count;
}
```
`i + 1 < size` says exactly what is needed: the neighbour must exist. It is also right for the empty list.

## The highest price and its day
easy | 7 | vectors, best so far
part: The best one so far

Write `best_day(prices)`, which gives the **index** of the highest price. If it appears more than once, give the first one. The list has at least one element.

```cpp given
#include <vector>
```
```cpp head
int best_day(const std::vector<int>& prices)
```
```cpp tests
best_day({101, 99, 104, 103}) == 2
best_day({5, 5, 5}) == 0
best_day({-3, -1, -2}) == 1
best_day({9}) == 0
```

### Question
What do you have to remember on the way: the price, the day, or both?

### Logic
1. Remember the best day, starting with 0. The best price is then `prices[best]`.
2. Go through the days from 1 on. When the price is higher than that of the best day, this day is the new best one.
3. With `>` the first of several equal ones stays.

### Code
```cpp
int best_day(const std::vector<int>& prices) {
    int best = 0;
    for (int i = 1; i < std::ssize(prices); ++i) {
        if (prices[i] > prices[best]) best = i;
    }
    return best;
}
```
Remembering the index is enough, because the index leads to the value. The other way round it does not work.

## The two highest prices
medium | 8 | vectors, best so far
part: The best one so far

Write `second_highest(prices)`: the second largest value. In 3, 9, 9, 5 it is 9, because the 9 is there twice. The list has at least two elements. Go through it only once.

```cpp given
#include <vector>
```
```cpp head
int second_highest(const std::vector<int>& prices)
```
```cpp tests
second_highest({3, 7, 5}) == 5
second_highest({3, 9, 9, 5}) == 9
second_highest({9, 1}) == 1
second_highest({-4, -1, -3}) == -3
second_highest({1, 2, 3, 4}) == 3
```

### Question
You carry two boxes, the best and the second best. A new value comes. Which three cases are there?

### Logic
1. Look at the first two elements: the larger one is `first`, the other one `second`.
2. For every later value: if it is larger than `first`, the old first becomes second, and the new value becomes first.
3. Otherwise, if it is larger than `second`, only `second` changes.
4. Otherwise nothing changes.

### Code
```cpp
int second_highest(const std::vector<int>& prices) {
    int first = prices[0], second = prices[1];
    if (second > first) {
        first = prices[1];
        second = prices[0];
    }
    for (int i = 2; i < std::ssize(prices); ++i) {
        if (prices[i] > first) {
            second = first;
            first = prices[i];
        } else if (prices[i] > second) {
            second = prices[i];
        }
    }
    return second;
}
```
The common mistake is to forget case 3. The list 9, 1, 5 finds it. This is a real first-round question.

## Running total
easy | 6 | vectors, running total
part: Build a new list

Write `running(trades)`, which gives the position after each trade. From 100, 50, -30 it makes 100, 150, 120.

```cpp given
#include <vector>
```
```cpp head
std::vector<int> running(const std::vector<int>& trades)
```
```cpp tests
running({100, 50, -30}) == {100, 150, 120}
running({5}) == {5}
running({}) == {}
running({1, -1, 1, -1}) == {1, 0, 1, 0}
```

### Question
You need two boxes. What does each of them hold?

### Logic
1. One box holds the position so far, the other one the list you are building.
2. For each trade: add it to the position, then hang the position onto the list.

### Code
```cpp
std::vector<int> running(const std::vector<int>& trades) {
    std::vector<int> result;
    int position = 0;
    for (int t : trades) {
        position += t;
        result.push_back(position);
    }
    return result;
}
```
Such a running total comes back all through DSA. With it you can answer "how much from day 3 to day 7?" with one subtraction.

## Turn the list around
easy | 6 | vectors, building
part: Build a new list

Write `backwards(v)`, which gives the elements from the last to the first.

```cpp given
#include <vector>
```
```cpp head
std::vector<int> backwards(const std::vector<int>& v)
```
```cpp tests
backwards({1, 2, 3}) == {3, 2, 1}
backwards({7}) == {7}
backwards({}) == {}
backwards({4, 4, 9, 1}) == {1, 9, 4, 4}
```

### Question
Which index do you read first, and which one last?

### Logic
1. Count down from the last index, `ssize - 1`, to 0, with 0 included.
2. Hang each element onto a new list.

### Code
```cpp
std::vector<int> backwards(const std::vector<int>& v) {
    std::vector<int> result;
    for (int i = std::ssize(v) - 1; i >= 0; --i) {
        result.push_back(v[i]);
    }
    return result;
}
```
The condition is `i >= 0`. With `i > 0` the first element is lost. The library can do it with `std::reverse`.

## Count the vowels
easy | 5 | strings, counting
part: Text is a row of characters

Write `count_of(text, wanted)`: how often does one character appear in a text?

```cpp given
#include <string>
```
```cpp head
int count_of(const std::string& text, char wanted)
```
```cpp tests
count_of("buy,sell,buy", ',') == 2
count_of("AAPL", 'A') == 2
count_of("", 'x') == 0
count_of("aaa", 'A') == 0
```

### Question
It is the counting loop. Only the elements are characters now.

### Logic
1. A box `count` starts at 0.
2. For each character of the text: if it is equal to the wanted one, add 1.

### Code
```cpp
int count_of(const std::string& text, char wanted) {
    int count = 0;
    for (char c : text) {
        if (c == wanted) ++count;
    }
    return count;
}
```
Large and small letters are different characters. Compare a `char` with single quotes: `','`, not `","`.

## The number in the text
medium | 8 | strings, parsing
part: Text is a row of characters

Write `number_in(text)`, which reads all digits of a text as one number and skips everything else. `"1,250 USD"` gives 1250. A text without digits gives 0.

```cpp given
#include <string>
```
```cpp head
int number_in(const std::string& text)
```
```cpp tests
number_in("1,250 USD") == 1250
number_in("price: 99") == 99
number_in("none") == 0
number_in("0070") == 70
```

### Question
You have read "12" so far, and now a 5 comes. How do you make 125 out of it?

### Logic
1. `value * 10 + digit` hangs a digit onto a number. You know it from turning numbers around.
2. Go through the characters. Skip those that are not between `'0'` and `'9'`.
3. `c - '0'` is the digit as a number.

### Code
```cpp
int number_in(const std::string& text) {
    int value = 0;
    for (char c : text) {
        if (c >= '0' && c <= '9') value = value * 10 + (c - '0');
    }
    return value;
}
```
This is how `std::stoi` works inside, and "write your own atoi" is a favourite question. `c` alone would be 53 for the character `'5'`, that is why the `- '0'` is needed.

## Reads the same from both sides
medium | 7 | strings, two ends
part: Text is a row of characters

Write `is_mirror(text)`: does a text read the same from both sides? Do it without building a second text.

```cpp given
#include <string>
```
```cpp head
bool is_mirror(const std::string& text)
```
```cpp tests
is_mirror("level") == true
is_mirror("abba") == true
is_mirror("trade") == false
is_mirror("") == true
is_mirror("ab") == false
```

### Question
Which two characters have to be equal first? And which two after that? When have you seen all of them?

### Logic
1. Two indexes: `left` starts at 0, `right` at the last place.
2. While left is before right: if the two characters differ, return false.
3. Then move both one step towards the middle.
4. If they meet, everything was equal.

### Code
```cpp
bool is_mirror(const std::string& text) {
    int left = 0, right = std::ssize(text) - 1;
    while (left < right) {
        if (text[left] != text[right]) return false;
        ++left;
        --right;
    }
    return true;
}
```
Two indexes that walk towards each other are a pattern of their own. You will meet it again as "two pointers".
