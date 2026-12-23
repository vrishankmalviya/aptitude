---
title: Money, numbers and time
about: Rounding, overflow, decimal or double, time zones: the small things that cost real money
minutes: 35
---
Wrong numbers in trading systems rarely come from hard formulas. They come from rounding, from a whole number that became too large, and from a time that was meant in New York and read in London. None of these mistakes throws an error. This module shows each of them, and what to write instead.

## Rounding

```cs run
Console.WriteLine($"{Math.Round(0.5m)} {Math.Round(1.5m)} {Math.Round(2.5m)}");
Console.WriteLine(Math.Round(2.5m, MidpointRounding.AwayFromZero));
Console.WriteLine(Math.Round(10.125m, 2));
Console.WriteLine(Math.Round(10.125m, 2, MidpointRounding.AwayFromZero));
Console.WriteLine($"{decimal.Floor(-1.5m)} {decimal.Ceiling(-1.5m)} {decimal.Truncate(-1.5m)}");
```
```out
0 2 2
3
10.12
10.13
-2 -1 -1
```

- If a number lies exactly in the middle, .NET rounds to the **even** neighbour: 0.5 to 0, 1.5 to 2, 2.5 to 2. This is called banker's rounding. Over many numbers the errors cancel out.
- Most people, invoices and SQL Server's `ROUND` go away from zero. Say it with `MidpointRounding.AwayFromZero`. If two systems round differently, the reports differ by cents and somebody searches for days.
- `Floor` goes down, `Ceiling` goes up, `Truncate` cuts towards zero.

Prices must lie on a tick. Divide by the tick, round to a whole number, multiply:

```cs run
decimal tick = 0.05m, price = 101.37m;
Console.WriteLine(decimal.Floor(price / tick) * tick);
Console.WriteLine(decimal.Ceiling(price / tick) * tick);
Console.WriteLine(Math.Round(price / tick) * tick);
```
```out
101.35
101.40
101.35
```

Round once, at the end. If you round every step and then add, the sum does not fit the total.

## Whole numbers that run over

```cs run
int shares = 50_000;
int priceInCents = 52_000;
Console.WriteLine(shares * priceInCents);
Console.WriteLine((long)shares * priceInCents);

try
{
    Console.WriteLine(checked(shares * priceInCents));
}
catch (OverflowException)
{
    Console.WriteLine("overflow found");
}
```
```out
-1694967296
2600000000
overflow found
```

- An `int` ends at 2,147,483,647. Above that it starts again at the negative end, without any error. C++ calls this undefined behaviour, in C# it is defined, and still wrong for you.
- `(long)shares` makes the multiplication itself a `long`. A cast around the whole expression would come too late.
- `checked(...)` throws instead of running over. A setting in the project file, `CheckForOverflowUnderflow`, does this everywhere.
- `decimal` always throws when it runs over. `double` becomes infinite.

## Decimal or double

| | `decimal` | `double` |
|---|---|---|
| Fractions | base ten, 28 digits, exact for prices | base two, about 15 to 17 digits |
| Speed | done in software | done by the processor, ten times faster or more |
| Not a number | does not exist, dividing by 0 throws | `NaN` and infinity |
| Use it for | prices, fees, cash, everything that is booked | returns, volatility, models, statistics |

```cs run
double sum = 0;
for (int i = 0; i < 10; i++) sum += 0.1;
Console.WriteLine(sum == 1.0);
Console.WriteLine(Math.Abs(sum - 1.0) < 1e-9);

double nan = 0.0 / 0.0;
Console.WriteLine($"{nan == nan} {double.IsNaN(nan)} {nan > 1} {nan <= 1}");
Console.WriteLine(1 / 0.0 > 1000);
```
```out
line 7: warning: Comparison made to same variable; did you mean to compare something else? (CS1718)
False
True
False True False False
True
```

- Never compare two doubles with `==` after a calculation. Ask whether they are close enough.
- `NaN` is not equal to anything, not even to itself, and every comparison with it is false. A limit check such as `if (risk > limit) Stop();` lets a NaN through. Write the check so that it asks for the good case: `if (!(risk <= limit)) Stop();`.
- A very fast system stores prices as a `long` with the number of ticks. That is exact and fast.

## Numbers as text

The same text can be two different numbers. In Germany the point separates thousands and the comma starts the cents:

```cs run
using System.Globalization;

var german = new NumberFormatInfo { NumberGroupSeparator = ".", NumberDecimalSeparator = "," };
Console.WriteLine(decimal.Parse("190.50", CultureInfo.InvariantCulture));
Console.WriteLine(decimal.Parse("190.50", german));
Console.WriteLine(1234.5m.ToString("N2", german));
Console.WriteLine(1234.5m.ToString("N2", CultureInfo.InvariantCulture));
```
```out
190.50
19050
1.234,50
1,234.50
```

If you say nothing, .NET takes the settings of the computer it runs on. `decimal.Parse(text)` works on your computer and reads a price a hundred times too high on a server with other settings, without an error.

- For everything that another program reads or writes, pass `CultureInfo.InvariantCulture`. It never changes: point for cents, comma for thousands.
- Settings of a user are only for the screen of this user.
- For a service, switch the settings off for the whole program with `<InvariantGlobalization>true</InvariantGlobalization>` in the project file.

## Moments in time

A date and a clock time are not enough to name a moment. "9:30" happens in New York and in London, five hours apart, and four in some weeks of March.

```cs run
var ny = TimeZoneInfo.FindSystemTimeZoneById("America/New_York");
var winter = new DateTimeOffset(2026, 3, 6, 14, 30, 0, TimeSpan.Zero);
var summer = new DateTimeOffset(2026, 3, 9, 14, 30, 0, TimeSpan.Zero);
Console.WriteLine($"{TimeZoneInfo.ConvertTime(winter, ny):yyyy-MM-dd HH:mm zzz}");
Console.WriteLine($"{TimeZoneInfo.ConvertTime(summer, ny):yyyy-MM-dd HH:mm zzz}");

var a = DateTimeOffset.Parse("2026-03-09T09:30:00-04:00");
var b = DateTimeOffset.Parse("2026-03-09T13:30:00Z");
Console.WriteLine(a == b);
Console.WriteLine($"{a.UtcDateTime:O}");
```
```out
2026-03-06 09:30 -05:00
2026-03-09 10:30 -04:00
True
2026-03-09T13:30:00.0000000Z
```

- `DateTimeOffset` holds the clock time **and** the distance to UTC, the common clock of the world. Two of them are equal if they mean the same moment.
- `DateTime` holds only the clock time and a weak hint where it belongs. Use it only for values that are UTC everywhere, and name them so: `sentUtc`.
- Store and send UTC. Convert to a local time zone only to show it, or to ask questions such as "is the exchange open?".
- A time zone is not a fixed number of hours. New York changes twice a year, on other days than Europe. `TimeZoneInfo` knows the rules.
- The format `O` writes a time so that every program can read it back.

| Type | For |
|---|---|
| `DateOnly` | a trading day, an expiry date |
| `TimeOnly` | 09:30, the opening time |
| `TimeSpan` | a length: 5 minutes |
| `Stopwatch` | measuring how long something takes |

`DateTime.UtcNow` can jump, because the computer corrects its clock. `Stopwatch` never jumps, so durations are measured with it.

# Practice

## To the even neighbour
easy | 3 | rounding
kind: trace
part: Rounding

What does this print?

```cs trace
Console.WriteLine(Math.Round(4.5m));
Console.WriteLine(Math.Round(5.5m));
Console.WriteLine(Math.Round(4.5m, MidpointRounding.AwayFromZero));
Console.WriteLine(Math.Round(4.51m));
Console.WriteLine(decimal.Truncate(-7.9m));
```
```out
4
6
5
5
-7
```

### Question
Which numbers lie exactly in the middle? The rule about even neighbours is only for them.

### Logic
1. 4.5 is in the middle of 4 and 5. The even one is 4.
2. 5.5 is in the middle of 5 and 6. The even one is 6.
3. Away from zero makes 5 of 4.5.
4. 4.51 is above the middle, so it goes to 5.
5. `Truncate` cuts the fraction off, so -7.9 becomes -7.

### Code
Python's `round` does the same as `Math.Round`. Excel and SQL Server go away from zero.

## A limit price on the tick
medium | 8 | rounding, ticks
part: Rounding

A model gives a price such as 101.37, but the exchange only accepts multiples of the tick. Write `ToTick(price, tick, isBuy)`. The rounded price must never be worse for you than the model price: a buy may not pay more, a sell may not receive less.

```cs starter
decimal ToTick(decimal price, decimal tick, bool isBuy)
{
    return Math.Round(price / tick) * tick;
}
```
```cs tests
ToTick(101.37m, 0.05m, true) == 101.35m
ToTick(101.37m, 0.05m, false) == 101.40m
ToTick(101.35m, 0.05m, true) == 101.35m  // already on a tick
ToTick(101.35m, 0.05m, false) == 101.35m
ToTick(101.39m, 0.05m, true) == 101.35m
ToTick(7.3m, 0.25m, false) == 7.5m
```

### Question
In which direction may the price of a buy move, and in which that of a sell?

### Logic
1. A buyer wants to pay less, so round down: `decimal.Floor`.
2. A seller wants to receive more, so round up: `decimal.Ceiling`.
3. In both cases: divide by the tick, round, multiply by the tick.

### Code
```cs
decimal ToTick(decimal price, decimal tick, bool isBuy)
{
    decimal ticks = price / tick;
    return (isBuy ? decimal.Floor(ticks) : decimal.Ceiling(ticks)) * tick;
}
```
With `double` the same code fails on 101.35: divided by 0.05 it can come out as 2026.9999999999998, and `Floor` then moves the price by a whole tick.

## Three accounts, no lost cent
hard | 12 | rounding, allocation
part: Rounding

A fill is split between accounts by weight, and the parts must add up to the total, to the cent. Write `Allocate(total, weights)`:

- each account first gets its share, rounded **down** to the cent
- the cents that are left go one by one to the accounts whose shares lost most by rounding. Equal losses: the earlier account first

`total` is at least 0 and has at most two decimals. The weights are whole numbers above 0.

```cs starter
decimal[] Allocate(decimal total, int[] weights)
{
    var parts = new decimal[weights.Length];
    return parts;
}
```
```cs tests
Allocate(100m, [1, 1, 1]) == [33.34m, 33.33m, 33.33m]
Allocate(0.05m, [1, 1]) == [0.03m, 0.02m]
Allocate(10m, [3, 7]) == [3m, 7m]
Allocate(1m, [1, 1, 4]) == [0.17m, 0.17m, 0.66m]  // 0.1666, 0.1666, 0.6666: all lost the same
Allocate(100m, [5, 3, 3]) == [45.46m, 27.27m, 27.27m]
Allocate(99.99m, [1, 2, 3, 4]).Sum() == 99.99m
Allocate(0m, [1, 2]) == [0m, 0m]
```

### Question
After rounding down, how many cents are missing in total? How do you find out who lost most?

### Logic
1. For each account the exact share is `total * weight / sum of weights`. Round it down to the cent: `decimal.Floor(exact * 100) / 100`.
2. The loss is exact minus rounded. Keep it.
3. The rest is `total` minus the sum of all parts. It is less than one cent per account.
4. Sort the indexes by loss, largest first. `OrderByDescending` keeps equal ones in their order.
5. Give one cent each to the first ones, until the rest is used up.

### Code
```cs
decimal[] Allocate(decimal total, int[] weights)
{
    decimal all = weights.Sum();
    var exact = weights.Select(w => total * w / all).ToArray();
    var parts = exact.Select(e => decimal.Floor(e * 100m) / 100m).ToArray();
    int cents = (int)((total - parts.Sum()) * 100m);
    var order = Enumerable.Range(0, weights.Length).OrderByDescending(i => Math.Round(exact[i] - parts[i], 12));
    foreach (int i in order.Take(cents)) parts[i] += 0.01m;
    return parts;
}
```
The losses are rounded to 12 digits before they are compared, because 1/3 of a cent has no exact form in base ten, and two equal losses could differ in the last digit.

## The position that turned negative
easy | 5 | overflow
kind: bug
part: Whole numbers that run over

`TotalCents` adds up quantity times price in cents. For a large order the report shows a negative value. Click the wrong line, then fix it.

```cs buggy
long TotalCents((int quantity, int cents)[] fills)
{
    long total = 0;
    foreach (var (quantity, cents) in fills)
    {
        total += quantity * cents; //!bug
    }
    return total;
}
```
```cs tests
TotalCents([(100, 19025)]) == 1902500L
TotalCents([(50_000, 52_000)]) == 2_600_000_000L
TotalCents([(1_000_000, 90_000), (-1_000_000, 90_000)]) == 0L
TotalCents([]) == 0L
```

### Question
`total` is a `long`, so there is enough room in it. But which type does `quantity * cents` have?

### Logic
1. `int` times `int` is an `int`. It runs over before it is added to the `long`.
2. Make one of the two a `long`. Then the multiplication is done with `long`.

### Code
```cs
long TotalCents((int quantity, int cents)[] fills)
{
    long total = 0;
    foreach (var (quantity, cents) in fills)
    {
        total += (long)quantity * cents;
    }
    return total;
}
```
Look for the same pattern in `TimeSpan.FromMilliseconds(days * 24 * 3600 * 1000)`: 25 days in milliseconds are too many for an `int`.

## Around the corner
easy | 4 | overflow
kind: trace
part: Whole numbers that run over

What does this print?

```cs trace
byte b = 250;
b += 10;
Console.WriteLine(b);
int max = int.MaxValue;
Console.WriteLine(max + 1 < 0);
Console.WriteLine((long)max + 1 < 0);
uint u = 3;
Console.WriteLine(u - 5 > 0);
```
```out
4
True
False
True
```

### Question
A `byte` holds 0 to 255. What comes after 255? And can a `uint` be negative?

### Logic
1. 250 + 10 is 260. After 255 it starts again at 0, so 260 becomes 4.
2. The largest `int` plus 1 is the smallest one, which is negative.
3. As a `long` there is room.
4. `u` is a `uint`, a whole number without a sign. 3 minus 5 becomes a huge positive number.

### Code
This is why quantities are `int` or `long` in C# even if they can never be negative: a mistake shows up as a negative number and not as four billion.

## Which number type
easy | 4 | decimal, double
kind: match
part: Decimal or double
labels: decimal | double | long

Which type fits?

```pairs
The fee that is booked to an account => decimal | Booked money must be exact to the cent.
The volatility of 250 daily returns => double | A statistic. It is an estimate anyway, and square roots need double.
The number of shares traded worldwide in a year => long | A whole number, far too large for an int.
The input of a pricing model with exp and sqrt => double | The functions of Math work on double.
A price in a matching engine, counted in ticks => long | Exact and as fast as a number can be.
The cash balance of a fund => decimal | Exact, and it throws instead of running over.
```

### Question
Is it booked money, an estimate, or a count?

### Logic
1. Money that somebody checks to the cent: decimal.
2. Mathematics: double.
3. Things you count, also ticks: long.

### Code
At the border between both worlds, write the change down: `(double)price` when a price goes into a model, `(decimal)value` and a rounding when a result becomes a price.

## The limit that NaN walks through
medium | 6 | nan, risk
kind: bug
part: Decimal or double

`Allowed` should refuse every order whose risk is above the limit. When a price was missing, the risk was `NaN`, and the order was sent. The method must refuse whenever the risk is not a normal number, and everything when the limit is negative. Click the wrong line, then fix it.

```cs buggy
bool Allowed(double risk, double limit)
{
    if (limit < 0) return false;
    if (risk > limit) return false; //!bug
    return true;
}
```
```cs tests
Allowed(5, 10) == true
Allowed(10, 10) == true
Allowed(0, 0) == true
Allowed(-5, -1) == false
Allowed(10.5, 10) == false
Allowed(double.NaN, 10) == false
Allowed(double.PositiveInfinity, 10) == false
Allowed(double.NegativeInfinity, 10) == false  // also not a normal number
```

### Question
What does `NaN > 10` give? And what does `NaN <= 10` give?

### Logic
1. Both are false. So the code that asks "is it bad?" gets a no.
2. `double.IsFinite(risk)` is true only for normal numbers. Refuse if it is not.
3. Then compare with the limit.

### Code
```cs
bool Allowed(double risk, double limit)
{
    if (limit < 0) return false;
    if (!double.IsFinite(risk) || risk > limit) return false;
    return true;
}
```
`if (!(risk <= limit))` alone would catch the NaN, but not minus infinity. In a risk check, ask for what is good and refuse the rest.

## A price a hundred times too high
easy | 3 | culture, parsing
kind: choice
part: Numbers as text

A service reads `190.50` from a file with `decimal.Parse(text)`. On the laptop of the developer all is well. On a server in Frankfurt the price is 19050. What is the right fix?

```choices
- Replace the point by a comma before parsing | Then it works in Frankfurt and breaks everywhere else.
- Divide by 100 when the price looks too high | You cannot know what looks too high for a symbol you do not know.
+ Parse with `CultureInfo.InvariantCulture` | The file has one fixed format, so the code should name it.
- Set the server to English | It helps until somebody installs the next server.
```

### Question
Who decides how the number in the file is written: the file, or the computer that reads it?

### Logic
1. The format belongs to the file. It is the same on every computer.
2. Without a culture, `Parse` uses the settings of the computer.
3. So name the format in the code.

### Code
The other direction has the same bug: `$"{price}"` in a file or in SQL text writes `190,50` in Frankfurt. Use `price.ToString(CultureInfo.InvariantCulture)`, or `string.Create(CultureInfo.InvariantCulture, $"...")`.

## Only what the format allows
medium | 7 | culture, parsing
part: Numbers as text

A price in a file has digits and at most one point, nothing else. Write `ReadPrice(text)`, which returns the price or `null`. By default, `decimal.TryParse` also accepts spaces, signs and commas between thousands. Here they mean that something is wrong with the file. A price of 0 is `null` as well.

```cs starter
using System.Globalization;

decimal? ReadPrice(string? text)
{
    return decimal.TryParse(text, out decimal price) ? price : null;
}
```
```cs tests
ReadPrice("190.50") == 190.50m
ReadPrice("7") == 7m
ReadPrice("0.01") == 0.01m
ReadPrice("190,50") == null  // read as 19050 by the default
ReadPrice("1,190.50") == null
ReadPrice(" 190.50") == null
ReadPrice("-190.50") == null
ReadPrice("1.2.3") == null
ReadPrice("0.00") == null
ReadPrice("") == null
ReadPrice(null) == null
```

### Question
What does the starter make of `190,50`? How can you tell `TryParse` what is allowed?

### Logic
1. `TryParse` has a second form with `NumberStyles` and a culture.
2. `NumberStyles.AllowDecimalPoint` allows digits and one point, and nothing else.
3. Then check that the price is above 0.

### Code
```cs
using System.Globalization;

decimal? ReadPrice(string? text)
{
    bool ok = decimal.TryParse(text, NumberStyles.AllowDecimalPoint, CultureInfo.InvariantCulture, out decimal price);
    return ok && price > 0 ? price : null;
}
```
The comma is the dangerous case. With the default, `190,50` is a valid number, 19050, because .NET does not check that a comma is followed by three digits.

## Is New York open
medium | 9 | time zones
part: Moments in time

Write `IsOpen(moment)` for a `DateTimeOffset` in any time zone. The exchange is open from Monday to Friday, from 9:30 (included) to 16:00 (not included), New York time. Ignore holidays.

```cs starter
bool IsOpen(DateTimeOffset moment)
{
    var time = moment.TimeOfDay;
    return time >= new TimeSpan(9, 30, 0) && time < new TimeSpan(16, 0, 0);
}
```
```cs tests
DateTimeOffset Utc(string s) => DateTimeOffset.Parse(s + "Z", System.Globalization.CultureInfo.InvariantCulture);
IsOpen(Utc("2026-01-05T14:30:00")) == true  // winter, 9:30 in New York
IsOpen(Utc("2026-01-05T13:45:00")) == false  // 8:45
IsOpen(Utc("2026-07-06T13:45:00")) == true  // summer, 9:45
IsOpen(Utc("2026-07-06T20:00:00")) == false  // 16:00 sharp
IsOpen(Utc("2026-07-06T19:59:59")) == true
IsOpen(Utc("2026-07-04T15:00:00")) == false  // a Saturday
IsOpen(DateTimeOffset.Parse("2026-01-05T15:30:00+01:00")) == true  // given in Paris time
IsOpen(Utc("2026-03-09T13:30:00")) == true  // the first Monday of summer time
```

### Question
The rule is written in New York time. What has to happen to the moment before you can use it?

### Logic
1. Get the zone: `TimeZoneInfo.FindSystemTimeZoneById("America/New_York")`.
2. Convert: `TimeZoneInfo.ConvertTime(moment, zone)`. The result has the clock time and the weekday of New York.
3. Check the weekday, then the time.

### Code
```cs
bool IsOpen(DateTimeOffset moment)
{
    var zone = TimeZoneInfo.FindSystemTimeZoneById("America/New_York");
    DateTimeOffset local = TimeZoneInfo.ConvertTime(moment, zone);
    if (local.DayOfWeek is DayOfWeek.Saturday or DayOfWeek.Sunday) return false;
    var time = local.TimeOfDay;
    return time >= new TimeSpan(9, 30, 0) && time < new TimeSpan(16, 0, 0);
}
```
The weekday must come from the local time too: Sunday evening in New York is Monday in UTC. Subtracting 5 hours by hand is right in winter and wrong in summer.

## The log that cannot be sorted
medium | 4 | time, utc
kind: choice
part: Moments in time

A service writes `DateTime.Now` into the database. It runs in London. On the last Sunday of October, orders of the night are in the wrong order. What is the best way to store times?

```choices
- `DateTime.Now`, and an extra column for the order | Then you have two truths, and every other table has the same problem.
- `DateTime.Now.AddHours(1)` in summer | You would build the rules of time zones by hand, and get the one repeated hour wrong anyway.
+ `DateTimeOffset.UtcNow`, and convert only for the screen | UTC has no summer time, so it only goes forward.
- A text such as `25.10.2026 01:30` | It loses the zone, and texts of this form do not even sort by date.
```

### Question
What happens to the clocks in London in that night, and which times of the day exist twice?

### Logic
1. At 2:00 the clock goes back to 1:00. Everything between 1:00 and 2:00 happens twice.
2. A local time without an offset cannot say which of the two it means.
3. UTC does not have this hour twice.

### Code
In SQL Server the matching types are `datetimeoffset` and, for UTC, `datetime2`. The old `datetime` rounds to about 3 milliseconds, which is too coarse for orders.

## Which type for which time
easy | 3 | time types
kind: match
part: Moments in time
labels: DateOnly | DateTimeOffset | TimeSpan | Stopwatch

Which type fits?

```pairs
The expiry date of an option => DateOnly | A calendar day without a clock time. No time zone can move it.
The moment an order was sent => DateTimeOffset | A point in time that means the same everywhere.
How long orders stay valid: 30 seconds => TimeSpan | A length, not a point.
How long a method took, in microseconds => Stopwatch | A clock that never jumps, made for measuring.
The day a dividend is paid => DateOnly | Again only a day.
```

### Question
Is it a day, a point in time, a length, or a measurement?

### Logic
1. A day: `DateOnly`.
2. A point: `DateTimeOffset`.
3. A length that is given: `TimeSpan`. A length that is measured: `Stopwatch`.

### Code
A day stored as a `DateTime` at midnight is a classic bug: converted from one zone to another it becomes 19:00 of the day before.
