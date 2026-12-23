---
title: Null and exceptions
about: Say what may be missing, catch only what you can handle, and close things for sure
minutes: 30
---
Two kinds of trouble stop C# programs in production: a value that is not there, and an error that nobody planned for. The language has good tools for both. The compiler warns about missing values before the program runs, and exceptions carry an error to the place that can deal with it. This module shows how to use them, and how they are misused.

| Word | In plain words |
|---|---|
| null | "No object here." A variable of a class type can hold it |
| exception | An object that describes an error and travels up until somebody catches it |
| to throw | To start such a journey. The rest of the method does not run |
| stack trace | The list of methods the exception came through, with line numbers |

## Null, and how the compiler helps

```cs run
string? FindName(int userId) => userId == 1 ? "Mia" : null;

string? name = FindName(2);
Console.WriteLine(name?.Length);
Console.WriteLine(name ?? "unknown");
Console.WriteLine(name?.ToUpper() ?? "nobody");
Console.WriteLine(FindName(1)?.ToUpper() ?? "nobody");
```
```out

unknown
nobody
MIA
```

- `string?` says: this may be null. `string` without the question mark says: this is never null, and the compiler warns if you break the promise.
- `x?.Length` reads `Length` only if `x` is there. Otherwise the whole expression is null. The first line printed an empty line, because null prints as nothing.
- `x ?? y` gives `y` if `x` is null.

Without these signs you get the most famous error of .NET. Look at the warning, it came before the program ran:

```cs run fails
string? note = null;
Console.WriteLine(note.Length);
```
```out
line 2: warning: Dereference of a possibly null reference. (CS8602)
Unhandled exception. NullReferenceException: Object reference not set to an instance of an object.
   at line 2
```

Numbers cannot be null, unless you ask for it. `decimal?` is a decimal that may be missing:

```cs run
decimal? last = null;
Console.WriteLine(last.HasValue);
Console.WriteLine(last ?? 0m);
Console.WriteLine(last + 5m == null);
last = 190.5m;
Console.WriteLine(last.Value + 5m);
```
```out
False
0
True
195.5
```

A calculation with a missing number gives a missing number. That is better than a wrong 0: a missing price is not a price of zero.

`note!` with an exclamation mark tells the compiler "trust me, it is not null". It checks nothing. When you see it in a review, ask how the author knows.

## Throwing and catching

```cs run
decimal ParsePrice(string text)
{
    if (!decimal.TryParse(text, out decimal price)) throw new FormatException($"'{text}' is not a price");
    if (price <= 0) throw new ArgumentOutOfRangeException(nameof(text), text, "a price must be above 0");
    return price;
}

foreach (string text in new[] { "190.5", "abc", "-1" })
{
    try
    {
        Console.WriteLine(ParsePrice(text));
    }
    catch (FormatException e)
    {
        Console.WriteLine($"skipped: {e.Message}");
    }
    catch (ArgumentException e) when (e.ParamName == "text")
    {
        Console.WriteLine($"refused: {e.GetType().Name}");
    }
    finally
    {
        Console.WriteLine($"done with {text}");
    }
}
```
```out
190.5
done with 190.5
skipped: 'abc' is not a price
done with abc
refused: ArgumentOutOfRangeException
done with -1
```

- The first `catch` whose type fits is taken. `ArgumentOutOfRangeException` is a kind of `ArgumentException`, so the second one fits it too. Put the special types above the general ones.
- `when` adds a condition. If it is false, the exception travels on as if this `catch` did not exist.
- `finally` always runs, with and without an error, also when the `try` part returns.
- What nobody catches ends the program. That is often right: a program in an unknown state should not trade.

Inside a `catch` you can log and pass the same exception on. Write `throw;` and nothing else. `throw e;` starts a new stack trace at this line, and the place where it really happened is lost.

## Closing things for sure

Files, database connections and locks must be given back, also when something fails in between. Types that hold such a thing have a method `Dispose`, and `using` calls it for you:

```cs run
try
{
    using var a = new Connection("prices");
    using var b = new Connection("orders");
    Console.WriteLine("working");
    throw new TimeoutException("no answer");
}
catch (TimeoutException e)
{
    Console.WriteLine($"caught: {e.Message}");
}

class Connection : IDisposable
{
    readonly string name;
    public Connection(string name) { this.name = name; Console.WriteLine($"open {name}"); }
    public void Dispose() => Console.WriteLine($"close {name}");
}
```
```out
open prices
open orders
working
close orders
close prices
caught: no answer
```

- `using var x = ...` calls `x.Dispose()` when the block ends, in the opposite order, also after an exception.
- `: IDisposable` is the promise of the class to have this method. If a type has it, use `using`. The garbage collector frees memory at some time, but it does not close your connection in time.

## Expected, or a bug

An exception is for the case that should not happen. It is slow, thousands of times slower than a normal return, and it jumps over all the code in between. For things that happen every day, return an answer:

| Case | What to do |
|---|---|
| A user types letters where a number belongs | `TryParse`, a result that says no |
| A risk limit refuses an order | a result with the reason |
| The database does not answer | an exception, caught where you can try again |
| A quantity is negative inside your own code | an exception, caught by nobody: this is a bug |

> Never write `catch { }` or `catch (Exception) { }` without doing anything. The program goes on with half the work done, and the log says nothing.

# Practice

## Question marks
easy | 4 | null
kind: trace
part: Null, and how the compiler helps

What does this print?

```cs trace
string? a = null;
string? b = "NYSE";
Console.WriteLine(a ?? "none");
Console.WriteLine(a?.Length ?? -1);
Console.WriteLine(b?.Length ?? -1);
Console.WriteLine((a ?? b ?? "x").ToLower());
```
```out
none
-1
4
nyse
```

### Question
Read `??` as "or, if that is missing". What does `a?.Length` give when `a` is null?

### Logic
1. `a` is null, so the first line takes the word after `??`.
2. `a?.Length` is null too, so -1.
3. `b` is there: its length.
4. `a` is missing, `b` is not. The `x` is not needed.

### Code
A chain of `??` is a good way to write a rule such as "the price from the exchange, else the last known, else the close of yesterday".

## The average of what is known
easy | 6 | nullable numbers
part: Null, and how the compiler helps

Prices can be missing. Write `AverageKnown(prices)` that returns the average of the prices that are there, and `null` if there is none.

```cs starter
decimal? AverageKnown(decimal?[] prices)
{
    return 0m;
}
```
```cs tests
AverageKnown([10m, null, 20m]) == 15m
AverageKnown([null, null]) == null  // not 0
AverageKnown([]) == null
AverageKnown([7m]) == 7m
AverageKnown([0m, 10m]) == 5m  // a real 0 counts
```

### Question
By what number do you have to divide, and what if it is 0?

### Logic
1. Go through all prices with a sum and a counter.
2. `if (p is decimal value)` is true if the price is there, and gives you the value in one step.
3. If the counter is 0 at the end, return `null`.

### Code
```cs
decimal? AverageKnown(decimal?[] prices)
{
    decimal sum = 0m;
    int count = 0;
    foreach (decimal? p in prices)
    {
        if (p is decimal value)
        {
            sum += value;
            count++;
        }
    }
    return count == 0 ? null : sum / count;
}
```
Writing `p ?? 0m` into the sum and dividing by `prices.Length` is the usual mistake: missing prices pull the average down.

## In which order
easy | 4 | exceptions, finally
kind: trace
part: Throwing and catching

What does this print?

```cs trace
int Read(string text)
{
    try { Console.WriteLine("try"); return int.Parse(text); }
    catch (FormatException) { Console.WriteLine("catch"); return -1; }
    finally { Console.WriteLine("finally"); }
}
Console.WriteLine(Read("5"));
Console.WriteLine(Read("x"));
```
```out
try
finally
5
try
catch
finally
-1
```

### Question
`return` stands before `finally`. Does `finally` still run?

### Logic
1. First call: try, the number 5 is ready, then `finally` runs, then 5 is returned and printed.
2. Second call: try, `Parse` throws, the `catch` runs, then `finally`, then -1 is printed.

### Code
Because `finally` runs in every case, it is the place to give something back. Do not put a `return` or something that can throw in it.

## The catch that hides everything
easy | 5 | exceptions
kind: choice
part: Throwing and catching

A job saves the trades of the day. Some days a few are missing, and nobody knows why. The code is `foreach (var t in trades) { try { Save(t); } catch (Exception) { } }`. What is the best first change?

```choices
- Put the `try` around the whole loop | The first error ends the loop, and still nobody hears of it.
- Add `Thread.Sleep(100)` before `Save` | It guesses at a cause that nobody has seen.
+ Log the exception with the trade, and let the job end as failed | Now you see which trade and why, and somebody notices.
- Call `Save(t)` a second time inside the `catch` | If it fails again, the loop stops, and the first error is still unknown.
```

### Question
What does the program know at the moment of the error, and who gets to know it?

### Logic
1. The exception says what failed. The empty block throws this away.
2. Before you can repair something, you must see it.
3. The job must not look like a success when trades are missing.

### Code
AI-written code often has a `catch (Exception)` "for safety". It is the opposite of safe: the error is still there, only its message is gone.

## Try again, but only for the right reason
medium | 9 | exceptions, retry
part: Throwing and catching

Write `Retry(action, attempts)`. It calls `action()` and returns its result. If it throws a `TimeoutException`, it tries again, at most `attempts` times in total. After the last attempt the `TimeoutException` goes to the caller. Every other exception goes to the caller at once.

`Func<decimal>` is the type of a method without parameters that returns a decimal. You call it with `action()`.

```cs starter
decimal Retry(Func<decimal> action, int attempts)
{
    return action();
}
```
```cs tests
int calls = 0;
decimal Flaky(int failures) { calls++; if (calls <= failures) throw new TimeoutException("slow"); return 190.5m; }
decimal Broken() { calls++; throw new InvalidOperationException("bug"); }
Retry(() => Flaky(0), 3) == 190.5m
calls = 0;
Retry(() => Flaky(2), 3) == 190.5m
calls == 3
calls = 0;
Throws<TimeoutException>(() => Retry(() => Flaky(5), 3))
calls == 3  // not more than asked for
calls = 0;
Throws<InvalidOperationException>(() => Retry(Broken, 3))
calls == 1  // a bug is not repeated
```

### Question
In which case do you want to catch: always, or only when there is an attempt left? There is a word for a condition on a `catch`.

### Logic
1. Count the attempts from 1, in an endless loop.
2. Inside, `try { return action(); }`. A success ends everything.
3. `catch (TimeoutException) when (attempt < attempts)` and do nothing, the loop goes on.
4. On the last attempt the condition is false, so the exception travels on by itself, with its full stack trace.

### Code
```cs
decimal Retry(Func<decimal> action, int attempts)
{
    for (int attempt = 1; ; attempt++)
    {
        try
        {
            return action();
        }
        catch (TimeoutException) when (attempt < attempts)
        {
            // the next round of the loop is the next attempt
        }
    }
}
```
Real code waits between two attempts, a little longer each time. And it only repeats what may be repeated: reading a price twice is harmless, sending an order twice is not.

## Who lost the trace
medium | 3 | exceptions, stack trace
kind: choice
part: Throwing and catching

In the log, every error seems to come from the same line of `HandleOrder`. The method ends with `catch (Exception e) { Log(e); throw e; }`. Why, and what is the fix?

```choices
- The log is written too late, so log before the `try` | The order of the log lines has nothing to do with the line number inside the exception.
+ `throw e;` starts the stack trace again, write `throw;` | The same exception travels on and keeps the place where it began.
- `Exception` is too general, catch `SystemException` | The trace would still start again at this line.
- Release builds have no line numbers, so nothing can be done | They have them if the debug files are deployed with the program.
```

### Question
What is the difference between passing on the exception you caught and throwing it as if it were new?

### Logic
1. An exception collects the methods it travels through, from the line where it is thrown.
2. `throw e;` is a throw at this line. The list starts here.
3. `throw;` alone continues the old journey.

### Code
If you want to add information, wrap it: `throw new OrderException($"order {id}", e);`. The original stays inside as `InnerException`, with its trace.

## Closing time
easy | 4 | using, Dispose
kind: trace
part: Closing things for sure

What does this print?

```cs trace
void Work()
{
    using var a = new Door("a");
    using var b = new Door("b");
    Console.WriteLine("work");
}
Work();
Console.WriteLine("end");

class Door(string name) : IDisposable { public void Dispose() => Console.WriteLine($"close {name}"); }
```
```out
work
close b
close a
end
```

### Question
When does `Dispose` run, and which of the two comes first?

### Logic
1. `using var` keeps the object until the end of the block, here the end of `Work`.
2. The last one opened is closed first, because it may depend on the earlier one.
3. Only then does `Work` return.

### Code
With `using (var a = new Door("a")) { ... }` you choose the block yourself. Use this form if the thing should be closed earlier than at the end of the method.

## A limit for a short time
medium | 8 | IDisposable, using
part: Closing things for sure

During an auction a desk works with a smaller limit, and afterwards the old one must come back, also after an error. Write the class `TemporaryLimit`: its constructor takes the `Risk` object and the new limit, remembers the old one and sets the new one. `Dispose` sets the old limit again. If `Dispose` is called twice, the second call does nothing.

```cs given
public class Risk { public int Limit = 1000; }
```
```cs starter
public class TemporaryLimit : IDisposable
{
    public TemporaryLimit(Risk risk, int limit)
    {
    }

    public void Dispose()
    {
    }
}
```
```cs tests
var risk = new Risk();
int inside = 0;
using (new TemporaryLimit(risk, 50)) { inside = risk.Limit; }
inside == 50
risk.Limit == 1000
Throws<TimeoutException>(() => { using var t = new TemporaryLimit(risk, 10); throw new TimeoutException(); })
risk.Limit == 1000  // also after an error
var two = new TemporaryLimit(risk, 20);
two.Dispose();
risk.Limit = 700;
two.Dispose();
risk.Limit == 700  // the second Dispose does nothing
```

### Question
What does the object have to remember between the constructor and `Dispose`? And how does it know that it has been disposed already?

### Logic
1. Keep the `Risk` object and the old limit in private fields.
2. The constructor reads the old limit first, then sets the new one.
3. A `bool done` field makes the second call harmless.

### Code
```cs
public class TemporaryLimit : IDisposable
{
    private readonly Risk risk;
    private readonly int before;
    private bool done;

    public TemporaryLimit(Risk risk, int limit)
    {
        this.risk = risk;
        before = risk.Limit;
        risk.Limit = limit;
    }

    public void Dispose()
    {
        if (done) return;
        done = true;
        risk.Limit = before;
    }
}
```
`readonly` means that the field is only set in the constructor. The same pattern is used for timers, log scopes and locks: something that must be undone, whatever happens in between.

## Exception or answer
easy | 4 | design
kind: match
part: Expected, or a bug
labels: return an answer | throw an exception

Which way fits?

```pairs
A trader enters a limit price outside of today's allowed band => return an answer | It happens every day, and the screen shows the reason.
The configuration file is missing when the service starts => throw an exception | Without it the service cannot work, so it should stop with a clear message.
A search finds no open order with this number => return an answer | Not found is a normal result. Return null or false.
A method that needs a sorted list gets an unsorted one => throw an exception | The caller has a bug. Going on would give wrong numbers.
One of 10,000 lines in a file from a partner is broken => return an answer | Expect it, count it, and go on with the next line.
The connection to the database breaks during a save => throw an exception | The method could not do its work, and the caller must not think that it did.
```

### Question
Is it a normal part of the work, or does it mean that the method cannot do what its name says?

### Logic
1. Normal and frequent: the caller should handle it in an `if`.
2. A broken promise or a broken environment: an exception, so that nobody can overlook it.

### Code
A good test: would you want to be woken up for it? Nobody wants to be woken up for a typing mistake of a trader.

## A risk check that explains itself
medium | 8 | results, records
part: Expected, or a bug

Write `Check(order, limit)`. It returns a `Decision`: `Accepted` is true or false, and `Reason` says why not.

- a quantity above `limit.MaxQuantity`: reason `"quantity 500 above 300"` (with the real numbers)
- otherwise quantity times price above `limit.MaxValue`: reason `"value 12000 above 10000"`
- otherwise accepted, with an empty reason
- a quantity or price that is 0 or less is a bug of the caller: throw an `ArgumentException`

```cs given
public record Order(string Symbol, int Quantity, decimal Price);
public record Limit(int MaxQuantity, decimal MaxValue);
public record Decision(bool Accepted, string Reason);
```
```cs starter
Decision Check(Order order, Limit limit)
{
    return new Decision(true, "");
}
```
```cs tests
var limit = new Limit(300, 10000m);
Check(new Order("AAPL", 50, 190m), limit) == new Decision(true, "")
Check(new Order("AAPL", 500, 1m), limit) == new Decision(false, "quantity 500 above 300")
Check(new Order("AAPL", 100, 120m), limit) == new Decision(false, "value 12000 above 10000")
Check(new Order("AAPL", 300, 1m), limit).Accepted == true  // exactly on the limit
Check(new Order("AAPL", 100, 100m), limit).Accepted == true
Throws<ArgumentException>(() => Check(new Order("AAPL", 0, 190m), limit))
Throws<ArgumentException>(() => Check(new Order("AAPL", 10, -1m), limit))
```

### Question
Which of these cases are daily business, and which can only come from broken code? They leave the method in two different ways.

### Logic
1. First the bugs: throw if quantity or price is not above 0.
2. Then the quantity, then the value. Return a `Decision` with the reason at once.
3. At the end everything is fine.

### Code
```cs
Decision Check(Order order, Limit limit)
{
    if (order.Quantity <= 0 || order.Price <= 0) throw new ArgumentException($"not a valid order: {order}", nameof(order));
    if (order.Quantity > limit.MaxQuantity) return new Decision(false, $"quantity {order.Quantity} above {limit.MaxQuantity}");
    decimal value = order.Quantity * order.Price;
    if (value > limit.MaxValue) return new Decision(false, $"value {value} above {limit.MaxValue}");
    return new Decision(true, "");
}
```
The reason goes to the trader and into the log. "Refused" alone leads to a phone call, "quantity 500 above 300" does not.
