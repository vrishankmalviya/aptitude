---
title: Span and fast code
about: Read market data without a single new object, lay out data for the processor, measure properly
minutes: 35
---
C# is often called too slow for trading. That is true for the way most C# is written, not for the language. The core of many trading systems is C# that makes no objects while the market is open. `Span<T>` is the main tool for it: a view into memory that exists already. This module shows how to read, write and lay out data this way, and how to find out whether it helped.

## A view without a copy

`Substring`, `Split` and `ToArray` copy. A `Span<T>` only remembers where something starts and how long it is. It works on arrays, on parts of arrays, and on memory from the stack.

```cs run
int[] sizes = [10, 20, 30, 40, 50];
Span<int> middle = sizes.AsSpan(1, 3);
middle[0] = 99;
Console.WriteLine(string.Join(" ", sizes));

ReadOnlySpan<char> text = "AAPL 190.50";
ReadOnlySpan<char> price = text[5..];
Console.WriteLine(price.Length);
Console.WriteLine(decimal.Parse(price) + 1);

Span<int> small = stackalloc int[4];
small.Fill(7);
Console.WriteLine(small[3]);
```
```out
10 99 30 40 50
6
191.50
7
```

- `middle` is not a copy. Writing into it changes the array.
- `ReadOnlySpan<char>` is a view into a text. All `Parse` and `TryParse` methods of .NET accept it, so no `Substring` is needed.
- `stackalloc` takes memory on the stack. It is free again when the method returns. Use it only for small sizes, up to about a kilobyte. The stack is small, and a stack that overflows ends the program.
- A range such as `[5..]` on a span is a new view, on an array it is a copy. So write `sizes.AsSpan()[1..]`, not `sizes[1..]`.

A span may point at the stack. So the compiler makes sure that it never outlives the method: a span cannot be a field of a class, cannot go into a list, and cannot be used across an `await`. For these cases there is `Memory<T>`. You store it, and call `.Span` when you work with it.

## Read messages without garbage

Compare the usual way to read a line with one that makes no objects:

```cs native varies
using System.Diagnostics;
using System.Globalization;

string line = "AAPL,190.25,100";
double sum = 0;

void Split()
{
    string[] parts = line.Split(',');
    sum += double.Parse(parts[1], CultureInfo.InvariantCulture) * int.Parse(parts[2]);
}

void Slice()
{
    ReadOnlySpan<char> rest = line;
    rest = rest[(rest.IndexOf(',') + 1)..];
    int comma = rest.IndexOf(',');
    double price = double.Parse(rest[..comma], CultureInfo.InvariantCulture);
    sum += price * int.Parse(rest[(comma + 1)..]);
}

foreach (Action read in new Action[] { Split, Slice })
{
    for (int i = 0; i < 100_000; i++) read();
    long before = GC.GetAllocatedBytesForCurrentThread();
    var watch = Stopwatch.StartNew();
    for (int i = 0; i < 1_000_000; i++) read();
    Console.WriteLine($"{read.Method.Name.Split('|')[0][^5..]}  {watch.ElapsedMilliseconds} ns  {(GC.GetAllocatedBytesForCurrentThread() - before) / 1_000_000} bytes per line");
}
```
```out 288e52
Split  293 ns  152 bytes per line
Slice  112 ns  0 bytes per line
```

One million runs that take one millisecond together take one nanosecond each, so the milliseconds can be read as nanoseconds per line. The second version is faster, but the real gain is the zero: with 500,000 lines per second, the first version gives the collector 76 MB per second to clean up.

- The pattern is always the same: find the next separator, cut off the part before it, go on with the rest.
- `IndexOf` on a span uses special instructions that look at many characters at once.
- Data from the network are bytes. `"8=FIX"u8` is a text as bytes, and numbers can be read from a `ReadOnlySpan<byte>` in the same way.
- For writing, numbers have `TryFormat(span, out int written)`.

## Data the processor likes

The processor reads memory in pieces of 64 bytes, called cache lines. If the next value stands in the same piece, it is there at once. If it has to come from main memory, that takes about 100 nanoseconds, time for hundreds of instructions.

- Arrays of structs are read in order. Objects behind references may be anywhere.
- The size of a struct depends on the order of its fields, because each field starts at a multiple of its own size:

```cs run
using System.Runtime.CompilerServices;

Console.WriteLine(Unsafe.SizeOf<Mixed>());
Console.WriteLine(Unsafe.SizeOf<Sorted>());

record struct Mixed(byte Side, double Price, byte Kind, int Quantity);
record struct Sorted(double Price, int Quantity, byte Side, byte Kind);
```
```out
24
16
```

Large fields first makes it 24 or 16 bytes for the same content.

- A struct is copied each time it is handed over. From about 32 bytes on, pass it with `in`, which hands over a reference that cannot be written. Mark structs as `readonly`. Otherwise the compiler makes safety copies.
- `ref` lets a method change the original. `ref Level l = ref levels[i];` works on the element in the array directly.
- `Vector<double>` calculates with several numbers in one instruction. Many methods of .NET do that already, for example `Sum` on an array of `int`.

## Measure like a trader

The average hides what hurts. If 99 orders take 10 microseconds and one takes 10 milliseconds, the average is 110, and nobody ever saw an order of 110 microseconds. So latency is given in **percentiles**: p50 is the value that half of all orders stay below, p99 the one that 99 of 100 stay below.

- The first calls are slow. .NET compiles a method when it is first called, and again, better, when it is called often. Trading systems send test orders through the whole path before the market opens. This is called warm-up.
- Measure in Release, without a debugger, on the kind of machine you will use.
- `Stopwatch.GetTimestamp()` and `Stopwatch.GetElapsedTime(start)` measure without making an object.
- For small pieces of code use BenchmarkDotNet. It does the warm-up, repeats, and shows how much the results vary.
- Look at how often the collector ran while you measured. A long p99.9 is often a collection.

# Practice

## Copy or view
easy | 4 | span
kind: trace
part: A view without a copy

What does this print?

```cs trace
int[] book = [1, 2, 3, 4];
int[] copy = book[1..3];
Span<int> view = book.AsSpan()[1..3];
copy[0] = 100;
Console.WriteLine(book[1]);
view[0] = 200;
Console.WriteLine(book[1]);
view.Clear();
Console.WriteLine(string.Join(" ", book));
Console.WriteLine(view.Length);
```
```out
2
200
1 0 0 4
2
```

### Question
A range on an array and a range on a span look the same. Which of the two makes a new array?

### Logic
1. `book[1..3]` is a new array. Changing it does not touch the book.
2. `view` points into the book. Writing 200 changes `book[1]`.
3. `Clear` sets the two elements it can see to 0. The view itself keeps its length.

### Code
In Python a slice of a list is a copy, a slice of a NumPy array is a view. The same trap, with the same two behaviours.

## Why the compiler says no
medium | 4 | span, async
kind: choice
part: A view without a copy

You write `async Task Send(ReadOnlySpan<byte> data) { await socket.SendAsync(...); }` and get error CS4012. What is the reason, and what do you write instead?

```choices
- Spans are too large to be passed around. Use `ref` | A span has only a reference and a length.
+ A span may point at the stack of the method. Use `ReadOnlyMemory<byte>` | After an `await` this stack is gone. The method leaves and comes back later, so what it needs must live on the heap.
- Sockets only accept strings. Convert the data to text first | They send bytes, and the conversion would cost more.
- `async` methods cannot have parameters. Use a field | They can have parameters, only not `ref`-like ones such as a span.
```

### Question
What happens to the stack of a method while it waits at an `await`?

### Logic
1. At an `await` the method returns to its caller. Its part of the stack is used by others.
2. Later it goes on, maybe on another thread.
3. `Memory<T>` can only point at arrays and other memory that stays. It may be stored.

### Code
You can use a span between two awaits in an async method, as long as it is not needed after the next `await`.

## Read a trade line
medium | 9 | parsing, span
part: Read messages without garbage

Write `TryParse(line, out trade)`. A line looks like `AAPL,190.25,-100`: symbol, price, quantity. Return `false` if the line does not have exactly three parts, if the symbol is empty, or if one of the numbers is not a number. No memory from the heap, except for the symbol of a good line.

```cs given
public readonly record struct Trade(string Symbol, decimal Price, int Quantity);
```
```cs starter
using System.Globalization;

bool TryParse(ReadOnlySpan<char> line, out Trade trade)
{
    trade = default;
    string[] parts = line.ToString().Split(',');
    trade = new Trade(parts[0], decimal.Parse(parts[1]), int.Parse(parts[2]));
    return true;
}
```
```cs tests
(TryParse("AAPL,190.25,-100", out var a), a) == (true, new Trade("AAPL", 190.25m, -100))
(TryParse("F,1,2", out var f), f) == (true, new Trade("F", 1m, 2))
TryParse("AAPL,190.25", out _) == false
TryParse("AAPL,190.25,100,5", out _) == false
TryParse("", out _) == false
TryParse(",1,2", out _) == false
TryParse("AAPL,x,100", out _) == false
TryParse("AAPL,1,1.5", out _) == false
AllocatedBy(() => TryParse("AAPL,190.25,abc", out _)) == 0
AllocatedBy(() => TryParse("AAPL,190.25,100", out _)) < 60  // only the symbol
```

### Question
After the first comma is found, what is left to do? Can the same step be repeated on the rest?

### Logic
1. `int comma = line.IndexOf(',')`. If it is 0 or less, there is no symbol: return `false`.
2. The rest is `line[(comma + 1)..]`. Find the next comma in the rest.
3. The part before it is the price, the part behind it the quantity. A third comma makes the quantity invalid by itself, because `int.TryParse` does not accept it.
4. Use `decimal.TryParse` and `int.TryParse` with `CultureInfo.InvariantCulture`. Only when all is good, make the symbol with `ToString()`.

### Code
```cs
using System.Globalization;

bool TryParse(ReadOnlySpan<char> line, out Trade trade)
{
    trade = default;
    int comma = line.IndexOf(',');
    if (comma <= 0) return false;
    ReadOnlySpan<char> symbol = line[..comma], rest = line[(comma + 1)..];
    comma = rest.IndexOf(',');
    if (comma < 0) return false;
    if (!decimal.TryParse(rest[..comma], NumberStyles.AllowDecimalPoint, CultureInfo.InvariantCulture, out decimal price)) return false;
    if (!int.TryParse(rest[(comma + 1)..], NumberStyles.AllowLeadingSign, CultureInfo.InvariantCulture, out int quantity)) return false;
    trade = new Trade(symbol.ToString(), price, quantity);
    return true;
}
```
`NumberStyles.Number`, the default for decimal, also accepts spaces and thousands separators. In a data format, allow exactly what the format allows. To save the symbol as well, look it up in a table of known symbols: `dictionary.GetAlternateLookup<ReadOnlySpan<char>>()` finds a text key by a span.

## The tag that is not there
hard | 11 | fix, parsing
kind: bug
part: Read messages without garbage

FIX is the text format that brokers and exchanges use. A message is a row of `tag=value` fields, each closed by a separator (here `|`): `35=D|55=AAPL|44=190.5|`. `Find` returns the value of a tag, or an empty span. For `5=` it returns `AAPL`, although the message has no tag 5. Click the wrong line, then fix it.

```cs buggy
ReadOnlySpan<char> Find(ReadOnlySpan<char> message, ReadOnlySpan<char> tag)
{
    int at = message.IndexOf(tag); //!bug
    if (at < 0) return default;
    ReadOnlySpan<char> value = message[(at + tag.Length)..];
    int end = value.IndexOf('|');
    return end < 0 ? value : value[..end];
}
```
```cs tests
string m = "35=D|55=AAPL|44=190.5|58=see 11=7|11=A17|";
Find(m, "35=").ToString() == "D"
Find(m, "55=").ToString() == "AAPL"
Find(m, "5=").ToString() == ""  // the end of 35= and of 55=
Find(m, "4=").ToString() == ""
Find(m, "11=").ToString() == "A17"  // field 58 has a text with 11= in it
Find("8=X", "8=").ToString() == "X"
Find("8=X|9=Y", "7=").ToString() == ""  // the last field has no separator
Find("", "8=").ToString() == ""
AllocatedBy(() => Find(m, "11=")) == 0
```

### Question
Where in the message may a tag start? How do you make sure that you only look there?

### Logic
1. A tag stands at the beginning of a field: at the start of the message or right behind a separator.
2. Go from field to field. Does this field start with the tag? If so, the value is the rest of the field.
3. If not, jump behind the next separator and look again. Without another separator, there is nothing left.

### Code
```cs
ReadOnlySpan<char> Find(ReadOnlySpan<char> message, ReadOnlySpan<char> tag)
{
    while (!message.IsEmpty)
    {
        int end = message.IndexOf('|');
        ReadOnlySpan<char> field = end < 0 ? message : message[..end];
        if (field.StartsWith(tag)) return field[tag.Length..];
        if (end < 0) break;
        message = message[(end + 1)..];
    }
    return default;
}
```
In real FIX the separator is the character with the number 1, and the last field, tag 10, holds a checksum. If you need many fields, go through the message once and handle each field, instead of searching from the start each time.

## Which struct is smaller
easy | 4 | layout, padding
kind: trace
part: Data the processor likes

What does this print?

```cs trace
using System.Runtime.CompilerServices;

Console.WriteLine(Unsafe.SizeOf<A>());
Console.WriteLine(Unsafe.SizeOf<B>());
Console.WriteLine(Unsafe.SizeOf<C>());

record struct A(int Quantity, int Venue);
record struct B(byte Side, int Quantity);
record struct C(byte Side, long Id, byte Kind);
```
```out
8
8
24
```

### Question
An `int` (4 bytes) must start at a multiple of 4, a `long` (8 bytes) at a multiple of 8. Where are the gaps?

### Logic
1. A: 4 + 4 bytes, no gap.
2. B: 1 byte, a gap of 3, then 4 bytes. Together 8.
3. C: 1 byte, a gap of 7, 8 bytes, 1 byte. The size must be a multiple of the largest field, so another gap of 7 at the end. Together 24.

### Code
Sorted by size, C would be 8 + 1 + 1 + 6 = 16 bytes, a third less. For classes, .NET sorts the fields by itself. For structs it keeps your order.

## Update in place
medium | 8 | ref, dictionary
part: Data the processor likes

`Add` adds a quantity to the position of a symbol. The version below looks the symbol up twice, once to read and once to write. Write it with **one** lookup. The method `CollectionsMarshal.GetValueRefOrAddDefault(dictionary, key, out bool existed)` returns a `ref` to the value inside the dictionary. A missing key is added first, with the default value.

```cs given
public class Key(string name) : IEquatable<Key>
{
    public static int Lookups;
    public string Name { get; } = name;
    public bool Equals(Key? other) => other is not null && Name == other.Name;
    public override bool Equals(object? o) => Equals(o as Key);
    public override int GetHashCode() { Lookups++; return Name.Length; }
}
public struct Position { public int Quantity; public int Trades; }
```
```cs starter
using System.Runtime.InteropServices;

void Add(Dictionary<Key, Position> positions, Key key, int quantity)
{
    positions.TryGetValue(key, out Position p);
    p.Quantity += quantity;
    p.Trades++;
    positions[key] = p;
}
```
```cs tests
var d = new Dictionary<Key, Position>();
Key aapl = new("AAPL"), f = new("F");
Add(d, aapl, 100); Add(d, aapl, -30); Add(d, f, 5);
(d[aapl].Quantity, d[aapl].Trades) == (70, 2)
(d[f].Quantity, d[f].Trades) == (5, 1)
Key.Lookups = 0;
Add(d, aapl, 1);
Key.Lookups == 1
```

### Question
If you have a reference to the value inside the dictionary, do you still have to write it back?

### Logic
1. `ref Position p = ref CollectionsMarshal.GetValueRefOrAddDefault(positions, key, out _);`.
2. Both `ref` are needed. With only `Position p = ...` you get a copy.
3. Change `p.Quantity` and `p.Trades`. This writes straight into the dictionary.

### Code
```cs
using System.Runtime.InteropServices;

void Add(Dictionary<Key, Position> positions, Key key, int quantity)
{
    ref Position p = ref CollectionsMarshal.GetValueRefOrAddDefault(positions, key, out _);
    p.Quantity += quantity;
    p.Trades++;
}
```
While you hold such a reference, do not add anything to the dictionary. It could move to a larger array, and your reference would point at the old one. This is for hot code only. Everywhere else the starter is fine.

## Several numbers at once
hard | 11 | vector, simd
part: Data the processor likes

Write `Dot(a, b)`: the sum of `a[i] * b[i]`. This is the value of a portfolio, and the core of every matrix multiplication. Use `Vector<double>`, which holds `Vector<double>.Count` numbers, 2, 4 or 8 depending on the processor. Take care of the elements that are left at the end. Different lengths are an `ArgumentException`.

```cs starter
using System.Numerics;

double Dot(ReadOnlySpan<double> a, ReadOnlySpan<double> b)
{
    double sum = 0;
    int i = 0, width = Vector<double>.Count;
    return sum;
}
```
```cs tests
Dot([1, 2, 3], [4, 5, 6]) == 32
Dot([], []) == 0
Dot([2], [3]) == 6
double[] x = Enumerable.Range(1, 17).Select(i => (double)i).ToArray();
Dot(x, x) == 1785  // 17 is not a multiple of any width
Dot(x.AsSpan(0, 16), x.AsSpan(1, 16)) == 1632
Throws<ArgumentException>(() => Dot([1], [1, 2]))
AllocatedBy(() => Dot(x, x)) == 0
```

### Question
How far can the fast loop go without reading behind the end? What does it leave over?

### Logic
1. Check the lengths.
2. `Vector<double> total = Vector<double>.Zero;`
3. As long as `i <= a.Length - width`: make a vector from each span with `new Vector<double>(a[i..])`, multiply them, add to `total`, move on by `width`.
4. `Vector.Sum(total)` adds up the parts.
5. A normal loop for the rest.

### Code
```cs
using System.Numerics;

double Dot(ReadOnlySpan<double> a, ReadOnlySpan<double> b)
{
    if (a.Length != b.Length) throw new ArgumentException("different lengths");
    int i = 0, width = Vector<double>.Count;
    Vector<double> total = Vector<double>.Zero;
    for (; i <= a.Length - width; i += width)
        total += new Vector<double>(a[i..]) * new Vector<double>(b[i..]);
    double sum = Vector.Sum(total);
    for (; i < a.Length; i++) sum += a[i] * b[i];
    return sum;
}
```
The numbers are added in another order than in a simple loop, so the last digits of a `double` result can differ. In real code, `TensorPrimitives.Dot` from the package System.Numerics.Tensors does this for you.

## The value 99 of 100 stay below
medium | 8 | percentile, latency
part: Measure like a trader

Write `Percentile(times, p)` with the rule of the nearest rank: sort the times, take the one at position `p / 100 * n`, rounded **up**, counted from 1. For `p = 0` it is the smallest. The array of the caller must not change. An empty array is an `ArgumentException`.

```cs starter
long Percentile(long[] times, double p)
{
    Array.Sort(times);
    return times[(int)(p / 100 * times.Length)];
}
```
```cs tests
long[] t = [50, 10, 40, 20, 30];
Percentile(t, 50) == 30L
Percentile(t, 100) == 50L
Percentile(t, 0) == 10L
Percentile(t, 20) == 10L
Percentile(t, 21) == 20L
t == [50L, 10L, 40L, 20L, 30L]  // unchanged
long[] slow = [.. Enumerable.Repeat(10L, 99), 10_000L];
Percentile(slow, 50) == 10L
Percentile(slow, 99) == 10L
Percentile(slow, 99.9) == 10_000L
Throws<ArgumentException>(() => Percentile([], 50))
```

### Question
With 5 values and p = 100, which index does the starter use? And which one is right?

### Logic
1. Check for empty, and copy the array before you sort.
2. The rank is `Math.Ceiling(p / 100 * n)`, at least 1.
3. The index is the rank minus 1.

### Code
```cs
long Percentile(long[] times, double p)
{
    if (times.Length == 0) throw new ArgumentException("no times", nameof(times));
    long[] sorted = [.. times];
    Array.Sort(sorted);
    int rank = Math.Max(1, (int)Math.Ceiling(p * sorted.Length / 100));
    return sorted[rank - 1];
}
```
`p * n / 100` rounds less often than `p / 100 * n`: 7 / 100 * 100 gives 7.000000000000001 with doubles, and rounding that up would be one rank too far. Never average percentiles of several servers. Put the times together, or their counts per range (a histogram), and calculate again.

## The slow first order
medium | 4 | jit, warm-up
kind: choice
part: Measure like a trader

Every morning the first order takes 40 milliseconds, all others about 50 microseconds. The collector did not run. What is the most likely reason, and what helps?

```choices
- The network card sleeps at night. Buy a faster one for it | It would wake up with the first market data, long before the first order.
- The exchange is slow at the opening. Send later | Then the following orders would be slow, too.
+ Code is compiled at its first call. Send test orders before | A warm-up runs the whole path. Compiling ahead of time helps as well.
- The first order is measured wrong. Leave it out | It is the order that matters most, and the time is real.
```

### Question
What is different about the very first time a method runs in .NET?

### Logic
1. A C# program contains neutral code (IL). The JIT compiler turns a method into machine code when it is first called.
2. The first order runs through hundreds of methods that were never called before.
3. Run through them with orders that are stopped at the last step, and do it often enough for the second, better compilation.

### Code
Setting `ReadyToRun` in the project compiles ahead and saves most of this time. Native AOT needs no JIT at all, but some libraries do not work with it. Test orders must never reach the real exchange, so stop them with a check of their own at the last step.
