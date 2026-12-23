---
title: C# interview
about: The traps interviewers like, the questions they ask, and tasks to write under time pressure
minutes: 50
---
An interview for a C# role has three parts: short questions about how the language works, a piece of code where you say what it prints or what is wrong with it, and one or two tasks to write. This module trains all three. Set a clock: two minutes for a small question, twenty for a task. Say out loud what you think, because this is what they want to hear.

## Values, copies and boxes

The first group of traps is about the question: do two names mean the same thing, or is one a copy?

```cs run
var list = new List<Point> { new(1) };
Point p = list[0];
p.X = 99;
Console.WriteLine(list[0].X);

Point[] array = [new(1)];
array[0].X = 99;
Console.WriteLine(array[0].X);

void Change(List<int> x) { x.Add(1); x = [7, 7, 7]; }
var numbers = new List<int>();
Change(numbers);
Console.WriteLine(numbers.Count);

struct Point(int x) { public int X = x; }
```
```out
1
99
1
```

- A `List<Point>` gives you a copy of the struct. `list[0].X = 99` does not even compile. An array gives access to the element itself.
- `Change` gets a copy of the **reference**. `Add` works on the shared list. The assignment changes only the local variable. With `ref` it would change the caller's, too.

What they like to ask here:

- *Difference between class and struct?* Say what happens on assignment first (reference or copy), then where they live, then when to use which: struct for small, unchangeable values.
- *What is boxing?* A value stored as `object` or interface. It costs an object on the heap and is a copy.
- *Is string a value type?* No, a class. It behaves like a value because it cannot be changed and `==` compares the text.
- *Difference between `const` and `readonly`?* `const` is fixed when it is compiled and copied into every program that uses it. `readonly` is set in the constructor.

## When does it run

The second group is about code that does not run where you read it: lambdas, LINQ, `yield`, `async`, `finally`.

```cs run
IEnumerable<int> Numbers()
{
    Console.Write("[start]");
    try { yield return 1; yield return 2; }
    finally { Console.Write("[end]"); }
}

var query = Numbers();
Console.Write("ready ");
Console.WriteLine(query.First());

int Get() { try { return 1; } finally { Console.Write("cleanup "); } }
Console.WriteLine(Get());
```
```out
ready [start][end]1
cleanup 1
```

- Nothing of `Numbers` runs before somebody asks for the first element. `First` stops after one, and the `finally` still runs, because `foreach` and LINQ dispose what they use.
- `finally` runs after `return` has worked out its value, but before the caller gets it.

What they like to ask here:

- *What does `await` do?* If the task is not finished, the method returns to its caller, and the rest runs when the task is done. No thread waits.
- *Difference between `Task.Run` and `await`?* `Task.Run` puts work on another thread. `await` waits for a task without blocking.
- *Why not `async void`?* Nobody can wait for it, and its exceptions end the process.
- *`IEnumerable` or `IQueryable`?* The first one runs here, element by element. The second one is translated, for example into SQL.

## Equal or the same

```cs run
object a = 5, b = 5;
Console.WriteLine($"{a == b} {a.Equals(b)}");

string s = "ab", t = string.Concat("a", "b");
object u = s, v = t;
Console.WriteLine($"{s == t} {u == v} {u.Equals(v)}");

Console.WriteLine(new Id(1) == new Id(1));
Console.WriteLine(new Money(1) == new Money(1));

class Id(int n) { public int N => n; }
record Money(int N);
```
```out
False True
True False True
False
True
```

`==` is chosen by the type of the **variables**. For `object` it asks whether both are the same object. `Equals` is virtual, so the real object decides.

What they like to ask here:

- *What must be true for `Equals` and `GetHashCode`?* Equal objects need equal hash codes. Not the other way round. If you replace one, replace both.
- *What happens if a key of a dictionary changes?* The entry stands in the wrong bucket and cannot be found any more. Use keys that cannot change.
- *How does `Dictionary` work?* The hash code chooses a bucket, `Equals` finds the entry inside it. On average a fixed time, in the worst case, with bad hash codes, all entries.

## Tasks and talk

For a task to write, use always the same order:

1. Say the task again in your own words, and ask about the borders: empty, one element, negative, very large, called from several threads?
2. Say the simplest solution and its cost. Then a better one.
3. Write it. Speak while you write.
4. Go through it with a small example, line by line.
5. Say what you would add at work: tests, limits, logs.

Questions about systems that come up often for trading roles: *How do you find out why a service gets slow every ten minutes?* (look at collections of generation 2, timers, queues), *How do you make a path without garbage?*, *Two services both think they are the main one, what now?*, *How do you know that no message was lost?* (numbers without gaps). Your answers are in the modules before this one. Tell one real example for each, also from this course.

# Practice

## Three lines, three answers
medium | 5 | closures, structs
kind: trace
part: Values, copies and boxes

What does this print?

```cs trace
var orders = new List<Order> { new("A", 1), new("B", 2) };
foreach (Order o in orders) o.Quantity *= 10;
Console.WriteLine(orders.Sum(o => o.Quantity));

var ticks = new[] { new Tick(1), new Tick(2) };
foreach (Tick t in ticks) t.Double();
Console.WriteLine(ticks.Sum(t => t.Size));
for (int i = 0; i < ticks.Length; i++) ticks[i].Double();
Console.WriteLine(ticks.Sum(t => t.Size));

class Order(string id, int quantity) { public string Id => id; public int Quantity = quantity; }
struct Tick(int size) { public int Size = size; public void Double() => Size *= 2; }
```
```out
30
3
6
```

### Question
In a `foreach`, is the loop variable the element or a copy of it? Does it matter whether the type is a class or a struct?

### Logic
1. `Order` is a class. The variable is a copy of the reference, so the real orders are changed: 10 + 20.
2. `Tick` is a struct. The variable is a copy of the value. `Double` changes the copy, and the array stays 1 + 2.
3. `ticks[i]` is the element itself, so this time it is changed: 2 + 4.

### Code
The second loop compiles without any warning. That is the reason for the rule that structs should be `readonly`: then `Double` would not compile, and it would have to return a new `Tick`.

## Swap without a trace
easy | 4 | ref
part: Values, copies and boxes

Write a generic `Swap` that exchanges two variables of the caller, and `MinMax`, which returns the smallest and the largest number of an array as a tuple. An empty array is an `ArgumentException`. Do not sort.

```cs starter
void Swap<T>(ref T a, ref T b)
{
}

(int min, int max) MinMax(int[] values)
{
    return (0, 0);
}
```
```cs tests
int x = 1, y = 2;
Swap(ref x, ref y);
(x, y) == (2, 1)
string s = "a", t = "b";
Swap(ref s, ref t);
s + t == "ba"
MinMax([3, -1, 7, 0]) == (-1, 7)
MinMax([5]) == (5, 5)
MinMax([-3, -2]) == (-3, -2)  // the start value must not be 0
Throws<ArgumentException>(() => MinMax([]))
```

### Question
What would `Swap` change without `ref`? And with which value do you start the search for the maximum?

### Logic
1. `ref` hands over the variables themselves. The shortest way is `(a, b) = (b, a);`.
2. Check for an empty array first.
3. Start both with the first element, then go through the rest.

### Code
```cs
void Swap<T>(ref T a, ref T b)
{
    (a, b) = (b, a);
}

(int min, int max) MinMax(int[] values)
{
    if (values.Length == 0) throw new ArgumentException("no values", nameof(values));
    int min = values[0], max = values[0];
    foreach (int v in values)
    {
        if (v < min) min = v;
        if (v > max) max = v;
    }
    return (min, max);
}
```
A usual next question: is there a way with fewer comparisons? Take the numbers in pairs, compare the two with each other, then the smaller one with the minimum and the larger one with the maximum. That needs three comparisons for two numbers instead of four.

## In which order
medium | 5 | yield, linq
kind: trace
part: When does it run

What does this print?

```cs trace
IEnumerable<int> Source()
{
    foreach (int i in new[] { 1, 2, 3 }) { Console.Write($"s{i} "); yield return i; }
}
var q = Source().Where(x => { Console.Write($"w{x} "); return x != 2; }).Select(x => { Console.Write($"x{x} "); return x * 10; });
foreach (int r in q) Console.Write($"r{r} ");
Console.WriteLine();
Console.WriteLine(q.Take(1).Count());
```
```out
s1 w1 x1 r10 s2 w2 s3 w3 x3 r30
s1 w1 x1 1
```

### Question
Does `Where` go through the whole list before `Select` starts? Who asks whom for the next element?

### Logic
1. The loop asks `Select`, which asks `Where`, which asks `Source`. One element travels the whole way before the next one starts.
2. Element 2 ends at `Where`. Then `Where` asks for the next one at once.
3. The second line runs the query again from the start. `Take(1)` stops after one element.

### Code
This is why a chain of LINQ steps needs almost no memory, and why `OrderBy` is different: it must have seen all elements before it can give you the first.

## Write your own Where
medium | 8 | yield, extension methods
part: When does it run

Write the extension method `Filter`, which works like `Where`. Two demands: it is deferred, so nothing is read before somebody asks. But a null argument must throw an `ArgumentNullException` **at once**, when `Filter` is called, not later.

```cs starter
public static class My
{
    public static IEnumerable<T> Filter<T>(this IEnumerable<T> source, Func<T, bool> keep)
    {
        ArgumentNullException.ThrowIfNull(source);
        ArgumentNullException.ThrowIfNull(keep);
        foreach (T x in source)
            if (keep(x)) yield return x;
    }
}
```
```cs tests
new[] { 1, 2, 3, 4 }.Filter(x => x % 2 == 0) == [2, 4]
int read = 0;
IEnumerable<int> Endless() { while (true) yield return ++read; }
var q = Endless().Filter(x => x > 2);
read == 0  // deferred
q.Take(2).ToList() == [3, 4]
read == 4  // not more than needed
Throws<ArgumentNullException>(() => { new[] { 1 }.Filter(null!); })  // nobody goes through the result
Throws<ArgumentNullException>(() => { ((IEnumerable<int>)null!).Filter(x => true); })
```

### Question
The starter checks the arguments in the first two lines. When do these lines run in a method with `yield`?

### Logic
1. A method with `yield` runs nothing at all until the first element is asked for. The checks are deferred as well.
2. Split it in two. The outer method checks and has no `yield`.
3. It returns the result of an inner method, which has the loop with `yield`.

### Code
```cs
public static class My
{
    public static IEnumerable<T> Filter<T>(this IEnumerable<T> source, Func<T, bool> keep)
    {
        ArgumentNullException.ThrowIfNull(source);
        ArgumentNullException.ThrowIfNull(keep);
        return Run(source, keep);

        static IEnumerable<T> Run(IEnumerable<T> source, Func<T, bool> keep)
        {
            foreach (T x in source)
                if (keep(x)) yield return x;
        }
    }
}
```
This is how the real `Where` is built. The same is true for `async` methods: an exception in the first line of an `async` method comes out at the `await`, not at the call.

## The key that got lost
medium | 5 | hash code, dictionary
kind: trace
part: Equal or the same

What does this print?

```cs trace
var limits = new Dictionary<Account, int>();
var a = new Account { Desk = 1, Number = 7 };
limits[a] = 100;
Console.WriteLine(limits.ContainsKey(new Account { Desk = 1, Number = 7 }));
a.Desk = 2;
Console.WriteLine(limits.ContainsKey(a));
Console.WriteLine(limits.ContainsKey(new Account { Desk = 1, Number = 7 }));
Console.WriteLine(limits.Count);

record Account { public int Desk { get; set; } public int Number { get; set; } }
```
```out
True
False
False
1
```

### Question
Where in the dictionary does the entry stand: at the place of the old hash code, or of the new one? Which two things must fit before an entry is found?

### Logic
1. A record compares its values, so the first look-up finds the entry.
2. After the change, `a` has a new hash code. The dictionary looks at another place and finds nothing.
3. The old values lead to the right place, but the object there now has desk 2, so `Equals` says no.
4. The entry is still there, and nobody can reach it by its key.

### Code
Records with `init` instead of `set` cannot be changed after they are made. The short form `record Account(int Desk, int Number)` gives you this. Python refuses such keys: a list cannot be a key of a `dict`.

## Equal means equal
medium | 9 | equality, hash code
part: Equal or the same

Write the class `Symbol` with a `Name` and a `Venue`. Two symbols are equal if both fit, **without** regard to upper and lower case. Write it so that `==`, `!=`, `Equals`, `HashSet` and `Dictionary` all agree, and comparing with null works. Do not use a record.

```cs starter
public class Symbol(string name, string venue) : IEquatable<Symbol>
{
    public string Name => name;
    public string Venue => venue;

    public bool Equals(Symbol? other) => ReferenceEquals(this, other);
}
```
```cs tests
var a = new Symbol("AAPL", "NYSE"); var b = new Symbol("aapl", "nyse"); var c = new Symbol("AAPL", "LSE");
a.Equals(b) == true
a.Equals((object)b) == true
a.Equals(c) == false
a.Equals(null) == false
a.Equals("AAPL") == false
(a == b, a != b, a == c, a != c) == (true, false, false, true)
Symbol? none = null;
(none == null, a == none, none == a, none != a) == (true, false, false, true)
new HashSet<Symbol> { a, b, c }.Count == 2
a.GetHashCode() == b.GetHashCode()
new Dictionary<Symbol, int> { [a] = 5 }[new Symbol("Aapl", "Nyse")] == 5
```

### Question
Which four things have to agree? What must be true for the hash code of "AAPL" and "aapl"?

### Logic
1. `Equals(Symbol?)` holds the rule: other is not null, and both texts are equal with `StringComparison.OrdinalIgnoreCase`.
2. `Equals(object?)` calls it: `Equals(o as Symbol)`.
3. `GetHashCode` must ignore the case as well: `StringComparer.OrdinalIgnoreCase.GetHashCode(Name)`. Join both with `HashCode.Combine`.
4. `==` must work if the left side is null: `a is null ? b is null : a.Equals(b)`. `!=` is the opposite.

### Code
```cs
public class Symbol(string name, string venue) : IEquatable<Symbol>
{
    public string Name => name;
    public string Venue => venue;

    public bool Equals(Symbol? other) =>
        other is not null
        && string.Equals(Name, other.Name, StringComparison.OrdinalIgnoreCase)
        && string.Equals(Venue, other.Venue, StringComparison.OrdinalIgnoreCase);

    public override bool Equals(object? o) => Equals(o as Symbol);

    public override int GetHashCode() => HashCode.Combine(
        StringComparer.OrdinalIgnoreCase.GetHashCode(Name),
        StringComparer.OrdinalIgnoreCase.GetHashCode(Venue));

    public static bool operator ==(Symbol? a, Symbol? b) => a is null ? b is null : a.Equals(b);
    public static bool operator !=(Symbol? a, Symbol? b) => !(a == b);
}
```
In real code, turn the names into capital letters once, in the constructor, and use a record. Then there is nothing to write and nothing to forget.

## One request for all
hard | 14 | async, cache, interview
part: Tasks and talk

Many callers ask for the same slow value at the same time. Write `AsyncCache<T>(load)` with `Get(key)`:

- the first call for a key starts `load(key)`. Calls that come while it runs wait for the **same** task and do not start a second one.
- a finished value is kept
- if `load` fails, all who waited get the exception, but it is not kept: the next call tries again

It must be right with many threads.

```cs starter
using System.Collections.Concurrent;

public class AsyncCache<T>(Func<string, Task<T>> load)
{
    private readonly ConcurrentDictionary<string, T> values = new();

    public async Task<T> Get(string key)
    {
        if (values.TryGetValue(key, out T? value)) return value;
        value = await load(key);
        values[key] = value;
        return value;
    }
}
```
```cs tests
int loads = 0; bool down = false;
async Task<int> Load(string key) { loads++; await Task.Delay(5); if (down) throw new TimeoutException(); return key.Length; }
var cache = new AsyncCache<int>(Load);
await Task.WhenAll(cache.Get("AAPL"), cache.Get("AAPL"), cache.Get("F")) == [4, 4, 1]
loads == 2
await cache.Get("AAPL") == 4
loads == 2
down = true;
Task<int> one = cache.Get("X"), two = cache.Get("X");
await ThrowsAsync<TimeoutException>(() => one)
await ThrowsAsync<TimeoutException>(() => two)
loads == 3
down = false;
await cache.Get("X") == 1  // the error was not kept
loads == 4
```

### Question
What is the earliest thing you can put into the dictionary, before the value exists?

### Logic
1. Store the **task**, not the value. A task that is running can be awaited by many, and a finished one gives its value at once.
2. `GetOrAdd(key, k => load(k))` may call the lambda twice if two threads come together. Wrap it: a dictionary of `Lazy<Task<T>>`. Only the one `Lazy` that was stored is asked for its `Value`.
3. Await the task. If it throws, remove this entry and throw on.
4. Remove only your own entry, not a newer one of somebody else: `TryRemove(new KeyValuePair<...>(key, entry))` compares the value too.

### Code
```cs
using System.Collections.Concurrent;

public class AsyncCache<T>(Func<string, Task<T>> load)
{
    private readonly ConcurrentDictionary<string, Lazy<Task<T>>> tasks = new();

    public async Task<T> Get(string key)
    {
        Lazy<Task<T>> entry = tasks.GetOrAdd(key, k => new Lazy<Task<T>>(() => load(k)));
        try
        {
            return await entry.Value;
        }
        catch
        {
            tasks.TryRemove(new KeyValuePair<string, Lazy<Task<T>>>(key, entry));
            throw;
        }
    }
}
```
The problem has a name, cache stampede: a popular value expires, and a thousand requests hit the database in the same second. Next questions could be: how do old values leave the cache, and what if one caller wants to cancel while others still wait?

## Review this code
hard | 8 | review, async, races
kind: choice
part: Tasks and talk

You are shown this class and asked for the most serious problem. It runs in a web service with many users.

```cs
public class PriceService
{
    private static Dictionary<string, decimal> cache = new();
    private readonly HttpClient http = new();

    public decimal GetPrice(string symbol)
    {
        if (cache.ContainsKey(symbol)) return cache[symbol];
        var text = http.GetStringAsync($"https://prices.example/{symbol}").Result;
        cache[symbol] = decimal.Parse(text);
        return cache[symbol];
    }
}
```

```choices
- `decimal.Parse` reads the text with the language of the server | True and worth saying. It gives wrong numbers on some servers, but it is found quickly.
- `ContainsKey` and the index are two look-ups instead of one | True, and it costs some nanoseconds.
+ Many threads write to a normal `Dictionary`, and it can break | Wrong values, exceptions, or a loop that never ends, and only under load. On top of that, a price is cached for ever.
- `HttpClient` is made once per service and not once per call | Making one per call would be worse. It should be shared.
```

### Question
Which of these problems gives wrong results that nobody notices? Which ones only cost time?

### Logic
1. `static` and many users mean many threads. `Dictionary` is not made for that.
2. A cache without an end time returns the price of this morning all day.
3. `.Result` blocks a thread per request, and the service stops under load.
4. Culture, double look-up: also true, less serious.

### Code
In a review, sort what you find: wrong results first, then crashes under load, then speed, then style. Name the worst one first and say how you would prove it. For this class: a test with many parallel calls, and the question "how old may a price be?".
