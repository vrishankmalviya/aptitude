---
title: Lists, dictionaries and text in C#
about: Keep many values, look things up by name, and work on text
minutes: 25
---
Two containers do most of the work in C#: the `List`, a row of values, and the `Dictionary`, which finds a value by a key. After this lesson you can solve the typical easy questions of a coding round in C#.

## A list of values

```cs run
List<int> prices = [101, 99, 104];
prices.Add(107);
prices[1] = 100;

Console.WriteLine($"{prices[0]} {prices[^1]} {prices.Count}");
Console.WriteLine(string.Join(", ", prices));

int[] fixedSize = [1, 2, 3];
Console.WriteLine(fixedSize.Length);
```
```out
101 107 4
101, 100, 104, 107
3
```

- `List<int>` is a list of whole numbers. `[ ]` with values makes one, and `[]` makes an empty one.
- The first index is 0, the last one is `Count - 1`. `prices[^1]` is a short form for the last element.
- `Add` hangs a value onto the end.
- `int[]` is an **array**: the same thing with a fixed size. It has `Length` instead of `Count`.
- `Console.WriteLine(prices)` would only print the name of the type. `string.Join` makes a text out of the elements.

If you use an index that does not exist, C# stops with an exception and names the line. It never reads foreign memory in silence, as C++ can.

## The loops on a list

```cs run
int Highest(List<int> prices)
{
    int best = prices[0];
    foreach (int p in prices)
    {
        if (p > best) best = p;
    }
    return best;
}

List<int> Changes(List<int> prices)
{
    List<int> result = [];
    for (int i = 1; i < prices.Count; i++)
    {
        result.Add(prices[i] - prices[i - 1]);
    }
    return result;
}

List<int> week = [101, 99, 104, 103];
Console.WriteLine(Highest(week));
Console.WriteLine(string.Join(" ", Changes(week)));
```
```out
104
-2 5 -1
```

Use `foreach` when only the values matter, and `for` with an index when you need the position or the neighbour. The second loop starts at 1, because the first price has no day before it.

One thing is different from C++, and it matters: **a list is not copied when you hand it to a method.** The method works on your list. If it adds something, you see it. You find out why in the OOP lessons, under "classes and structs".

## Look things up by a key

A dictionary holds pairs: a key and its value. It finds the value for a key at once, no matter how many pairs there are.

```cs run
Dictionary<string, int> position = new() { ["AAPL"] = 100 };

position["MSFT"] = 50;
position["AAPL"] += 25;
Console.WriteLine($"{position["AAPL"]} {position.Count}");

if (position.TryGetValue("TSLA", out int held))
    Console.WriteLine(held);
else
    Console.WriteLine("no TSLA");

foreach (var (symbol, quantity) in position)
    Console.WriteLine($"{symbol}: {quantity}");
```
```out
125 2
no TSLA
AAPL: 125
MSFT: 50
```

- `Dictionary<string, int>` means: the key is a text, the value is a whole number.
- `position["MSFT"] = 50` puts a pair in, or replaces the value if the key is there.
- **Reading** a key that is not there throws an exception. So ask first with `ContainsKey`, or use `TryGetValue`: it says whether the key is there, and puts the value into `held`.
- `position.GetValueOrDefault("TSLA")` gives 0 when the key is missing. This makes counting a one-liner.

The most useful pattern is to **count per key**:

```cs run
Dictionary<char, int> count = [];
foreach (char c in "BSBBS")
{
    count[c] = count.GetValueOrDefault(c) + 1;
}
Console.WriteLine($"B {count['B']}, S {count['S']}");
```
```out
B 3, S 2
```

## Text

```cs run
string line = " BUY,100,AAPL ";
string clean = line.Trim();
string[] parts = clean.Split(',');

Console.WriteLine(parts.Length + " " + parts[2]);
Console.WriteLine(int.Parse(parts[1]) + 1);
Console.WriteLine(clean.ToLower() + " " + clean.Length + " " + clean[0]);
Console.WriteLine(clean.Contains("AAPL") + " " + clean.IndexOf(',') + " " + clean.Substring(0, 3));
```
```out
3 AAPL
101
buy,100,aapl 12 B
True 3 BUY
```

- `Trim` removes spaces at both ends. `Split` cuts at a character and gives an array.
- A string **never changes**. `clean.ToLower()` gives a new text, the old one stays. If you do not keep the result, nothing has happened.
- `text[i]` is a `char`. `char.IsDigit(c)`, `char.IsLetter(c)` and `char.ToUpper(c)` answer the usual questions.

# Practice

## Read the list
easy | 3 | lists, index
kind: trace
part: A list of values

What does this print?

```cs trace
List<int> v = [4, 8, 15];
v.Add(v[0] + v[^1]);
v[0] = v.Count;
Console.WriteLine(string.Join(" ", v));
```
```out
4 8 15 19
```

### Question
Which element is `v[^1]` at the moment when it is read?

### Logic
1. Before the `Add` the last element is 15, so 4 + 15 is added.
2. Then the list has four elements, and 4 goes into the first place.

### Code
The value 4 was there before as well. A dry run shows the difference between "nothing happened" and "the same value was written".

## Which one throws
easy | 3 | lists, exceptions
kind: choice
part: A list of values

`List<int> v = [10, 20, 30];` Which line throws an exception?

```choices
+ int x = v[3]; | The indexes are 0, 1 and 2. C# notices the wrong one and stops
- int x = v[^3]; | The third from the end is the first element, 10
- v.Add(10); | A value may be there twice
- v[2] = 0; | The third element is replaced
```

### Question
Write the index under each element, from the left and from the right.

### Logic
1. From the left: 0, 1, 2.
2. From the right: ^3, ^2, ^1.
3. 3 is not among them.

### Code
The message says "Index was out of range". Most of the time the cause is a loop with `<=` instead of `<`.

## Average above a limit
easy | 6 | lists, loops
part: The loops on a list

Write `AverageAbove(prices, limit)`: the average of all prices above the limit. If there is none, the answer is 0.

```cs head
decimal AverageAbove(List<decimal> prices, decimal limit)
```
```cs tests
AverageAbove([10m, 20m, 30m], 15m) == 25m
AverageAbove([10m, 20m], 50m) == 0m
AverageAbove([], 1m) == 0m
AverageAbove([5m, 6m, 6m], 5m) == 6m
```

### Question
An average needs two boxes. Which ones? What must not happen at the end?

### Logic
1. Two boxes: the sum and the number of matching prices.
2. Go through the list and change both when the price is above the limit.
3. If the number is 0, return 0. Otherwise divide.

### Code
```cs
decimal AverageAbove(List<decimal> prices, decimal limit)
{
    decimal sum = 0;
    int count = 0;
    foreach (decimal p in prices)
    {
        if (p > limit)
        {
            sum += p;
            count++;
        }
    }
    return count == 0 ? 0 : sum / count;
}
```
Dividing a decimal by 0 throws an exception. Later you will write this in one line with LINQ, but in an interview you should be able to do it by hand.

## Longest run of rising prices
medium | 9 | lists, best so far
part: The loops on a list

Write `LongestRise(prices)`: how many days in a row did the price rise at most? In 1, 2, 3, 2, 5 there are two rises in a row, then one, so the answer is 2.

```cs head
int LongestRise(List<int> prices)
```
```cs tests
LongestRise([1, 2, 3, 2, 5]) == 2
LongestRise([5, 4, 3]) == 0
LongestRise([1, 2, 3, 4]) == 3
LongestRise([]) == 0
LongestRise([3, 1, 2, 2, 3, 4]) == 2
```

### Question
You need two boxes: how long is the current run, and what else? What happens to the current run on a day without a rise?

### Logic
1. `run` is the current run, `best` the longest one so far. Both start at 0.
2. From the second day on: if the price is higher than the day before, `run` grows by 1. Otherwise it goes back to 0.
3. After each day, `best` is the larger of the two.

### Code
```cs
int LongestRise(List<int> prices)
{
    int run = 0, best = 0;
    for (int i = 1; i < prices.Count; i++)
    {
        run = prices[i] > prices[i - 1] ? run + 1 : 0;
        best = Math.Max(best, run);
    }
    return best;
}
```
If you only update `best` when a run ends, you lose the run that lasts until the last day. The third check finds that.

## The list that was changed
medium | 5 | lists, references
kind: trace
part: The loops on a list

What does this print?

```cs trace
void AddOne(List<int> list, int n)
{
    list.Add(1);
    n = n + 1;
}

List<int> v = [5];
int n = 5;
AddOne(v, n);
AddOne(v, n);
Console.WriteLine($"{v.Count} {n}");
```
```out
3 5
```

### Question
Which of the two does the method get as a copy?

### Logic
1. The number is copied, so the `n` outside stays 5.
2. The list is not copied. Both calls add to the same list.

### Code
In C++ it is the other way round for the list: without `&` the function would get a copy of all elements.

## How often each word
easy | 6 | dictionary, counting
part: Look things up by a key

Write `CountEach(symbols)`, which gives a dictionary with the number of times each symbol appears.

```cs head
Dictionary<string, int> CountEach(List<string> symbols)
```
```cs tests
CountEach(["A", "B", "A"])["A"] == 2
CountEach(["A", "B", "A"])["B"] == 1
CountEach(["A", "B", "A"]).Count == 2
CountEach([]).Count == 0
```

### Question
What do you do with a symbol that you see for the first time?

### Logic
1. Start with an empty dictionary.
2. For each symbol, read the old number, or 0 when it is not there.
3. Write the old number plus 1.

### Code
```cs
Dictionary<string, int> CountEach(List<string> symbols)
{
    Dictionary<string, int> count = [];
    foreach (string s in symbols)
    {
        count[s] = count.GetValueOrDefault(s) + 1;
    }
    return count;
}
```
`count[s]++` alone throws an exception for a new symbol, because it has to read the old value first.

## Two prices that fit together
medium | 8 | dictionary, pairs
part: Look things up by a key

Write `HasPair(prices, target)`: are there two different places in the list whose prices add up to the target? Go through the list only once.

```cs head
bool HasPair(List<int> prices, int target)
```
```cs tests
HasPair([3, 8, 5, 1], 9) == true
HasPair([3, 8, 5, 1], 10) == false
HasPair([5], 10) == false
HasPair([5, 5], 10) == true
HasPair([], 0) == false
```

### Question
You are at the price 1 and the target is 9. Which price do you wish you had seen before?

### Logic
1. The partner of a price is `target - price`.
2. Remember all prices you have seen. A `HashSet<int>` is a dictionary without values: it only knows whether something is in it.
3. For each price: if the partner was seen, return true. Then remember this price.

### Code
```cs
bool HasPair(List<int> prices, int target)
{
    HashSet<int> seen = [];
    foreach (int p in prices)
    {
        if (seen.Contains(target - p)) return true;
        seen.Add(p);
    }
    return false;
}
```
This is "Two Sum", the best known interview question of all. Look first and add afterwards. Otherwise a single 5 would find itself as its partner for 10.

## The text that stays the same
easy | 4 | strings
kind: bug
part: Text

`Normalize` should remove the spaces around a symbol and make it upper case. It only does one of the two. Click the line with the mistake, then repair the method.

```cs buggy
string Normalize(string symbol)
{
    symbol.Trim(); //!bug
    return symbol.ToUpper();
}
```
```cs tests
Normalize(" aapl ") == "AAPL"
Normalize("msft") == "MSFT"
Normalize("  ") == ""
```

### Question
What does `Trim` do with its result, and where does that result go?

### Logic
1. A string never changes. `Trim` gives a new text.
2. The line throws it away.
3. Keep it: `symbol = symbol.Trim();`

### Code
```cs
string Normalize(string symbol)
{
    symbol = symbol.Trim();
    return symbol.ToUpper();
}
```
Or in one line: `return symbol.Trim().ToUpper();`. Each method works on the result of the one before.

## Read an order
medium | 8 | strings, split
part: Text

A line looks like `"BUY 100 AAPL"`. Write `Signed(line)`, which gives the quantity as a number, negative for `SELL`. If the line does not have three parts, or the quantity is not a number, the answer is 0.

```cs head
int Signed(string line)
```
```cs tests
Signed("BUY 100 AAPL") == 100
Signed("SELL 40 MSFT") == -40
Signed("BUY AAPL") == 0
Signed("BUY many AAPL") == 0
Signed("") == 0
```

### Question
What can be wrong with a line that somebody typed? In which order do you check it?

### Logic
1. Cut at the space. If there are not three parts, return 0.
2. `int.TryParse(text, out int n)` says whether the text is a number, without an exception.
3. Return the number, with a minus for `SELL`.

### Code
```cs
int Signed(string line)
{
    string[] parts = line.Split(' ');
    if (parts.Length != 3) return 0;
    if (!int.TryParse(parts[1], out int quantity)) return 0;
    return parts[0] == "SELL" ? -quantity : quantity;
}
```
`int.Parse` would stop the program with an exception for "many". Use `TryParse` for everything that comes from outside.

## Same letters
medium | 7 | dictionary, strings
part: Text

Write `SameLetters(a, b)`: do two texts consist of the same letters, each the same number of times? `"listen"` and `"silent"` do.

```cs head
bool SameLetters(string a, string b)
```
```cs tests
SameLetters("listen", "silent") == true
SameLetters("aab", "abb") == false
SameLetters("ab", "abc") == false
SameLetters("", "") == true
```

### Question
You can count the letters of one text. How do you use the other one to check that count?

### Logic
1. Different lengths: false at once.
2. Count the letters of the first text in a dictionary.
3. Go through the second text and take 1 away for each letter. If a letter is missing or already used up, return false.
4. With equal lengths, nothing can be left over at the end.

### Code
```cs
bool SameLetters(string a, string b)
{
    if (a.Length != b.Length) return false;
    Dictionary<char, int> count = [];
    foreach (char c in a) count[c] = count.GetValueOrDefault(c) + 1;
    foreach (char c in b)
    {
        if (count.GetValueOrDefault(c) == 0) return false;
        count[c]--;
    }
    return true;
}
```
Sorting both texts and comparing them is shorter to write but slower for long texts. Name both ways when you are asked.
