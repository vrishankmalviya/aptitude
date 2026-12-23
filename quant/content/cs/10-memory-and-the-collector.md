---
title: Memory and the garbage collector
about: See which lines make objects, what the collector does with them, and how to give it less work
minutes: 35
---
In C++ you decide when memory is given back. In C# the garbage collector does it for you: it looks for objects that nobody can reach any more and removes them. That saves you from many bugs. The price is that it sometimes stops your program for a moment, and in trading this moment can come exactly when the market moves. The way out is simple to say: in code that runs all the time, make no objects. For this you must see where objects come from.

## Where values live

| | Stack | Heap |
|---|---|---|
| What | the variables of the methods that run now | everything made from a class, arrays, strings |
| Taken | when a method starts | with `new`, and in many hidden ways |
| Given back | when the method returns, for free | by the collector, some time later |

- A variable of a class type holds only a reference. The object itself is on the heap and has 16 bytes of extra data on a normal 64-bit computer.
- A struct is stored right where the variable is: on the stack, or inside the object or array it belongs to. An array of a million structs is **one** object. An array of a million class objects is a million and one.

You can count the bytes a piece of code takes from the heap:

```cs native
long Measure(Action work)
{
    work();
    long before = GC.GetAllocatedBytesForCurrentThread();
    work();
    return GC.GetAllocatedBytesForCurrentThread() - before;
}

object? keep = null;
Console.WriteLine($"class   {Measure(() => keep = new QuoteClass(99.5, 100))} bytes");
Console.WriteLine($"struct  {Measure(() => { var q = new QuoteStruct(99.5, 100); })} bytes");
Console.WriteLine($"1,000 in an array, class   {Measure(() => keep = Enumerable.Range(0, 1000).Select(i => new QuoteClass(i, i)).ToArray())}");
Console.WriteLine($"1,000 in an array, struct  {Measure(() => keep = new QuoteStruct[1000])}");

record class QuoteClass(double Bid, double Ask);
record struct QuoteStruct(double Bid, double Ask);
```
```out 137115
class   32 bytes
struct  0 bytes
1,000 in an array, class   40112
1,000 in an array, struct  16024
```

The work is done once before it is measured, because the first run also loads and prepares code.

## Hidden objects

Most objects are not made by a `new` that you can see:

| Code | What it makes |
|---|---|
| `object o = 5;` | a box: a small object around the number |
| `IShape s = myStruct;` | also a box, with a **copy** of the struct in it |
| `a + b` with strings, `$"{x}"`, `Substring`, `Split`, `ToLower` | a new string each time |
| `x => x > limit` | an object that holds `limit` |
| `list.Where(...)`, `.ToList()` | one or more objects per call |
| `params object[]` | an array, and a box for each number |

```cs native
long Measure(Action work)
{
    work();
    long before = GC.GetAllocatedBytesForCurrentThread();
    work();
    return GC.GetAllocatedBytesForCurrentThread() - before;
}

object keep = 0;
int limit = 3;
List<int> numbers = [1, 2, 3, 4, 5];
int result = 0;
Console.WriteLine($"box  {Measure(() => keep = limit)}");
Console.WriteLine($"text {Measure(() => keep = $"limit {limit}")}");
Console.WriteLine($"linq {Measure(() => result = numbers.Where(x => x > limit).Sum())}");
Console.WriteLine($"loop {Measure(() => { int sum = 0; foreach (int x in numbers) if (x > limit) sum += x; result = sum; })}");
```
```out e3a803
box  24
text 40
linq 72
loop 0
```

In the practice below, the checks use a ready helper `AllocatedBy(...)` that does the same as `Measure`. The compiler of .NET 10 can sometimes keep a short-lived object off the heap. Do not guess, measure.

## What the collector does

1. A new object goes to **generation 0**. This is as fast as moving a pointer.
2. When generation 0 is full, the collector looks which objects can still be reached. They move to generation 1. The rest of the space is free again at once. Dead objects cost nothing, only living ones do.
3. What survives again moves to **generation 2**. This part is large and is cleaned rarely, because that takes longer.
4. Arrays of 85,000 bytes and more go to the **large object heap**. They are cleaned only together with generation 2.

```cs native
object small = new byte[84_000], large = new byte[85_000];
Console.WriteLine($"small in {GC.GetGeneration(small)}, large in {GC.GetGeneration(large)}");
GC.Collect();
Console.WriteLine($"small in {GC.GetGeneration(small)}");
GC.Collect();
Console.WriteLine($"small in {GC.GetGeneration(small)}");
GC.KeepAlive(large);
```
```out 35ddf0
small in 0, large in 2
small in 1
small in 2
```

So there are two good kinds of objects: those that die at once, and those that live as long as the program. Bad are the ones in the middle. They live long enough to reach generation 2 and die there.

An object is alive as long as somebody can reach it from a static field, from a running method or from another living object. A **memory leak** in C# is therefore a list, a dictionary or an event that still points at things you no longer need.

The collector knows only memory. Files and connections are closed by `using`, not by the collector.

## Make less garbage

- **Give the size.** `new List<int>(1000)` makes one array. Without the size, the list starts small and copies itself into a larger array again and again.
- **`StringBuilder`** for texts built in a loop. `s += part` copies the whole text each time.
- **Reuse.** Make the buffer once, in the constructor, and fill it again for each message.
- **Borrow.** `ArrayPool<T>.Shared` lends you arrays and takes them back:

```cs run
using System.Buffers;

int[] buffer = ArrayPool<int>.Shared.Rent(1000);
try
{
    Console.WriteLine(buffer.Length);
    for (int i = 0; i < 1000; i++) buffer[i] = i;
    Console.WriteLine(buffer.AsSpan(0, 1000).Length);
}
finally
{
    ArrayPool<int>.Shared.Return(buffer);
}
```
```out
1024
1000
```

The array may be **longer** than you asked for, and it is not empty: it still holds what the last user left in it. After `Return` you must not touch it any more.

Only do this in the few places that run all the time. Everywhere else, clear code is worth more than saved bytes. To compare two versions properly, use the package BenchmarkDotNet with its `MemoryDiagnoser`. It shows time and bytes per call.

# Practice

## Which lines make an object
easy | 4 | heap, allocation
kind: match
part: Where values live
labels: object on the heap | no object

`Tick` is a `record struct`, `Order` is a class. Which lines take memory from the heap?

```pairs
var t = new Tick(1, 2); => no object | A struct is stored in the variable. The word new does not decide this.
var o = new Order(1); => object on the heap | A class always lives on the heap.
Tick[] a = new Tick[100]; => object on the heap | An array is an object, also an array of structs. But it is only one.
a[5] = new Tick(3, 4); => no object | The values are written into the array that exists already.
Order same = o; => no object | Only the reference is copied.
string s = "AAPL " + 5; => object on the heap | Each new text is a new object.
```

### Question
Ask for each line: is a class, an array or a text made new here? Or is a value only copied?

### Logic
1. Structs, numbers and references are stored in the variable or in the array.
2. Classes, arrays and strings are objects of their own.
3. `new` with a struct only fills in values.

### Code
A text that stands in the source code, such as `"AAPL"`, is made once and reused for the whole run.

## A million quotes
medium | 3 | struct, arrays
kind: choice
part: Where values live

A backtest keeps 10 million quotes with bid and ask as `double` in an array. As classes they take about 400 MB, as structs 160 MB. Where do the other 240 MB come from?

```choices
- The collector keeps two copies of each object | It moves objects, but it does not keep copies.
- A `double` needs more bytes inside a class | It has 8 bytes everywhere.
+ 16 bytes of extra data per object, and 8 for each reference | 24 bytes more for each of the 10 million quotes.
- Classes are stored in the large object heap | Only the array is. That does not change its size.
```

### Question
What does the array hold in the one case, and what in the other?

### Logic
1. Structs: the array holds the numbers, 16 bytes per quote.
2. Classes: the array holds references of 8 bytes, and each points at an object of 16 + 16 bytes.
3. The difference is 24 bytes, times 10 million.

### Code
The structs are also faster to read. They stand next to each other in memory, so the processor loads the next ones ahead of time. The collector has to look at one object and not at ten million.

## The copy in the box
medium | 4 | boxing
kind: trace
part: Hidden objects

What does this print?

```cs trace
var c = new Counter();
IStep boxed = c;
boxed.Step();
boxed.Step();
c.Step();
Console.WriteLine(c.Count);
Console.WriteLine(((Counter)boxed).Count);

interface IStep { void Step(); }
struct Counter : IStep
{
    public int Count;
    public void Step() => Count++;
}
```
```out
1
2
```

### Question
What happens in the second line? Do `c` and `boxed` mean the same counter afterwards?

### Logic
1. To store a struct in a variable of an interface type, C# makes a box on the heap and copies the struct into it.
2. The two steps of `boxed` change the copy in the box.
3. The one step of `c` changes the original.

### Code
Boxing costs an object and can also give wrong results. A generic method `void Run<T>(T step) where T : IStep` works without a box.

## Log lines that nobody reads
medium | 6 | strings, logging
kind: bug
part: Hidden objects

`OnPrice` runs for each price. Debug messages are switched off in production, and still this method is the largest source of garbage in the service. When debugging is off, it must not make any object. Click the wrong line, then fix it.

```cs given
public class Log
{
    public bool DebugOn;
    public List<string> Lines { get; } = [];
    public void Debug(string text) { if (DebugOn) Lines.Add(text); }
}
```
```cs buggy
public class Handler(Log log)
{
    public decimal Last { get; private set; }

    public void OnPrice(string symbol, decimal price)
    {
        log.Debug($"price of {symbol} is {price}"); //!bug
        Last = price;
    }
}
```
```cs tests
var log = new Log();
var h = new Handler(log);
AllocatedBy(() => h.OnPrice("AAPL", 190.5m)) == 0
h.Last == 190.5m
log.DebugOn = true;
h.OnPrice("AAPL", 191m);
log.Lines == ["price of AAPL is 191"]
```

### Question
When is the text built: before `Debug` is called, or inside it?

### Logic
1. The arguments are worked out before the call. The text exists already when `Debug` looks at the switch.
2. Ask for the switch first, and build the text only if it is on.

### Code
```cs
public class Handler(Log log)
{
    public decimal Last { get; private set; }

    public void OnPrice(string symbol, decimal price)
    {
        if (log.DebugOn) log.Debug($"price of {symbol} is {price}");
        Last = price;
    }
}
```
The logging library of .NET has `logger.IsEnabled(LogLevel.Debug)` for this, and a generator (`[LoggerMessage]`) that writes such code for you.

## Good and bad lifetimes
medium | 5 | garbage collector, generations
kind: match
part: What the collector does
labels: cheap | expensive

Is this use of memory cheap or expensive for the collector?

```pairs
Small objects that are dead before the next collection => cheap | Dead objects in generation 0 cost nothing.
One table with 5 million rows, loaded at the start and kept as one array of structs => cheap | It moves up once and stays. It is one object.
A new array of 200,000 bytes for each message => expensive | It goes to the large object heap, which is cleaned only together with generation 2.
Orders that live for a minute, thousands of them all the time => expensive | They survive two collections, reach generation 2 and die there.
A queue of 10 million small class objects that is always full => expensive | The collector has to follow every living object.
```

### Question
What makes a collection slow: the objects that are dead, or the ones that are still alive?

### Logic
1. The collector walks through the living objects. Dead ones are simply left behind.
2. Die young or live for ever: good. Die in middle age: bad.
3. Large arrays skip the cheap generation.

### Code
`GC.CollectionCount(2)` tells how often generation 2 was cleaned. In a service this number belongs on a dashboard.

## Memory that only grows
medium | 4 | memory leak
kind: choice
part: What the collector does

A service starts with 200 MB. After a week it uses 6 GB, and a restart helps. Collections run all the time, but free almost nothing. What do you look for first?

```choices
- A bug in the garbage collector | Very unlikely. It keeps exactly what can still be reached.
+ A static list or an event that only ever gets longer | Whatever it points at counts as in use, so the collector must keep it.
- Too many short-lived strings | They make the collector run often, but they are removed.
- A missing call of `GC.Collect()` every night | Collections run already. They find nothing to free.
```

### Question
If the collector runs and frees nothing, what does it think about these objects?

### Logic
1. It thinks that they are still in use, because somebody points at them.
2. Things that live long and collect entries: static fields, caches without a limit, event listeners that were never removed.

### Code
Take a picture of the heap with `dotnet-gcdump collect -p <process id>`. It lists the types with the most memory and who holds them. Every cache needs a limit: a largest size, or a time after which entries are dropped.

## A CSV row without copies
easy | 7 | stringbuilder
part: Make less garbage

`ToCsv` joins numbers with a comma. For 2,000 numbers the version below copies megabytes. Rewrite it so that the memory it takes stays close to the size of the text.

```cs starter
string ToCsv(int[] values)
{
    string line = "";
    for (int i = 0; i < values.Length; i++)
    {
        if (i > 0) line += ",";
        line += values[i];
    }
    return line;
}
```
```cs tests
ToCsv([1, 22, 333]) == "1,22,333"
ToCsv([7]) == "7"
ToCsv([]) == ""
ToCsv([-5, 0]) == "-5,0"
int[] many = Enumerable.Range(10_000, 2_000).ToArray();
ToCsv(many).Length == 11_999
AllocatedBy(() => ToCsv(many)) < 300_000  // the slow version takes more than 40 million bytes
```

### Question
How many characters are copied by the last `+=`, and how many by the one before?

### Logic
1. Each `+=` makes a new text with everything so far. The copies add up to the square of the length.
2. A `StringBuilder` has a buffer with free space at the end. `Append` writes into it.
3. At the end, `ToString()` makes the text once.

### Code
```cs
using System.Text;

string ToCsv(int[] values)
{
    var line = new StringBuilder(values.Length * 6);
    for (int i = 0; i < values.Length; i++)
    {
        if (i > 0) line.Append(',');
        line.Append(values[i]);
    }
    return line.ToString();
}
```
`string.Join(",", values)` does the same and is what you should write in real code. For two or three parts, a plain `+` or `$"..."` is fine.

## Statistics without garbage
medium | 9 | reuse, hot path
part: Make less garbage

`RollingMax` gives the largest of the last `n` prices. The version below is right, but makes several objects per price. Rewrite `Add` so that it makes none. A simple loop over the window is fast enough here.

```cs starter
public class RollingMax(int n)
{
    private List<double> window = [];

    public double Add(double price)
    {
        window = window.Append(price).TakeLast(n).ToList();
        return window.Max();
    }
}
```
```cs tests
var m = new RollingMax(3);
new[] { m.Add(5), m.Add(3), m.Add(4), m.Add(1), m.Add(2) } == [5, 5, 5, 4, 4]
var one = new RollingMax(1);
new[] { one.Add(5), one.Add(3) } == [5, 3]
var neg = new RollingMax(4);
new[] { neg.Add(-5), neg.Add(-3), neg.Add(-9) } == [-5, -3, -3]  // empty places must not count as 0
AllocatedBy(() => m.Add(7)) == 0
```

### Question
What is the largest number of prices you ever have to keep? Can you make the place for them once?

### Logic
1. An array with `n` places, made once.
2. A counter of all prices so far. The next one goes to `count % n` and takes the place of the oldest.
3. Look only at the places that are filled: the smaller one of `count` and `n`.
4. Start the maximum with the first filled place, or with negative infinity, not with 0.

### Code
```cs
public class RollingMax(int n)
{
    private readonly double[] window = new double[n];
    private long count;

    public double Add(double price)
    {
        window[count % window.Length] = price;
        count++;
        int filled = (int)Math.Min(count, window.Length);
        double best = double.NegativeInfinity;
        for (int i = 0; i < filled; i++) best = Math.Max(best, window[i]);
        return best;
    }
}
```
For a window of thousands of prices, a queue of candidates finds the maximum without looking at all of them. The idea belongs to the most popular interview questions.

## The median in a borrowed array
hard | 11 | arraypool
part: Make less garbage

Write `Median(prices)`. To sort, you need a copy, because the caller's array must stay as it is. Borrow the copy from `ArrayPool<double>.Shared`, so that no memory is taken from the heap, and give it back in any case. For an even number of prices the median is the average of the two in the middle. For an empty array throw an `ArgumentException`.

```cs starter
using System.Buffers;

double Median(double[] prices)
{
    double[] copy = prices.ToArray();
    Array.Sort(copy);
    return copy[copy.Length / 2];
}
```
```cs tests
Median([3, 1, 2]) == 2
Median([4, 1, 3, 2]) == 2.5
Median([-1, -5, -3]) == -3  // the borrowed array is longer than 3
double[] p = [9, 1, 5];
Median(p) == 5
p == [9, 1, 5]  // unchanged
Throws<ArgumentException>(() => Median([]))
double[] many = Enumerable.Range(0, 1001).Select(i => (double)(i * 10 % 1001)).ToArray();
Median(many) == 500
AllocatedBy(() => Median(many)) < 1_000  // a copy of its own would take 8,000
```

### Question
You ask for 3 places and get 16. What stands in the other 13, and what happens if you sort all of them?

### Logic
1. `Rent(prices.Length)` gives an array with **at least** this length.
2. Copy the prices to the front: `prices.CopyTo(copy, 0)`.
3. Sort only this part: `Array.Sort(copy, 0, prices.Length)`.
4. Work with `prices.Length`, never with `copy.Length`.
5. `Return` belongs into `finally`.

### Code
```cs
using System.Buffers;

double Median(double[] prices)
{
    int n = prices.Length;
    if (n == 0) throw new ArgumentException("no prices", nameof(prices));
    double[] copy = ArrayPool<double>.Shared.Rent(n);
    try
    {
        prices.CopyTo(copy, 0);
        Array.Sort(copy, 0, n);
        return n % 2 == 1 ? copy[n / 2] : (copy[n / 2 - 1] + copy[n / 2]) / 2;
    }
    finally
    {
        ArrayPool<double>.Shared.Return(copy);
    }
}
```
If you forget `Return`, nothing breaks. The pool only has to make new arrays, and the advantage is gone.

## Two owners of one buffer
medium | 4 | arraypool, bugs
kind: choice
part: Make less garbage

A method borrows an array from the pool, starts to write it to the network with `Task write = SendAsync(buffer);`, returns the array to the pool and then does `await write;`. In rare cases the receiver gets data of another message. Why?

```choices
- The pool sets all values to 0 on `Return` | It does so only if you ask with `clearArray: true`. And zeros would not be data of another message.
- The collector moves the array while it is sent | The collector takes care of that. It never shows up as wrong data.
+ Somebody else borrows and fills it while it is still being sent | After Return the array belongs to the pool. The write was not finished.
- Two threads may not use the pool at the same time | The shared pool is made for many threads.
```

### Question
From which moment on may somebody else write into the array? Is the sending done by then?

### Logic
1. `SendAsync` has only started when it gives you the task.
2. `Return` allows the next user to write into the array.
3. First `await write;`, then `Return`.

### Code
Such bugs are the price for doing memory by hand. They look like "use after free" in C++. A rule that helps: the method that borrows is the one that gives back, in a `finally`, after everything is awaited.
