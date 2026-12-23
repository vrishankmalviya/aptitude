---
title: Going live
about: Limits, HTTPS, secrets, backups, and a change that locks nobody out
minutes: 30
---

The code is ready and tested. Between that and a site that many people use every day, five things are missing. You need a limit for too many requests, a safe way between browser and server, a place for the secrets, backups that can be restored, and a plan for the switch. After this module you have all five. None of them is much work, and each is missed on the day it is not there.

| Word | In plain words |
|---|---|
| rate limit | how many requests one person may send in a certain time |
| environment variable | a value that the server hands to your program when it starts |
| restore | to make a working database out of a backup |
| RPO | how much data may be lost at most, measured in time |
| RTO | how long it may take at most until the site works again |

## Not too many requests

One script with a mistake can send your site thousands of requests per minute, and then it is slow for everybody. A **rate limit** stops that. It works like a car park with a fixed number of places. Every request takes a place for one minute. When all places are taken, the next one has to wait.

```py run
LIMIT = 3     # places
WINDOW = 60   # seconds that a request takes a place
SEEN = {}     # who -> times of their requests

def allowed(who, now):
    recent = [t for t in SEEN.get(who, []) if now - t < WINDOW]
    if len(recent) == LIMIT:
        return False
    SEEN[who] = recent + [now]
    return True

for second in [0, 10, 20, 30, 61]:
    print("second", second, allowed("ben", second))
```
```out
second 0 True
second 10 True
second 20 True
second 30 False
second 61 True
```

- `recent` holds the times of Ben's requests in the last 60 seconds. Older ones are left out.
- If there are already 3, the answer is no. Otherwise the new time is added.
- At second 61 the request from second 0 is more than a minute old. Its place is free again.

This is called a **sliding window**, because the minute always ends now. Where people are signed in, count per **user**. Where they are not, for example at the login, count per **IP address**.

Whoever is over the limit gets the status code **429**. The header `Retry-After` says after how many seconds they may come back:

```py run
from typing import Annotated
from fastapi import Cookie, Depends, FastAPI, HTTPException
from fastapi.testclient import TestClient

app = FastAPI()

def seconds_to_wait(who):   # stands in for a counter
    return 40 if who == "ben" else 0

def not_too_many(session: Annotated[str | None, Cookie()] = None):
    wait = seconds_to_wait(session)
    if wait > 0:
        raise HTTPException(429, "Too many requests", headers={"Retry-After": str(wait)})

@app.get("/signals", dependencies=[Depends(not_too_many)])
def signals():
    return ["AAPL breakout"]

for name in ["asha", "ben"]:
    answer = TestClient(app, cookies={"session": name}).get("/signals")
    print(name, answer.status_code, "Retry-After:", answer.headers.get("Retry-After"))
```
```out
asha 200 Retry-After: None
ben 429 Retry-After: 40
```

- An `HTTPException` can carry headers. The value of a header is a text, so the number goes through `str(...)`.
- `dependencies=[Depends(...)]` runs the check first, as for the group of admin addresses. The endpoint gets no value from it, because it is only about yes or no.

> Two surprises wait on the real server. Often a web server such as nginx stands in front of your program. Then all requests seem to come from its address, and all strangers share one limit. The real address is in the header `X-Forwarded-For`. Trust it only if your own web server wrote it. And if your program runs in several processes, each one counts for itself.

## Locks on the way

Every request carries the session cookie. Over plain `http` it travels like a postcard: everybody on the way can read it, for example in the network of a café. **HTTPS** is the closed envelope. The certificate for it costs nothing, and the web server in front of your program can fetch and renew it by itself.

Three things belong to it:

- The web server sends everybody who asks for `http://` on to `https://`.
- The session cookie has `secure=True`, so the browser never sends it over plain `http`. A single request without protection is enough to lose it.
- A header tells the browser to use only HTTPS from now on.

This header is one of four **security headers**. They are lines in your answer that tell the browser what it must not do:

| Header | Value | Effect |
|---|---|---|
| `Strict-Transport-Security` | `max-age=31536000` | for one year the browser opens this site only over HTTPS |
| `Content-Security-Policy` | `default-src 'self'` | the page loads scripts, styles and pictures only from your own site |
| `X-Content-Type-Options` | `nosniff` | the browser believes the type that you name and does not guess another one |
| `Referrer-Policy` | `same-origin` | other sites do not learn from which page of yours somebody comes |

One middleware writes them into every answer:

```py run
from fastapi import FastAPI, Request
from fastapi.testclient import TestClient

HEADERS = {
    "Strict-Transport-Security": "max-age=31536000",
    "Content-Security-Policy": "default-src 'self'",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "same-origin",
}
app = FastAPI()

@app.middleware("http")
async def security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers.update(HEADERS)
    return response

answer = TestClient(app).get("/nothing-here")
print(answer.status_code)
for name in HEADERS:
    print(name, "=", answer.headers[name])
```
```out
404
Strict-Transport-Security = max-age=31536000
Content-Security-Policy = default-src 'self'
X-Content-Type-Options = nosniff
Referrer-Policy = same-origin
```

- You know the middleware from the module about requests: every answer passes it on the way out.
- `response.headers.update(HEADERS)` writes all four at once.
- Even the 404 has them. If you had written them in each endpoint, this answer would have none.

Two of them can hurt on the first day:

- `Content-Security-Policy` also stops your own scripts if they stand in the middle of the HTML, such as `onclick="..."`. Move them into files. The page `/docs` of FastAPI stays empty too, because it loads its scripts from another site. The console of the browser (F12) names everything that was blocked. For the first week, send the header under the name `Content-Security-Policy-Report-Only`. Then the browser only reports and blocks nothing.
- `Strict-Transport-Security` cannot be taken back quickly, because each browser remembers it. Start with `max-age=300`, and take the year when HTTPS has worked for a while.

## Secrets stay out of the code

A **secret** is everything that opens a door: the password of the database, the key that signs tokens, the client secret of the company login. If it stands in the code, it is in git, on every laptop and in every copy.

So the code only says **which** secret it needs. The server hands over the value when the program starts, as an **environment variable**. This is a value with a name that belongs to a running program, not to its files.

```py run
import os
from pydantic import SecretStr
from pydantic_settings import BaseSettings

os.environ["DATABASE_PASSWORD"] = "only-the-server-has-this"   # here we play the server

class Settings(BaseSettings):
    database_password: SecretStr
    session_hours: int = 8

settings = Settings()
print(settings)
print(settings.database_password.get_secret_value())
```
```out
database_password=SecretStr('**********') session_hours=8
only-the-server-has-this
```

- `os.environ` is a dictionary with all environment variables.
- `BaseSettings` is a Pydantic model that fills itself from them. The field `database_password` takes the variable `DATABASE_PASSWORD`.
- `SecretStr` is a text that hides itself. When somebody prints the settings, there are only stars. Log files are read by many people.
- `.get_secret_value()` gives the real value, for the one place that needs it.

`session_hours` has a default value, so it may be missing. A secret gets no default. Look what happens if the server forgot it:

```py run fails
from pydantic import SecretStr
from pydantic_settings import BaseSettings

class Settings(BaseSettings):
    signing_key: SecretStr

settings = Settings()
```
```out
Traceback (most recent call last):
  File "your code", line 7, in <module>
    settings = Settings()
pydantic_core._pydantic_core.ValidationError: 1 validation error for Settings
signing_key
  Field required [type=missing, input_value={}, input_type=dict]
    For further information visit https://errors.pydantic.dev/2.12/v/missing
```

That is what you want. The program does not start, and the message names what is missing. With a default such as `"changeme"` it would start, and nobody would notice for months.

On your own computer the values are in a file with the name `.env`, and `.env` is in your `.gitignore`. With `model_config = {"env_file": ".env"}` in the class, `BaseSettings` reads this file as well.

**A secret that was in git once is burnt.** It does not help to delete the line. Git keeps every old version, and everybody with a copy has them all. Make a new secret, give it to the server, and switch the old one off. The same is true for a secret that was in a chat or in a question to an AI.

## Backups that work

A backup is a copy of the database for a bad day: a disk breaks, somebody forgets the `WHERE` in a `DELETE`, a change goes wrong. Many sites have backups that nobody has ever tried. Then on that day the file is empty, or too old, or nobody knows how it works.

**A backup only counts after a restore was tried.** Once a month, make a second database out of last night's backup. Start the site with it on your computer, sign in, and look for the newest alert. Write down how long it took.

Two numbers say what you need. Ask the people who use the site for them, before anything happens:

- **RPO**, recovery point objective: how much may be lost, measured in time. It looks **back** from the crash to the last backup.
- **RTO**, recovery time objective: how long it may take. It looks **forward** from the crash to the moment when the site works again.

```text
last backup             crash                    site works again
    |---- is lost --------|------- waiting --------------|
           RPO                       RTO
```

A full backup every night is a good start, but then up to a day can be lost. SQL Server can also save its **log**, the list of all changes since the last time. This is small and quick, so it can run every 15 minutes:

```tsql
-- every night
BACKUP DATABASE alert_desk TO DISK = 'E:\backup\alert_desk_0112.bak' WITH CHECKSUM;
-- every 15 minutes, needs the recovery model FULL
BACKUP LOG alert_desk TO DISK = 'E:\backup\alert_desk_0112_1015.trn' WITH CHECKSUM;
```

Keep the files on another machine, or they break together with the disk. If somebody at your company looks after the databases, they do all this for you. Then tell them your two numbers, and ask when they last tried a restore.

## Switch over without locking anybody out

People use your site while you change it. So do it like a new bridge beside the old one: everybody walks over the old one until the new one carries them, and only then the old one is taken away. That means: the site works after **every** step.

For the column `user_id` in `price_alerts` this is the safe order:

1. **Add** the column, empty values allowed. The old code does not know it and goes on working.
2. **Fill** it. All alerts that exist belong to Mia.
3. **Put the new code online.** It writes `user_id` with every new alert, and shows everybody only their own.
4. **Fill it once more.** Between step 2 and 3 the old code may have saved an alert without an owner.
5. **Require** it. From now on the database refuses an alert without an owner.
6. **Remove the old way**, for example the shared password.

```tsql run
CREATE TABLE price_alerts (alert_id INT PRIMARY KEY, symbol VARCHAR(10) NOT NULL);
INSERT INTO price_alerts VALUES (55, 'AAPL'), (56, 'MSFT');
GO
-- 1. add
ALTER TABLE price_alerts ADD user_id INT NULL;
GO
-- 2. fill
UPDATE price_alerts SET user_id = 1 WHERE user_id IS NULL;
-- the old code is still online and saves an alert
INSERT INTO price_alerts (alert_id, symbol) VALUES (57, 'GLD');
-- 3. the new code is online and saves one for Ben
INSERT INTO price_alerts (alert_id, symbol, user_id) VALUES (58, 'NVDA', 2);
-- 4. fill once more
UPDATE price_alerts SET user_id = 1 WHERE user_id IS NULL;
GO
-- 5. require
ALTER TABLE price_alerts ALTER COLUMN user_id INT NOT NULL;
GO
SELECT alert_id, symbol, user_id FROM price_alerts ORDER BY alert_id;
```
```out
| alert_id | symbol | user_id |
| 55 | AAPL | 1 |
| 56 | MSFT | 1 |
| 57 | GLD | 1 |
| 58 | NVDA | 2 |
```

What goes wrong in another order? If the column is required before the new code is online, the old code cannot save an alert any more. If the new code comes before the filling, Mia's alerts are gone from her page, because nobody owns them.

Three more things for the day itself:

- **Make the first admin by hand.** Only an admin can give roles, and there is none yet. So write this one row into the database yourself, before the new code goes online.
- **Begin with one friendly user.** Ben gets his account a week before the others. With two people you see what nobody sees with one: is there anything of Mia on his page?
- **Have a way back.** Make a fresh backup, keep the old version of the code ready, and agree on who decides. Up to step 4 you can start the old code again at any time. After step 5 it cannot save alerts any more, so wait a week before you take that step.

# Practice

## Per user or per address
easy | 3 | rate limiting
kind: match
part: Not too many requests
labels: per user | per address

For each case: should the limit count per user or per IP address?

```pairs
Asha's script asks for the signals 500 times per minute => per user | She is signed in, so you know who it is.
A program tries passwords at the login => per address | Nobody is signed in yet. The address is all you have.
Forty colleagues share one office address and look at their dashboards => per user | Per address they would take the places away from each other.
Somebody fills in the sign-up form 200 times => per address | There is no account yet that you could count for.
Ben clicks on "Export" again and again => per user | The limit slows down only him.
```

### Question
Does the server know at this moment who is asking?

### Logic
1. Signed in: count per user. It is fair, because each person has their own places.
2. Not signed in: the address is the only thing you know.

### Code
At the login count twice, per IP address and per email address that was typed. One program can try many accounts, and many computers can try one account.

## How long to wait
medium | 9 | rate limiting, sliding window
part: Not too many requests

Complete the counter for `Retry-After`. `seconds_to_wait(who, now)` returns 0 if the request may pass, and remembers its time. Otherwise it returns in how many seconds the next one may pass. That is when the oldest request that it remembers is 60 seconds old.

This version has two mistakes. It never forgets an old request, and it always says 60.

```py starter
LIMIT = 3
WINDOW = 60   # seconds
SEEN = {}     # who -> times of the requests that have passed

def seconds_to_wait(who, now):
    recent = SEEN.get(who, [])
    if len(recent) < LIMIT:
        SEEN[who] = recent + [now]
        return 0
    return 60
```
```py tests
[seconds_to_wait("ben", second) for second in [0, 10, 20]] == [0, 0, 0]
seconds_to_wait("ben", 30) == 30  # the place of second 0 is free at 60
seconds_to_wait("ben", 59) == 1
seconds_to_wait("asha", 59) == 0  # she has her own places
seconds_to_wait("ben", 60) == 0
seconds_to_wait("ben", 61) == 9  # now 10, 20 and 60 take the places
seconds_to_wait("ben", 70) == 0
seconds_to_wait("ben", 500) == 0
```

### Question
Which of the remembered times still take a place at `now`? And when does the first of them become free?

### Logic
1. Keep only the times that are less than 60 seconds old: `[t for t in ... if now - t < WINDOW]`, as in the lesson.
2. If fewer than 3 are left, everything stays as it is.
3. Otherwise `recent[0]` is the oldest. Its place becomes free at `recent[0] + WINDOW`.
4. So the time to wait is `recent[0] + WINDOW - now`.

### Code
```py
LIMIT = 3
WINDOW = 60   # seconds
SEEN = {}     # who -> times of the requests that have passed

def seconds_to_wait(who, now):
    recent = [t for t in SEEN.get(who, []) if now - t < WINDOW]
    if len(recent) < LIMIT:
        SEEN[who] = recent + [now]
        return 0
    return recent[0] + WINDOW - now
```
Requests that were refused are not remembered. Otherwise a page that keeps trying would never get a place again.

## Which header does it
easy | 3 | security headers
kind: match
part: Locks on the way
labels: Strict-Transport-Security | Content-Security-Policy | X-Content-Type-Options | Referrer-Policy

Which header is at work here?

```pairs
Ben types `http://desk.example`, and his browser takes HTTPS at once => Strict-Transport-Security | The browser remembers it from his last visit.
A note contains a script from another site, and the browser does not load it => Content-Security-Policy | Only your own site may deliver scripts.
An uploaded text file looks like a script, and the browser still treats it as text => X-Content-Type-Options | `nosniff` means: believe the type that the server names.
Asha clicks a link to a news site, and that site does not learn which page she came from => Referrer-Policy | An address can hold a number or even a token.
```

### Question
Four topics: the way, the sources, the type, the origin. Which line is about which?

### Logic
1. "Transport" is the way: HTTPS or not.
2. "Content" is what the page may load, and from where.
3. "Content-Type" is the kind of a file, such as text or script.
4. A "referrer" is the page somebody comes from.

### Code
Look at your own site: F12, then "Network", then click on the first line. All headers of the answer are there.

## Headers on every answer
medium | 7 | security headers, middleware
part: Locks on the way

Complete the middleware, so that every answer has these four headers, also a 404:

- `X-Content-Type-Options`: do not guess types
- `Strict-Transport-Security`: only HTTPS, for one year (31536000 seconds)
- `Content-Security-Policy`: everything only from the own site
- `Referrer-Policy`: `same-origin`

```py given
from fastapi import FastAPI, Request
app = FastAPI()
@app.get("/")
def home(): return "Alert desk"
@app.get("/alerts")
def alerts(): return ["AAPL above 200"]
```
```py starter
HEADERS = {
    "X-Content-Type-Options": "nosniff",
}

@app.middleware("http")
async def security_headers(request: Request, call_next):
    response = await call_next(request)
    return response
```
```py tests
from fastapi.testclient import TestClient
web = TestClient(app)
def header(address, name): return web.get(address).headers.get(name, "missing").split(";")[0]
header("/", "X-Content-Type-Options") == "nosniff"
header("/", "Strict-Transport-Security") == "max-age=31536000"
header("/", "Content-Security-Policy") == "default-src 'self'"
header("/", "Referrer-Policy") == "same-origin"
header("/alerts", "Content-Security-Policy") == "default-src 'self'"
header("/not-there", "X-Content-Type-Options") == "nosniff"
web.get("/alerts").json() == ["AAPL above 200"]
```

### Question
Two things are missing: three entries in the dictionary, and the line that writes the dictionary into the answer.

### Logic
1. The table in the lesson has the value for each header. The names must be exact, or the browser ignores them without a word.
2. The answer is there after `await call_next(request)`. Between this line and the `return` you can still change it.
3. `response.headers.update(HEADERS)` writes all of them.

### Code
```py
HEADERS = {
    "X-Content-Type-Options": "nosniff",
    "Strict-Transport-Security": "max-age=31536000",
    "Content-Security-Policy": "default-src 'self'",
    "Referrer-Policy": "same-origin",
}

@app.middleware("http")
async def security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers.update(HEADERS)
    return response
```
Put a test like this into your own project. Then nobody can remove a header without noticing.

## The password in an old commit
easy | 3 | secrets, git
kind: choice
part: Secrets stay out of the code

Mia finds the password of the database in a commit from last month. Five people have a copy of the repository. What has to happen first?

```choices
+ Give the database a new password | Then the old one opens nothing any more, wherever a copy of it may lie.
- Delete the line and commit again | The old version stays in the history. Everybody can go back and read it.
- Make the repository private | The copies on five laptops stay as they are.
- Take the commit out of the history | You can do that later. Nobody can take it out of the copies that exist.
```

### Question
Who may have the password already, and which of the steps makes it worthless?

### Logic
1. You cannot know who has seen it. So act as if a stranger has it.
2. Three of the ideas hide the password. Only one makes it useless.

### Code
There are free programs that search a repository for secrets. Run one before the site goes live, and with every commit after that.

## A password with a default
easy | 6 | pydantic_settings, secrets
part: Secrets stay out of the code

In these settings the password of the database is the default value. So it is in git, and nobody notices if the server forgets to set the right one. Change the class:

- `database_password` has no default any more. Without the variable `DATABASE_PASSWORD` the program does not start.
- When the settings are printed, the password is hidden.
- `session_hours` stays as it is.

```py given
import os
from pydantic import SecretStr
from pydantic_settings import BaseSettings
```
```py starter
class Settings(BaseSettings):
    database_password: str = "Winter2025"
    session_hours: int = 8
```
```py tests
from pydantic import ValidationError
def start(**variables):
    for name in ["DATABASE_PASSWORD", "SESSION_HOURS"]: os.environ.pop(name, None)
    os.environ.update(variables)
    try: return Settings()
    except ValidationError: return "does not start"
start() == "does not start"
start(DATABASE_PASSWORD="blue-7").database_password.get_secret_value() == "blue-7"
("blue-7" in str(start(DATABASE_PASSWORD="blue-7"))) == False  # hidden when it is printed
start(DATABASE_PASSWORD="blue-7").session_hours == 8
start(DATABASE_PASSWORD="blue-7", SESSION_HOURS="12").session_hours == 12
```

### Question
What makes a field of a model required, and which type hides its value?

### Logic
1. A field without `= ...` is required. Take the default away.
2. The type `SecretStr` instead of `str` shows only stars when it is printed.

### Code
```py
class Settings(BaseSettings):
    database_password: SecretStr
    session_hours: int = 8
```
And because `Winter2025` was in git, the database needs a new password now.

## What is lost
easy | 3 | backups, RPO
kind: number
part: Backups that work
answer: 14.5
tolerance: 0
unit: hours

The alert desk makes a full backup every night at 2:00, and nothing else. On Tuesday at 16:30 the disk breaks. How many hours of changes are lost?

### Question
From which moment is the newest copy, and how far is that from the crash?

### Logic
1. The newest copy is from Tuesday, 2:00.
2. Everything that people changed after that is only on the broken disk.
3. From 2:00 to 16:30.

### Code
```py
print(16.5 - 2)
```
In the worst case it is 24 hours, if the disk breaks right before the next backup. So with one backup per day, you cannot promise an RPO below a day.

## Which promise is broken
medium | 5 | backups, RPO, RTO
kind: choice
part: Backups that work

The users of the alert desk say: at most 15 minutes of changes may be lost, and the site must work again within one hour. There is a full backup every night and a log backup every hour. Last week Mia tried a restore, and it took 40 minutes. What has to change?

```choices
+ The log backup has to run at least every 15 minutes | Now up to an hour of changes can be lost. That is more than the RPO allows.
- The restore has to become faster | 40 minutes are within the hour. The RTO is kept, and Mia knows it because she tried.
- The full backup has to run every hour | Up to an hour would still be lost, and the server would have much more work.
- Nothing, both promises are kept | Count again for the worst moment: right before the next log backup.
```

### Question
Take the two promises one by one. How much is lost in the worst case, and how long does the way back take?

### Logic
1. Lost in the worst case: everything since the last log backup, so up to one hour. Allowed are 15 minutes.
2. The way back: 40 minutes. Allowed is one hour.
3. So one promise is broken, and it is the one about the loss.

### Code
Without the try last week nobody would know the 40 minutes. A backup job that says "success" every night only tells you that a file was written.

## The safe order
easy | 4 | migration, deployment
kind: order
part: Switch over without locking anybody out

Every alert has to get an owner while people go on using the site. It must work after each step. Put the steps in the right order.

```steps
Add the column `user_id`, empty values allowed
Give all alerts that exist to Mia
Put the new code online, which writes `user_id` with every alert
Give the alerts to Mia that the old code saved in the meantime
Make the column required
Remove the shared password
```

### Question
At each step ask: does the code that is online right now still work, and does everybody still see their alerts?

### Logic
1. The old code can live with a new column only if it may be empty. So this comes first.
2. The new code shows only alerts with an owner. So the old alerts need one **before** it goes online.
3. Required comes late, when no code is left that forgets the owner.
4. Taking something away is always the last step, because it closes the way back.

### Code
Add, fill, use, require, remove. This order fits every change of a table that is in use.

## Ready for the switch
medium | 10 | migration, checks
part: Switch over without locking anybody out

Before Mia puts the new code online, she runs a small program that looks for problems. An empty list means: go. Complete `problems(db)`. It adds these texts, in this order:

- `"2 alerts without an owner"`, with the right number. This one is done.
- `"1 alerts of unknown users"`: alerts whose `user_id` is not in the table `users`
- `"no active admin"`: nobody in `users` has the role `admin` **and** `active = 1`

`count(db, query)` runs a query that returns one number.

```py given
import sqlite3
def desk(alerts, users):
    """A small database to try it with. To keep it short, the role stands in users."""
    db = sqlite3.connect(":memory:")
    db.execute("CREATE TABLE price_alerts (alert_id INTEGER, user_id INTEGER)")
    db.execute("CREATE TABLE users (user_id INTEGER, role TEXT, active INTEGER)")
    db.executemany("INSERT INTO price_alerts VALUES (?, ?)", alerts)
    db.executemany("INSERT INTO users VALUES (?, ?, ?)", users)
    return db
def count(db, query): return db.execute(query).fetchone()[0]
```
```py starter
def problems(db):
    found = []
    n = count(db, "SELECT COUNT(*) FROM price_alerts WHERE user_id IS NULL")
    if n > 0:
        found.append(f"{n} alerts without an owner")
    # alerts of unknown users
    # no active admin
    return found
```
```py tests
MIA, BEN, NOOR = (1, "admin", 1), (2, "user", 1), (4, "user", 0)
problems(desk([(55, 1), (56, 2)], [MIA, BEN])) == []
problems(desk([(55, 1), (56, None), (57, None)], [MIA, BEN])) == ["2 alerts without an owner"]
problems(desk([(55, 1), (56, 9)], [MIA, BEN])) == ["1 alerts of unknown users"]
problems(desk([(61, 4)], [MIA, NOOR])) == []  # switched off, but known
problems(desk([(56, 2)], [BEN])) == ["no active admin"]
problems(desk([(56, 2)], [BEN, (1, "admin", 0)])) == ["no active admin"]  # there is one, but switched off
problems(desk([(55, None), (56, 9), (57, 8)], [NOOR])) == ["1 alerts without an owner", "2 alerts of unknown users", "no active admin"]
```

### Question
Two more questions to the database. Which one counts something that must not be there, and which one counts something that must be there?

### Logic
1. Unknown users: `SELECT COUNT(*) FROM price_alerts WHERE user_id NOT IN (SELECT user_id FROM users)`. Add the text if the number is greater than 0, as above.
2. An alert without an owner is not counted a second time, because `NULL` is never "not in" a list.
3. Admin: count the users with `role = 'admin' AND active = 1`. Here the problem is there if the number **is** 0.

### Code
```py
def problems(db):
    found = []
    n = count(db, "SELECT COUNT(*) FROM price_alerts WHERE user_id IS NULL")
    if n > 0:
        found.append(f"{n} alerts without an owner")
    n = count(db, "SELECT COUNT(*) FROM price_alerts WHERE user_id NOT IN (SELECT user_id FROM users)")
    if n > 0:
        found.append(f"{n} alerts of unknown users")
    if count(db, "SELECT COUNT(*) FROM users WHERE role = 'admin' AND active = 1") == 0:
        found.append("no active admin")
    return found
```
Run it a week before, on a copy of the real database that you restored from the backup. Then you have tried the restore as well.
