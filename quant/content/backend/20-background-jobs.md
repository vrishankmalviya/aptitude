---
title: Work that happens later
about: Answer 202 at once, a job table that survives a crash, the outbox, and jobs every night
minutes: 30
---

A report takes two minutes. Nobody waits that long for a page, and the connection would be cut before. So the server says "I have written it down", and the work is done later by somebody else. That sounds small, but there are three traps in it: jobs that get lost, jobs that run twice, and messages about things that never happened. In this module you build a job table that avoids them.

| Word | In plain words |
|---|---|
| job | a piece of work that is written down and done later |
| worker | a program of its own that takes jobs and does them |
| lease | a job is lent to a worker for a limited time. After that, somebody else may take it |
| backoff | waiting longer after each failed try |
| outbox | a table for messages that still have to be sent |
| dead job | a job that has failed so often that a person has to look at it |

## Answer first, work later

The status code for this is **202 Accepted**: understood and written down, but not done yet. The answer also says where to ask for the result:

```py given
import sqlite3
from fastapi import BackgroundTasks, FastAPI, HTTPException, Response
from fastapi.testclient import TestClient

def new_db():
    db = sqlite3.connect(":memory:", check_same_thread=False)
    db.executescript("""
    CREATE TABLE jobs (job_id INTEGER PRIMARY KEY, kind TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'waiting',
                       run_after INTEGER NOT NULL DEFAULT 0, attempts INTEGER NOT NULL DEFAULT 0, leased_until INTEGER, result TEXT);
    CREATE TABLE orders (order_id INTEGER PRIMARY KEY, symbol TEXT NOT NULL, qty INTEGER NOT NULL);
    CREATE TABLE outbox (message_id INTEGER PRIMARY KEY, text TEXT NOT NULL, sent INTEGER NOT NULL DEFAULT 0);
    """)
    return db

db = new_db()
```

```py run
app = FastAPI()

@app.post("/reports", status_code=202)
def order_report(response: Response):
    with db:
        job_id = db.execute("INSERT INTO jobs (kind) VALUES ('report')").lastrowid
    response.headers["Location"] = f"/jobs/{job_id}"
    return {"job_id": job_id, "status": "waiting"}

@app.get("/jobs/{job_id}")
def read_job(job_id: int):
    row = db.execute("SELECT status, result FROM jobs WHERE job_id = ?", (job_id,)).fetchone()
    if row is None:
        raise HTTPException(404, "No such job")
    return {"status": row[0], "result": row[1]}

page = TestClient(app)
answer = page.post("/reports")
print(answer.status_code, answer.headers["Location"], answer.json())
print(page.get("/jobs/1").json())

db.execute("UPDATE jobs SET status = 'done', result = '/files/report-1.csv' WHERE job_id = 1")   # a worker did it
print(page.get("/jobs/1").json())
```
```out
202 /jobs/1 {'job_id': 1, 'status': 'waiting'}
{'status': 'waiting', 'result': None}
{'status': 'done', 'result': '/files/report-1.csv'}
```

- The endpoint does one small thing: it stores a row. That takes a millisecond.
- `Location` names the address of the job. The page asks there every few seconds, until the status is `done` or `failed`.
- The answer says "waiting" and not "your report is ready". A page that shows a green tick after a 202 is lying.

What belongs into the background? Everything that takes longer than a second or two, and everything that depends on another service: mails, big exports, calculations for the whole desk. What the user needs to know **now** does not belong there. "Is there enough cash for this order?" must be answered before the 200.

## Why BackgroundTasks forgets

FastAPI has something that looks like the solution:

```py run
app = FastAPI()

def send_mail(to):
    print("sending a mail to", to)
    raise ConnectionError("the mail server does not answer")

@app.post("/orders", status_code=201)
def new_order(tasks: BackgroundTasks):
    tasks.add_task(send_mail, "ben@desk.example")
    print("the answer goes out")
    return {"status": "stored"}

page = TestClient(app, raise_server_exceptions=False)
print(page.post("/orders").status_code)
```
```out
the answer goes out
sending a mail to ben@desk.example
201
```

`add_task` runs a function after the answer has been sent, in the same program. The mail failed, and nobody will ever try again. The user saw a 201. There is one line in a log, if somebody reads it.

And there is a second problem that you see only in production: the list of tasks exists **in the memory** of this program. A release, a crash or a restart, and everything that was waiting is gone without a trace.

So use `BackgroundTasks` for things that may get lost, such as counting a visit. If somebody would complain about the loss, the job belongs into a table.

## A job table

The worker is a second program next to the server. It does the same thing over and over: take a job, do it, write down how it went. Taking is the critical part. There are three workers, and only one of them may get job 1. And if this one crashes, the job must come back:

```py given
def claim(now, lease=60):
    with db:
        return db.execute("""
            UPDATE jobs
            SET status = 'running', attempts = attempts + 1, leased_until = ?
            WHERE job_id = (SELECT job_id FROM jobs
                            WHERE (status = 'waiting' AND run_after <= ?) OR (status = 'running' AND leased_until <= ?)
                            ORDER BY run_after, job_id
                            LIMIT 1)
            RETURNING job_id, kind, attempts""", (now + lease, now, now)).fetchone()
```

```py run
db.executemany("INSERT INTO jobs (kind) VALUES (?)", [("report",), ("export",)])

print("10 s, worker A:", claim(now=10))
print("11 s, worker B:", claim(now=11))
print("12 s, worker C:", claim(now=12))
print("     worker A crashes")
print("60 s, worker C:", claim(now=60))
print("70 s, worker C:", claim(now=70))
```
```out
10 s, worker A: (1, 'report', 1)
11 s, worker B: (2, 'export', 1)
12 s, worker C: None
     worker A crashes
60 s, worker C: None
70 s, worker C: (1, 'report', 2)
```

- Taking a job is **one** `UPDATE`. It finds the job and marks it in the same statement, so two workers cannot take the same one. `RETURNING` gives back the changed row. SQL Server writes this as `OUTPUT inserted.job_id`.
- `leased_until` is the end of the **lease**. The job is lent for 60 seconds, not given away.
- Worker A has crashed. It cannot tell anybody. But at 70 seconds its lease is over, and C gets the job. The number of attempts says that this is the second try.

The lease must be longer than the job normally takes. A long job renews it from time to time. And because a slow worker may still be alive after its lease, a job can run **twice**. So write every job in such a way that a second run does no harm.

What if the job itself fails? Try again, but not at once. If the mail server is down, a thousand tries per second do not help it. Wait longer each time, and stop at some point:

```py run
def failed(job_id, attempts, now, most=5):
    if attempts >= most:
        db.execute("UPDATE jobs SET status = 'dead' WHERE job_id = ?", (job_id,))
        return "dead, somebody has to look at it"
    wait = 10 * 2 ** (attempts - 1)
    db.execute("UPDATE jobs SET status = 'waiting', run_after = ? WHERE job_id = ?", (now + wait, job_id))
    return f"next try in {wait} s"

db.execute("INSERT INTO jobs (kind) VALUES ('mail')")
now = 0
for _ in range(5):
    job_id, kind, attempts = claim(now)
    print(f"{now:4} s, try {attempts}:", failed(job_id, attempts, now))
    now = db.execute("SELECT run_after FROM jobs").fetchone()[0]
```
```out
   0 s, try 1: next try in 10 s
  10 s, try 2: next try in 20 s
  30 s, try 3: next try in 40 s
  70 s, try 4: next try in 80 s
 150 s, try 5: dead, somebody has to look at it
```

A **dead** job stays in the table. It is a list of work for a person, so somebody has to look at it: count the dead jobs and send an alert if there is one.

You do not have to build this yourself. Celery, RQ and the queues of the big clouds do the same. But the questions stay: who takes a job, what happens after a crash, what if it runs twice.

## Do not send before it is true

An order is stored, and the exchange has to hear about it. Two systems, and between them anything can happen:

```py run
SENT = []

def store_and_send(symbol, qty, crash):
    with db:
        db.execute("INSERT INTO orders (symbol, qty) VALUES (?, ?)", (symbol, qty))
        SENT.append(f"new order {symbol} {qty}")          # goes out to the exchange
        if crash:
            raise RuntimeError("power cut before the commit")

try:
    store_and_send("AAPL", 100, crash=True)
except RuntimeError as error:
    print(error)
print("in the table:", db.execute("SELECT * FROM orders").fetchall())
print("sent:", SENT)
```
```out
power cut before the commit
in the table: []
sent: ['new order AAPL 100']
```

The exchange has an order that the desk does not know. A `rollback` takes back rows, but not messages. The other way round is no better: first the commit, then a crash, and the order is in the table but was never sent.

The way out: do not send. Write the message into a table, **in the same transaction** as the order. This table is the **outbox**, like the tray for letters on a desk. A worker takes the letters out and sends them:

```py run
def store(symbol, qty):
    with db:
        db.execute("INSERT INTO orders (symbol, qty) VALUES (?, ?)", (symbol, qty))
        db.execute("INSERT INTO outbox (text) VALUES (?)", (f"new order {symbol} {qty}",))

def send_waiting(send):
    for message_id, text in db.execute("SELECT message_id, text FROM outbox WHERE sent = 0 ORDER BY message_id").fetchall():
        send(message_id, text)
        with db:
            db.execute("UPDATE outbox SET sent = 1 WHERE message_id = ?", (message_id,))

store("AAPL", 100)
store("GLD", 20)
send_waiting(lambda message_id, text: print("to the exchange:", message_id, text))
print("second round:")
send_waiting(lambda message_id, text: print("to the exchange:", message_id, text))
```
```out
to the exchange: 1 new order AAPL 100
to the exchange: 2 new order GLD 20
second round:
```

- Either the order and its message are both in the database, or neither is.
- A message is marked as sent **after** it was sent. If the worker crashes between the two, it sends the same message once more after the restart. So the other side gets every message at least once, and sometimes twice. That is why `message_id` goes along: the receiver can see that it knows this one.

## Once every night

At 22:00 UTC the profit of the day is worked out. Three servers are running, and each of them has a clock. If each one starts the job, it runs three times. The database decides who may, with a key that can exist only once:

```py run
db.execute("CREATE TABLE runs (name TEXT NOT NULL, day TEXT NOT NULL, PRIMARY KEY (name, day))")

def may_run(name, day):
    with db:
        return db.execute("INSERT INTO runs VALUES (?, ?) ON CONFLICT DO NOTHING", (name, day)).rowcount == 1

for server in ["server 1", "server 2", "server 3"]:
    print(server, may_run("daily profit", "2026-03-10"))
print("next day", may_run("daily profit", "2026-03-11"))
```
```out
server 1 True
server 2 False
server 3 False
next day True
```

- The key is the name of the job **and the day it is for**, not the time when it runs. So a second start on the same day does nothing.
- If all servers were down at 22:00, ask at the next start: for which of the last days is there no row? Then do them now. A job that knows its day can be done later.
- Plan such jobs in UTC. In local time, 02:30 does not exist in one night of the year, and in another night it comes twice.

**In an interview**: "How do you make sure that a mail is sent after an order?" Say: not in the request, and not with a task in memory. The order and the message are written in one transaction, and a worker sends with retries and backoff. Then add the sentence that shows experience: the message can go out twice, so the receiver needs its number.

# Practice

## Written down, not done
medium | 9 | 202, status address
part: Answer first, work later

An export takes a minute. At the moment the page waits for it, and often gets nothing. Change the two endpoints:

- `POST /exports` stores a job in `JOBS` with the next number, for this user, with the status `waiting` and no result. It answers 202 with the header `Location: /jobs/<number>` and the body `{"job_id": ..., "status": "waiting"}`. It does **not** call `slow_export`
- `GET /jobs/{job_id}` gives `{"status": ..., "result": ...}`. A job of somebody else is a 404, like one that does not exist

```py given
from typing import Annotated
from fastapi import Depends, FastAPI, Header, HTTPException, Response
JOBS, CALLS = {}, []
def slow_export(user_id):
    CALLS.append(user_id)          # takes a minute
    return f"/files/export-{user_id}.csv"
def current_user(x_user: Annotated[int, Header()]):      # stands for the session
    return x_user
User = Annotated[int, Depends(current_user)]
```
```py starter
app = FastAPI()

@app.post("/exports")
def start_export(user_id: User):
    return {"result": slow_export(user_id)}

@app.get("/jobs/{job_id}")
def read_job(job_id: int, user_id: User):
    return JOBS[job_id]
```
```py tests
from fastapi.testclient import TestClient
page = TestClient(app, raise_server_exceptions=False)
def ask(method, path, user): return page.request(method, path, headers={"X-User": str(user)})
first, second = ask("POST", "/exports", 2), ask("POST", "/exports", 3)
[first.status_code, first.headers.get("location"), first.json()] == [202, "/jobs/1", {"job_id": 1, "status": "waiting"}]
second.headers.get("location") == "/jobs/2"
CALLS == []
ask("GET", "/jobs/1", 2).json() == {"status": "waiting", "result": None}
JOBS[1].update(status="done", result="/files/export-2.csv")
ask("GET", "/jobs/1", 2).json() == {"status": "done", "result": "/files/export-2.csv"}
ask("GET", "/jobs/1", 3).status_code == 404
ask("GET", "/jobs/99", 2).status_code == 404
```

### Question
What is the only work that the `POST` still does? What must the job remember, so that later only the right person sees it?

### Logic
1. The number is `len(JOBS) + 1`. A database would choose it.
2. Store a dictionary with `user_id`, `status` and `result`.
3. `status_code=202` stands in the decorator, the header is set through `response.headers["Location"]`.
4. In the `GET`, use `JOBS.get(job_id)`. If there is no job, or its `user_id` is another one, raise the 404.
5. Return the two fields only, not the whole row.

### Code
```py
app = FastAPI()

@app.post("/exports", status_code=202)
def start_export(user_id: User, response: Response):
    job_id = len(JOBS) + 1
    JOBS[job_id] = {"user_id": user_id, "status": "waiting", "result": None}
    response.headers["Location"] = f"/jobs/{job_id}"
    return {"job_id": job_id, "status": "waiting"}

@app.get("/jobs/{job_id}")
def read_job(job_id: int, user_id: User):
    job = JOBS.get(job_id)
    if job is None or job["user_id"] != user_id:
        raise HTTPException(404, "No such job")
    return {"status": job["status"], "result": job["result"]}
```
The check of the owner is forgotten here more often than anywhere else. The number of a job looks technical, but behind it is the export of a person.

## The green tick
easy | 4 | 202, status
kind: choice
part: Answer first, work later

A page sends `POST /orders/cancel-all`, gets a 202 and shows "All orders cancelled" with a green tick. Two minutes later the trader sees that three orders were filled in the meantime. What was wrong?

```choices
+ The page showed a promise as if it were a result | 202 means "written down". The page should say "is being cancelled" and ask for the status.
- The server should have sent a 200, because the job was stored | Then the answer would claim even more. Nothing was cancelled at that moment.
- Such a job must not be allowed to fail | Any order can be filled a moment earlier. No program can forbid that.
- The page should have sent the request twice to be sure | Two promises are still no result.
```

### Question
What did the server know at the moment when it sent the 202?

### Logic
1. It knew that it had stored the job. It did not know how the job would end.
2. The page has to say what is known: "is being cancelled".
3. Then it asks at the address from `Location`, and shows the result, order by order.

### Code
On a trading desk the difference between "requested" and "done" is worth a column of its own. Exchanges have the same steps: `pending cancel`, then `cancelled`, or "too late, it is filled".

## Release at six
easy | 4 | BackgroundTasks, restart
kind: choice
part: Why BackgroundTasks forgets

At 17:58 forty exports are started with `tasks.add_task(...)`. At 18:00 a new version of the server is released. What happens to the exports that are still waiting?

```choices
+ They are gone, and nobody gets a message | The list was in the memory of the old program. When it ends, the list ends with it.
- The new version goes on with them | It is a new program with an empty memory. It does not know what the old one had planned.
- FastAPI stores them on the disk before it stops | It stores nothing. The tasks are normal function calls that come a little later.
- The browsers send their requests again by themselves | They got their answer long ago. For them everything is fine.
```

### Question
Where does the list of the tasks exist? What happens to this place when a program ends?

### Logic
1. `add_task` puts a function into a list in memory.
2. A release ends the old program and starts a new one.
3. Only what is in a database or a file survives that.

### Code
Many servers wait a few seconds for running tasks before they stop. That saves short ones. It does not save an export of two minutes, and after a real crash it saves nothing.

## Lost or not lost
easy | 4 | BackgroundTasks, job table
kind: match
part: Why BackgroundTasks forgets
labels: in the request | memory is enough | job table

Where does each piece of work belong?

```pairs
check whether there is enough cash for an order => in the request | The answer depends on it. Nobody can be told "maybe" about an order.
count that somebody has opened the help page => memory is enough | If one visit is missing after a restart, nobody will notice.
send the confirmation of a trade => job table | It must arrive, even if the mail server is down for an hour.
work out the report for the whole year => job table | It takes minutes, and somebody is waiting for it. A restart must not lose it.
store the new order => in the request | A 201 says that it is stored. So it has to be true.
warm up a cache for the next visitor => memory is enough | If it gets lost, the next page is a little slower. That is all.
```

### Question
Ask two things about each piece. Does the user need the result to go on? And would anybody complain if it silently disappeared?

### Logic
1. If the answer depends on it, it belongs into the request.
2. If a loss does not hurt, a task in memory will do.
3. For the rest you need a place that survives a restart.

### Code
When in doubt, take the table. It costs one row per job, and it also tells you how many jobs are waiting and which one has failed.

## Take a job
hard | 13 | lease, UPDATE, RETURNING
part: A job table

Write `claim(db, now)`. It takes one job for 60 seconds and returns its number, or `None` if there is nothing to do.

- a `waiting` job can be taken when `run_after` has been reached
- a `running` job can be taken when its `leased_until` has been reached: its worker is dead
- of all these, the one with the smallest `run_after` comes first, then the smallest number
- the job becomes `running`, `leased_until` is `now + 60`, and `attempts` grows by 1
- finding and marking happen in **one** statement

```py given
import sqlite3
def new_db(*rows):
    db = sqlite3.connect(":memory:")
    db.execute("CREATE TABLE jobs (job_id INTEGER PRIMARY KEY, status TEXT NOT NULL, run_after INTEGER NOT NULL, attempts INTEGER NOT NULL, leased_until INTEGER)")
    db.executemany("INSERT INTO jobs VALUES (?, ?, ?, ?, ?)", rows)
    db.commit()
    return db
```
```py starter
def claim(db, now):
    row = db.execute("SELECT job_id FROM jobs WHERE status = 'waiting' ORDER BY job_id LIMIT 1").fetchone()
    if row is None:
        return None
    db.execute("UPDATE jobs SET status = 'running' WHERE job_id = ?", row)
    return row[0]
```
```py tests
def job(db, number): return db.execute("SELECT status, attempts, leased_until FROM jobs WHERE job_id = ?", (number,)).fetchone()
db = new_db((1, "done", 0, 1, 50), (2, "waiting", 200, 0, None), (3, "waiting", 100, 0, None), (4, "dead", 0, 5, 40), (5, "waiting", 100, 0, None))
claim(db, 99) == None
claim(db, 100) == 3
job(db, 3) == ("running", 1, 160)
claim(db, 101) == 5
claim(db, 102) == None
claim(db, 159) == None
claim(db, 160) == 3
job(db, 3) == ("running", 2, 220)
claim(db, 200) == 5
claim(db, 200) == 2
[job(db, 1), job(db, 4)] == [("done", 1, 50), ("dead", 5, 40)]
db.in_transaction == False
statements = []; db.set_trace_callback(statements.append); _ = claim(db, 5000); db.set_trace_callback(None)
len([s for s in statements if s.split()[0].upper() in ("SELECT", "UPDATE", "INSERT")]) == 1
```

### Question
Which rows may be taken? Write this condition first. How does one `UPDATE` change only the first of them, and tell you which one it was?

### Logic
1. The condition has two parts with `OR`: waiting and due, or running and the lease is over. Put each into brackets.
2. A subquery finds the number of the first one: `ORDER BY run_after, job_id LIMIT 1`.
3. `UPDATE jobs SET ... WHERE job_id = (subquery)` marks it.
4. `RETURNING job_id` makes the `UPDATE` give back a row. `fetchone()` is `None` if nothing was changed.
5. `with db:` around it, so that other workers see it.

### Code
```py
def claim(db, now):
    with db:
        row = db.execute("""
            UPDATE jobs
            SET status = 'running', attempts = attempts + 1, leased_until = ?
            WHERE job_id = (SELECT job_id FROM jobs
                            WHERE (status = 'waiting' AND run_after <= ?) OR (status = 'running' AND leased_until <= ?)
                            ORDER BY run_after, job_id
                            LIMIT 1)
            RETURNING job_id""", (now + 60, now, now)).fetchone()
    return row[0] if row else None
```
With many workers on SQL Server, add the hints `UPDLOCK, READPAST` to the subquery, on PostgreSQL `FOR UPDATE SKIP LOCKED`. They make a worker skip rows that another one is taking at this moment, instead of waiting for them.

## Try again, but later
medium | 8 | retry, backoff
part: A job table

Write `after_error(db, job_id, now)`. It is called when the job has failed. `attempts` in the table already counts this try.

- after try 1 the job waits 30 seconds, after try 2 it is 60, then 120: double each time, but never more than 600
- after try 8 there is no other try. The status becomes `dead`
- otherwise the status becomes `waiting` again, with the new `run_after`
- the function returns the new status. The change is committed

```py given
import sqlite3
def new_db(attempts):
    db = sqlite3.connect(":memory:")
    db.execute("CREATE TABLE jobs (job_id INTEGER PRIMARY KEY, status TEXT NOT NULL, run_after INTEGER NOT NULL, attempts INTEGER NOT NULL)")
    db.executemany("INSERT INTO jobs VALUES (?, 'running', 0, ?)", [(1, attempts), (2, 1)])
    db.commit()
    return db
```
```py starter
def after_error(db, job_id, now):
    db.execute("UPDATE jobs SET status = 'waiting' WHERE job_id = ?", (job_id,))
    return "waiting"
```
```py tests
def outcome(attempts, now=1000): db = new_db(attempts); status = after_error(db, 1, now); db.rollback(); return (status, *db.execute("SELECT status, run_after FROM jobs WHERE job_id = 1").fetchone())
outcome(1) == ("waiting", "waiting", 1030)
outcome(2) == ("waiting", "waiting", 1060)
outcome(3, now=5000) == ("waiting", "waiting", 5120)
outcome(5) == ("waiting", "waiting", 1480)
outcome(6) == ("waiting", "waiting", 1600)
outcome(7) == ("waiting", "waiting", 1600)
outcome(8)[:2] == ("dead", "dead")
outcome(9)[:2] == ("dead", "dead")
db = new_db(1); _ = after_error(db, 1, 1000)
db.execute("SELECT status, run_after FROM jobs WHERE job_id = 2").fetchone() == ("running", 0)
```

### Question
How do you get from the number of the try to 30, 60, 120, 240? And what happens at 960?

### Logic
1. Read `attempts` of this job.
2. If it is 8 or more, set `dead` and stop here.
3. The waiting time is `30 * 2 ** (attempts - 1)`. `min(..., 600)` keeps it below ten minutes.
4. Set `waiting` and `run_after = now + wait`, only for this `job_id`.
5. Everything inside `with db:`.

### Code
```py
def after_error(db, job_id, now):
    with db:
        attempts = db.execute("SELECT attempts FROM jobs WHERE job_id = ?", (job_id,)).fetchone()[0]
        if attempts >= 8:
            db.execute("UPDATE jobs SET status = 'dead' WHERE job_id = ?", (job_id,))
            return "dead"
        wait = min(30 * 2 ** (attempts - 1), 600)
        db.execute("UPDATE jobs SET status = 'waiting', run_after = ? WHERE job_id = ?", (now + wait, job_id))
        return "waiting"
```
Some errors never get better: an address without an `@`, a report for a user who does not exist. Such a job should be dead after the first try. Otherwise it comes back for half an hour, and always for nothing.

## The letter and the order
hard | 11 | outbox, transaction
part: Do not send before it is true

Write the two halves of an outbox.

- `accept_order(db, symbol, qty)` stores the order and the message `new order <symbol> <qty>` in one transaction, and returns the number of the order. If `qty` is not more than zero, the database refuses the order, the error goes on to the caller, and there is no message either
- `send_waiting(db, send)` sends all messages that are not sent yet, the oldest first, with `send(message_id, text)`. A message is marked as sent directly after it went out. If `send` raises an error, the function stops there, lets the error go on, and this message and the later ones stay unsent

```py given
import sqlite3
def new_db():
    db = sqlite3.connect(":memory:")
    db.executescript("""CREATE TABLE orders (order_id INTEGER PRIMARY KEY, symbol TEXT NOT NULL, qty INTEGER NOT NULL CHECK (qty > 0));
                        CREATE TABLE outbox (message_id INTEGER PRIMARY KEY, text TEXT NOT NULL, sent INTEGER NOT NULL DEFAULT 0);""")
    return db
```
```py starter
def accept_order(db, symbol, qty):
    db.execute("INSERT INTO outbox (text) VALUES (?)", (f"new order {symbol} {qty}",))
    db.commit()
    order_id = db.execute("INSERT INTO orders (symbol, qty) VALUES (?, ?)", (symbol, qty)).lastrowid
    db.commit()
    return order_id

def send_waiting(db, send):
    for message_id, text in db.execute("SELECT message_id, text FROM outbox").fetchall():
        send(message_id, text)
```
```py tests
def attempt(work): result = [None]; exec("try: result[0] = work()\nexcept Exception as e: result[0] = type(e).__name__"); return result[0]
def count(db, what): db.rollback(); return db.execute(f"SELECT COUNT(*) FROM {what}").fetchone()[0]
db, got = new_db(), []
def exchange(number, text): got.append((number, text))
def weak(number, text): got.append((number, text)) if len(got) < 3 else 1 / 0
[attempt(lambda: accept_order(db, "AAPL", 100)), attempt(lambda: accept_order(db, "GLD", 20))] == [1, 2]
[attempt(lambda: accept_order(db, "XOM", 0)), count(db, "orders"), count(db, "outbox")] == ["IntegrityError", 2, 2]
attempt(lambda: send_waiting(db, exchange)) == None
got == [(1, "new order AAPL 100"), (2, "new order GLD 20")]
attempt(lambda: send_waiting(db, exchange)) == None
len(got) == 2
_ = [accept_order(db, "SPY", n) for n in (1, 2, 3)]
attempt(lambda: send_waiting(db, weak)) == "ZeroDivisionError"
[len(got), count(db, "outbox WHERE sent = 1")] == [3, 3]
attempt(lambda: send_waiting(db, exchange)) == None
[text for number, text in got] == ["new order AAPL 100", "new order GLD 20", "new order SPY 1", "new order SPY 2", "new order SPY 3"]
```

### Question
Which two rows have to appear together? And at which moment do you know that a message is really out?

### Logic
1. `accept_order`: one `with db:` with both `INSERT`s. If the first one is refused, the second never runs. If the second fails, the first is undone.
2. `send_waiting`: select only `sent = 0`, sorted by `message_id`, and use `fetchall()` before you change anything.
3. For each message: `send(...)`, then mark it in a transaction of its own.
4. Do not catch the error. The next round of the worker begins at the same message.

### Code
```py
def accept_order(db, symbol, qty):
    with db:
        order_id = db.execute("INSERT INTO orders (symbol, qty) VALUES (?, ?)", (symbol, qty)).lastrowid
        db.execute("INSERT INTO outbox (text) VALUES (?)", (f"new order {symbol} {qty}",))
    return order_id

def send_waiting(db, send):
    waiting = db.execute("SELECT message_id, text FROM outbox WHERE sent = 0 ORDER BY message_id").fetchall()
    for message_id, text in waiting:
        send(message_id, text)
        with db:
            db.execute("UPDATE outbox SET sent = 1 WHERE message_id = ?", (message_id,))
```
One commit for all messages at the end would be shorter. But if message 900 fails, nobody remembers the 899 before it, and all of them go out again.

## Between sending and marking
medium | 4 | at least once
kind: choice
part: Do not send before it is true

A worker takes message 17 from the outbox, sends it to the exchange, and the machine loses its power **before** it can mark the message as sent. Ten minutes later it starts again. What happens?

```choices
+ Message 17 goes out a second time | The table says "not sent". The worker cannot know better, so the receiver has to notice the number.
- Message 17 is lost for ever | It would be lost if it had been marked before it was sent.
- The `rollback` takes the message back from the exchange | A rollback only undoes changes in your own database.
- The worker asks the exchange whether it has message 17 | It would be a good idea, but nobody has written this. The worker sees only its table.
```

### Question
What does the table say when the worker starts again?

### Logic
1. The mark was never written, so `sent` is 0.
2. The worker sends everything with `sent = 0`.
3. The two possible orders have two possible mistakes: mark first, and a message can get lost. Send first, and it can come twice.

### Code
"Exactly once" does not exist between two systems. What does exist is "at least once" together with a receiver that recognises repeats. For orders, twice can be repaired and lost cannot, so everybody takes this side.

## Three servers, one night
medium | 9 | schedule, UNIQUE
part: Once every night

Write `run_once(db, name, day, work)`. All servers call it at the same time.

- it calls `work()` only if this job was not done for this `day` yet, and then returns `True`
- otherwise it does nothing and returns `False`
- if `work` raises an error, the error goes on, and the job may be started again for this day

```py given
import sqlite3
def new_db():
    db = sqlite3.connect(":memory:")
    db.execute("CREATE TABLE runs (name TEXT NOT NULL, day TEXT NOT NULL, PRIMARY KEY (name, day))")
    return db
```
```py starter
def run_once(db, name, day, work):
    work()
    return True
```
```py tests
db, done = new_db(), []
def attempt(name, day, work): result = [None]; exec("try: result[0] = run_once(db, name, day, work)\nexcept Exception as e: result[0] = type(e).__name__"); return result[0]
def good(): done.append("x")
def bad(): done.append("half"); raise ConnectionError("no prices yet")
[attempt("profit", "2026-03-10", good) for _ in range(3)] == [True, False, False]
len(done) == 1
attempt("profit", "2026-03-11", good) == True
attempt("cleanup", "2026-03-10", good) == True
attempt("report", "2026-03-10", bad) == "ConnectionError"
attempt("report", "2026-03-10", good) == True
attempt("report", "2026-03-10", good) == False
def second_server(): done.append(attempt("race", "2026-03-10", good))
attempt("race", "2026-03-10", second_server) == True
done[-1] == False
db.in_transaction == False
```

### Question
What has to be there before `work` begins, so that the other servers see it? And what has to disappear if `work` fails?

### Logic
1. Insert `(name, day)` first. `ON CONFLICT DO NOTHING` avoids the error if it is there already, and `rowcount` tells you whether you were the first.
2. If `rowcount` is 0, return `False`.
3. Then call `work()`. The last tests let a second server start while the first one is working. So the note must be there before the work.
4. If `work` fails, the row must go. With `with db:` around both, the rollback removes it.

### Code
```py
def run_once(db, name, day, work):
    with db:
        first = db.execute("INSERT INTO runs VALUES (?, ?) ON CONFLICT DO NOTHING", (name, day)).rowcount == 1
        if not first:
            return False
        work()
    return True
```
Here the transaction stays open while the work is done. In a real database the other servers wait at the `INSERT` until it ends. That is fine for a job of a few seconds. For a long one, use the job table with a lease: the row in `runs` puts one job into it.

## Half past two
easy | 4 | time zones, schedule
kind: choice
part: Once every night

A job is planned for 02:30 **local time in New York**, every night. In the night of 8 March 2026 the clocks there jump from 02:00 to 03:00. What can go wrong?

```choices
+ The job may not run at all, because 02:30 does not exist | In November it is the other way round: 01:30 comes twice. In UTC every time exists exactly once.
- The job runs an hour too early on all days after it | It follows the local clock, so it still runs at 02:30 on that clock.
- Nothing, a computer always works in UTC | The clock inside does. But the plan says local time, and that is what the scheduler follows.
- The job runs twice, at 02:30 and at 03:30 | Only one of these two times exists in this night, and nobody planned 03:30.
```

### Question
Write down the times of this night in New York, in steps of half an hour. Which one is missing?

### Logic
1. 01:00, 01:30, then 03:00, 03:30.
2. 02:30 is never on the clock.
3. What a scheduler does in this case differs. Some leave the job out, some run it at another time.

### Code
Plan the job in UTC, or at a local time that always exists, such as 05:00. If it has to follow the close of an exchange, work the time out from the calendar of the exchange for each day.
