---
title: Lists, dictionaries and text
about: Collect trades, look things up by symbol, and turn lines of text into numbers safely
minutes: 30
---
Most work in a trading program is collecting things and looking them up: the fills of today, the position per symbol, the lines of a file. This module shows the containers you will use every day, how text works in C#, and how to read numbers from text without a crash or a silent mistake.

## Lists and arrays

An array has a fixed length. A `List<T>` grows. The `T` in the angle brackets is the type of the elements, so `List<decimal>` holds decimals and nothing else.

```cs run
List<decimal> prices = [190.10m, 190.25m];
prices.Add(190.40m);
prices.Add(189.90m);

Console.WriteLine($"{prices.Count} prices, first {prices[0]}, last {prices[^1]}");
Console.WriteLine(string.Join(" | ", prices));

decimal[] fixedPrices = prices.ToArray();
Console.WriteLine(string.Join(" | ", fixedPrices[1..3]));
```
```out
4 prices, first 190.10, last 189.90
190.10 | 190.25 | 190.40 | 189.90
190.25 | 190.40
```

- `[a, b]` in square brackets makes a list or an array, whatever the left side asks for.
- A list has `Count`, an array has `Length`.
- `[^1]` counts from the end: the last element. Python writes `[-1]`.
- `[1..3]` is a slice of an array: from index 1 up to, but not including, index 3.
- `string.Join` puts the elements into one text. Printing a list directly only shows the name of its type.

An index that does not exist stops the program. There is no silent `None` and no reading of foreign memory:

```cs run fails
List<int> fills = [100, 200];
Console.WriteLine(fills[2]);
```
```out
Unhandled exception. ArgumentOutOfRangeException: Index was out of range. Must be non-negative and less than the size of the collection. (Parameter 'index')
   at line 2
```

## Dictionaries

A `Dictionary<TKey, TValue>` finds a value by its key in about the same time, no matter how much it holds.

```cs run
var position = new Dictionary<string, int> { ["AAPL"] = 100, ["MSFT"] = -50 };
position["NVDA"] = 20;
position["AAPL"] += 30;

if (position.TryGetValue("TSLA", out int tesla)) Console.WriteLine($"TSLA {tesla}");
else Console.WriteLine("no TSLA");

Console.WriteLine(position.GetValueOrDefault("TSLA"));

foreach (var (symbol, quantity) in position)
    Console.WriteLine($"{symbol} {quantity}");
```
```out
no TSLA
0
AAPL 130
MSFT -50
NVDA 20
```

- `position["X"] = 5` adds the key or replaces its value. Reading `position["X"]` with a missing key throws a `KeyNotFoundException`.
- `TryGetValue` looks once and gives two answers: `true` or `false`, and the value through `out`. An `out` parameter is a variable that the method fills for you.
- `GetValueOrDefault` gives 0 for a missing number. Use it if 0 is really what "missing" means.

A `HashSet<T>` is a dictionary without values. `Add` returns `false` if the element was there already, which makes finding duplicates a one-liner:

```cs run
string[] orderIds = ["A1", "A2", "A1", "A3"];
var seen = new HashSet<string>();
foreach (string id in orderIds)
    if (!seen.Add(id)) Console.WriteLine($"duplicate {id}");
```
```out
duplicate A1
```

## Text never changes

A `string` cannot be changed after it was made. Every method that seems to change it gives you a **new** string:

```cs run
string raw = "  aapl us ";
raw.Trim();
Console.WriteLine($"[{raw}]");

string clean = raw.Trim().ToUpper().Replace(" US", "");
Console.WriteLine($"[{clean}]");
Console.WriteLine(clean.StartsWith("AA"));
Console.WriteLine(clean[0] + " " + clean[1..]);
```
```out
[  aapl us ]
[AAPL]
True
A APL
```

The second line did its work and the result was thrown away. If you put many pieces together, a `StringBuilder` avoids thousands of copies:

```cs run
using System.Text;

var report = new StringBuilder();
for (int i = 1; i <= 3; i++) report.Append($"line {i}; ");
Console.WriteLine(report.ToString());
```
```out
line 1; line 2; line 3;
```

`using System.Text;` at the top makes the names of that part of the library known. The most common parts, such as `System` and `System.Collections.Generic`, are already open.

## From text to numbers

```cs run
using System.Globalization;

string line = "MSFT;250;401.15";
string[] parts = line.Split(';');
int quantity = int.Parse(parts[1]);
decimal price = decimal.Parse(parts[2], CultureInfo.InvariantCulture);
Console.WriteLine($"{parts[0]}: {quantity * price}");

foreach (string text in new[] { "250", "25o", "" })
{
    bool ok = int.TryParse(text, out int number);
    Console.WriteLine($"[{text}] {ok} {number}");
}
```
```out
MSFT: 100287.50
[250] True 250
[25o] False 0
[] False 0
```

- `Parse` throws a `FormatException` if the text is not a number. Use it where a wrong text is a bug.
- `TryParse` returns `false` instead. Use it where wrong text is normal: user input, files from others. Always look at the `bool`. The number is 0 when it failed, and 0 looks like a real quantity.
- `CultureInfo.InvariantCulture` means: a dot is a decimal point, everywhere. Without it, .NET uses the language settings of the computer.

What happens without it? On a computer with German settings the comma is the decimal point, and the dot only groups thousands. This code builds such settings by hand:

```cs run
using System.Globalization;

var german = new NumberFormatInfo { NumberDecimalSeparator = ",", NumberGroupSeparator = "." };
Console.WriteLine(decimal.Parse("401.15", german));
Console.WriteLine(decimal.Parse("401.15", CultureInfo.InvariantCulture));
```
```out
40115
401.15
```

No error, only a price that is a hundred times too high. Files and messages between programs always get the invariant culture.

## Which container

| Container | Good at | Trading example |
|---|---|---|
| `List<T>` | adding at the end, reading by index | fills in the order they came |
| `Dictionary<K,V>` | finding by key | position per symbol |
| `HashSet<T>` | "did I see this already?" | order numbers |
| `Queue<T>` | first in, first out | orders waiting at one price |
| `Stack<T>` | last in, first out | undo |
| `PriorityQueue<T,P>` | always take the smallest priority next | events by time |
| `SortedDictionary<K,V>` | finding by key, and going through in order | price levels of an order book |

```cs run
var waiting = new Queue<string>();
waiting.Enqueue("order 1");
waiting.Enqueue("order 2");
Console.WriteLine(waiting.Dequeue());

var asks = new SortedDictionary<decimal, int> { [190.3m] = 100, [190.1m] = 50, [190.2m] = 80 };
Console.WriteLine(asks.First());

var events = new PriorityQueue<string, int>();
events.Enqueue("close", 1600);
events.Enqueue("open", 930);
Console.WriteLine(events.Dequeue());
```
```out
order 1
[190.1, 50]
open
```

# Practice

## Indexes from both ends
easy | 3 | lists, indexes
kind: trace
part: Lists and arrays

What does this print?

```cs trace
int[] lots = [5, 10, 15, 20, 25];
Console.WriteLine(lots[^2]);
Console.WriteLine(string.Join(" ", lots[1..4]));
Console.WriteLine(string.Join(" ", lots[..2]));
Console.WriteLine(lots[^1] - lots[0]);
```
```out
20
10 15 20
5 10
20
```

### Question
`^2` counts from the end. The second number of a range is not part of the result.

### Logic
1. `^1` is the last element, `^2` the one before it.
2. `1..4` takes the indexes 1, 2 and 3.
3. `..2` starts at the beginning and takes the indexes 0 and 1.

### Code
A range on an array or a string makes a copy. In code that runs a million times per second you would use a `Span` instead, which only looks at the part. A later module shows it.

## Remove what was cancelled
easy | 6 | lists, loops
kind: bug
part: Lists and arrays

`DropCancelled` should remove all orders with quantity 0. In a test without cancelled orders it worked. In production it stops with "Collection was modified". Click the line that causes it, then fix the method.

```cs buggy
List<int> DropCancelled(List<int> quantities)
{
    var result = new List<int>(quantities);
    foreach (int q in quantities)
    {
        if (q == 0) quantities.Remove(q); //!bug
    }
    return quantities;
}
```
```cs tests
DropCancelled([100, 0, 200, 0, 0, 50]) == [100, 200, 50]
DropCancelled([0]) == []
DropCancelled([10, 20]) == [10, 20]
DropCancelled([0, 0]) == []
```

### Question
Which list does the loop walk through, and which list does the line inside it change?

### Logic
1. A `foreach` over a list stops with an exception as soon as the list changes.
2. There is a copy already, but the loop removes from the original.
3. Remove from the copy and return the copy. Or use the method that lists have for this: `RemoveAll`.

### Code
```cs
List<int> DropCancelled(List<int> quantities)
{
    var result = new List<int>(quantities);
    result.RemoveAll(q => q == 0);
    return result;
}
```
`q => q == 0` is a small method without a name: it takes `q` and says whether to remove it. `RemoveAll` goes through the list once. `Remove` in a loop searches from the start each time, which gets slow for long lists.

## Position per symbol
easy | 7 | dictionaries
part: Dictionaries

You get trades as tuples `(symbol, quantity)`, sells are negative. Write `Positions(trades)` that returns the sum per symbol.

```cs starter
Dictionary<string, int> Positions(List<(string symbol, int quantity)> trades)
{
    var result = new Dictionary<string, int>();
    return result;
}
```
```cs tests
Positions([("AAPL", 100), ("MSFT", 50), ("AAPL", -30)]) == new Dictionary<string, int> { ["AAPL"] = 70, ["MSFT"] = 50 }
Positions([("AAPL", 10), ("AAPL", -10)]) == new Dictionary<string, int> { ["AAPL"] = 0 }  // flat, but it was traded
Positions([]).Count == 0
```

### Question
For each trade you need the old position of its symbol. What is it when the symbol appears for the first time?

### Logic
1. Go through the trades. `foreach (var (symbol, quantity) in trades)` takes the tuple apart.
2. Ask for the old value and get 0 if there is none: `GetValueOrDefault`.
3. Store old plus new under the symbol.

### Code
```cs
Dictionary<string, int> Positions(List<(string symbol, int quantity)> trades)
{
    var result = new Dictionary<string, int>();
    foreach (var (symbol, quantity) in trades)
        result[symbol] = result.GetValueOrDefault(symbol) + quantity;
    return result;
}
```
`result[symbol] += quantity` would throw for a new symbol, because it reads the old value first.

## A symbol that is not there
easy | 3 | dictionaries
kind: choice
part: Dictionaries

`limits` is a `Dictionary<string, int>` with the largest order size per symbol. A new symbol was forgotten in it. Which way of reading is right for a risk check that must never let an unknown symbol through?

```choices
- `limits.GetValueOrDefault(symbol)`, and refuse orders above the result | It happens to work with 0, but the message says "limit 0" and hides that the symbol is unknown.
- `limits[symbol]` inside a `try` that ignores the error | The error is swallowed, and the order goes on without any limit.
+ `limits.TryGetValue(symbol, out int limit)`, and refuse on `false` | Unknown is a case of its own, and you can say so in the message.
- `limits.ContainsKey(symbol) ? limits[symbol] : int.MaxValue` | An unknown symbol gets the largest limit of all.
```

### Question
What should happen to an order for a symbol that nobody has set up, and which line makes this visible?

### Logic
1. A missing limit is a mistake in the set-up, not a number.
2. The code has to notice it, refuse the order, and say why.
3. Only one choice separates "not there" from "there, with some value".

### Code
In risk code the safe answer to "I do not know" is no. Choose the way of reading that makes you decide about the missing case.

## The method that did nothing
easy | 3 | strings
kind: trace
part: Text never changes

What does this print?

```cs trace
string s = "msft";
s.ToUpper();
Console.WriteLine(s);
string t = s;
s = s.ToUpper();
Console.WriteLine($"{s} {t}");
```
```out
msft
MSFT msft
```

### Question
Which lines keep the new string, and which throw it away?

### Logic
1. `s.ToUpper()` alone makes a new string and nobody keeps it. `s` is unchanged.
2. `t` gets the old text.
3. Then `s` is pointed at the new text. `t` still points at the old one.

### Code
The compiler does not warn about the lost result. If a line only calls a method of a string and does nothing with what comes back, it is a bug.

## Hide the account number
easy | 5 | strings, slices
part: Text never changes

Write `Mask(account)` for a log file: all characters except the last four become `*`. A text with four characters or fewer is hidden completely.

```cs starter
string Mask(string account)
{
    return account;
}
```
```cs tests
Mask("DE4450010517") == "********0517"
Mask("12345") == "*2345"
Mask("1234") == "****"  // too short to show anything
Mask("") == ""
```

### Question
How many stars do you need, and which part of the text do you keep? What is different when the text is short?

### Logic
1. If the length is at most 4, return that many stars. `new string('*', n)` makes n stars.
2. Otherwise you need `Length - 4` stars, followed by the last four characters.
3. `account[^4..]` is the part from the fourth last character to the end.

### Code
```cs
string Mask(string account)
{
    if (account.Length <= 4) return new string('*', account.Length);
    return new string('*', account.Length - 4) + account[^4..];
}
```
Without the first line, `account[^4..]` throws for a short text, and a log line should never be the reason why a program stops.

## Read one trade line
medium | 9 | parsing, TryParse
part: From text to numbers

A file has lines such as `AAPL,100,190.50`. Write `ParseTrade(line)` that returns `(ok, symbol, quantity, price)`. For a good line `ok` is true. A line is bad if it does not have exactly three parts, if the symbol is empty, if quantity or price is not a number, or if the quantity is 0 or the price is not above 0. For a bad line return `(false, "", 0, 0m)`. Spaces around the parts are allowed.

```cs starter
using System.Globalization;

(bool ok, string symbol, int quantity, decimal price) ParseTrade(string line)
{
    return (false, "", 0, 0m);
}
```
```cs tests
ParseTrade("AAPL,100,190.50") == (true, "AAPL", 100, 190.50m)
ParseTrade(" MSFT , -20 , 401 ") == (true, "MSFT", -20, 401m)
ParseTrade("AAPL,100") == (false, "", 0, 0m)
ParseTrade("AAPL,1O0,190.50") == (false, "", 0, 0m)  // a letter O
ParseTrade("AAPL,100,abc") == (false, "", 0, 0m)
ParseTrade(",100,190.50") == (false, "", 0, 0m)
ParseTrade("AAPL,0,190.50") == (false, "", 0, 0m)
ParseTrade("AAPL,100,0") == (false, "", 0, 0m)
ParseTrade("AAPL,100,190.50,X") == (false, "", 0, 0m)
```

### Question
Bad lines are normal in files from others, so nothing may throw. Which method says yes or no instead of throwing? And what does it need to read a price the same way on every computer?

### Logic
1. Split at the comma and check that there are three parts.
2. `Trim()` the symbol and refuse an empty one.
3. `int.TryParse` for the quantity, `decimal.TryParse` with `NumberStyles.Number` and `CultureInfo.InvariantCulture` for the price. Both accept spaces around the number.
4. Check the values.
5. Every bad case returns the same tuple, so write the checks as "if bad, return early".

### Code
```cs
using System.Globalization;

(bool ok, string symbol, int quantity, decimal price) ParseTrade(string line)
{
    var bad = (false, "", 0, 0m);
    string[] parts = line.Split(',');
    if (parts.Length != 3) return bad;
    string symbol = parts[0].Trim();
    if (symbol == "") return bad;
    if (!int.TryParse(parts[1], out int quantity) || quantity == 0) return bad;
    if (!decimal.TryParse(parts[2], NumberStyles.Number, CultureInfo.InvariantCulture, out decimal price) || price <= 0) return bad;
    return (true, symbol, quantity, price);
}
```
`NumberStyles.Number` allows commas between thousands. Here the line was split at commas, so none can be left. For a file with another separator, `NumberStyles.Float` is stricter: it refuses `1,000`.

## The price that grew
medium | 4 | culture, parsing
kind: choice
part: From text to numbers

A service reads prices from a file with `decimal.Parse(text)`. On the developer's computer in London everything is right. On the new server, which was installed with German settings, `401.15` becomes `40115`. Nothing fails. What is the best fix?

```choices
- Set the server to English | The next server, or an update, brings the problem back. Code should not depend on this.
- Replace every dot by a comma before parsing | Now it is wrong on all other computers.
+ Pass `CultureInfo.InvariantCulture` to `Parse` | The file always uses a dot, so the code says so.
- Use `TryParse` instead of `Parse` | It returns `true` and the same wrong number, because the text is valid in German.
```

### Question
Who decides what a dot means, the file or the computer that reads it?

### Logic
1. The format belongs to the file. It does not change with the computer.
2. So the code has to name the format when it reads.
3. The same is true for writing: `price.ToString(CultureInfo.InvariantCulture)`.

### Code
```cs
using System.Globalization;

decimal price = decimal.Parse("401.15", CultureInfo.InvariantCulture);
Console.WriteLine(price.ToString(CultureInfo.InvariantCulture));
```
For a whole service there is a setting in the project file, `InvariantGlobalization`, which switches the language settings off.

## Pick the container
easy | 4 | containers
kind: match
part: Which container
labels: List | Dictionary | HashSet | Queue | SortedDictionary

Which container fits best?

```pairs
All fills of the day, in the order they came, read again at the close => List | Adding at the end is cheap, and the order stays.
The last price of each of 5,000 symbols => Dictionary | One key, one value, found at once.
Has this message number been handled already? => HashSet | You only need yes or no.
Orders at one price level that are filled oldest first => Queue | First in, first out.
All ask levels, always read from the lowest price up => SortedDictionary | It finds by key and keeps the keys in order.
The limits per trader, looked up by name => Dictionary | A key and a value again.
```

### Question
For each line ask: how do I read it again? By position, by key, only yes or no, the oldest first, or in the order of the keys?

### Logic
1. By position or all in a row: a list.
2. By a key: a dictionary. In the order of the keys as well: a sorted one.
3. Only "is it there": a set.
4. The oldest first: a queue.

### Code
A `Dictionary` often seems to keep the order in which you added the keys. That is luck, not a promise: after a removal, a new key can take the free place.

## The busiest symbols
medium | 8 | dictionaries, sorting
part: Which container

Write `Busiest(symbols, n)`. You get the symbol of every trade. Return the `n` symbols with the most trades, the busiest first. Equal counts are ordered by the name, A before Z. If there are fewer symbols than `n`, return all.

```cs starter
List<string> Busiest(string[] symbols, int n)
{
    return [];
}
```
```cs tests
Busiest(["AAPL", "MSFT", "AAPL", "NVDA", "MSFT", "AAPL"], 2) == ["AAPL", "MSFT"]
Busiest(["Z", "B", "A"], 2) == ["A", "B"]  // all have one trade
Busiest(["A"], 5) == ["A"]
Busiest([], 3) == []
Busiest(["B", "A", "B", "A", "C"], 3) == ["A", "B", "C"]
```

### Question
This has two steps: count, then sort by two things. What do you need to remember for each symbol?

### Logic
1. Count with a `Dictionary<string, int>`.
2. Put the keys into a list and sort it. `list.Sort((a, b) => ...)` wants a number: negative if `a` comes first, positive if `b` comes first.
3. Compare the counts, the larger one first: `count[b].CompareTo(count[a])`. If that is 0, compare the names with `string.CompareOrdinal(a, b)`.
4. Return the first `n`, or all if there are fewer. `Math.Min` helps.

### Code
```cs
List<string> Busiest(string[] symbols, int n)
{
    var count = new Dictionary<string, int>();
    foreach (string s in symbols) count[s] = count.GetValueOrDefault(s) + 1;

    var order = new List<string>(count.Keys);
    order.Sort((a, b) =>
    {
        int byCount = count[b].CompareTo(count[a]);
        return byCount != 0 ? byCount : string.CompareOrdinal(a, b);
    });
    return order.GetRange(0, Math.Min(n, order.Count));
}
```
Without the second comparison the order of equal symbols is luck, because `Sort` does not keep the old order of equal elements. LINQ, a few modules later, writes all of this in one line.
