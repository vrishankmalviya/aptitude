---
title: Project: an order gateway
about: Build the part between a strategy and the exchange: order states, a book, risk checks, a journal
minutes: 60
---
Now you put everything together. An order gateway takes orders from strategies, checks them, sends them to the exchange, follows what happens to them, and knows at any time what you own. It has to be right also when messages come twice, when the exchange says no, and when the process dies in the middle.

```text
strategy A \                                      / journal (a file, written first)
strategy B  >  channel  ->  one loop  ->  checks <
screen     /                                      \ exchange (or a simulated book)
                 ^                                          |
                 +------------ fills, rejects --------------+
```

You build it in four parts. Each part is a class of its own that can be tested alone. At the end, the loop holds them together.

## The life of an order

An order goes through states, and only some steps are possible:

```text
New -> Accepted -> PartlyFilled -> Filled
  \        \            \
   \        \            -> Cancelled
    \        -> Cancelled, Filled
     -> Rejected
```

Do not store the state as three booleans such as `isOpen`, `isFilled`, `isCancelled`. Then a program can say that an order is filled and cancelled at once. Use an enum, and one single place that decides which step is allowed:

```cs run
Console.WriteLine(Rules.CanGo(State.Accepted, State.Filled));
Console.WriteLine(Rules.CanGo(State.Filled, State.Cancelled));

enum State { New, Accepted, PartlyFilled, Filled, Cancelled, Rejected }

static class Rules
{
    public static bool CanGo(State from, State to) => (from, to) switch
    {
        (State.New, State.Accepted or State.Rejected) => true,
        (State.Accepted or State.PartlyFilled, State.PartlyFilled or State.Filled or State.Cancelled) => true,
        _ => false,
    };
}
```
```out
True
False
```

Two things happen in real life and must be handled:

- **Messages come twice.** After a lost connection, the exchange sends the last ones again. Each fill has its own number (execution id). Remember the numbers and ignore what you know already.
- **Messages cross.** You ask to cancel, and at the same moment the order is filled. The cancel is refused. So an order is cancelled only when the exchange says so, not when you ask.

## The book

For tests you need an exchange that always behaves the same: a simulated book. The rule of most exchanges is **price-time priority**. The best price trades first, and at the same price the order that came first. The trade happens at the price of the order that was waiting.

You need fast access to the best price, and a queue per price:

```cs run
var asks = new SortedDictionary<decimal, Queue<(long id, int quantity)>>();
void Rest(decimal price, long id, int quantity)
{
    if (!asks.TryGetValue(price, out var queue)) asks[price] = queue = new();
    queue.Enqueue((id, quantity));
}
Rest(10.2m, 1, 100);
Rest(10.1m, 2, 50);
Rest(10.1m, 3, 70);

var (best, first) = asks.First();
Console.WriteLine($"{best}: {string.Join(", ", first)}");
```
```out
10.1: (2, 50), (3, 70)
```

`SortedDictionary` keeps its keys in order. For the bids, where the highest price is the best, give it a comparer that turns the order around.

## Checks before the exchange

A mistake in a strategy can send thousands of orders before anybody looks at the screen. So every order goes through a gate that no strategy can go around:

| Check | Stops |
|---|---|
| largest quantity per order | a typing mistake, a wrong unit |
| price not too far from the last one | a price of 1,905 instead of 190.5 |
| largest position, **with all open orders** | a loop that keeps buying |
| orders per second | a strategy that runs wild |
| the off switch | everything, at once |

The third one is where most people make a mistake. If you own 0 and have already sent buy orders for 900, the possible position is 900, not 0. The check must take the worst case: all open buys are filled, or all open sells.

## One loop, one journal

All state belongs to one loop. Strategies and the exchange only put messages into a channel. There is no lock, and there are no races:

```cs run
using System.Threading.Channels;

var inbox = Channel.CreateUnbounded<Message>();
inbox.Writer.TryWrite(new NewOrder(1, "AAPL", 100));
inbox.Writer.TryWrite(new Fill("x1", 1, 60));
inbox.Writer.TryWrite(new Fill("x2", 1, 40));
inbox.Writer.Complete();

int position = 0;
await foreach (Message message in inbox.Reader.ReadAllAsync())
{
    switch (message)
    {
        case NewOrder o: Console.WriteLine($"send {o.Id} {o.Symbol} {o.Quantity}"); break;
        case Fill f: position += f.Quantity; Console.WriteLine($"position {position}"); break;
    }
}

abstract record Message;
record NewOrder(long Id, string Symbol, int Quantity) : Message;
record Fill(string ExecId, long OrderId, int Quantity) : Message;
```
```out
send 1 AAPL 100
position 60
position 100
```

The memory is gone when the process dies. So the loop first writes every message to a **journal**, a file to which lines are only added, and then acts. After a restart, the program reads the journal from the start and is in the same state as before.

Because it writes first and sends second, there is one unclear case after a crash: an order stands in the journal, and nobody knows whether it was sent. Never send it again blindly. Ask the exchange for the order with this number.

# Practice

## Is this step allowed
easy | 4 | states
kind: match
part: The life of an order
labels: apply it | ignore it | raise an alarm

What should the gateway do with this message?

```pairs
A fill for 40 of an accepted order over 100 => apply it | The order is now partly filled.
A fill with an execution id that was already handled => ignore it | It was sent again after a lost connection. This is normal.
A fill for 80, although only 60 are still open => raise an alarm | You and the exchange do not agree. Somebody has to look at it.
A fill for an order whose cancel you asked for a moment ago => apply it | The cancel is not confirmed yet, and the trade is real.
A fill for an order number you have never seen => raise an alarm | Either your journal is not complete, or somebody else trades on your account.
"Cancelled" for an order with 30 of 100 filled => apply it | The rest is gone, the 30 stay yours.
```

### Question
Which of these are normal in a network, and which ones can never happen if both sides are right?

### Logic
1. Normal: parts, repetitions, crossing messages.
2. Never: more than is open, unknown numbers. Something is wrong, and going on would make it worse.

### Code
An alarm usually means: no new orders, tell a person, compare with the list of the exchange. Closing positions automatically on wrong data is dangerous.

## Follow the fills
medium | 11 | states, idempotent
part: The life of an order

Write the two methods of `Order`:

- `Accept()`: only from `New` to `Accepted`. From another state throw an `InvalidOperationException`.
- `Fill(execId, quantity, price)`: returns `false` if this execution id was seen before, and changes nothing. If the order is not `Accepted` or `PartlyFilled`, or if the quantity is not above 0 or more than what is open, throw an `InvalidOperationException` and change nothing. Otherwise update `Filled`, `AveragePrice` and `State`, and return `true`.

```cs given
public enum State { New, Accepted, PartlyFilled, Filled, Cancelled, Rejected }
```
```cs starter
public class Order(long id, int quantity)
{
    public long Id => id;
    public int Quantity => quantity;
    public State State { get; private set; } = State.New;
    public int Filled { get; private set; }
    public decimal AveragePrice { get; private set; }

    public void Accept()
    {
    }

    public bool Fill(string execId, int quantity, decimal price)
    {
        return true;
    }
}
```
```cs tests
var o = new Order(1, 100);
Throws<InvalidOperationException>(() => o.Fill("x0", 10, 1m))  // not accepted yet
o.Accept();
Throws<InvalidOperationException>(() => o.Accept())
o.Fill("x1", 60, 10m) == true
(o.State, o.Filled, o.AveragePrice) == (State.PartlyFilled, 60, 10m)
o.Fill("x1", 60, 10m) == false  // the same message again
o.Filled == 60
Throws<InvalidOperationException>(() => o.Fill("x2", 41, 10m))
Throws<InvalidOperationException>(() => o.Fill("x2", 0, 10m))
o.Filled == 60
o.Fill("x2", 40, 11m) == true  // the refused message did not use up its number
(o.State, o.Filled, o.AveragePrice) == (State.Filled, 100, 10.4m)
o.Fill("x2", 40, 11m) == false  // known, even though the order is complete
Throws<InvalidOperationException>(() => o.Fill("x3", 1, 10m))
```

### Question
In which order do you check: known number, state, quantity? When may you store the number?

### Logic
1. First the execution id. A repeated message must be ignored also when the order is complete.
2. Then the state and the open quantity. If one is wrong, throw before anything is changed.
3. Only now store the id.
4. New average: (old average * old filled + price * quantity) / new filled. Work it out before you change `Filled`.
5. The state is `Filled` if nothing is open, otherwise `PartlyFilled`.

### Code
```cs
public class Order(long id, int quantity)
{
    private readonly HashSet<string> seen = [];

    public long Id => id;
    public int Quantity => quantity;
    public State State { get; private set; } = State.New;
    public int Filled { get; private set; }
    public decimal AveragePrice { get; private set; }

    public void Accept()
    {
        if (State != State.New) throw new InvalidOperationException($"order {Id} is {State}, it cannot be accepted");
        State = State.Accepted;
    }

    public bool Fill(string execId, int filled, decimal price)
    {
        if (seen.Contains(execId)) return false;
        if (State is not (State.Accepted or State.PartlyFilled)) throw new InvalidOperationException($"fill for order {Id} in state {State}");
        if (filled <= 0 || filled > Quantity - Filled) throw new InvalidOperationException($"fill of {filled}, open are {Quantity - Filled}");

        seen.Add(execId);
        AveragePrice = (AveragePrice * Filled + price * filled) / (Filled + filled);
        Filled += filled;
        State = Filled == Quantity ? State.Filled : State.PartlyFilled;
        return true;
    }
}
```
"Check everything, then change everything" means that an exception never leaves a half-changed order behind.

## First come, first served
medium | 8 | priority queue, matching
kind: bug
part: The book

A colleague builds the sell side with `PriorityQueue`, which always gives back the smallest price. In a test with several orders at the same price, a later order sometimes trades before an earlier one. `PriorityQueue` makes no promise about the order of equal priorities. Keep the queue, and make the order right. Click the line where the information is lost, then fix it.

```cs buggy
public class Asks
{
    private readonly PriorityQueue<long, (decimal, long)> queue = new();
    private long arrived;

    public void Add(long id, decimal price)
    {
        arrived++;
        queue.Enqueue(id, (price, 0)); //!bug
    }

    public long Next() => queue.Dequeue();
}
```
```cs tests
var a = new Asks();
a.Add(5, 10m); a.Add(4, 10m); a.Add(9, 10m); a.Add(1, 10m); a.Add(7, 9m); a.Add(2, 10m);
new[] { a.Next(), a.Next(), a.Next() } == [7L, 5L, 4L]
a.Add(3, 10m);
new[] { a.Next(), a.Next(), a.Next(), a.Next() } == [9L, 1L, 2L, 3L]
```

### Question
What does the queue compare when two prices are equal? What could you give it so that it can tell who came first?

### Logic
1. Tuples are compared by the first part, and if this is equal by the second.
2. The second part is always 0. So the queue knows nothing about the time.
3. `arrived` counts up with every order. Use it as the second part.

### Code
```cs
public class Asks
{
    private readonly PriorityQueue<long, (decimal, long)> queue = new();
    private long arrived;

    public void Add(long id, decimal price)
    {
        arrived++;
        queue.Enqueue(id, (price, arrived));
    }

    public long Next() => queue.Dequeue();
}
```
The heap queue of Python and `std::priority_queue` in C++ have the same gap and the same cure. Do not use the clock instead of a counter: two orders can have the same time.

## The matching book
hard | 20 | matching, order book, interview
part: The book

Write `Add(order)` and `Cancel(id)`. `Add` matches a new order against the other side and returns the trades in the order in which they happen:

- a buy trades with the lowest ask, as long as this price is not above its own limit. A sell trades with the highest bid, as long as it is not below its limit.
- at the same price, the order that came first trades first
- the trade has the price of the waiting order
- what is left over waits in the book

`Cancel` removes a waiting order and returns `true`, or `false` if there is none with this id. `BestBid` and `BestAsk` are null if the side is empty.

```cs given
public enum Side { Buy, Sell }
public record Order(long Id, Side Side, decimal Price, int Quantity);
public record Trade(long BuyId, long SellId, decimal Price, int Quantity);
```
```cs starter
public class Book
{
    public decimal? BestBid => null;
    public decimal? BestAsk => null;

    public List<Trade> Add(Order order)
    {
        return [];
    }

    public bool Cancel(long id)
    {
        return false;
    }
}
```
```cs tests
var b = new Book();
b.Add(new(1, Side.Sell, 10.2m, 100)) == []
b.Add(new(2, Side.Sell, 10.1m, 50)) == []
b.Add(new(3, Side.Sell, 10.1m, 70)) == []
b.Add(new(4, Side.Buy, 10.0m, 30)) == []
(b.BestBid, b.BestAsk) == (10.0m, 10.1m)
b.Add(new(5, Side.Buy, 10.1m, 80)) == [new Trade(5, 2, 10.1m, 50), new Trade(5, 3, 10.1m, 30)]
b.Add(new(6, Side.Buy, 10.5m, 200)) == [new Trade(6, 3, 10.1m, 40), new Trade(6, 1, 10.2m, 100)]
b.BestBid == 10.5m  // 60 are left and wait as the best bid
b.BestAsk == null
b.Add(new(7, Side.Sell, 10.0m, 70)) == [new Trade(6, 7, 10.5m, 60), new Trade(4, 7, 10.0m, 10)]
b.Cancel(4) == true
b.Cancel(4) == false
b.Cancel(5) == false  // it was filled completely
b.BestBid == null
b.Add(new(8, Side.Buy, 1m, 1)); b.Add(new(9, Side.Buy, 1m, 2)); b.Add(new(10, Side.Buy, 1m, 3));
b.Cancel(9) == true
b.Add(new(11, Side.Sell, 1m, 9)) == [new Trade(8, 11, 1m, 1), new Trade(10, 11, 1m, 3)]
```

### Question
What do you need for each of the three tasks: find the best price, find the first order at this price, find an order by its number?

### Logic
1. Two `SortedDictionary<decimal, LinkedList<Resting>>`, one per side. The bids get a comparer that puts the highest price first. A `Resting` is a small class with the id and the quantity that is left.
2. A dictionary from id to the side, the price and the `LinkedListNode`. With the node, `Cancel` removes an order from the middle of the list without searching.
3. `Add`: while something is left and the other side is not empty, look at its best price. If the price does not fit, stop. Otherwise take the first order of the level and trade the smaller of the two quantities.
4. If the waiting order is used up, remove it from the list and from the dictionary. If the level is empty, remove the level.
5. Something left: put it at the end of its own level.
6. `Cancel` uses the same cleaning step for empty levels.

### Code
```cs
public class Book
{
    private class Resting(long id, int left) { public long Id => id; public int Left = left; }

    private readonly SortedDictionary<decimal, LinkedList<Resting>> asks = new();
    private readonly SortedDictionary<decimal, LinkedList<Resting>> bids = new(Comparer<decimal>.Create((a, b) => b.CompareTo(a)));
    private readonly Dictionary<long, (Side side, decimal price, LinkedListNode<Resting> node)> byId = new();

    public decimal? BestBid => Best(bids);
    public decimal? BestAsk => Best(asks);

    public List<Trade> Add(Order order)
    {
        var trades = new List<Trade>();
        var other = order.Side == Side.Buy ? asks : bids;
        int left = order.Quantity;

        while (left > 0 && Best(other) is decimal price)
        {
            bool fits = order.Side == Side.Buy ? price <= order.Price : price >= order.Price;
            if (!fits) break;

            LinkedListNode<Resting> node = other[price].First!;
            int quantity = Math.Min(left, node.Value.Left);
            trades.Add(order.Side == Side.Buy
                ? new Trade(order.Id, node.Value.Id, price, quantity)
                : new Trade(node.Value.Id, order.Id, price, quantity));
            left -= quantity;
            node.Value.Left -= quantity;
            if (node.Value.Left == 0) Cancel(node.Value.Id);
        }

        if (left > 0)
        {
            var own = order.Side == Side.Buy ? bids : asks;
            if (!own.TryGetValue(order.Price, out var level)) own[order.Price] = level = new();
            byId[order.Id] = (order.Side, order.Price, level.AddLast(new Resting(order.Id, left)));
        }
        return trades;
    }

    public bool Cancel(long id)
    {
        if (!byId.Remove(id, out var place)) return false;
        var side = place.side == Side.Buy ? bids : asks;
        LinkedList<Resting> level = side[place.price];
        level.Remove(place.node);
        if (level.Count == 0) side.Remove(place.price);
        return true;
    }

    private static decimal? Best(SortedDictionary<decimal, LinkedList<Resting>> side)
    {
        foreach (decimal price in side.Keys) return price;
        return null;
    }
}
```
This is the most popular task in interviews for trading systems. Say the cost of each step: finding the best price and adding a new level takes log(levels), everything at an existing level a fixed time. The next question is usually how to do it faster: an array indexed by the number of ticks, and linked lists without garbage.

## What if everything fills
medium | 10 | risk, open orders
part: Checks before the exchange

Write `Check(symbol, quantity)` of the risk gate. `quantity` is positive for a buy and negative for a sell. It returns the reason for a refusal, or null if the order may go out. In this order:

1. `"off"` if the switch `Off` is on
2. `"size"` if the quantity is 0 or its absolute value is above `maxOrder`
3. `"position"` if the position could go above `maxPosition` or below `-maxPosition`, in case all open orders of the same direction and this one are filled

If it returns null, the order counts as open from now on. `OnFill` moves a quantity from open to position. Each symbol has its own numbers.

```cs starter
public class RiskGate(int maxOrder, int maxPosition)
{
    private readonly Dictionary<string, int> position = new();

    public bool Off { get; set; }

    public string? Check(string symbol, int quantity)
    {
        if (Math.Abs(position.GetValueOrDefault(symbol) + quantity) > maxPosition) return "position";
        return null;
    }

    public void OnFill(string symbol, int quantity)
    {
        position[symbol] = position.GetValueOrDefault(symbol) + quantity;
    }
}
```
```cs tests
var g = new RiskGate(500, 1000);
g.Check("AAPL", 501) == "size"
g.Check("AAPL", -501) == "size"
g.Check("AAPL", 0) == "size"
g.Check("AAPL", 500) == null
g.Check("AAPL", 400) == null
g.Check("AAPL", 200) == "position"  // 900 are on the way already
g.Check("AAPL", 100) == null
g.Check("MSFT", 500) == null
g.Check("AAPL", -500) == null  // the sells alone could lead to -500
g.OnFill("AAPL", 500);
g.Check("AAPL", 1) == "position"  // 500 owned and 500 open
g.OnFill("AAPL", -500);
g.Check("AAPL", 1) == null  // 0 owned, 500 open
g.Check("AAPL", -500) == null
g.Check("AAPL", -500) == null
g.Check("AAPL", -1) == "position"
g.Off = true;
g.Check("AAPL", 1) == "off"
```

### Question
You have open buys and open sells. Why may you not simply add them up? What is the worst that can happen for a new buy?

### Logic
1. Open buys and open sells may not cancel each other out. The exchange could fill all buys and none of the sells.
2. Keep three numbers per symbol: position, open buys, open sells (as a negative number).
3. For a buy the worst case is position + open buys + quantity. It must not be above the limit.
4. For a sell it is position + open sells + quantity, and it must not be below the negative limit.
5. If all is fine, add the quantity to the open ones of its direction.
6. A fill reduces the open quantity of its direction and changes the position.

### Code
```cs
public class RiskGate(int maxOrder, int maxPosition)
{
    private readonly Dictionary<string, (int position, int buys, int sells)> state = new();

    public bool Off { get; set; }

    public string? Check(string symbol, int quantity)
    {
        if (Off) return "off";
        if (quantity == 0 || Math.Abs((long)quantity) > maxOrder) return "size";

        var (position, buys, sells) = state.GetValueOrDefault(symbol);
        if (quantity > 0) buys += quantity;
        else sells += quantity;
        if (quantity > 0 && position + buys > maxPosition) return "position";
        if (quantity < 0 && position + sells < -maxPosition) return "position";

        state[symbol] = (position, buys, sells);
        return null;
    }

    public void OnFill(string symbol, int quantity)
    {
        var (position, buys, sells) = state.GetValueOrDefault(symbol);
        if (quantity > 0) buys -= quantity;
        else sells -= quantity;
        state[symbol] = (position + quantity, buys, sells);
    }
}
```
A cancelled or rejected order must give its open quantity back in the same way. If you forget it, the gate closes a little more with every cancelled order, until nothing goes out.

## The check that looks at the past
medium | 4 | risk
kind: choice
part: Checks before the exchange

A strategy sends a buy of 100 every millisecond because of a bug. The gate allows a position of 1,000 and compares `position + 100 <= 1000`. The first fill arrives after 80 milliseconds. How many shares can the strategy own in the end?

```choices
- 1,000, because the gate stops it there | The gate does not see a change of the position before the first fill arrives.
- 1,100, one order too many | That would need fills that arrive at once.
+ About 9,000, because the fills come too late to stop it | For 80 ms the position is 0, and each check says yes.
- 100, because the first order must be filled first | Nobody told the gate to wait for that.
```

### Question
What does the gate know about the first 80 orders at the moment when it checks the next one?

### Logic
1. The position changes only with a fill. For 80 ms it stays at 0.
2. One order per millisecond makes 80 orders of 100, all allowed.
3. Then the fills arrive one per millisecond. The gate closes only when 10 of them have come in, and 10 more orders went out.

### Code
With open orders in the check, it stops after 10 orders. A limit on the number of orders per second is a second net, in case the first one has a hole.

## The loop
hard | 15 | channels, journal
part: One loop, one journal

Write `Run(inbox)`, the heart of the gateway. It handles message after message until the channel is complete:

- `NewOrder`: if the id is known already, ignore it. Otherwise first call `journal($"ORDER {id} {symbol} {quantity}")`, then `send(order)`.
- `Fill`: if the execution id is known, ignore it. If the order is unknown, call `journal($"ALARM {execId}")` and go on. Otherwise call `journal($"FILL {execId} {orderId} {quantity}")` and add the quantity to the position of the symbol of the order.
- If `send` throws, call `journal($"FAILED {id}")` and go on with the next message.

```cs given
public abstract record Message;
public record NewOrder(long Id, string Symbol, int Quantity) : Message;
public record Fill(string ExecId, long OrderId, int Quantity) : Message;
```
```cs starter
using System.Threading.Channels;

public class Gateway(Action<string> journal, Func<NewOrder, Task> send)
{
    private readonly Dictionary<string, int> positions = new();

    public int Position(string symbol) => positions.GetValueOrDefault(symbol);

    public async Task Run(ChannelReader<Message> inbox)
    {
        await Task.CompletedTask;
    }
}
```
```cs tests
var log = new List<string>();
var gateway = new Gateway(log.Add, async o => { log.Add($"send {o.Id}"); await Task.Delay(1); if (o.Id == 3) throw new InvalidOperationException("line is down"); });
var inbox = System.Threading.Channels.Channel.CreateUnbounded<Message>();
foreach (Message m in new Message[] { new NewOrder(1, "AAPL", 100), new NewOrder(1, "AAPL", 100), new Fill("x1", 1, 60), new Fill("x1", 1, 60), new Fill("x2", 9, 5), new NewOrder(3, "F", 10), new NewOrder(4, "AAPL", -50), new Fill("x3", 4, -50), new Fill("x4", 1, 40) }) inbox.Writer.TryWrite(m);
inbox.Writer.Complete();
await gateway.Run(inbox.Reader).WaitAsync(TimeSpan.FromSeconds(1));
log == ["ORDER 1 AAPL 100", "send 1", "FILL x1 1 60", "ALARM x2", "ORDER 3 F 10", "send 3", "FAILED 3", "ORDER 4 AAPL -50", "send 4", "FILL x3 4 -50", "FILL x4 1 40"]
gateway.Position("AAPL") == 50
gateway.Position("F") == 0
```

### Question
What must the loop remember to know the symbol of a fill? Which exceptions may leave the loop?

### Logic
1. A dictionary from order id to the order. It tells you whether an id is known, and which symbol belongs to a fill.
2. A `HashSet<string>` for the execution ids. `Add` returns false if one is known.
3. `await foreach` over `inbox.ReadAllAsync()`, with a `switch` on the type of the message.
4. Only `send` gets a `try`. If the journal cannot be written, the loop should end: without a journal no order may go out.

### Code
```cs
using System.Threading.Channels;

public class Gateway(Action<string> journal, Func<NewOrder, Task> send)
{
    private readonly Dictionary<string, int> positions = new();
    private readonly Dictionary<long, NewOrder> orders = new();
    private readonly HashSet<string> executions = [];

    public int Position(string symbol) => positions.GetValueOrDefault(symbol);

    public async Task Run(ChannelReader<Message> inbox)
    {
        await foreach (Message message in inbox.ReadAllAsync())
        {
            switch (message)
            {
                case NewOrder order when orders.TryAdd(order.Id, order):
                    journal($"ORDER {order.Id} {order.Symbol} {order.Quantity}");
                    try { await send(order); }
                    catch (Exception) { journal($"FAILED {order.Id}"); }
                    break;

                case Fill fill when executions.Add(fill.ExecId):
                    if (!orders.TryGetValue(fill.OrderId, out NewOrder? filled))
                    {
                        journal($"ALARM {fill.ExecId}");
                        break;
                    }
                    journal($"FILL {fill.ExecId} {fill.OrderId} {fill.Quantity}");
                    positions[filled.Symbol] = Position(filled.Symbol) + fill.Quantity;
                    break;
            }
        }
    }
}
```
`Position` is read from outside while the loop writes. Here both run on one thread. In a real service, send a question through the channel as well, or publish a copy of the positions after each change.

## After the crash
medium | 11 | journal, recovery
part: One loop, one journal

The process died. Write `Recover(journal)`, which reads the lines and returns:

- `positions`: the sum of the fills per symbol
- `unsure`: the ids of all orders that have an `ORDER` line but neither a `FILL` nor a `FAILED` nor an `ACK` line, in their old order. For these, a person or a query to the exchange must find out what happened.

The lines look like `ORDER 1 AAPL 100`, `ACK 1`, `FAILED 1`, `FILL x1 1 60`. The last line may be cut off in the middle, because the process died while it was written. Every complete line ends with ` .`, so a line without this ending at the end of the journal is ignored. A broken line in the middle is an `InvalidDataException`.

```cs starter
(Dictionary<string, int> positions, List<long> unsure) Recover(string[] journal)
{
    return (new(), []);
}
```
```cs tests
string[] j = ["ORDER 1 AAPL 100 .", "ACK 1 .", "ORDER 2 MSFT 50 .", "FILL x1 1 60 .", "ORDER 3 F 10 .", "FAILED 3 .", "ORDER 5 F 20 .", "FILL x2 2 50 .", "FILL x3 1 -10 .", "ORDER 6 AAPL 7 ."];
Recover(j).positions == new Dictionary<string, int> { ["AAPL"] = 50, ["MSFT"] = 50 }
Recover(j).unsure == [5L, 6L]
Recover([.. j, "FILL x4 5 2"]).unsure == [5L, 6L]  // cut off: it could have been 20
Recover([.. j, "FILL x4 5 20 ."]).positions == new Dictionary<string, int> { ["AAPL"] = 50, ["MSFT"] = 50, ["F"] = 20 }
Throws<InvalidDataException>(() => Recover(["ORDER 1 AAPL 100 .", "FILL x1 1", "ACK 1 ."]))
Recover([]).unsure == []
```

### Question
Why does each line need an ending of its own? What would `FILL x4 5 2` mean without it?

### Logic
1. Go through the lines with an index. If a line does not end with ` .`: at the last index stop, otherwise throw.
2. Split the line at the spaces. The first word says what it is.
3. `ORDER`: remember the symbol under the id, and add the id to the unsure ones.
4. `ACK`, `FAILED` and `FILL` remove the id from the unsure ones. A fill also adds to the position.
5. For the order, keep the unsure ids in a list and use `Remove`.

### Code
```cs
(Dictionary<string, int> positions, List<long> unsure) Recover(string[] journal)
{
    var positions = new Dictionary<string, int>();
    var symbols = new Dictionary<long, string>();
    var unsure = new List<long>();

    for (int i = 0; i < journal.Length; i++)
    {
        if (!journal[i].EndsWith(" ."))
        {
            if (i == journal.Length - 1) break;
            throw new InvalidDataException($"line {i + 1} is broken: {journal[i]}");
        }

        string[] w = journal[i].Split(' ');
        switch (w[0])
        {
            case "ORDER":
                symbols[long.Parse(w[1])] = w[2];
                unsure.Add(long.Parse(w[1]));
                break;
            case "ACK" or "FAILED":
                unsure.Remove(long.Parse(w[1]));
                break;
            case "FILL":
                long id = long.Parse(w[2]);
                unsure.Remove(id);
                string symbol = symbols[id];
                positions[symbol] = positions.GetValueOrDefault(symbol) + int.Parse(w[3]);
                break;
            default:
                throw new InvalidDataException($"line {i + 1}: unknown word {w[0]}");
        }
    }
    return (positions, unsure);
}
```
Real journals end each record with a checksum, which also finds changed bytes. And they make sure that the line is on the disk before the order goes out: `FileStream.Flush(flushToDisk: true)`. Without it, the operating system may still hold the line in memory when the power fails.

## Write first or send first
medium | 4 | journal, crash
kind: choice
part: One loop, one journal

To save time, somebody changes the loop: first send the order, then write the journal. What new problem can a crash cause now?

```choices
- An order in the journal that was never sent | That is the unclear case of the old way, and you can find it by asking.
- The journal gets the lines in a wrong order | One loop writes them one after the other.
+ An order at the exchange that nobody knows about | It can be filled, and after the restart your position is wrong without any hint.
- Orders are sent twice after each restart | The restart only reads the journal, it does not send anything.
```

### Question
The process dies exactly between the two steps. What does each side know in the one case, and what in the other?

### Logic
1. Journal first: the journal knows an order, and the exchange maybe not. You have its number and can ask.
2. Send first: the exchange has an order, and you do not know that there is anything to ask for.

### Code
The same rule holds for databases, which write a log before the data (write-ahead log), and for messages between services, where it is called the outbox pattern.
