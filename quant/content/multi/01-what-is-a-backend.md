---
title: What a backend is
about: What happens between a click and the answer, and your first small backend
minutes: 20
---

Your website works for one person. At the end of this course it works for many: people sign in, each of them sees their own data, and an admin manages it. You do not need to know anything about servers to start. In this module you follow one click from the browser to the server and back, and you write your first small program that answers a browser.

Every module uses the same small, made-up website as its example, the **alert desk**. It has a watchlist, price alerts ("tell me when AAPL is above 200") and a list of trading signals. Today it knows only one person. Three people want to use it: **Mia** runs it and will be the admin, **Ben** and **Asha** are normal users.

| Word | In plain words |
|---|---|
| browser | the program you open websites with, such as Chrome, Edge or Firefox |
| server | a computer that is always on and answers browsers |
| frontend | the part of a website that runs in the browser: what you see and click |
| backend | the part that runs on the server: it does the work and decides |
| database | the place where the data is kept |
| request, response | what the browser asks, and the answer it gets back |

## What happens on one click

Think of a restaurant. It has the same parts as a website:

| In the restaurant | On the website |
|---|---|
| You sit at the table with the menu | The **browser** shows the page |
| The waiter takes your order to the kitchen | The browser sends a **request** |
| The kitchen reads the order and does the work | The **backend** reads the request and does the work |
| The kitchen gets what it needs from the store room | The backend gets the data from the **database** |
| The waiter brings your plate | The **response** comes back to the browser |

You never walk into the store room yourself. It is the same here: the browser never talks to the database. It always has to ask the backend.

Now the real thing. Ben opens the page with his alerts:

1. The browser sends a request: `GET /alerts`. `GET` means "show me", and `/alerts` is the address of what he wants to see.
2. The backend works out who is asking.
3. The backend asks the database for the alerts of that person.
4. The database gives back the rows that fit. One row is one alert, as in a spreadsheet.
5. The backend sends them to the browser as the response.
6. The frontend draws them on the page.

**Step 2 is missing in your website today.** It was never needed, because there was only one person. This course adds it, and changes everything that depends on it.

One difference decides what belongs where:

- The **frontend** is sent to the browser and runs on the user's own computer. Everybody can open it there, read it and change their copy.
- The **backend** stays on your server. Users cannot see its code, and they cannot change it.

So the frontend makes things pleasant, and the backend decides. A rule that only exists in the frontend can be switched off by anybody who wants to.

> Press F12 in your browser, open "Network" and load any page. Every line is one request with its response. It is the best way to see what really happens, and it is already on your computer.

## Read your first backend

A backend can be written in many languages. Here it is Python with **FastAPI**. FastAPI is a library, which means ready-made code that you load into your program. It takes in the requests and sends the responses. You only write what the answer is.

This is a complete backend:

```py given
from fastapi import FastAPI

app = FastAPI()

@app.get("/alerts")
def alerts():
    return ["AAPL above 200", "GLD below 180"]
```

Line by line:

- `from fastapi import FastAPI` loads the library.
- `app = FastAPI()` makes your backend. At this point it is empty and knows no address.
- `@app.get("/alerts")` is a label on the function below it. It says: run this function when somebody sends `GET /alerts`. In Python a label that starts with `@` is called a decorator.
- `def alerts():` is a normal function. You choose its name. The browser only knows the address in the label.
- `return` gives back the answer, and FastAPI sends it to the browser.

An address together with the function that answers it is called an **endpoint**. This backend has one. A real one has many of them, and most look like this.

To try it out you need somebody who sends a request. `TestClient` plays the browser. It runs inside the same program, so you need no server and you do not have to install anything:

```py run
from fastapi.testclient import TestClient

browser = TestClient(app)
answer = browser.get("/alerts")
print(answer.json())
```
```out
['AAPL above 200', 'GLD below 180']
```

- `TestClient(app)` makes a browser that is connected to your backend.
- `browser.get("/alerts")` sends the request `GET /alerts` and gives you the response.
- `answer.json()` takes the data out of the response.

Two things surprise many people at first. What you `print` in the backend appears on the server, where no user sees it. Only what you `return` is sent. And the address has to fit exactly: `/alert` would be answered with "Not Found", because no function has that label.

On its way the answer is text. The rules for how this text is written are called **JSON**. It looks almost like Python:

```py run
import json

alert = {"symbol": "AAPL", "price": 200, "active": True, "note": None}
print(alert)
print(json.dumps(alert))
```
```out
{'symbol': 'AAPL', 'price': 200, 'active': True, 'note': None}
{"symbol": "AAPL", "price": 200, "active": true, "note": null}
```

The first line is the Python dictionary, the second is the same thing as JSON. JSON always uses double quotes, writes `true` and `false` with small letters, and says `null` where Python says `None`.

Why a second way to write it? The frontend is JavaScript and does not understand Python. JSON is understood by both. You never have to write it by hand: you return a list or a dictionary, and FastAPI translates.

## Where a backend runs

Most Python programs do their work and end. A backend starts and then waits. A request comes in, it answers, and it waits for the next one, day and night.

On your own computer you start it in the terminal, the window where you type commands:

```text
uvicorn main:app --port 8000
```

- `uvicorn` is the program that listens to the network and hands every request to FastAPI.
- `main:app` means: in the file `main.py`, the variable `app`.
- `--port 8000` is the number it listens on, called the **port**. Think of a house with many numbered doors: your backend waits behind door 8000, other programs behind other doors.

Now you can open this address in a browser on the same computer:

```text
http://localhost:8000/alerts
```

`localhost` always means "this computer, the one I am sitting at". Then come the door, `8000`, and the address of the endpoint, `/alerts`.

On a real server your code stays the same. Three things around it change:

- The address becomes a name that others can reach, for example `https://desk.example`.
- The server is always on, and it starts your backend again when it has stopped.
- Anybody can send requests, also people you do not know. So the backend has to ask who is there.

There is one more thing to know about a program that runs for weeks. Its variables live in the memory of the computer, and the memory is empty again when the program stops. Every backend stops now and then: for a new version, for an update of the server, after a crash.

```py run
ALERTS = ["AAPL above 200"]       # the program starts with this line
ALERTS.append("GLD below 180")    # Ben adds an alert while it runs
print("while it runs:    ", ALERTS)

ALERTS = ["AAPL above 200"]       # a restart: it begins again with the first line
print("after the restart:", ALERTS)
```
```out
while it runs:     ['AAPL above 200', 'GLD below 180']
after the restart: ['AAPL above 200']
```

Ben's alert is gone. There is no error message either, so nobody notices until Ben looks for it.

This is what the database is for. It is a program of its own that writes everything to the disk, so it does not matter when your backend stops. The rule: **what must still be there tomorrow belongs in the database.** In the examples of this course a list or a dictionary often plays the database, because that is shorter to read. Keep in mind that it only plays it.

# Practice

## The way of a click
easy | 3 | request, backend, database
kind: order
part: What happens on one click

Ben opens the page with his alerts. Put the steps in the right order.

```steps
The browser sends `GET /alerts`
The backend works out who is asking
The backend asks the database for that person's rows
The database gives back the rows
The backend sends them as the response
The frontend draws the list on the page
```

### Question
Six things happen between the click and the list on the screen. Where does it start, and where does it end?

### Logic
1. It starts and ends in the browser.
2. The browser cannot talk to the database. Everything goes through the backend.
3. Before the backend can ask for "Ben's rows", it has to know that it is Ben.

### Code
The second step is the new one. Without it the backend can only ask for all rows, and then everybody gets everything.

## Which part does it
easy | 4 | frontend, backend, database
kind: match
part: What happens on one click
labels: frontend | backend | database

Which part of the website does this job?

```pairs
Draws the list of alerts on the screen => frontend | Everything you see is drawn in the browser.
Opens a menu when you click on it => frontend | Nothing has to be asked from the server for that.
Decides whether Ben may delete an alert => backend | Only code that the user cannot change may decide this.
Checks that a price is above 0 before it is saved => backend | The frontend may check it as well, to be friendly. The check that counts is on the server.
Keeps the alerts for the next day => database | It writes them to the disk, so they are still there when everything else was switched off.
Finds all rows that belong to Ben => database | The backend asks the question, the database looks through the rows.
```

### Question
Six jobs. For each one ask: is it about the screen, about a decision, or about the data that is kept?

### Logic
1. What only concerns the screen belongs to the frontend.
2. Decisions and checks belong to the backend, because the user can change everything that runs in the browser.
3. Keeping data and finding it again is the job of the database.

### Code
A good rule for checks: the frontend checks to help, the backend checks to protect.

## Changed in the browser
easy | 4 | frontend, security
kind: choice
part: What happens on one click

Ben presses F12 and finds the code of the page. A button "Switch off all alerts" is hidden there. He changes one word, and the button appears on his screen. What has he changed?

```choices
+ Only the copy of the page on his own computer | The frontend was sent to him, so he can do with it what he likes. Nobody else sees the change.
- The page for everybody who uses the alert desk | Every browser gets its own copy from the server. The original there is unchanged.
- The backend, because the button works again | The code of the backend never leaves the server. He cannot see it and cannot change it.
- The database, because the alerts are kept there | A browser cannot reach the database. It always has to ask the backend.
```

### Question
Where does the page run that Ben has changed? And who else uses that computer?

### Logic
1. The page was sent to Ben's browser. He works on his copy.
2. The server still has the original and sends it to everybody else.
3. But his button works like any other: a click sends a request. What happens then is up to the backend.

### Code
This is why hiding a button protects nothing. Anybody can bring it back, or send the request without the page. The backend has to check every time whether this person may do it.

## What each line does
easy | 4 | FastAPI, reading code
kind: match
part: Read your first backend
labels: loads the library | makes the backend | sets the address | gives the answer | plays the browser | sends a request

What does each line do?

```pairs
`from fastapi import FastAPI` => loads the library | After this line you can use FastAPI in your program.
`app = FastAPI()` => makes the backend | It is empty at first. The endpoints are added to it.
`@app.get("/signals")` => sets the address | The label says which request the function below it answers.
`return ["AAPL", "NVDA"]` => gives the answer | FastAPI sends it to the browser as JSON.
`browser = TestClient(app)` => plays the browser | It is connected to your backend without a network.
`answer = browser.get("/signals")` => sends a request | Now the function behind `/signals` runs, and `answer` holds the response.
```

### Question
Four of the lines belong to the backend, two to the browser that asks. Find those two first.

### Logic
1. `TestClient` is the browser. What is called on it is something a browser does.
2. The line with `@` is a label. It does no work itself, it only says when the function below it runs.
3. The function ends with the line that hands back a value.

### Code
`@app.get("/signals")` and `browser.get("/signals")` look alike and stand on opposite sides. The first one answers, the second one asks.

## Your first endpoint
easy | 5 | FastAPI, endpoint
part: Read your first backend

The alert desk has a list of trading signals. Write an endpoint for the address `/signals` that returns the list `SIGNALS`. The endpoint for `/alerts` is done and shows you the form.

```py starter
from fastapi import FastAPI

app = FastAPI()
SIGNALS = ["AAPL breakout", "NVDA volume", "GLD breakout"]

@app.get("/alerts")
def alerts():
    return ["AAPL above 200"]

# your endpoint for /signals
```
```py tests
from fastapi.testclient import TestClient
browser = TestClient(app)
browser.get("/signals").json() == ["AAPL breakout", "NVDA volume", "GLD breakout"]
browser.get("/alerts").json() == ["AAPL above 200"]
```

### Question
Three lines are missing: a label with the address, a function, and what it gives back. Which address belongs into the label, and which variable into the `return`?

### Logic
1. A function becomes an endpoint when `@app.get("/address")` stands directly above it.
2. The function needs a name of its own and no parameters.
3. Return the variable. FastAPI turns the list into JSON.

### Code
```py
from fastapi import FastAPI

app = FastAPI()
SIGNALS = ["AAPL breakout", "NVDA volume", "GLD breakout"]

@app.get("/alerts")
def alerts():
    return ["AAPL above 200"]

@app.get("/signals")
def signals():
    return SIGNALS
```
The signals are the same for everybody, so nobody has to say who they are here. For the alerts that is different, and the later modules take care of it.

## Count them too
easy | 6 | FastAPI, JSON
part: Read your first backend

The home page wants to show how many signals there are. Write a second endpoint for `/signals/count`. It answers with a dictionary: `{"count": 3}`. The number must always be right, also when a signal is added while the program runs.

```py starter
from fastapi import FastAPI

app = FastAPI()
SIGNALS = ["AAPL breakout", "NVDA volume", "GLD breakout"]

@app.get("/signals")
def signals():
    return SIGNALS

# your endpoint for /signals/count
```
```py tests
from fastapi.testclient import TestClient
browser = TestClient(app)
browser.get("/signals/count").json() == {"count": 3}
SIGNALS.append("MSFT gap")
browser.get("/signals/count").json() == {"count": 4}
browser.get("/signals").json() == ["AAPL breakout", "NVDA volume", "GLD breakout", "MSFT gap"]
```

### Question
The answer is a dictionary with one entry. When do you have to count so that the number is never an old one?

### Logic
1. A new label with the address `/signals/count`, and a new function below it.
2. `len(SIGNALS)` counts the list.
3. Count inside the function. The function runs again for every request, a line outside of it runs only once, at the start.

### Code
```py
from fastapi import FastAPI

app = FastAPI()
SIGNALS = ["AAPL breakout", "NVDA volume", "GLD breakout"]

@app.get("/signals")
def signals():
    return SIGNALS

@app.get("/signals/count")
def count():
    return {"count": len(SIGNALS)}
```
Why `{"count": 3}` and not only `3`? A dictionary can grow. If the page wants to know the time of the newest signal next month, you add a second entry, and nothing that uses the old one breaks.

## Printed but not sent
easy | 5 | FastAPI, return
kind: bug
part: Read your first backend

The page with the signals stays empty. On the server the list is printed every time somebody opens the page, so the function runs. Click the line that is wrong, then fix it.

```py buggy
from fastapi import FastAPI

app = FastAPI()
SIGNALS = ["NVDA volume", "GLD breakout"]

@app.get("/signals")
def signals():
    print(SIGNALS)  #!bug
```
```py tests
from fastapi.testclient import TestClient
browser = TestClient(app)
browser.get("/signals").json() == ["NVDA volume", "GLD breakout"]
```

### Question
The address is right, and the function runs. What does it hand back to FastAPI?

### Logic
1. The function runs on the server. What it prints appears there.
2. Without `return` a Python function gives back `None`, and FastAPI sends `null`.
3. The browser can only draw what was sent.

### Code
```py
from fastapi import FastAPI

app = FastAPI()
SIGNALS = ["NVDA volume", "GLD breakout"]

@app.get("/signals")
def signals():
    return SIGNALS
```
`print` is still useful in a backend: for you, to see on the server what is going on. Take care what you print there. Passwords and personal data do not belong in it.

## The address to type
easy | 4 | localhost, port
kind: word
part: Where a backend runs
answer: http://localhost:9000/signals | localhost:9000/signals | http://localhost:9000/signals/ | localhost:9000/signals/ | http://127.0.0.1:9000/signals | 127.0.0.1:9000/signals

You start your backend on your own computer with this command:

```text
uvicorn main:app --port 9000
```

One of its functions has the label `@app.get("/signals")`. What do you type into the address line of your browser, on the same computer, to see the signals?

### Question
The address has three parts: which computer, which door, and which endpoint. Where do you find each of them?

### Logic
1. The computer is the one you are sitting at. Its name is always the same.
2. The door is the number behind `--port`, after a colon.
3. The endpoint is the text in the label, with its slash.

### Code
On the real server the same endpoint has the address `https://desk.example/signals`. No port is needed there, because browsers use the number 443 for `https` if you do not say anything else.

## It works on my computer
easy | 3 | localhost, server
kind: choice
part: Where a backend runs

Mia starts the backend on her laptop and opens `http://localhost:8000/alerts`. It works. She sends the address to Asha, who opens it on her own computer. Her browser says that the page cannot be reached. Why?

```choices
+ On Asha's computer `localhost` means Asha's computer | Nothing listens on port 8000 there. Her request never got to Mia.
- Asha has no account for the alert desk yet | It has no accounts yet. And "cannot be reached" means that nobody answered at all.
- Port 8000 is taken as long as Mia's browser is open | A backend answers as many browsers as you like on the same port.
- The backend only answers requests from the `TestClient` | With `uvicorn` it answers every browser that can reach it.
```

### Question
Which computer is asked when somebody types `localhost`?

### Logic
1. `localhost` is no name of a certain computer. It means "the one where I am typing this".
2. On Mia's laptop that is the laptop with the backend.
3. On Asha's computer it is another one, and no backend runs there.

### Code
For others the backend has to run on a server that they can reach, under a name such as `desk.example`. How it gets there safely is the topic of the module about going live.

## After the restart
easy | 3 | memory, database
kind: trace
part: Where a backend runs

This small program plays the life of a server. `disk` stands for the database, `memory` for a variable of the backend. What does it print?

```py trace
disk = []
memory = []
memory.append("Ben's alert")
disk.append("Asha's alert")

# the server restarts: all variables of the backend start again
memory = []
print(len(memory))
print(len(disk))
```
```out
0
1
```

### Question
Two alerts were added in two different places. Which of the places is emptied by the restart?

### Logic
1. Before the restart there is one alert in each place.
2. The restart sets `memory` back to an empty list.
3. Nothing touches `disk`. `len` gives the number of entries that are left.

### Code
When you look at AI-written code, look for data of users in a list or a dictionary at the top of the file. It works in every test, and it is gone after the next update.
