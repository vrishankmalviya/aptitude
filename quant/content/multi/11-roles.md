---
title: Roles
about: Who may do what, checked on the server, closed unless you open it
minutes: 20
---

Your server now knows who is asking. The next question is what this person may do. Ben may set alerts. Only Mia may create new users. After this module you can protect a feature so that only the right people get in, and you can protect a whole group of addresses with one line. The other half, whose alert it is, comes in the next module.

| Word | In plain words |
|---|---|
| role | a name for a group of people with the same rights, such as `user` or `admin` |
| permission | one thing that somebody may do, such as "create users" |
| RBAC | role-based access control: people get roles, and roles get permissions |
| 401 | the answer "I do not know who you are" |
| 403 | the answer "I know you, but you may not do this" |

## Roles and permissions

Write down in one table what each role may do. Everything else asks this table.

```py run
ROLES = {
    "user": {"alerts", "dashboard"},
    "admin": {"alerts", "dashboard", "users"},
}

def may(role, what):
    return what in ROLES.get(role, set())

print("Ben and his alerts:", may("user", "alerts"))
print("Ben and the users: ", may("user", "users"))
print("Mia and the users: ", may("admin", "users"))
print("a typing mistake:  ", may("amdin", "users"))
```
```out
Ben and his alerts: True
Ben and the users:  False
Mia and the users:  True
a typing mistake:   False
```

- `{"alerts", "dashboard"}` is a **set**: a bag of values without an order. `what in bag` asks whether something is in it.
- `ROLES.get(role, set())` looks the role up. If the role is not in the table, you get `set()`, an empty bag.
- So an unknown role may do nothing. That is the important detail: what the table does not know is **not** allowed. A typing mistake then locks somebody out instead of letting them in.

The code that uses this asks for the **permission** (`"users"`), not for the role (`"admin"`). You see why on the day a third role arrives. An analyst should be able to publish signals, but not create users:

```py run
ROLES = {
    "user": {"alerts", "dashboard"},
    "analyst": {"alerts", "dashboard", "signals"},
    "admin": {"alerts", "dashboard", "signals", "users"},
}

def may(role, what):
    return what in ROLES.get(role, set())

print("analyst publishes a signal:", may("analyst", "signals"))
print("analyst creates a user:    ", may("analyst", "users"))
```
```out
analyst publishes a signal: True
analyst creates a user:     False
```

Only the table has changed. If your code said `if role == "admin"` in 14 places instead, you would have to find and change all of them.

Start with two roles, `user` and `admin`. Add more when somebody really needs them.

## 401 or 403

Think of a doorman. If you show no ticket, he sends you to the ticket desk: that is **401**, "please sign in". If your ticket is fine but the door is only for staff, he says no: that is **403**, "you may not". With a 401 it helps to sign in. With a 403 it does not.

The following examples share this set-up. Three people are signed in, and `current_user` finds out who is asking, as in the module about login:

```py given
from typing import Annotated
from fastapi import APIRouter, Cookie, Depends, FastAPI, HTTPException
from fastapi.testclient import TestClient

USERS = {
    1: {"id": 1, "name": "Mia", "role": "admin"},
    2: {"id": 2, "name": "Ben", "role": "user"},
    3: {"id": 3, "name": "Asha", "role": "user"},
}
SESSIONS = {"s-mia": 1, "s-ben": 2, "s-asha": 3}

def current_user(session: Annotated[str | None, Cookie()] = None):
    user = USERS.get(SESSIONS.get(session))
    if user is None:
        raise HTTPException(401, "Please sign in")
    return user

def browser_of(name=None):
    if name is None:
        return TestClient(app)
    return TestClient(app, cookies={"session": "s-" + name})
```

`browser_of("ben")` is Ben's browser with his cookie. `browser_of()` is the browser of a stranger.

Now a door that is only for admins:

```py run
app = FastAPI()

def require_admin(user: Annotated[dict, Depends(current_user)]):
    if user["role"] != "admin":
        raise HTTPException(403, "Only for admins")
    return user

@app.get("/users")
def all_users(admin: Annotated[dict, Depends(require_admin)]):
    return [u["name"] for u in USERS.values()]

for name in [None, "ben", "mia"]:
    answer = browser_of(name).get("/users")
    print(name, answer.status_code, answer.json())
```
```out
None 401 {'detail': 'Please sign in'}
ben 403 {'detail': 'Only for admins'}
mia 200 ['Mia', 'Ben', 'Asha']
```

Read it from the bottom up:

- `all_users` needs `require_admin`. `Depends(...)` tells FastAPI: run this function first and give me its result.
- `require_admin` needs `current_user`. So that one runs before it.
- If nobody is signed in, `current_user` raises the 401, and `require_admin` never starts.
- If somebody is signed in, `require_admin` looks at the role and raises the 403 if it does not fit.

So the two questions are always asked in the right order: who are you, and may you?

With permissions you do not want to write one such function for each of them. You write one function that **makes** them:

```py run
app = FastAPI()
ROLES = {"user": {"alerts"}, "admin": {"alerts", "users", "log"}}

def require(permission):
    def check(user: Annotated[dict, Depends(current_user)]):
        if permission not in ROLES.get(user["role"], set()):
            raise HTTPException(403, "You may not do this")
        return user
    return check

@app.get("/users")
def all_users(user: Annotated[dict, Depends(require("users"))]):
    return len(USERS)

@app.get("/log")
def log(user: Annotated[dict, Depends(require("log"))]):
    return "nothing happened"

for name in ["ben", "mia"]:
    print(name, browser_of(name).get("/users").status_code, browser_of(name).get("/log").status_code)
```
```out
ben 403 403
mia 200 200
```

- `require("users")` runs once, when the program starts. It gives back the inner function `check`.
- `check` remembers the word it was made with. FastAPI runs it on every request.
- The brackets matter: `Depends(require("users"))`, not `Depends(require)`.

## Closed unless opened

An endpoint without a check looks exactly like one with a check. It works, and everybody is happy with it. Only a stranger would notice that it is open, and they will not tell you. So do not rely on remembering.

Put the check on the whole **group**. A router is a group of endpoints that belong together. What you write there counts for all of them:

```py run
app = FastAPI()

def require_admin(user: Annotated[dict, Depends(current_user)]):
    if user["role"] != "admin":
        raise HTTPException(403, "Only for admins")

admin = APIRouter(prefix="/admin", dependencies=[Depends(require_admin)])

@admin.get("/users")
def users():
    return len(USERS)

@admin.get("/sessions")
def sessions():
    return len(SESSIONS)

app.include_router(admin)

for path in ["/admin/users", "/admin/sessions"]:
    print(path, browser_of().get(path).status_code, browser_of("ben").get(path).status_code, browser_of("mia").get(path).status_code)
```
```out
/admin/users 401 403 200
/admin/sessions 401 403 200
```

- `APIRouter(...)` makes an empty group. `prefix="/admin"` is put in front of every address in it.
- `dependencies=[Depends(require_admin)]` runs the check before every endpoint of the group.
- `@admin.get("/users")` adds an endpoint to the group instead of to `app`.
- `app.include_router(admin)` hangs the group into your app. It stands **after** the endpoints, because only what is in the group by then is taken along.

The two functions themselves contain no check, and still nobody but Mia gets in. Whoever adds a third one next year cannot forget it.

> Do the same the other way round for normal pages: one router for everything that needs a login. Then only what stands outside of the groups is public, and that list is short enough to read.

## The page cannot protect anything

It is good to hide the button "Users" from Ben. He cannot use it, so it would only annoy him. But hiding is decoration. The page runs on his computer. He can change it, or send the request without any page.

```py run
app = FastAPI()

@app.get("/me")
def me(user: Annotated[dict, Depends(current_user)]):
    return {"name": user["name"], "show_admin_button": user["role"] == "admin"}

@app.delete("/users/{user_id}")
def switch_off(user_id: int):
    # nobody checked here, "because the button is hidden anyway"
    return USERS.pop(user_id)["name"] + " is gone"

ben = browser_of("ben")
print(ben.get("/me").json())
print(ben.delete("/users/3").json())
```
```out
{'name': 'Ben', 'show_admin_button': False}
Asha is gone
```

Ben saw no button and still removed Asha. The rule: every check that matters happens **on the server**, on **every request**. The page may repeat it to be friendly.

# Practice

## Who may do it
easy | 6 | roles, sets
part: Roles and permissions

Somebody can have more than one role. Write `may(roles, what)`. It gets a list of roles and answers `True` if at least one of them allows it, otherwise `False`. A role that is not in the table allows nothing.

```py starter
ROLES = {
    "user": {"alerts", "dashboard"},
    "analyst": {"signals"},
    "admin": {"alerts", "dashboard", "users", "log"},
}

def may(roles, what):
    for role in roles:
        ...
    return False
```
```py tests
may(["user"], "alerts") == True
may(["user"], "signals") == False
may(["user", "analyst"], "signals") == True
may(["analyst", "user"], "dashboard") == True
may(["user", "analyst"], "users") == False
may([], "alerts") == False
may(["boss"], "alerts") == False
may(["boss", "admin"], "log") == True
```

### Question
Go through the roles one after the other. As soon as one of them allows it, the answer is clear.

### Logic
1. For each role, get its set from `ROLES`. Use `.get(role, set())`, so that an unknown role gives an empty set.
2. Is `what` in the set? Then `return True` at once.
3. If the loop ends without that, no role allows it. The `return False` at the end is already there.

### Code
```py
ROLES = {
    "user": {"alerts", "dashboard"},
    "analyst": {"signals"},
    "admin": {"alerts", "dashboard", "users", "log"},
}

def may(roles, what):
    for role in roles:
        if what in ROLES.get(role, set()):
            return True
    return False
```
With `ROLES[role]` instead of `.get` an unknown role would stop the program with a `KeyError`. The user would see a "500, server error" instead of a clear no.

## Level or permission
medium | 4 | RBAC, design
kind: choice
part: Roles and permissions

In 14 places the code says `if user["role"] == "admin"`. Now an analyst should be allowed to publish signals, but nothing else of the admin things. What is the best change?

```choices
+ Ask for the permission `signals` there, and give it to both roles | The feature says what it needs. Who has it stands in one table.
- Make the analyst an admin and trust them | Then they can also create users and read the log.
- Add `or user["role"] == "analyst"` to the condition in that one place | It works today. With the next role you search all places again, and miss one.
- Write a second endpoint only for analysts | Two endpoints for one thing drift apart.
```

### Question
What does the feature really need to know: the name of a role, or whether somebody may publish?

### Logic
1. A comparison with the name of a role ties the feature to that role.
2. A permission describes the action. Any role can have it.
3. So only the table changes when roles change.

### Code
You do not have to convert all 14 places today. Start with the one that needs it, and do the others when you touch them.

## Sign in or give up
easy | 4 | 401, 403
kind: match
part: 401 or 403
labels: 401 | 403 | 200

`GET /admin/users` is only for admins. What does the server answer?

```pairs
Somebody without a cookie asks => 401 | The server does not know who it is. Signing in may help.
Ben is signed in and asks => 403 | The server knows him, and his role is not enough. Signing in again changes nothing.
Mia is signed in and asks => 200 | She is an admin and gets the list.
Mia asks after her session has ended => 401 | Without a valid session she is a stranger, whatever her role was.
Asha made up a session cookie => 401 | The number is not in the table of sessions, so nobody belongs to it.
Mia lost the role of admin a minute ago, and her session is still valid => 403 | The server knows her, and looks at the role she has now.
```

### Question
Ask two questions for each line. First: does the server know who it is? Only then: may this person do it?

### Logic
1. No valid session means 401, for everybody.
2. A valid session with the wrong role means 403.
3. Both fine means 200.

### Code
The page should react in different ways: with a 401 it goes to the login page, with a 403 it shows a message. If you answer 401 for both, a signed-in user is sent to the login page again and again.

## Write require
medium | 9 | Depends, 401, 403
part: 401 or 403

Complete `require(permission)`. Somebody whose role does not have the permission gets a 403. `ROLES` says what each role may do, and a role that is not in the table may do nothing. The 401 for strangers already comes from `current_user`.

```py given
from typing import Annotated
from fastapi import Cookie, Depends, FastAPI, HTTPException
ROLES = {"user": {"alerts"}, "analyst": {"alerts", "signals"}, "admin": {"alerts", "signals", "users"}}
USERS = {1: {"name": "Mia", "role": "admin"}, 2: {"name": "Ben", "role": "user"}, 3: {"name": "Asha", "role": "analyst"}, 4: {"name": "Noor", "role": "boss"}}

def current_user(session: Annotated[str | None, Cookie()] = None):
    if session is None or int(session) not in USERS:
        raise HTTPException(401, "Please sign in")
    return USERS[int(session)]

app = FastAPI()
```
```py starter
def require(permission):
    def check(user: Annotated[dict, Depends(current_user)]):
        ...   # may this user do it?
        return user
    return check

@app.post("/signals")
def publish(user: Annotated[dict, Depends(require("signals"))]):
    return f"published by {user['name']}"

@app.get("/users")
def users(user: Annotated[dict, Depends(require("users"))]):
    return len(USERS)
```
```py tests
from fastapi.testclient import TestClient
def codes(method, path): return [TestClient(app, cookies={"session": str(i)} if i else {}).request(method, path).status_code for i in (None, 1, 2, 3, 4)]
codes("POST", "/signals") == [401, 200, 403, 200, 403]
codes("GET", "/users") == [401, 200, 403, 403, 403]
TestClient(app, cookies={"session": "3"}).post("/signals").json() == "published by Asha"
```

### Question
Only the line with the dots is missing. At that point you have the user (`user["role"]`) and the word that `require` was called with (`permission`). The tests ask as a stranger, Mia, Ben, Asha and Noor, in this order.

### Logic
1. Look the role up in the table: `ROLES.get(user["role"], set())`.
2. If the permission is **not** in there, `raise HTTPException(403, "...")`.
3. Otherwise nothing has to happen, and the function goes on to `return user`.

### Code
```py
def require(permission):
    def check(user: Annotated[dict, Depends(current_user)]):
        if permission not in ROLES.get(user["role"], set()):
            raise HTTPException(403, "You may not do this")
        return user
    return check

@app.post("/signals")
def publish(user: Annotated[dict, Depends(require("signals"))]):
    return f"published by {user['name']}"

@app.get("/users")
def users(user: Annotated[dict, Depends(require("users"))]):
    return len(USERS)
```
Noor has the role `boss`, which nobody put into the table. She gets a 403 and not an error page. That is what the empty set is for.

## The check that never checks
medium | 7 | Depends, bug
kind: bug
part: 401 or 403

The team found out that every signed-in person can list the accounts, although the code has a `require("admin")`. Click the line that is wrong, then fix it.

```py given
from typing import Annotated
from fastapi import Cookie, Depends, FastAPI, HTTPException
USERS = {1: {"name": "Mia", "role": "admin"}, 2: {"name": "Ben", "role": "user"}}

def current_user(session: Annotated[str | None, Cookie()] = None):
    if session is None or int(session) not in USERS:
        raise HTTPException(401, "Please sign in")
    return USERS[int(session)]

app = FastAPI()
```
```py buggy
def require(role):
    def check(user: Annotated[dict, Depends(current_user)]):
        if user["role"] != role:
            HTTPException(403, "You may not do this")  #!bug
        return user
    return check

@app.get("/users")
def users(user: Annotated[dict, Depends(require("admin"))]):
    return [u["name"] for u in USERS.values()]
```
```py tests
from fastapi.testclient import TestClient
def ask(i=None): return TestClient(app, cookies={"session": str(i)} if i else {}).get("/users")
ask(2).status_code == 403
ask(1).json() == ["Mia", "Ben"]
ask().status_code == 401
```

### Question
Follow the code as Ben. The condition is true for him. What happens then?

### Logic
1. `user["role"] != role` is true, so the line inside runs.
2. It makes an error object and throws it away. Nothing stops.
3. The function goes on to `return user`, and the endpoint runs.
4. One word is missing: `raise`.

### Code
```py
def require(role):
    def check(user: Annotated[dict, Depends(current_user)]):
        if user["role"] != role:
            raise HTTPException(403, "You may not do this")
        return user
    return check

@app.get("/users")
def users(user: Annotated[dict, Depends(require("admin"))]):
    return [u["name"] for u in USERS.values()]
```
Whoever tried this as an admin saw a page that works. The mistake only shows when somebody tries who may **not**. So test every protected address with the wrong person. That is the test that matters.

## Which door is closed
easy | 3 | APIRouter, security
kind: choice
part: Closed unless opened

Somebody adds a page with the log of all changes. Which version is closed for Ben?

```choices
+ `@admin.get("/log")`, on a router with `dependencies=[Depends(require_admin)]` | The router checks before every endpoint of the group. The new one is covered without another line.
- `@app.get("/admin/log")`, because the address begins with `/admin` | An address is only a name. It checks nothing.
- `@app.get("/log")` with the comment `# only for admins` | Python skips comments, and so does everybody who sends a request.
- `@app.get("/log")`, and no page has a link to it | An address can be typed or guessed. "Nobody knows it" is not a check.
```

### Question
In which version does code run that looks at the role?

### Logic
1. Names, comments and missing links do not run.
2. A dependency of the router runs before each endpoint in it.

### Code
The second version is a common trap, also in code written by AI: the address says admin, so it looks protected.

## Protect the whole group
medium | 8 | APIRouter, dependencies
part: Closed unless opened

These admin endpoints are all open. Protect them with **one** change on the router, not on each function. Also move the export into the group, so that its address becomes `/admin/export`. `require_admin` is given.

```py given
from typing import Annotated
from fastapi import APIRouter, Cookie, Depends, FastAPI, HTTPException
USERS = {1: {"name": "Mia", "role": "admin"}, 2: {"name": "Ben", "role": "user"}}

def require_admin(session: Annotated[str | None, Cookie()] = None):
    if session is None or int(session) not in USERS:
        raise HTTPException(401, "Please sign in")
    if USERS[int(session)]["role"] != "admin":
        raise HTTPException(403, "Only for admins")
```
```py starter
app = FastAPI()
admin = APIRouter(prefix="/admin")

@admin.get("/users")
def users():
    return [u["name"] for u in USERS.values()]

@admin.delete("/users/{user_id}")
def switch_off(user_id: int):
    return f"{USERS[user_id]['name']} is switched off"

@app.get("/export")
def export():
    return "everything"

app.include_router(admin)
```
```py tests
from fastapi.testclient import TestClient
def codes(method, path): return [TestClient(app, cookies={"session": str(i)} if i else {}).request(method, path).status_code for i in (None, 2, 1)]
codes("GET", "/admin/users") == [401, 403, 200]
codes("DELETE", "/admin/users/2") == [401, 403, 200]
codes("GET", "/admin/export") == [401, 403, 200]
codes("GET", "/export") == [404, 404, 404]
[d.dependency for d in admin.dependencies] == [require_admin]
```

### Question
A router can carry a list of dependencies. They run for every endpoint of the group. And an endpoint belongs to the group when its label begins with `@admin`. The tests ask as a stranger, Ben and Mia, in this order.

### Logic
1. `APIRouter(prefix="/admin", dependencies=[Depends(require_admin)])`.
2. Change `@app.get("/export")` into `@admin.get("/export")`. The prefix makes `/admin/export` of it.
3. `app.include_router(admin)` stays at the end.

### Code
```py
app = FastAPI()
admin = APIRouter(prefix="/admin", dependencies=[Depends(require_admin)])

@admin.get("/users")
def users():
    return [u["name"] for u in USERS.values()]

@admin.delete("/users/{user_id}")
def switch_off(user_id: int):
    return f"{USERS[user_id]['name']} is switched off"

@admin.get("/export")
def export():
    return "everything"

app.include_router(admin)
```
Exports are the addresses that are forgotten most. They are built quickly for one person who needs a file, and they hold everything.

## Hidden is not protected
easy | 3 | frontend, server checks
kind: choice
part: The page cannot protect anything

The admin area is only shown when `user.role === "admin"` in the JavaScript of the page. The endpoints themselves check nothing. Who can create accounts?

```choices
+ Everybody who can send a request to the server | The JavaScript only decides what is drawn. The endpoint answers anybody.
- Only admins, because the others do not see the form | They do not need the form, only the address.
- Only people who can write JavaScript | Not even that. One line in a terminal is enough.
- Nobody, because the role in the browser may be wrong | Whether it is right or wrong plays no role for the server.
```

### Question
On whose computer does the check run, and what does the server do when the request arrives?

### Logic
1. JavaScript runs in the browser of the user.
2. The server receives a request and does not know whether it came from the form.
3. Without a check of its own, it does what the request says.

### Code
The addresses are no secret. They stand in the JavaScript of the page, and the network tab of the browser shows them.

## Where the check belongs
medium | 4 | frontend, backend
kind: match
part: The page cannot protect anything
labels: page is enough | server must check

Is it enough if the page takes care of this, or must the server check it?

```pairs
Hide the menu entry "Users" for normal users => page is enough | It is about a tidy menu. The data behind it is protected on its own.
Only admins may load the list of users => server must check | It is about data.
Show the price field in red when it is empty => page is enough | That helps with typing. The server checks the value once more when it arrives.
An alert may not have a negative price => server must check | Requests can be sent without the page.
Remember which tab was open last => page is enough | Nobody is harmed if it is wrong.
A user may have at most 50 alerts => server must check | It is a rule, and a rule that only the page knows can be skipped.
```

### Question
For each line ask: what happens if somebody goes around the page?

### Logic
1. If the worst case is an ugly page, the page is enough.
2. If somebody gets data or breaks a rule, the server must check.

### Code
Both together are the normal case: the page checks first, so that people get a quick answer, and the server checks because it is the only one you can trust.
