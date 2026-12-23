---
title: Services and tests
about: Put parts together, read settings that cannot be wrong, write logs you can search, and test with a fake clock
minutes: 35
---
So far each program was one file. At work, C# comes as a project with packages, a service that runs day and night, settings that differ between test and production, and tests that run on every change. This module shows how these parts fit together. The parts that need a real project are shown as text. Everything you practise runs here.

## A project

```text
dotnet new worker -o Desk.Service      a service that runs all the time
dotnet new xunit  -o Desk.Tests        a project for tests
dotnet add package Dapper              add a library from nuget.org
dotnet run                             build and start
dotnet test                            build and run all tests
dotnet publish -c Release              the files for the server
```

The project file, `Desk.Service.csproj`, says what is needed:

```text
<Project Sdk="Microsoft.NET.Sdk.Worker">
  <PropertyGroup>
    <TargetFramework>net10.0</TargetFramework>
    <Nullable>enable</Nullable>
    <TreatWarningsAsErrors>true</TreatWarningsAsErrors>
  </PropertyGroup>
  <ItemGroup>
    <PackageReference Include="Microsoft.Extensions.Hosting" Version="10.0.16" />
  </ItemGroup>
</Project>
```

- All `.cs` files in the folder belong to the project. Nobody has to list them.
- **NuGet** is the place for libraries, like PyPI for Python. The exact version stands in the project file, so everybody builds the same.
- `Debug` builds are for stepping through the code, `Release` builds for speed. Measure and deliver only Release.
- `TreatWarningsAsErrors` turns every warning, for example about a forgotten `await`, into something you have to fix.

## Hand in what a class needs

This class cannot be tested without sending real orders at the real time:

```cs
class OrderService
{
    private readonly RealBroker broker = new RealBroker("fix.example:9000");
    public void Close() { if (DateTime.UtcNow.Hour >= 20) broker.SendAll(); }
}
```

The cure is simple: a class does not **make** the things it works with, it **gets** them in the constructor. This is called dependency injection.

```cs run
var broker = new FakeBroker();
var service = new OrderService(broker, 100);
service.Buy("AAPL", 250);
Console.WriteLine(string.Join(", ", broker.Sent));

interface IBroker { void Send(string symbol, int quantity); }

class FakeBroker : IBroker
{
    public List<string> Sent { get; } = [];
    public void Send(string symbol, int quantity) => Sent.Add($"{symbol} {quantity}");
}

class OrderService(IBroker broker, int maxOrder)
{
    public void Buy(string symbol, int quantity) => broker.Send(symbol, Math.Min(quantity, maxOrder));
}
```
```out
AAPL 100
```

In a large program, somebody has to make all these objects and hand them to each other. In .NET a **container** does it. You tell it once, at the start, what to use:

```cs
var builder = Host.CreateApplicationBuilder(args);

builder.Services.AddSingleton(TimeProvider.System);
builder.Services.AddSingleton<IBroker, PaperBroker>();
builder.Services.AddHostedService<OrderWorker>();

builder.Build().Run();
```

If `OrderWorker` asks for an `IBroker` in its constructor, it gets the `PaperBroker`.

| How long does it live | Meaning | Example |
|---|---|---|
| `AddSingleton` | one for the whole program, so it must be safe for threads | broker connection, cache |
| `AddScoped` | one per web request | database session |
| `AddTransient` | a new one each time | small helpers |

A singleton that holds a scoped object keeps it for ever. A database session made for one request is then shared by all requests. This is a common bug.

`Run()` starts the service and waits. On Ctrl+C, or when the server stops it, the `CancellationToken` of each worker is cancelled, and there are some seconds to finish the work:

```cs
public class OrderWorker(IBroker broker, ILogger<OrderWorker> log) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stop)
    {
        while (!stop.IsCancellationRequested)
        {
            // one round of work
            await Task.Delay(TimeSpan.FromSeconds(1), stop);
        }
    }
}
```

## Settings and logs

Settings come from several places. Later ones win:

1. `appsettings.json`, in the repository
2. `appsettings.Production.json`
3. variables of the environment, for example `Risk__MaxOrder=500` for `Risk: MaxOrder`

Passwords and keys never go into a file of the repository. On your computer use `dotnet user-secrets`, on the server a variable or a secret store.

The danger is a setting that is missing or misspelt. A missing number is then 0, and the service runs with a limit of 0, or without a limit. So check all settings at the start and refuse to run:

```cs
builder.Services.AddOptions<RiskSettings>()
    .BindConfiguration("Risk")
    .Validate(r => r.MaxOrder > 0, "Risk:MaxOrder must be above 0")
    .ValidateOnStart();
```

For logs, give the text and the values apart:

```cs
log.LogInformation("Sent {Quantity} {Symbol} to {Venue}", 100, "AAPL", "NYSE");   // good
log.LogInformation($"Sent {quantity} {symbol} to {venue}");                        // bad
```

Both look the same on the screen. But with the first one, the log system stores `Symbol = AAPL` as a field. You can ask for all lines with this symbol, or count the lines per venue. The second one is only text, and is built even if nobody wants the line.

## Tests

A test has three parts: prepare, do, compare. With the library xUnit it looks like this:

```cs
public class FeeTests
{
    [Fact]
    public void SmallOrderPaysTheMinimum()
    {
        decimal fee = Fees.Of(10);
        Assert.Equal(1m, fee);
    }

    [Theory]
    [InlineData(200, 1.0)]
    [InlineData(201, 1.005)]
    [InlineData(1000, 5.0)]
    public void LargeOrderPaysPerShare(int quantity, double expected)
    {
        Assert.Equal((decimal)expected, Fees.Of(quantity));
    }
}
```

- The name says what should be true. When it fails, you know what is broken before you read any code.
- Test the borders: 200 and 201, zero, empty, negative. Mistakes sit there.
- A test that can fail for no reason is worse than none, because people stop believing it. The usual reasons are the real clock, real waiting, the network and the order of tests.

For the clock, .NET has `TimeProvider`. The code asks it for the time, and a test gives it a clock that only moves when told:

```cs run
var clock = new ManualClock(new DateTimeOffset(2026, 3, 2, 14, 30, 0, TimeSpan.Zero));
Console.WriteLine($"{clock.GetUtcNow():HH:mm:ss}");
clock.Advance(TimeSpan.FromMinutes(5));
Console.WriteLine($"{clock.GetUtcNow():HH:mm:ss}");

class ManualClock(DateTimeOffset start) : TimeProvider
{
    private DateTimeOffset now = start;
    public override DateTimeOffset GetUtcNow() => now;
    public void Advance(TimeSpan by) => now += by;
}
```
```out
14:30:00
14:35:00
```

A ready one is in the package Microsoft.Extensions.TimeProvider.Testing, under the name `FakeTimeProvider`. It also moves timers and `Task.Delay`.

# Practice

## What does this command do
easy | 3 | dotnet, tools
kind: match
part: A project
labels: dotnet publish -c Release | dotnet test | dotnet add package | dotnet run

Which command do you need?

```pairs
You changed a fee rule and want to know whether everything still works => dotnet test | It builds the projects and runs every test.
You need a library that reads Excel files => dotnet add package | It writes the library and its version into the project file.
The service should go to the server tonight => dotnet publish -c Release | It collects all files that the server needs, in the fast version.
You want to see the service start on your computer => dotnet run | It builds and starts the project in the folder.
The build server should refuse a change that breaks something => dotnet test | It ends with an error code if one test fails.
```

### Question
Do you want to check, add, start or deliver?

### Logic
1. Check: test. Add: add package.
2. Start here: run. Deliver: publish.

### Code
All of them build the project first if it has changed. `dotnet build` alone only builds.

## It works on my computer
easy | 4 | nuget, versions
kind: choice
part: A project

A service calculates prices with a library. On the server the results differ in the last digits from those on your computer. The project file says `Version="4.*"`. What is the best fix?

```choices
- Copy the library by hand into the folder of the server | Until the next delivery overwrites it, or somebody forgets it.
- Round all results to two digits | It hides the difference, and the next one may be larger.
+ Write one exact version and change it on purpose | Then every build takes the same library, and an update is a change that people review and test.
- Always take the newest version on both sides | Newest on Monday and newest on Friday are two different versions.
```

### Question
What does the star mean, and when is it worked out?

### Logic
1. `4.*` means the newest version 4 at the time of the build.
2. The server was built on another day than your computer.
3. With an exact version the build gives the same result each time.

### Code
For the libraries behind your libraries, set `RestorePackagesWithLockFile` in the project. It writes `packages.lock.json` with all versions, and `dotnet restore --locked-mode` refuses anything else.

## Get it, do not make it
medium | 8 | dependency injection
part: Hand in what a class needs

`Hedger` makes its own price source and its own broker, so no test can check it. Change it: it gets an `IPrices` and an `IBroker` in the constructor, in this order. The rule stays the same: if the position times the price is above 10,000 or below -10,000, send an order that brings the position to zero, and return `true`. Otherwise send nothing and return `false`.

```cs given
public interface IPrices { decimal Of(string symbol); }
public interface IBroker { void Send(string symbol, int quantity); }
public class RealPrices : IPrices { public decimal Of(string symbol) => throw new InvalidOperationException("no network in a test"); }
public class RealBroker : IBroker { public void Send(string symbol, int quantity) => throw new InvalidOperationException("this would be a real order"); }
public class FixedPrice(decimal price) : IPrices { public decimal Of(string symbol) => price; }
public class Recorder : IBroker { public List<(string, int)> Sent { get; } = []; public void Send(string symbol, int quantity) => Sent.Add((symbol, quantity)); }
```
```cs starter
public class Hedger
{
    private readonly RealPrices prices = new();
    private readonly RealBroker broker = new();

    public Hedger(IPrices p, IBroker b)
    {
    }

    public bool Check(string symbol, int position)
    {
        decimal value = position * prices.Of(symbol);
        if (value <= 10_000m && value >= -10_000m) return false;
        broker.Send(symbol, -position);
        return true;
    }
}
```
```cs tests
var broker = new Recorder();
var hedger = new Hedger(new FixedPrice(100m), broker);
hedger.Check("AAPL", 100) == false  // exactly 10,000
hedger.Check("AAPL", -100) == false
hedger.Check("AAPL", 101) == true
hedger.Check("MSFT", -101) == true
hedger.Check("MSFT", 0) == false
broker.Sent == [("AAPL", -101), ("MSFT", 101)]
```

### Question
Which types should the two fields have, so that a fake one fits in as well?

### Logic
1. The fields become `IPrices` and `IBroker`, without `= new()`.
2. The constructor stores what it gets.
3. `Check` does not change at all.

### Code
```cs
public class Hedger(IPrices prices, IBroker broker)
{
    public bool Check(string symbol, int position)
    {
        decimal value = position * prices.Of(symbol);
        if (value <= 10_000m && value >= -10_000m) return false;
        broker.Send(symbol, -position);
        return true;
    }
}
```
If a class needs seven things in its constructor, it probably does too much. That is a hint you do not get when a class makes everything itself.

## Build a small container
hard | 12 | dependency injection, generics
part: Hand in what a class needs

To see that a container is no magic, build one. `Services` has three methods:

- `AddSingleton<T>(make)`: `make` gets the container and returns the object. It is called at most once, at the first `Get`.
- `AddTransient<T>(make)`: `make` is called for each `Get`.
- `Get<T>()`: returns the object. For an unknown type it throws an `InvalidOperationException`.

If a type is added twice, the last one counts. One thread is enough.

```cs given
public interface IClock { }
public class Clock : IClock { public static int Made; public Clock() { Made++; } }
public class Book(IClock clock) { public IClock Clock => clock; }
public class OtherClock : IClock { }
```
```cs starter
public class Services
{
    public void AddSingleton<T>(Func<Services, T> make) where T : class
    {
    }

    public void AddTransient<T>(Func<Services, T> make) where T : class
    {
    }

    public T Get<T>() where T : class
    {
        throw new InvalidOperationException();
    }
}
```
```cs tests
var s = new Services();
s.AddTransient<Book>(x => new Book(x.Get<IClock>()));  // the clock is added later, and that must work
s.AddSingleton<IClock>(x => new Clock());
Clock.Made == 0  // nothing is made before it is needed
ReferenceEquals(s.Get<IClock>(), s.Get<IClock>()) == true
Clock.Made == 1
ReferenceEquals(s.Get<Book>(), s.Get<Book>()) == false
ReferenceEquals(s.Get<Book>().Clock, s.Get<IClock>()) == true
Throws<InvalidOperationException>(() => s.Get<Clock>())  // only IClock was added
s.AddSingleton<IClock>(x => new OtherClock());
(s.Get<IClock>() is OtherClock) == true
```

### Question
What can you use as a key, if you want to find something by its type? And what is the difference between the two kinds, if both are stored as a function?

### Logic
1. `Dictionary<Type, Func<object>>`, with `typeof(T)` as the key.
2. Transient: store a function that calls `make(this)`.
3. Singleton: store a function that calls `make(this)` only if there is no object yet, and keeps it in a variable. The closure holds the variable. `Lazy<T>` does the same.
4. `Get`: look up the function, call it, cast the result to `T`.

### Code
```cs
public class Services
{
    private readonly Dictionary<Type, Func<object>> makers = new();

    public void AddSingleton<T>(Func<Services, T> make) where T : class
    {
        var once = new Lazy<T>(() => make(this));
        makers[typeof(T)] = () => once.Value;
    }

    public void AddTransient<T>(Func<Services, T> make) where T : class
    {
        makers[typeof(T)] = () => make(this);
    }

    public T Get<T>() where T : class
    {
        if (!makers.TryGetValue(typeof(T), out var make))
            throw new InvalidOperationException($"{typeof(T).Name} was not added");
        return (T)make();
    }
}
```
The real container finds the constructor by itself and looks at its parameters. This is all it adds, apart from scopes and disposing.

## Everybody sees the same customer
medium | 4 | lifetimes
kind: choice
part: Hand in what a class needs

`CurrentUser` holds who sent the web request, and is added with `AddScoped`. `ReportCache` is added with `AddSingleton` and gets the `CurrentUser` in its constructor. What happens?

```choices
- Each request gets a cache of its own | A singleton is made once for the whole program.
+ The cache keeps the user of the first request for ever | It is made once and holds on to what it got then. Others may see data that is not theirs.
- The container makes a new user for each call of the cache | It hands things over only once, in the constructor.
- It works, because both live equally long | One lives as long as the program, the other as long as a request.
```

### Question
How often is the constructor of the cache called, and with which user?

### Logic
1. Once, during the first request that needs it.
2. From then on the field points at this one user.
3. Something that lives long must not hold something that lives short.

### Code
In development mode, .NET checks this at the start and refuses. Turn the check on everywhere with `ValidateScopes = true`. The fix is to pass the user as a parameter: `cache.Get(user, report)`.

## Refuse to start
medium | 9 | settings, validation
part: Settings and logs

Settings come as texts. Write `Load(values)`, which returns the `Risk` settings or throws an `InvalidOperationException` whose message names **all** broken keys, separated by a comma and a space, in the order of the list below:

- `MaxOrder`: a whole number above 0
- `MaxLoss`: a decimal number above 0, with a point
- `Symbols`: texts separated by commas, at least one that is not empty. Spaces around them do not count.

```cs given
public record Risk(int MaxOrder, decimal MaxLoss, string[] Symbols);
```
```cs starter
using System.Globalization;

Risk Load(Dictionary<string, string> values)
{
    int.TryParse(values["MaxOrder"], out int maxOrder);
    decimal.TryParse(values["MaxLoss"], out decimal maxLoss);
    return new Risk(maxOrder, maxLoss, values["Symbols"].Split(','));
}
```
```cs tests
Dictionary<string, string> With(string? order, string? loss, string? symbols) => new[] { ("MaxOrder", order), ("MaxLoss", loss), ("Symbols", symbols) }.Where(x => x.Item2 != null).ToDictionary(x => x.Item1, x => x.Item2!);
string Message(Dictionary<string, string> v) { try { Load(v); return "fine"; } catch (InvalidOperationException e) { return e.Message; } }
var good = Load(With("500", "2500.50", "AAPL, MSFT,"));
(good.MaxOrder, good.MaxLoss) == (500, 2500.50m)
good.Symbols == ["AAPL", "MSFT"]
Message(With("0", "1", "A")).Contains("MaxOrder") == true
Message(With(null, "1", "A")).Contains("MaxOrder") == true  // the key is missing
Message(With("5OO", null, " , ")).EndsWith("MaxOrder, MaxLoss, Symbols") == true  // the letter O and not a zero
Message(With("5", "-1", "A")).EndsWith("MaxLoss") == true
Message(With("5", "0", "A")).EndsWith("MaxLoss") == true
Message(With("1", "0.01", "A")) == "fine"
```

### Question
What does `TryParse` leave in the variable if the text is not a number? Would you notice?

### Logic
1. Make a list for the broken keys.
2. For each key: is it there, can it be read, and is the value allowed? If one of these fails, add the key to the list.
3. `values.GetValueOrDefault(key)` gives null for a missing key, and `TryParse` returns false for null.
4. For the symbols use `Split` with `StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries`.
5. If the list is not empty, throw with all names.

### Code
```cs
using System.Globalization;

Risk Load(Dictionary<string, string> values)
{
    var broken = new List<string>();

    if (!int.TryParse(values.GetValueOrDefault("MaxOrder"), NumberStyles.None, CultureInfo.InvariantCulture, out int maxOrder) || maxOrder <= 0)
        broken.Add("MaxOrder");

    if (!decimal.TryParse(values.GetValueOrDefault("MaxLoss"), NumberStyles.AllowDecimalPoint, CultureInfo.InvariantCulture, out decimal maxLoss) || maxLoss <= 0)
        broken.Add("MaxLoss");

    string[] symbols = (values.GetValueOrDefault("Symbols") ?? "")
        .Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
    if (symbols.Length == 0) broken.Add("Symbols");

    if (broken.Count > 0) throw new InvalidOperationException("Broken settings: " + string.Join(", ", broken));
    return new Risk(maxOrder, maxLoss, symbols);
}
```
Naming all problems at once saves the person who starts the service from fixing them one by one, with a restart in between.

## A log line you can search
easy | 3 | logging
kind: choice
part: Settings and logs

You want to find all rejected orders of one account in the logs of last week. Which line in the code makes this easy?

```choices
- `log.LogWarning($"Order {id} of {account} rejected: {reason}");` | Only text is stored. You would have to search with patterns and hope that nobody changes the sentence.
- `log.LogWarning("Order rejected: " + order);` | Text again, and it depends on what ToString prints.
- `Console.WriteLine("REJECTED " + account);` | No level, no time, no fields.
+ `log.LogWarning("Order {Id} of {Account} rejected: {Reason}", id, account, reason);` | Id, Account and Reason are stored as fields, next to the text.
```

### Question
What does the log system get in each case: one text, or a text and named values?

### Logic
1. `$"..."` builds the text before the log system sees it. The names are lost.
2. With placeholders the values travel apart, with the name from the braces.
3. The order of the values decides which belongs to which name.

### Code
Then `Account = "A17"` is a search in every log system. Never log passwords, tokens or full card numbers this way, or in any other.

## The limit per second
medium | 10 | fake clock, rate limit
part: Tests

An exchange accepts at most `max` orders in any period of one second. Write `OrderLimiter(clock, max)` with `TryTake()`: it returns `true` if an order may be sent now, and counts it. An order that was sent one second ago or longer does not count any more. Refused orders do not count at all. The time comes from `clock.GetUtcNow()`.

```cs given
public class ManualClock : TimeProvider
{
    private DateTimeOffset now = new(2026, 3, 2, 14, 30, 0, TimeSpan.Zero);
    public override DateTimeOffset GetUtcNow() => now;
    public void Advance(int ms) => now += TimeSpan.FromMilliseconds(ms);
}
```
```cs starter
public class OrderLimiter(TimeProvider clock, int max)
{
    private int sent;

    public bool TryTake()
    {
        sent++;
        return sent <= max;
    }
}
```
```cs tests
var clock = new ManualClock();
var limiter = new OrderLimiter(clock, 2);
limiter.TryTake() == true
clock.Advance(600);
limiter.TryTake() == true
clock.Advance(300);
limiter.TryTake() == false  // two in the last 900 ms
clock.Advance(100);
limiter.TryTake() == true  // the first is one second old now
limiter.TryTake() == false
clock.Advance(599);
limiter.TryTake() == false
clock.Advance(1);
limiter.TryTake() == true
```

### Question
Is one counter that is set to 0 every second enough? Think of two orders at 0.9 and two at 1.1 seconds.

### Logic
1. Keep the times of the last orders in a `Queue<DateTimeOffset>`.
2. At each call, first remove all that are one second old or older. They stand at the front.
3. If fewer than `max` are left, put the time of now into the queue and return `true`.
4. Otherwise return `false` and store nothing.

### Code
```cs
public class OrderLimiter(TimeProvider clock, int max)
{
    private readonly Queue<DateTimeOffset> sent = new();

    public bool TryTake()
    {
        DateTimeOffset now = clock.GetUtcNow();
        while (sent.Count > 0 && now - sent.Peek() >= TimeSpan.FromSeconds(1)) sent.Dequeue();
        if (sent.Count >= max) return false;
        sent.Enqueue(now);
        return true;
    }
}
```
With the real clock, this test would need two seconds and would fail now and then on a busy computer. With the manual one it needs no time and always gives the same answer. For production, use the monotonic `clock.GetTimestamp()`, because the clock of the wall can be set back.

## Write the test that finds the bug
hard | 9 | testing, borders
part: Tests

Now you are the tester. The rule: a fee is 0.005 per share, at least 1.00, at most 50.00. An order of 0 shares costs nothing. `Passes(fee)` gets a method that claims to follow this rule. Return `true` only if it is right. The checks will give you one right version and five with different bugs.

```cs starter
bool Passes(Func<int, decimal> fee)
{
    return fee(1000) == 5m;
}
```
```cs tests
Passes(q => q == 0 ? 0m : Math.Clamp(q * 0.005m, 1m, 50m)) == true  // the right one
Passes(q => Math.Clamp(q * 0.005m, 1m, 50m)) == false  // 0 shares cost 1
Passes(q => q == 0 ? 0m : Math.Max(q * 0.005m, 1m)) == false  // no upper limit
Passes(q => q == 0 ? 0m : Math.Min(q * 0.005m, 50m)) == false  // no lower limit
Passes(q => q == 0 ? 0m : Math.Clamp(Math.Round(q * 0.005m, 2), 1m, 50m)) == false  // rounds to the cent
Passes(q => q == 0 ? 0m : q <= 200 ? 1m : q > 5000 ? 50m : q * 0.005m) == false  // the upper limit starts too early
```

### Question
At which numbers of shares does the rule change? Which value on each side of these borders tells right from wrong?

### Logic
1. The lower limit ends at 200 shares, because 200 * 0.005 = 1. The upper one starts at 10,000.
2. Test 0, something small such as 10, a number just above 200 with a fraction of a cent (201 gives 1.005), one between 5,000 and 10,000, and a large one.
3. All of them have to be right: join them with `&&`.

### Code
```cs
bool Passes(Func<int, decimal> fee)
{
    return fee(0) == 0m
        && fee(1) == 1m
        && fee(200) == 1m
        && fee(201) == 1.005m
        && fee(9_999) == 49.995m
        && fee(10_000) == 50m
        && fee(1_000_000) == 50m;
}
```
One test in the middle of the range finds almost nothing. This is also the best way to check code that an AI has written: find the borders in the rule and test both sides of each.
