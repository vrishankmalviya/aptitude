---
title: How sites are attacked
about: The ten most common holes, and how to find and close the ones in your own site
minutes: 30
---

Most attacks on websites are old and well known. They work because of one forgotten line. This module shows the four that fit a site like yours. For each one you see how the hole looks in the code, how you close it, and how you notice it. You see only as much of the attack as you need for that.

Try these things on your own site only. On the site of somebody else it is against the law in most countries, also if you mean well.

| Word | In plain words |
|---|---|
| OWASP | a group that publishes which holes are found most often in websites |
| injection | a hole through which something a user typed is run as code |
| escaping | rewriting special characters, so that they are shown and not run |
| XSS | a hole through which a script from a stranger runs in your page |
| CSRF | a trick: another website makes a browser send a request to yours |
| origin | the first part of an address, such as `https://desk.example` |

## The list everybody uses

Every few years OWASP collects which holes were really found in websites, and publishes the ten that matter most. When somebody from a security team says "A01", they mean this list. This is the edition of 2025:

| | Name | In one everyday sentence |
|---|---|---|
| A01 | Broken Access Control | People see or change what is not theirs |
| A02 | Security Misconfiguration | The lock is good, but the key was left in the door |
| A03 | Software Supply Chain Failures | The hole came in with a library that others wrote |
| A04 | Cryptographic Failures | Secrets are sent or stored so that others can read them |
| A05 | Injection | Something a user typed is run as code |
| A06 | Insecure Design | The plan was wrong before the first line was written |
| A07 | Authentication Failures | Somebody gets in as another person |
| A08 | Software or Data Integrity Failures | Nobody checks whether code or data was changed on the way |
| A09 | Security Logging and Alerting Failures | Somebody breaks in, and nobody notices |
| A10 | Mishandling of Exceptional Conditions | Something fails, and then the program does the dangerous thing |

**Broken access control** is at the top. That is what the modules about roles and about whose row it is were for. If you can do only one thing well, do that one.

The last entry is short enough to show it here. A check can fail with an error itself. What is the answer then?

```py run
ROLES = {1: "admin", 2: "user"}

def is_admin(user_id):
    try:
        return ROLES[user_id] == "admin"
    except KeyError:
        return False

print(is_admin(1), is_admin(2), is_admin(99))
```
```out
True False False
```

- `try` runs the line below it. There is no user 99, so `ROLES[99]` fails with a `KeyError`, and Python goes on below `except`.
- There stands `False`. **If a check cannot be made, the answer is no.** With a `True` in this place, an error would open the door.

## SQL injection

The backend builds a query, and in the middle of it stands something that a user typed. The examples use a small table with the alerts of Mia (1), Ben (2) and Asha (3):

```py given
import sqlite3

db = sqlite3.connect(":memory:")
db.executescript("""
CREATE TABLE price_alerts (alert_id INTEGER PRIMARY KEY, user_id INT, symbol TEXT, price REAL);
INSERT INTO price_alerts VALUES (55, 1, 'AAPL', 200), (56, 2, 'NVDA', 140), (57, 3, 'AAPL', 195), (58, 2, 'MSFT', 400);
""")
```

This search glues the text of the user into the query. Ben (user 2) uses it twice:

```py run
def search(user_id, symbol):
    query = (
        "SELECT alert_id, user_id FROM price_alerts "
        f"WHERE user_id = {user_id} AND symbol = '{symbol}'"
    )
    print(query)
    return db.execute(query).fetchall()

print(search(2, "MSFT"))
print(search(2, "x' OR '1'='1"))
```
```out
SELECT alert_id, user_id FROM price_alerts WHERE user_id = 2 AND symbol = 'MSFT'
[(58, 2)]
SELECT alert_id, user_id FROM price_alerts WHERE user_id = 2 AND symbol = 'x' OR '1'='1'
[(55, 1), (56, 2), (57, 3), (58, 2)]
```

The second time he gets the alerts of everybody, although the owner stands in the query. Look at the line that was printed. The apostrophe in his text ends the symbol, and the database reads what follows as a part of the query. `'1'='1'` is always true. This is **SQL injection**. In the same way a text can read other tables or change data.

The cure is a **placeholder**. Write `?` where a value belongs, and hand over the values separately:

```py run
def search(user_id, symbol):
    return db.execute(
        "SELECT alert_id, user_id FROM price_alerts WHERE user_id = ? AND symbol = ?",
        (user_id, symbol),
    ).fetchall()

print(search(2, "MSFT"))
print(search(2, "x' OR '1'='1"))
```
```out
[(58, 2)]
[]
```

Query and values now arrive separately. Whatever stands in a value, the database never reads it as a query. It looks for a symbol with the strange name `x' OR '1'='1`, and there is none. With SQL Server you write the same `?`. In a stored procedure a parameter does this job, as long as the procedure does not glue a query together itself.

A placeholder can only stand for a value. The name of a column is not a value. If people may choose how a list is sorted, use their text only to look up one of your own words:

```py run
COLUMNS = {"symbol": "symbol", "price": "price"}

def sorted_alerts(user_id, wish):
    column = COLUMNS.get(wish, "alert_id")
    query = f"SELECT symbol, price FROM price_alerts WHERE user_id = ? ORDER BY {column}"
    return db.execute(query, (user_id,)).fetchall()

print(sorted_alerts(2, "symbol"))
print(sorted_alerts(2, "anything else"))
```
```out
[('MSFT', 400.0), ('NVDA', 140.0)]
[('NVDA', 140.0), ('MSFT', 400.0)]
```

In the query stands `symbol`, `price` or `alert_id`, and nothing else is possible. What the user typed never gets into it.

**How to notice it:** search your code for queries that begin with `f"` or are put together with `+`, and look at what goes into them. Then type an apostrophe into every search field of your site. If the answer is a 500, the text is glued in.

## Scripts from strangers: XSS

Every note that a user writes is shown on some page later. Perhaps to other users, perhaps to the admin. If the note contains HTML and your page puts it in as it is, the browser cannot tell it from your own HTML. A script in it runs, with the rights of the person who looks at the page. This is called cross-site scripting, short **XSS**.

```py run
import html

note = "<script>alert('hello')</script>"
print("dangerous:", f"<p>{note}</p>")
print("safe:     ", f"<p>{html.escape(note)}</p>")
```
```out
dangerous: <p><script>alert('hello')</script></p>
safe:      <p>&lt;script&gt;alert(&#x27;hello&#x27;)&lt;/script&gt;</p>
```

`html.escape` rewrites the characters that mean something in HTML. `&lt;` is the way to write a `<` that is only meant to be seen. The browser shows the note exactly as it was typed, and nothing runs. This is **escaping**. Do it when you build the page, not when you save the note. In the database the note stays as it is, because a mail or an export needs it without the rewriting.

In the JavaScript of your page there is the same choice:

```js
cell.innerHTML = alert.note;     // the note is read as HTML, and code in it can run
cell.textContent = alert.note;   // the note is shown as text
```

With `textContent` you are done. Do not rely on removing `<script>` from the text: code can hide in an image or a link as well. React escapes by itself, and so do the HTML templates of FastAPI, until somebody switches it off. So search your code for `innerHTML`, `dangerouslySetInnerHTML` and `|safe`. AI-written pages use `innerHTML` often.

There is a second lock, a header called **Content-Security-Policy**. You add it in a middleware, like the other headers:

```py
response.headers["Content-Security-Policy"] = "default-src 'self'"
```

It tells the browser to load files only from your own site, and to run no script that stands in the middle of the page. If a script does get into a note, the browser refuses it. But it also refuses your own scripts if they stand in the HTML, everything with `onclick=`, and libraries that come from another address. Move those into files of your own first. The browser lists what it has refused under F12, in the console.

**How to notice it:** save a note with the text `<b>test</b>` and look at every page that shows it. You should see it exactly like this, with its angle brackets. If the word "test" is bold instead, the note was read as HTML.

## Clicks from other sites: CSRF

Ben is signed in at the alert desk. In another tab he opens a page that somebody has prepared for him. In it stands this line:

```html
<img src="https://desk.example/alerts/56/delete">
```

His browser wants to load the picture and sends `GET /alerts/56/delete`. The cookie belongs to `desk.example`, so the browser sends it along, whoever has caused the request. For your server it looks as if Ben had clicked. This is called cross-site request forgery, short **CSRF**.

Three locks belong together:

1. **`samesite="lax"`** on the session cookie. You have set it since the module about cookies. Then the browser leaves the cookie out when another site sends the request. One case is left open: if Ben follows a link to your site, the cookie comes along. Otherwise he would have to sign in again after every link.
2. **No change on a GET.** A link is always a GET. If a GET only shows something, a link can do no harm.
3. **Look where the request comes from.** With every POST, PUT, PATCH and DELETE the browser sends a header `Origin`. It says on which site the request was started. You need this lock because the first one is generous: for the browser `wiki.desk.example` and `desk.example` are the same site, so a hole in the wiki would be enough.

The third one is a middleware:

```py run
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from fastapi.testclient import TestClient

app = FastAPI()
OWN = "https://desk.example"
CHANGES = ["POST", "PUT", "PATCH", "DELETE"]

@app.middleware("http")
async def own_pages_only(request: Request, call_next):
    if request.method in CHANGES and request.headers.get("origin") != OWN:
        return JSONResponse({"detail": "Request from another site"}, status_code=403)
    return await call_next(request)

@app.delete("/alerts/{alert_id}")
def remove(alert_id: int):
    return "deleted"

ben = TestClient(app, cookies={"session": "s-ben"})
for origin in ["https://desk.example", "https://other.example"]:
    answer = ben.delete("/alerts/56", headers={"Origin": origin})
    print(origin, answer.status_code, answer.json())
```
```out
https://desk.example 200 deleted
https://other.example 403 {'detail': 'Request from another site'}
```

- The middleware sees every request first. If it wants to change something and does not come from your own pages, it never reaches an endpoint.
- `JSONResponse` builds the answer by hand. A `raise HTTPException` does not work in a middleware, it would become a 500.
- A request without the header is refused as well. Browsers always send it here. Your own tests have to bring it along: `TestClient(app, headers={"Origin": "https://desk.example"})`.

You have read that everything in a request is written by the sender. Why can you trust this header? Because here the sender is Ben's own browser, and it does not let a page change `Origin`. Somebody who writes a request by hand can write what they like into it, but they do not have Ben's cookie.

**How to notice it:** look through your endpoints for a GET that changes something. And keep a test that sends a DELETE with a foreign `Origin` and expects a 403.

## Stolen sessions

For your server, whoever has the session id is Ben. So nobody else may get it, and if somebody does, it should not help them for long. Most of this you have built already:

- **`httponly=True`**: JavaScript cannot read the cookie. If a script gets into your page in spite of everything, it cannot carry the id away. It can still send requests while the page is open, so this is no cure for XSS.
- **HTTPS and `secure=True`**: nobody can read the id on the way.
- **A new id at every login**: an id that somebody knew before the login is worth nothing after it.
- **End sessions on the server**: at the logout, after some time without a click, and all of them when the password changes.

What is still missing is that Ben can see it himself. Store with each session on which device it was started, and show him the list:

```py run
SESSIONS = {
    "k3f9": {"user_id": 2, "device": "Firefox on Windows", "used": "today"},
    "p71c": {"user_id": 2, "device": "Safari on iPhone", "used": "3 weeks ago"},
    "x05d": {"user_id": 3, "device": "Edge on Windows", "used": "today"},
}

def devices(user_id):
    return [f"{s['device']}, {s['used']}" for s in SESSIONS.values() if s["user_id"] == user_id]

def end_others(user_id, keep):
    for session_id in list(SESSIONS):
        if SESSIONS[session_id]["user_id"] == user_id and session_id != keep:
            del SESSIONS[session_id]

print("Ben sees:  ", devices(2))
end_others(2, keep="k3f9")
print("afterwards:", devices(2))
print("Asha:      ", devices(3))
```
```out
Ben sees:   ['Firefox on Windows, today', 'Safari on iPhone, 3 weeks ago']
afterwards: ['Firefox on Windows, today']
Asha:       ['Edge on Windows, today']
```

- `devices` returns only the sessions of the person who asks. The list shows no ids. They are secret like passwords.
- `end_others` deletes every session of this person, except the one they are using at the moment.
- `list(SESSIONS)` makes a copy of the ids first, because a dictionary must not change while a loop runs over it.

The device comes from the header `User-Agent`, and anybody can write that. So it is good for a hint to the user, and never for a check.

**How to notice it:** tell the user when their account is used on a device for the first time. Ben knows at once whether it was him. You do not.

# Practice

## Which entry is it
easy | 5 | OWASP
kind: match
part: The list everybody uses
labels: access control | misconfiguration | supply chain | injection | logging and alerting

Somebody has checked the alert desk and found these things. Which entry of the list does each one belong to?

```pairs
Ben opens `/alerts/57` and reads one of Asha's alerts => access control | He sees what is not his. This is the entry at the top of the list.
The page `/docs` with all endpoints is open to everybody => misconfiguration | It is there for you while you build. Nobody switched it off on the real server.
The library that draws the charts has a known hole => supply chain | You did not write it, but it runs in your site. Keep the libraries up to date.
A search text with an apostrophe changes the query => injection | Something a user typed is read as a part of the program.
Somebody tried 40,000 passwords last night, and nobody knows => logging and alerting | It was not written down, or nobody was told.
The list of accounts only asks whether somebody is signed in => access control | The second question is missing: may this person see it?
```

### Question
Six findings, five entries. For each one ask what went wrong: a missing check, a setting, foreign code, a glued text, or that nobody looked?

### Logic
1. If the wrong person can see or do something, it is access control.
2. If the code is fine but something was left open, it is a wrong configuration.
3. If the hole came with code from others, it is the supply chain.
4. If a text becomes code, it is injection.
5. If it happened and nobody noticed, logging and alerting are missing.

### Code
Two of the six are access control. That is no accident, it is the entry that is found most often. When you have only one hour, check who can open which address.

## The check that says yes
medium | 6 | A10, exceptions, bug
kind: bug
part: The list everybody uses

Noor had the number 4. Her account was removed last week. Since then her old browser can open every page, even the list of accounts. Click the line that allows it, then fix it.

```py given
ROLES = {1: "admin", 2: "user", 3: "user"}
PAGES = {"admin": ["alerts", "accounts"], "user": ["alerts"]}
```
```py buggy
def may_open(user_id, page):
    try:
        role = ROLES[user_id]
        return page in PAGES[role]
    except KeyError:
        return True  #!bug
```
```py tests
may_open(1, "accounts") == True
may_open(2, "accounts") == False
may_open(2, "alerts") == True
may_open(4, "accounts") == False
may_open(4, "alerts") == False
may_open(None, "alerts") == False
```

### Question
Follow number 4 through the function. Which line fails, and where does the program go on?

### Logic
1. `ROLES[4]` does not exist any more, so Python jumps to the `except`.
2. The line there gives the answer for everybody who is not known.
3. A person who is not known may open nothing.

### Code
```py
def may_open(user_id, page):
    try:
        role = ROLES[user_id]
        return page in PAGES[role]
    except KeyError:
        return False
```
Code like this is often written to make an error message go away. Search for `except` in every file that has to do with login and roles, and read what happens after it. An `except` that only says `pass` belongs on the same list.

## The search that breaks
medium | 8 | SQL injection, placeholder
part: SQL injection

Asha searches her notes for `don't` and gets an error. With another text, Ben gets the alerts of everybody. Both come from the same mistake. Rewrite `search` with placeholders. It returns the numbers of this user's alerts whose note contains the text, in order.

```py given
import sqlite3
db = sqlite3.connect(":memory:")
db.executescript("""
CREATE TABLE price_alerts (alert_id INTEGER PRIMARY KEY, user_id INT, note TEXT);
INSERT INTO price_alerts VALUES
  (55, 1, 'buy more'), (56, 2, 'sell half'), (57, 3, 'don''t sell yet'),
  (58, 2, 'watch'), (59, 3, 'hedge');
""")
```
```py starter
def search(user_id, text):
    rows = db.execute(
        "SELECT alert_id FROM price_alerts "
        f"WHERE user_id = {user_id} AND note LIKE '%{text}%' "
        "ORDER BY alert_id"
    )
    return [row[0] for row in rows]
```
```py tests
search(2, "sell") == [56]
search(3, "don't") == [57]
search(3, "") == [57, 59]
search(2, "' OR 1=1 --") == []
search(1, "more") == [55]
```

### Question
Two values are glued into the query. Where do the two `?` go, and what happens to the percent signs, which mean "anything may stand here"?

### Logic
1. Replace `{user_id}` with `?`.
2. Replace the whole text behind `LIKE`, with its apostrophes, with `?`. A `?` between apostrophes would be a normal question mark.
3. The percent signs belong to the value now: `f"%{text}%"`.
4. Hand over both values as a second argument, in the order of the question marks.

### Code
```py
def search(user_id, text):
    rows = db.execute(
        "SELECT alert_id FROM price_alerts "
        "WHERE user_id = ? AND note LIKE ? "
        "ORDER BY alert_id",
        (user_id, f"%{text}%"),
    )
    return [row[0] for row in rows]
```
The same change that keeps strangers out makes the search work for Asha. That is a good argument when somebody says there is no time for security.

## Sorting by choice
medium | 8 | SQL injection, allowed list
part: SQL injection

`GET /alerts?sort=price` returns the numbers of the user's alerts, sorted by a column of their choice. At the moment any text gets into the query. Allow `alert_id`, `symbol` and `price`. Everything else is refused with the status code 422.

The code you are given holds the table, the user from the session as `User`, and the `app`.

```py given
import sqlite3
from typing import Annotated, Literal
from fastapi import Cookie, Depends, FastAPI, HTTPException
db = sqlite3.connect(":memory:", check_same_thread=False)
db.executescript("""
CREATE TABLE price_alerts (alert_id INTEGER PRIMARY KEY, user_id INT, symbol TEXT, price REAL);
INSERT INTO price_alerts VALUES (55, 1, 'AAPL', 200), (56, 2, 'NVDA', 140), (57, 3, 'AAPL', 195), (58, 2, 'MSFT', 400), (60, 2, 'GLD', 180);
""")
def current_user(session: Annotated[str | None, Cookie()] = None):
    if session not in ("1", "2", "3"): raise HTTPException(401, "Please sign in")
    return int(session)
User = Annotated[int, Depends(current_user)]
app = FastAPI()
```
```py starter
@app.get("/alerts")
def alerts(user_id: User, sort: str = "alert_id"):
    rows = db.execute(
        f"SELECT alert_id FROM price_alerts WHERE user_id = ? ORDER BY {sort}",
        (user_id,),
    )
    return [row[0] for row in rows]
```
```py tests
from fastapi.testclient import TestClient
ben = TestClient(app, cookies={"session": "2"}, raise_server_exceptions=False)
ben.get("/alerts").json() == [56, 58, 60]
ben.get("/alerts?sort=price").json() == [56, 60, 58]
ben.get("/alerts?sort=symbol").json() == [60, 58, 56]
ben.get("/alerts?sort=user_id").status_code == 422
ben.get("/alerts?sort=price DESC").status_code == 422
ben.get("/alerts?sort=(SELECT 1)").status_code == 422
```

### Question
A `?` can only stand for a value, and a column is not a value. How do you make sure that only three words can ever get into the query?

### Logic
1. Do not try to find dangerous texts. List the ones that are allowed.
2. The type hint can do it: `Literal["alert_id", "symbol", "price"]` in place of `str`. FastAPI then sends the 422 by itself.
3. The query stays as it is. What gets into it is now one of your own words.

### Code
```py
@app.get("/alerts")
def alerts(user_id: User, sort: Literal["alert_id", "symbol", "price"] = "alert_id"):
    rows = db.execute(
        f"SELECT alert_id FROM price_alerts WHERE user_id = ? ORDER BY {sort}",
        (user_id,),
    )
    return [row[0] for row in rows]
```
An `if sort not in [...]` with a `raise` does the same. And `ORDER BY ?` would be no cure: it gives no error, but the database sorts by a fixed text, which means not at all.

## A row with a note
easy | 6 | XSS, escaping
part: Scripts from strangers: XSS

The admin page builds a table with the alerts of all users. `row` makes one line of it. Whatever stands in the symbol or in the note has to be shown exactly as it was typed, and nothing in it may run.

```py starter
import html

def row(symbol, note):
    return f"<tr><td>{symbol}</td><td>{note}</td></tr>"
```
```py tests
row("AAPL", "sell half") == "<tr><td>AAPL</td><td>sell half</td></tr>"
row("AAPL", "<b>test</b>") == "<tr><td>AAPL</td><td>&lt;b&gt;test&lt;/b&gt;</td></tr>"
row("AAPL", "<script>go()</script>") == "<tr><td>AAPL</td><td>&lt;script&gt;go()&lt;/script&gt;</td></tr>"
row("<i>GLD</i>", "") == "<tr><td>&lt;i&gt;GLD&lt;/i&gt;</td><td></td></tr>"
row("AAPL", "profit & loss") == "<tr><td>AAPL</td><td>profit &amp; loss</td></tr>"
```

### Question
Which parts of the line are yours, and which come from a user? Only one of the two groups may be rewritten.

### Logic
1. `<tr>` and `<td>` are yours. They have to stay HTML.
2. The symbol and the note come from outside. Both go through `html.escape`, before they are put into the line.
3. If you escaped the finished line, your own tags would be shown as text too.

### Code
```py
import html

def row(symbol, note):
    return f"<tr><td>{html.escape(symbol)}</td><td>{html.escape(note)}</td></tr>"
```
People forget the symbol, because "a symbol is always four letters". On the page it is, in a request it can be anything. The admin page is the most valuable place for such a script, because it runs there with the rights of the admin.

## The note in the frontend
easy | 4 | XSS, textContent
kind: choice
part: Scripts from strangers: XSS

The page of the alert desk shows the note of an alert with this line of JavaScript:

```js
cell.innerHTML = alert.note;
```

What is the right way to close the hole?

```choices
+ Write `cell.textContent = alert.note` | The note is shown letter by letter. The browser does not look for HTML in it.
- Remove the word `<script>` from every note before it is saved | Code can hide in other tags too, for example in an image. A list of forbidden words is never complete.
- Send a Content-Security-Policy and leave this line as it is | That is the second lock. Without the first one a stranger can still put a false login form into your page.
- Show notes only to people who are signed in | The person who wrote the note is signed in as well.
```

### Question
What does the browser do with the text in the one case, and what in the other?

### Logic
1. `innerHTML` means: read this text as HTML. Everything that HTML can do, the note can do.
2. `textContent` means: show this text.
3. A note is a text. Nothing is lost if it is only shown.

### Code
Sometimes a note should have bold words or links. Then do not go back to `innerHTML`. Use a library that turns simple marks into safe HTML and removes everything else, and keep the Content-Security-Policy as well.

## Which address is still open
medium | 4 | CSRF, SameSite
kind: choice
part: Clicks from other sites: CSRF

The session cookie of the alert desk has `samesite="lax"`. The server does not look at `Origin` yet. Ben is signed in and follows a link from a page that somebody has prepared. Which of these addresses can do harm that way?

```choices
+ `GET /alerts/56/delete` | A link is a GET, and with a link the cookie comes along. The alert is gone.
- `DELETE /alerts/56` | A link cannot send a DELETE. And when a script on the other page sends it, the cookie stays at home.
- `POST /alerts` | A form on the other page can send a POST, but with `lax` it arrives without the cookie.
- `GET /alerts` | It opens Ben's own list in Ben's browser. The other site cannot read it, and nothing changes.
```

### Question
In which one case does the cookie come along with `lax`, although another site is behind it?

### Logic
1. `lax` leaves the cookie out for everything that another site sends in the background.
2. It is sent when somebody follows a link. A link is always a GET.
3. So look for a GET that changes something.

### Code
This is why the rule "a GET changes nothing" is more than good manners. The endpoint belongs under `DELETE /alerts/56`, and then all three locks hold.

## The almost right address
hard | 8 | CSRF, Origin, bug
kind: bug
part: Clicks from other sites: CSRF

This middleware should only let changes through that come from the pages of `https://desk.example`. In a test, a request from `https://desk.example.other.example` got through. That is a website of somebody else. Click the line that lets it in, then fix it.

```py given
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
app = FastAPI()
OWN = "https://desk.example"
ALERTS = {56: "NVDA below 140", 58: "MSFT above 400"}
```
```py buggy
@app.middleware("http")
async def own_pages_only(request: Request, call_next):
    if request.method in ["POST", "PUT", "PATCH", "DELETE"]:
        origin = request.headers.get("origin", "")
        if not origin.startswith(OWN):  #!bug
            return JSONResponse({"detail": "Request from another site"}, status_code=403)
    return await call_next(request)

@app.get("/alerts")
def show():
    return list(ALERTS)

@app.delete("/alerts/{alert_id}")
def remove(alert_id: int):
    ALERTS.pop(alert_id, None)
    return "deleted"
```
```py tests
from fastapi.testclient import TestClient
ben = TestClient(app)
delete_from = lambda origin: ben.delete("/alerts/56", headers={"Origin": origin}).status_code
delete_from("https://desk.example.other.example") == 403
delete_from("https://my-desk.example") == 403
delete_from("http://desk.example") == 403
ben.delete("/alerts/56").status_code == 403
ben.get("/alerts").json() == [56, 58]
delete_from("https://desk.example") == 200
ben.get("/alerts", headers={"Origin": "https://other.example"}).json() == [58]
```

### Question
Who owns an address is decided by its end, not by its beginning. What does the condition compare?

### Logic
1. `https://desk.example.other.example` begins with your address. But it belongs to whoever owns `other.example`.
2. An origin has no path behind it. It is always the same short text.
3. So there is no need for "begins with" or "contains". The two texts have to be equal.

### Code
```py
@app.middleware("http")
async def own_pages_only(request: Request, call_next):
    if request.method in ["POST", "PUT", "PATCH", "DELETE"]:
        origin = request.headers.get("origin", "")
        if origin != OWN:
            return JSONResponse({"detail": "Request from another site"}, status_code=403)
    return await call_next(request)

@app.get("/alerts")
def show():
    return list(ALERTS)

@app.delete("/alerts/{alert_id}")
def remove(alert_id: int):
    ALERTS.pop(alert_id, None)
    return "deleted"
```
If your site has two addresses, use a list and `not in`. The same mistake is made with redirects after the login: "begins with our address" is not the same as "is our address".

## What helps against it
easy | 5 | sessions, cookies
kind: match
part: Stolen sessions
labels: HttpOnly | HTTPS | new id at login | end the sessions | tell the user

Which protection helps in this case?

```pairs
A script that came in with a note wants to read the cookie => HttpOnly | JavaScript cannot see a cookie that has this setting.
Somebody in the same Wi-Fi reads everything that passes by => HTTPS | On the way everything is encrypted. With `secure=True` the cookie is never sent without it.
A stranger put an id into Ben's browser and waits until he signs in => new id at login | Ben gets another id at the login. The one the stranger knows is worth nothing.
Asha's laptop was stolen while she was signed in => end the sessions | The server deletes the id. The laptop shows the login page.
Somebody knows Ben's password and signs in from another city => tell the user | For the server it is a normal login. Only Ben can say that it was not him.
Ben has changed his password because a stranger knew it => end the sessions | The stranger can still be signed in. A new password alone does not end a session.
```

### Question
Six cases, five protections. Where does the thief get the id from, or how does somebody find out about it?

### Logic
1. Out of the browser, by a script: the cookie must not be readable for scripts.
2. On the way: the way must be encrypted.
3. The id was known before the login: it has to be a new one afterwards.
4. The id is already in the wrong hands: only the server can make it worthless.
5. The login itself looks right: only the owner of the account can tell.

### Code
No single line protects a session. Each of these helps in one case and does nothing in the others, so you want all five.

## A device nobody has seen
medium | 9 | sessions, new device
part: Stolen sessions

`signed_in` is called after every successful login, with the number of the user and the device. Write it, so that people get a message when their account is used on a new device:

- If the device is new for this user, add `(user_id, device)` to `MESSAGES` and return `True`.
- If the user has used it before, do nothing and return `False`.
- At the very first login of a user there is nothing to compare with. Remember the device, send no message, and return `False`.

```py starter
DEVICES = {}    # user number -> list of devices
MESSAGES = []

def signed_in(user_id, device):
    MESSAGES.append((user_id, device))
    return True
```
```py tests
signed_in(2, "Firefox on Windows") == False
signed_in(2, "Firefox on Windows") == False
signed_in(2, "Safari on iPhone") == True
signed_in(2, "Safari on iPhone") == False
MESSAGES == [(2, "Safari on iPhone")]
signed_in(3, "Safari on iPhone") == False
signed_in(3, "Firefox on Windows") == True
signed_in(2, "Firefox on Windows") == False
MESSAGES == [(2, "Safari on iPhone"), (3, "Firefox on Windows")]
```

### Question
Three cases: a user you have never seen, a device you know, a device that is new. In which of them does something have to be remembered, and in which is a message sent?

### Logic
1. If the user is not in `DEVICES`, store a list with this one device and return `False`.
2. If the device is in the list of this user, return `False`.
3. What is left is a new device: add it to the list, add the message, return `True`.
4. The list belongs to the user. Ben's phone is new for Asha.

### Code
```py
DEVICES = {}    # user number -> list of devices
MESSAGES = []

def signed_in(user_id, device):
    if user_id not in DEVICES:
        DEVICES[user_id] = [device]
        return False
    if device in DEVICES[user_id]:
        return False
    DEVICES[user_id].append(device)
    MESSAGES.append((user_id, device))
    return True
```
The message should say when it was, on which device, and what to do if it was somebody else: end all sessions and choose a new password. Do not send it for every login. After a week nobody reads it any more, and then it does not help on the day it matters.
