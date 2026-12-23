---
title: Login and logout
about: From the password to a session, to the user on every request, to the end
minutes: 25
---

Now the pieces come together. A login page takes an email address and a password. If they fit, the server starts a session for **this user** and sends the cookie. From then on every request says who is asking.

Many small sites stop halfway. Their cookie only means "somebody signed in". That is enough for one person. For many it is not, because the server cannot tell Ben from Asha. After this module you can write the whole way: sign in, know the user on every request, sign out.

| Word | In plain words |
|---|---|
| form | the fields of a page that the browser sends together, such as address and password |
| current user | the user this request belongs to |
| dependency | a function that FastAPI runs before your endpoint, to hand over its result |
| idle time | how long no request has come from this browser |

## From password to session

```py given
import secrets
from typing import Annotated
from fastapi import Cookie, Depends, FastAPI, Form, HTTPException, Response
from fastapi.testclient import TestClient
from pwdlib import PasswordHash
from pwdlib.hashers.argon2 import Argon2Hasher

passwords = PasswordHash((Argon2Hasher(time_cost=1, memory_cost=8192, parallelism=1),))  # small settings, so the examples are quick
DUMMY = passwords.hash("nobody")
USERS = {
    1: {"id": 1, "name": "Mia", "email": "mia@desk.example", "active": True, "hash": passwords.hash("mia")},
    2: {"id": 2, "name": "Ben", "email": "ben@desk.example", "active": True, "hash": passwords.hash("ben")},
    3: {"id": 3, "name": "Asha", "email": "asha@desk.example", "active": True, "hash": passwords.hash("asha")},
}

def find(email):
    for user in USERS.values():
        if user["email"] == email.strip().lower():
            return user
    return None
```

The examples use these three users. On your site they are rows in the table `users`. `find` returns the user with this address, or `None`. `DUMMY` is a hash that belongs to nobody, for addresses without a user. To keep it short, everybody has their name as the password. Do not do that.

The first version of the login only checks the password:

```py run
app = FastAPI()

@app.post("/login")
def login(email: Annotated[str, Form()], password: Annotated[str, Form()]):
    user = find(email)
    good = passwords.verify(password, user["hash"] if user else DUMMY)
    if user is None or not user["active"] or not good:
        raise HTTPException(401, "Email or password is wrong")
    return {"name": user["name"]}

browser = TestClient(app)
print(browser.post("/login", data={"email": "ben@desk.example", "password": "guess"}).json())
print(browser.post("/login", data={"email": "ben@desk.example", "password": "ben"}).json())
```
```out
{'detail': 'Email or password is wrong'}
{'name': 'Ben'}
```

- `Annotated[str, Form()]` is a note on the type, as with `Cookie()`. It says: take this value from the **form** that was sent.
- `data={...}` sends a form, as a page with two fields and a button does.
- The three lines in the middle are from the module about passwords: always check one hash, and one message for every failure.
- The password travels in the body of a POST. Never put it into the address, because addresses end up in log files.

But the next request would not know Ben. So the login has to start a session. Three lines are new:

```py run
app = FastAPI()
SESSIONS = {}   # session id -> user id

@app.post("/login")
def login(email: Annotated[str, Form()], password: Annotated[str, Form()], response: Response):
    user = find(email)
    good = passwords.verify(password, user["hash"] if user else DUMMY)
    if user is None or not user["active"] or not good:
        raise HTTPException(401, "Email or password is wrong")
    session_id = secrets.token_urlsafe(32)
    SESSIONS[session_id] = user["id"]
    response.set_cookie("session", session_id, httponly=True, secure=True, samesite="lax")
    return {"name": user["name"]}

ben = TestClient(app, base_url="https://desk.example")
ben.post("/login", data={"email": "ben@desk.example", "password": "ben"})
print("the sessions belong to:", list(SESSIONS.values()))
print("Ben's browser has the id:", ben.cookies["session"] in SESSIONS)
```
```out
the sessions belong to: [2]
Ben's browser has the id: True
```

- `secrets.token_urlsafe(32)` makes a new random session id.
- `SESSIONS[session_id] = user["id"]` stores the **user id**. This is the step from "somebody" to "Ben".
- `response.set_cookie(...)` sends the id to the browser, with the settings that keep it safe.
- `base_url` begins with `https`, because a cookie with `secure` is not sent back over plain HTTP. If your login works but the next request does not know you, look here first.

Always make a **new** id at the login. Never keep one that the browser brought along. Otherwise somebody can put an id into Ben's browser, wait until he signs in, and use the same id. This attack is called session fixation.

## Who is asking

Every endpoint needs to know the user. You write the lookup once, as a function:

```py given
SESSIONS = {"s-ben": 2, "s-gone": 99}   # user 99 was deleted

def current_user(session: Annotated[str | None, Cookie()] = None):
    user = USERS.get(SESSIONS.get(session))
    if user is None or not user["active"]:
        raise HTTPException(401, "Please sign in")
    return user
```

`SESSIONS.get(session)` turns the cookie into a user id, and `USERS.get(...)` turns the id into the user. If one of them finds nothing, the result is `None`, and the answer is 401.

FastAPI can run this function before the endpoint. Then it is called a **dependency**. It is like the ticket check at a theatre: somebody looks at your ticket at the door, and nobody inside has to ask for it again.

```py run
app = FastAPI()

@app.get("/me")
def me(user: Annotated[dict, Depends(current_user)]):
    return {"id": user["id"], "name": user["name"]}

def ask(session):
    answer = TestClient(app, cookies={"session": session}).get("/me")
    print(session, "->", answer.status_code, answer.json())

ask("s-ben")
ask("made-up")
ask("s-gone")
```
```out
s-ben -> 200 {'id': 2, 'name': 'Ben'}
made-up -> 401 {'detail': 'Please sign in'}
s-gone -> 401 {'detail': 'Please sign in'}
```

- `Depends(current_user)` is a note on the type once more. It says: run `current_user` first and give me what it returns. There are no brackets after the name, because FastAPI calls the function, not you.
- So `user` is the dictionary of the person who asks.
- If `current_user` raises the 401, the endpoint never starts. An endpoint with this line cannot forget the check.

Now an endpoint can show only the rows of the person who asks:

```py run
app = FastAPI()
ALERTS = [{"id": 55, "user_id": 1}, {"id": 56, "user_id": 2}, {"id": 57, "user_id": 3}, {"id": 58, "user_id": 2}]

@app.get("/alerts")
def alerts(user: Annotated[dict, Depends(current_user)]):
    return [a["id"] for a in ALERTS if a["user_id"] == user["id"]]

print(TestClient(app, cookies={"session": "s-ben"}).get("/alerts").json())
```
```out
[56, 58]
```

`[a["id"] for a in ALERTS if ...]` builds a list: go through `ALERTS`, keep those for which the condition is true, and take the `id` of each. With a database this is a `WHERE user_id = ...`.

Load the user **on every request**, together with `active`. Then it works at once when Mia switches Ben off: his next click fails, although his cookie is still good.

## Logout means the server forgets

It is tempting to only delete the cookie. Then the browser forgets, but the server does not. Whoever has a copy of the cookie stays signed in. So a logout does two things:

```py run
app = FastAPI()
SESSIONS = {"s-ben": 2, "s-ben-phone": 2, "s-asha": 3}

@app.post("/logout", status_code=204)
def logout(response: Response, session: Annotated[str | None, Cookie()] = None):
    SESSIONS.pop(session, None)
    response.delete_cookie("session")

TestClient(app, cookies={"session": "s-ben"}).post("/logout")
print(SESSIONS)
```
```out
{'s-ben-phone': 2, 's-asha': 3}
```

- `SESSIONS.pop(session, None)` removes the entry, and does not mind if there is none. This line is the logout.
- `response.delete_cookie("session")` asks the browser to throw the cookie away. This is only tidying up.

Ben's phone is still signed in, because it has a session of its own. Sometimes all of them have to end: a laptop was stolen, or there is a new password or a new role.

```py run
SESSIONS = {"s-ben": 2, "s-ben-phone": 2, "s-asha": 3}

def logout_everywhere(user_id):
    mine = [s for s, owner in SESSIONS.items() if owner == user_id]
    for session_id in mine:
        del SESSIONS[session_id]

logout_everywhere(2)
print(SESSIONS)
```
```out
{'s-asha': 3}
```

- `SESSIONS.items()` gives pairs of key and value, here of session id and user id. `mine` becomes the list of the ids that belong to this user.
- `del` removes an entry. The list is made first, because a dictionary must not change while you walk through it.

## Sessions run out

A session that lives forever is a key that lies around forever. So there are two clocks:

- **Idle time**: no request for a while, for example 30 minutes. This protects the laptop that somebody left open.
- **Total time**: since the login, for example 12 hours. After that everybody signs in again. This ends a cookie that was stolen.

Python has two types for this, one for a point in time and one for a length of time:

```py run
from datetime import datetime, timedelta

login = datetime(2026, 1, 12, 9, 0)
now = datetime(2026, 1, 12, 9, 40)
print(now - login)
print(now - login < timedelta(minutes=30))
print(login + timedelta(hours=12))
```
```out
0:40:00
False
2026-01-12 21:00:00
```

- `datetime(2026, 1, 12, 9, 0)` is a point in time, 12 January 2026 at 9:00.
- `timedelta(minutes=30)` is a length of time. If you subtract two points, you get a length. You can compare lengths, and add one to a point.

With that you can write down both clocks:

```py run
from datetime import datetime, timedelta

IDLE = timedelta(minutes=30)
TOTAL = timedelta(hours=12)

def alive(session, now):
    return now - session["last_seen"] < IDLE and now - session["started"] < TOTAL

nine = datetime(2026, 1, 12, 9, 0)
session = {"user_id": 2, "started": nine, "last_seen": nine}
print("9:20, no click since 9:00:", alive(session, nine + timedelta(minutes=20)))
print("9:40, no click since 9:00:", alive(session, nine + timedelta(minutes=40)))

session["last_seen"] = nine + timedelta(hours=11, minutes=55)
print("21:00, last click at 20:55:", alive(session, nine + timedelta(hours=12)))
```
```out
9:20, no click since 9:00: True
9:40, no click since 9:00: False
21:00, last click at 20:55: False
```

The session now remembers two times next to the user id. `started` is the login and never changes. `last_seen` is the last request, and each good request sets it to now.

Both clocks run **on the server**. The `max_age` of the cookie only tells the browser when to throw it away. Somebody who copied the cookie does not care about that.

# Practice

## Order of a login
easy | 4 | login, sessions
kind: order
part: From password to session

Put the steps of a login in the right order.

```steps
Find the user for the email address
Verify the password against the stored hash
Make a new random session id
Store the id together with the user id
Send the id in a cookie
```

### Question
The cookie is the last step. What must exist before it can be sent, and what must be checked before that?

### Logic
1. To verify, you need the stored hash. To get the hash, you need the user.
2. Only after a successful check may anything be created.
3. Store first, then send. Otherwise the browser has an id that the server does not know.

### Code
After step 4 the server can answer the question "whose session is this?". That is what "signed in as Ben" means.

## Somebody is signed in
medium | 9 | sessions, bug
kind: bug
part: From password to session

This login works, but everybody sees the alerts of all people after it. Click the line that throws away **who** signed in. Then fix the code so that `GET /alerts` shows only the alerts of the signed-in user.

```py given
import secrets
from typing import Annotated
from fastapi import Cookie, FastAPI, Form, HTTPException, Response
USERS = {"mia": 1, "ben": 2, "asha": 3}   # name -> user id. The password is the name, to keep this short
ALERTS = [{"id": 55, "user_id": 1}, {"id": 56, "user_id": 2}, {"id": 57, "user_id": 3}, {"id": 58, "user_id": 2}]
SESSIONS = {}
app = FastAPI()
```
```py buggy
@app.post("/login")
def login(name: Annotated[str, Form()], password: Annotated[str, Form()], response: Response):
    if name not in USERS or password != name:
        raise HTTPException(401, "Name or password is wrong")
    session_id = secrets.token_urlsafe(32)
    SESSIONS[session_id] = "signed in"  #!bug
    response.set_cookie("session", session_id, httponly=True)

@app.get("/alerts")
def alerts(session: Annotated[str | None, Cookie()] = None):
    if session not in SESSIONS:
        raise HTTPException(401, "Please sign in")
    return ALERTS
```
```py tests
from fastapi.testclient import TestClient
def signed_in(name): c = TestClient(app); c.post("/login", data={"name": name, "password": name}); return c
def ids(browser): return [a["id"] for a in browser.get("/alerts").json()]
ben, asha, mia = signed_in("ben"), signed_in("asha"), signed_in("mia")
ids(ben) == [56, 58]
ids(asha) == [57]
ids(mia) == [55]
ids(ben) == [56, 58]
TestClient(app).get("/alerts").status_code == 401
TestClient(app).post("/login", data={"name": "ben", "password": "wrong"}).status_code == 401
```

### Question
The session only knows that somebody signed in. The second function needs to know who.

### Logic
1. At the login you know the user id: it is `USERS[name]`. Store it as the value of the session.
2. In `/alerts`, get it back: `user_id = SESSIONS[session]`.
3. Return only the alerts with this `user_id`, with a list that has an `if`, as in the lesson.

### Code
```py
@app.post("/login")
def login(name: Annotated[str, Form()], password: Annotated[str, Form()], response: Response):
    if name not in USERS or password != name:
        raise HTTPException(401, "Name or password is wrong")
    session_id = secrets.token_urlsafe(32)
    SESSIONS[session_id] = USERS[name]
    response.set_cookie("session", session_id, httponly=True)

@app.get("/alerts")
def alerts(session: Annotated[str | None, Cookie()] = None):
    if session not in SESSIONS:
        raise HTTPException(401, "Please sign in")
    user_id = SESSIONS[session]
    return [a for a in ALERTS if a["user_id"] == user_id]
```
This is the smallest step from a site for one to a site for many: one value in the session, one filter in the query.

## Which code, which reaction
easy | 3 | 401, page behaviour
kind: choice
part: Who is asking

Asha's session ran out while she was at lunch. She clicks on "My alerts" and the server answers 401. What should the page do?

```choices
+ Show the login page, then go back to her alerts | 401 means "I do not know who you are". Signing in solves it.
- Show an empty list of alerts | Then she thinks her alerts are gone.
- Show "You are not allowed to see this" | That is the message for 403, when signing in would not help.
- Send the same request again until it works | The answer stays 401 until she signs in.
```

### Question
Which of the two questions could the server not answer: who are you, or are you allowed?

### Logic
1. The session is gone, so the server does not know who is asking. That is 401.
2. She can solve it by signing in.
3. It is friendly to remember the page she wanted.

### Code
Test this once on purpose: sign in, delete the cookie in the developer tools, and click on. Many sites show a blank page then.

## Protect the list
easy | 5 | Depends, current user
part: Who is asking

Everybody can open `GET /watchlist`, even without signing in, and sees the symbols of all people. `current_user` is already there. Use it, so that a stranger gets a 401 and everybody else sees only their own symbols.

```py given
from typing import Annotated
from fastapi import Cookie, Depends, FastAPI, HTTPException
USERS = {1: {"id": 1, "name": "Mia"}, 2: {"id": 2, "name": "Ben"}, 3: {"id": 3, "name": "Asha"}}
SESSIONS = {"s-mia": 1, "s-ben": 2, "s-asha": 3}
WATCHLIST = [{"user_id": 1, "symbol": "AAPL"}, {"user_id": 2, "symbol": "MSFT"}, {"user_id": 3, "symbol": "GLD"}, {"user_id": 2, "symbol": "NVDA"}]
def current_user(session: Annotated[str | None, Cookie()] = None):
    user = USERS.get(SESSIONS.get(session))
    if user is None: raise HTTPException(401, "Please sign in")
    return user
app = FastAPI()
```
```py starter
@app.get("/watchlist")
def watchlist():
    return [row["symbol"] for row in WATCHLIST]
```
```py tests
from fastapi.testclient import TestClient
def ask(session): r = TestClient(app, cookies={"session": session}).get("/watchlist"); return r.json() if r.status_code == 200 else r.status_code
ask("s-ben") == ["MSFT", "NVDA"]
ask("s-asha") == ["GLD"]
ask("s-mia") == ["AAPL"]
ask("made-up") == 401
TestClient(app).get("/watchlist").status_code == 401
```

### Question
The endpoint has no parameter at the moment. Which one tells FastAPI to find the user first?

### Logic
1. Add the parameter `user: Annotated[dict, Depends(current_user)]`. With it strangers already get their 401.
2. `user["id"]` is the id of the person who asks.
3. Add an `if` to the list, so that only rows with this `user_id` stay.

### Code
```py
@app.get("/watchlist")
def watchlist(user: Annotated[dict, Depends(current_user)]):
    return [row["symbol"] for row in WATCHLIST if row["user_id"] == user["id"]]
```
Both halves are needed. The parameter alone keeps strangers out, but Ben would still see Asha's symbols.

## The user on every request
medium | 9 | Depends, current user
part: Who is asking

Now write `current_user` yourself. It reads the cookie `session`, looks up the session and then the user, and returns the dictionary of the user. In all other cases it raises a 401: no cookie, an unknown session, a user who no longer exists, or a user with `active` set to `False`.

```py given
from typing import Annotated
from fastapi import Cookie, Depends, FastAPI, HTTPException
USERS = {1: {"id": 1, "name": "Mia", "active": True}, 2: {"id": 2, "name": "Ben", "active": True}, 4: {"id": 4, "name": "Noor", "active": False}}
SESSIONS = {"s-mia": 1, "s-ben": 2, "s-noor": 4, "s-gone": 77}
```
```py starter
app = FastAPI()

def current_user():
    return USERS[1]

@app.get("/me")
def me(user: Annotated[dict, Depends(current_user)]):
    return user["name"]
```
```py tests
from fastapi.testclient import TestClient
def ask(session): r = TestClient(app, cookies={"session": session}).get("/me"); return r.json() if r.status_code == 200 else r.status_code
ask("s-ben") == "Ben"
ask("s-mia") == "Mia"
ask("made-up") == 401  # an unknown session
ask("s-gone") == 401  # the user no longer exists
ask("s-noor") == 401  # switched off
TestClient(app).get("/me").status_code == 401  # no cookie
USERS[2]["active"] = False
ask("s-ben") == 401  # Mia has switched Ben off a moment ago
```

### Question
At the moment everybody is Mia. Two lookups replace that: from the cookie to the user id, from the id to the user. Each can find nothing.

### Logic
1. The parameter `session: Annotated[str | None, Cookie()] = None` receives the cookie. The name of the parameter is the name of the cookie.
2. `SESSIONS.get(session)` gives the user id or `None`. `USERS.get(...)` around it gives the user or `None`.
3. One `if` covers all bad cases: there is no user, or `user["active"]` is `False`. Then `raise HTTPException(401, "Please sign in")`.
4. At the end return the user.

### Code
```py
app = FastAPI()

def current_user(session: Annotated[str | None, Cookie()] = None):
    user = USERS.get(SESSIONS.get(session))
    if user is None or not user["active"]:
        raise HTTPException(401, "Please sign in")
    return user

@app.get("/me")
def me(user: Annotated[dict, Depends(current_user)]):
    return user["name"]
```
Do not store `active` in the session. Then the server would only see an old copy, and Ben would stay in after he was switched off.

## The copied cookie
easy | 4 | logout, stolen session
kind: choice
part: Logout means the server forgets

The logout of a site is one line: `response.delete_cookie("session")`. On Monday somebody copied Asha's cookie from a shared computer. On Tuesday she notices and clicks "Log out". What about the copy?

```choices
+ It still works, the server never ended the session | Only her own browser threw the cookie away. The entry in the session table is still there.
- It stops working, the cookie was deleted | The deletion is a request to her browser. Nobody asks the copy.
- It stops working when she closes the browser | Her browser has nothing to do with the copy.
- It never worked, cookies are tied to one computer | They are not. Whoever sends the text is Asha.
```

### Question
Where does the server look when a cookie arrives, and did anything change there?

### Logic
1. Being signed in means: the id is in the session table.
2. `delete_cookie` only sends a header that asks this one browser to forget.
3. The table still has the row, so the copy is still good.

### Code
You can check any site for this. Copy the cookie, log out, put the cookie back in with the developer tools, and load the page.

## End every session
medium | 9 | logout, sessions
part: Logout means the server forgets

Complete three functions of the session store:

- `logout(session_id)` ends one session. An unknown id is no error.
- `logout_everywhere(user_id)` ends all sessions of this user and returns how many there were.
- `password_changed(user_id, session_id)` is called when a user has changed their password in this session. It ends all **other** sessions of the user.

```py starter
SESSIONS = {}   # session id -> user id

def logout(session_id):
    ...

def logout_everywhere(user_id):
    mine = []
    return len(mine)

def password_changed(user_id, session_id):
    ...
```
```py tests
SESSIONS.update({"a": 2, "b": 2, "c": 3, "d": 2, "e": 1})
once = logout("a")
SESSIONS == {"b": 2, "c": 3, "d": 2, "e": 1}
twice = logout("a")
changed = password_changed(2, "d")
SESSIONS == {"c": 3, "d": 2, "e": 1}
logout_everywhere(3) == 1
logout_everywhere(3) == 0
SESSIONS == {"d": 2, "e": 1}
SESSIONS.update({"f": 1, "g": 1})
logout_everywhere(1) == 3
SESSIONS == {"d": 2}
```

### Question
One dictionary, three ways to remove entries: by the id, by the user, by the user with one exception.

### Logic
1. `logout`: `.pop(key, None)` removes one entry and does not mind if there is none.
2. `logout_everywhere`: first make the list `mine` of all ids whose owner is this user. Then delete each of them in a loop.
3. `password_changed`: the same list, with one more condition: `and s != session_id`.

### Code
```py
SESSIONS = {}   # session id -> user id

def logout(session_id):
    SESSIONS.pop(session_id, None)

def logout_everywhere(user_id):
    mine = [s for s, owner in SESSIONS.items() if owner == user_id]
    for s in mine:
        del SESSIONS[s]
    return len(mine)

def password_changed(user_id, session_id):
    others = [s for s, owner in SESSIONS.items() if owner == user_id and s != session_id]
    for s in others:
        del SESSIONS[s]
```
With a table each of these is one `DELETE` with a `WHERE`.

## Which clock ends it
easy | 4 | timeouts
kind: match
part: Sessions run out
labels: still signed in | idle time is over | total time is over

Asha signed in at 9:00. The limits are 30 minutes without a request and 12 hours in total. What happens when she clicks?

```pairs
She clicks at 9:50, the last request was at 9:45 => still signed in | 5 minutes idle, 50 minutes in total.
She clicks at 13:00, the last request was at 12:10 => idle time is over | 50 minutes without a request.
She clicks at 21:05, the last request was at 21:00 => total time is over | More than 12 hours since the login. Clicking all day does not help.
She clicks at 20:50, the last request was at 20:30 => still signed in | 20 minutes idle, 11 hours and 50 minutes in total.
She clicks at 9:35, the last request was the login => idle time is over | 35 minutes without a request.
```

### Question
For each line work out two lengths: since the last request, and since 9:00.

### Logic
1. Since the last request: 30 minutes or more, then the idle time is over.
2. Since the login: 12 hours or more, so from 21:00 on, then the total time is over.
3. Otherwise she is still signed in.

### Code
The right limits depend on your site. A bank takes minutes, a site for reading news takes weeks.

## Two clocks
medium | 9 | timeouts, sessions
part: Sessions run out

Complete `user_of(session_id, now)`. A session ends 30 minutes after the last request and 12 hours after its start. Exactly at the limit it is over.

- If the session has run out, remove it and return `None`.
- If it is still good, set its `last_seen` to `now` and return the user id.

```py starter
from datetime import datetime, timedelta

SESSIONS = {}   # session id -> {"user_id", "started", "last_seen"}
IDLE = timedelta(minutes=30)
TOTAL = timedelta(hours=12)

def user_of(session_id, now):
    entry = SESSIONS.get(session_id)
    if entry is None:
        return None
    # has it run out?
    # if not, remember this request
    return entry["user_id"]
```
```py tests
def at(hour, minute): return datetime(2026, 1, 12, hour, minute)
SESSIONS["a"] = {"user_id": 2, "started": at(9, 0), "last_seen": at(9, 0)}
user_of("a", at(9, 20)) == 2
user_of("a", at(9, 49)) == 2
user_of("a", at(10, 19)) == None
("a" in SESSIONS) == False
SESSIONS["b"] = {"user_id": 3, "started": at(9, 0), "last_seen": at(20, 50)}
user_of("b", at(20, 59)) == 3
user_of("b", at(21, 0)) == None
SESSIONS == {}
user_of("nope", at(9, 0)) == None
user_of(None, at(9, 0)) == None
```

### Question
There are two limits, counted from different moments: the last request, and the login.

### Logic
1. `now - entry["last_seen"]` is the time since the last request, `now - entry["started"]` the time since the login.
2. "Exactly at the limit it is over" means `>=`. If the first is `>= IDLE` **or** the second is `>= TOTAL`, the session has run out.
3. Then delete it with `del SESSIONS[session_id]` and return `None`.
4. Otherwise set `entry["last_seen"] = now`. Leave `started` alone, or the session would live forever.

### Code
```py
from datetime import datetime, timedelta

SESSIONS = {}   # session id -> {"user_id", "started", "last_seen"}
IDLE = timedelta(minutes=30)
TOTAL = timedelta(hours=12)

def user_of(session_id, now):
    entry = SESSIONS.get(session_id)
    if entry is None:
        return None
    if now - entry["last_seen"] >= IDLE or now - entry["started"] >= TOTAL:
        del SESSIONS[session_id]
        return None
    entry["last_seen"] = now
    return entry["user_id"]
```
`now` comes in as a parameter, so the tests do not have to wait 30 minutes. With a table, writing `last_seen` once a minute is enough.

## The page that keeps itself awake
medium | 4 | idle timeout, polling
kind: choice
part: Sessions run out

The dashboard asks for new signals every 10 seconds, all by itself. The idle limit is 30 minutes. Asha leaves her desk with the page open. What happens to her session?

```choices
+ It never becomes idle, because the page keeps asking | Each of these requests counts as activity. Only the total time ends the session.
- It ends after 30 minutes, because she did not click | The server sees requests, not clicks.
- It ends after 10 seconds | The next request always comes in time.
- It ends when the screen goes dark | The page may go on working, and the server knows nothing about the screen.
```

### Question
What counts as "last seen" for the server?

### Logic
1. The server only sees that a request arrived.
2. The page sends one every 10 seconds, with or without a person.
3. So the idle clock starts again each time.

### Code
Do not move `last_seen` for requests that the page sends by itself. Give them an address of their own, such as `/live`, and leave the update out there.
