---
title: Where your site is built for one person
about: Find the places that assume one user, decide who may do what, and what comes first
minutes: 15
---

The alert desk, the example site of this course, was built for one person. Nothing in its code says so, and that is the problem: the code only assumes it. In this module you learn to find these places in your own website. Then you decide who may do what, and you answer three questions that change what you have to build.

| Word | In plain words |
|---|---|
| global variable | a variable outside of all functions, there is one of it for the whole server |
| shared data | the same for everybody, such as the price of AAPL |
| per-user data | belongs to one person, such as Ben's alerts |
| authentication | finding out who is asking |
| authorization | deciding whether this person may do it |

## Where one user is built in

Look for these four places in your code:

- a list or a setting in a **global variable** or in a file
- a table **without a column** that says whose row it is
- a query or a stored procedure that returns **all rows**
- an endpoint that never asks **who** is calling

The first one looks like this:

```py run
from fastapi import FastAPI
from fastapi.testclient import TestClient

app = FastAPI()
WATCHLIST = ["AAPL"]

@app.put("/watchlist/{symbol}")
def add(symbol: str):
    WATCHLIST.append(symbol)

@app.get("/watchlist")
def show():
    return WATCHLIST

ben = TestClient(app)
asha = TestClient(app)
ben.put("/watchlist/NVDA")
print("Asha sees", asha.get("/watchlist").json())
```
```out
Asha sees ['AAPL', 'NVDA']
```

- `WATCHLIST` stands outside of the functions. It is a global variable: there is one list on the server, whoever is asking.
- `ben` and `asha` are two browsers. Both talk to the same server.
- Ben adds NVDA, and Asha finds it on her list.

There is no error and no warning. This is how such mistakes look: the page works, and it shows the data of somebody else. If you test it alone, you never see it.

In the database it is the same thing in another form. The query of a site for one person asks for everything. The query of a site for many says whose rows it wants:

```tsql
SELECT symbol, price FROM price_alerts;                     -- for one person
SELECT symbol, price FROM price_alerts WHERE user_id = 2;   -- for many, here for Ben
```

So every piece of personal data needs an **owner**, and every query has to name one. But not everything is personal. Split your data into two groups before you change anything:

- **Shared**: the same for everybody. Prices, news, trading signals. Work it out once and show it to all.
- **Per user**: belongs to one person. Alerts, the watchlist, the layout of the dashboard, settings.

A mistake costs you something in both directions. If shared data is stored per user, the server works out the same signal a hundred times. If per-user data is shared, people see each other's things.

## Who may do what

Three levels are enough for most websites:

| Level | Who is it | What for |
|---|---|---|
| **public** | everybody, also without signing in | home page, login page |
| **user** | everybody who is signed in | their own watchlist and alerts |
| **admin** | you | create accounts, choose what is public |

With every request two questions have to be answered, in this order:

1. **Who are you?** This is authentication. The answer is a person, or "I do not know".
2. **May you do this?** This is authorization. The answer is yes or no.

The words sound alike, the questions do not. It is like a hotel. At the desk they find out who you are, and you get a key. Which doors the key opens is another matter. Ben is signed in, and still he may not close Asha's account or read her alerts.

Write down every feature of your site with its level before you code. In a program such a list can look like this:

```py run
LEVELS = {
    "login page": "public",
    "my alerts": "user",
    "create an account": "admin",
}

def level_of(feature):
    return LEVELS.get(feature, "admin")

print(level_of("my alerts"))
print(level_of("download everything"))
```
```out
user
admin
```

`LEVELS.get(feature, "admin")` looks the feature up. If it is not in the list, the answer is `"admin"`, the strictest level. "download everything" was forgotten in the list, so nobody but the admin can use it.

Do the same with decisions: if you are not sure, take the stricter level. You can open something later at any time. You cannot take it back after people have seen it.

## Three decisions first

Some answers are not in the code. Get them before you build, because they change what you build:

1. **Own passwords, or the company login?** If all users work at your company, they already have an account there, for example with Microsoft Entra ID or Google Workspace. Let that do the login. Then you store no passwords, and people who leave lose their access by themselves. For people from outside you need accounts of your own.
2. **Who owns the data that is already there?** The alerts and lists of today have no owner. In most cases they go to the person who has used the site so far, and that is the admin.
3. **Will people outside your company see the signals?** Hints to buy or sell can count as investment advice, and there are laws about that in most countries. Ask your compliance team before the first person from outside gets an account, not after.

> The third one is not a technical question, but it can stop the whole project. Ask it in the first week, and write the answer down.

# Practice

## Shared or per user
easy | 4 | data model
kind: match
part: Where one user is built in
labels: shared | per user

Is it the same for everybody, or does each person have their own?

```pairs
The price of AAPL => shared | There is one price. Store it once.
Ben's price alerts => per user | Each alert belongs to the person who made it.
Which charts stand on the dashboard => per user | Everybody arranges their own.
News about a company => shared | The article is the same, whoever reads it.
The signals that a rule has found today => shared | Work them out once and show them to all.
Whether Asha has read a message => per user | The message can be shared. "Read" is about one person.
Which rules somebody wants to see signals of => per user | The signals are shared, the choice is not.
```

### Question
Seven kinds of data. Ask for each one: if Ben changes it, should Asha notice?

### Logic
1. If others should not notice the change, it belongs to one person.
2. If everybody would work out the same value, it is shared.
3. Some things come in pairs: something shared, and a personal remark about it. The remark is per user.

### Code
Signals and the choice of rules are the pair to remember. The table with the signals gets no `user_id`. A second, small table says who wants to see which rule.

## Find the places
easy | 5 | reading code, global state
kind: choice
part: Where one user is built in

These pieces come from the old alert desk. Which of them assume that there is only one user? Pick every one that is right.

```choices
+ `SETTINGS = {"theme": "dark"}` at the top of `main.py` | One setting for the whole server. If Ben chooses "light", it is light for all.
+ `SELECT symbol, price FROM price_alerts` | All rows, whoever is asking.
+ A table `watchlist` with `symbol` as its primary key | A primary key can be there only once. As soon as Ben has AAPL, nobody else can add it.
- `SELECT price FROM prices WHERE symbol = 'AAPL'` | Prices are shared. This query is right for one person and for a thousand.
- `MAX_ALERTS = 50` at the top of `main.py` | A fixed rule that is the same for everybody. Nobody changes it while the site runs.
- `SELECT symbol FROM watchlist WHERE user_id = 2` | This one names the owner. That is what the others should look like.
```

### Question
Imagine for each piece that Ben and Asha use the site at the same time. Do they get in each other's way?

### Logic
1. Look at variables that change while the site runs. A fixed number is harmless, a setting that somebody can change is not.
2. Look at queries on personal data without an owner.
3. Look at tables. If only one person can have a row, the table is made for one person.

### Code
The table is the one that people overlook. Later its key becomes "user and symbol" together, so that everybody can have AAPL once.

## The leaking filter
medium | 8 | global variable, bug
kind: bug
part: Where one user is built in

Everybody can set a filter for the page with the signals. Ben sets NVDA, and suddenly Asha sees only NVDA as well. Click the line where the mistake begins, then fix the code, so that each person has their own filter. Who has not set one sees all signals.

```py given
from fastapi import FastAPI
app = FastAPI()
SIGNALS = ["AAPL", "NVDA", "GLD", "NVDA"]
```
```py buggy
CURRENT = {"filter": None}  #!bug

@app.put("/filter/{user}/{symbol}")
def set_filter(user: str, symbol: str):
    CURRENT["filter"] = symbol

@app.get("/signals/{user}")
def signals(user: str):
    wanted = CURRENT["filter"]
    if wanted is None:
        return SIGNALS
    return [s for s in SIGNALS if s == wanted]
```
```py tests
from fastapi.testclient import TestClient
web = TestClient(app)
web.get("/signals/asha").json() == ["AAPL", "NVDA", "GLD", "NVDA"]
web.put("/filter/ben/NVDA").status_code == 200
web.get("/signals/ben").json() == ["NVDA", "NVDA"]
web.get("/signals/asha").json() == ["AAPL", "NVDA", "GLD", "NVDA"]
web.put("/filter/asha/GLD").status_code == 200
web.get("/signals/asha").json() == ["GLD"]
web.get("/signals/ben").json() == ["NVDA", "NVDA"]
web.get("/signals/noor").json() == ["AAPL", "NVDA", "GLD", "NVDA"]
```

### Question
There is one place for the filter, and two people write to it. Where is that place, and what would two places look like?

### Logic
1. A global variable exists once for the whole server. One entry called "filter" can only hold the choice of the last person.
2. Use a dictionary that has the name of the person as its key.
3. Setting: `FILTERS[user] = symbol`.
4. Reading must also work for somebody who never set one. `FILTERS.get(user)` gives `None` then, without an error.

### Code
```py
FILTERS = {}

@app.put("/filter/{user}/{symbol}")
def set_filter(user: str, symbol: str):
    FILTERS[user] = symbol

@app.get("/signals/{user}")
def signals(user: str):
    wanted = FILTERS.get(user)
    if wanted is None:
        return SIGNALS
    return [s for s in SIGNALS if s == wanted]
```
Two things are still missing. After a restart the filters are gone, so they belong in a table. And anybody can write any name into the address. How the server really knows who is asking comes in the next modules.

## A watchlist for each person
medium | 9 | per-user data
part: Where one user is built in

This is the watchlist of the alert desk, with the name of the person in the address. The name is not used yet, so everybody shares one list. Change it:

- `PUT /watchlist/ben/NVDA` puts NVDA on Ben's list and on no other. A symbol is on a list only once.
- `GET /watchlist/ben` shows Ben's list. For a person who has added nothing yet it is an empty list.

```py starter
from fastapi import FastAPI

app = FastAPI()
WATCHLIST = []

@app.put("/watchlist/{user}/{symbol}")
def add(user: str, symbol: str):
    if symbol not in WATCHLIST:
        WATCHLIST.append(symbol)

@app.get("/watchlist/{user}")
def show(user: str):
    return WATCHLIST
```
```py tests
from fastapi.testclient import TestClient
web = TestClient(app)
web.get("/watchlist/ben").json() == []
web.put("/watchlist/ben/NVDA").status_code == 200
web.put("/watchlist/ben/NVDA").status_code == 200
web.put("/watchlist/ben/AAPL").status_code == 200
web.get("/watchlist/ben").json() == ["NVDA", "AAPL"]
web.get("/watchlist/asha").json() == []
web.put("/watchlist/asha/NVDA").status_code == 200
web.get("/watchlist/asha").json() == ["NVDA"]
web.get("/watchlist/ben").json() == ["NVDA", "AAPL"]
```

### Question
Instead of one list you need many, one for each name. In which kind of variable can you find a list by a name? And what is there before somebody has added the first symbol?

### Logic
1. A dictionary: the key is the name, the value is that person's list.
2. Adding: if the name is not in the dictionary yet, put an empty list there first. Then add the symbol as before.
3. Showing: `LISTS.get(user, [])` gives the list, or an empty one if there is none.

### Code
```py
from fastapi import FastAPI

app = FastAPI()
LISTS = {}

@app.put("/watchlist/{user}/{symbol}")
def add(user: str, symbol: str):
    if user not in LISTS:
        LISTS[user] = []
    if symbol not in LISTS[user]:
        LISTS[user].append(symbol)

@app.get("/watchlist/{user}")
def show(user: str):
    return LISTS.get(user, [])
```
In the database the dictionary becomes a column: each row of the watchlist has a `user_id` and a `symbol`. Look at the checks as well. They use two people. With Ben alone, the old code would have passed every one of them.

## Which level
easy | 4 | public, user, admin
kind: match
part: Who may do what
labels: public | user | admin

Which level does this feature need?

```pairs
The login page => public | If you had to be signed in to see it, nobody could ever sign in.
Add a symbol to my watchlist => user | Everybody who is signed in, for their own list.
Create an account for a new colleague => admin | Whoever creates accounts decides who gets in.
See my own price alerts => user | Being signed in is needed, and the server returns only their own.
Switch a feature from "user" to "public" => admin | This changes what strangers can see.
Read the list of who has changed what => admin | It says something about everybody.
A page that explains what the site is for => public | It contains no data.
```

### Question
Seven features, three levels. Ask for each one: what could a stranger do with it, and what could Ben do with it?

### Logic
1. If a stranger may see it and it does no harm, it is public.
2. If it is about the person's own things, it is for users.
3. If it touches other people or the site itself, it is for the admin.

### Code
"User" does not mean that a user may see everything at this level. "See my alerts" also needs the check whose alerts they are. That check has a module of its own.

## Signed in is not enough
easy | 3 | authentication, authorization
kind: choice
part: Who may do what

Ben is signed in. He types the address of one of Asha's alerts, `/alerts/57`, into his browser. What should the server do?

```choices
+ Refuse, because the alert is not his | The server knows who he is. It also has to check whether this row belongs to him.
- Show it, because he is signed in | Signing in says who he is. It does not say what he may see.
- Show it, because nobody can know the address by accident | Behind 56 comes 57. He only has to count.
- Hide the link to alert 57 on his page, that is enough | He did not use a link. He typed the address.
```

### Question
Two questions belong to every request: who are you, and may you do this? Which of the two has an answer here?

### Logic
1. The first one has: it is Ben.
2. The second one has not. The row belongs to somebody, and it is not Ben.
3. What the page shows or hides makes no difference, because a request can be sent without the page.

### Code
This is the most common hole in websites with many users, also in code that was written by AI. It has a name, IDOR, and a whole module further on.

## May this person do it
medium | 8 | authorization, levels
part: Who may do what

Write the function that answers the second question. `level` is `"public"`, `"user"` or `"admin"`. `person` is `None` for somebody who is not signed in, otherwise a dictionary such as `{"name": "Ben", "admin": False}`. The function returns `True` or `False`.

- Public is for everybody.
- User is for everybody who is signed in, also for the admin.
- Admin is only for people with `"admin": True`.
- Any other level, for example a typing mistake, is refused for everybody.

```py starter
def allowed(level, person):
    return True
```
```py tests
ben = {"name": "Ben", "admin": False}
mia = {"name": "Mia", "admin": True}
allowed("public", None) == True
allowed("public", ben) == True
allowed("user", None) == False
allowed("admin", None) == False
allowed("user", ben) == True
allowed("admin", ben) == False
allowed("user", mia) == True
allowed("admin", mia) == True
allowed("amdin", mia) == False
```

### Question
Four cases, one after the other. Which one can you decide without knowing the person? And what comes at the very end, when nothing fitted?

### Logic
1. Public first: `True`, whoever it is.
2. Now you need a person. If there is none, the answer is `False` for everything that is left.
3. User: there is a person, so `True`.
4. Admin: the answer stands in the dictionary, `person["admin"]`.
5. The last line is `False`. What nobody has allowed is not allowed.

### Code
```py
def allowed(level, person):
    if level == "public":
        return True
    if person is None:
        return False
    if level == "user":
        return True
    if level == "admin":
        return person["admin"]
    return False
```
The last line is the important one. With `return True` there, one typing mistake in the list of levels would open a page for the whole world, and nobody would notice.

## Before you build
easy | 4 | planning
kind: choice
part: Three decisions first

Which of these have to be answered before the first line of code, because the answer changes what you build? Pick every one that is right.

```choices
+ Do people sign in with the company login or with their own password? | With the company login you build no pages for passwords at all.
+ Who owns the alerts and lists that exist today? | Every old row needs an owner before the new version can start.
+ Will people outside the company see the trading signals? | There can be laws about it. If the answer is no, a whole part of the work falls away.
- Which colours and which logo does the admin page have? | You can change that at any time.
- Are the pages written with a framework or with plain JavaScript? | That changes how the pages are made, not who may see what. You can keep the pages you have.
- How many servers will the site need in five years? | Build it for the next year. The design of this course can grow.
```

### Question
Three of the six change the login, the data, or whether you may do it at all. The others can wait.

### Logic
1. Ask what you would have to throw away if the answer came late.
2. The login, the owner of old rows and the law are expensive to change afterwards.
3. Colours, frameworks and more servers can come later.

### Code
Write the three answers on one page, and show it to everybody who has a say. That is cheaper than the same discussion in week four.

## Company login or own passwords
easy | 3 | login, planning
kind: choice
part: Three decisions first

The alert desk is only for the 30 people of your company. They all have a work account from the company. What is the better choice for the login?

```choices
+ Let them sign in with the work account | You store no passwords, and who leaves the company loses access when the work account is closed.
- Give everybody an account with a password of its own | You would have to build resetting, locking and a second factor yourself, and keep the passwords safe.
- One shared password for the whole company | Then you cannot tell who did what. And who leaves takes the password along.
- No login, because the site only runs in the office network | Then everybody is the same person again, and nobody has data of their own.
```

### Question
Everybody already has an account that the company looks after. What do you gain from it, and what would you have to build without it?

### Logic
1. List what belongs to passwords: login, forgotten passwords, guessing, a second factor, safe storage.
2. With the company login all of this is somebody else's work.
3. Your site still needs a table with its users, because it stores who owns what and who is an admin.

### Code
It is still worth knowing how passwords work. The next modules show both ways, and both end at the same place: the server knows which person a request belongs to.

## Old alerts need an owner
easy | 6 | migration, owner
part: Three decisions first

The decision is made: everything that has no owner belongs to Mia, user 1. In the new version every alert has a `user_id`. In the old ones it is still `None`. Ben has already tried the new version, so one alert is his.

`give_owner` should fill in the missing owners and return how many it has changed. At the moment it gives Mia everything, also Ben's alert.

```py starter
ALERTS = [
    {"alert_id": 55, "symbol": "AAPL", "user_id": None},
    {"alert_id": 56, "symbol": "MSFT", "user_id": 2},
    {"alert_id": 57, "symbol": "GLD", "user_id": None},
]

def give_owner(alerts, user_id):
    changed = 0
    for alert in alerts:
        alert["user_id"] = user_id
        changed = changed + 1
    return changed
```
```py tests
give_owner(ALERTS, 1) == 2
[a["user_id"] for a in ALERTS] == [1, 2, 1]
give_owner(ALERTS, 3) == 0
[a["user_id"] for a in ALERTS] == [1, 2, 1]
```

### Question
Which alerts may be changed, and which must stay as they are? What should happen if somebody runs it a second time?

### Logic
1. Look at each alert: is its `user_id` still `None`?
2. Only then set it and count it. Both lines belong under the `if`.
3. On the second run nothing is `None` any more, so nothing changes. That is what you want from a repair like this.

### Code
```py
ALERTS = [
    {"alert_id": 55, "symbol": "AAPL", "user_id": None},
    {"alert_id": 56, "symbol": "MSFT", "user_id": 2},
    {"alert_id": 57, "symbol": "GLD", "user_id": None},
]

def give_owner(alerts, user_id):
    changed = 0
    for alert in alerts:
        if alert["user_id"] is None:
            alert["user_id"] = user_id
            changed = changed + 1
    return changed
```
In the module about tables you do the same with one `UPDATE` in the database. After that the column is made required, so that no alert without an owner can ever come back.
