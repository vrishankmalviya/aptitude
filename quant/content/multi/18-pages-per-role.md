---
title: What each person sees
about: A menu that fits the person, the way to the login and back, and a dashboard of their own
minutes: 20
---

The server now knows who is asking and what they may do. In this module the page catches up. Ben gets a menu without the admin things, somebody whose session has ended comes to the login and back again, and everybody has their own dashboard. You will also see why none of this protects anything, and what does.

| Word | In plain words |
|---|---|
| redirect | an answer that says "go to this other address" |
| open redirect | a redirect whose target a stranger can choose |
| `localStorage` | a small store in the browser, on this one computer only |
| default | the value that counts as long as nobody has chosen one |

## A menu that fits

When a page opens, it knows nothing about the person in front of it. So its first question to the server is: who am I, and what should I show? The address for this is often called `/me`.

All examples of this module start with these lines. Ben and Mia are signed in, as in the modules before:

```py given
from typing import Annotated, Literal
from urllib.parse import quote
from fastapi import Cookie, Depends, FastAPI, HTTPException, Request
from fastapi.responses import HTMLResponse
from fastapi.testclient import TestClient
from pydantic import BaseModel

USERS = {1: {"id": 1, "name": "Mia", "role": "admin"}, 2: {"id": 2, "name": "Ben", "role": "user"}}
SESSIONS = {"s-mia": 1, "s-ben": 2}

def current_user(session: Annotated[str | None, Cookie()] = None):
    user = USERS.get(SESSIONS.get(session))
    if user is None:
        raise HTTPException(401, "Please sign in")
    return user

User = Annotated[dict, Depends(current_user)]

def browser_of(name=None):
    return TestClient(app, follow_redirects=False, cookies={"session": "s-" + name} if name else {})
```

```py run
app = FastAPI()
MENU = [
    {"title": "Signals", "address": "/signals", "level": "user"},
    {"title": "My alerts", "address": "/alerts", "level": "user"},
    {"title": "Users", "address": "/admin/users", "level": "admin"},
]

@app.get("/me")
def me(user: User):
    menu = [m for m in MENU if m["level"] == "user" or user["role"] == "admin"]
    return {"name": user["name"], "menu": menu}

for name in ["ben", "mia"]:
    answer = browser_of(name).get("/me").json()
    print(answer["name"], [m["title"] for m in answer["menu"]])
```
```out
Ben ['Signals', 'My alerts']
Mia ['Signals', 'My alerts', 'Users']
```

- `MENU` holds every entry with its level. A new page is one new line.
- The list in `me` keeps an entry if it is for all users, or if the person is an admin.
- The page gets a finished menu. It does not have to know any roles.

In the page a few lines are enough. They are only shown here:

```js
const me = await (await fetch("/me")).json();
for (const entry of me.menu) {
  const link = document.createElement("a");
  link.href = entry.address;
  link.textContent = entry.title;
  menu.append(link);
}
```

AI tools often write it the other way round: the page gets the role and decides with many `if (role === "admin")`. Then the rules stand in two places, in the page and on the server, and one day they differ.

**The menu protects nothing.** Ben can type `/admin/users` into his browser at any time. What stops him is the check behind that address. The menu only makes sure that he does not walk into closed doors.

## To the login and back

Your site has two kinds of addresses. One kind delivers **data**, and the code of the page asks for it. The other kind delivers a **page**, and a person opens it. For a stranger they need different answers:

| Address | Who asks | Answer for a stranger |
|---|---|---|
| data, such as `/api/alerts` | the code of the page | 401, the code can react to it |
| a page, such as `/alerts` | a person | 303, the browser goes to the login |

Somebody who opens a page and gets the bare text `{"detail": "Please sign in"}` does not know what to do. So the check for pages sends them to the login. It also notes where they wanted to go:

```py run
app = FastAPI()

def page_user(request: Request, session: Annotated[str | None, Cookie()] = None):
    user = USERS.get(SESSIONS.get(session))
    if user is None:
        raise HTTPException(303, headers={"Location": "/login?next=" + quote(request.url.path)})
    return user

@app.get("/alerts", response_class=HTMLResponse)
def alerts_page(user: Annotated[dict, Depends(page_user)]):
    return "<h1>Your alerts</h1>"

for name in [None, "ben"]:
    answer = browser_of(name).get("/alerts")
    print(name, answer.status_code, answer.headers.get("location"), answer.text[:30])
```
```out
None 303 /login?next=/alerts {"detail":"See Other"}
ben 200 None <h1>Your alerts</h1>
```

- 303 means "go on over there", and the header `Location` says where. The browser follows it by itself.
- `request.url.path` is the address that was opened, here `/alerts`. `quote` rewrites characters that have a special meaning in an address.
- For Ben nothing changes. `response_class=HTMLResponse` says that this answer is a page and not JSON.

After the login your server reads `next` and sends the person there. This is friendly, and it has a trap. The address stands in the link, and a stranger can write such a link too:

```text
https://desk.example/login?next=https://desk-example.example/login
```

Ben sees the real address of your site, clicks, and signs in at the real login. Then your own server sends him to a copy of your page, which says "wrong password, please try again". This hole is called an **open redirect**. The cure is a list of your own pages:

```py run
PAGES = ["/", "/alerts", "/signals", "/dashboard"]

def where_to(wish):
    return wish if wish in PAGES else "/"

for wish in ["/alerts", "https://desk-example.example/login", "//desk-example.example"]:
    print(wish, "->", where_to(wish))
```
```out
/alerts -> /alerts
https://desk-example.example/login -> /
//desk-example.example -> /
```

What is not on the list leads to the start page. The third line shows why a check such as "does it begin with a slash?" is not enough. Two slashes at the beginning mean another website.

## When the answer is no

The page is open, and Asha comes back from lunch. Her session has ended. She clicks on "Save", and the server answers 401. What does she see? Often nothing at all, or an empty list, and then she thinks that her alerts are gone.

So let all requests of the page go through one function that knows the answers:

```js
async function api(address, options) {
  const answer = await fetch(address, options);
  if (answer.status === 401) {
    location.href = "/login?next=" + encodeURIComponent(location.pathname);
    throw new Error("signed out");
  }
  if (answer.status === 403) {
    say("You may not do this. Please ask an admin.");
    throw new Error("not allowed");
  }
  return answer;
}
```

- `fetch` sends the request. It does not complain about a 401 or a 403, you have to look at the status yourself.
- After a **401** the page goes to the login, and `next` brings her back.
- After a **403** it stays where it is and says so. Signing in again would not help.
- `throw` stops the function that wanted the data. Otherwise it would go on and draw an empty list.

The two must not be mixed up. If your server answers 401 where it means 403, Ben is sent to the login, signs in, comes back, gets the next 401 and is sent to the login again.

One more case comes with many users: two people at one computer. Ben logs out, and Asha sits down. Everything that the page still remembers is Ben's. So load the login page anew after the logout with `location.href = "/login"`, because that empties the memory of the page. And `Cache-Control: no-store`, which you know from the module about requests, makes sure that the button "back" does not bring up his alerts.

## A dashboard for each person

Ben wants a dark page with the signals on top. Mia wants a light one with her alerts. These settings belong to a person, so they are stored on the server with the number of the user:

```py run
app = FastAPI()
DASHBOARDS = {}                    # user id -> settings, on your site a table

class Dashboard(BaseModel):
    theme: Literal["light", "dark"] = "light"
    boxes: list[Literal["signals", "alerts", "watchlist"]] = ["alerts", "signals"]

@app.get("/dashboard")
def show(user: User) -> Dashboard:
    return DASHBOARDS.get(user["id"], Dashboard())

@app.put("/dashboard")
def save(new: Dashboard, user: User):
    DASHBOARDS[user["id"]] = new

ben, mia = browser_of("ben"), browser_of("mia")
print("Ben, new:", ben.get("/dashboard").json())
ben.put("/dashboard", json={"theme": "dark", "boxes": ["signals"]})
print("Ben:     ", ben.get("/dashboard").json())
print("Mia:     ", mia.get("/dashboard").json())
print("nonsense:", ben.put("/dashboard", json={"theme": "pink"}).status_code)
```
```out
Ben, new: {'theme': 'light', 'boxes': ['alerts', 'signals']}
Ben:      {'theme': 'dark', 'boxes': ['signals']}
Mia:      {'theme': 'light', 'boxes': ['alerts', 'signals']}
nonsense: 422
```

- `Dashboard()` without values is the default. Somebody new gets it without a row in the table.
- Neither address contains a number. Whose dashboard it is comes from the session, so nobody can open the one of somebody else.
- The model allows only words that your page knows. A wrong word would come back with every visit and could break the page each time.

The browser has a store of its own, `localStorage`, and AI tools like to use it for settings. It needs no server. But it belongs to **the browser on this computer**, not to the person. On his phone Ben would start from zero, and at a shared computer Asha would get his settings. Use it for small things that may get lost, such as "this menu is folded in". Never put anything secret or personal in there, because it stays after the logout.

> How to store such settings in SQL Server, and what to do when somebody changes them on two devices, is in the module about procedures and shared data.

# Practice

## The menu from the server
easy | 5 | roles, lists
part: A menu that fits

Write `menu_for(role)`. It returns the titles of the entries this person should see, in the order of `MENU`. `role` is `None` for a stranger, `"user"` or `"admin"`. Strangers see what is `public`, users see `public` and `user`, admins see everything.

```py starter
MENU = [("Home", "public"), ("Signals", "user"), ("My alerts", "user"), ("Users", "admin"), ("Help", "public"), ("Log", "admin")]
SEES = {None: ["public"], "user": ["public", "user"], "admin": ["public", "user", "admin"]}

def menu_for(role):
    return [title for title, level in MENU]
```
```py tests
menu_for(None) == ["Home", "Help"]
menu_for("user") == ["Home", "Signals", "My alerts", "Help"]
menu_for("admin") == ["Home", "Signals", "My alerts", "Users", "Help", "Log"]
menu_for("boss") == []
```

### Question
`SEES` says which levels a role sees. How do you keep only the entries whose level is in that list?

### Logic
1. Get the levels of this role with `SEES.get(role, [])`. An unknown role gets an empty list.
2. Add a condition to the list in the starter: keep the title if its level is one of them.

### Code
```py
MENU = [("Home", "public"), ("Signals", "user"), ("My alerts", "user"), ("Users", "admin"), ("Help", "public"), ("Log", "admin")]
SEES = {None: ["public"], "user": ["public", "user"], "admin": ["public", "user", "admin"]}

def menu_for(role):
    levels = SEES.get(role, [])
    return [title for title, level in MENU if level in levels]
```
The check behind each address should ask the same table. Then the menu and the locked doors always fit together.

## Decoration or protection
easy | 4 | frontend, security
kind: match
part: A menu that fits
labels: decoration | protection

Which of these really stops Ben, and which only makes the page nicer?

```pairs
The entry "Users" is missing in Ben's menu => decoration | He can type the address himself.
`GET /admin/users` answers Ben with a 403 => protection | It happens on the server, whatever his page looks like.
The field for the price accepts only digits => decoration | A request can be sent without this field.
The model refuses a price below 0 with a 422 => protection | Every request has to pass it.
The page hides the button "Delete" for alerts of others => decoration | It helps him not to click in vain, and nothing more.
The query has `user_id = ?` with the number from the session => protection | Rows of others are never found.
```

### Question
Imagine that Ben sends the request with a small program, without your page. What is still there?

### Logic
1. Everything that happens in the page is gone then.
2. Everything that happens on the server is still there.

### Code
You want both. The page without protection is dangerous, and protection without a good page is annoying.

## A door for pages
medium | 7 | redirect, Depends
part: To the login and back

Complete `page_user`. Whoever is signed in is returned as before. A stranger is sent to the login with status 303, and the header `Location` is `/login?next=` with the address they wanted, rewritten by `quote`.

```py given
from typing import Annotated
from urllib.parse import quote
from fastapi import Cookie, Depends, FastAPI, HTTPException, Request
from fastapi.testclient import TestClient

USERS = {1: {"id": 1, "name": "Mia"}, 2: {"id": 2, "name": "Ben"}}
SESSIONS = {"s-mia": 1, "s-ben": 2}
app = FastAPI()
```
```py starter
def page_user(request: Request, session: Annotated[str | None, Cookie()] = None):
    user = USERS.get(SESSIONS.get(session))
    return user or {"name": "a stranger"}

@app.get("/alerts")
def alerts(user: Annotated[dict, Depends(page_user)]):
    return "Alerts of " + user["name"]

@app.get("/lists/{title}")
def one_list(title: str, user: Annotated[dict, Depends(page_user)]):
    return title + " of " + user["name"]
```
```py tests
def browser_of(name=None): return TestClient(app, follow_redirects=False, cookies={"session": "s-" + name} if name else {})
browser_of("ben").get("/alerts").json() == "Alerts of Ben"
browser_of("mia").get("/lists/tech").json() == "tech of Mia"
browser_of().get("/alerts").status_code == 303
browser_of().get("/alerts").headers.get("location") == "/login?next=/alerts"
browser_of().get("/lists/my%20list").headers.get("location") == "/login?next=/lists/my%20list"
browser_of("nobody").get("/alerts").status_code == 303
```

### Question
How does a dependency stop a request, and how can this answer carry a header?

### Logic
1. If `user` is `None`, raise an `HTTPException` with 303.
2. Give it `headers={"Location": ...}`.
3. The address that was opened is `request.url.path`. Put it through `quote`.
4. Otherwise return the user.

### Code
```py
def page_user(request: Request, session: Annotated[str | None, Cookie()] = None):
    user = USERS.get(SESSIONS.get(session))
    if user is None:
        raise HTTPException(303, headers={"Location": "/login?next=" + quote(request.url.path)})
    return user

@app.get("/alerts")
def alerts(user: Annotated[dict, Depends(page_user)]):
    return "Alerts of " + user["name"]

@app.get("/lists/{title}")
def one_list(title: str, user: Annotated[dict, Depends(page_user)]):
    return title + " of " + user["name"]
```
Use this only for pages. For data keep the 401, or the code of the page gets the HTML of the login where it expects a list of alerts.

## The helpful link
medium | 6 | open redirect, bugs in AI code
kind: bug
part: To the login and back

After the login everybody should land where they wanted to go. An AI assistant wrote this. It works, but a stranger can use it to send Ben to a false page. Click the line, then fix it. Only addresses in `PAGES` are allowed, everything else leads to `/`.

```py given
from fastapi import FastAPI, HTTPException
from fastapi.responses import RedirectResponse
from fastapi.testclient import TestClient

PAGES = ["/", "/alerts", "/signals", "/dashboard"]
PASSWORDS = {"ben": "rain on a tin roof"}       # short for this example, you store hashes
app = FastAPI()
```
```py buggy
@app.post("/login")
def login(name: str, password: str, next: str = "/"):
    if PASSWORDS.get(name) != password:
        raise HTTPException(401, "Name or password is wrong")
    target = next  #!bug
    answer = RedirectResponse(target, status_code=303)
    answer.set_cookie("session", "s-" + name, httponly=True, samesite="lax")
    return answer
```
```py tests
def login_to(**more): return TestClient(app, follow_redirects=False).post("/login", params={"name": "ben", "password": "rain on a tin roof"} | more)
login_to(next="/alerts").headers.get("location") == "/alerts"
login_to().headers.get("location") == "/"
login_to(next="https://other.example/login").headers.get("location") == "/"
login_to(next="//other.example/login").headers.get("location") == "/"
login_to(next="/unknown").headers.get("location") == "/"
login_to(next="/alerts").cookies.get("session") == "s-ben"
login_to(password="wrong", next="/alerts").status_code == 401
```

### Question
Who writes the value of `next`? And what may stand in it?

### Logic
1. `next` comes from the address, so anybody can write a link with any value.
2. Compare it with your own list before you use it.
3. If it is not in `PAGES`, take `/`.

### Code
```py
@app.post("/login")
def login(name: str, password: str, next: str = "/"):
    if PASSWORDS.get(name) != password:
        raise HTTPException(401, "Name or password is wrong")
    target = next if next in PAGES else "/"
    answer = RedirectResponse(target, status_code=303)
    answer.set_cookie("session", "s-" + name, httponly=True, samesite="lax")
    return answer
```
Look for this wherever a site sends people on: after the login, after the logout, after a form.

## What the page does next
easy | 4 | 401, 403, 500
part: When the answer is no

Write the heart of the function `api` as a Python function. `reaction(status)` returns `"login"` for a 401, `"message"` for a 403, `"try again"` for every status from 500 on, and `"show"` for all others.

```py starter
def reaction(status):
    if status == 401 or status == 403:
        return "login"
    return "show"
```
```py tests
[reaction(200), reaction(201)] == ["show", "show"]
reaction(401) == "login"
reaction(403) == "message"
[reaction(500), reaction(503)] == ["try again", "try again"]
reaction(404) == "show"
```

### Question
Which of the four cases does the starter mix up, and which one is missing?

### Logic
1. 401 and 403 need a branch each.
2. For the group from 500 on, compare with `>=`.
3. Everything that is left is `"show"`.

### Code
```py
def reaction(status):
    if status == 401:
        return "login"
    if status == 403:
        return "message"
    if status >= 500:
        return "try again"
    return "show"
```
A 500 means that your server has failed. Tell people that it is not their fault, and that nothing was saved.

## Round and round
easy | 3 | 401, 403
kind: choice
part: When the answer is no

Ben opens a link to `/admin/users`. He lands on the login page, signs in, and lands on the login page again. This goes on as often as he tries. His password is right. What is the cause?

```choices
+ The server answers 401 where it should answer 403 | The page reads "I do not know you" and sends him to the login. But the server does know him, he only may not do this.
- His cookie was not saved by the browser | Then he could not use any other page either.
- The session ends too early | Then he could work for a while at least.
- He needs a new password with more characters | The password was accepted every time.
```

### Question
What does the page do after a 401, and what would it do after a 403?

### Logic
1. A 401 leads to the login. That helps only if the person was not signed in.
2. Ben is signed in, and his role is not enough.
3. So the right answer is a 403, and the page shows a message.

### Code
Try it once on your own site: sign in as a normal user and open an address that is only for admins.

## The dark page for all
medium | 6 | shared data, defaults
kind: bug
part: A dashboard for each person

Ben has chosen a dark page. Since then it is dark for Asha as well, who never chose anything. Click the line that causes it, then fix it.

```py given
DEFAULT = {"theme": "light", "boxes": 3}
DASHBOARDS = {}      # user id -> settings
```
```py buggy
def dashboard_of(user_id):
    if user_id not in DASHBOARDS:
        DASHBOARDS[user_id] = DEFAULT  #!bug
    return DASHBOARDS[user_id]

def change(user_id, field, value):
    settings = dashboard_of(user_id)
    settings[field] = value
```
```py tests
first = change(2, "theme", "dark")
dashboard_of(2) == {"theme": "dark", "boxes": 3}
dashboard_of(3) == {"theme": "light", "boxes": 3}
second = change(3, "boxes", 5)
[dashboard_of(2)["boxes"], dashboard_of(3)["boxes"]] == [3, 5]
DEFAULT == {"theme": "light", "boxes": 3}
```

### Question
How many dictionaries are there after Ben and Asha have both opened their dashboard?

### Logic
1. `DASHBOARDS[user_id] = DEFAULT` does not copy anything. It gives the same dictionary a second name.
2. So Ben changes the default itself, and everybody who has it sees the change.
3. Each person needs a copy: `dict(DEFAULT)`.

### Code
```py
def dashboard_of(user_id):
    if user_id not in DASHBOARDS:
        DASHBOARDS[user_id] = dict(DEFAULT)
    return DASHBOARDS[user_id]

def change(user_id, field, value):
    settings = dashboard_of(user_id)
    settings[field] = value
```
`dict(...)` copies only the outer dictionary. If there are lists in it, as the boxes in the lesson, use `copy.deepcopy(DEFAULT)`.

## Back to the beginning
easy | 5 | DELETE, sessions
part: A dashboard for each person

Add `DELETE /dashboard`. It throws away the settings of the person who asks, so that they get the default again. It must also work for somebody who has never saved any. The answer is `"reset"`.

```py given
from typing import Annotated
from fastapi import Cookie, Depends, FastAPI, HTTPException
from fastapi.testclient import TestClient

SESSIONS = {"s-mia": 1, "s-ben": 2}
DASHBOARDS = {1: {"theme": "dark"}, 2: {"theme": "dark"}}

def current_user(session: Annotated[str | None, Cookie()] = None):
    if session not in SESSIONS:
        raise HTTPException(401, "Please sign in")
    return SESSIONS[session]

User = Annotated[int, Depends(current_user)]      # the number of the user
app = FastAPI()

@app.get("/dashboard")
def show(user_id: User):
    return DASHBOARDS.get(user_id, {"theme": "light"})
```
```py starter
@app.delete("/dashboard")
def reset(user_id: User):
    return "reset"
```
```py tests
def browser_of(name=None): return TestClient(app, raise_server_exceptions=False, cookies={"session": "s-" + name} if name else {})
browser_of().delete("/dashboard").status_code == 401
browser_of("ben").delete("/dashboard").json() == "reset"
browser_of("ben").get("/dashboard").json() == {"theme": "light"}
browser_of("mia").get("/dashboard").json() == {"theme": "dark"}
browser_of("ben").delete("/dashboard").status_code == 200
```

### Question
Which method of a dictionary removes an entry and does not mind if there is none?

### Logic
1. The number of the user is already there, from the session.
2. `DASHBOARDS.pop(user_id, None)` removes the entry. The `None` is for the case that there was none.
3. `show` gives the default to everybody without an entry, so there is nothing else to do.

### Code
```py
@app.delete("/dashboard")
def reset(user_id: User):
    DASHBOARDS.pop(user_id, None)
    return "reset"
```
In the database it is `DELETE FROM dashboards WHERE user_id = ?`. If no row fits, nothing happens, and that is fine here.

## Two devices
easy | 3 | localStorage
kind: choice
part: A dashboard for each person

An AI assistant stores the settings of the dashboard with `localStorage.setItem("dashboard", ...)`. Ben arranges his page at work. What does he see on his phone in the evening?

```choices
+ The default, as if he had never changed anything | The settings are in the browser at work. The server and the phone know nothing about them.
- The same page as at work, because he is signed in | The login tells the server who he is. But the server never got the settings.
- An error, because the settings are missing | The page takes the default when it finds nothing.
- The settings of the person who used the phone last | Only if somebody else had used this page in the same browser before.
```

### Question
Where exactly are the settings after he has saved them?

### Logic
1. `localStorage` is a part of one browser on one computer.
2. Nothing of it is sent to the server.
3. So another device starts from zero.

### Code
There is a second problem at a shared computer: the settings stay there after the logout, and the next person gets them.
