---
title: Failure and recovery
about: Timeouts, retries and restarts that never send an order twice and never forget one
minutes: 45
tables:
---
Every program stops one day in the middle of something. The power fails, the line breaks, somebody restarts the wrong machine. The question is not whether this happens. The question is what the next start finds.

## Yes, no, and silence

A call over a network has three results, not two. The third one is no answer. Then you do not know whether the other side got your message:

```py run
class Exchange:
    def __init__(self):
        self.orders = []

    def send(self, order, answer_gets_lost):
        self.orders.append(order)                # the order has arrived
        if answer_gets_lost:
            raise TimeoutError                   # but nobody hears about it
        return "accepted"

exchange = Exchange()
for attempt in range(3):
    try:
        print(exchange.send("buy 100 AAPL", answer_gets_lost=attempt < 2))
        break
    except TimeoutError:
        print("no answer, so try again")
print(exchange.orders)
```
```out
no answer, so try again
no answer, so try again
accepted
['buy 100 AAPL', 'buy 100 AAPL', 'buy 100 AAPL']
```

You wanted 100 shares and bought 300. "Try again after a timeout" is only safe if doing it twice is the same as doing it once.

## Give it a name first

The cure is an id that **you** choose before the first attempt. The other side remembers the ids it has seen, and a repeated message changes nothing:

```py run
class Exchange:
    def __init__(self):
        self.orders = {}

    def send(self, order_id, order, answer_gets_lost):
        self.orders.setdefault(order_id, order)  # the second time changes nothing
        if answer_gets_lost:
            raise TimeoutError
        return "accepted"

exchange, order_id = Exchange(), "a-17"          # one id for all attempts
for attempt in range(3):
    try:
        print(exchange.send(order_id, "buy 100 AAPL", answer_gets_lost=attempt < 2))
        break
    except TimeoutError:
        print("no answer, so try again")
print(exchange.orders)
```
```out
no answer, so try again
no answer, so try again
accepted
{'a-17': 'buy 100 AAPL'}
```

An action that you may repeat without harm is called **idempotent**. "Set the position to 300" is idempotent. "Add 100 to the position" is not. If the other side has no such ids, do not repeat. Ask first: "Which orders of mine do you have?"

## Wait longer each time

If a server is down, asking it a thousand times per second keeps it down. So wait longer after each failure, up to a limit, and add some chance. Without chance, all clients that lost the line in the same moment come back in the same moment:

```py run
import random

def waits(attempts, first=1.0, most=30.0, rng=random):
    return [round(rng.uniform(0, min(most, first * 2 ** i)), 1) for i in range(attempts)]

random.seed(5)
for client in "ABC":
    print(client, waits(7))
```
```out
A [0.6, 1.5, 3.2, 7.5, 11.8, 27.7, 0.9]
B [0.5, 1.9, 2.6, 7.2, 1.8, 14.1, 7.4]
C [0.5, 1.1, 0.1, 1.7, 4.5, 27.5, 23.0]
```

Repeat only what can work the second time: a timeout, a broken line, a server that is too busy. "Unknown symbol" will still be unknown in ten seconds. And stop at some point. An order that arrives two minutes late is a different order.

## Write it down before you do it

What is only in memory is gone after a crash. So write to disk what you are **about to do**, then do it, then write that it is done. After a restart you read the file from the start:

- "about to send a-17" and "done a-17": finished.
- "about to send a-17" without "done": nobody knows. Send it again with the **same** id, or ask.

This file is called a journal or a write-ahead log. Databases work exactly like this inside. The other order, first do and then write, has a gap in which an order exists that you know nothing about.

## Crash on purpose

You do not have to wait for a power failure to see whether it works. Let the program die after each step, start it again, and look:

```py run
class Crash(Exception):
    pass

def buy(disk, exchange, die_after):
    """`disk` survives a crash. The power goes out after `die_after` steps."""
    def done(step):
        if step == die_after:
            raise Crash

    if "id" not in disk:
        disk["id"] = "a-17"                          # 1. decide, and write it down
        done(1)
    exchange.setdefault(disk["id"], "100 AAPL")      # 2. send. The same id changes nothing
    done(2)
    disk["position"] = 100                           # 3. book. Set it, do not add
    done(3)

for die_after in (1, 2, 3):
    disk, exchange = {}, {}
    try:
        buy(disk, exchange, die_after)
    except Crash:
        buy(disk, exchange, die_after=None)          # the next start
    print("crash after step", die_after, "->", exchange, "position", disk["position"])
```
```out
crash after step 1 -> {'a-17': '100 AAPL'} position 100
crash after step 2 -> {'a-17': '100 AAPL'} position 100
crash after step 3 -> {'a-17': '100 AAPL'} position 100
```

Three crashes, always one order. This test costs a minute to write, and it finds mistakes that no amount of reading does.

## A photograph plus the rest

Reading a journal of ten million lines takes long. So save the whole state from time to time, together with the number of the last event in it. After a restart load the photograph and replay only the events with a **higher** number.

An exchange sends its order book in the same way: a snapshot with the number 5,000, and changes with their own numbers. While you wait for the snapshot, collect the changes. Then throw away those up to 5,000 and apply the rest. If a number is missing, your book is wrong from there on. Do not trade on it, and ask for a new snapshot.

## Two systems cannot change together

You want to store an order in the database **and** send it. Whatever you do first, you can crash before the second. So let the database do both. Store the message next to the order, in the same transaction:

```sql run
CREATE TABLE my_orders (order_id text PRIMARY KEY, symbol text, qty integer);
CREATE TABLE outbox (nr integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY, message text, sent boolean DEFAULT false);

BEGIN;
INSERT INTO my_orders VALUES ('a-17', 'AAPL', 100);
INSERT INTO outbox (message) VALUES ('NEW a-17 AAPL 100');
COMMIT;                                        -- both or none

SELECT nr, message FROM outbox WHERE NOT sent ORDER BY nr;
```
```out
CREATE TABLE
CREATE TABLE
BEGIN
INSERT 1
INSERT 1
COMMIT
| nr | message |
| 1 | NEW a-17 AAPL 100 |
```

A second program reads the table, sends the messages, and marks them as sent. If it crashes in between, a message is sent twice, and that is harmless because the order has an id. This pattern is called an **outbox**. The other side of it, a table with the ids of all messages you have already handled, is the **inbox**, and it is in the practice set.

## After a restart, compare

Your memory is a copy. The exchange and the broker have the original. So before the first new order after a restart, ask for all open orders, all fills of today and all positions, and compare them with your own. If something differs, do not trade until somebody or some rule has decided. Most firms do this once more every evening with files, and call it reconciliation.

| You read in the code | Ask |
|---|---|
| `except TimeoutError: send again` | is it the same id? |
| `position += qty` when a message arrives | what if the message comes twice? |
| `open(path, "w")` over an old file | what if it stops in the middle? |
| first send, then store | who knows about the order after a crash? |
| `while True: try to connect` | is there a pause, and an end? |

> "What happens if it crashes here?" An interviewer can ask this at every line of your design. Two ideas answer most of it: write down the intention first, and make every step safe to repeat.

# Practice

## The ninth attempt
easy | 4 | backoff, retries
kind: number
answer: 121
tolerance: 0.001
unit: seconds

A program tries to connect. After a failed attempt it waits 1 second, and after each further failure twice as long as before, but never more than 30 seconds. The ninth attempt works. How many seconds did it spend waiting?

### Question
How many waits lie between nine attempts? How long is each one?

### Logic
1. Between nine attempts there are eight waits.
2. They double: 1, 2, 4, 8, 16. The next would be 32, but 30 is the limit.
3. So the last three are 30 each.
4. 1 + 2 + 4 + 8 + 16 + 30 + 30 + 30 = 121.

### Code
```py
print(sum(min(30, 2 ** i) for i in range(8)))
```
Without the limit it would be 255 seconds, and the next wait alone more than four minutes. A limit keeps the program ready to come back soon after the other side does.

## The power goes out
medium | 7 | crash recovery, at least once
kind: interleave

A program sends an order and then notes in a file that it was sent. The power can fail at any moment. After the restart the program reads the file. If there is no note, it sends the order. Find a moment for the power failure that leads to **two** orders.

```threads
shared alive = true
shared noted = false
shared again = false
shared orders = 0
goal The exchange receives the order twice.
thread the program
orders += alive ? 1 : 0 | exchange.send(order)
noted = alive ? true : noted | file.write("sent")
thread the power
alive = false | the power goes out
again = !noted | restart: is there a note in the file?
orders += again ? 1 : 0 | no note, so send the order
broken when orders > 1
```

### Question
The program does two things: send, and note it. What does the next start believe if the power fails between them?

### Logic
1. The order is sent. The exchange has it.
2. The power goes out before the note is written.
3. The next start finds no note and believes that nothing was sent. It sends the order again.

Turning the two steps around does not help. Then the note exists and the order may be missing. No order of two steps in two different systems is safe. What helps is an id that is written down **before** the first attempt: the second message has the same id, and the exchange ignores it.

### Code
```py
def start(disk, exchange, new_id):
    if "order_id" not in disk:
        disk["order_id"] = new_id()              # written down before anything is sent
    if not disk.get("confirmed"):
        exchange.send(disk["order_id"], "100 AAPL")   # the same id every time
        disk["confirmed"] = True
```
People like to promise "exactly once". What really exists is "at least once", together with a receiver that recognises repeats.

## One timeout, two orders
medium | 8 | idempotency, retries, debugging
kind: bug

`place` repeats an order if no answer comes. The exchange ignores an order whose id it already knows. Still, after a bad connection the order is in the book twice. Click the line that causes it, then fix the function.

```py given
class Exchange:
    """Stands for the real one. The first `silent` answers get lost, but the orders arrive."""
    def __init__(self, silent):
        self.silent, self.orders = silent, {}

    def send(self, order_id, order):
        self.orders.setdefault(order_id, order)      # a known id changes nothing
        if self.silent > 0:
            self.silent -= 1
            raise TimeoutError("no answer")
        return f"accepted {order_id}"
```
```py buggy
def place(exchange, order, new_id, attempts=3):
    """Sends the order and returns the answer. Gives up after `attempts` timeouts."""
    for attempt in range(attempts):
        order_id = new_id()  #!bug
        try:
            return exchange.send(order_id, order)
        except TimeoutError:
            if attempt == attempts - 1:
                raise
```
```py tests
import itertools
def ids(): return map("a-{}".format, itertools.count(1)).__next__
good = Exchange(0)
place(good, "100 AAPL", ids()) == "accepted a-1"
bad = Exchange(2)
place(bad, "100 AAPL", ids()) == "accepted a-1"
bad.orders == {"a-1": "100 AAPL"}  # one order, although it was sent three times
dead = Exchange(9)
raises(TimeoutError, lambda: place(dead, "50 MSFT", ids()))
len(dead.orders) == 1
two, next_id = Exchange(0), ids()
[place(two, o, next_id) for o in ("100 AAPL", "100 AAPL")] == ["accepted a-1", "accepted a-2"]  # two wishes are two orders
```

### Question
When does the exchange see that a message is a repetition? What is different in each attempt here?

### Logic
The exchange recognises an order by its id. The function makes a new id for **every attempt**, so each attempt looks like a new order.

An id belongs to the wish, not to the message. Create it once, before the loop, and use it for all attempts. A second call of `place` is a second wish and gets a new id.

### Code
```py
def place(exchange, order, new_id, attempts=3):
    """Sends the order and returns the answer. Gives up after `attempts` timeouts."""
    order_id = new_id()
    for attempt in range(attempts):
        try:
            return exchange.send(order_id, order)
        except TimeoutError:
            if attempt == attempts - 1:
                raise
```
Two things are still missing for real use. The id must be on disk before the first attempt, in case the program itself dies. And when it gives up, the order may still be in the market, so the caller must cancel it by its id or ask for its state.

## A gap in the feed
medium | 12 | sequence numbers, buffering

The messages of a feed are numbered 1, 2, 3 and so on. On the way they can arrive twice, late, or in the wrong order. Write a class `Sequencer`:

- `on_message(nr, text)` returns the list of texts that can be handled **now**, in the right order. A message that comes too early is kept. A message that was already handled or is already kept is ignored.
- `missing()` returns the numbers you are waiting for: all that lie below a kept message and have not arrived.

```py starter
class Sequencer:
    def on_message(self, nr, text):
        return [text]

    def missing(self):
        return []
```
```py tests
s = Sequencer()
s.on_message(1, "a") == ["a"]
s.on_message(3, "c") == []  # 2 is missing
s.on_message(6, "f") == []
s.missing() == [2, 4, 5]
s.on_message(2, "b") == ["b", "c"]
s.on_message(2, "b") == []  # a repetition
s.on_message(6, "f") == []
s.missing() == [4, 5]
s.on_message(5, "e") == []
s.on_message(4, "d") == ["d", "e", "f"]
s.missing() == []
```
```cpp starter
#include <string>
#include <vector>

class Sequencer {
public:
    std::vector<std::string> on_message(long nr, const std::string& text) { return {text}; }
    std::vector<long> missing() const { return {}; }
};
```
```cpp tests
Sequencer s;
s.on_message(1, "a") == {"a"}
s.on_message(3, "c").empty()  // 2 is missing
s.on_message(6, "f").empty()
s.missing() == {2, 4, 5}
s.on_message(2, "b") == {"b", "c"}
s.on_message(2, "b").empty()  // a repetition
s.on_message(6, "f").empty()
s.missing() == {4, 5}
s.on_message(5, "e").empty()
s.on_message(4, "d") == {"d", "e", "f"}
s.missing().empty()
```

### Question
After 1, 3 and 6 only message 1 could be handled. 3 and 6 wait. When 2 arrives, 2 and 3 can go, but 6 still has to wait for 4 and 5.

### Logic
1. Remember the number you expect next, starting with 1, and a table of messages that came too early.
2. If the number is lower than the expected one, it was handled before. Ignore it.
3. Otherwise put it into the table. If it is already there, nothing changes.
4. Now take messages out of the table as long as the expected number is in it, and raise the expected number each time.
5. `missing` goes from the expected number to the highest kept number and lists all that are not in the table.

### Code
```py
class Sequencer:
    def __init__(self):
        self.next, self.early = 1, {}

    def on_message(self, nr, text):
        if nr < self.next:
            return []
        self.early[nr] = text
        ready = []
        while self.next in self.early:
            ready.append(self.early.pop(self.next))
            self.next += 1
        return ready

    def missing(self):
        return [n for n in range(self.next, max(self.early, default=0)) if n not in self.early]
```
```cpp
#include <map>
#include <string>
#include <vector>

class Sequencer {
public:
    std::vector<std::string> on_message(long nr, const std::string& text) {
        if (nr < next_) return {};
        early_.emplace(nr, text);
        std::vector<std::string> ready;
        for (auto it = early_.begin(); it != early_.end() && it->first == next_; it = early_.erase(it)) {
            ready.push_back(it->second);
            ++next_;
        }
        return ready;
    }
    std::vector<long> missing() const {
        std::vector<long> out;
        long n = next_;
        for (const auto& [nr, text] : early_) {
            for (; n < nr; ++n) out.push_back(n);
            ++n;
        }
        return out;
    }

private:
    long next_ = 1;
    std::map<long, std::string> early_;
};
```
In real life the class also needs a limit: if a gap stays open for too long, or if too many messages wait, give up and ask for a snapshot. A gap that nobody notices is worse than a crash.

## Every fill once
medium | 12 | inbox, ON CONFLICT, CTE
lang: sql

After a broken connection the broker sends some fills again. `incoming` holds the new messages. `seen_fills` holds all fills you have already booked. Write **one** statement that books every new message exactly once: it is stored in `seen_fills`, and its quantity is added to the position of its symbol. All symbols have a row in `desk_positions`.

```sql setup
CREATE TABLE seen_fills (message_id integer PRIMARY KEY, symbol varchar(10) NOT NULL, qty integer NOT NULL);
CREATE TABLE desk_positions (symbol varchar(10) PRIMARY KEY, qty integer NOT NULL);
CREATE TABLE incoming (message_id integer, symbol varchar(10), qty integer);
INSERT INTO seen_fills VALUES (1, 'AAPL', 100), (2, 'MSFT', 40);
INSERT INTO desk_positions VALUES ('AAPL', 100), ('MSFT', 40), ('XOM', 0);
INSERT INTO incoming VALUES (2, 'MSFT', 40), (3, 'AAPL', -30), (4, 'XOM', 25), (3, 'AAPL', -30), (5, 'AAPL', 10);
```
```sql verify
SELECT symbol, qty FROM desk_positions ORDER BY symbol;
SELECT message_id, symbol, qty FROM seen_fills ORDER BY message_id;
```

### Question
Message 2 was booked before the line broke. Message 3 appears twice in the delivery itself. So only 3, 4 and 5 are new, and AAPL ends with 100 - 30 + 10 = 80.

### Logic
1. Try to insert all messages into `seen_fills`. The primary key refuses the ones that are known. `ON CONFLICT DO NOTHING` turns the refusal into silence. This also covers a message that appears twice in the same delivery.
2. `RETURNING` gives back only the rows that were really inserted. These are the new fills.
3. Add them up per symbol. If one position gets two new fills, an `UPDATE ... FROM` would otherwise use only one of them.
4. Add the sums to the positions, in the same statement. So both happen or neither.

### Code
```sql
WITH new_fills AS (
    INSERT INTO seen_fills (message_id, symbol, qty)
    SELECT message_id, symbol, qty FROM incoming
    ON CONFLICT (message_id) DO NOTHING
    RETURNING symbol, qty
), sums AS (
    SELECT symbol, SUM(qty) AS qty FROM new_fills GROUP BY symbol
)
UPDATE desk_positions p
SET qty = p.qty + s.qty
FROM sums s
WHERE p.symbol = s.symbol;
```
Run it twice, and the second run changes nothing. That is the test for every job that loads data: run it again and compare.

## What the journal still knows
hard | 15 | write-ahead log, checksums, recovery

Before a program sends an order, it writes a line into a journal, and another one when the answer has come. Each line is a checksum, a space, and a JSON text: `{"do": "send", "id": "a-17"}` or `{"do": "done", "id": "a-17"}`. Write `open_orders(journal)`. It gets the whole file as text and returns the ids that were sent and never answered, in the order in which they were sent.

The program can die while it writes. So if only the **last** line is damaged, ignore it. A damaged line with another line after it means that the file cannot be trusted: raise `ValueError`.

```py given
import json
import zlib

def signed(entry):
    """One line of the journal, without the line break."""
    text = json.dumps(entry)
    return f"{zlib.crc32(text.encode()):08x} {text}"
```
```py starter
def open_orders(journal):
    return []
```
```py tests
def file(*entries): return "".join(signed({"do": d, "id": i}) + "\n" for d, i in entries)
three = file(("send", "a"), ("send", "b"), ("done", "a"), ("send", "c"))
open_orders(three) == ["b", "c"]
open_orders("") == []
open_orders(three + signed({"do": "done", "id": "b"})[:20]) == ["b", "c"]  # the last line is torn, so nobody knows about b
open_orders(three[:-5]) == ["b"]
all(open_orders(three[:n]) is not None for n in range(len(three)))  # it survives a crash at every single byte
raises(ValueError, lambda: open_orders(three.replace('"b"', '"x"')))  # damaged in the middle
raises(ValueError, lambda: open_orders("rubbish\n" + three))
open_orders(file(("send", "a"), ("done", "a"), ("send", "a"))) == ["a"]
```

### Question
In the first check a was answered, b and c were not. When the file ends in the middle of a line, that line was being written when the power failed, and it counts as not written.

### Logic
1. Split the text into lines. Ignore an empty piece at the end.
2. For each line: separate the checksum from the text. Compute the checksum of the text again. If they differ, or if there is no space, the line is damaged.
3. If a damaged line is the last one, stop. Otherwise raise an error.
4. Keep the open ids in a dict, because it remembers the order. "send" adds the id, "done" removes it.
5. At the end return the ids that are left.

### Code
```py
def open_orders(journal):
    lines = journal.split("\n")
    if lines[-1] == "":
        lines.pop()
    is_open = {}
    for i, line in enumerate(lines):
        checksum, _, text = line.partition(" ")
        if checksum != f"{zlib.crc32(text.encode()):08x}":
            if i == len(lines) - 1:
                break
            raise ValueError(f"line {i + 1} of the journal is damaged")
        entry = json.loads(text)
        if entry["do"] == "send":
            is_open[entry["id"]] = True
        else:
            is_open.pop(entry["id"], None)
    return list(is_open)
```
Before the program appends new lines, it must cut off the damaged rest, otherwise the next line is glued to it. And a line only counts as written once the disk has it: call `flush` and `os.fsync` before you send the order.
