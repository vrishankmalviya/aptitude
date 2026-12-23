---
title: Your first endpoints
about: Take a value from the address, receive new data, and answer with a real error
minutes: 25
---

A website is a collection of endpoints. One shows an alert, one saves a new alert, one says that there is no such alert. After this module you can write all three. Every feature in the rest of the course is built from these parts.

| Word | In plain words |
|---|---|
| path parameter | the part of an address that changes, such as the 55 in `/alerts/55` |
| query | options at the end of an address, behind a `?` |
| type hint | a note in the code that says what kind of value is meant, such as `int` |
| POST | the kind of request that makes something new |
| model | a description of the data that has to arrive |
| status code | a number in every response that says how it went |

## Values from the address

These two lines you know from the last module. They belong at the top of every example here, so they are not repeated:

```py given
from fastapi import FastAPI
from fastapi.testclient import TestClient
```

There can be hundreds of alerts, but you do not need hundreds of endpoints. One is enough, if its address has a gap:

```py run
app = FastAPI()
ALERTS = {55: "AAPL above 200", 56: "MSFT above 400"}

@app.get("/alerts/{alert_id}")
def show(alert_id: int):
    return ALERTS[alert_id]

browser = TestClient(app)
print(browser.get("/alerts/55").json())
print(browser.get("/alerts/56").json())
```
```out
AAPL above 200
MSFT above 400
```

- `{alert_id}` in curly brackets is the gap. Whatever stands there in the request is handed to the function. This is a **path parameter**. The path is the part of the address after the name of the site.
- `alert_id` in the function has the same name as the gap. That is how the two find each other.
- `: int` behind it is a **type hint**, a note that says: this is a whole number.

Why does the note matter? Everything in an address is text, also the 55. FastAPI reads the note and turns the text into a number. Look at the difference:

```py run
app = FastAPI()

@app.get("/double/{price}")
def double(price: int):
    return price * 2

@app.get("/double-text/{price}")
def double_text(price):
    return price * 2

browser = TestClient(app)
print(browser.get("/double/21").json())
print(browser.get("/double-text/21").json())
```
```out
42
2121
```

In the second function `price` is still the text "21", and Python repeats a text when you multiply it by 2. On a real website the mistake is quieter: `ALERTS["55"]` finds nothing, because the key in the dictionary is the number 55.

The note does one more thing. `/double/abc` is refused before your function starts, because `abc` is no whole number.

The second way to put a value into an address is the **query**: options behind a question mark. `/signals?limit=3` means "the signals, but only three".

```py run
app = FastAPI()
SIGNALS = ["AAPL", "NVDA", "GLD", "MSFT"]

@app.get("/signals")
def signals(limit: int = 2):
    return SIGNALS[:limit]

browser = TestClient(app)
print(browser.get("/signals").json())
print(browser.get("/signals?limit=3").json())
```
```out
['AAPL', 'NVDA']
['AAPL', 'NVDA', 'GLD']
```

- `limit` has no gap in the address. So FastAPI looks for it behind the question mark.
- `= 2` is the **default**, the value that counts when nothing was sent. A parameter without a default has to be sent.
- `SIGNALS[:limit]` gives the first `limit` entries of the list.

Some options have no good default. A filter is used, or it is not used. "Not used" is written as `None`:

```py run
app = FastAPI()
SIGNALS = [
    {"symbol": "AAPL", "rule": "breakout"},
    {"symbol": "NVDA", "rule": "volume"},
    {"symbol": "GLD", "rule": "breakout"},
]

@app.get("/signals")
def signals(rule: str | None = None):
    if rule is None:
        return SIGNALS
    return [s for s in SIGNALS if s["rule"] == rule]

browser = TestClient(app)
print(len(browser.get("/signals").json()), "signals without a filter")
print(browser.get("/signals?rule=breakout").json())
```
```out
3 signals without a filter
[{'symbol': 'AAPL', 'rule': 'breakout'}, {'symbol': 'GLD', 'rule': 'breakout'}]
```

- `str | None` reads "a text, or nothing". `= None` makes "nothing" the default.
- The last line of the function is a loop in one line: take every `s` from `SIGNALS`, and keep it if its rule is the one we want. It does the same as an empty list, a `for`, an `if` and an `append`. You will see this form often.

## Send data to the server

So far the browser only wanted to see something. That is what `GET` is for. To make something new it sends a `POST`. The new data does not stand in the address. It travels inside the request, in a part called the **body**, as JSON.

The server has to know what to expect. You describe it with a **model**. A model is like a printed form with labelled boxes: if a box is empty or something wrong stands in it, the form goes back before anybody works on it.

```py run
from pydantic import BaseModel

app = FastAPI()
ALERTS = []

class NewAlert(BaseModel):
    symbol: str
    price: float

@app.post("/alerts")
def create(alert: NewAlert):
    ALERTS.append({"symbol": alert.symbol, "price": alert.price})
    return {"saved": alert.symbol}

browser = TestClient(app)
answer = browser.post("/alerts", json={"symbol": "AAPL", "price": 200})
print(answer.json())
print(ALERTS)
```
```out
{'saved': 'AAPL'}
[{'symbol': 'AAPL', 'price': 200.0}]
```

- `class NewAlert(BaseModel):` begins the form. A **class** describes what all things of one kind have. Here: every new alert has a `symbol`, which is text, and a `price`, which is a number. `float` is a number that may have decimals.
- `BaseModel` comes from the library Pydantic, which FastAPI brings along. It does the checking.
- `@app.post` in place of `@app.get`: this function answers `POST /alerts`.
- `alert: NewAlert` says to FastAPI: take the body, compare it with the form, and hand it to me as `alert`.
- `alert.symbol` is one box of the form. With a model you write a dot, with a dictionary you write brackets.
- `json=` in the last part belongs to the browser. It puts the dictionary into the body, as the frontend would do.

A box can have a default too. With `note: str = ""` in the model, the note may be left out, and it is empty then.

> When your backend runs, open the address `/docs` in your browser. FastAPI makes this page by itself. It lists all your endpoints, with a button to try each one.

## When something is wrong

Every response carries a number, the **status code**. It says how it went, in a way that a program can read. Four of them are enough for now:

- **200** means: fine, here is the answer. You get it when your function ends in the normal way.
- **404** means: there is no such thing.
- **422** means: I understand the request, but a value is missing or wrong.
- **500** means: the program itself has failed. The user can do nothing about it.

Here is the same question answered in two ways. Somebody asks for alert 99, which does not exist:

```py run
from fastapi import HTTPException

app = FastAPI()
ALERTS = {55: "AAPL above 200"}

@app.get("/words/{alert_id}")
def with_words(alert_id: int):
    if alert_id not in ALERTS:
        return {"error": "No such alert"}
    return ALERTS[alert_id]

@app.get("/code/{alert_id}")
def with_code(alert_id: int):
    if alert_id not in ALERTS:
        raise HTTPException(404, "No such alert")
    return ALERTS[alert_id]

browser = TestClient(app)
for address in ["/words/99", "/code/99"]:
    answer = browser.get(address)
    print(address, "->", answer.status_code, answer.json())
```
```out
/words/99 -> 200 {'error': 'No such alert'}
/code/99 -> 404 {'detail': 'No such alert'}
```

Both say "No such alert". But the first one says it with a 200, "fine". The page looks at the number, not at the words. So it goes on as if everything had worked, and shows "Saved" although nothing was saved. AI-written code has this mistake often.

- `raise` stops the function at this line and reports an error. The lines below it do not run.
- `HTTPException(404, "...")` is an error that FastAPI understands. The number becomes the status code, and the text is sent as `detail`.

And if you forget to check? Then `ALERTS[99]` fails with a Python error, and the user gets a 500.

The 422 is the one you get without writing anything. The model checks what arrives:

```py run
from pydantic import BaseModel

app = FastAPI()

class NewAlert(BaseModel):
    symbol: str
    price: float

@app.post("/alerts")
def create(alert: NewAlert):
    return "saved"

browser = TestClient(app)
print(browser.post("/alerts", json={"symbol": "AAPL", "price": 200}).status_code)

answer = browser.post("/alerts", json={"symbol": "AAPL"})
problem = answer.json()["detail"][0]
print(answer.status_code, problem["loc"], problem["msg"])
```
```out
200
422 ['body', 'price'] Field required
```

The price is missing, so `create` never ran. The response says where the problem is, in the `body`, in the field `price`, and what it is: "Field required". When one of your own requests is refused with 422, look at these two values first.

A model checks the kind of a value, not its sense. -5 is a number, so it passes as a price. Rules like that you write yourself, with an `if` and a `raise`.

# Practice

## One user by number
easy | 5 | path parameter, type hint
part: Values from the address

`USERS` holds three people under their numbers. Change the endpoint so that `/users/2` answers with the name of user 2, and `/users/3` with the name of user 3.

```py starter
from fastapi import FastAPI

app = FastAPI()
USERS = {1: "Mia", 2: "Ben", 3: "Asha"}

@app.get("/users")
def name():
    return "?"
```
```py tests
from fastapi.testclient import TestClient
browser = TestClient(app)
browser.get("/users/2").json() == "Ben"
browser.get("/users/3").json() == "Asha"
USERS[4] = "Noor"
browser.get("/users/4").json() == "Noor"
```

### Question
The number stands in the address. How does it get from there into the function, and how do you find the name with it?

### Logic
1. Give the address a gap: `/users/` and then a name in curly brackets.
2. The function gets a parameter with the same name. The keys of `USERS` are numbers, so say that this one is a whole number.
3. Look the name up in the dictionary and return it.

### Code
```py
from fastapi import FastAPI

app = FastAPI()
USERS = {1: "Mia", 2: "Ben", 3: "Asha"}

@app.get("/users/{user_id}")
def name(user_id: int):
    return USERS[user_id]
```
You could call the parameter `x`, and it would work. A name that says what it is helps the next person who reads it, and that is often you.

## The alert that is never found
easy | 5 | type hint, bug
kind: bug
part: Values from the address

Alert 55 exists. Still, the answer to `/alerts/55` is "nothing found", and it is the same for every other number. Click the line that is wrong, then fix it.

```py buggy
from fastapi import FastAPI

app = FastAPI()
ALERTS = {55: "AAPL above 200", 56: "MSFT above 400"}

@app.get("/alerts/{alert_id}")
def show(alert_id):  #!bug
    if alert_id in ALERTS:
        return ALERTS[alert_id]
    return "nothing found"
```
```py tests
from fastapi.testclient import TestClient
browser = TestClient(app)
browser.get("/alerts/55").json() == "AAPL above 200"
browser.get("/alerts/56").json() == "MSFT above 400"
browser.get("/alerts/99").json() == "nothing found"
```

### Question
What exactly does `alert_id` contain when somebody asks for `/alerts/55`? Compare it with the keys of the dictionary.

### Logic
1. Everything in an address is text. Without a note it stays text.
2. So the function looks for "55", and the dictionary only knows 55.
3. A type hint tells FastAPI to turn the text into a whole number.

### Code
```py
from fastapi import FastAPI

app = FastAPI()
ALERTS = {55: "AAPL above 200", 56: "MSFT above 400"}

@app.get("/alerts/{alert_id}")
def show(alert_id: int):
    if alert_id in ALERTS:
        return ALERTS[alert_id]
    return "nothing found"
```
There was no error message, and that is typical. When something that exists cannot be found, look first at whether you compare a number with a text.

## Alerts for one symbol
easy | 7 | query, None
part: Values from the address

`/alerts` shows all alerts. Add an option: `/alerts?symbol=AAPL` shows only the alerts for that symbol. Without the option it still shows all.

```py starter
from fastapi import FastAPI

app = FastAPI()
ALERTS = [
    {"id": 55, "symbol": "AAPL"},
    {"id": 56, "symbol": "MSFT"},
    {"id": 57, "symbol": "AAPL"},
]

@app.get("/alerts")
def alerts():
    return ALERTS
```
```py tests
from fastapi.testclient import TestClient
browser = TestClient(app)
ids = lambda address: [a["id"] for a in browser.get(address).json()]
ids("/alerts") == [55, 56, 57]
ids("/alerts?symbol=AAPL") == [55, 57]
ids("/alerts?symbol=MSFT") == [56]
ids("/alerts?symbol=GLD") == []
```

### Question
The symbol may be there or not. What does the function get when it is not there, and what should it return then?

### Logic
1. A parameter without a gap in the address comes from the query. Its name is the word in front of the `=`.
2. It may be missing, so its default is `None`.
3. If it is `None`, return everything.
4. Otherwise return only the entries whose `symbol` fits.

### Code
```py
from fastapi import FastAPI

app = FastAPI()
ALERTS = [
    {"id": 55, "symbol": "AAPL"},
    {"id": 56, "symbol": "MSFT"},
    {"id": 57, "symbol": "AAPL"},
]

@app.get("/alerts")
def alerts(symbol: str | None = None):
    if symbol is None:
        return ALERTS
    return [a for a in ALERTS if a["symbol"] == symbol]
```
For a symbol without alerts the answer is an empty list, and that is right. "There are none" is a normal answer to a search, not an error.

## Show it or make it
easy | 3 | GET, POST
kind: match
part: Send data to the server
labels: GET | POST

Which kind of request does the browser send?

```pairs
Show the list of alerts => GET | Nothing changes on the server.
Save a new alert => POST | Afterwards there is one more alert.
Look for signals of NVDA => GET | A search only looks. The symbol goes into the query.
Create an account for Asha => POST | Afterwards there is one more account.
Open the page of alert 55 => GET | It is there already and is only shown.
Add a symbol to the watchlist => POST | Afterwards the list is longer.
```

### Question
Ask for each line: is there something new on the server afterwards?

### Logic
1. If the request only shows what is there, it is a GET.
2. If something new comes into being, it is a POST.

### Code
Changing and removing have kinds of their own. They come in the next module.

## Complete the form
easy | 5 | Pydantic, model
part: Send data to the server

People can add a symbol to their watchlist and write a note to it. The endpoint is ready, but the model `NewItem` is not. A `symbol` has to be there. A `note` is a text that may be left out, and then it is empty.

```py starter
from fastapi import FastAPI
from pydantic import BaseModel

app = FastAPI()
WATCHLIST = []

class NewItem(BaseModel):
    symbol: str

@app.post("/watchlist")
def add(item: NewItem):
    entry = {"symbol": item.symbol, "note": item.note}
    WATCHLIST.append(entry)
    return entry
```
```py tests
from fastapi.testclient import TestClient
browser = TestClient(app)
browser.post("/watchlist", json={"symbol": "AAPL", "note": "news on Friday"}).json() == {"symbol": "AAPL", "note": "news on Friday"}
browser.post("/watchlist", json={"symbol": "GLD"}).json() == {"symbol": "GLD", "note": ""}
browser.post("/watchlist", json={"note": "the symbol is missing"})
len(WATCHLIST) == 2
```

### Question
The form has one box so far. Which one is missing, what kind of value belongs into it, and what is in it when nobody fills it in?

### Logic
1. A box is one line in the class: name, colon, kind of value.
2. A box that may stay empty gets a default, with `=` behind the kind.
3. An empty text is `""`. The box for the symbol stays as it is, because it has to be filled in.

### Code
```py
from fastapi import FastAPI
from pydantic import BaseModel

app = FastAPI()
WATCHLIST = []

class NewItem(BaseModel):
    symbol: str
    note: str = ""

@app.post("/watchlist")
def add(item: NewItem):
    entry = {"symbol": item.symbol, "note": item.note}
    WATCHLIST.append(entry)
    return entry
```
A model is also the best description of your backend. Whoever builds the page can read in it what has to be sent.

## Save a new alert
medium | 8 | POST, model
part: Send data to the server

The list of alerts can be shown, but nobody can add one yet. Write the endpoint for `POST /alerts`:

- It receives a `NewAlert`.
- It puts a dictionary with `symbol` and `price` at the end of `ALERTS`.
- It answers with the number of alerts there are now, for example `{"alerts": 2}`.

```py starter
from fastapi import FastAPI
from pydantic import BaseModel

app = FastAPI()
ALERTS = [{"symbol": "AAPL", "price": 200.0}]

class NewAlert(BaseModel):
    symbol: str
    price: float

@app.get("/alerts")
def show():
    return ALERTS

# your endpoint for POST /alerts
```
```py tests
from fastapi.testclient import TestClient
browser = TestClient(app)
browser.post("/alerts", json={"symbol": "NVDA", "price": 140}).json() == {"alerts": 2}
ALERTS[-1] == {"symbol": "NVDA", "price": 140.0}
browser.post("/alerts", json={"symbol": "GLD", "price": 180.5}).json() == {"alerts": 3}
browser.get("/alerts").json() == [{"symbol": "AAPL", "price": 200.0}, {"symbol": "NVDA", "price": 140.0}, {"symbol": "GLD", "price": 180.5}]
```

### Question
Two functions may have the same address, if one answers GET and the other POST. What does the new one receive, what does it do with it, and what does it give back?

### Logic
1. The label says `post` and has the same address as the one above.
2. The function has one parameter, and its type hint is the model.
3. Read the two fields with a dot, and put them into a dictionary. `append` adds it to the end of the list.
4. Count the list after that, not before.

### Code
```py
from fastapi import FastAPI
from pydantic import BaseModel

app = FastAPI()
ALERTS = [{"symbol": "AAPL", "price": 200.0}]

class NewAlert(BaseModel):
    symbol: str
    price: float

@app.get("/alerts")
def show():
    return ALERTS

@app.post("/alerts")
def create(alert: NewAlert):
    ALERTS.append({"symbol": alert.symbol, "price": alert.price})
    return {"alerts": len(ALERTS)}
```
Something is missing here that will keep you busy for the rest of the course: nobody has written down whose alert it is.

## Which number comes back
easy | 4 | status codes
kind: match
part: When something is wrong
labels: 200 | 404 | 422

This is the backend:

```py
ALERTS = {55: "AAPL above 200", 56: "MSFT above 400"}

@app.get("/alerts/{alert_id}")
def show(alert_id: int):
    if alert_id not in ALERTS:
        raise HTTPException(404, "No such alert")
    return ALERTS[alert_id]
```

Which status code does the browser get for each address?

```pairs
`/alerts/55` => 200 | Alert 55 exists, and the function ends in the normal way.
`/alerts/99` => 404 | 99 is a whole number, but no alert has it. Your `raise` sends the code.
`/alerts/abc` => 422 | This is no whole number, so the function never starts.
`/alert/55` => 404 | The s is missing. No function has this address, and FastAPI says so.
`/alerts/5.5` => 422 | A number, but not a whole one, and `int` asks for a whole one.
```

### Question
Follow each address through the code. Does a function fit? Does the value fit? Does the alert exist?

### Logic
1. No label with this address: 404, from FastAPI.
2. The address fits, but the value is of the wrong kind: 422, also from FastAPI.
3. The value fits, but there is no such alert: 404, from your own line.
4. Everything fits: 200.

### Code
Two of the lines give a 404 for different reasons. The text in `detail` tells them apart: FastAPI writes "Not Found", you wrote "No such alert".

## There is no alert 99
easy | 5 | HTTPException, 404
part: When something is wrong

For an alert that does not exist, this endpoint fails with a Python error. Make it answer with the status code 404 and the text "No such alert".

```py starter
from fastapi import FastAPI, HTTPException

app = FastAPI()
ALERTS = {55: "AAPL above 200", 56: "MSFT above 400"}

@app.get("/alerts/{alert_id}")
def show(alert_id: int):
    return ALERTS[alert_id]
```
```py tests
from fastapi.testclient import TestClient
browser = TestClient(app)
browser.get("/alerts/55").json() == "AAPL above 200"
browser.get("/alerts/99").status_code == 404
browser.get("/alerts/99").json() == {"detail": "No such alert"}
```

### Question
Before the function takes the alert out of the dictionary, it has to know whether it is there. What does it do if not?

### Logic
1. `if alert_id not in ALERTS:` asks the question.
2. A `return` would send a 200 with it. An error is raised, not returned.
3. After the `raise` nothing below runs, so the last line stays as it is.

### Code
```py
from fastapi import FastAPI, HTTPException

app = FastAPI()
ALERTS = {55: "AAPL above 200", 56: "MSFT above 400"}

@app.get("/alerts/{alert_id}")
def show(alert_id: int):
    if alert_id not in ALERTS:
        raise HTTPException(404, "No such alert")
    return ALERTS[alert_id]
```
Check first, then work. Nearly every endpoint in this course has this form: some lines that refuse, and below them the line that does the job.

## A price that makes no sense
medium | 7 | HTTPException, 422
part: When something is wrong

Somebody saved an alert for a price of 0, and it never fires. The model lets it through, because 0 is a number. Extend `create`: if the price is not above 0, the answer has the status code 422 and the text "The price must be above 0", and nothing is saved.

```py starter
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel

app = FastAPI()
ALERTS = []

class NewAlert(BaseModel):
    symbol: str
    price: float

@app.post("/alerts")
def create(alert: NewAlert):
    ALERTS.append({"symbol": alert.symbol, "price": alert.price})
    return {"alerts": len(ALERTS)}
```
```py tests
from fastapi.testclient import TestClient
browser = TestClient(app)
send = lambda price: browser.post("/alerts", json={"symbol": "AAPL", "price": price})
send(200).json() == {"alerts": 1}
send(0).status_code == 422
send(-5).json() == {"detail": "The price must be above 0"}
len(ALERTS) == 1
send(0.01).json() == {"alerts": 2}
```

### Question
Which prices are not allowed, and at which point of the function do you have to find out?

### Logic
1. "Not above 0" means 0 itself and everything below it.
2. The check comes first. If it stood below the `append`, the bad alert would already be saved.
3. Raise the error with the number and the text from the task.

### Code
```py
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel

app = FastAPI()
ALERTS = []

class NewAlert(BaseModel):
    symbol: str
    price: float

@app.post("/alerts")
def create(alert: NewAlert):
    if alert.price <= 0:
        raise HTTPException(422, "The price must be above 0")
    ALERTS.append({"symbol": alert.symbol, "price": alert.price})
    return {"alerts": len(ALERTS)}
```
The page may check this as well and say so before anything is sent. That is friendly. The check here is the one that counts, because requests can be sent without the page.

## The whole watchlist
medium | 10 | GET, POST, 404
part: When something is wrong

Now put everything together. `NOTES` holds the watchlist: under each symbol there is a note. Write the two missing endpoints:

- `GET /watchlist/{symbol}` answers with `{"symbol": "AAPL", "note": "news on Friday"}`. If the symbol is not on the list, the status code is 404.
- `POST /watchlist` receives a `NewItem`, saves the note under the symbol, and answers with the same kind of dictionary.

```py starter
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel

app = FastAPI()
NOTES = {"AAPL": "news on Friday"}

class NewItem(BaseModel):
    symbol: str
    note: str = ""

@app.get("/watchlist")
def symbols():
    return list(NOTES)

# GET /watchlist/{symbol}

# POST /watchlist
```
```py tests
from fastapi.testclient import TestClient
browser = TestClient(app)
browser.get("/watchlist/AAPL").json() == {"symbol": "AAPL", "note": "news on Friday"}
browser.get("/watchlist/GLD").status_code == 404
browser.post("/watchlist", json={"symbol": "GLD", "note": "falls when rates rise"}).json() == {"symbol": "GLD", "note": "falls when rates rise"}
browser.get("/watchlist/GLD").json() == {"symbol": "GLD", "note": "falls when rates rise"}
browser.post("/watchlist", json={"note": "the symbol is missing"}).status_code == 422
browser.get("/watchlist").json() == ["AAPL", "GLD"]
```

### Question
Two endpoints, each about four lines. For each one: where does the value come from, what can be wrong, and what is the answer?

### Logic
1. In the first one the symbol comes from the address. It is text, so its type hint is `str`.
2. Not in `NOTES`: raise the 404. Otherwise build the dictionary from the symbol and its note.
3. In the second one the values come from the body, through the model.
4. `NOTES[item.symbol] = item.note` saves the note under the symbol.
5. The 422 for a missing symbol comes by itself.

### Code
```py
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel

app = FastAPI()
NOTES = {"AAPL": "news on Friday"}

class NewItem(BaseModel):
    symbol: str
    note: str = ""

@app.get("/watchlist")
def symbols():
    return list(NOTES)

@app.get("/watchlist/{symbol}")
def one(symbol: str):
    if symbol not in NOTES:
        raise HTTPException(404, "Not on the watchlist")
    return {"symbol": symbol, "note": NOTES[symbol]}

@app.post("/watchlist")
def add(item: NewItem):
    NOTES[item.symbol] = item.note
    return {"symbol": item.symbol, "note": item.note}
```
This is a small but complete backend: show all, show one, add one, and refuse what is wrong. It has one watchlist for the whole world. How it becomes one per person is what the next modules are about.
