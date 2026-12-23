---
title: Seeing what it does
about: Logs with an id, numbers that do not lie, and alarms that are worth waking up for
minutes: 30
---

Ben writes: "At three o'clock my order did not work." The service runs on four servers, and since then it has answered 200,000 requests. Can you find this one? Or did you even know about it before Ben did? In this module you build the three things that answer such questions: logs that a program can search, numbers that show how the service feels for its users, and alarms that somebody takes seriously.

| Word | In plain words |
|---|---|
| structured log | a line made of names and values, usually JSON, in place of a sentence |
| request id | a number that belongs to one request and stands in every line about it |
| metric | a number that is measured again and again, for example errors per minute |
| percentile | p99 = 300 ms means: 99 of 100 requests took at most 300 ms |
| label | an addition to a metric by which it can be split, such as the status code |
| alert | a rule that calls a person |

## Lines for a program

A normal log line is written for eyes: `Order 7 of Ben accepted in 12 ms`. With ten lines that is nice. With ten million lines a program has to search, and for a program a sentence is hard work. So write names and values:

```py given
import asyncio, bisect, contextvars, json, logging, re, secrets, sys
import httpx
from fastapi import FastAPI, Request
from fastapi.testclient import TestClient
```

```py run
class JsonLines(logging.Formatter):
    def format(self, record):
        return json.dumps({"level": record.levelname, "msg": record.getMessage()} | getattr(record, "data", {}))

handler = logging.StreamHandler(sys.stdout)
handler.setFormatter(JsonLines())
log = logging.getLogger("desk")
log.handlers, log.propagate = [handler], False
log.setLevel(logging.INFO)

log.info("order accepted", extra={"data": {"order": 7, "user": 2, "ms": 12}})
log.warning("order refused", extra={"data": {"user": 3, "reason": "limit", "ms": 4}})
```
```out
{"level": "INFO", "msg": "order accepted", "order": 7, "user": 2, "ms": 12}
{"level": "WARNING", "msg": "order refused", "user": 3, "reason": "limit", "ms": 4}
```

- `Formatter` decides what a line looks like. Everything else about `logging` stays as you know it.
- `msg` is always **the same text** for the same event. The values stand beside it. So "all refused orders of user 3 because of the limit" is a question that a program can answer.
- The service only writes to its normal output. The machine around it collects the lines of all servers and sends them to one place where you can search. A service that looks after its own log files has a second job.

In a real line there are also the time in UTC, the name of the server and the version of the program.

Which level for what?

| Level | When |
|---|---|
| `INFO` | something happened that you may want to find later: an order, a sign-in |
| `WARNING` | strange, but the service has helped itself: a second try worked |
| `ERROR` | somebody did not get what they asked for, and it is our fault |

A wrong input is not an `ERROR`. If every 422 of a typing mistake looks like a failure, nobody reads the real ones.

## One id through everything

A request writes several lines, and at the same time other requests write theirs. All of them end up mixed. The way out is an id that every line of a request carries. Nobody wants to hand it through all functions. Python has something for that, a **context variable**: it looks like a global variable, but every request has a value of its own.

```py run
request_id = contextvars.ContextVar("request_id", default="-")

def note(msg, **data):
    print(json.dumps({"id": request_id.get(), "msg": msg} | data))

app = FastAPI()

@app.middleware("http")
async def give_id(request: Request, call_next):
    request_id.set(request.headers.get("X-Request-ID") or secrets.token_hex(4))
    answer = await call_next(request)
    answer.headers["X-Request-ID"] = request_id.get()
    note("answered", path=request.url.path, status=answer.status_code)
    return answer

@app.get("/orders/{number}")
async def order(number: int):
    note("looking for order", order=number)
    await asyncio.sleep(0.1)
    note("found")
    return {"id": number}

async def two_at_once():
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app), base_url="https://desk.example") as client:
        await asyncio.gather(client.get("/orders/7", headers={"X-Request-ID": "ben-1"}),
                             client.get("/orders/8", headers={"X-Request-ID": "asha-1"}))
asyncio.run(two_at_once())
```
```out
{"id": "ben-1", "msg": "looking for order", "order": 7}
{"id": "asha-1", "msg": "looking for order", "order": 8}
{"id": "ben-1", "msg": "found"}
{"id": "asha-1", "msg": "found"}
{"id": "ben-1", "msg": "answered", "path": "/orders/7", "status": 200}
{"id": "asha-1", "msg": "answered", "path": "/orders/8", "status": 200}
```

- The lines of the two requests are mixed. With the id you can take them apart again.
- `note("found")` knows nothing about the request, and its line still has the right id.
- The id goes back to the browser in a header. If the page shows it with an error message, Ben can send it to you, and you find the lines in seconds.
- If the caller brings an id, keep it. This way the line of the page, your service and the service behind it can be put together. When your service calls another one, send the id along.

One step further are **traces**: they also store how long each part took, and draw it as bars below each other. The usual package is OpenTelemetry, and the usual header is called `traceparent`. The idea is the same id.

## What to count

A log tells you about one request. For the question "how is it going?" you need numbers. Four of them say nearly everything about a service:

| Number | Question | Example |
|---|---|---|
| traffic | how much is there to do? | 180 requests per second |
| errors | how many go wrong? | 0.2 % with status 5xx |
| duration | how long do people wait? | p99 is 240 ms |
| saturation | how full is it? | 14 of 20 database connections in use |

There are three kinds of numbers behind it:

- A **counter** only goes up: requests, errors. The interesting thing is how fast it grows.
- A **gauge** goes up and down: open connections, jobs that are waiting.
- A **histogram** counts how many values fall into which range: durations, sizes.

A program such as Prometheus asks each server every few seconds for its numbers, at an address like `/metrics`. The answer is plain text:

```text
http_requests_total{path="/orders/{number}",status="200"} 18342
http_requests_total{path="/orders/{number}",status="500"} 7
db_connections_in_use 14
```

What stands in the curly brackets are the labels. Each combination of values is a series of its own, which has to be stored. Four addresses times five status codes are 20 series. But with the user as a label, 50,000 users make a million of them, and the system for the numbers falls over. The same happens with the real path `/orders/8812` in place of the pattern. Rule: a label has few values that you know in advance. Everything with many values belongs into the log.

## The average lies

```py run
times = [20] * 980 + [3000] * 20
times.sort()
print("average:", sum(times) / len(times))
for share in (0.5, 0.95, 0.99):
    print(f"p{share * 100:.0f}:", times[int(share * len(times)) - 1])
```
```out
average: 79.6
p50: 20
p95: 20
p99: 3000
```

The average says 80 ms, and there was not one single request that took 80 ms. The truth is: nearly all are fast, and 2 of 100 take three seconds. p99 shows that. And 2 of 100 is not rare. A page that makes 30 requests has hit at least one slow one nearly half of the time.

No service can keep every duration of a month. So it counts them in **buckets**:

```py given
class Histogram:
    def __init__(self, bounds=(10, 25, 50, 100, 250, 500, 1000)):
        self.bounds, self.counts = bounds, [0] * (len(bounds) + 1)

    def observe(self, ms):
        self.counts[bisect.bisect_left(self.bounds, ms)] += 1

    def percentile(self, share):
        """The upper end of the bucket in which this percentile lies."""
        wanted, seen = share * sum(self.counts), 0
        for bound, count in zip([*self.bounds, float("inf")], self.counts):
            seen += count
            if seen >= wanted:
                return bound
```

```py run
one, two = Histogram(), Histogram()
for ms in [8, 20, 22, 24, 31, 40, 45, 60, 80, 90] * 100:
    one.observe(ms)
for ms in [700] * 5:
    two.observe(ms)

print(one.counts)
print("p99 of server 1:", one.percentile(0.99), "| p99 of server 2:", two.percentile(0.99))

both = Histogram()
both.counts = [a + b for a, b in zip(one.counts, two.counts)]
print("p99 of both:", both.percentile(0.99), "| average of the two:", (100 + 1000) / 2)
```
```out
[100, 300, 300, 300, 0, 0, 0, 0]
p99 of server 1: 100 | p99 of server 2: 1000
p99 of both: 100 | average of the two: 550.0
```

- The eighth counter is for everything above the last limit.
- Eight numbers per server are enough, no matter how many requests there were. The price: you only know the range. "p99 is at most 100 ms" is precise enough for nearly all questions.
- **Never take the average of percentiles.** Server 2 had only 5 requests and server 1 had 1,000, so they must not count the same. Buckets can be added, and then the percentile is right.
- Choose the limits around the value that matters to you. If your promise is 200 ms, then 200 has to be one of them.

## What is worth waking somebody

An alarm at night must mean: somebody is suffering now, and a person can do something about it. If that is not true three times in a row, nobody gets up the fourth time.

| Alarm | Good? | Why |
|---|---|---|
| "The processor is at 90 %" | no | perhaps everything is fine. Look at it in the morning |
| "One request failed" | no | it happens every day |
| "5 % of all orders have failed for five minutes" | yes | users notice it, and it does not go away by itself |
| "The disk will be full in 4 hours" | yes | nobody suffers yet, but tonight it is certain |

So a good rule looks at what users feel, takes a **share** and not a number, waits a few minutes, and knows what to do with little traffic:

```py run
def should_wake(minutes, share=0.05, long=5, at_least=100):
    last = minutes[-long:]
    requests = sum(n for n, _ in last)
    return len(last) == long and requests >= at_least and all(bad > share * n for n, bad in last)

calm, storm, blip = (400, 1), (400, 60), (400, 200)
print("one bad minute:  ", should_wake([calm] * 9 + [blip]))
print("five bad minutes:", should_wake([calm] * 5 + [storm] * 5))
print("at night, 1 of 3:", should_wake([(3, 1)] * 10))
```
```out
one bad minute:   False
five bad minutes: True
at night, 1 of 3: False
```

- `minutes` is a list of pairs: requests and failures in each minute.
- The third line is why `at_least` is there. One failure of three requests is 33 %, but nobody has to get up for it.

And what if the service sends nothing at all any more? Then no rule about errors fires, because there are no errors. So one more rule has to say: no numbers for three minutes is an alarm as well. And something from outside should open your page once a minute, as a user would.

Write into every alarm what is wrong, since when, who is affected, a link to the numbers, and the first thing to try. At four in the morning nobody thinks well.

**In an interview**: "The service is slow. How do you find out why?" Go from the large to the small. First the four numbers: since when, for all or for one address, more traffic or not? Then a slow request with its id: where did the time go? Then what has changed: a release, a job, more data?

# Practice

## Sentence or fields
easy | 4 | logs
kind: choice
part: Lines for a program

You want to know which symbols were refused most often last week. Which line makes that easy?

```choices
+ `log.info("order refused", extra={"data": {"symbol": s, "reason": r}})` | The same text each time, and the symbol is a field. A program can count it.
- `log.info(f"Sorry, the order for {s} was refused because of {r}")` | Every line is a different text. Somebody has to write a pattern, and it breaks with the next change of words.
- `log.error("refused")` | Now you know that it happened, but not for which symbol. And a refused order is no failure of the service.
- `print("order", s, r)` | No level, no names. After three weeks nobody knows which value was which.
```

### Question
In which line can a program find the symbol without guessing?

### Logic
1. To count something, all equal events must have the same text.
2. What you want to group by has to be a field of its own.

### Code
The same rule as in a table: one fact, one column.

## The story of one request
easy | 8 | structured logs
part: Lines for a program

Write `story(lines, request_id)`. `lines` is a list of log lines. Return the list of `msg` of all lines with this `id`, sorted by `at`. Lines that are no JSON objects are skipped, because other programs write into the same place.

```py given
import json
LINES = [
    '{"at": 3, "id": "ben-1", "msg": "order stored"}',
    'Starting server on port 8000',
    '{"at": 1, "id": "ben-1", "msg": "order arrived"}',
    '{"at": 2, "id": "asha-1", "msg": "order arrived"}',
    '17',
    '{"at": 9, "msg": "cleaning up"}',
    '{"at": 5, "id": "ben-1", "msg": "answered"}',
]
```

```py starter
def story(lines, request_id):
    return [json.loads(line)["msg"] for line in lines]
```

```py tests
story(LINES, "ben-1") == ["order arrived", "order stored", "answered"]
story(LINES, "asha-1") == ["order arrived"]
story(LINES, "nobody") == []
story(['{"at": 1, "id": "x", "msg": "a"', '{"at": 2, "id": "x", "msg": "b"}', "[]", ""], "x") == ["b"]
```

### Question
What can `json.loads` give you apart from a dictionary, and what if the line is no JSON at all?

### Logic
1. Read each line in a `try`. A `ValueError` means: skip it.
2. If the result is no dictionary, skip it too. `17` is valid JSON.
3. Compare with `.get("id")`, because the field may be missing.
4. Sort by `at` and return the messages.

### Code
```py
def story(lines, request_id):
    found = []
    for line in lines:
        try:
            entry = json.loads(line)
        except ValueError:
            continue
        if isinstance(entry, dict) and entry.get("id") == request_id:
            found.append(entry)
    return [entry["msg"] for entry in sorted(found, key=lambda entry: entry["at"])]
```

Systems for logs do exactly this, only with an index. Lines of several servers arrive in any order, that is why the time is in the line.

## Two requests, one variable
hard | 10 | context variables, async
kind: bug
part: One id through everything

The id is stored so that every function can find it. With one request at a time all is well. With two at once, some lines carry the id of the other request. Correct the marked line and what depends on it.

```py given
import asyncio, contextvars
LINES = []
```

```py buggy
class Current:
    value = "-"

    def set(self, value):
        self.value = value

    def get(self):
        return self.value

current = Current()  #!bug

def note(msg):
    LINES.append((current.get(), msg))

async def handle(request_id):
    current.set(request_id)
    note("start")
    await asyncio.sleep(0.1)
    note("end")
```

```py tests
async def together(*ids):
    LINES.clear()
    await asyncio.gather(*[handle(i) for i in ids])
    return sorted(LINES)
asyncio.run(together("a")) == [("a", "end"), ("a", "start")]
asyncio.run(together("a", "b")) == [("a", "end"), ("a", "start"), ("b", "end"), ("b", "start")]
len(set(asyncio.run(together("a", "b", "c", "d")))) == 8
def outside(): LINES.clear(); note("no request"); return LINES[0]
outside() == ("-", "no request")
```

### Question
While request a waits in `sleep`, what does request b do with the variable?

### Logic
1. a stores its id and waits.
2. b stores its own id in the same place.
3. a wakes up and reads the id of b.
4. A `ContextVar` keeps a value for each task. It has `set` and `get` too.

### Code
```py
current = contextvars.ContextVar("request_id", default="-")

def note(msg):
    LINES.append((current.get(), msg))

async def handle(request_id):
    current.set(request_id)
    note("start")
    await asyncio.sleep(0.1)
    note("end")
```

The same mistake with the **user** in place of the id would be a disaster: Ben would see the orders of Asha, but only if both click in the same moment. No normal test finds that.

## An id from outside
medium | 9 | middleware, header
part: One id through everything

Write the middleware `give_id` for `app`:

- If the request brings a header `X-Request-ID` that consists of 1 to 32 letters, digits or `-`, keep this id. Otherwise make a new one with `secrets.token_hex(8)`.
- Put it into the context variable `request_id` before the endpoint runs, and into the header `X-Request-ID` of the answer.

```py given
import contextvars, re, secrets
from fastapi import FastAPI, Request
request_id = contextvars.ContextVar("request_id", default="-")
app = FastAPI()

@app.get("/id")
async def show():
    return request_id.get()
```

```py starter
@app.middleware("http")
async def give_id(request: Request, call_next):
    return await call_next(request)
```

```py tests
from fastapi.testclient import TestClient
def ask(sent=None, path="/id"): return TestClient(app).get(path, headers={"X-Request-ID": sent} if sent is not None else {})
(ask("ben-1").json(), ask("ben-1").headers.get("X-Request-ID")) == ("ben-1", "ben-1")
bool(re.fullmatch("[0-9a-f]{16}", ask().json())) == True
(lambda a: a.json() == a.headers.get("X-Request-ID"))(ask()) == True
ask().json() != ask().json()
[bool(re.fullmatch("[0-9a-f]{16}", ask(bad).json())) for bad in ("", "a b", "x" * 33, 'x"},{"level":"ERROR')] == [True, True, True, True]
ask("x" * 32).json() == "x" * 32
ask("ben-2", "/nothing").headers.get("X-Request-ID") == "ben-2"
```

### Question
Why should you not take every text that somebody sends as an id?

### Logic
1. Read the header, with an empty text as default.
2. `re.fullmatch(r"[A-Za-z0-9-]{1,32}", text)` decides whether it is fine.
3. `request_id.set(...)`, then `await call_next(request)`, then set the header of the answer.

### Code
```py
@app.middleware("http")
async def give_id(request: Request, call_next):
    sent = request.headers.get("X-Request-ID", "")
    number = sent if re.fullmatch(r"[A-Za-z0-9-]{1,32}", sent) else secrets.token_hex(8)
    request_id.set(number)
    answer = await call_next(request)
    answer.headers["X-Request-ID"] = number
    return answer
```

The id comes from outside and ends up in your logs. Without the check somebody could send a megabyte, or a text that looks like a log line of its own.

## Counter, gauge or histogram
easy | 5 | metrics
kind: match
part: What to count
labels: counter | gauge | histogram

Which kind of number fits?

```pairs
Orders accepted since the start of the program => counter | It only goes up. The speed is the interesting part.
Jobs that are waiting at the moment => gauge | It goes up and down, and the current value counts.
How long the answers of `/orders` take => histogram | You want p50 and p99, so you need the ranges.
Failed sign-ins => counter | A sudden steep rise is what you look for.
Database connections in use => gauge | 14 now, 3 in a minute.
```

### Question
Can the value fall? And do you want one number or a spread?

### Logic
1. It only grows: counter.
2. It rises and falls: gauge.
3. The spread matters: histogram.

### Code
After a restart a counter begins at 0 again. The systems that read it know that, and take a fall for a restart.

## A million series
medium | 4 | labels
kind: choice
part: What to count

Since yesterday the system for the numbers needs ten times as much memory. A change added labels to `http_requests_total`. Which ones are harmful? Pick every one that is right.

```choices
+ `user_id` | As many series as users, multiplied by all other labels.
+ `path="/orders/8812"` | Every order makes a new series. Use the pattern `/orders/{number}`.
- `status` | A handful of values that are known in advance.
- `method` | Five or six values.
```

### Question
For which label can you write down all values before the service starts?

### Logic
1. Each combination of values is stored for itself.
2. Few fixed values are fine.
3. Values that come from users or from data grow without an end.

### Code
"Which user has the most errors?" is a question for the logs. There `user` is a field, and a field costs nothing extra.

## The percentile from the buckets
medium | 9 | percentile, buckets
part: The average lies

Write `percentile(bounds, counts, share)`. `counts` has one entry more than `bounds`, the last one is for everything above. Return the upper end of the bucket in which the percentile lies, or `None` if there are no values or if it lies above the last bound. An honest "I do not know" is better than a wrong number.

```py starter
def percentile(bounds, counts, share):
    return bounds[-1]
```

```py tests
B = [10, 50, 100, 500]
percentile(B, [50, 40, 9, 1, 0], 0.50) == 10
percentile(B, [50, 40, 9, 1, 0], 0.51) == 50
percentile(B, [50, 40, 9, 1, 0], 0.99) == 100
percentile(B, [50, 40, 9, 1, 0], 1.0) == 500
percentile(B, [90, 0, 0, 5, 5], 0.99) == None
percentile(B, [90, 0, 0, 5, 5], 0.95) == 500
percentile(B, [0, 0, 0, 0, 0], 0.5) == None
percentile(B, [0, 0, 7, 0, 0], 0.01) == 100
```

### Question
How many values have to be below the result, and in which bucket do you reach this number?

### Logic
1. `wanted = share * sum(counts)`. If the sum is 0, return `None`.
2. Go through the buckets and add the counts.
3. As soon as the sum reaches `wanted`, return the bound.
4. If the bounds are used up, return `None`.

### Code
```py
def percentile(bounds, counts, share):
    wanted, seen = share * sum(counts), 0
    if wanted == 0:
        return None
    for bound, count in zip(bounds, counts):
        seen += count
        if seen >= wanted:
            return bound
    return None
```

`zip` stops at the shorter list, so the last bucket is left out by itself. Real systems also guess a value within the bucket. It looks more precise, but it is not.

## Two servers, one number
medium | 5 | percentile
kind: choice
part: The average lies

Server 1 answered 10,000 requests, its p99 is 40 ms. Server 2 has just started, it answered 100 requests, its p99 is 2,000 ms. How do you get the p99 of the whole service?

```choices
+ Add up the buckets of both and work it out from them | Then every request counts once, no matter where it was answered.
- Take the average: 1,020 ms | 100 slow requests would count as much as 10,000 fast ones.
- Take the larger one: 2,000 ms | That is the worst server and not the service. It is good to know, but it is another question.
- Weigh both by their requests: about 59 ms | It looks clever. But a percentile is a place in a sorted list, and places cannot be averaged.
```

### Question
What would you need in order to sort all 10,100 durations?

### Logic
1. A percentile only makes sense for a list of values.
2. For both servers together you need the list of both.
3. Buckets are this list in short form, and they can be added.

### Code
If a dashboard shows "p99, average over all servers", the number has no meaning. This mistake is found in many companies.

## Wake somebody or not
medium | 9 | alerting
part: What is worth waking somebody

Write `should_wake(minutes)`. Each entry is a pair (requests, failures) for one minute, or `None` if the service sent nothing in that minute. Return the reason as a text, or `None`:

1. `"silent"` if the last three entries are all `None`
2. `"errors"` if there are at least five entries, none of the last five is `None`, together they have at least 100 requests, and in each of them **more than** 5 % failed
3. otherwise `None`

```py starter
def should_wake(minutes):
    return None
```

```py tests
ok, bad = (200, 2), (200, 11)
should_wake([ok] * 10) == None
should_wake([ok] * 5 + [bad] * 5) == "errors"
should_wake([ok] * 6 + [bad] * 4) == None
should_wake([bad] * 4) == None
should_wake([bad] * 9 + [ok]) == None
should_wake([(200, 10)] * 5) == None
should_wake([(10, 5)] * 5) == None
should_wake([(20, 5)] * 5) == "errors"
(should_wake([ok] * 5 + [None] * 2), should_wake([ok] * 5 + [None] * 3)) == (None, "silent")
should_wake([bad] * 3 + [None] + [bad] * 4) == None
should_wake([(0, 0)] * 5) == None
```

### Question
Which part of the list does each rule look at, and what if the list is too short?

### Logic
1. `last = minutes[-3:]`. If it has three entries and all are `None`: silent.
2. `last = minutes[-5:]`. If it is shorter than five or contains `None`: nothing.
3. Fewer than 100 requests in all: nothing.
4. All five with `bad > 0.05 * n`: errors.

### Code
```py
def should_wake(minutes):
    if len(minutes) >= 3 and all(entry is None for entry in minutes[-3:]):
        return "silent"
    last = minutes[-5:]
    if len(last) < 5 or None in last:
        return None
    if sum(n for n, _ in last) < 100:
        return None
    return "errors" if all(bad > 0.05 * n for n, bad in last) else None
```

The rule about silence comes first for a reason. A service that has crashed completely has an error share of exactly nothing.

## The best of four alarms
easy | 4 | alerting
kind: choice
part: What is worth waking somebody

You may set up a single alarm that calls somebody at night. Which one?

```choices
+ Share of failed orders above 5 % for five minutes | It fires when users suffer, whatever the cause is.
- The processor is above 90 % for five minutes | It can be a harmless job at night. And many failures happen with an idle processor.
- Any line with the level `ERROR` in the log | After a week nobody gets up for it.
- A server was stopped and started again | This is what the platform does by itself. If users notice nothing, the morning is early enough.
```

### Question
Which one stays right, no matter what breaks?

### Logic
1. There are a hundred causes, and you do not know the next one.
2. All of them end in the same symptom: it does not work for the users.

### Code
Causes belong on the dashboard that you open after the call. Symptoms belong into the alarm.
