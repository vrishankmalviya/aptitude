---
title: Whose row is it
about: The check that is forgotten most, for reading, changing, lists and exports
minutes: 25
---

Ben and Asha have the same role. Both may delete alerts. But Ben may only delete **his** alerts. No role can say that, because it depends on the row. This check is the one that is missing most often in real websites, and in code written by AI. After this module you can find the hole, close it, and keep it closed in lists, searches and exports.

| Word | In plain words |
|---|---|
| ownership | the rule that a row belongs to somebody, and only this person gets it |
| IDOR | the hole you have without that rule: somebody changes a number in the address and sees the data of others |
| mass assignment | the hole you have when a request may change fields that nobody meant to open |

## The mistake

The examples of this module share a small database. `sqlite3` comes with Python and plays the part of SQL Server here:

```py given
from typing import Annotated
from fastapi import Cookie, Depends, FastAPI, HTTPException
from fastapi.testclient import TestClient
import sqlite3

def fresh():
    db = sqlite3.connect(":memory:", check_same_thread=False)
    db.row_factory = sqlite3.Row
    db.executescript("""
    CREATE TABLE price_alerts (alert_id INTEGER PRIMARY KEY, user_id INT NOT NULL, symbol TEXT NOT NULL, price REAL NOT NULL);
    INSERT INTO price_alerts VALUES (55, 1, 'AAPL', 200), (56, 2, 'MSFT', 400), (57, 3, 'AAPL', 195), (58, 2, 'NVDA', 140), (59, 3, 'GLD', 180);
    """)
    return db

db = fresh()
IDS = {"mia": 1, "ben": 2, "asha": 3}

def current_user(session: Annotated[str | None, Cookie()] = None):
    if session not in IDS:
        raise HTTPException(401, "Please sign in")
    return IDS[session]

User = Annotated[int, Depends(current_user)]

def browser_of(name):
    return TestClient(app, cookies={"session": name})
```

- `fresh()` makes the table with five alerts. Two of them belong to Ben (user 2), two to Asha (user 3).
- `current_user` gives back the number of the person who asks. To keep the examples short, the cookie holds the name. On a real site it is a random session id.
- `User` is a short name for "the number of the person who asks, or a 401". An endpoint only has to write `user_id: User`.
- `browser_of("ben")` is Ben's browser.

Now the endpoint that deletes an alert:

```py run
app = FastAPI()

@app.delete("/alerts/{alert_id}")
def remove(alert_id: int, user_id: User):
    db.execute("DELETE FROM price_alerts WHERE alert_id = ?", (alert_id,))
    return "deleted"

print("Ben deletes alert 57:", browser_of("ben").delete("/alerts/57").json())

for row in db.execute("SELECT alert_id FROM price_alerts WHERE user_id = 3"):
    print("Asha still has alert", row["alert_id"])
```
```out
Ben deletes alert 57: deleted
Asha still has alert 59
```

Everything looks right here. Ben has to be signed in. The `?` is used, so nobody can smuggle in SQL. `user_id` is even there. It is just never used. Alert 57 belonged to Asha, and Ben only had to try numbers.

This hole is called **IDOR**, insecure direct object reference: the request names an object directly, and nobody asks whose it is.

Would long random numbers help, instead of 57? They make guessing harder, but they are no check. Numbers from addresses get into links, screenshots and log files.

## Put the owner into the query

You could load the row, compare the owner, and then delete. That works, but it is two steps, and one of them gets forgotten. Better: say in the query itself whose rows it is about.

```py run
app = FastAPI()
db = fresh()

@app.delete("/alerts/{alert_id}")
def remove(alert_id: int, user_id: User):
    done = db.execute("DELETE FROM price_alerts WHERE alert_id = ? AND user_id = ?", (alert_id, user_id))
    if done.rowcount == 0:
        raise HTTPException(404, "No such alert")
    return "deleted"

for name, alert_id in [("ben", 57), ("ben", 999), ("asha", 57), ("asha", 57)]:
    print(name, alert_id, browser_of(name).delete(f"/alerts/{alert_id}").status_code)
```
```out
ben 57 404
ben 999 404
asha 57 200
asha 57 404
```

- `AND user_id = ?` is the whole check. A row of somebody else does not fit, so it is not touched.
- `rowcount` says how many rows were deleted. In SQL Server it is `@@ROWCOUNT`. A 0 means that there was nothing to delete for this person.
- Asha deletes her alert, and the second time it is gone: 404.

Look at the first two lines of the output. The alert of somebody else and an alert that does not exist get **the same answer**, 404. A 403 would say "it exists, but it is not yours", and that is already a piece of information. So for the rows of people, use 404. The 403 is for features that everybody knows about, such as the admin page.

## Never ask the browser who it is

The owner always comes from the **session**. Not from the data that was sent, not from the address, not from a header. Everything the browser sends can be changed by the person in front of it.

```py run
from pydantic import BaseModel

app = FastAPI()
db = fresh()

class NewAlert(BaseModel):
    symbol: str
    price: float
    user_id: int              # the mistake: the browser says whose alert it is

@app.post("/alerts")
def create(alert: NewAlert, user_id: User):
    db.execute("INSERT INTO price_alerts (user_id, symbol, price) VALUES (?, ?, ?)", (alert.user_id, alert.symbol, alert.price))

browser_of("ben").post("/alerts", json={"symbol": "TSLA", "price": 1, "user_id": 3})

for row in db.execute("SELECT symbol FROM price_alerts WHERE user_id = 3"):
    print("Asha has an alert for", row["symbol"])
```
```out
Asha has an alert for AAPL
Asha has an alert for GLD
Asha has an alert for TSLA
```

Ben has put an alert into Asha's list. The cure: take `user_id` out of the model, and write `user_id` from the session into the table. What is not in the model cannot be sent.

The same goes for changes. Imagine an endpoint for the own profile that saves every field it receives. Ben sends `"role": "admin"` along, and is an admin. This is called **mass assignment**. A model prevents it, because it is a list of what may be changed:

```py run
from pydantic import BaseModel

app = FastAPI()
PEOPLE = {2: {"name": "Ben", "timezone": "UTC", "role": "user"}}

class Changes(BaseModel):
    name: str | None = None
    timezone: str | None = None

@app.patch("/me")
def change(changes: Changes, user_id: User):
    sent = changes.model_dump(exclude_unset=True)
    PEOPLE[user_id].update(sent)
    return PEOPLE[user_id]

print(browser_of("ben").patch("/me", json={"timezone": "Asia/Kolkata", "role": "admin"}).json())
```
```out
{'name': 'Ben', 'timezone': 'Asia/Kolkata', 'role': 'user'}
```

- `PATCH` is the method for "change a part of it".
- Both fields may be missing, that is what `= None` is for.
- `model_dump()` turns the model into a dictionary. With `exclude_unset=True` only the fields that were really sent are in it. Otherwise the missing name would replace "Ben" with `None`.
- The time zone has changed. `role` is not in the model, so it was dropped.

## Lists, counts and exports

People remember the check for "one alert" and forget the others:

- the **list** and the search
- **counts** and statistics ("5 people watch this symbol")
- the **export** as a file
- **nested** addresses such as `/lists/7/items/3`. Is list 7 yours, and does item 3 belong to list 7?
- things that happen later: the **mail** with the daily summary, the job that runs at night

It helps to have only one way to the table. Every endpoint goes through the same function, and the owner is in there:

```py run
app = FastAPI()
db = fresh()

def alerts_of(user_id):
    return db.execute("SELECT alert_id, symbol, price FROM price_alerts WHERE user_id = ?", (user_id,)).fetchall()

@app.get("/alerts")
def all_of_them(user_id: User):
    return [row["alert_id"] for row in alerts_of(user_id)]

@app.get("/alerts/count")
def count(user_id: User):
    return len(alerts_of(user_id))

@app.get("/alerts/search")
def search(symbol: str, user_id: User):
    return [row["alert_id"] for row in alerts_of(user_id) if row["symbol"] == symbol]

for name in ["ben", "asha"]:
    page = browser_of(name)
    print(name, page.get("/alerts").json(), page.get("/alerts/count").json(), page.get("/alerts/search?symbol=AAPL").json())
```
```out
ben [56, 58] 2 []
asha [57, 59] 2 [57]
```

- `[row["alert_id"] for row in ...]` is a short loop. It makes a list with the number of each row.
- `alerts_of` cannot be called without a user. So nobody can forget to ask.

Later you will want to search inside the query, because that is faster. Then watch out for `OR`:

```sql
WHERE user_id = 2 AND symbol = 'AAPL' OR note LIKE '%sell%'       -- wrong
WHERE user_id = 2 AND (symbol = 'AAPL' OR note LIKE '%sell%')     -- right
```

`AND` binds more tightly, like times before plus. The first line means "(mine and AAPL) or any note with sell", and that includes the notes of everybody. The brackets put it right.

## When the admin has to look

Sometimes the admin has to see the data of a user, to help them. Do not build that into every query as a silent exception, such as `WHERE user_id = ? OR is_admin`. Make it a separate way that everybody can see:

- its own address, `/admin/users/3/alerts`, protected by the role
- every use is written into a log: who, whose data, why

```py run
app = FastAPI()
db = fresh()
LOG = []

@app.get("/admin/users/{owner}/alerts")
def look(owner: int, reason: str, user_id: User):
    if user_id != 1:
        raise HTTPException(403, "Only for admins")
    LOG.append(f"user {user_id} read the alerts of user {owner}: {reason}")
    return [row["alert_id"] for row in db.execute("SELECT alert_id FROM price_alerts WHERE user_id = ?", (owner,))]

print(browser_of("mia").get("/admin/users/3/alerts?reason=ticket 812").json())
print(browser_of("ben").get("/admin/users/3/alerts?reason=curious").status_code)
print(LOG)
```
```out
[57, 59]
403
['user 1 read the alerts of user 3: ticket 812']
```

`owner` is the person whose data is wanted, `user_id` is the person who asks. Keep the two names apart, then you do not mix them up. The check `user_id != 1` is only here to keep the example short. On your site it is `require_admin` from the last module.

# Practice

## Spot the hole
easy | 4 | IDOR
kind: choice
part: The mistake

Which of these endpoints lets Ben read Asha's data? All of them are only for people who are signed in. `me` is the id from the session.

```choices
+ `SELECT * FROM price_alerts WHERE alert_id = :id` | Whose alert it is plays no role. `me` is missing.
- `SELECT * FROM price_alerts WHERE alert_id = :id AND user_id = :me` | Finds the row only if it is his.
- `SELECT * FROM price_alerts WHERE user_id = :me` | Only his own rows.
- `SELECT symbol, close_px FROM prices WHERE symbol = :symbol` | Prices are shared data. There is no owner, so nothing is missing.
```

### Question
Three of the queries are fine. For each table ask first whether its rows belong to somebody.

### Logic
1. Prices belong to nobody. No owner is needed.
2. Alerts belong to people. So the id of the person must be in the condition.
3. The one without it returns any row whose number somebody types.

### Code
When you review code, look for exactly this: a table with an owner, and a query without one. You can even let a script search for it.

## Would random ids help
easy | 4 | IDOR, ids
kind: choice
part: The mistake

To stop people from trying out numbers, somebody suggests using long random ids for the alerts instead of 57, and leaving the rest as it is. Good enough?

```choices
+ No, whoever learns an id can still open the alert | Ids are in links, screenshots, log files and browser histories. Knowing one must not be enough.
- Yes, nobody can guess 32 random bytes | Guessing is not the only way to learn an id.
- Yes, as long as the page uses HTTPS | HTTPS protects the way, not the screenshot in a chat.
- No, random ids slow down the database too much | Possible, but that is not the hole here.
```

### Question
What does the server check when somebody comes with a valid id that is not theirs?

### Logic
1. A random id makes guessing impossible. That is good, and it changes nothing about the missing check.
2. Asha sends a colleague a screenshot with the address. Now they know the id.
3. The server still does not ask whose alert it is.

### Code
Use random ids if you like, as a second layer. The owner check is the first one.

## Change only your own
medium | 9 | ownership, 404
part: Put the owner into the query

This endpoint changes the price of an alert (`PUT` is the method for "replace it"). At the moment it changes the alert of anybody. Fix it: it may only touch an alert that belongs to the person who asks. For an alert that does not exist, and for somebody else's, the answer is 404 and nothing changes. On success it returns the alert with `alert_id`, `symbol` and `price`, as it does now.

```py given
from typing import Annotated
from fastapi import Cookie, Depends, FastAPI, HTTPException
import sqlite3
db = sqlite3.connect(":memory:", check_same_thread=False)
db.row_factory = sqlite3.Row
db.executescript("""
CREATE TABLE price_alerts (alert_id INTEGER PRIMARY KEY, user_id INT NOT NULL, symbol TEXT NOT NULL, price REAL NOT NULL);
INSERT INTO price_alerts VALUES (55, 1, 'AAPL', 200), (56, 2, 'MSFT', 400), (57, 3, 'AAPL', 195), (58, 2, 'NVDA', 140);
""")
def current_user(session: Annotated[str | None, Cookie()] = None):
    if session not in ("1", "2", "3"): raise HTTPException(401, "Please sign in")
    return int(session)
User = Annotated[int, Depends(current_user)]
app = FastAPI()
```
```py starter
@app.put("/alerts/{alert_id}")
def change(alert_id: int, price: float, user_id: User):
    db.execute("UPDATE price_alerts SET price = ? WHERE alert_id = ?", (price, alert_id))
    row = db.execute("SELECT alert_id, symbol, price FROM price_alerts WHERE alert_id = ?", (alert_id,)).fetchone()
    return dict(row)
```
```py tests
from fastapi.testclient import TestClient
def put(user, alert, price): r = TestClient(app, cookies={"session": str(user)}, raise_server_exceptions=False).put(f"/alerts/{alert}?price={price}"); return r.status_code, r.json() if r.status_code == 200 else None
price_of = lambda i: db.execute("SELECT price FROM price_alerts WHERE alert_id = ?", (i,)).fetchone()[0]
put(2, 56, 410) == (200, {"alert_id": 56, "symbol": "MSFT", "price": 410.0})
put(2, 57, 1) == (404, None)
price_of(57) == 195
put(2, 999, 1) == (404, None)
put(3, 57, 196) == (200, {"alert_id": 57, "symbol": "AAPL", "price": 196.0})
put(1, 56, 1) == (404, None)
[price_of(i) for i in (55, 56, 57, 58)] == [200, 410, 196, 140]
```

### Question
The update changes any row with this number. It must only change it if the owner is right, and you must notice when it changed nothing.

### Logic
1. Add `AND user_id = ?` to the `UPDATE`, and `user_id` to the values in the brackets. The order of the values is the order of the `?`.
2. Keep the result: `done = db.execute(...)`. `done.rowcount` says how many rows were changed. 0 means: not there, or not yours.
3. In that case raise a 404. After this line you know that the row is theirs, so the `SELECT` is safe.

### Code
```py
@app.put("/alerts/{alert_id}")
def change(alert_id: int, price: float, user_id: User):
    done = db.execute("UPDATE price_alerts SET price = ? WHERE alert_id = ? AND user_id = ?", (price, alert_id, user_id))
    if done.rowcount == 0:
        raise HTTPException(404, "No such alert")
    row = db.execute("SELECT alert_id, symbol, price FROM price_alerts WHERE alert_id = ? AND user_id = ?", (alert_id, user_id)).fetchone()
    return dict(row)
```
The condition in the second query is not needed any more. It is there because a query on this table without an owner should look wrong to everybody who reads it.

## Same answer, please
medium | 4 | 403, 404, information leak
kind: choice
part: Put the owner into the query

Ben tries the numbers 1 to 1000 on `GET /alerts/{id}`. For alerts of other people the server answers 403, for missing ones 404. What does he learn?

```choices
+ Which numbers are in use | Each 403 says "this one exists". He can count them, and see how quickly new ones appear.
- Nothing, he sees no content | The code is content too.
- The symbols of the alerts | They are not in the answer.
- Who owns which alert | He only learns that it is not him.
```

### Question
Compare the two answers. What is different, and what can be counted with it?

### Logic
1. 403 appears only for numbers that exist.
2. So he can count them, and watch how they grow.
3. With 404 for both, all numbers look the same.

### Code
For alerts this may not matter. For "does this customer have an account" or "is there an order with this number" it does. One answer for both costs nothing.

## Take it from the session
medium | 9 | mass assignment, Pydantic
part: Never ask the browser who it is

`PATCH /me` lets people change their name and time zone. At the moment it takes everything that is sent, and Ben made himself an admin. Change it so that only `name` and `timezone` can be changed, each one only if it was sent. This time do not drop other fields silently: they must lead to an error 422. For that, a Pydantic model needs the line `model_config = ConfigDict(extra="forbid")`.

```py given
from typing import Annotated
from fastapi import Cookie, Depends, FastAPI, HTTPException, Request
from pydantic import BaseModel, ConfigDict
USERS = {2: {"user_id": 2, "name": "Ben", "timezone": "UTC", "role": "user"}, 3: {"user_id": 3, "name": "Asha", "timezone": "UTC", "role": "user"}}
def current_user(session: Annotated[str | None, Cookie()] = None):
    if session not in ("2", "3"): raise HTTPException(401, "Please sign in")
    return USERS[int(session)]
User = Annotated[dict, Depends(current_user)]
app = FastAPI()
```
```py starter
@app.patch("/me")
async def change(request: Request, user: User):
    user.update(await request.json())
    return user
```
```py tests
from fastapi.testclient import TestClient
ben = TestClient(app, cookies={"session": "2"})
ben.patch("/me", json={"name": "Benjamin"}).json() == {"user_id": 2, "name": "Benjamin", "timezone": "UTC", "role": "user"}
ben.patch("/me", json={"timezone": "Asia/Kolkata"}).json()["timezone"] == "Asia/Kolkata"
USERS[2]["name"] == "Benjamin"
ben.patch("/me", json={"role": "admin"}).status_code == 422
ben.patch("/me", json={"name": "B", "user_id": 3}).status_code == 422
USERS[2] == {"user_id": 2, "name": "Benjamin", "timezone": "Asia/Kolkata", "role": "user"}
ben.patch("/me", json={}).status_code == 200
USERS[2] == {"user_id": 2, "name": "Benjamin", "timezone": "Asia/Kolkata", "role": "user"}
USERS[3]["name"] == "Asha"
```

### Question
Describe what may be sent with a model that has only these two fields. Then copy only what really came. The second example in this part of the lesson does nearly the same.

### Logic
1. Write a class that is a `BaseModel`, with `name: str | None = None` and `timezone: str | None = None`.
2. The line with `extra="forbid"` stands in the class as well, above the fields. It turns every other field into a 422.
3. The endpoint takes the model as a parameter instead of `request`. `async` is not needed any more.
4. `body.model_dump(exclude_unset=True)` gives only the fields that were sent. Put them into `user` with `update`.

### Code
```py
class ChangeMe(BaseModel):
    model_config = ConfigDict(extra="forbid")
    name: str | None = None
    timezone: str | None = None

@app.patch("/me")
def change(body: ChangeMe, user: User):
    user.update(body.model_dump(exclude_unset=True))
    return user
```
A model is a list of what is allowed. `await request.json()` is a dictionary with whatever somebody sends.

## Whose word counts
easy | 4 | trust, session
kind: match
part: Never ask the browser who it is
labels: can be trusted | written by the sender

Which of these can the server trust to say who is asking?

```pairs
The user id in the session table, found with the random cookie => can be trusted | The server wrote it at login. The cookie only points to it.
`"user_id": 3` in the JSON body => written by the sender | Anybody can type another number.
`/users/3/alerts` in the address => written by the sender | It says which data somebody wants, not who they are.
The header `X-User: asha` from the browser => written by the sender | Headers are as easy to write as a body.
`sub` in a token whose signature was checked => can be trusted | Changing it would break the signature.
A hidden form field `owner=3` => written by the sender | Hidden only means that it is not drawn on the page.
```

### Question
Who wrote the value, and could the user have changed it on the way?

### Logic
1. Values that the server stored itself are good.
2. Values with a signature that the server checked are good.
3. Everything else arrived from outside.

### Code
A header like `X-User` is sometimes set by a company proxy in front of the site. Then it can be trusted only if nobody can reach the server without going through the proxy.

## The search that shows too much
hard | 8 | SQL, OR, bug
kind: bug
part: Lists, counts and exports

The list of alerts is correct. But when Ben searches, he sometimes finds alerts of others. Click the line that is wrong, then fix it. The search should find his alerts whose symbol **or** note contains the text.

```py given
import sqlite3
db = sqlite3.connect(":memory:")
db.executescript("""
CREATE TABLE price_alerts (alert_id INTEGER PRIMARY KEY, user_id INT NOT NULL, symbol TEXT NOT NULL, note TEXT NOT NULL);
INSERT INTO price_alerts VALUES (55, 1, 'AAPL', 'buy more'), (56, 2, 'MSFT', 'sell half'), (57, 3, 'AAPL', 'sell all'), (58, 2, 'NVDA', 'watch'), (59, 3, 'GLD', 'hedge'), (60, 2, 'SELL', '');
""")
```
```py buggy
def search(user_id, text):
    like = f"%{text}%"
    rows = db.execute(
        "SELECT alert_id FROM price_alerts "
        "WHERE user_id = ? AND symbol LIKE ? OR note LIKE ? "  #!bug
        "ORDER BY alert_id",
        (user_id, like, like),
    )
    return [r[0] for r in rows]
```
```py tests
search(2, "sell") == [56, 60]
search(3, "sell") == [57]
search(1, "sell") == []
search(3, "GLD") == [59]
search(2, "") == [56, 58, 60]
search(1, "AAPL") == [55]
search(2, "hedge") == []
```

### Question
The condition has three parts, with an AND and an OR. Which two are taken together first?

### Logic
1. `AND` comes first, like times before plus.
2. So it reads: (mine and symbol fits) or note fits. The last part is true for everybody's rows.
3. Brackets around the two text conditions put it right.

### Code
```py
def search(user_id, text):
    like = f"%{text}%"
    rows = db.execute(
        "SELECT alert_id FROM price_alerts "
        "WHERE user_id = ? AND (symbol LIKE ? OR note LIKE ?) "
        "ORDER BY alert_id",
        (user_id, like, like),
    )
    return [r[0] for r in rows]
```
A test with one user never shows this mistake. You need a second user whose data would fit the search.

## A list inside a list
hard | 11 | nested ids, ownership
part: Lists, counts and exports

People can have several watchlists. `DELETE /lists/{list_id}/items/{item_id}` must only work if the list belongs to the user **and** the item is in that list. Otherwise 404, and nothing is deleted. Do it with one `DELETE`.

```py given
from typing import Annotated
from fastapi import Cookie, Depends, FastAPI, HTTPException
import sqlite3
db = sqlite3.connect(":memory:", check_same_thread=False)
db.executescript("""
CREATE TABLE lists (list_id INTEGER PRIMARY KEY, user_id INT NOT NULL, name TEXT NOT NULL);
CREATE TABLE items (item_id INTEGER PRIMARY KEY, list_id INT NOT NULL REFERENCES lists, symbol TEXT NOT NULL);
INSERT INTO lists VALUES (7, 2, 'tech'), (8, 2, 'metals'), (9, 3, 'energy');
INSERT INTO items VALUES (1, 7, 'AAPL'), (2, 7, 'NVDA'), (3, 8, 'GLD'), (4, 9, 'XOM'), (5, 9, 'SHEL');
""")
def current_user(session: Annotated[str | None, Cookie()] = None):
    if session not in ("2", "3"): raise HTTPException(401, "Please sign in")
    return int(session)
User = Annotated[int, Depends(current_user)]
app = FastAPI()
```
```py starter
@app.delete("/lists/{list_id}/items/{item_id}", status_code=204)
def remove(list_id: int, item_id: int, user_id: User):
    if not db.execute("SELECT 1 FROM lists WHERE list_id = ? AND user_id = ?", (list_id, user_id)).fetchone():
        raise HTTPException(404, "No such list")
    db.execute("DELETE FROM items WHERE item_id = ?", (item_id,))
```
```py tests
from fastapi.testclient import TestClient
def remove_as(user, path): return TestClient(app, cookies={"session": str(user)}).delete(path).status_code
left = lambda: [r[0] for r in db.execute("SELECT item_id FROM items ORDER BY 1")]
remove_as(2, "/lists/7/items/4") == 404
left() == [1, 2, 3, 4, 5]
remove_as(2, "/lists/9/items/4") == 404
remove_as(2, "/lists/7/items/3") == 404
remove_as(2, "/lists/7/items/99") == 404
left() == [1, 2, 3, 4, 5]
remove_as(2, "/lists/7/items/1") == 204
remove_as(2, "/lists/7/items/1") == 404
remove_as(3, "/lists/9/items/5") == 204
left() == [2, 3, 4]
```

### Question
The starter checks the list. Then it deletes any item. How does Ben delete item 4 of Asha with it?

### Logic
1. He sends his own list, 7, with her item, 4. The check of the list passes, and her item is deleted.
2. So two things must be true for the item: it is in this list, and this list is his.
3. The first one is `item_id = ? AND list_id = ?`.
4. For the second one, let the database look up his lists: `AND list_id IN (SELECT list_id FROM lists WHERE user_id = ?)`. The query in the brackets gives the numbers of all his lists.
5. Put it all into the `WHERE` of one `DELETE`. If `rowcount` is 0, raise the 404. The first check is not needed any more.

### Code
```py
@app.delete("/lists/{list_id}/items/{item_id}", status_code=204)
def remove(list_id: int, item_id: int, user_id: User):
    done = db.execute(
        "DELETE FROM items WHERE item_id = ? AND list_id = ? "
        "AND list_id IN (SELECT list_id FROM lists WHERE user_id = ?)",
        (item_id, list_id, user_id),
    )
    if done.rowcount == 0:
        raise HTTPException(404, "No such item")
```
Every id in an address needs its own check, from the outside to the inside. The last one is the one that is forgotten.

## The quiet exception
medium | 4 | admin access, audit
kind: choice
part: When the admin has to look

Somebody wants the admin to see all alerts and changes every query to `WHERE (user_id = :me OR :is_admin = 1)`. What is the best argument against it?

```choices
+ Nobody can see later that the admin read somebody's data | And every one of these queries can get it wrong. A separate address with a log makes it visible and has only one place to check.
- The admin should never be allowed to see data of users | For support it can be necessary. It should just not happen silently.
- The queries become slower | A little perhaps. That is not the point.
- The admin has no alerts, so nothing would be shown | They would see the alerts of everybody.
```

### Question
Think of the day when a user asks: who has seen my data? And of the day when somebody writes the 15th query.

### Logic
1. The exception is spread over all queries. One missing bracket, and everybody is an admin.
2. It leaves no trace.
3. A separate way for admins has one check, one log line, and normal queries stay simple.

### Code
There is a practical reason too: with the exception, the admin's own page shows the alerts of all people mixed together.

## Look, but leave a trace
medium | 9 | audit log, admin
part: When the admin has to look

Complete `GET /admin/users/{owner}/alerts`. Only an admin may use it, and `require_admin` is given for that. The query parameter `reason` is required and must have at least 5 characters: `Annotated[str, Query(min_length=5)]` is the type that says so. Every successful look adds a line `(admin_id, owner, reason)` to `LOG`. If the user `owner` does not exist, the answer is 404 and nothing is logged.

```py given
from typing import Annotated
from fastapi import Cookie, Depends, FastAPI, HTTPException, Query
USERS = {1: "admin", 2: "user", 3: "user"}
ALERTS = [{"id": 56, "user_id": 2}, {"id": 57, "user_id": 3}, {"id": 59, "user_id": 3}]
LOG = []
def current_user(session: Annotated[str | None, Cookie()] = None):
    if session is None or int(session) not in USERS:
        raise HTTPException(401, "Please sign in")
    return int(session)

def require_admin(user_id: Annotated[int, Depends(current_user)]):
    if USERS[user_id] != "admin":
        raise HTTPException(403, "Only for admins")
    return user_id

app = FastAPI()
```
```py starter
@app.get("/admin/users/{owner}/alerts")
def look(owner: int):
    return [a["id"] for a in ALERTS if a["user_id"] == owner]
```
```py tests
from fastapi.testclient import TestClient
def ask(user, path): r = TestClient(app, cookies={"session": str(user)} if user else {}).get(path); return r.status_code, r.json() if r.status_code == 200 else None
ask(1, "/admin/users/3/alerts?reason=ticket 812") == (200, [57, 59])
LOG == [(1, 3, "ticket 812")]
ask(2, "/admin/users/3/alerts?reason=curious") == (403, None)
ask(None, "/admin/users/3/alerts?reason=curious") == (401, None)
ask(1, "/admin/users/3/alerts") == (422, None)
ask(1, "/admin/users/3/alerts?reason=no") == (422, None)
ask(1, "/admin/users/77/alerts?reason=ticket 813") == (404, None)
LOG == [(1, 3, "ticket 812")]
ask(1, "/admin/users/2/alerts?reason=ticket 814") == (200, [56])
len(LOG) == 2
```

### Question
Three conditions before the data: an admin, a reason, an existing user. And a trace once all three are met.

### Logic
1. Add a parameter `admin: Annotated[int, Depends(require_admin)]`. It does the check, and it gives you the number of the admin for the log.
2. Add the parameter `reason` with the type from the task. FastAPI answers 422 by itself if it is missing or too short.
3. Is `owner` not in `USERS`? Raise a 404, before the log.
4. Write the line into the log **before** you return the data. If writing fails, the data must not go out.

### Code
```py
@app.get("/admin/users/{owner}/alerts")
def look(owner: int, reason: Annotated[str, Query(min_length=5)], admin: Annotated[int, Depends(require_admin)]):
    if owner not in USERS:
        raise HTTPException(404, "No such user")
    LOG.append((admin, owner, reason))
    return [a["id"] for a in ALERTS if a["user_id"] == owner]
```
Show this log to the users if you can: "Mia looked at your alerts on 12 January, ticket 812". Nothing builds more trust.
