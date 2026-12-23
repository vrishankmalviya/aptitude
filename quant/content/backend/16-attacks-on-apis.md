---
title: How APIs are attacked
about: Too many fields, inner addresses, file names that climb, open doors and talking logs
minutes: 30
---

An API is a list of doors, and anybody can try each of them with any values. No page is in between that hides a button. This module shows the holes that are typical for APIs, by example: what the attacker sends, why your code answers, and the few lines that close it. SQL injection, scripts in the page and requests from other sites have a module of their own, "How sites are attacked".

Try these things only on your own service. On somebody else's it is against the law in most countries.

| Word | In plain words |
|---|---|
| mass assignment | the server stores every field that arrives, also those that nobody should set |
| SSRF | server-side request forgery: a stranger makes **your server** open an address |
| path traversal | a file name with `../` in it that climbs out of its folder |
| CORS | the headers with which a server allows pages of other origins to read its answers |
| allowlist | a list of what is allowed. Everything else is refused |

## The list for APIs

The group OWASP publishes a list of the ten most common risks for APIs. This is the edition of 2023, with the desk as an example:

| Name on the list | At the desk |
|---|---|
| 1 Broken Object Level Authorization | `GET /orders/17` shows Ben an order of Asha |
| 2 Broken Authentication | a token is accepted although its time is over |
| 3 Broken Object Property Level Authorization | Ben sends `"is_admin": true` along with a new name |
| 4 Unrestricted Resource Consumption | `?limit=100000000` keeps the database busy for an hour |
| 5 Broken Function Level Authorization | a normal user calls `DELETE /users/3` |
| 6 Unrestricted Access to Sensitive Business Flows | a script takes all shares of a new offer in one second |
| 7 Server Side Request Forgery | an alert is sent to an address inside your own network |
| 8 Security Misconfiguration | error pages show the source code |
| 9 Improper Inventory Management | the old `/v1` still runs, without the new checks |
| 10 Unsafe Consumption of APIs | you trust the data of a partner without looking at it |

Read numbers 1, 3 and 5 once more. All three are about the same question on different levels: may this person see **this row**, **this field**, use **this function**? No tool can find these for you, because only you know who may do what. That is why they are so common. Number 1 and 5 were the topic of the modules about ownership and roles. The rest of this module takes the others.

## Fields nobody should set

Ben wants another name. The page sends one field. Ben sends two:

```py given
import ipaddress
from pathlib import Path
from urllib.parse import urlsplit
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.testclient import TestClient
from pydantic import BaseModel, ConfigDict

USERS = {2: {"name": "Ben", "is_admin": False, "password_hash": "$argon2id$...", "fee_rate": "0.0010"}}
```

```py run
app = FastAPI()

@app.patch("/me")
def change_me(changes: dict):
    USERS[2].update(changes)
    return USERS[2]

answer = TestClient(app).patch("/me", json={"name": "Benjamin", "is_admin": True, "fee_rate": "0"})
print(answer.json())
```
```out
{'name': 'Benjamin', 'is_admin': True, 'password_hash': '$argon2id$...', 'fee_rate': '0'}
```

Two holes in two lines:

- **In:** `update(changes)` stores whatever arrives. Ben is an admin now and pays no fees. This is mass assignment.
- **Out:** the whole row goes back, with the hash of the password. The page does not show it, but the browser has it.

Both are closed with a model for each direction, which names the fields that are allowed:

```py run
app = FastAPI()

class ProfileChange(BaseModel):
    model_config = ConfigDict(extra="forbid")
    name: str

class Profile(BaseModel):
    name: str
    fee_rate: str

@app.patch("/me", response_model=Profile)
def change_me(changes: ProfileChange):
    USERS[2].update(changes.model_dump())
    return USERS[2]

ben = TestClient(app)
print(ben.patch("/me", json={"name": "Benjamin", "is_admin": True}).status_code)
print(ben.patch("/me", json={"name": "Benjamin"}).json())
```
```out
422
{'name': 'Benjamin', 'fee_rate': '0.0010'}
```

- `ProfileChange` knows only `name`. Without `extra="forbid"` the other field would be left out silently, and that is safe too. With it the request is refused, so you see in the log that somebody is trying.
- `response_model=Profile` cuts the answer down to its fields, whatever the function returns.

Never use one model for the table, for the input and for the output. A new column in the table then opens a hole by itself.

## Addresses inside your network

Traders can give an address, and the desk sends their alerts to it. So your server opens an address that a stranger has typed. What if it is this one?

```py run
NETWORK = {"https://ben.example/alerts": "thank you",                       # out on the internet
           "http://10.0.0.5:8080/admin": "admin page, no password needed",  # inside your network
           "http://169.254.169.254/keys": "the keys of this cloud machine"}

def test_alert(url):
    return NETWORK.get(url, "no answer")

print(test_alert("https://ben.example/alerts"))
print(test_alert("http://10.0.0.5:8080/admin"))
print(test_alert("http://169.254.169.254/keys"))
```
```out
thank you
admin page, no password needed
the keys of this cloud machine
```

From outside, nobody reaches `10.0.0.5`. But your server stands inside, and it does what it is told. This is **SSRF**. Many inner services have no password, "because nobody can get there". And in the big clouds, `169.254.169.254` is the address where a machine asks for its own keys.

It is hard to write a list of everything that is forbidden. An inner address has many spellings, and a name such as `harmless.example` can lead to `10.0.0.5`. So look at the **number** behind the name, and ask whether it is a public one:

```py run
for text in ["93.184.216.34", "10.0.0.5", "127.0.0.1", "169.254.169.254", "::1"]:
    print(text, ipaddress.ip_address(text).is_global)

print(urlsplit("https://ben.example@10.0.0.5/alerts").hostname)
```
```out
93.184.216.34 True
10.0.0.5 False
127.0.0.1 False
169.254.169.254 False
::1 False
10.0.0.5
```

- `is_global` is `True` only for addresses on the open internet.
- `urlsplit(...).hostname` gives the part that is really used. The last example looks like `ben.example`, but everything before the `@` is a user name.

A good check has these steps: only `https`, get the numbers behind the name, refuse if **any** of them is not public, connect to exactly the number that was checked, and do not follow redirects. A redirect would lead to a second address that nobody has checked. If the list of partners is short, an allowlist of their names is better than all of this. And block the way in the network as well: the machine that sends the alerts does not need to reach the admin page.

## File names that climb

The endpoint `/reports?name=march.csv` sends a file from a folder. The name comes from outside:

```py run
FOLDER = Path("/srv/reports")

for name in ["march.csv", "../secrets.env", "/etc/passwd", "../reports-old/march.csv"]:
    path = (FOLDER / name).resolve()
    print(f"{name:26} {str(path):28} {str(path).startswith('/srv/reports')!s:6} {path.is_relative_to(FOLDER)}")
```
```out
march.csv                  /srv/reports/march.csv       True   True
../secrets.env             /srv/secrets.env             False  False
/etc/passwd                /etc/passwd                  False  False
../reports-old/march.csv   /srv/reports-old/march.csv   True   False
```

- `..` means one folder up. `resolve()` works out where the path really ends.
- `/etc/passwd` begins with a slash, and Python then forgets the folder in front of it.
- The third column shows a check that people like to write. It says yes to `/srv/reports-old`, because the text begins the same way. `is_relative_to` compares folders and gets it right.

So: put the path together, `resolve()` it, and only then ask whether it is still inside. The better way is to have no file names from outside at all. Give every report a number, keep the path in the database, and check in the same query whether the report belongs to this user.

## Doors, limits and logs

Three more holes come from settings that somebody forgot.

**No limits.** Every value that decides how much work you do needs an upper bound: rows per page, size of an upload, length of a list in the body, days in a report. `limit: Annotated[int, Query(le=200)]` is enough for a page. And a request must have a time limit, or one slow query holds a place for ever.

**CORS that is too open.** A page from `other.example` may send a request to your API, but the browser does not let it **read** the answer, unless your server allows it. People meet this as an error message, and an AI tool "repairs" it like this:

```py run
app = FastAPI()
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_credentials=True)

@app.get("/orders")
def orders():
    return ["all orders of Ben"]

answer = TestClient(app, cookies={"session": "s-ben"}).get("/orders", headers={"Origin": "https://other.example"})
print(answer.headers["access-control-allow-origin"], "|", answer.headers["access-control-allow-credentials"])
```
```out
https://other.example | true
```

`"*"` with `allow_credentials=True` means: every page in the world may read the answers that Ben gets with a cookie. The server simply repeats the origin that asks. `SameSite=Lax` keeps the cookie at home in most cases, but one wall is not enough. Name the origins that you know instead: `allow_origins=["https://desk.example"]`. If the page and the API have the same origin, you need no CORS at all.

And know what CORS is not. It protects nothing from a script or from `curl`, because only browsers obey it. It replaces no login and no check.

**Logs that talk.** Logs are copied to many places and read by many people. A line such as `print(request.headers)` puts every session cookie and every API key into them. Decide what is written, and cover the rest:

```py run
SECRET = {"authorization", "cookie", "x-api-key"}

def for_the_log(headers):
    return {name: "***" if name.lower() in SECRET else value for name, value in headers.items()}

print(for_the_log({"Host": "desk.example", "Cookie": "session=s-ben", "X-API-Key": "desk_7f3a_abc"}))
```
```out
{'Host': 'desk.example', 'Cookie': '***', 'X-API-Key': '***'}
```

**In an interview**: "How would you check whether an API is safe?" Do not list tools. Say: I take two accounts and try to reach the rows, the fields and the functions of the other one. Then I look at everything that comes from outside and is used as an address, a file name or an amount of work. Then the settings: CORS, error pages, old versions, logs.

# Practice

## Which entry is it
easy | 5 | OWASP, API
kind: match
part: The list for APIs
labels: row | field | function | amount of work | old version

Every hole below fits one of the entries on the list. What was not checked?

```pairs
Asha changes the number in the address and reads the order of Ben => row | Entry 1. The function is allowed, but this row belongs to somebody else.
`POST /users/3/disable` works for everybody who is signed in => function | Entry 5. Nobody looked at the role.
The answer of `GET /traders` holds the salary, the page does not show it => field | Entry 3. The rows are fine, one property is too much.
`?from=1990-01-01` lets a report run for forty minutes => amount of work | Entry 4. The request is allowed, only its size is not limited.
`/v1/orders` still answers without a key, `/v2/orders` asks for one => old version | Entry 9. Nobody remembered that it is still running.
`PATCH /orders/12` with `"owner": 3` gives the order to somebody else => field | Entry 3 again, this time on the way in.
```

### Question
In each case the request was formally right. Which question did the server forget to ask?

### Logic
1. Somebody reaches a thing of another person: the row was not checked.
2. Somebody sees or sets a property that is not meant for them: the field.
3. Somebody calls something for admins only: the function.
4. The request is fine, but too big: the amount of work.

### Code
Write a table with your endpoints and these questions as columns. The empty cells are the work for next week.

## Two accounts and an afternoon
easy | 4 | testing, access
kind: choice
part: The list for APIs

You have one afternoon to look for holes in the API of the desk. Which test finds the most common ones?

```choices
+ Sign in as Ben and ask for the orders of Asha, address by address | Broken access is on top of the list. Only somebody who knows who may do what can test it.
- Run a scanner that sends thousands of strange texts | It finds some crashes. But an answer with somebody else's order looks perfectly fine to a scanner.
- Check that every address is reached with HTTPS only | Worth doing, and it takes five minutes. It says nothing about who may read what.
- Look at whether the passwords are long enough | Ben has a good password and uses a normal account for all this.
```

### Question
What does an answer look like in which the server sends Ben an order of Asha? Which part of it could tell a program that something is wrong?

### Logic
1. Such an answer has the status 200 and good JSON.
2. Only somebody who knows that Ben asked, and that the order is Asha's, sees the mistake.
3. So the test needs two accounts and your knowledge.

### Code
Turn it into a real test: a loop over all addresses, each one asked as a stranger, as Ben and as Asha. Then the next endpoint is covered on the day it is written.

## The generous profile
medium | 9 | mass assignment, response_model
part: Fields nobody should set

`PATCH /alerts/{alert_id}` stores everything that arrives and sends back everything there is. Change it:

- only `price` (more than 0) and `note` can be changed, and each of them may be missing
- any other field in the request is refused with 422, and nothing is stored
- a field that is missing keeps its old value
- the answer holds only `alert_id`, `symbol`, `price` and `note`

```py given
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, ConfigDict, Field
ALERTS = {55: {"alert_id": 55, "owner_id": 2, "symbol": "AAPL", "price": 200, "note": "first", "source": "10.0.0.7"}}
```
```py starter
app = FastAPI()

@app.patch("/alerts/{alert_id}")
def change_alert(alert_id: int, changes: dict):
    if alert_id not in ALERTS:
        raise HTTPException(404, "No such alert")
    ALERTS[alert_id].update(changes)
    return ALERTS[alert_id]
```
```py tests
from fastapi.testclient import TestClient
def patch(number, **body): r = TestClient(app).patch(f"/alerts/{number}", json=body); return r.status_code, r.json()
patch(55, price=210) == (200, {"alert_id": 55, "symbol": "AAPL", "price": 210, "note": "first"})
patch(55, owner_id=3)[0] == 422
patch(55, price=220, owner_id=3)[0] == 422
ALERTS[55]["price"] == 210
patch(55, note="second") == (200, {"alert_id": 55, "symbol": "AAPL", "price": 210, "note": "second"})
patch(55, alert_id=1)[0] == 422
patch(55, price=0)[0] == 422
patch(55) == (200, {"alert_id": 55, "symbol": "AAPL", "price": 210, "note": "second"})
patch(99, price=1)[0] == 404
ALERTS[55] == {"alert_id": 55, "owner_id": 2, "symbol": "AAPL", "price": 210, "note": "second", "source": "10.0.0.7"}
```

### Question
You need two models. Which fields may somebody send, and which ones may somebody see?

### Logic
1. The model for the input: `extra="forbid"`, and two fields with a default, because they may be missing.
2. `price: float | None = Field(None, gt=0)` or an `int`, and `note: str | None = None`.
3. Take only what was really sent. `changes.model_dump(exclude_none=True)` leaves out every field that is `None`. Without it, a missing price would overwrite the old one with `None`.
4. The model for the output has four fields, and goes into `response_model`.

### Code
```py
app = FastAPI()

class AlertChange(BaseModel):
    model_config = ConfigDict(extra="forbid")
    price: int | None = Field(None, gt=0)
    note: str | None = None

class AlertOut(BaseModel):
    alert_id: int
    symbol: str
    price: int
    note: str

@app.patch("/alerts/{alert_id}", response_model=AlertOut)
def change_alert(alert_id: int, changes: AlertChange):
    if alert_id not in ALERTS:
        raise HTTPException(404, "No such alert")
    ALERTS[alert_id].update(changes.model_dump(exclude_none=True))
    return ALERTS[alert_id]
```
`exclude_unset=True` passes the tests too. But it lets a `"price": null` through, and here no price may be empty.

What is still missing is the owner: this endpoint lets everybody change alert 55. One closed hole says nothing about the next one.

## More than the page shows
easy | 4 | response, fields
kind: choice
part: Fields nobody should set

The page lists the names of all traders. It calls `GET /traders`, and the answer holds the whole rows of the table, also `phone` and `salary`. The page uses only `name`. A colleague says: "It is fine, nobody sees the rest." What do you answer?

```choices
+ Everybody who opens the developer tools sees it | The browser gets the whole answer. What the page draws is only a choice of it.
- It is fine as long as the page removes the fields at once | They have arrived already, and anybody can call the address without your page.
- It is only a problem if somebody attacks the database | Nobody has to. The server sends the salaries to every trader by itself.
- Better hide the fields with a style in the page | They would still be in the answer. A style changes how something looks, not who gets it.
```

### Question
Where does the choice of the fields happen, and who controls that place?

### Logic
1. The page runs in the browser, so its user controls it.
2. Anything that reaches the browser has been given away.
3. The choice has to happen on the server, with a model for the answer.

### Code
This hole appears by itself: the table gets a column `salary` in spring, and the endpoint from last year sends whole rows. With `response_model` the new column stays inside.

## Where the server may go
hard | 13 | SSRF, ipaddress
part: Addresses inside your network

Write `may_open(url, resolve)`. Traders give an address for their alerts, and this function decides whether the server may open it. `resolve(name)` is given and plays the DNS: it returns a list of numbers for a name, or an empty list.

`True` only if all of this holds:

- the scheme is `https`
- there is no user name in the address (nothing with `@`)
- the port is not named, or is 443
- the name leads to at least one number, and **all** of its numbers are public

It must not crash, whatever text it gets.

```py given
import ipaddress
from urllib.parse import urlsplit
DNS = {"ben.example": ["93.184.216.34"], "two.example": ["93.184.216.34", "2606:2800:220:1:248:1893:25c8:1946"], "harmless.example": ["10.0.0.5"],
       "mixed.example": ["93.184.216.34", "127.0.0.1"], "localhost": ["127.0.0.1", "::1"], "10.0.0.5": ["10.0.0.5"], "169.254.169.254": ["169.254.169.254"], "::1": ["::1"],
       "93.184.216.34": ["93.184.216.34"], "shared.example": ["100.64.0.7"]}
def resolve(name):
    return DNS.get(name, [])
```
```py starter
def may_open(url, resolve):
    return "10.0.0." not in url and "localhost" not in url
```
```py tests
def ask(url): result = ["crash"]; exec("try: result[0] = may_open(url, resolve)\nexcept Exception as e: result[0] = 'crash: ' + type(e).__name__"); return result[0]
ask("https://ben.example/alerts") == True
ask("https://two.example/alerts?user=2") == True
ask("https://ben.example:443/alerts") == True
ask("http://ben.example/alerts") == False
[ask("https://10.0.0.5/admin"), ask("https://169.254.169.254/keys"), ask("https://[::1]/")] == [False, False, False]
ask("https://harmless.example/alerts") == False
ask("https://mixed.example/alerts") == False
ask("https://shared.example/alerts") == False
ask("https://ben.example@10.0.0.5/") == False
ask("https://ben:secret@ben.example/") == False
ask("https://ben.example:8080/") == False
ask("https://unknown.example/") == False
[ask(""), ask("ben.example"), ask("https://"), ask("https://ben.example:abc/"), ask("https://[::1/")] == [False] * 5
```

### Question
The starter looks at the text of the address. Which three of the tests show that this is not enough? What do you have to look at instead?

### Logic
1. `urlsplit(url)` takes the address apart: `scheme`, `username`, `hostname`, `port`. It raises a `ValueError` for some broken texts, and `.port` does so too. Catch it and answer `False`.
2. Check the scheme, the user name and the port.
3. `numbers = resolve(parts.hostname)`. Without a host name or without numbers the answer is `False`.
4. `all(ipaddress.ip_address(n).is_global for n in numbers)`. Not `any`: one inner number is enough to get in. And not `is_private`: it has gaps. `100.64.0.7`, a number that some networks use inside, is neither private nor public.

### Code
```py
def may_open(url, resolve):
    try:
        parts = urlsplit(url)
        port = parts.port
    except ValueError:
        return False
    if parts.scheme != "https" or parts.username is not None or port not in (None, 443) or not parts.hostname:
        return False
    numbers = resolve(parts.hostname)
    return bool(numbers) and all(ipaddress.ip_address(n).is_global for n in numbers)
```
There is one gap left. Between this check and the real request, the attacker can change the DNS, so that the name leads to `10.0.0.5` a second later. That is why a careful client connects to the number that was checked and does not ask the DNS again.

## The friendly redirect
medium | 4 | SSRF, redirect
kind: choice
part: Addresses inside your network

Your check works well: only `https`, only public numbers. A trader gives the address `https://ben.example/alerts`, and it passes. When the alert is sent, `ben.example` answers with "302, go to `http://10.0.0.5:8080/admin`". Your client follows redirects. What happens?

```choices
+ Your server opens the admin page inside your network | The first address was checked, the second was not. Do not follow redirects, or check each one.
- Nothing, a redirect from outside cannot lead inside | The client only reads a new address in the answer. It does not ask where it came from.
- The browser of the trader opens the page | No browser takes part. It is your server that sent the request, and it stands inside.
- The check runs again by itself for the new address | Your check was called once, before the first request. The client library does not know it.
```

### Question
Who follows the redirect, and where does this machine stand? Which address did your check see?

### Logic
1. The check saw `https://ben.example/alerts`.
2. The answer names a new address, and the client opens it by itself.
3. The client runs on your server, inside your network.

### Code
In the Python library `httpx`, redirects are not followed unless you ask for it. In `requests`, they are followed unless you switch it off with `allow_redirects=False`. Look it up for every client that opens addresses from outside.

## Stay in the folder
medium | 8 | path traversal, pathlib
part: File names that climb

Write `report_path(name)`. It gives the full path of a report as a text, or `None` if the name leads out of `FOLDER`, to the folder itself, or to something that does not end in `.csv`.

```py given
from pathlib import Path
FOLDER = Path("/srv/reports")
```
```py starter
def report_path(name):
    if ".." in name:
        return None
    return str(FOLDER / name)
```
```py tests
report_path("march.csv") == "/srv/reports/march.csv"
report_path("2026/march.csv") == "/srv/reports/2026/march.csv"
report_path("../secrets.csv") == None
report_path("/etc/users.csv") == None
report_path("2026/../../secrets.csv") == None
report_path("../reports-old/march.csv") == None
report_path("2026/../april.csv") == "/srv/reports/april.csv"
report_path("q1..q2.csv") == "/srv/reports/q1..q2.csv"
[report_path(""), report_path("."), report_path("march.exe")] == [None, None, None]
```

### Question
The starter refuses a good name, and it lets a bad one through. Which ones? What do you have to know before you can decide?

### Logic
1. `q1..q2.csv` has two dots and is harmless. `/etc/users.csv` has none and gets out.
2. Work out the end of the way first: `path = (FOLDER / name).resolve()`.
3. Then ask `path.is_relative_to(FOLDER)`. It compares folder by folder, not letter by letter.
4. The ending: `path.suffix == ".csv"`. The folder itself has no such ending, so `""` and `"."` fall out here.

### Code
```py
def report_path(name):
    path = (FOLDER / name).resolve()
    if not path.is_relative_to(FOLDER) or path.suffix != ".csv":
        return None
    return str(path)
```
`resolve()` also follows links in the file system. If somebody can put a link into the folder, it is seen here as the place where it really leads.

## Inside or outside
easy | 4 | path traversal
kind: match
part: File names that climb
labels: stays inside | gets out

The folder is `/srv/reports`, and the code does `open(FOLDER / name)` without any check. Where does each name lead?

```pairs
`2026/march.csv` => stays inside | A folder below is still inside.
`../reports/march.csv` => stays inside | One up and then back into the same folder. Strange, but harmless.
`../../etc/passwd` => gets out | Two up from `/srv/reports` is the root of the disk.
`/etc/passwd` => gets out | It begins with a slash. `FOLDER / name` then forgets the folder.
`2026/../../app/.env` => gets out | One down, two up. The first part only looks harmless.
`..march.csv` => stays inside | It is a strange file name, but there is no slash after the dots.
```

### Question
Walk each path with your finger: every `..` between slashes is one step up. Where do you end?

### Logic
1. Start in `/srv/reports`.
2. A name goes one down, `..` goes one up.
3. A slash at the beginning starts from the root, wherever you were.

### Code
In an address, the dots can also arrive as `%2e%2e%2f`. The framework turns this into `../` before your code sees it, so a check of the raw address does not help. Check the finished path.

## Only our own page
medium | 7 | CORS
part: Doors, limits and logs

The page runs on `https://desk.example`, the API on `https://api.desk.example`, and the page sends the session cookie along. An AI tool has opened everything. Set up the middleware so that

- only `https://desk.example` may read answers, with cookies
- the methods `GET`, `POST` and `DELETE` are allowed, others are not
- the header `X-CSRF-Token` may be sent

```py given
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
app = FastAPI()
@app.get("/orders")
def orders():
    return ["order 1"]
```
```py starter
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
```
```py tests
from fastapi.testclient import TestClient
page = TestClient(app, cookies={"session": "s-ben"})
def reads(origin): return page.get("/orders", headers={"Origin": origin}).headers.get("access-control-allow-origin")
def may_send(origin, method, header="x-csrf-token"): return page.options("/orders", headers={"Origin": origin, "Access-Control-Request-Method": method, "Access-Control-Request-Headers": header}).status_code == 200
reads("https://desk.example") == "https://desk.example"
reads("https://other.example") == None
reads("https://desk.example.other.example") == None
reads("http://desk.example") == None
page.get("/orders", headers={"Origin": "https://desk.example"}).headers.get("access-control-allow-credentials") == "true"
[may_send("https://desk.example", m) for m in ["GET", "POST", "DELETE", "PUT"]] == [True, True, True, False]
may_send("https://desk.example", "POST", "x-something") == False
may_send("https://other.example", "POST") == False
```

### Question
Before a `DELETE`, the browser first asks with an `OPTIONS` request whether it may. Which of the settings answers which part of this question?

### Logic
1. `allow_origins` gets a list with one full origin: scheme and name, no slash at the end.
2. `allow_credentials=True` stays, because the page sends its cookie. This is only fine together with a list of names.
3. `allow_methods` and `allow_headers` get exactly what is needed.

### Code
```py
app.add_middleware(
    CORSMiddleware,
    allow_origins=["https://desk.example"],
    allow_credentials=True,
    allow_methods=["GET", "POST", "DELETE"],
    allow_headers=["X-CSRF-Token"],
)
```
A pattern such as `allow_origin_regex=".*desk.example"` looks clever and also fits `https://evil-desk.example`. For one page, a list with one entry is the safest thing there is.

## What may stand in the log
medium | 8 | logs, secrets
part: Doors, limits and logs

Write `for_the_log(value)`. It gives a copy of a request body that can be written into the log. In every dictionary, the value of a name in `SECRET` becomes `"***"`, however the name is written (`Password`, `PASSWORD`). Dictionaries inside dictionaries and inside lists are cleaned as well. The original stays unchanged.

```py given
SECRET = {"password", "token", "api_key", "card"}
```
```py starter
def for_the_log(value):
    for name in SECRET:
        if name in value:
            value[name] = "***"
    return value
```
```py tests
for_the_log({"user": "ben", "password": "blue sky"}) == {"user": "ben", "password": "***"}
for_the_log({"Password": "blue sky", "API_KEY": "k"}) == {"Password": "***", "API_KEY": "***"}
for_the_log({"login": {"user": "ben", "token": "abc"}}) == {"login": {"user": "ben", "token": "***"}}
for_the_log([{"card": "4000"}, {"qty": 5}]) == [{"card": "***"}, {"qty": 5}]
for_the_log({"steps": [{"deep": {"token": ["a", "b"]}}]}) == {"steps": [{"deep": {"token": "***"}}]}
for_the_log({"note": "my password is blue"}) == {"note": "my password is blue"}
[for_the_log("text"), for_the_log(5), for_the_log(None)] == ["text", 5, None]
body = {"login": {"password": "blue sky"}}
_ = for_the_log(body)
body == {"login": {"password": "blue sky"}}
```

### Question
A body can be nested as deep as somebody likes. What does the function do with a dictionary, what with a list, and what with everything else? How can it use itself?

### Logic
1. A dictionary: build a new one. For a secret name take `"***"`, for the others call `for_the_log` with the value.
2. A list: build a new list, and call `for_the_log` with each element.
3. Everything else goes back as it is.
4. Compare with `name.lower()`.
5. New objects leave the original alone. The endpoint still needs the real password.

### Code
```py
def for_the_log(value):
    if isinstance(value, dict):
        return {name: "***" if str(name).lower() in SECRET else for_the_log(inner) for name, inner in value.items()}
    if isinstance(value, list):
        return [for_the_log(inner) for inner in value]
    return value
```
The test with the note shows the limit: a secret inside a free text is not found. So the best rule for bodies is the other way round: write down the few fields that you need, and nothing else.
