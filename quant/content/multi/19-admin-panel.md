---
title: The admin panel
about: Invite people, change roles, choose what is public, and write down who did what
minutes: 25
---

Somebody has to let people in, give them a role and switch them off again. So far that is only possible by typing into the database. In this module you build the part of the site where Mia does it with a few clicks. An admin panel can do more than any other part of your site, so a mistake here costs more than anywhere else. You will meet the four places where it usually goes wrong.

| Word | In plain words |
|---|---|
| admin panel | the pages where an admin manages people and settings |
| invitation | a link by mail, behind it a new user chooses their own password |
| feature | one thing your site can do, such as "show the signals" |
| level | who may use a feature: public, user or admin |
| audit log | a list of who did what and when, and nobody changes it later |

What Mia sees is a page like any other. What counts is the group of addresses behind it:

| Address | What Mia does with it |
|---|---|
| `GET /admin/users` | see all accounts |
| `POST /admin/users` | invite somebody |
| `PUT /admin/users/3/role` | change the role of user 3 |
| `POST /admin/users/3/off` | switch off user 3 |
| `PUT /admin/features/signals` | choose who may see the signals |
| `GET /admin/log` | read who did what |

They all begin with `/admin`. On your site they belong into one router with one check for the whole group, as in the module about roles. In the short examples here, every endpoint asks for `Admin` itself.

## Invite people

Leo is new in the team. The first idea: Mia types in a password for him and tells him. Then two people know it, it stands in a chat for years, and most people never change it.

There is a better way. Mia enters only his name and his address. Leo gets a **link** by mail, and behind it he chooses his own password. You know this link from the module about forgotten passwords. It is long and random, only its hash is stored, it runs out, and it works once.

All examples of this module start with these lines. Three people are signed in, as in the module about roles:

```py given
import hashlib, secrets
from typing import Annotated, Literal
from fastapi import Cookie, Depends, FastAPI, HTTPException
from fastapi.testclient import TestClient
from pydantic import BaseModel

USERS = {
    1: {"id": 1, "name": "Mia", "email": "mia@desk.example", "role": "admin", "active": True},
    2: {"id": 2, "name": "Ben", "email": "ben@desk.example", "role": "user", "active": True},
    3: {"id": 3, "name": "Asha", "email": "asha@desk.example", "role": "user", "active": True},
}
SESSIONS = {"s-mia": 1, "s-ben": 2, "s-asha": 3}

def current_user(session: Annotated[str | None, Cookie()] = None):
    user = USERS.get(SESSIONS.get(session))
    if user is None or not user["active"]:
        raise HTTPException(401, "Please sign in")
    return user

def require_admin(user: Annotated[dict, Depends(current_user)]):
    if user["role"] != "admin":
        raise HTTPException(403, "Only for admins")
    return user

Admin = Annotated[dict, Depends(require_admin)]

def browser_of(name=None):
    return TestClient(app, cookies={"session": "s-" + name} if name else {})
```

```py run
app = FastAPI()
INVITES = {}                       # hash of the token -> user id

class NewUser(BaseModel):
    name: str
    email: str

def send_mail(to, link):
    print("mail to", to, "with", link[:35] + "...")

@app.post("/admin/users", status_code=201)
def invite(new: NewUser, admin: Admin):
    if any(user["email"] == new.email for user in USERS.values()):
        raise HTTPException(409, "This address has an account")
    user_id = max(USERS) + 1
    USERS[user_id] = {"id": user_id, "name": new.name, "email": new.email, "role": "user", "active": True, "password_hash": None}
    token = secrets.token_urlsafe(32)
    INVITES[hashlib.sha256(token.encode()).hexdigest()] = user_id
    send_mail(new.email, "https://desk.example/welcome?token=" + token)
    return {"id": user_id, "role": "user"}

leo = {"name": "Leo", "email": "leo@desk.example"}
print("Ben tries it:", browser_of("ben").post("/admin/users", json=leo).status_code)
print("Mia does it: ", browser_of("mia").post("/admin/users", json=leo).json())
print("Mia again:   ", browser_of("mia").post("/admin/users", json=leo).status_code)
```
```out
Ben tries it: 403
mail to leo@desk.example with https://desk.example/welcome?token=...
Mia does it:  {'id': 4, 'role': 'user'}
Mia again:    409
```

- `any(... for user in ...)` is true if at least one account has this address. In the database, the rule `UNIQUE` on the address makes sure of the same thing.
- The new account gets the role `user`, always. Making somebody an admin is a step of its own, and you will see it in the log as a line of its own.
- `password_hash` is `None` until Leo has chosen a password. Your login has to treat that like a wrong password, or anybody can sign in to accounts that nobody has opened yet.
- The token goes into the mail and nowhere else. It is not in the answer, so Mia cannot choose the password for him.

With a company login there is no password and no link. Mia enters who may come in, and Leo signs in with the account he already has.

## Change a role, switch off an account

Mia wants to hand her role over to Asha and be a normal user again. If she does it in the wrong order, the site has no admin any more. Nobody can open the panel, and nobody can make a new admin, because only an admin could do that. So the server has to refuse this step:

```py run
app = FastAPI()

class NewRole(BaseModel):
    role: Literal["user", "admin"]

def other_admins(user_id):
    return [u["name"] for u in USERS.values() if u["role"] == "admin" and u["active"] and u["id"] != user_id]

@app.put("/admin/users/{user_id}/role")
def change_role(user_id: int, new: NewRole, admin: Admin):
    if user_id not in USERS:
        raise HTTPException(404, "No such user")
    if new.role != "admin" and not other_admins(user_id):
        raise HTTPException(409, "This is the last admin")
    USERS[user_id]["role"] = new.role
    return USERS[user_id]["name"] + " is now " + new.role

mia = browser_of("mia")
print(mia.put("/admin/users/1/role", json={"role": "user"}).json())
print(mia.put("/admin/users/3/role", json={"role": "admin"}).json())
print(mia.put("/admin/users/1/role", json={"role": "user"}).json())
print(mia.put("/admin/users/2/role", json={"role": "admin"}).json())
```
```out
{'detail': 'This is the last admin'}
Asha is now admin
Mia is now user
{'detail': 'Only for admins'}
```

- `Literal["user", "admin"]` allows these two words and nothing else, as in the module about models.
- `other_admins` lists all admins who are switched on, without the person this is about. An empty list means: this is the last one.
- The first line is refused. Then Asha becomes an admin, and now Mia may step back.
- With her fourth click Mia is a normal user, and it is refused at once. She did not have to sign out and in again.

The last point works because `current_user` looks into the table on every request. If you write the role into the session or into a token at login, everybody keeps their old role until the next login.

Switching off an account needs the same check, because the last admin can also be switched off. And you know from the module about tables that this alone is not enough: the sessions of the person have to end as well.

> Before a very big step, such as making somebody an admin, many sites ask for the password once more. Then a computer that somebody left open is not enough.

## Choose what is public

Who may see the signals: everybody, only users, only admins? So far the answer stands in the code, and every change needs a programmer and a restart. Mia should be able to choose it in the panel. For that, the level of every feature moves into a table, and the check looks it up there.

```py run
app = FastAPI()
LEVELS = {"signals": "public", "alerts": "user"}      # on your site a table in the database

def feature(name):
    def check(session: Annotated[str | None, Cookie()] = None):
        level = LEVELS.get(name, "admin")
        if level == "public":
            return
        user = current_user(session)
        if level == "admin" and user["role"] != "admin":
            raise HTTPException(403, "Only for admins")
    return check

@app.get("/signals", dependencies=[Depends(feature("signals"))])
def signals():
    return ["AAPL", "NVDA"]

@app.put("/admin/features/{name}")
def set_level(name: str, level: Literal["public", "user", "admin"], admin: Admin):
    if name not in LEVELS:
        raise HTTPException(404, "This cannot be changed here")
    LEVELS[name] = level

def answers():
    return [browser_of(name).get("/signals").status_code for name in [None, "ben", "mia"]]

print("public", answers())
for level in ["user", "admin"]:
    browser_of("mia").put(f"/admin/features/signals?level={level}")
    print(level, answers())
```
```out
public [200, 200, 200]
user [401, 200, 200]
admin [401, 403, 200]
```

The three numbers are the answers for a stranger, for Ben and for Mia.

- `feature("signals")` makes a check for this feature, the way `require("users")` made one for a permission.
- If the level is `public`, the check is over at once. It must not ask for a login, or strangers would get a 401. That is why `current_user(session)` stands further down and is called like a normal function.
- `LEVELS.get(name, "admin")` is for a feature that is missing in the table. It is only for admins then. Closed unless opened, as always.
- The table is read on every request. So Mia's choice counts from the next click on.
- The panel itself and the log are not in the table, and what is not in it cannot be changed here. Otherwise one wrong click could open them to the whole world.

Before Mia chooses `public`, she should know what it means. Everybody can read it then: competitors, search engines, and programs that copy the page every minute. She can close it again, but she cannot take back what was already read. So look at the answer first. "Breakout for NVDA" may go out. "Breakout for NVDA, followed by Ben and Asha" may not.

## Write down who did what

One morning Ben is an admin, and nobody knows why. Was it Mia? Was it a mistake in the code? Did somebody sit down at her computer? Without a record you will never find out. The **audit log** is this record. Each line says when, who, what, to whom, and what it was before and after.

The change and its line in the log belong together. If one of them can happen without the other, the log is worth little. So put both into one commit, then you get both or nothing:

```py run
import sqlite3
db = sqlite3.connect(":memory:")
db.executescript("""
CREATE TABLE users (user_id INTEGER PRIMARY KEY, name TEXT, role TEXT);
INSERT INTO users VALUES (1, 'Mia', 'admin'), (2, 'Ben', 'user'), (3, 'Asha', 'user');
CREATE TABLE audit_log (log_id INTEGER PRIMARY KEY, at TEXT DEFAULT CURRENT_TIMESTAMP, actor_id INT NOT NULL,
                        action TEXT NOT NULL, target TEXT NOT NULL, old_value TEXT, new_value TEXT);
""")

def role_of(user_id):
    return db.execute("SELECT role FROM users WHERE user_id = ?", (user_id,)).fetchone()[0]

def change_role(actor_id, user_id, role):
    old = role_of(user_id)
    with db:
        db.execute("UPDATE users SET role = ? WHERE user_id = ?", (role, user_id))
        db.execute("INSERT INTO audit_log (actor_id, action, target, old_value, new_value) VALUES (?, ?, ?, ?, ?)",
                   (actor_id, "change_role", f"user:{user_id}", old, role))

change_role(1, 3, "admin")
print(db.execute("SELECT actor_id, action, target, old_value, new_value FROM audit_log").fetchall())

try:
    change_role(None, 2, "admin")             # the code forgot to pass on who it is
except sqlite3.IntegrityError as error:
    print("refused:", error)
print("Ben is still", role_of(2))
```
```out
[(1, 'change_role', 'user:3', 'user', 'admin')]
refused: NOT NULL constraint failed: audit_log.actor_id
Ben is still user
```

- `actor_id` is the person who did it. The number comes from the session, never from the request. `target` says to whom or to what.
- `with db:` holds the two statements together. At the end of the block there is a commit. If something goes wrong inside, everything is rolled back. On your site, `get_db` from the module about who is asking does this for the whole request.
- In the second call the role of Ben was already changed when the log refused its line. The rollback took the change back as well. That is what you want: what cannot be written down does not happen.

Into the log belong invitations, new roles, switching off, the levels of features, a look at the data of somebody else, and logins that failed. **Passwords, tokens and session ids never belong there.** More people read a log than a table with passwords.

And nobody may change the log later, not even your own site. In SQL Server you take that right away from the login your site uses:

```tsql
DENY UPDATE, DELETE ON dbo.audit_log TO alert_desk_site;
```

Now the site can add lines and read them, and nothing more. Somebody who breaks into it cannot remove their traces.

# Practice

## An account for Leo
easy | 3 | invitation, passwords
kind: choice
part: Invite people

Mia creates an account for Leo. How should he get his password?

```choices
+ He chooses it himself, behind a link that works once | Nobody but Leo ever knows it, and the link is worth nothing afterwards.
- Mia makes one up and sends it to him in the team chat | Two people know it, and it can be read in the chat for years.
- Everybody new gets `Welcome123` and has to change it on the first day | Until he does, everybody who knows this rule can sign in as Leo.
- He gets no password, his email address is enough at first | Then everybody who knows his address is Leo.
```

### Question
How many people know the password after each of these ways?

### Logic
1. A password should be known to one person only.
2. Whatever Mia types or sends, she knows as well, and so does the chat.
3. With a link nobody has to send a password at all.

### Code
A link that was never opened should run out after some days. Then Mia sends a new one, and the old one in a forgotten mail is worthless.

## The link is opened
medium | 8 | invitation, tokens
part: Invite people

Leo opens his link, chooses a password, and the page sends both to `POST /welcome`. Complete the endpoint. If there is no such invitation, answer 400. Otherwise store the hash of the password for the right user and make sure that the link does not work a second time. `digest` and `hasher` are given.

```py given
import hashlib
from fastapi import FastAPI, HTTPException
from fastapi.testclient import TestClient
from pydantic import BaseModel, Field
from pwdlib import PasswordHash
from pwdlib.hashers.argon2 import Argon2Hasher

hasher = PasswordHash((Argon2Hasher(time_cost=1, memory_cost=8192, parallelism=1),))    # small numbers, so that this page stays fast

def digest(token):
    return hashlib.sha256(token.encode()).hexdigest()

USERS = {1: {"name": "Mia", "password_hash": "mia-has-one"}, 5: {"name": "Leo", "password_hash": None}}
INVITES = {digest("leos-token"): 5}      # hash of the token -> user id

class Welcome(BaseModel):
    token: str
    password: str = Field(min_length=15)

app = FastAPI()
```
```py starter
@app.post("/welcome")
def welcome(new: Welcome):
    user_id = 1
    return {"name": USERS[user_id]["name"]}
```
```py tests
page = TestClient(app)
long = "rain on a tin roof"
page.post("/welcome", json={"token": "made-up", "password": long}).status_code == 400
page.post("/welcome", json={"token": digest("leos-token"), "password": long}).status_code == 400
page.post("/welcome", json={"token": "leos-token", "password": "short"}).status_code == 422
page.post("/welcome", json={"token": "leos-token", "password": long}).json() == {"name": "Leo"}
(long in str(USERS)) == False
hasher.verify(long, USERS[5]["password_hash"] or hasher.hash("nothing stored")) == True
USERS[1]["password_hash"] == "mia-has-one"
page.post("/welcome", json={"token": "leos-token", "password": "somebody else opens it"}).status_code == 400
hasher.verify(long, USERS[5]["password_hash"] or hasher.hash("nothing stored")) == True
```

### Question
What is the key in `INVITES`, the token or its hash? And which method of a dictionary reads an entry and removes it in one step?

### Logic
1. Hash the token that came in with `digest(new.token)` and look for this hash.
2. `INVITES.pop(key, None)` gives you the user id and removes the entry, so the link is used up.
3. Is it `None`? Then raise the 400.
4. Store `hasher.hash(new.password)` for this user, not the password.

### Code
```py
@app.post("/welcome")
def welcome(new: Welcome):
    user_id = INVITES.pop(digest(new.token), None)
    if user_id is None:
        raise HTTPException(400, "This link does not work any more")
    USERS[user_id]["password_hash"] = hasher.hash(new.password)
    return {"name": USERS[user_id]["name"]}
```
A password that is too short does not use up the link. The model refuses it before your function starts.

## Switch off an account
medium | 8 | sessions, last admin
part: Change a role, switch off an account

Complete `POST /admin/users/{user_id}/off`. A user who does not exist is a 404. The last admin cannot be switched off, that is a 409, and `other_admins` is given for it. Otherwise set `active` to `False` and end **all** sessions of this person.

```py given
from typing import Annotated
from fastapi import Cookie, Depends, FastAPI, HTTPException
from fastapi.testclient import TestClient

USERS = {
    1: {"id": 1, "name": "Mia", "role": "admin", "active": True},
    2: {"id": 2, "name": "Ben", "role": "user", "active": True},
    3: {"id": 3, "name": "Asha", "role": "user", "active": True},
}
SESSIONS = {"s-mia": 1, "s-ben": 2, "s-asha": 3, "s-ben-phone": 2}

def current_user(session: Annotated[str | None, Cookie()] = None):
    user = USERS.get(SESSIONS.get(session))
    if user is None:
        raise HTTPException(401, "Please sign in")
    return user

def require_admin(user: Annotated[dict, Depends(current_user)]):
    if user["role"] != "admin":
        raise HTTPException(403, "Only for admins")
    return user

Admin = Annotated[dict, Depends(require_admin)]

def other_admins(user_id):
    return [u["name"] for u in USERS.values() if u["role"] == "admin" and u["active"] and u["id"] != user_id]

app = FastAPI()
```
```py starter
@app.post("/admin/users/{user_id}/off")
def switch_off(user_id: int, admin: Admin):
    # two checks, then switch off, then end the sessions
    return "done"
```
```py tests
def browser_of(name=None): return TestClient(app, raise_server_exceptions=False, cookies={"session": "s-" + name} if name else {})
browser_of().post("/admin/users/3/off").status_code == 401
browser_of("ben").post("/admin/users/3/off").status_code == 403
browser_of("mia").post("/admin/users/99/off").status_code == 404
browser_of("mia").post("/admin/users/1/off").status_code == 409
[USERS[1]["active"], USERS[3]["active"], len(SESSIONS)] == [True, True, 4]
browser_of("mia").post("/admin/users/2/off").status_code == 200
[USERS[2]["active"], sorted(SESSIONS)] == [False, ["s-asha", "s-mia"]]
USERS[3]["role"] = "admin"
browser_of("mia").post("/admin/users/1/off").status_code == 200
[USERS[1]["active"], sorted(SESSIONS)] == [False, ["s-asha"]]
```

### Question
Ben is signed in on two devices. How do you find all entries of `SESSIONS` that belong to him, and what happens if you remove entries from a dictionary while you walk through it?

### Logic
1. First the checks: not in `USERS` is a 404. An empty `other_admins(user_id)` is a 409, because then nobody else could open the panel. For Ben the list is not empty, Mia is in it. So the same check is right for everybody.
2. Set `USERS[user_id]["active"]` to `False`.
3. Walk through `list(SESSIONS.items())`. The `list` makes a copy, so you may delete from the original in the meantime.
4. If the owner of an entry is this user, delete it.

### Code
```py
@app.post("/admin/users/{user_id}/off")
def switch_off(user_id: int, admin: Admin):
    if user_id not in USERS:
        raise HTTPException(404, "No such user")
    if not other_admins(user_id):
        raise HTTPException(409, "This is the last admin")
    USERS[user_id]["active"] = False
    for session_id, owner in list(SESSIONS.items()):
        if owner == user_id:
            del SESSIONS[session_id]
    return "done"
```
In the database the last step is one line: `DELETE FROM sessions WHERE user_id = ?`.

## When does it count
easy | 4 | roles, sessions
kind: choice
part: Change a role, switch off an account

At login your code writes `{"user_id": 3, "role": "admin"}` into the session. Every check reads the role from there. At 10:00 Mia takes the role of admin away from Asha, who is signed in. Until when can Asha use the admin panel?

```choices
+ Until her session ends, it still says admin | Nobody asks the table again. The session keeps what was true at login.
- Until 10:00, because the table says `user` now | The table is right, but the check does not look there.
- Until the site is restarted | The sessions are in the database. A restart does not change them.
- Until she changes her role herself | She cannot do that. The next login takes the new role from the table.
```

### Question
Where does the check read the role, and who writes to that place at 10:00?

### Logic
1. Mia's click changes the table `users`.
2. The check reads the session, and nobody has changed that.
3. So the old role counts as long as the session lives.

### Code
Two ways out. Keep only the number of the user in the session and read the role on every request. Or end all sessions of a person whenever their role changes. The first one cannot be forgotten.

## Make me an admin
medium | 6 | mass assignment, bugs in AI code
kind: bug
part: Change a role, switch off an account

With `PATCH /me` people change their own name and address. An AI assistant wrote it, with a filter for unknown fields. Then Ben sent `{"role": "admin"}`. Click the line that let him through, then fix it. Only `name` and `email` may be changed, everything else is ignored.

```py given
from typing import Annotated
from fastapi import Cookie, Depends, FastAPI, HTTPException
from fastapi.testclient import TestClient

USERS = {
    1: {"id": 1, "name": "Mia", "email": "mia@desk.example", "role": "admin", "active": True},
    2: {"id": 2, "name": "Ben", "email": "ben@desk.example", "role": "user", "active": True},
}

def current_user(session: Annotated[str | None, Cookie()] = None):
    user = {"s-mia": USERS[1], "s-ben": USERS[2]}.get(session)
    if user is None:
        raise HTTPException(401, "Please sign in")
    return user

app = FastAPI()
```
```py buggy
@app.patch("/me")
def change_me(changes: dict, user: Annotated[dict, Depends(current_user)]):
    known = {}
    for field, value in changes.items():
        if field in user:  #!bug
            known[field] = value
    user.update(known)
    return {"name": user["name"], "email": user["email"]}
```
```py tests
ben = TestClient(app, cookies={"session": "s-ben"})
ben.patch("/me", json={"name": "Benjamin"}).json() == {"name": "Benjamin", "email": "ben@desk.example"}
ben.patch("/me", json={"email": "ben.new@desk.example"}).json() == {"name": "Benjamin", "email": "ben.new@desk.example"}
ben.patch("/me", json={"role": "admin"}).status_code == 200
USERS[2]["role"] == "user"
ben.patch("/me", json={"id": 1, "active": False, "colour": "red"}).status_code == 200
USERS[2] == {"id": 2, "name": "Benjamin", "email": "ben.new@desk.example", "role": "user", "active": True}
TestClient(app).patch("/me", json={"name": "X"}).status_code == 401
```

### Question
The filter keeps every field that is in `user`. Which fields are in there?

### Logic
1. `user` is the whole row, with `id`, `role` and `active`.
2. So `role` is a known field, and the filter lets it pass.
3. A filter must not ask "do I know this field?" but "may this person change it?". So write down the two fields that are allowed.

### Code
```py
@app.patch("/me")
def change_me(changes: dict, user: Annotated[dict, Depends(current_user)]):
    known = {}
    for field, value in changes.items():
        if field in ["name", "email"]:
            known[field] = value
    user.update(known)
    return {"name": user["name"], "email": user["email"]}
```
This hole has a name, **mass assignment**. The cleaner way is a model with exactly these two fields, as in the module about models. Then there is nothing to filter.

## Which answer for whom
easy | 6 | levels, 401, 403
part: Choose what is public

Write `answer_for(name, role)`. It returns the status code for a feature: 200, 401 or 403. `role` is `None` for a stranger, otherwise `"user"` or `"admin"`. A feature that is not in `LEVELS` is only for admins.

```py starter
LEVELS = {"signals": "public", "alerts": "user", "users": "admin"}

def answer_for(name, role):
    level = LEVELS.get(name)
    return 200
```
```py tests
[answer_for("signals", None), answer_for("signals", "user"), answer_for("signals", "admin")] == [200, 200, 200]
[answer_for("alerts", None), answer_for("alerts", "user"), answer_for("alerts", "admin")] == [401, 200, 200]
[answer_for("users", None), answer_for("users", "user"), answer_for("users", "admin")] == [401, 403, 200]
[answer_for("export", None), answer_for("export", "user"), answer_for("export", "admin")] == [401, 403, 200]
```

### Question
In which order do you ask? Is it public, is somebody signed in, is the role enough?

### Logic
1. `LEVELS.get(name, "admin")` gives the level, and `"admin"` if the feature is missing.
2. Public means 200, whoever asks.
3. After that a stranger always gets a 401.
4. Only the level `admin` has one more question: is the role `admin`? If not, 403.
5. Everybody who is left gets a 200.

### Code
```py
LEVELS = {"signals": "public", "alerts": "user", "users": "admin"}

def answer_for(name, role):
    level = LEVELS.get(name, "admin")
    if level == "public":
        return 200
    if role is None:
        return 401
    if level == "admin" and role != "admin":
        return 403
    return 200
```
Such a function without any web server around it is quickly tested for all cases. Keep the decision in one place like this, and let the endpoints only ask it.

## Before it goes public
easy | 4 | public data, planning
kind: choice
part: Choose what is public

Mia wants to set the signals from `user` to `public`. What has to be clear before she clicks? Pick every one that is right.

```choices
+ Is there anything about a person in the answer? | "Followed by Ben and Asha" is nobody's business. Look at the whole JSON, not only at the page.
+ May you show such hints to everybody at all? | Hints to buy or sell can count as investment advice. Your compliance team knows.
+ Can the server cope with many more visitors? | Programs will read the page every few seconds. The module about going live shows a limit.
- Does every visitor have a cookie from your site? | Public means without a login. Strangers have no session.
- Is the address long enough, so that nobody finds it by chance? | Then it is hidden and not public. And hidden is no protection.
- Has every user agreed that signals are stored only once? | They are the same for everybody. This has nothing to do with who may read them.
```

### Question
After the click, strangers and their programs can read it. What could go wrong with that?

### Logic
1. Personal data must not get out with it.
2. Some things you may not show to everybody, even if it works.
3. More readers mean more work for the server.
4. The other three ask about things that do not change with the click.

### Code
Closing it again is one click too. But copies in search engines and on other sites stay. That is why the questions come first.

## Into the log or not
easy | 4 | audit log
kind: match
part: Write down who did what
labels: write it down | leave it out

What belongs into the audit log?

```pairs
Mia made Asha an admin => write it down | With who, whom, and the role before and after.
The password that Leo has chosen => leave it out | "Leo has set a password" is enough. The password itself is stored nowhere.
Mia looked at Ben's alerts, because he asked for help => write it down | It changed nothing, but it was somebody else's data.
The session id of Mia's browser => leave it out | Whoever reads the log could then be Mia.
Five wrong passwords for Ben's account in one minute => write it down | Lines like this are the first sign of an attack. The passwords that were tried stay out.
Ben looked up the price of AAPL => leave it out | It is allowed, it changes nothing, and thousands of such lines hide the important ones.
Since 9:14 the signals are public => write it down | One day somebody will ask who decided that.
```

### Question
Two questions for each line. Will somebody want to know this in half a year? And could a reader do harm with it?

### Logic
1. Changes to people, roles and settings: yes, with before and after.
2. Looking at the data of others: yes.
3. Anything that opens a door, such as passwords, tokens and session ids: never.
4. Daily use: no, that would only make the log long.

### Code
How long you may keep such lines is a question for the person who looks after data protection in your company. Names in a log are personal data too.

## Who was it
easy | 5 | audit log
kind: bug
part: Write down who did what

Mia has switched off Ben. In the log it looks as if Ben had done it himself. Click the wrong line, then fix it.

```py given
from typing import Annotated
from fastapi import Cookie, Depends, FastAPI, HTTPException
from fastapi.testclient import TestClient

USERS = {1: {"id": 1, "name": "Mia", "role": "admin", "active": True}, 2: {"id": 2, "name": "Ben", "role": "user", "active": True}, 3: {"id": 3, "name": "Asha", "role": "admin", "active": True}}
SESSIONS = {"s-mia": 1, "s-ben": 2, "s-asha": 3}
LOG = []

def require_admin(session: Annotated[str | None, Cookie()] = None):
    user = USERS.get(SESSIONS.get(session))
    if user is None:
        raise HTTPException(401, "Please sign in")
    if user["role"] != "admin":
        raise HTTPException(403, "Only for admins")
    return user

Admin = Annotated[dict, Depends(require_admin)]
app = FastAPI()
```
```py buggy
@app.post("/admin/users/{user_id}/off")
def switch_off(user_id: int, admin: Admin):
    user = USERS[user_id]
    user["active"] = False
    LOG.append({
        "actor": user["name"],  #!bug
        "action": "switch_off",
        "target": user["name"],
    })
    return "done"
```
```py tests
TestClient(app, cookies={"session": "s-mia"}).post("/admin/users/2/off").status_code == 200
LOG == [{"actor": "Mia", "action": "switch_off", "target": "Ben"}]
TestClient(app, cookies={"session": "s-asha"}).post("/admin/users/1/off").status_code == 200
LOG[1:] == [{"actor": "Asha", "action": "switch_off", "target": "Mia"}]
USERS[2]["active"] == False
```

### Question
There are two people in this function. Which variable holds the one who clicked?

### Logic
1. `user` is the account that is switched off. That is the target.
2. `admin` comes from the session. That is the person who clicked.
3. The actor has to be the second one.

### Code
```py
@app.post("/admin/users/{user_id}/off")
def switch_off(user_id: int, admin: Admin):
    user = USERS[user_id]
    user["active"] = False
    LOG.append({
        "actor": admin["name"],
        "action": "switch_off",
        "target": user["name"],
    })
    return "done"
```
Nobody notices this mistake until the day the log is needed. So write a test that reads the log, as you do for every other answer. On your site, store the numbers and not the names, because names can change.

## Both or nothing
medium | 8 | transactions, audit log
part: Write down who did what

The levels are in a table now. Complete `set_level`, so that every change also writes a line into `audit_log`: `actor_id`, the action `'set_level'`, the name of the feature as `target`, and the level before and after. If the line cannot be written, the level must not change either.

```py given
import sqlite3
db = sqlite3.connect(":memory:")
db.executescript("""
CREATE TABLE features (name TEXT PRIMARY KEY, level TEXT NOT NULL);
INSERT INTO features VALUES ('signals', 'user'), ('alerts', 'user');
CREATE TABLE audit_log (log_id INTEGER PRIMARY KEY, actor_id INT NOT NULL, action TEXT NOT NULL,
                        target TEXT NOT NULL, old_value TEXT, new_value TEXT);
""")

def level_of(name):
    return db.execute("SELECT level FROM features WHERE name = ?", (name,)).fetchone()[0]
```
```py starter
def set_level(actor_id, name, level):
    db.execute("UPDATE features SET level = ? WHERE name = ?", (level, name))
    db.commit()
```
```py tests
def log(): return db.execute("SELECT actor_id, action, target, old_value, new_value FROM audit_log ORDER BY log_id").fetchall()
def attempt(*args):
    try: set_level(*args)
    except sqlite3.IntegrityError: db.rollback(); return "refused"
    return "done"
attempt(1, "signals", "public") == "done"
level_of("signals") == "public"
log() == [(1, "set_level", "signals", "user", "public")]
attempt(None, "alerts", "public") == "refused"
level_of("alerts") == "user"
attempt(3, "signals", "admin") == "done"
log()[1:] == [(3, "set_level", "signals", "public", "admin")]
```

### Question
When do you have to read the old level, before or after the `UPDATE`? And where does the commit have to stand so that both statements count together?

### Logic
1. Read the old level first with `level_of(name)`. After the `UPDATE` it is gone.
2. Open a block with `with db:`. It commits at the end and rolls back if something goes wrong.
3. Put the `UPDATE` and the `INSERT` into this block.
4. The `db.commit()` in the starter has to go. It would keep the first change before the log has been written.

### Code
```py
def set_level(actor_id, name, level):
    old = level_of(name)
    with db:
        db.execute("UPDATE features SET level = ? WHERE name = ?", (level, name))
        db.execute("INSERT INTO audit_log (actor_id, action, target, old_value, new_value) VALUES (?, 'set_level', ?, ?, ?)",
                   (actor_id, name, old, level))
```
In SQL Server you would write one procedure for this, with both statements in it and one commit after it. Then nobody can call one and forget the other.
