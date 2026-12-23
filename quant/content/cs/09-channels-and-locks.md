---
title: Threads, locks and channels
about: Share data between threads without losing any, and pass work along in a safe line
minutes: 35
---
A trading service does many things at the same time: prices come in, orders go out, a screen asks for positions. As soon as two threads touch the same data, results can be wrong without any error, and only sometimes. This module shows how that happens, the three ways to protect data, and channels, which are the best way to avoid sharing at all.

| Word | In plain words |
|---|---|
| race | Two threads use the same data, and the result depends on who is faster |
| atomic | Cannot be interrupted in the middle by another thread |
| lock | A door for one thread at a time |
| deadlock | Two threads wait for each other and never go on |
| channel | A line between producers and consumers: put in at one end, take out at the other |

## Two threads, one number

`count++` looks like one step. It is three: read the number, add one, write it back. If a second thread reads between these steps, one of the two additions is lost.

```cs native
int plain = 0, atomic = 0;

void Work()
{
    for (int i = 0; i < 1_000_000; i++)
    {
        plain++;
        Interlocked.Increment(ref atomic);
    }
}

var threads = new Thread[4];
for (int t = 0; t < 4; t++) { threads[t] = new Thread(Work); threads[t].Start(); }
foreach (Thread t in threads) t.Join();

Console.WriteLine($"plain  {plain:N0}");
Console.WriteLine($"atomic {atomic:N0}");
```
```out ac590e
plain  3,765,979
atomic 4,000,000
```

- Four threads added one million each. The plain counter lost a large part of it. Run it again, and it loses another number.
- `Interlocked.Increment` does the three steps as one. `Interlocked` can also add, exchange, and exchange only if the old value is what you expect (`CompareExchange`). It works for one single number.
- `ref` hands over the variable itself, not a copy of its value.

Tests on your own computer often do not find such a bug, because the threads happen not to meet. It shows up in production, on a machine with more cores.

## Locks

When several values belong together, protect them with a `lock`:

```cs run
var p = new Position();
p.Trade(100, 10m);
p.Trade(-40, 12m);
Console.WriteLine(p.Snapshot());

class Position
{
    private readonly Lock gate = new();
    private int quantity;
    private decimal cash;

    public void Trade(int q, decimal price)
    {
        lock (gate)
        {
            quantity += q;
            cash -= q * price;
        }
    }

    public (int quantity, decimal cash) Snapshot()
    {
        lock (gate) return (quantity, cash);
    }
}
```
```out
(60, -520)
```

- Only one thread at a time can be inside a `lock` with the same object. The others wait at the door.
- **Reading needs the lock too.** Without it, a reader could see the new quantity with the old cash.
- `Lock` is a type made for this purpose. In code from before .NET 9 you will see `private readonly object gate = new();`, which works the same way.
- The lock object is private. If others can lock it as well, you cannot know who holds the door.
- Keep it short: no file, no network, no calls to code you do not know. `await` inside a `lock` does not even compile. If you must wait inside, use `SemaphoreSlim` with one ticket.

Two locks at the same time are dangerous. If one thread takes A and then B, and another one takes B and then A, both can end up waiting for ever. Take several locks always in the same order.

## Collections for many threads

A normal `Dictionary` can break inside if two threads write to it. `ConcurrentDictionary` has its own locks:

```cs run
using System.Collections.Concurrent;

var volume = new ConcurrentDictionary<string, int>();
volume.AddOrUpdate("AAPL", 100, (symbol, old) => old + 100);
volume.AddOrUpdate("AAPL", 50, (symbol, old) => old + 50);
Console.WriteLine(volume["AAPL"]);
Console.WriteLine(volume.TryAdd("AAPL", 1));
Console.WriteLine(volume.GetOrAdd("MSFT", symbol => 7));
```
```out
150
False
7
```

Each single call is safe. Two calls in a row are not:

```cs
if (!volume.ContainsKey("AAPL")) volume["AAPL"] = 100;   // another thread can come in between
```

Use the methods that do both in one step: `TryAdd`, `GetOrAdd`, `AddOrUpdate`. The lambda you give them may run more than once, so it should only calculate and not send or count anything.

## Channels: do not share, pass on

The safest data is data that only one thread touches. A channel makes this easy: many producers put messages in, one consumer takes them out and owns the state.

```cs run
using System.Threading.Channels;

var channel = Channel.CreateBounded<int>(2);

async Task Produce()
{
    for (int i = 1; i <= 4; i++) await channel.Writer.WriteAsync(i * 100);
    channel.Writer.Complete();
}

async Task<int> Consume()
{
    int position = 0;
    await foreach (int quantity in channel.Reader.ReadAllAsync()) position += quantity;
    return position;
}

Task producer = Produce();
Console.WriteLine(await Consume());
await producer;
```
```out
1000
```

- `CreateBounded(2)` holds at most two messages. If it is full, `WriteAsync` waits until there is room. A slow consumer slows down the producer, and the memory does not fill up. This is called **back pressure**.
- `Complete()` says that nothing more will come. Without it, `ReadAllAsync` waits for ever.
- `position` needs no lock, because only one consumer touches it.

`CreateUnbounded` never makes the writer wait. If the consumer is slower for an hour, all messages of this hour pile up in memory. For prices, where only the newest counts, a full channel may drop the old ones:

```cs run
using System.Threading.Channels;

var options = new BoundedChannelOptions(2) { FullMode = BoundedChannelFullMode.DropOldest };
var prices = Channel.CreateBounded<decimal>(options);
foreach (decimal p in new[] { 1m, 2m, 3m, 4m }) prices.Writer.TryWrite(p);
prices.Writer.Complete();
await foreach (decimal p in prices.Reader.ReadAllAsync()) Console.Write($"{p} ");
```
```out
3 4
```

Never do this with orders or fills.

# Practice

## Lose an update by hand
easy | 5 | race
kind: interleave
part: Two threads, one number

Two threads run `filled += 100` on the same variable. `filled` starts at 0 and should be 200 at the end. Run the steps in an order that loses one of the two fills.

```threads
shared filled = 0
shared a = 0
shared b = 0
goal Find an order after which filled is not 200.
thread A
a = filled | read filled
a = a + 100 | add 100
filled = a | write it back
thread B
b = filled | read filled
b = b + 100 | add 100
filled = b | write it back
broken when filled !== 200
```

### Question
Each thread works with the number it has read. When is this number out of date?

### Logic
Let A read 0. Then let B read 0 as well, before A has written. Both add 100 to 0, and both write 100. The second write wins, and one fill is gone.

If one thread finishes all three steps before the other one starts, the result is right. So the three steps must not be interrupted.

### Code
```cs
int filled = 0;
Interlocked.Add(ref filled, 100);
Interlocked.Add(ref filled, 100);
Console.WriteLine(filled);
```
`Interlocked.Add` does read, add and write as one step.

## Safe for many threads or not
medium | 5 | interlocked, race
kind: match
part: Two threads, one number
labels: safe | race

Many threads run each of these lines on the same variables. Which lines are safe?

```pairs
Interlocked.Add(ref volume, q); => safe | Read, add and write are one step.
volume += q; => race | Three steps, and another thread can come in between.
Interlocked.Increment(ref buys); Interlocked.Increment(ref total); => race | Each line is safe, but a reader can see the new buys with the old total.
if (left > 0) Interlocked.Decrement(ref left); => race | Two threads can both see 1 and both take it. Then left is -1.
long id = Interlocked.Increment(ref lastId); => safe | Every thread gets a number of its own, because the new value comes back from the same step.
Interlocked.Increment(ref lastId); long id = lastId; => race | Between the two lines another thread can raise the number, and two threads get the same id.
```

### Question
Look at each line and ask: how many separate steps touch the shared data? What if another thread runs between two of them?

### Logic
1. One call of `Interlocked` is one step. It is safe alone.
2. As soon as there are two steps, a check and an action or two values, something can come in between.
3. Use the value that `Interlocked` returns. Do not read the variable again.

### Code
To take one of a limited number safely, take first and look at the result:

```cs
int left = 1;
bool Take()
{
    if (Interlocked.Decrement(ref left) >= 0) return true;
    Interlocked.Increment(ref left);
    return false;
}
Console.WriteLine($"{Take()} {Take()} {left}");
```

## Which protection
easy | 4 | locks, design
kind: match
part: Collections for many threads
labels: Interlocked | lock | ConcurrentDictionary | Channel

What fits best?

```pairs
A counter of received messages => Interlocked | One number, one step.
Quantity, cash and average price of a position, which must fit together => lock | Several values that change as one.
The last price per symbol, written by five threads and read by many => ConcurrentDictionary | Independent keys, each call is one step.
Orders from many screens that one thread sends to the exchange, one after the other => Channel | Many producers, one consumer that owns the connection.
Remember for each order number whether it was seen => ConcurrentDictionary | TryAdd asks and marks in one step.
Fills that must be written to a slow database without holding up the trading thread => Channel | The writer takes them out at its own speed.
```

### Question
Is it one number, several values that belong together, many independent keys, or work that is passed on?

### Logic
1. One number: `Interlocked`.
2. Several values together: `lock`.
3. Independent keys: a concurrent collection.
4. Hand over and forget: a channel.

### Code
If you are not sure, start with a `lock`. It is the easiest to get right, and an uncontested lock costs only about 20 nanoseconds.

## Safe top of book
medium | 9 | lock, snapshot
part: Locks
uses: lock

One thread updates the best bid and ask, others read them. Make the class safe: `Update` sets both values, but only if `bid < ask`, otherwise it returns `false` and changes nothing. `Read` returns both values from the same update. `Updates` counts the accepted updates.

```cs starter
public class TopOfBook
{
    private decimal bid, ask;

    public int Updates { get; private set; }

    public bool Update(decimal newBid, decimal newAsk)
    {
        bid = newBid;
        ask = newAsk;
        return true;
    }

    public (decimal bid, decimal ask) Read() => (bid, ask);
}
```
```cs tests
var top = new TopOfBook();
top.Update(10m, 10.2m) == true
top.Read() == (10m, 10.2m)
top.Update(10.3m, 10.3m) == false
top.Read() == (10m, 10.2m)  // unchanged
top.Update(9m, 11m);
top.Updates == 2
```

### Question
What could a reader see if it comes between the two assignments? Which of the methods touch the shared values?

### Logic
1. Make one private lock object.
2. In `Update`, compare first. This needs only the parameters. Then change all three values inside the lock.
3. `Read` takes the same lock and returns a copy of both values.
4. `Updates` is read from outside, too. Keep the number in a field and read it under the lock.

### Code
```cs
public class TopOfBook
{
    private readonly Lock gate = new();
    private decimal bid, ask;
    private int updates;

    public int Updates { get { lock (gate) return updates; } }

    public bool Update(decimal newBid, decimal newAsk)
    {
        if (newBid >= newAsk) return false;
        lock (gate)
        {
            bid = newBid;
            ask = newAsk;
            updates++;
        }
        return true;
    }

    public (decimal bid, decimal ask) Read()
    {
        lock (gate) return (bid, ask);
    }
}
```
A `decimal` has 16 bytes and is written in more than one step. Without the lock, a reader could even see half of the old and half of the new number. The checks here run on one thread and cannot show this. Reading the code is the only reliable test for a race.

## Two locks, two directions
medium | 6 | deadlock
kind: interleave
part: Locks

Thread A moves a position from book 1 to book 2, thread B from book 2 to book 1. Each takes the lock of its source first, then the one of its target. Find the order in which both wait for ever.

```threads
shared one = ''
shared two = ''
goal Find an order in which both threads wait for ever.
thread A
[one === ''] one = 'A' | lock (book1)
[two === ''] two = 'A' | lock (book2)
one = ''; two = '' | move, then leave both locks
thread B
[two === ''] two = 'B' | lock (book2)
[one === ''] one = 'B' | lock (book1)
one = ''; two = '' | move, then leave both locks
broken when deadlock
```

### Question
Each thread can only go on when the second lock is free. When does each hold what the other one wants?

### Logic
Let each thread take its **first** lock. A holds book 1 and wants book 2. B holds book 2 and wants book 1. Nobody can go on, and nobody gives anything back.

If both take the locks in the same order, for example by the number of the book, the second thread waits at the first lock and holds nothing. No circle is possible.

### Code
```cs
void Move(Book from, Book to, int quantity)
{
    Book first = from.Id < to.Id ? from : to, second = from.Id < to.Id ? to : from;
    lock (first.Gate)
        lock (second.Gate)
        {
            from.Quantity -= quantity;
            to.Quantity += quantity;
        }
}

class Book(int id) { public int Id => id; public Lock Gate { get; } = new(); public int Quantity; }
```
One lock for all books is slower and much simpler. Take it until you can measure that it is too slow.

## The order that was sent twice
medium | 6 | check then act
kind: bug
part: Collections for many threads
uses: TryAdd

`Handler` must send each order number only once. The dictionary is made for many threads, and still an order is sent twice from time to time, when the same message arrives on two connections at the same moment. Asking and marking must be one step. Click the wrong line, then fix it.

```cs buggy
using System.Collections.Concurrent;

public class Handler
{
    private readonly ConcurrentDictionary<long, bool> seen = new();
    public List<long> Sent { get; } = [];

    public bool Handle(long orderId)
    {
        if (seen.ContainsKey(orderId)) return false; //!bug
        seen[orderId] = true;
        lock (Sent) Sent.Add(orderId);
        return true;
    }
}
```
```cs tests
var h = new Handler();
h.Handle(1) == true
h.Handle(1) == false
h.Handle(2) == true
h.Sent == [1L, 2L]
```

### Question
Two threads arrive with the same number. What can happen between the line that asks and the line that writes?

### Logic
1. Both ask, both get "not seen", both go on.
2. `TryAdd` writes the key and returns `true` only for the one thread that was first. It replaces both lines.

### Code
```cs
using System.Collections.Concurrent;

public class Handler
{
    private readonly ConcurrentDictionary<long, bool> seen = new();
    public List<long> Sent { get; } = [];

    public bool Handle(long orderId)
    {
        if (!seen.TryAdd(orderId, true)) return false;
        lock (Sent) Sent.Add(orderId);
        return true;
    }
}
```
This pattern has the name "check then act". A collection that is safe for threads does not make your sequence of calls safe.

## What is left in the channel
easy | 4 | channels
kind: trace
part: Channels: do not share, pass on

What does this print?

```cs trace
using System.Threading.Channels;

var c = Channel.CreateBounded<string>(2);
Console.WriteLine(c.Writer.TryWrite("a"));
Console.WriteLine(c.Writer.TryWrite("b"));
Console.WriteLine(c.Writer.TryWrite("c"));
Console.WriteLine(await c.Reader.ReadAsync());
Console.WriteLine(c.Writer.TryWrite("d"));
```
```out
True
True
False
a
True
```

### Question
How many messages fit into the channel? What does `TryWrite` do if there is no room?

### Logic
1. Two fit. The third `TryWrite` returns false, and "c" is not stored.
2. Reading takes the oldest, "a". Now there is room for one.
3. "d" fits.

### Code
`TryWrite` never waits, `await WriteAsync` waits for room. If you ignore the `false` of `TryWrite`, you lose messages without noticing.

## The consumer that never ends
easy | 5 | channels
kind: bug
part: Channels: do not share, pass on

`CountAll` sends all numbers through a channel and counts them on the other side. It never returns. In the bug below, one line stands in the wrong place or is missing something. Click the line that should end the writing, then fix it.

```cs buggy
using System.Threading.Channels;

async Task<int> CountAll(int[] numbers)
{
    var channel = Channel.CreateBounded<int>(3);
    async Task Write()
    {
        foreach (int n in numbers) await channel.Writer.WriteAsync(n);
        await channel.Writer.WaitToWriteAsync(); //!bug
    }
    Task writer = Write();
    int count = 0;
    await foreach (int n in channel.Reader.ReadAllAsync()) count++;
    await writer;
    return count;
}
```
```cs tests
var limit = TimeSpan.FromMilliseconds(300);
await CountAll([1, 2, 3, 4, 5]).WaitAsync(limit) == 5
await CountAll([]).WaitAsync(limit) == 0
```

### Question
How does the reader know that no more messages will come?

### Logic
1. `ReadAllAsync` ends only when the channel is marked as complete and empty.
2. `WaitToWriteAsync` only asks whether there is room.
3. After the last message, call `channel.Writer.Complete()`.

### Code
```cs
using System.Threading.Channels;

async Task<int> CountAll(int[] numbers)
{
    var channel = Channel.CreateBounded<int>(3);
    async Task Write()
    {
        foreach (int n in numbers) await channel.Writer.WriteAsync(n);
        channel.Writer.Complete();
    }
    Task writer = Write();
    int count = 0;
    await foreach (int n in channel.Reader.ReadAllAsync()) count++;
    await writer;
    return count;
}
```
If the writer can fail, put `Complete` into a `finally`, or hand over the error with `Complete(exception)`. Then the reader gets the exception and does not wait for ever.

## Many feeds, one line
hard | 11 | channels, whenall
part: Channels: do not share, pass on

Write `Merge(feeds)`. Each feed is an `IAsyncEnumerable<int>`, a stream of numbers over time. Read all feeds at the same time and return the sum of all numbers. The sum must be a plain variable that only one consumer touches, so send the numbers through one channel. If a feed fails with an exception, the caller must get this exception.

```cs starter
using System.Threading.Channels;

async Task<long> Merge(IAsyncEnumerable<int>[] feeds)
{
    var channel = Channel.CreateBounded<int>(10);
    long sum = 0;
    return sum;
}
```
```cs tests
int open = 0, most = 0;
async IAsyncEnumerable<int> Feed(int n, bool fails = false) { open++; most = Math.Max(most, open); for (int i = 1; i <= n; i++) { if (n < 30) await Task.Delay(1); yield return i; } open--; if (fails) throw new InvalidOperationException("feed lost"); }
var limit = TimeSpan.FromMilliseconds(1500);
await Merge([Feed(3), Feed(20), Feed(1)]).WaitAsync(limit) == 217L
most == 3  // all feeds are read at the same time
await Merge([]).WaitAsync(limit) == 0L
await Merge([Feed(50)]).WaitAsync(limit) == 1275L  // faster than the channel can take it
await ThrowsAsync<InvalidOperationException>(() => Merge([Feed(2), Feed(2, true)]).WaitAsync(limit))
```

### Question
Who may call `Complete`: each feed when it is done, or somebody who knows that all are done?

### Logic
1. A small async method pumps one feed into the channel: `await foreach (var x in feed) await channel.Writer.WriteAsync(x);`.
2. Start one pump per feed and combine them with `Task.WhenAll`.
3. When all are done, complete the channel. This needs a method of its own that waits for the pumps and then calls `Complete`, also after an error. `Complete(e)` hands the exception to the reader.
4. The consumer adds up in the meantime.

### Code
```cs
using System.Threading.Channels;

async Task<long> Merge(IAsyncEnumerable<int>[] feeds)
{
    var channel = Channel.CreateBounded<int>(10);

    async Task Pump(IAsyncEnumerable<int> feed)
    {
        await foreach (int x in feed) await channel.Writer.WriteAsync(x);
    }

    async Task PumpAll()
    {
        try
        {
            await Task.WhenAll(feeds.Select(Pump));
            channel.Writer.Complete();
        }
        catch (Exception e)
        {
            channel.Writer.Complete(e);
        }
    }

    Task pumps = PumpAll();
    long sum = 0;
    await foreach (int x in channel.Reader.ReadAllAsync()) sum += x;
    await pumps;
    return sum;
}
```
If the first feed that ends completed the channel, the others would fail when they write. "Who closes the line" is the question to ask in every design with a channel.

## Only the newest price
hard | 11 | conflation, lock
part: Locks

A screen draws ten times per second, but prices come 5,000 times per second. Write `Conflator`. `Set(symbol, price)` stores the newest price of a symbol. `Drain()` returns all symbols that changed since the last `Drain`, with their newest price, in the order in which they first changed, and starts again. Setting the price a symbol already had at the last `Drain` or `Set` is no change.

Both methods are called from different threads.

```cs starter
public class Conflator
{
    public void Set(string symbol, decimal price)
    {
    }

    public List<(string symbol, decimal price)> Drain()
    {
        return [];
    }
}
```
```cs tests
var c = new Conflator();
c.Set("AAPL", 1m); c.Set("MSFT", 5m); c.Set("AAPL", 2m); c.Set("AAPL", 3m);
c.Drain() == [("AAPL", 3m), ("MSFT", 5m)]
c.Drain() == []  // nothing new
c.Set("MSFT", 5m);
c.Drain() == []  // the same price as before
c.Set("MSFT", 6m); c.Set("AAPL", 4m); c.Set("MSFT", 7m);
c.Drain() == [("MSFT", 7m), ("AAPL", 4m)]
```

### Question
You need two things: the newest price of every symbol ever seen, and the list of symbols that wait to be drawn. When does a symbol go into the list, and how do you avoid putting it in twice?

### Logic
1. `Dictionary<string, decimal> last` holds the newest prices and is never emptied.
2. `List<string> changed` holds the waiting symbols in order, and a `HashSet<string>` says quickly whether one is in it.
3. `Set`: if the price is the known one, return. Otherwise store it, and if the symbol is not waiting yet, add it.
4. `Drain`: build the result from `changed` and `last`, then empty the list and the set.
5. One lock around both methods.

### Code
```cs
public class Conflator
{
    private readonly Lock gate = new();
    private readonly Dictionary<string, decimal> last = new();
    private readonly HashSet<string> waiting = new();
    private readonly List<string> changed = new();

    public void Set(string symbol, decimal price)
    {
        lock (gate)
        {
            if (last.TryGetValue(symbol, out decimal old) && old == price) return;
            last[symbol] = price;
            if (waiting.Add(symbol)) changed.Add(symbol);
        }
    }

    public List<(string symbol, decimal price)> Drain()
    {
        lock (gate)
        {
            var result = new List<(string symbol, decimal price)>(changed.Count);
            foreach (string s in changed) result.Add((s, last[s]));
            changed.Clear();
            waiting.Clear();
            return result;
        }
    }
}
```
This is called conflation. The memory stays small, no matter how slow the screen is, and the screen always shows the newest state. It is right for prices and wrong for trades.
