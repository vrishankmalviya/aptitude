---
title: Async and await
about: Wait for many things at once without blocking, with time limits, stopping, and no lost errors
minutes: 35
---
A trading service waits most of its life: for the database, for the exchange, for the next price. If each wait blocks a thread, a hundred waits need a hundred threads. With `async` and `await` a waiting method gives its thread back, and one thread can serve thousands of waits. This module shows how it works, how to do several things at once, and the four mistakes that everybody makes at first.

| Word | In plain words |
|---|---|
| thread | A worker of the operating system that runs your code line by line. Each one reserves about a megabyte for its stack |
| `Task` | A piece of work that will be finished later. `Task<int>` will bring an `int` |
| `await` | "Go on with something else, and come back here when the task is done" |
| thread pool | A group of threads that .NET keeps ready and shares between all tasks |

## Waiting without blocking

```cs run
async Task<decimal> LoadPrice(string symbol)
{
    Console.WriteLine($"asking for {symbol}");
    await Task.Delay(20);
    Console.WriteLine($"got {symbol}");
    return 190.5m;
}

Task<decimal> task = LoadPrice("AAPL");
Console.WriteLine("free to do other things");
decimal price = await task;
Console.WriteLine(price);
```
```out
asking for AAPL
free to do other things
got AAPL
190.5
```

- `Task.Delay` stands for any wait: a query, a web request, a file.
- A method with `await` inside is marked `async` and returns a `Task`, or a `Task<T>` if it has a result. You write `return 190.5m`, and the compiler wraps it.
- Calling it starts it. It runs like any other method up to the first `await` that really has to wait. Then the caller goes on. That is why "asking for" comes before "free".
- `await task` gets the result out of the task. If the work failed, the exception comes out here.

This is not the same as a second thread. While the delay runs, **no** thread is busy with it.

## Several at once

If two loads do not need each other, start both and then wait for both:

```cs run varies
using System.Diagnostics;

async Task<int> Load(int ms) { await Task.Delay(ms); return ms; }

var watch = Stopwatch.StartNew();
int one = await Load(100);
int two = await Load(100);
Console.WriteLine($"one after the other: about {watch.ElapsedMilliseconds / 100 * 100} ms");

watch.Restart();
int[] both = await Task.WhenAll(Load(100), Load(100));
Console.WriteLine($"at once: about {watch.ElapsedMilliseconds / 100 * 100} ms, {both.Sum()}");
```
```out 7b31ab
one after the other: about 200 ms
at once: about 100 ms, 200
```

- `Task.WhenAll` finishes when all tasks are finished. The results come in the order of the tasks you gave it, not in the order in which they finished.
- `await` directly behind the call means one after the other. This is the most common reason for slow async code.

A wait without a limit is a risk of its own. `WaitAsync` gives up after a while:

```cs run
async Task<decimal> SlowPrice() { await Task.Delay(500); return 1m; }

try
{
    Console.WriteLine(await SlowPrice().WaitAsync(TimeSpan.FromMilliseconds(20)));
}
catch (TimeoutException)
{
    Console.WriteLine("too slow, using the last known price");
}
```
```out
too slow, using the last known price
```

The slow method itself goes on in the background. It only has nobody who waits for it any more. To really stop it, you need the next part.

## Stopping work

Nobody can stop a method from outside. You ask, and the method has to listen. The question travels in a `CancellationToken`:

```cs run
async Task Poll(CancellationToken stop)
{
    for (int i = 1; ; i++)
    {
        stop.ThrowIfCancellationRequested();
        Console.WriteLine($"poll {i}");
        if (i == 2) return;
        await Task.Delay(5, stop);
    }
}

using var source = new CancellationTokenSource();
await Poll(source.Token);

source.Cancel();
try
{
    await Poll(source.Token);
}
catch (OperationCanceledException)
{
    Console.WriteLine("stopped");
}
```
```out
poll 1
poll 2
stopped
```

- The one who may stop the work owns the `CancellationTokenSource`. The one who works gets only the token.
- Hand the token on to everything you await. Then a long wait ends at once, too.
- Being stopped arrives as an `OperationCanceledException`. It is not an error. Do not log it as one.
- `new CancellationTokenSource(TimeSpan.FromSeconds(5))` cancels by itself after 5 seconds.

## Four classic mistakes

**1. Blocking on a task.** `task.Result` and `task.Wait()` hold the thread until the task is done. In a service under load, all threads of the pool end up waiting for work that needs a thread of the pool, and the service stands still. In a desktop program it can freeze the window for good. Use `await` all the way up. `Main` may be async, too.

**2. A forgotten await.** The work starts, and nobody looks at the result:

```cs run
async Task Save(int id)
{
    await Task.Delay(1);
    throw new InvalidOperationException($"trade {id} not saved");
}

async Task Bad() { Save(1); await Task.Delay(20); Console.WriteLine("all saved"); }

await Bad();
```
```out
line 7: warning: Because this call is not awaited, execution of the current method continues before the call is completed. Consider applying the 'await' operator to the result of the call. (CS4014)
all saved
```

The error is gone. Only the compiler warned. Treat this warning, CS4014, as an error in your projects.

**3. `async void`.** Nobody can wait for such a method, and an exception in it ends the whole program. Always return a `Task`. The only exception are event handlers of a user interface.

**4. Lost errors in WhenAll.** If three tasks fail, `await Task.WhenAll(...)` throws only the first exception. The others are in the tasks. Look at each task if you need to know all.

# Practice

## What comes first
easy | 5 | async, order
kind: trace
part: Waiting without blocking

What does this print?

```cs trace
async Task Work()
{
    Console.WriteLine("B");
    await Task.Delay(10);
    Console.WriteLine("D");
}
Console.WriteLine("A");
Task t = Work();
Console.WriteLine("C");
await t;
Console.WriteLine("E");
```
```out
A
B
C
D
E
```

### Question
How far does `Work` run before the caller goes on?

### Logic
1. The call runs `Work` at once, up to the `await` that has to wait. B is printed.
2. The caller continues with C.
3. `await t` waits. After the delay, D is printed and the task is done.
4. Then E.

### Code
If the awaited task is finished already, the method does not stop at all and simply goes on. So never rely on "after the first await the caller continues".

## Wait for it or compute it
easy | 4 | async, threads
kind: match
part: Waiting without blocking
labels: await | Task.Run | neither

What is the right tool?

```pairs
Read 1,000 rows from SQL Server => await | The program only waits for another computer. No thread is needed for that.
Price 2 million options while the window stays usable => Task.Run | Real work for a processor. It needs a thread, only not the one of the window.
Add up the 20 fills of an order => neither | It takes less than a microsecond. Starting a task would cost more.
Ask three brokers for a quote => await | Waiting for the network. Start all three and await them together.
Turn a small JSON text into an object => neither | Quick work in memory.
Compress a file of 2 GB inside a service that answers requests => Task.Run | Minutes of computing. Better still, give it to a separate process.
```

### Question
Does your program wait for somebody else, or does it calculate? And is it long enough to matter?

### Logic
1. Waiting for a disk, a network or a clock: `await`.
2. Long calculation: a thread, with `Task.Run`.
3. Short calculation: do it.

### Code
`Task.Run` around a database call is a common sight in AI-written code. It moves the waiting to another thread and blocks that one instead.

## All prices at once
medium | 8 | whenall
part: Several at once

Write `LoadAll(symbols, load)`. `load(symbol)` asks a slow server for one price. Start all requests at once and return a dictionary from symbol to price.

```cs starter
async Task<Dictionary<string, decimal>> LoadAll(string[] symbols, Func<string, Task<decimal>> load)
{
    var result = new Dictionary<string, decimal>();
    foreach (string s in symbols) result[s] = await load(s);
    return result;
}
```
```cs tests
int now = 0, most = 0;
async Task<decimal> Server(string s) { now++; most = Math.Max(most, now); await Task.Delay(5); now--; return s.Length; }
var r = await LoadAll(["AAPL", "F", "IBM"], Server);
r == new Dictionary<string, decimal> { ["AAPL"] = 4m, ["F"] = 1m, ["IBM"] = 3m }
most == 3  // all three were on the way at the same time
(await LoadAll([], Server)).Count == 0
await ThrowsAsync<TimeoutException>(() => LoadAll(["A"], async s => { await Task.Delay(1); throw new TimeoutException(); }))
```

### Question
The starter gives the right result. Why is it slow, and which line decides this?

### Logic
1. `await` inside the loop waits for each request before the next one starts.
2. First make all tasks: `symbols.Select(load)`. That starts them as soon as somebody goes through the list.
3. `await Task.WhenAll(...)` gives an array of prices in the order of the symbols.
4. Put symbols and prices together, for example with an index loop.

### Code
```cs
async Task<Dictionary<string, decimal>> LoadAll(string[] symbols, Func<string, Task<decimal>> load)
{
    decimal[] prices = await Task.WhenAll(symbols.Select(load));
    var result = new Dictionary<string, decimal>();
    for (int i = 0; i < symbols.Length; i++) result[symbols[i]] = prices[i];
    return result;
}
```
The dictionary is filled after all tasks are done, by one piece of code. Filling it inside the tasks would be a race as soon as they run on several threads.

## In the order of the tasks
easy | 4 | whenall
kind: trace
part: Several at once

What does this print?

```cs trace
async Task<string> Ask(string name, int ms)
{
    await Task.Delay(ms);
    Console.WriteLine($"{name} done");
    return name;
}
string[] all = await Task.WhenAll(Ask("slow", 60), Ask("fast", 5));
Console.WriteLine(string.Join(" ", all));
```
```out
fast done
slow done
slow fast
```

### Question
Two different orders are asked here: who finishes first, and where does each result stand in the array?

### Logic
1. Both start at once. The fast one is done after 5 ms and prints first.
2. `WhenAll` keeps the order of its arguments. "slow" was given first.

### Code
If you want to handle each result as soon as it is there, use `await foreach (var t in Task.WhenEach(tasks))`.

## At most three at a time
hard | 11 | semaphore, whenall
part: Several at once

A server allows only `max` requests at the same time. Write `FetchAll(ids, fetch, max)`. It fetches all ids, returns the results in the order of the ids, and never has more than `max` requests on the way. When one is done, the next one starts at once.

A `SemaphoreSlim(n)` is a box with n tickets. `await box.WaitAsync()` takes one and waits if the box is empty. `box.Release()` puts one back.

```cs starter
async Task<string[]> FetchAll(int[] ids, Func<int, Task<string>> fetch, int max)
{
    return await Task.WhenAll(ids.Select(fetch));
}
```
```cs tests
int now = 0, most = 0, started = 0;
async Task<string> Server(int id) { started++; now++; most = Math.Max(most, now); await Task.Delay(id % 2 == 0 ? 2 : 12); now--; if (id == 99) throw new InvalidOperationException("99"); return $"r{id}"; }
await FetchAll([1, 2, 3, 4, 5, 6, 7], Server, 3) == ["r1", "r2", "r3", "r4", "r5", "r6", "r7"]
most == 3
now = 0; most = 0;
await FetchAll([1, 2], Server, 5) == ["r1", "r2"]
most == 2
started = 0;
await ThrowsAsync<InvalidOperationException>(() => FetchAll([99, 1, 2, 3], Server, 1))
started == 4  // the ticket came back after the error, so the others could go on
```

### Question
Each request needs a ticket before it starts and gives it back afterwards. What if the request fails in between?

### Logic
1. Make one `SemaphoreSlim` with `max` tickets.
2. Write a small async method for one id: take a ticket, fetch, give the ticket back.
3. Giving back belongs into `finally`. Otherwise every error loses a ticket, and in the end everything waits for ever.
4. Start this method for all ids and use `WhenAll`. All of them start, but most of them first wait for a ticket.

### Code
```cs
async Task<string[]> FetchAll(int[] ids, Func<int, Task<string>> fetch, int max)
{
    using var tickets = new SemaphoreSlim(max);

    async Task<string> One(int id)
    {
        await tickets.WaitAsync();
        try
        {
            return await fetch(id);
        }
        finally
        {
            tickets.Release();
        }
    }

    return await Task.WhenAll(ids.Select(One));
}
```
`return await fetch(id)` and not `return fetch(id)`: without the `await`, the `finally` would run as soon as the request has started. For work without results there is a ready method, `Parallel.ForEachAsync`, with `MaxDegreeOfParallelism`.

## Primary, then backup
medium | 9 | timeout
part: Several at once

Write `GetPrice(primary, backup, limit)`. It asks the primary source. If that takes longer than `limit` or throws any exception, it asks the backup and returns its answer. If the backup fails too, its exception goes to the caller.

```cs starter
async Task<decimal> GetPrice(Func<Task<decimal>> primary, Func<Task<decimal>> backup, TimeSpan limit)
{
    return await primary();
}
```
```cs tests
var limit = TimeSpan.FromMilliseconds(40);
int asked = 0;
async Task<decimal> Good(decimal p) { await Task.Delay(1); return p; }
async Task<decimal> Slow() { await Task.Delay(400); return 1m; }
async Task<decimal> Broken() { await Task.Delay(1); throw new InvalidOperationException("down"); }
Task<decimal> Backup() { asked++; return Good(2m); }
await GetPrice(() => Good(1m), Backup, limit) == 1m
asked == 0  // the backup is only asked when it is needed
await GetPrice(Slow, Backup, limit) == 2m
await GetPrice(Broken, Backup, limit) == 2m
asked == 2
await ThrowsAsync<InvalidOperationException>(() => GetPrice(Slow, Broken, limit))
```

### Question
Which method turns "too slow" into an exception? Then both reasons for the backup look the same.

### Logic
1. `primary().WaitAsync(limit)` throws a `TimeoutException` when the time is up.
2. Put it into a `try` with `return await`.
3. A `catch (Exception)` around it covers both cases. Here it is right, because there is a real plan for every error.
4. After the `catch`, ask the backup, outside of the `try`.

### Code
```cs
async Task<decimal> GetPrice(Func<Task<decimal>> primary, Func<Task<decimal>> backup, TimeSpan limit)
{
    try
    {
        return await primary().WaitAsync(limit);
    }
    catch (Exception)
    {
        // too slow or broken: a real service counts this and writes it to its log
    }
    return await backup();
}
```
If you write `return primary().WaitAsync(limit);` without `await`, the method returns the task, leaves the `try`, and the `catch` never sees the error.

## The loop that does not stop
medium | 6 | cancellation
kind: bug
part: Stopping work

`Watch` checks a price every few milliseconds until it is told to stop. On shutdown the service hangs for up to a minute, because the pause between two checks is long. Stopping must end the pause at once. Click the wrong line, then fix it.

```cs buggy
async Task<int> Watch(Action check, TimeSpan pause, CancellationToken stop)
{
    int checks = 0;
    while (!stop.IsCancellationRequested)
    {
        check();
        checks++;
        try { await Task.Delay(pause); } //!bug
        catch (OperationCanceledException) { break; }
    }
    return checks;
}
```
```cs tests
async Task<(int, bool)> Try(TimeSpan pause, int stopAfter) { using var s = new CancellationTokenSource(); var w = System.Diagnostics.Stopwatch.StartNew(); int n = await Watch(() => { if (--stopAfter == 0) s.CancelAfter(5); }, pause, s.Token); return (n, w.ElapsedMilliseconds < 250); }
await Try(TimeSpan.FromMilliseconds(400), 1) == (1, true)
await Try(TimeSpan.FromMilliseconds(1), 3) is (>= 3, true)
```

### Question
The loop looks at the token only between two pauses. Who else would have to know about it?

### Logic
1. `Task.Delay(pause)` knows nothing of the token, so it waits until the end.
2. `Task.Delay(pause, stop)` ends at once with an `OperationCanceledException`.
3. The `catch` for it is there already.

### Code
```cs
async Task<int> Watch(Action check, TimeSpan pause, CancellationToken stop)
{
    int checks = 0;
    while (!stop.IsCancellationRequested)
    {
        check();
        checks++;
        try { await Task.Delay(pause, stop); }
        catch (OperationCanceledException) { break; }
    }
    return checks;
}
```
Almost every async method of .NET takes a token as its last parameter. If your method gets one, hand it on every time.

## Whose error is it
easy | 3 | cancellation
kind: choice
part: Stopping work

A service is shut down, and the log is full of errors: `OperationCanceledException` from every running request. What is right?

```choices
- Do not pass tokens any more, then the exception disappears | Then nothing can be stopped, and the shutdown takes as long as the slowest request.
+ Catch it apart from the others and do not log it as an error | Being stopped was asked for. It is a normal end.
- Catch `Exception` everywhere and go on | The work would go on, although it was told to stop.
- Call `Environment.Exit` before the requests notice | It cuts off work in the middle, for example between two writes.
```

### Question
Was something broken, or did the work do what it was told?

### Logic
1. The exception is only the way in which "stopped" travels up through all methods.
2. The outermost place, which gave the order to stop, should expect it.

### Code
```cs
var stop = new CancellationToken(canceled: true);
try
{
    await Task.Delay(1000, stop);
}
catch (OperationCanceledException) when (stop.IsCancellationRequested)
{
    Console.WriteLine("stopped as planned");
}
```
The condition matters: a web request that runs into its own time limit throws a `TaskCanceledException`, which is a kind of `OperationCanceledException`, although nobody asked you to stop.

## Everything saved, they said
medium | 6 | forgotten await
kind: bug
part: Four classic mistakes

`SaveAll` should save every trade and return the number of saved ones. It always returns the full number, even when the database is down. Click the wrong line, then fix it.

```cs buggy
async Task<int> SaveAll(int[] ids, Func<int, Task> save)
{
    int saved = 0;
    foreach (int id in ids)
    {
        try
        {
            _ = save(id); //!bug
            saved++;
        }
        catch (TimeoutException) { }
    }
    await Task.CompletedTask;
    return saved;
}
```
```cs tests
var done = new List<int>();
async Task Save(int id) { await Task.Delay(1); if (id < 0) throw new TimeoutException(); done.Add(id); }
await SaveAll([1, 2, 3], Save) == 3
done == [1, 2, 3]  // they are really saved when the method returns
await SaveAll([1, -1, 5, -2], Save) == 2
await SaveAll([], Save) == 0
```

### Question
At which moment does the exception of `save` come out? Is anybody there to catch it?

### Logic
1. `save(id)` returns a task at once. The error happens later and stays inside the task.
2. `_ =` throws the task away and silences the warning of the compiler.
3. `await save(id)` waits for the end and brings the exception into the `try`.

### Code
```cs
async Task<int> SaveAll(int[] ids, Func<int, Task> save)
{
    int saved = 0;
    foreach (int id in ids)
    {
        try
        {
            await save(id);
            saved++;
        }
        catch (TimeoutException) { }
    }
    return saved;
}
```
`_ = SomethingAsync()` is a sign to look twice in every review. Real code would also write down which ids failed.

## The service that stands still
hard | 4 | deadlock, thread pool
kind: choice
part: Four classic mistakes

A web service works well with 10 users. With 200 users, requests take 30 seconds, but the processor is almost idle. Every request calls `LoadAsync(id).Result`. What is going on?

```choices
- The database is too slow for 200 users | Then the requests would still be waiting without blocking, and the pattern would be another one.
- `Result` starts the method a second time | It only waits for the one task.
+ Every thread is blocked, and nobody can finish the work | The work they wait for needs a thread too, and the pool adds new ones slowly. `await` frees the thread while waiting.
- The garbage collector stops the program | It would show as a busy processor and short pauses, not as 30 idle seconds.
```

### Question
What is each thread doing while the processor is idle? And who should run the rest of `LoadAsync` when the data has arrived?

### Logic
1. A blocked thread does nothing and is still taken.
2. When the answer of the database arrives, a free thread must run the lines after the `await`. There is none.
3. The pool adds new threads only little by little, so the queue grows faster than the help.

### Code
This is called thread pool starvation. The cure is `await` from the top to the bottom. One single `.Result` in a busy path is enough to cause it.
