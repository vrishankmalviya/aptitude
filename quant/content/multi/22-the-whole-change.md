---
title: The whole change
about: A site for one person becomes one for many, in nine steps, with tests that try to break in
minutes: 30
---

You know all the parts now. This module puts them together on one small site, in an order that you can use for your own. After every step the site still works. That is the most important rule of such a change: never be half finished for long.

## The plan

| Step | What you do | You are done when |
|---|---|---|
| 1 | Find every place where one user is built in | you have a list |
| 2 | Decide who owns the old data, who may do what, and how people sign in | it is written down, and the people who have to agree have agreed |
| 3 | Database: users, roles, an owner for every row | the old site still runs on the new tables |
| 4 | Login, and the current user on every request | every address answers a stranger with 401 |
| 5 | The owner in every query | the test with two users passes |
| 6 | Roles and the admin panel | Mia can invite somebody, and Ben cannot |
| 7 | Live updates per user | Ben's screen shows only what Ben subscribed to |
| 8 | Rate limits, HTTPS, headers, backup | a restored backup really works |
| 9 | Switch over, first with one friendly user | the old way in is removed |

Why does the database come before the code? Because old code does not mind a new column. New code cannot work without it. So after step 3 both versions can run on the same tables, and you can go back at any time.

Small steps help even more when an AI writes the code. Ask for **one** step. Read the change. Run the tests. Then ask for the next one. If you ask for everything at once you get 2,000 changed lines. Nobody can read that, and the hole is in there somewhere.

## Find what is built in

Step 1 is a search. These are the places where one user hides:

- **queries** on tables with an owner, and no `user_id` in them
- **fixed names and numbers**: `user_id = 1`, `OWNER = "mia@desk.example"`
- **variables of the program** that remember what one person did: `LAST_SEEN = 57`, `current_filter = "AAPL"`
- **files with a fixed name**: `layout.json`, `export.csv`. The second user overwrites the first
- **the cookie** that only says "somebody signed in"
- **jobs at night**: the mail with the summary that goes to one address
- **the live endpoint** that sends the same list to everybody

You do not have to find the queries by eye. A few lines of Python do it:

```py run
OWNED = ["price_alerts", "watchlist"]       # tables whose rows belong to somebody
CODE = '''
rows = db.execute("SELECT symbol, close_px FROM prices WHERE symbol = ?", (symbol,))
rows = db.execute("SELECT alert_id, symbol FROM price_alerts")
db.execute("DELETE FROM price_alerts WHERE alert_id = ?", (alert_id,))
rows = db.execute("SELECT symbol FROM watchlist WHERE user_id = ?", (user_id,))
'''

for number, line in enumerate(CODE.strip().split("\n"), 1):
    for table in OWNED:
        if table in line and "user_id" not in line:
            print(f"line {number}: {table} without an owner")
```
```out
line 2: price_alerts without an owner
line 3: price_alerts without an owner
```

- `CODE.strip().split("\n")` cuts the text into lines.
- `enumerate(..., 1)` counts them, beginning with 1.
- The first line is fine. Prices are shared, nobody owns them.

For your own site, read the files instead of the text:

```py
from pathlib import Path

for file in Path("app").rglob("*.py"):      # every Python file in the folder app
    for number, line in enumerate(file.read_text().split("\n"), 1):
        ...                                 # the same check as above
```

The search is not clever. A query that goes over several lines, or one in a stored procedure, needs a look by hand. But it finds most of them in a second. And if you make a **test** of it, it also finds the one that somebody adds next year.

## The database first

Here is the old table, made for one person. Mia's alerts are in it, and the old site is running.

```tsql setup
CREATE TABLE users (user_id INT PRIMARY KEY, name NVARCHAR(50) NOT NULL);
INSERT INTO users VALUES (1, 'Mia'), (2, 'Ben'), (3, 'Asha');

CREATE TABLE alerts (
    alert_id INT IDENTITY(1,1) PRIMARY KEY,
    symbol VARCHAR(10) NOT NULL,
    price DECIMAL(10,2) NOT NULL
);
INSERT INTO alerts (symbol, price) VALUES ('AAPL', 200), ('GLD', 180);
```

In the module about tables you gave the old rows an owner in small steps, and you learned not to leave a default on the column with the owner. Here is the one exception. The **old code** is still running, for some weeks maybe. It adds alerts, and it does not know the new column. A default helps it over this time:

```tsql run
ALTER TABLE alerts ADD user_id INT NOT NULL
    CONSTRAINT df_alerts_user DEFAULT 1
    CONSTRAINT fk_alerts_user REFERENCES users (user_id);
CREATE INDEX ix_alerts_user ON alerts (user_id);
GO
INSERT INTO alerts (symbol, price) VALUES ('NVDA', 140);     -- this is what the old code does

SELECT alert_id, user_id, symbol, price FROM alerts;
```
```out
| alert_id | user_id | symbol | price |
| 1 | 1 | AAPL | 200.00 |
| 2 | 1 | GLD | 180.00 |
| 3 | 1 | NVDA | 140.00 |
```

- `DEFAULT 1` is the value for every row that does not say an owner. The old rows get it at once, and so does everything that the old code still writes. User 1 is Mia, and until today everything was hers.
- `REFERENCES users (user_id)` is the foreign key: no owner that does not exist.
- The index makes `WHERE user_id = ...` fast.
- The last `INSERT` knows nothing about users, and it still works.

So nothing breaks, and you can go back to the old version at any time. But this default is a **crutch**, and it must go when the old code is gone. If you leave it, a query that forgets the owner gives no error. The new alert lands silently in Mia's list, and Ben wonders where his is. Put the date into your calendar, and take the default away again:

```tsql run fails
ALTER TABLE alerts ADD user_id INT NOT NULL CONSTRAINT df_alerts_user DEFAULT 1;
GO
ALTER TABLE alerts DROP CONSTRAINT df_alerts_user;
GO
INSERT INTO alerts (symbol, price) VALUES ('NVDA', 140);
```
```out
Msg 515, Level 16, State 1, Line 5
Cannot insert the value NULL into column 'user_id', table 'practice.dbo.alerts'; column does not allow nulls. INSERT fails.
The statement has been terminated.
```

Now the database says loudly that somebody forgot the owner. That is what you want.

## Then the code

Every endpoint that touches data with an owner needs exactly two changes. Before:

```py
@app.get("/alerts")
def alerts():
    return rows("SELECT alert_id, symbol, price FROM alerts")
```

After:

```py
@app.get("/alerts")
def alerts(user_id: User):
    return rows("SELECT alert_id, symbol, price FROM alerts WHERE user_id = ?", user_id)
```

1. **Who is asking**: the parameter `user_id: User`, with `User = Annotated[int, Depends(current_user)]`. A stranger gets a 401 before the function starts.
2. **Whose rows**: `user_id` in the query.

Go through your list from step 1 and tick off one endpoint after the other. The site keeps working the whole time, because Mia signs in as user 1 and finds everything as before.

What about the shared things? The list of signals is the same for everybody. It gets the first change, so that strangers stay out, and not the second one.

Do not write the tests at the end. Write them **first**, with two users, and watch them turn green one by one:

```py run
from typing import Annotated
from fastapi import Cookie, Depends, FastAPI, HTTPException
from fastapi.testclient import TestClient

ALERTS = [{"id": 1, "user_id": 2}, {"id": 2, "user_id": 3}, {"id": 3, "user_id": 2}]
SESSIONS = {"s-ben": 2, "s-asha": 3}
app = FastAPI()

def current_user(session: Annotated[str | None, Cookie()] = None):
    if session not in SESSIONS:
        raise HTTPException(401, "Please sign in")
    return SESSIONS[session]

User = Annotated[int, Depends(current_user)]

@app.get("/alerts")
def alerts(user_id: User):
    return [a["id"] for a in ALERTS if a["user_id"] == user_id]

@app.get("/alerts/{alert_id}")
def one_alert(alert_id: int):                        # not changed yet
    return [a for a in ALERTS if a["id"] == alert_id][0]

ben = TestClient(app, cookies={"session": "s-ben"})
stranger = TestClient(app)

print("a stranger cannot see the list: ", stranger.get("/alerts").status_code == 401)
print("Ben sees only his own:          ", ben.get("/alerts").json() == [1, 3])
print("a stranger cannot see one alert:", stranger.get("/alerts/2").status_code == 401)
print("Ben cannot see Asha's alert:    ", ben.get("/alerts/2").status_code == 404)
```
```out
a stranger cannot see the list:  True
Ben sees only his own:           True
a stranger cannot see one alert: False
Ben cannot see Asha's alert:     False
```

Two are done, two are open. When you stop for the day, this list tells you where to go on.

## Read what the AI wrote

An AI can do steps 4 to 6 quickly, and most of it will be right. It will also tell you that everything is tested. Read the change yourself, with these five questions. Each of them stands for a hole that is found in real sites all the time:

1. Does **every** query on a table with an owner contain the owner? Look at delete, search, count and export first.
2. Does the owner come from the **session** everywhere, and never from the request?
3. Is there a `raise` in front of every `HTTPException`? Does the admin group carry its check?
4. Does the logout remove the session **on the server**?
5. Is there an `OR` in a condition without brackets?

> Ask the AI for the tests as well, but decide yourself what they check. "Ben cannot delete Asha's alert" is a sentence that you can read and judge. If you cannot find that sentence among the tests, it is not tested.

## The evening you switch over

The day before: make a backup and restore it somewhere, to see that it works. Tell people when the site will be away, and for how long.

Then go in this order: the new code goes live, only you sign in, and you try the things people do every day. Next comes **one** friendly user, for a few days. After that everybody gets their invitation. When nobody uses the old way any more, remove it: the old password, the old cookie, the default in the database.

Decide **before** that evening when you will go back. "If nobody can sign in for ten minutes, the old version goes live again." In the middle of trouble, nobody likes to decide that.

Take this list to your own site:

- [ ] The list from step 1 exists, and every line is ticked off
- [ ] A test with two users for every table with an owner
- [ ] A test that every address refuses a stranger, except the public ones
- [ ] The admin area refuses Ben, on the server
- [ ] Switching off a user ends their sessions
- [ ] No secret in the code, and HTTPS only
- [ ] A backup that was restored once
- [ ] The default owner and the old login are gone

# Practice

## The order of the big change
easy | 4 | planning
kind: order
part: The plan

Put the steps in an order in which the site keeps working all the time.

```steps
Find every place where one user is built in
Add users, and an owner for every row, to the database
Add the login and the current user
Put the owner into every query
Try it with one friendly user
Invite everybody, and remove the old way in
```

### Question
Which step needs which other one? The owner in a query needs a column to compare with, and it needs to know who is asking.

### Logic
1. First know what has to change, then change it.
2. Old code can live with new columns. New code cannot live without them. So the database goes first.
3. The query needs the user, so the login comes before it.
4. The old way in goes last, when nobody needs it any more.

### Code
If a step goes wrong, only this step has to be undone. That is the reason for the order.

## Both versions at once
medium | 4 | migration, planning
kind: choice
part: The plan

The database has the new column `user_id`. The new code is not live yet, the old site is still running. Then somebody finds a mistake in the new code, and it has to wait for a week. What does that mean for the people who use the site?

```choices
+ Nothing, the old site runs on the new tables | It does not read the new column. The default fills it in when the old code writes.
- The site has to be closed for a week | That would be so if both had to change at the same moment. The order of the steps avoids it.
- The database has to go back to the old version first | Not needed. The old code does not mind a column it does not know.
- They have to sign in twice for a week | The login belongs to the new code, which is not live.
```

### Question
What does the old code do when it meets a table with one more column?

### Logic
1. It reads the columns it names. The new one is not among them.
2. When it adds a row, the default gives the owner.
3. So nothing changes for it, and there is no hurry.

### Code
This is worth a lot: you can do the database step on a quiet Tuesday, weeks before anybody notices something. One thing to look for: code with `SELECT *` or an `INSERT` without the names of the columns **does** mind a new column.

## Where one user hides
easy | 5 | reading code
kind: choice
part: Find what is built in

Pick every line that works for one user only and has to change.

```choices
+ `LAST_SEEN = 57` at the top of the file, the last signal that was shown | One variable for everybody. Ben reads a signal, and Asha does not see it any more.
+ `open("layout.json", "w")` | One file for everybody. The second user overwrites the dashboard of the first.
+ `send_mail("mia@desk.example", summary(alerts))` | One fixed address, and one summary of all alerts.
+ `response.set_cookie("ok", "yes")` | It says that somebody signed in, not who. And everybody can type it.
- `SELECT symbol, close_px FROM prices` | Prices are the same for everybody. Nobody owns them.
- `MAX_ALERTS = 50`, the limit for each user | A rule that is the same for everybody. It may stay.
```

### Question
For every line ask: what happens when Ben and Asha use the site at the same time?

### Logic
1. If one of them changes what the other one sees, one user is built in.
2. If something is the same for all people on purpose, it can stay.

### Code
Variables at the top of a file are the ones that are missed most. In your own test they work, because you are alone.

## A search for your own site
medium | 9 | text, reading code
part: Find what is built in

Write `unowned(files)`. `files` is a dictionary: the name of a file, and its text. Return a list of texts such as `"alerts.py:12"` for every line that names a table from `OWNED` but contains no `user_id`. Capital letters make no difference, and lines that are only a comment (they begin with `#`) do not count. Keep the order of the files and of the lines.

```py starter
OWNED = ["price_alerts", "watchlist"]

def unowned(files):
    found = []
    for name, text in files.items():
        ...
    return found
```
```py tests
unowned({"a.py": 'db.execute("SELECT symbol FROM price_alerts")'}) == ["a.py:1"]
unowned({"a.py": 'x = 1\n\ndb.execute("DELETE FROM watchlist WHERE symbol = ?")\n'}) == ["a.py:3"]
unowned({"a.py": 'db.execute("SELECT symbol FROM price_alerts WHERE user_id = ?")'}) == []
unowned({"a.py": 'db.execute("SELECT close_px FROM prices")'}) == []
unowned({"a.py": 'db.execute("select symbol from PRICE_ALERTS")\ndb.execute("select symbol from Watchlist where USER_ID = 2")'}) == ["a.py:1"]
unowned({"a.py": '# the table price_alerts\n    # watchlist too\ny = 2'}) == []
unowned({"a.py": 'one = "price_alerts"', "b.py": 'x = 1\ntwo = "watchlist"'}) == ["a.py:1", "b.py:2"]
unowned({"a.py": 'q = "SELECT 1 FROM price_alerts JOIN watchlist"'}) == ["a.py:1"]
unowned({}) == []
```

### Question
It is the search from the lesson with three changes: several files, small and capital letters, and comments. Look at the test with two tables in one line: the line is reported once.

### Logic
1. Cut the text into lines with `text.split("\n")` and count them with `enumerate(..., 1)`.
2. Make the line small with `.lower()` before you compare. The names in `OWNED` are small already.
3. Skip the line if `line.strip().startswith("#")`.
4. Ask whether **any** of the tables is in the line. `any(table in line for table in OWNED)` answers with one yes or no, so a line with two tables is not reported twice.
5. If there is no `user_id` in it, add `f"{name}:{number}"`.

### Code
```py
OWNED = ["price_alerts", "watchlist"]

def unowned(files):
    found = []
    for name, text in files.items():
        for number, line in enumerate(text.split("\n"), 1):
            line = line.strip().lower()
            if line.startswith("#"):
                continue
            if any(table in line for table in OWNED) and "user_id" not in line:
                found.append(f"{name}:{number}")
    return found
```
Run it over your own project and put your own tables into `OWNED`. The list it prints is most of step 1.

## An owner for the watchlist
medium | 10 | ALTER TABLE, primary key, foreign key
lang: tsql
tables:
part: The database first

The old table `watchlist` has only one column, `symbol`, and it is the primary key `pk_watchlist`. Change it for many users, while the old site keeps running:

1. Add `user_id`, which must have a value, points to `users`, and is 1 when nobody says something else.
2. Replace the primary key: from now on it is `user_id` and `symbol` together.

```tsql setup
CREATE TABLE users (user_id INT PRIMARY KEY, name NVARCHAR(50) NOT NULL);
INSERT INTO users VALUES (1, 'Mia'), (2, 'Ben'), (3, 'Asha');
CREATE TABLE watchlist (symbol VARCHAR(10) NOT NULL CONSTRAINT pk_watchlist PRIMARY KEY);
INSERT INTO watchlist VALUES ('AAPL'), ('NVDA');
```
```tsql verify
INSERT INTO watchlist (symbol) VALUES ('GLD');
INSERT INTO watchlist (user_id, symbol) VALUES (2, 'AAPL');
SELECT user_id, symbol FROM watchlist ORDER BY user_id, symbol;
BEGIN TRY INSERT INTO watchlist (user_id, symbol) VALUES (2, 'AAPL'); SELECT 'stored twice' AS second_time; END TRY BEGIN CATCH SELECT 'refused' AS second_time; END CATCH;
BEGIN TRY INSERT INTO watchlist (user_id, symbol) VALUES (99, 'AAPL'); SELECT 'stored' AS unknown_user; END TRY BEGIN CATCH SELECT 'refused' AS unknown_user; END CATCH;
BEGIN TRY INSERT INTO watchlist (user_id, symbol) VALUES (NULL, 'MSFT'); SELECT 'stored' AS no_user; END TRY BEGIN CATCH SELECT 'refused' AS no_user; END CATCH;
```

### Question
At the end, Ben can follow AAPL although Mia does. Nobody can follow the same symbol twice. And the old site can still add a symbol without naming a user. Which rules of the table have to change for that?

### Logic
1. `ALTER TABLE watchlist ADD user_id INT NOT NULL`, with a `DEFAULT 1` and `REFERENCES users (user_id)` in the same statement, as in the lesson. The old rows get the 1 at once.
2. A table has only one primary key. So the old one goes first: `ALTER TABLE watchlist DROP CONSTRAINT pk_watchlist`.
3. Then the new one: `ALTER TABLE watchlist ADD CONSTRAINT pk_watchlist PRIMARY KEY (user_id, symbol)`.
4. Put a `GO` between the steps. The third one needs the column from the first one.

### Code
```tsql
ALTER TABLE watchlist ADD user_id INT NOT NULL
    CONSTRAINT df_watchlist_user DEFAULT 1
    CONSTRAINT fk_watchlist_user REFERENCES users (user_id);
GO
ALTER TABLE watchlist DROP CONSTRAINT pk_watchlist;
GO
ALTER TABLE watchlist ADD CONSTRAINT pk_watchlist PRIMARY KEY (user_id, symbol);
```
If you forget the second part, everything looks fine until Ben adds a symbol that Mia already has. Then he gets an error that nobody understands. A test with one user never finds it.

## The crutch
easy | 3 | default, migration
kind: choice
part: The database first

The new site has been live for a month, and the old code is gone. The column still has the `DEFAULT 1`. Why should it go now?

```choices
+ A forgotten owner gives no error, and Mia gets the row | Without the default the database refuses the row, and the mistake is found on the first day.
- A default makes every insert a little slower | You could not even measure it.
- Mia could leave one day, and then user 1 is missing | Her row stays when she is switched off. That is not the point here.
- SQL Server allows only one default in each table | Every column may have one.
```

### Question
The default was there for the old code, which did not know the column. Whose mistakes does it hide now?

### Logic
1. The new code should always name the owner.
2. If it forgets to, the default steps in and nobody notices.
3. Without the default you get an error at the right place.

### Code
Write the clean-up into the plan with a date. A crutch that nobody planned to remove stays for years.

## From somebody to Ben
medium | 13 | login, sessions, logout
part: Then the code

Step 4. The old site has one password for everybody, and a cookie `ok=yes`. Change it:

- `POST /login` takes `email` and `password` from the form. `check(email, password)` is given. It returns the user, or `None`.
- A good login makes a new random session id, stores it in `SESSIONS` with the id of the user, and sends it as the cookie `session`, with `httponly=True`, `secure=True` and `samesite="lax"`. A bad one gets a 401.
- `GET /me` returns the name of the person. Without a valid session, or if the user was switched off (`active` is `False`), the answer is 401.
- `POST /logout` ends the session on the server.

```py given
import secrets
from typing import Annotated
from fastapi import Cookie, Depends, FastAPI, Form, HTTPException, Response
from pwdlib import PasswordHash
from pwdlib.hashers.argon2 import Argon2Hasher

passwords = PasswordHash((Argon2Hasher(time_cost=1, memory_cost=8192, parallelism=1),))
USERS = {
    1: {"id": 1, "name": "Mia", "email": "mia@desk.example", "active": True, "hash": passwords.hash("mia likes tea")},
    2: {"id": 2, "name": "Ben", "email": "ben@desk.example", "active": True, "hash": passwords.hash("ben likes rain")},
    4: {"id": 4, "name": "Noor", "email": "noor@desk.example", "active": False, "hash": passwords.hash("noor likes snow")},
}
DUMMY = passwords.hash("nobody")
SESSIONS = {}   # session id -> user id

def check(email, password):
    """The user with this email and password, or None. Somebody who was switched off is None too."""
    user = next((u for u in USERS.values() if u["email"] == email.strip().lower()), None)
    good = passwords.verify(password, user["hash"] if user else DUMMY)
    return user if user and user["active"] and good else None
```
```py starter
app = FastAPI()

@app.post("/login")
def login(password: Annotated[str, Form()], response: Response):
    if password != "desk":
        raise HTTPException(401, "Wrong password")
    response.set_cookie("ok", "yes")

def current_user(ok: Annotated[str | None, Cookie()] = None):
    if ok != "yes":
        raise HTTPException(401, "Please sign in")
    return {"name": "somebody"}

@app.get("/me")
def me(user: Annotated[dict, Depends(current_user)]):
    return user["name"]

@app.post("/logout", status_code=204)
def logout(response: Response):
    response.delete_cookie("ok")
```
```py tests
from fastapi.testclient import TestClient
def browser(): return TestClient(app, base_url="https://desk.example")
def sign_in(who, email, password): return who.post("/login", data={"email": email, "password": password})
mia, ben = browser(), browser()
sign_in(ben, "ben@desk.example", "guess").status_code == 401
sign_in(ben, "ben@desk.example", "ben likes rain").status_code == 200
sign_in(mia, "Mia@desk.example", "mia likes tea").status_code == 200
[ben.get("/me").json(), mia.get("/me").json()] == ["Ben", "Mia"]
sorted(SESSIONS.values()) == [1, 2]
min(len(s) for s in SESSIONS) >= 20
all(x in sign_in(browser(), "ben@desk.example", "ben likes rain").headers["set-cookie"] for x in ("session=", "HttpOnly", "Secure")) == True
TestClient(app, cookies={"ok": "yes"}).get("/me").status_code == 401
sign_in(browser(), "noor@desk.example", "noor likes snow").status_code == 401
copy = TestClient(app, cookies={"session": ben.cookies["session"]})
copy.get("/me").json() == "Ben"
ben.post("/logout").status_code == 204
copy.get("/me").status_code == 401
mia.get("/me").json() == "Mia"
USERS[1]["active"] = False
mia.get("/me").status_code == 401
```

### Question
Four functions, and each of them changes. The word "somebody" has to become a person: the login writes down who it was, `current_user` looks it up again, and the logout deletes it. One of the tests keeps a copy of Ben's cookie and tries it after his logout.

### Logic
1. In `login`: `user = check(email, password)`. If it is `None`, raise the 401.
2. Make the id with `secrets.token_urlsafe(32)`, then `SESSIONS[session_id] = user["id"]`, then `response.set_cookie(...)`.
3. In `current_user`, the parameter is now called `session`, like the cookie. `SESSIONS.get(session)` gives the user id, `USERS.get(...)` the user.
4. No user, or a user who is not active: raise the 401. Otherwise return the user.
5. In `logout` you need the cookie as a parameter too. `SESSIONS.pop(session, None)` ends the session on the server.

### Code
```py
app = FastAPI()

@app.post("/login")
def login(email: Annotated[str, Form()], password: Annotated[str, Form()], response: Response):
    user = check(email, password)
    if user is None:
        raise HTTPException(401, "Email or password is wrong")
    session_id = secrets.token_urlsafe(32)
    SESSIONS[session_id] = user["id"]
    response.set_cookie("session", session_id, httponly=True, secure=True, samesite="lax")

def current_user(session: Annotated[str | None, Cookie()] = None):
    user = USERS.get(SESSIONS.get(session))
    if user is None or not user["active"]:
        raise HTTPException(401, "Please sign in")
    return user

@app.get("/me")
def me(user: Annotated[dict, Depends(current_user)]):
    return user["name"]

@app.post("/logout", status_code=204)
def logout(response: Response, session: Annotated[str | None, Cookie()] = None):
    SESSIONS.pop(session, None)
    response.delete_cookie("session")
```
On your site `SESSIONS` and `USERS` are tables, so that a restart does not sign everybody out. And a session needs its two time limits. The shape stays the same.

## Every row to its owner
hard | 15 | ownership, SQL
part: Then the code

Step 5. The tables have an owner already, and `User` gives you the number of the person who asks. Change all six endpoints:

- A stranger gets a 401 everywhere.
- Everybody sees, adds and deletes only their own rows.
- Deleting an alert that does not exist, or that belongs to somebody else, is a 404.
- Following a symbol twice is fine, and so is unfollowing one that is not on the list. That is how it works today.

```py given
import sqlite3
from typing import Annotated
from fastapi import Cookie, Depends, FastAPI, HTTPException
from pydantic import BaseModel

db = sqlite3.connect(":memory:", check_same_thread=False)
db.row_factory = sqlite3.Row
db.executescript("""
CREATE TABLE alerts (alert_id INTEGER PRIMARY KEY, user_id INT NOT NULL, symbol TEXT NOT NULL, price REAL NOT NULL);
CREATE TABLE watchlist (user_id INT NOT NULL, symbol TEXT NOT NULL, PRIMARY KEY (user_id, symbol));
INSERT INTO alerts VALUES (1, 2, 'AAPL', 200), (2, 3, 'GLD', 180), (3, 2, 'NVDA', 140);
INSERT INTO watchlist VALUES (2, 'AAPL'), (3, 'AAPL'), (3, 'GLD');
""")

def rows(query, *values):
    return [dict(row) for row in db.execute(query, values)]

SESSIONS = {"s-mia": 1, "s-ben": 2, "s-asha": 3}

def current_user(session: Annotated[str | None, Cookie()] = None):
    if session not in SESSIONS:
        raise HTTPException(401, "Please sign in")
    return SESSIONS[session]

User = Annotated[int, Depends(current_user)]

class NewAlert(BaseModel):
    symbol: str
    price: float
```
```py starter
app = FastAPI()

@app.get("/alerts")
def alerts():
    return rows("SELECT alert_id, symbol, price FROM alerts ORDER BY alert_id")

@app.post("/alerts", status_code=201)
def add_alert(alert: NewAlert):
    db.execute("INSERT INTO alerts (user_id, symbol, price) VALUES (1, ?, ?)", (alert.symbol, alert.price))

@app.delete("/alerts/{alert_id}", status_code=204)
def remove_alert(alert_id: int):
    db.execute("DELETE FROM alerts WHERE alert_id = ?", (alert_id,))

@app.get("/watchlist")
def watchlist():
    return [row["symbol"] for row in rows("SELECT symbol FROM watchlist ORDER BY symbol")]

@app.put("/watchlist/{symbol}", status_code=204)
def follow(symbol: str):
    db.execute("INSERT OR IGNORE INTO watchlist (user_id, symbol) VALUES (1, ?)", (symbol,))

@app.delete("/watchlist/{symbol}", status_code=204)
def unfollow(symbol: str):
    db.execute("DELETE FROM watchlist WHERE symbol = ?", (symbol,))
```
```py tests
from fastapi.testclient import TestClient
def client(name=None): return TestClient(app, cookies={"session": f"s-{name}"} if name else {})
stranger, ben, asha = client(), client("ben"), client("asha")
[stranger.get("/alerts").status_code, stranger.post("/alerts", json={"symbol": "X", "price": 1}).status_code, stranger.delete("/alerts/1").status_code] == [401, 401, 401]
[stranger.get("/watchlist").status_code, stranger.put("/watchlist/X").status_code, stranger.delete("/watchlist/AAPL").status_code] == [401, 401, 401]
[a["alert_id"] for a in ben.get("/alerts").json()] == [1, 3]
[a["alert_id"] for a in asha.get("/alerts").json()] == [2]
ben.post("/alerts", json={"symbol": "TSLA", "price": 300}).status_code == 201
[a["symbol"] for a in ben.get("/alerts").json()] == ["AAPL", "NVDA", "TSLA"]
[a["symbol"] for a in asha.get("/alerts").json()] == ["GLD"]
client("mia").get("/alerts").json() == []
ben.delete("/alerts/2").status_code == 404
ben.delete("/alerts/999").status_code == 404
[a["symbol"] for a in asha.get("/alerts").json()] == ["GLD"]
ben.delete("/alerts/1").status_code == 204
[a["symbol"] for a in ben.get("/alerts").json()] == ["NVDA", "TSLA"]
[ben.get("/watchlist").json(), asha.get("/watchlist").json()] == [["AAPL"], ["AAPL", "GLD"]]
[ben.put("/watchlist/GLD").status_code, ben.put("/watchlist/GLD").status_code] == [204, 204]
asha.delete("/watchlist/AAPL").status_code == 204
[ben.get("/watchlist").json(), asha.get("/watchlist").json()] == [["AAPL", "GLD"], ["GLD"]]
asha.delete("/watchlist/NVDA").status_code == 204
client("mia").get("/watchlist").json() == []
```

### Question
Each function needs the two changes from the lesson: who is asking, and whose rows. Do them one after the other and press Check in between. The number of green tests grows with every function.

### Logic
1. Every function gets the parameter `user_id: User`. That alone takes care of the strangers.
2. Every query gets `user_id = ?`. Pass the value at the right place, because the order of the `?` counts.
3. In both `INSERT` queries a fixed `1` stands where the owner belongs. Make a `?` of it.
4. `remove_alert` must notice when nothing was deleted. Keep the result of `execute`, and raise a 404 if its `rowcount` is 0.
5. For the watchlist nothing has to be raised. Unfollowing something that is not there is fine.

### Code
```py
app = FastAPI()

@app.get("/alerts")
def alerts(user_id: User):
    return rows("SELECT alert_id, symbol, price FROM alerts WHERE user_id = ? ORDER BY alert_id", user_id)

@app.post("/alerts", status_code=201)
def add_alert(alert: NewAlert, user_id: User):
    db.execute("INSERT INTO alerts (user_id, symbol, price) VALUES (?, ?, ?)", (user_id, alert.symbol, alert.price))

@app.delete("/alerts/{alert_id}", status_code=204)
def remove_alert(alert_id: int, user_id: User):
    done = db.execute("DELETE FROM alerts WHERE alert_id = ? AND user_id = ?", (alert_id, user_id))
    if done.rowcount == 0:
        raise HTTPException(404, "No such alert")

@app.get("/watchlist")
def watchlist(user_id: User):
    return [row["symbol"] for row in rows("SELECT symbol FROM watchlist WHERE user_id = ? ORDER BY symbol", user_id)]

@app.put("/watchlist/{symbol}", status_code=204)
def follow(symbol: str, user_id: User):
    db.execute("INSERT OR IGNORE INTO watchlist (user_id, symbol) VALUES (?, ?)", (user_id, symbol))

@app.delete("/watchlist/{symbol}", status_code=204)
def unfollow(symbol: str, user_id: User):
    db.execute("DELETE FROM watchlist WHERE user_id = ? AND symbol = ?", (user_id, symbol))
```
This is the heart of the whole change. On your own site it is the same work, only with more endpoints. The tests above are worth copying as well.

## Five holes in a clean change
medium | 7 | code review, security
kind: choice
part: Read what the AI wrote

An AI has converted the site and says: "All endpoints are secured, all tests pass." You read the change. Pick every line that is a hole.

```choices
+ `DELETE FROM alerts WHERE alert_id = :id` | The owner is missing. Everybody can delete every alert.
+ `INSERT INTO alerts (user_id, symbol) VALUES (:owner, :symbol)`, where `owner` comes from the JSON body | The browser says whose alert it is. Ben can write into Asha's list.
+ `WHERE user_id = :me AND symbol = :text OR note LIKE :text` | Without brackets the last part finds the notes of everybody.
+ `if user["role"] != "admin": HTTPException(403)` | The `raise` is missing, so the function goes on.
+ `def logout(response): response.delete_cookie("session")` | The session stays valid on the server. A copy of the cookie still opens the door.
- `SELECT signal_id, symbol, rule FROM signals ORDER BY signal_id` | Signals are shared. No owner is needed here.
- `raise HTTPException(404)` when Ben asks for an alert of Asha | That is right. It does not tell him that the alert exists.
```

### Question
Use the five questions from the lesson, one after the other. Two of the lines are fine.

### Logic
1. Queries on tables with an owner: is the owner in there, and in the right place?
2. Where does the owner come from?
3. Is the error really raised?
4. What does the server remember after the logout?

### Code
Every one of these lines passes a test with one user. That is why "all tests pass" says little until you know what the tests do.

## Close the holes
hard | 15 | code review, ownership, roles
part: Read what the AI wrote

This is the change that the AI wrote. It runs, and Mia is happy with it. Close the holes, so that all checks pass. Everything that is right should stay as it is.

```py given
import sqlite3
from typing import Annotated
from fastapi import APIRouter, Cookie, Depends, FastAPI, HTTPException, Response
from pydantic import BaseModel

db = sqlite3.connect(":memory:", check_same_thread=False)
db.row_factory = sqlite3.Row
db.executescript("""
CREATE TABLE alerts (alert_id INTEGER PRIMARY KEY, user_id INT NOT NULL, symbol TEXT NOT NULL, note TEXT NOT NULL);
INSERT INTO alerts VALUES (1, 2, 'AAPL', 'sell half'), (2, 3, 'GLD', 'sell all'), (3, 2, 'NVDA', 'watch');
""")
USERS = {1: {"name": "Mia", "role": "admin"}, 2: {"name": "Ben", "role": "user"}, 3: {"name": "Asha", "role": "user"}}
SESSIONS = {"s-mia": 1, "s-ben": 2, "s-asha": 3}

def rows(query, *values):
    return [dict(row) for row in db.execute(query, values)]

def current_user(session: Annotated[str | None, Cookie()] = None):
    if session not in SESSIONS:
        raise HTTPException(401, "Please sign in")
    return SESSIONS[session]

User = Annotated[int, Depends(current_user)]
```
```py starter
class NewAlert(BaseModel):
    user_id: int
    symbol: str
    note: str = ""

def require_admin(user_id: User):
    if USERS[user_id]["role"] != "admin":
        HTTPException(403, "Only for admins")

app = FastAPI()
admin = APIRouter(prefix="/admin", dependencies=[Depends(require_admin)])

@app.get("/alerts")
def alerts(user_id: User, text: str = ""):
    like = f"%{text}%"
    return rows("SELECT alert_id, symbol FROM alerts WHERE user_id = ? AND symbol LIKE ? OR note LIKE ? ORDER BY alert_id", user_id, like, like)

@app.post("/alerts", status_code=201)
def add(alert: NewAlert, user_id: User):
    db.execute("INSERT INTO alerts (user_id, symbol, note) VALUES (?, ?, ?)", (alert.user_id, alert.symbol, alert.note))

@app.delete("/alerts/{alert_id}", status_code=204)
def remove(alert_id: int, user_id: User):
    done = db.execute("DELETE FROM alerts WHERE alert_id = ?", (alert_id,))
    if done.rowcount == 0:
        raise HTTPException(404, "No such alert")

@app.post("/logout", status_code=204)
def logout(response: Response):
    response.delete_cookie("session")

@admin.get("/users")
def users():
    return [u["name"] for u in USERS.values()]

app.include_router(admin)
```
```py tests
from fastapi.testclient import TestClient
def client(name=None): return TestClient(app, cookies={"session": f"s-{name}"} if name else {})
def ids(name, text=""): return [a["alert_id"] for a in client(name).get(f"/alerts?text={text}").json()]
[ids("ben"), ids("asha"), ids("mia")] == [[1, 3], [2], []]
[ids("ben", "sell"), ids("asha", "sell"), ids("ben", "NVDA")] == [[1], [2], [3]]
client("ben").delete("/alerts/2").status_code == 404
ids("asha") == [2]
client("ben").post("/alerts", json={"symbol": "TSLA"}).status_code == 201
ids("ben") == [1, 3, 4]
client("ben").post("/alerts", json={"symbol": "XOM", "user_id": 3}).status_code in (201, 422)
ids("asha") == [2]
[client(n).get("/admin/users").status_code for n in (None, "ben", "mia")] == [401, 403, 200]
client("asha").delete("/alerts/2").status_code == 204
ids("asha") == []
client("asha").post("/logout").status_code == 204
client("asha").get("/alerts").status_code == 401
client("ben").get("/alerts").status_code == 200
[client().get("/alerts").status_code, client().delete("/alerts/1").status_code] == [401, 401]
```

### Question
There are five holes, the same kinds as in the last question. Look at one function after the other and ask what happens when Ben calls it with something that belongs to Asha.

### Logic
1. `NewAlert` has a `user_id`. Take it out, and write the `user_id` from the session into the table.
2. `require_admin` makes an error and does not `raise` it.
3. The search needs brackets around the two conditions with the text.
4. The delete needs `AND user_id = ?`.
5. The logout has to take the cookie as a parameter and remove it from `SESSIONS`.

### Code
```py
class NewAlert(BaseModel):
    symbol: str
    note: str = ""

def require_admin(user_id: User):
    if USERS[user_id]["role"] != "admin":
        raise HTTPException(403, "Only for admins")

app = FastAPI()
admin = APIRouter(prefix="/admin", dependencies=[Depends(require_admin)])

@app.get("/alerts")
def alerts(user_id: User, text: str = ""):
    like = f"%{text}%"
    return rows("SELECT alert_id, symbol FROM alerts WHERE user_id = ? AND (symbol LIKE ? OR note LIKE ?) ORDER BY alert_id", user_id, like, like)

@app.post("/alerts", status_code=201)
def add(alert: NewAlert, user_id: User):
    db.execute("INSERT INTO alerts (user_id, symbol, note) VALUES (?, ?, ?)", (user_id, alert.symbol, alert.note))

@app.delete("/alerts/{alert_id}", status_code=204)
def remove(alert_id: int, user_id: User):
    done = db.execute("DELETE FROM alerts WHERE alert_id = ? AND user_id = ?", (alert_id, user_id))
    if done.rowcount == 0:
        raise HTTPException(404, "No such alert")

@app.post("/logout", status_code=204)
def logout(response: Response, session: Annotated[str | None, Cookie()] = None):
    SESSIONS.pop(session, None)
    response.delete_cookie("session")

@admin.get("/users")
def users():
    return [u["name"] for u in USERS.values()]

app.include_router(admin)
```
Five small changes, and none of them is visible on the page. This is why the tests with a second user are the most valuable part of the whole project.

## What now
medium | 4 | going live, incidents
kind: match
part: The evening you switch over
labels: go back | close the site | fix it later

The new site went live an hour ago. What do you do?

```pairs
Nobody can sign in, and you do not know why => go back | People have to work. Put the old version live again and look for the reason in peace.
Ben reports that he sees an alert of Asha => close the site | Data is leaking right now. Close it first, find out how and since when, and tell Asha.
The button "Save" is grey on an old browser => fix it later | Annoying, but nothing is lost and nobody sees what they should not.
Every signed-in person can open the admin panel => close the site | It is a hole that is open now. Every minute counts.
The list of signals needs two seconds instead of one => fix it later | Write it down and measure it tomorrow.
Half of the requests end with a 500 => go back | The site is not usable. The old version was.
```

### Question
Three different answers to trouble. Which of them fits depends on one question: is somebody seeing or changing what they should not, is the site not usable, or is it only ugly?

### Logic
1. A leak: stop it at once. A site that is away for an hour is better than one that shows the data of others.
2. Not usable, but no leak: back to the old version.
3. Everything else goes on the list.

### Code
Going back only works if the old code still runs on the new tables. That is what the order of the steps is for, and the default owner in the database.

## The first guest
easy | 3 | going live
kind: choice
part: The evening you switch over

Everything works in your tests. Who should use the new site first, for a few days?

```choices
+ One friendly user who does real work with it and tells you what is odd | Real use finds what tests do not. And only one person is affected if something is wrong.
- Everybody at once, so that all mistakes show up early | They do show up, for all people at the same time.
- Only you, until you are sure | You know the site too well, and you are the admin. The mistakes sit where a normal user clicks.
- Nobody, the tests are enough | Tests check what somebody thought of.
```

### Question
You want to find as much as possible while as few people as possible suffer from it.

### Logic
1. You alone will not find what a normal user finds.
2. All people at once is the largest possible damage.
3. One person who is patient and does real work is the best middle.

### Code
Choose a person with the role `user`, not an admin. Most of what you have built in this course only works for the others. An admin never sees a 403.
