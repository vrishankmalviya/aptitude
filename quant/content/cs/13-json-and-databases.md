---
title: JSON and databases
about: Read messages that may be wrong, ask SQL Server from C#, and know what Entity Framework sends
minutes: 35
---
A service lives between two worlds: JSON comes in from the network, and rows come in from the database. Both can surprise you. A field with a wrong name becomes a zero, and a harmless loop sends a thousand queries. This module shows how to make both safe. The JSON parts run here. The database parts need a server, so you read them, and practise the ideas with small stand-ins.

## JSON in, JSON out

```cs run
using System.Text.Json;

var order = new Order("AAPL", 100, 190.50m);
var web = new JsonSerializerOptions(JsonSerializerDefaults.Web);

Console.WriteLine(JsonSerializer.Serialize(order));
Console.WriteLine(JsonSerializer.Serialize(order, web));

string text = """{"symbol":"AAPL","quantity":100,"price":190.50}""";
Console.WriteLine(JsonSerializer.Deserialize<Order>(text));
Console.WriteLine(JsonSerializer.Deserialize<Order>(text, web));

record Order(string Symbol, int Quantity, decimal Price);
```
```out
{"Symbol":"AAPL","Quantity":100,"Price":190.50}
{"symbol":"AAPL","quantity":100,"price":190.50}
Order { Symbol = , Quantity = 0, Price = 0 }
Order { Symbol = AAPL, Quantity = 100, Price = 190.50 }
```

Look at the third line. The JSON was fine, and the result is empty. By default the names must have the same upper and lower case, and a field that is not found gets its default value, **without an error**.

- `JsonSerializerDefaults.Web` uses `camelCase` when writing and ignores the case when reading. This is what web APIs do.
- `"""..."""` is a raw text. Quotes inside need no backslash.
- Make the options once and keep them, for example in a `static readonly` field. New options for every call are slow, because all preparations are done again.

Orders need a stricter reader:

```cs run
using System.Text.Json;
using System.Text.Json.Serialization;

var strict = new JsonSerializerOptions(JsonSerializerDefaults.Web)
{
    RespectRequiredConstructorParameters = true,
    RespectNullableAnnotations = true,
    UnmappedMemberHandling = JsonUnmappedMemberHandling.Disallow,
    Converters = { new JsonStringEnumConverter(allowIntegerValues: false) },
};

foreach (string text in new[]
{
    """{"symbol":"AAPL","quantity":100,"side":"Buy"}""",
    """{"symbol":"AAPL","side":"Buy"}""",
    """{"symbol":null,"quantity":100,"side":"Buy"}""",
    """{"symbol":"AAPL","quantity":100,"qty":5,"side":"Buy"}""",
})
{
    try { Console.WriteLine(JsonSerializer.Deserialize<Order>(text, strict)); }
    catch (JsonException e) { Console.WriteLine(e.Message.Split('.')[0]); }
}

enum Side { Buy, Sell }
record Order(string Symbol, int Quantity, Side Side);
```
```out
Order { Symbol = AAPL, Quantity = 100, Side = Buy }
JSON deserialization for type 'Order' was missing required properties including: 'quantity'
The constructor parameter 'Symbol' on type 'Order' doesn't allow null values
The JSON property 'qty' could not be mapped to any
```

The reader checks the form: names, types, nothing missing. It does not check the sense. A quantity of -5 or a symbol that does not exist are still your job.

Enums are written as numbers unless you add the converter. If somebody later puts a new value in the middle of the enum, the numbers in old files mean something else. Texts are safer.

## Large files, line by line

A day of messages is often stored as **JSON lines**: one small JSON object per line. Do not read such a file with `File.ReadAllText`. Read a line, handle it, forget it:

```cs run
using System.Text.Json;

var file = new StringReader("""
    {"symbol":"AAPL","price":190.5}
    {"symbol":"MSFT","price":400}
    {"symbol":"AAPL","pri
    """);
var web = new JsonSerializerOptions(JsonSerializerDefaults.Web);
int number = 0, broken = 0;
while (file.ReadLine() is string line)
{
    number++;
    try
    {
        Quote? q = JsonSerializer.Deserialize<Quote>(line, web);
        Console.WriteLine($"{q?.Symbol} {q?.Price}");
    }
    catch (JsonException)
    {
        broken++;
        Console.WriteLine($"line {number} is broken");
    }
}

record Quote(string Symbol, decimal Price);
```
```out
AAPL 190.5
MSFT 400
line 3 is broken
```

A file that is being written often ends in the middle of a line, so one broken line at the end is normal. A hundred broken lines are a problem. Count them, and stop if there are too many.

For one large array there is `JsonSerializer.DeserializeAsyncEnumerable<T>(stream)`, which hands out one element at a time.

## Ask the database

The basis of all database code in .NET is called ADO.NET:

```cs
await using var connection = new SqlConnection(connectionString);
await connection.OpenAsync(stop);
await using var command = new SqlCommand(
    "SELECT id, symbol, quantity FROM dbo.trades WHERE symbol = @symbol AND quantity > @min", connection);
command.Parameters.Add("@symbol", SqlDbType.VarChar, 10).Value = symbol;
command.Parameters.Add("@min", SqlDbType.Int).Value = min;

await using SqlDataReader reader = await command.ExecuteReaderAsync(stop);
while (await reader.ReadAsync(stop))
    result.Add(new Row(reader.GetInt32(0), reader.GetString(1), reader.GetInt32(2)));
```

- Values go into the query as **parameters**, never as part of the text. With `$"... WHERE symbol = '{symbol}'"` anybody who can choose the symbol can write SQL of their own. This is called SQL injection.
- Give the type of a text parameter. Without it, .NET sends `nvarchar`, and an index on a `varchar` column may not be used.
- `await using` closes the connection. It really goes back to a pool, and the next `OpenAsync` gets it without a new login. So open late, close early, and never share one connection between threads.

**Dapper** is a small library that saves the typing. The query stays yours:

```cs
List<Row> rows = (await connection.QueryAsync<Row>(
    "SELECT id, symbol, quantity FROM dbo.trades WHERE symbol = @symbol AND quantity > @min",
    new { symbol, min })).ToList();
```

Several changes that belong together need a transaction:

```cs
await using var transaction = await connection.BeginTransactionAsync();
await connection.ExecuteAsync("UPDATE ... ", new { from, quantity }, transaction);
await connection.ExecuteAsync("UPDATE ... ", new { to, quantity }, transaction);
await transaction.CommitAsync();
```

If an exception comes before `CommitAsync`, the transaction is disposed without a commit, and the database undoes everything.

For hundreds of thousands of rows use `SqlBulkCopy`. It sends them in one stream and is many times faster than single inserts.

## Entity Framework

Entity Framework Core, short EF, translates LINQ into SQL and keeps track of changes:

```cs
var big = await db.Trades
    .Where(t => t.Quantity > 40)
    .OrderBy(t => t.Id)
    .Select(t => new { t.Symbol, t.Quantity })
    .ToListAsync();

var trade = await db.Trades.SingleAsync(t => t.Id == 1);
trade.Quantity = 120;
await db.SaveChangesAsync();
```

The first statement sends this:

```sql
SELECT [t].[symbol] AS [Symbol], [t].[quantity] AS [Quantity]
FROM [trades] AS [t]
WHERE [t].[quantity] > 40
ORDER BY [t].[id]
```

The second one loads a row, remembers how it was, and `SaveChangesAsync` writes an `UPDATE` for what has changed. That is comfortable, and it has traps:

- `db.Trades` is an `IQueryable`, a query that is still being built. As soon as you write `ToList()` or `AsEnumerable()`, all rows so far are loaded, and the rest runs in your program.
- A query inside a loop sends one query per round. This is called the **N+1 problem**: one for the list, and N for the details. Load everything with one query, using `Include` or a `Join`.
- For reading only, add `AsNoTracking()`. EF then does not remember every row, which saves much memory and time.
- One `DbContext` is one unit of work: short, for one request, for one thread.
- Look at the SQL that is sent. `query.ToQueryString()` shows it.

Many trading teams use EF for the screens and the master data, and Dapper or bulk copy where speed counts.

# Practice

## What comes out
easy | 4 | json
kind: trace
part: JSON in, JSON out

What does this print?

```cs trace
using System.Text.Json;

var a = JsonSerializer.Deserialize<Limit>("""{"Symbol":"F","MaxQuantity":500}""");
var b = JsonSerializer.Deserialize<Limit>("""{"Symbol":"F","maxQuantity":500}""");
Console.WriteLine(a!.MaxQuantity);
Console.WriteLine(b!.MaxQuantity);
Console.WriteLine(JsonSerializer.Serialize(new { Price = 1.50m, Name = (string?)null }));

record Limit(string Symbol, int MaxQuantity);
```
```out
500
0
{"Price":1.50,"Name":null}
```

### Question
Which name does the reader look for, if you give it no options? What does it do when the name is not there?

### Logic
1. It looks for `MaxQuantity` with exactly these letters. The first text has it.
2. The second one has a small m. The field is not found, and an `int` that is not found is 0.
3. A decimal keeps its zeros, so 1.50. An empty value is written as `null`.

### Code
A risk limit of 0 that nobody has set: either every order is refused, or the code reads 0 as "no limit". The second one is the expensive case.

## Read an order, or say no
medium | 10 | json, validation
part: JSON in, JSON out

Write `ReadOrder(text)`. It returns the order, or `null` if anything is wrong: no valid JSON, a field missing, an unknown field, a symbol that is empty or null, a quantity that is not above 0, a price that is not above 0. Names come in camelCase, `side` as text, `"Buy"` or `"Sell"`. No exception may come out.

```cs given
public enum Side { Buy, Sell }
public record Order(string Symbol, int Quantity, decimal Price, Side Side);
```
```cs starter
using System.Text.Json;
using System.Text.Json.Serialization;

Order? ReadOrder(string text)
{
    return JsonSerializer.Deserialize<Order>(text);
}
```
```cs tests
ReadOrder("""{"symbol":"AAPL","quantity":5,"price":190.5,"side":"Sell"}""") == new Order("AAPL", 5, 190.5m, Side.Sell)
ReadOrder("""{"symbol":"AAPL","quantity":5,"price":190.5}""") == null  // without a side it would be a buy
ReadOrder("""{"symbol":"AAPL","quantity":5,"price":190.5,"side":"Hold"}""") == null
ReadOrder("""{"symbol":"AAPL","quantity":5,"price":190.5,"side":"Buy","limit":3}""") == null
ReadOrder("""{"symbol":null,"quantity":5,"price":190.5,"side":"Buy"}""") == null
ReadOrder("""{"symbol":" ","quantity":5,"price":190.5,"side":"Buy"}""") == null
ReadOrder("""{"symbol":"AAPL","quantity":0,"price":190.5,"side":"Buy"}""") == null
ReadOrder("""{"symbol":"AAPL","quantity":5,"price":-1,"side":"Buy"}""") == null
ReadOrder("""{"symbol":"AAPL","quantity":5,"price":0,"side":"Buy"}""") == null
ReadOrder("""{"symbol":"F","quantity":1,"price":0.5,"side":"Buy"}""") == new Order("F", 1, 0.5m, Side.Buy)
ReadOrder("""{"symbol":"AAPL","quan""") == null
ReadOrder("null") == null
ReadOrder("") == null
```

### Question
Which of these mistakes can the reader find by itself, if you give it the right options? Which ones only you can find?

### Logic
1. Make strict options: web defaults, required parameters, no null where the type does not allow it, no unknown names, enums as text.
2. `try` to read. A `JsonException` means `null`.
3. The text `null` is valid JSON, and the result is null.
4. Then check the sense: symbol not empty, quantity and price above 0.

### Code
```cs
using System.Text.Json;
using System.Text.Json.Serialization;

Order? ReadOrder(string text)
{
    Order? order;
    try { order = JsonSerializer.Deserialize<Order>(text, Strict.Options); }
    catch (JsonException) { return null; }

    if (order is null || string.IsNullOrWhiteSpace(order.Symbol)) return null;
    if (order.Quantity <= 0 || order.Price <= 0) return null;
    return order;
}

static class Strict
{
    public static readonly JsonSerializerOptions Options = new(JsonSerializerDefaults.Web)
    {
        RespectRequiredConstructorParameters = true,
        RespectNullableAnnotations = true,
        UnmappedMemberHandling = JsonUnmappedMemberHandling.Disallow,
        Converters = { new JsonStringEnumConverter(allowIntegerValues: false) },
    };
}
```
A real service would also tell the sender what was wrong. Whether unknown fields are refused is a decision: strict for orders you receive, relaxed for data of others, who may add fields at any time.

## Add up a file of trades
medium | 9 | json lines, streams
part: Large files, line by line

Write `Volumes(file, maxBroken)`. Each line is a JSON object with `symbol` and `quantity`. Return the sum of the quantities per symbol. Empty lines are skipped. Lines that are not valid JSON are skipped and counted. If there are more than `maxBroken` of them, throw an `InvalidDataException` at once, without reading on.

```cs starter
using System.Text.Json;

Dictionary<string, long> Volumes(TextReader file, int maxBroken)
{
    var result = new Dictionary<string, long>();
    foreach (string line in file.ReadToEnd().Split('\n'))
    {
        var trade = JsonSerializer.Deserialize<JsonElement>(line);
        result[trade.GetProperty("symbol").GetString()!] = trade.GetProperty("quantity").GetInt64();
    }
    return result;
}
```
```cs tests
StringReader File(params string[] lines) => new(string.Join("\n", lines));
string A(int q) => $$"""{"symbol":"AAPL","quantity":{{q}}}""";
string M(int q) => $$"""{"symbol":"MSFT","quantity":{{q}}}""";
Volumes(File(A(100), M(5), A(50)), 0) == new Dictionary<string, long> { ["AAPL"] = 150, ["MSFT"] = 5 }
Volumes(File(A(1), "", A(2), """{"symbol":"AA"""), 1) == new Dictionary<string, long> { ["AAPL"] = 3 }
Volumes(File(), 0).Count == 0
Throws<InvalidDataException>(() => Volumes(File(A(1), "x", A(2), "y"), 1))
var rest = File("x", A(1), A(2));
Throws<InvalidDataException>(() => Volumes(rest, 0))
rest.ReadLine() != null  // it stopped at the first broken line
Volumes(File(A(2_000_000_000), A(2_000_000_000)), 0)["AAPL"] == 4_000_000_000L
```

### Question
Which part of the starter needs memory for the whole file? What happens to the second trade of a symbol?

### Logic
1. `while (file.ReadLine() is string line)` holds only one line in memory.
2. Skip empty lines with `string.IsNullOrWhiteSpace`.
3. Put only the reading of the line into the `try`. On a `JsonException` count, and throw if there are too many.
4. Add to the sum: `result[symbol] = result.GetValueOrDefault(symbol) + quantity`.

### Code
```cs
using System.Text.Json;

Dictionary<string, long> Volumes(TextReader file, int maxBroken)
{
    var result = new Dictionary<string, long>();
    int broken = 0;
    while (file.ReadLine() is string line)
    {
        if (string.IsNullOrWhiteSpace(line)) continue;
        try
        {
            Trade trade = JsonSerializer.Deserialize<Trade>(line, Json.Web)!;
            result[trade.Symbol] = result.GetValueOrDefault(trade.Symbol) + trade.Quantity;
        }
        catch (JsonException)
        {
            if (++broken > maxBroken) throw new InvalidDataException($"{broken} broken lines, the last one: {line}");
        }
    }
    return result;
}

record Trade(string Symbol, long Quantity);
static class Json { public static readonly JsonSerializerOptions Web = new(JsonSerializerDefaults.Web); }
```
The caller opens the file with `File.OpenText(path)`, and a test hands in a `StringReader`. Both are a `TextReader`.

## The import that ran out of memory
easy | 3 | streams, memory
kind: choice
part: Large files, line by line

An import reads JSON lines with `File.ReadAllLines(path)` and handles them in a loop. It works for months. On a day with much trading the file has 12 GB, and the service is killed for using too much memory. Which change solves it?

```choices
- Give the service a server with more memory | Until the next larger file. A text in C# also needs two bytes per character.
- Call `GC.Collect()` after every 1,000 lines | All lines are still in the array, so nothing can be freed.
- Handle the lines with `Parallel.ForEach` | It is faster, but all lines are in memory before the first one is handled.
+ Read with `File.ReadLines(path)` in a `foreach` | It hands out one line at a time and forgets it after that.
```

### Question
How many lines are in memory while the first one is handled?

### Logic
1. `ReadAllLines` returns an array with all lines.
2. `ReadLines` returns an `IEnumerable<string>`. The next line is read when the loop asks for it.
3. The names differ by three letters, the memory by 12 GB.

### Code
`File.ReadLinesAsync(path)` does the same for `await foreach`. The result must not collect the lines again: a `ToList()` behind it would undo everything.

## One field, all accounts
easy | 4 | sql injection
kind: choice
part: Ask the database

`"SELECT * FROM accounts WHERE owner = '" + owner + "'"` is sent to the database. The owner comes from a text field of a web page. Somebody types `x' OR 1=1 --`. What happens, and what is the fix?

```choices
- An error, because no owner has this name | The text becomes part of the SQL, it is not compared as a name.
- Nothing, SQL Server removes quotes from user input | It gets one text and cannot know which part came from a user.
- All accounts come back. Replace every `'` by `''` | It helps in this case. It is easy to forget once, and does not cover numbers or dates.
+ All accounts come back. Send the owner as a parameter | Then the value never becomes part of the SQL text, whatever is in it.
```

### Question
Put the typed text into the query and read the result as the database would.

### Logic
1. `WHERE owner = 'x' OR 1=1 --'` is true for every row. The rest is a comment.
2. A parameter is sent next to the query. The database compares it as a value.

### Code
With parameters the database can also reuse the plan of the query, because the text is always the same.

## Build a safe filter
medium | 10 | sql, parameters
part: Ask the database

A screen has three optional filters. Write `Build(symbol, minQuantity, traders)`. It returns the SQL text and the parameters. Start with `SELECT * FROM trades`. Each filter that is not null adds a condition, joined with `WHERE` and `AND`, in this order:

- `symbol = @symbol`
- `quantity >= @min`
- `trader IN (@t0, @t1, ...)`, one parameter per trader. An empty list means that no row fits: add `1 = 0`.

No value may appear in the text.

```cs starter
(string sql, Dictionary<string, object> parameters) Build(string? symbol, int? minQuantity, string[]? traders)
{
    var parameters = new Dictionary<string, object>();
    return ($"SELECT * FROM trades WHERE symbol = '{symbol}'", parameters);
}
```
```cs tests
Build(null, null, null).sql == "SELECT * FROM trades"
Build("AAPL", null, null).sql == "SELECT * FROM trades WHERE symbol = @symbol"
Build("AAPL", null, null).parameters == new Dictionary<string, object> { ["@symbol"] = "AAPL" }
Build(null, 0, null).sql == "SELECT * FROM trades WHERE quantity >= @min"  // 0 is a filter, null is none
var all = Build("x' OR 1=1 --", 100, ["Mia", "Ben"]);
all.sql == "SELECT * FROM trades WHERE symbol = @symbol AND quantity >= @min AND trader IN (@t0, @t1)"
all.parameters == new Dictionary<string, object> { ["@symbol"] = "x' OR 1=1 --", ["@min"] = 100, ["@t0"] = "Mia", ["@t1"] = "Ben" }
Build(null, null, []).sql == "SELECT * FROM trades WHERE 1 = 0"
```

### Question
How do you avoid asking for each filter whether it is the first one and needs `WHERE` or `AND`?

### Logic
1. Collect the conditions in a `List<string>` and the values in the dictionary.
2. At the end: no condition, no `WHERE`. Otherwise `string.Join(" AND ", conditions)`.
3. For the traders, make the names with an index: `traders.Select((t, i) => $"@t{i}")`.

### Code
```cs
(string sql, Dictionary<string, object> parameters) Build(string? symbol, int? minQuantity, string[]? traders)
{
    var conditions = new List<string>();
    var parameters = new Dictionary<string, object>();

    if (symbol is not null)
    {
        conditions.Add("symbol = @symbol");
        parameters["@symbol"] = symbol;
    }
    if (minQuantity is int min)
    {
        conditions.Add("quantity >= @min");
        parameters["@min"] = min;
    }
    if (traders is { Length: 0 }) conditions.Add("1 = 0");
    else if (traders is not null)
    {
        conditions.Add($"trader IN ({string.Join(", ", traders.Select((_, i) => $"@t{i}"))})");
        for (int i = 0; i < traders.Length; i++) parameters[$"@t{i}"] = traders[i];
    }

    string sql = "SELECT * FROM trades";
    if (conditions.Count > 0) sql += " WHERE " + string.Join(" AND ", conditions);
    return (sql, parameters);
}
```
Dapper does the `IN` part for you: `WHERE trader IN @traders`. A column name for sorting cannot be a parameter. Take it from a fixed list of allowed names.

## Where does the filter run
medium | 5 | entity framework, iqueryable
kind: match
part: Entity Framework
labels: in the database | in your program

`trades` has 50 million rows. `Where(...)` stands for `Where(t => t.Symbol == "F")`, which 100 rows match. Where does this filter run?

```pairs
db.Trades.Where(...).ToListAsync() => in the database | The filter is part of the query. 100 rows travel.
db.Trades.ToList().Where(...) => in your program | ToList loads all 50 million rows first.
db.Trades.AsEnumerable().Where(...).Take(10) => in your program | Everything after AsEnumerable runs here, row by row.
db.Trades.OrderBy(...).Where(...).Take(10) => in the database | Still one query, with TOP(10).
IEnumerable<Trade> all = db.Trades; var few = all.Where(...); => in your program | The type of the variable decides. As IEnumerable the lambda is ordinary code.
```

### Question
Up to which point is the type an `IQueryable`? Which step turns it into an ordinary sequence?

### Logic
1. As long as it is `IQueryable`, each step adds to the SQL.
2. `ToList`, `AsEnumerable`, or a variable of type `IEnumerable` end this.
3. What comes behind works on the rows that were loaded.

### Code
All five give the same result. On your computer, with 200 test rows, all five are fast. This is why this mistake is found only in production. A repository method that returns `IEnumerable<Trade>` instead of `IQueryable<Trade>` is a typical source.

## A thousand and one queries
hard | 9 | n+1, performance
part: Entity Framework

`Report` lists each order with the sum of its fills. With 1,000 orders it sends 1,001 queries. `Db` is a small stand-in that counts them. Rewrite `Report` so that it needs two queries, no matter how many orders there are. Orders without fills get 0. Keep the order of the orders.

```cs given
public record Order(int Id, string Symbol);
public record Fill(int OrderId, int Quantity);
public class Db(List<Order> orders, List<Fill> fills)
{
    public int Queries { get; private set; }
    public List<Order> Orders() { Queries++; return [.. orders]; }
    public List<Fill> FillsOf(int orderId) { Queries++; return fills.Where(f => f.OrderId == orderId).ToList(); }
    public List<Fill> FillsOf(IEnumerable<int> orderIds) { Queries++; var ids = orderIds.ToHashSet(); return fills.Where(f => ids.Contains(f.OrderId)).ToList(); }
}
```
```cs starter
List<string> Report(Db db)
{
    var lines = new List<string>();
    foreach (Order o in db.Orders())
    {
        int filled = db.FillsOf(o.Id).Sum(f => f.Quantity);
        lines.Add($"{o.Id} {o.Symbol} {filled}");
    }
    return lines;
}
```
```cs tests
var db = new Db([new(7, "AAPL"), new(3, "MSFT"), new(5, "F")], [new(3, 10), new(7, 100), new(3, 5), new(99, 1)]);
Report(db) == ["7 AAPL 100", "3 MSFT 15", "5 F 0"]
db.Queries <= 2
var many = new Db([.. Enumerable.Range(1, 3000).Select(i => new Order(i, "X"))], [.. Enumerable.Range(1, 3000).Select(i => new Fill(i, i))]);
Within(400, () => Report(many))
Report(new Db([], [])) == []
```

### Question
Can you ask for all fills at once? How do you then find the fills of one order without going through all of them each time?

### Logic
1. Load the orders.
2. Load the fills of all these orders with the second method, which takes many ids.
3. Put the fills into a lookup by order id: `fills.ToLookup(f => f.OrderId)`.
4. Go through the orders and take the sum from the lookup. A missing key gives an empty list, so the sum is 0.

### Code
```cs
List<string> Report(Db db)
{
    List<Order> orders = db.Orders();
    var fills = db.FillsOf(orders.Select(o => o.Id)).ToLookup(f => f.OrderId);
    return orders.Select(o => $"{o.Id} {o.Symbol} {fills[o.Id].Sum(f => f.Quantity)}").ToList();
}
```
In SQL it is a `LEFT JOIN` with `GROUP BY`, in EF `db.Orders.Select(o => new { o.Id, o.Symbol, Filled = o.Fills.Sum(f => f.Quantity) })`. If each query takes one millisecond on the way, 1,001 of them take a second, and the database looks idle.

## Which tool for the job
easy | 4 | dapper, ef, bulk copy
kind: match
part: Ask the database
labels: Entity Framework | Dapper | SqlBulkCopy

Which one fits best?

```pairs
Load 3 million ticks into a table every night => SqlBulkCopy | One stream instead of millions of inserts.
A screen where people edit accounts, limits and names => Entity Framework | It tracks what was changed and writes the updates.
A report with window functions and three CTEs, tuned by hand => Dapper | The SQL is yours, and Dapper only fills the objects.
Copy a table with 800,000 rows to another server => SqlBulkCopy | It takes a reader as its source, so the rows never have to be in memory all together.
Call a stored procedure that somebody else maintains => Dapper | One line with commandType: StoredProcedure.
```

### Question
Is it a mass of rows, a query that you want to write yourself, or objects that people edit?

### Logic
1. Mass of rows: bulk copy.
2. SQL of your own: Dapper.
3. Objects that are loaded, changed and saved: EF.

### Code
All of them use ADO.NET underneath, and you can mix them in one program, even in one transaction.
