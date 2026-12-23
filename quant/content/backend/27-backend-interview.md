---
title: The backend interview
about: Short questions, a design on the whiteboard, and a change that looks clean but is not
minutes: 30
---

A backend round for a quant developer usually has three parts: short questions, a small service that you design aloud, and code that you write or review. You have learned the content. This module trains the form: answers with a structure, numbers before boxes, and a system for reading code that somebody, or an AI, has written.

## Short questions, short answers

Most short questions follow a pattern: "What is X, and when would you not use it?" A good answer has three sentences. **What it is, what it is good for, what it costs.** The third one is what separates you from somebody who has read a list.

| Question | An answer in three sentences |
|---|---|
| What is an index? | A sorted copy of some columns that leads to the rows. It makes reading by these columns fast. Each insert has to update it, and the order of the columns decides which queries it helps. |
| What does idempotent mean? | Done twice is the same as done once. It lets a client repeat a call when no answer came. `POST` is not idempotent by itself, so it needs a key. |
| Session or token? | A session is looked up on the server, a signed token is checked by calculating. The token needs no lookup, so it scales well. You cannot take it back before it runs out, so keep it short. |
| Why a queue? | It separates taking a job from doing it. Peaks are smoothed, and a failure of the other side loses nothing. The result comes later, and every job may arrive twice. |
| Why not cache everything? | A cache answers without asking the source. It is good for things that are read often and change rarely. It can be wrong, and you need a plan for how it gets right again. |
| What is a deadlock? | Two transactions each hold what the other one needs. The database ends one of them. Take locks in the same order everywhere, and try the loser again. |

If you do not know something, say what you do know and how you would find out. "I have not used Kafka. I know queues with leases and retries, and I would first look at what happens to a message when the reader crashes" is a strong answer.

## Design a service: numbers first

The classic task: "Design price alerts. Users say *tell me when AAPL is above 200*, and get a message within a few seconds." Do not draw boxes yet. Ask, then calculate:

```py run
users, alerts_each = 100_000, 5
symbols, updates_per_second = 5_000, 1

alerts = users * alerts_each
print(f"{alerts:,} alerts, {alerts / symbols:.0f} per symbol")
print(f"{symbols * updates_per_second:,} prices per second")
print(f"{symbols * updates_per_second * alerts / symbols:,.0f} comparisons per second, if every price looks at every alert of its symbol")
print(f"{alerts * 100 / 1e6:.0f} MB in memory, at 100 bytes each")
```
```out
500,000 alerts, 100 per symbol
5,000 prices per second
500,000 comparisons per second, if every price looks at every alert of its symbol
50 MB in memory, at 100 bytes each
```

These four lines decide the design. All alerts fit into the memory of one machine. The number of prices is moderate. Half a million comparisons per second are a lot for Python, but nearly all of them are useless: if AAPL goes from 195.10 to 195.20, only alerts between these two prices matter.

So sort the alerts of each symbol by their price, and look only at the front:

```py given
import heapq
from collections import defaultdict

class AlertBook:
    """Alerts of the kind "above". For each symbol the lowest price is always in front."""
    def __init__(self):
        self.waiting = defaultdict(list)

    def add(self, symbol, above, user):
        heapq.heappush(self.waiting[symbol], (above, user))

    def on_price(self, symbol, price):
        hit, heap = [], self.waiting[symbol]
        while heap and heap[0][0] < price:
            hit.append(heapq.heappop(heap))
        return hit
```

```py run
book = AlertBook()
for above, user in [(200, "ben"), (196, "asha"), (250, "mia"), (198, "ben")]:
    book.add("AAPL", above, user)

for price in [195, 197, 197.5, 201]:
    print(price, book.on_price("AAPL", price))
```
```out
195 []
197 [(196, 'asha')]
197.5 []
201 [(198, 'ben'), (200, 'ben')]
```

- `heapq` keeps the smallest entry at position 0. Most prices need one single comparison: "is even the lowest one reached?" No, done.
- An alert that has fired is taken out. So it sends one message and not one per second.

Now the boxes, each with its reason:

```text
price feed -> matcher -> table "to send" -> sender -> mail, push
                 ^
API (add, list, delete) -> database: alerts
```

1. **API and database:** the truth about all alerts. After a restart the matcher loads them from there.
2. **Matcher:** holds the open alerts in memory. If one machine is not enough, split by symbol: A to M here, N to Z there.
3. **Table "to send":** a hit is written down before it is sent. If the mail service is down, nothing is lost.
4. **Sender:** takes entries from the table, with retries. Each message has a key, so that it goes out once.

Then speak about what goes wrong before anybody asks: the feed stands still (show the age of the last price), the matcher crashes (it loads again, and compares with the current price), a price jumps back and forth around 200 (fire once, then switch off).

## Read a change that looks clean

You get thirty lines that an AI wrote. They are formatted well, the names are good, the tests are green. Reading from top to bottom finds little. Go through it with **questions** instead, always the same ones:

1. **Who?** Is the user checked, and does every query contain the owner?
2. **What comes in?** Types, limits, unknown fields, text inside SQL?
3. **Twice?** What if this runs two times, or two at the same moment?
4. **Half?** What if it crashes after the first of two steps?
5. **Slow?** A time limit for each call? A query in a loop? A list without an end?
6. **Silent?** Which errors are swallowed? What would nobody notice?

Try it here. Each line works, and the tests of the author are green:

```py
@app.post("/transfer")
async def transfer(source: int, target: int, amount: float, user=Depends(current_user)):
    balance = db.execute(f"SELECT cash FROM accounts WHERE id = {source}").fetchone()[0]
    if balance >= amount:
        db.execute("UPDATE accounts SET cash = cash - ? WHERE id = ?", (amount, source))
        db.commit()
        db.execute("UPDATE accounts SET cash = cash + ? WHERE id = ?", (amount, target))
        db.commit()
        try:
            requests.post("https://chat.example/notify", json={"text": "done"})
        except Exception:
            pass
    return {"ok": True}
```

| Question | What it finds |
|---|---|
| Who? | `user` is there but never used. Anybody who is signed in can empty any account. |
| What comes in? | A negative `amount` moves money the other way. Money is a `float`. |
| Twice? | The balance is read, then used. Two transfers at once can both see enough. A repeated click pays twice. |
| Half? | A crash between the two commits, and the money is gone from one account and never arrives. |
| Slow? | `requests` without a time limit, inside `async def`. The whole server stands still. |
| Silent? | Too little money gives `{"ok": true}`. The caller believes that it was paid. |

Eight mistakes, and not one of them is a typing mistake. In an interview, begin with the worst: "The first thing I would not let through is ...". That shows judgement, and not only that you can find things.

# Practice

## What it costs
medium | 6 | concepts
kind: match
part: Short questions, short answers
labels: index | cache | queue | signed token | read copy

Each tool has a price. Which one is meant?

```pairs
Every insert and update gets a little slower => index | The sorted copy has to be kept up to date with every change.
You cannot take it back before its time is over => signed token | Nobody looks it up, so nobody notices that it should no longer count.
A user may not see what they have just saved => read copy | The copy is a moment behind the main database.
You need a plan for throwing away old values => cache | Otherwise it goes on answering with something that is no longer true.
The answer to the user can only be "accepted" => queue | The work is done later, so the result is not known yet.
```

### Question
What does each tool do to become fast? And what goes missing on the way?

### Logic
1. Index and cache keep a second version of the data. One is always right and slows down writing, the other one can be outdated.
2. A read copy is a whole second database, a little behind.
3. A token saves the lookup, a queue saves the waiting.

### Code
Practise it with every tool that you mention in an interview: one sentence for the benefit, one for the price.

## The third sentence
medium | 4 | concepts, interview
kind: choice
part: Short questions, short answers

"Why would you put a queue between your API and the broker?" Which answer convinces an experienced interviewer the most?

```choices
+ "Orders survive if the broker is down. In return the user only gets 'accepted', and I must handle duplicates." | Benefit and price in two sentences, both about this very case.
- "Because queues make a system scalable and robust, and every modern architecture uses them for good reasons." | Big words. It would fit any question.
- "It is faster, because the broker does not have to answer before we do, and speed matters in trading." | For the user yes. But the order itself gets to the broker later, and here that is the point.
- "I would take Kafka, since it handles millions of messages per second and is used by large companies." | A name instead of a reason. And a desk does not send millions of orders per second.
```

### Question
Which answer says what gets worse?

### Logic
1. Everybody knows the advantages.
2. Whoever has built one knows the price as well.

### Code
A good habit: end your answer with "the price is ...". If you cannot find one, you do not know the tool well enough yet.

## Work it out first
easy | 4 | capacity
kind: number
part: Design a service: numbers first
answer: 86.4
tolerance: 0.5
unit: GB

A service stores each price that arrives: 2,000 per second, 50 bytes each, ten hours a day. How many gigabytes (1 GB = 1,000,000,000 bytes) are that in 24 trading days?

### Question
How many seconds have ten hours, and how many bytes come in per second?

### Logic
1. 2,000 times 50 are 100,000 bytes per second.
2. Ten hours are 36,000 seconds: 3.6 GB per day.
3. Times 24 days.

### Code
```py
print(2_000 * 50 * 10 * 3600 * 24 / 1e9)
```

This fits on one disk. So nobody needs a distributed system for it, and you may say that aloud. Simple and big enough is the best design.

## Above and below
medium | 11 | heap, design
part: Design a service: numbers first

Extend the idea of the lesson. Write `Book` for one symbol with alerts of both kinds:

- `add(kind, price, user)`, where `kind` is `"above"` or `"below"`
- `on_price(price)` returns the sorted list of users whose alert fires: `above` if the price is higher than the one in the alert, `below` if it is lower. An alert that has fired is gone.

Do not go through all alerts for each price.

```py starter
class Book:
    def __init__(self):
        self.alerts = []

    def add(self, kind, price, user):
        self.alerts.append((kind, price, user))

    def on_price(self, price):
        return []
```

```py tests
book = Book()
for kind, price, user in [("above", 200, "ben"), ("below", 180, "asha"), ("above", 210, "mia"), ("below", 190, "leo"), ("above", 205, "asha")]: book.add(kind, price, user)
book.on_price(195) == []
(book.on_price(200), book.on_price(190)) == ([], [])
book.on_price(206) == ["asha", "ben"]
book.on_price(206) == []
book.on_price(170) == ["asha", "leo"]
book.on_price(500) == ["mia"]
class Seen(float):
    count = 0
    def __lt__(self, other): Seen.count += 1; return float(self) < float(other)
    def __gt__(self, other): Seen.count += 1; return float(self) > float(other)
big = Book()
for n in range(20_000): big.add("above", 1000 + n, "x"); big.add("below", 500 - n / 100, "y")
(big.on_price(Seen(700)), Seen.count < 10) == ([], True)
```

### Question
Which alert of each kind fires first when the price goes up, and which when it goes down?

### Logic
1. For `above` the lowest price comes first: a normal heap.
2. For `below` the highest comes first. `heapq` only knows "the smallest first", so store the price with a minus.
3. `on_price` takes from both heaps as long as the front one fires.
4. Collect the users and sort them.

### Code
```py
import heapq

class Book:
    def __init__(self):
        self.above, self.below = [], []

    def add(self, kind, price, user):
        if kind == "above":
            heapq.heappush(self.above, (price, user))
        else:
            heapq.heappush(self.below, (-price, user))

    def on_price(self, price):
        users = []
        while self.above and price > self.above[0][0]:
            users.append(heapq.heappop(self.above)[1])
        while self.below and price < -self.below[0][0]:
            users.append(heapq.heappop(self.below)[1])
        return sorted(users)
```

Then expect the next question: "How do you delete an alert?" In a heap that is slow. Mark it as deleted in a set and skip it when it comes to the front.

## Which box can fail
medium | 5 | design, failure
kind: choice
part: Design a service: numbers first

In the design for the alerts the matcher crashes, and is running again after 20 seconds. In the meantime AAPL went from 199 to 201 and back to 199. Ben's alert "above 200" has not fired. What is the best thing to say about it?

```choices
+ "It is missed. If that matters, it reads the gap again from a stored feed." | It names the gap, asks whether it matters, and has a repair.
- "This cannot happen, because the matcher is restarted at once." | Twenty seconds were enough. Restarting is not the same as not having been away.
- "Then we take two matchers instead of one, and everything is safe." | Then both send, or both have to agree who does. That is a new problem, and nobody has spoken about it.
- "The user can look at the chart later and will see the jump there." | The service promises a message. Without a word about the gap the promise is broken.
```

### Question
What did the matcher not see, and where could it still be found?

### Logic
1. The matcher keeps nothing about prices that came while it was down.
2. If the feed is stored with numbers, it can go on where it stopped.
3. Whether that is worth it depends on the promise to the user.

### Code
Interviewers like to ask "and what if this box dies?" for each box in your drawing. Do it yourself, before they ask.

## Only a hundred per minute
hard | 12 | rate limit, deque
part: Design a service: numbers first

A classic for the coding part: write `Limiter(most, seconds)` with the method `allow(user, now)`. It returns `True` if this user has had fewer than `most` allowed calls in the last `seconds`. Refused calls do not count. A call exactly `seconds` ago does not count any more. `now` never goes backwards. Old entries must not stay in memory.

```py starter
class Limiter:
    def __init__(self, most, seconds):
        self.most, self.seconds = most, seconds
        self.calls = {}

    def allow(self, user, now):
        return True
```

```py tests
l = Limiter(2, 10)
[l.allow("ben", t) for t in (0, 1, 2, 9)] == [True, True, False, False]
l.allow("asha", 2) == True
l.allow("ben", 10) == True
(l.allow("ben", 10.5), l.allow("ben", 11)) == (False, True)
import sys
big = Limiter(3, 1)
all(big.allow("ben", t) for t in range(5000)) == True
sum(len(c) for c in big.calls.values()) <= 3
one = Limiter(1, 5)
[one.allow("x", t) for t in (0, 4, 5, 9, 10)] == [True, False, True, False, True]
```

### Question
What do you have to remember for each user, and which of it can be thrown away with each call?

### Logic
1. Keep the times of the allowed calls for each user, the oldest in front: a `deque`.
2. At each call remove times from the front while they are `now - seconds` or older.
3. If fewer than `most` are left, store `now` and allow the call. Otherwise refuse.

### Code
```py
from collections import deque

class Limiter:
    def __init__(self, most, seconds):
        self.most, self.seconds = most, seconds
        self.calls = {}

    def allow(self, user, now):
        times = self.calls.setdefault(user, deque())
        while times and times[0] <= now - self.seconds:
            times.popleft()
        if len(times) >= self.most:
            return False
        times.append(now)
        return True
```

Each time is stored once and removed once, so a call is fast on average, no matter how high the limit is. The follow-up question is certain: "And with four servers?" Then the numbers have to lie in one shared place, such as Redis.

## Eight in thirty lines
medium | 7 | review
kind: choice
part: Read a change that looks clean

This endpoint is supposed to delete an alert. The tests are green. Which mistakes are really in it? Pick every one that is right.

```py
@app.get("/alerts/{number}/delete")
def delete(number: int, user=Depends(current_user)):
    try:
        db.execute("DELETE FROM alerts WHERE id = ?", (number,))
        db.commit()
    except Exception as error:
        return {"ok": False, "error": str(error)}
    return {"ok": True}
```

```choices
+ Anybody who is signed in can delete any alert | The owner is missing in the `WHERE`.
+ A preview of the link deletes the alert | A `GET` must not change anything. Chats and mail programs open links by themselves.
+ An error is sent with status 200 and its full text | The caller has to look for `ok`, and strangers see inner details.
+ A number that does not exist gives `{"ok": true}` | `DELETE` without a hit is no error for the database. Look at `rowcount`.
- The number can be used for SQL injection | It is an `int`, and it travels through a question mark. This line is fine.
- `Depends(current_user)` has to be called with brackets | `Depends` calls the function itself. This is right.
```

### Question
Go through the questions: who, what comes in, twice, half, slow, silent.

### Logic
1. Who: `user` is there and never used.
2. The method is wrong for a change.
3. Silent: errors and "nothing found" look like success.
4. What comes in: a whole number through a parameter. Good.

### Code
Do not forget to say what is good. A reviewer who only finds mistakes is heard less than one who can tell the difference.

## Repair the transfer
hard | 14 | transaction, review
part: Read a change that looks clean

Write the core of the transfer from the lesson so that it holds. `transfer(db, user, source, target, cents)` moves whole cents between two accounts.

- `cents` must be greater than 0, and the two accounts must differ: otherwise `ValueError`
- the source has to belong to `user`: otherwise `LookupError`. The same if the source or the target does not exist
- too little money: `TooLittle`. Take the money away with **one** statement that checks the balance itself
- everything or nothing: after any error both balances are as before, and no transaction is open

```py given
import sqlite3

class TooLittle(Exception):
    pass

def new_db():
    db = sqlite3.connect(":memory:", isolation_level=None)
    db.execute("CREATE TABLE accounts (id INTEGER PRIMARY KEY, owner INTEGER, cents INTEGER NOT NULL)")
    db.executemany("INSERT INTO accounts VALUES (?, ?, ?)", [(1, 2, 10_000), (2, 3, 500), (3, 2, 0)])
    return db
```

```py starter
def transfer(db, user, source, target, cents):
    db.execute("UPDATE accounts SET cents = cents - ? WHERE id = ?", (cents, source))
    db.execute("UPDATE accounts SET cents = cents + ? WHERE id = ?", (cents, target))
```

```py tests
def play(*args):
    db = new_db()
    try: transfer(db, *args); result = "done"
    except (ValueError, LookupError, TooLittle) as e: result = type(e).__name__
    return result, [c for (c,) in db.execute("SELECT cents FROM accounts ORDER BY id")], db.in_transaction
SAME = [10_000, 500, 0]
play(2, 1, 2, 4_000) == ("done", [6_000, 4_500, 0], False)
play(2, 1, 3, 10_000) == ("done", [0, 500, 10_000], False)
play(2, 1, 2, 10_001) == ("TooLittle", SAME, False)
play(3, 1, 2, 100) == ("LookupError", SAME, False)
play(2, 9, 2, 100) == ("LookupError", SAME, False)
play(2, 1, 9, 100) == ("LookupError", SAME, False)
(play(2, 1, 2, 0), play(2, 1, 2, -100), play(2, 1, 1, 100)) == (("ValueError", SAME, False), ("ValueError", SAME, False), ("ValueError", SAME, False))
seen = []
db = new_db(); db.set_trace_callback(lambda sql: seen.append(sql.upper()))
done = transfer(db, 2, 1, 2, 100)
any("CENTS >=" in s or "CENTS >" in s or "- 100 >= 0" in s or "<= CENTS" in s for s in seen if s.lstrip().startswith("UPDATE")) == True
```

### Question
Which checks need no database? And how does an `UPDATE` tell you whether the balance was enough?

### Logic
1. Check `cents` and the two numbers first.
2. `BEGIN IMMEDIATE`. Everything after it stands in a `try`, with `ROLLBACK` for every error.
3. Look whether the source belongs to the user, otherwise `LookupError`.
4. `UPDATE ... SET cents = cents - ? WHERE id = ? AND cents >= ?`. If `rowcount` is 0, it was too little.
5. Add it to the target. If `rowcount` is 0, the target does not exist.
6. `COMMIT`.

### Code
```py
def transfer(db, user, source, target, cents):
    if cents <= 0 or source == target:
        raise ValueError("a positive amount between two accounts")
    db.execute("BEGIN IMMEDIATE")
    try:
        if not db.execute("SELECT 1 FROM accounts WHERE id = ? AND owner = ?", (source, user)).fetchone():
            raise LookupError("no such account")
        taken = db.execute("UPDATE accounts SET cents = cents - ? WHERE id = ? AND cents >= ?", (cents, source, cents))
        if taken.rowcount == 0:
            raise TooLittle("not enough money")
        given = db.execute("UPDATE accounts SET cents = cents + ? WHERE id = ?", (cents, target))
        if given.rowcount == 0:
            raise LookupError("no such account")
        db.execute("COMMIT")
    except BaseException:
        db.execute("ROLLBACK")
        raise
```

Compare it with the version in the lesson. It is ten lines longer, and each of them stands for a question from the list. What is still missing is the key against a second click.

## What comes first
easy | 4 | review, interview
kind: choice
part: Read a change that looks clean

You have five minutes for a review of a change that takes orders. You notice four things. Which one do you name first?

```choices
+ The query for an order does not check the owner | Everybody can see and change the orders of others. This must not go live.
- A function is 45 lines long and could be split | True, but nobody is harmed by it today.
- A variable is called `data2` | Worth a remark at the end, if there is time.
- A comment describes something that the code no longer does | It can mislead somebody later. It still comes after a hole in the wall.
```

### Question
What would be the worst that can happen with each one, if it went live today?

### Logic
1. Ask for the damage and not for the effort.
2. Strangers who see or change data stand above everything else, together with lost or doubled money.
3. Then what fails under load, then what is hard to read.

### Code
Sort your remarks in this way in daily work too: "must", "should", "a matter of taste". Then nobody has to guess what stops the release.
