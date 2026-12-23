---
title: From bytes to an app
about: The way from a name to your function, and who does what: proxy, server, framework, your code
minutes: 25
---

When something is broken on a real website, the first question is always: where? Is it the name, the network, the certificate, the server or your code? This module follows a request on its whole way. Then you write the smallest possible app without FastAPI and see where your code begins.

| Word | In plain words |
|---|---|
| IP address | the number of a machine in the network, such as `203.0.113.10` |
| port | a number from 1 to 65535 that says which program on that machine is meant |
| TLS | encryption for a connection, it makes `http` into `https` |
| uvicorn | the server program that usually runs FastAPI apps |
| ASGI | the agreement between such a server and a Python app |
| middleware | code that wraps the whole app and sees every request |

## From the name to the port

Ben types `https://desk.example/orders`. Before the first byte of HTTP is sent, four things happen:

```text
1  DNS     desk.example        ->  203.0.113.10       a directory turns the name into a number
2  TCP     203.0.113.10:443    ->  connected          an open line to a program on that machine
3  TLS     certificate         ->  encrypted          "I really am desk.example", nobody can read along
4  HTTP    GET /orders         ->  200 OK             now the text you know
```

Each step can fail, and each failure looks different. This is worth knowing by heart, because the message tells you where to look:

| What you see | Which step | Where to look |
|---|---|---|
| "could not resolve host" | 1, the name | a typing mistake, or the name is not set up |
| "connection refused" | 2, the port | the machine is there, but no program listens on this port |
| a long wait, then "timed out" | 2, the way | a firewall drops the packets, or the machine is off |
| "certificate has expired" | 3, TLS | the certificate was not renewed |
| a status code such as 404 or 500 | 4, HTTP | everything before it works, look into the app |

A status code of any kind is good news: name, network and encryption are fine.

The port comes from the address. `https` means 443 and `http` means 80, unless there is a number behind the name:

```py run
from urllib.parse import urlsplit

for address in ["https://desk.example/orders", "http://desk.example", "http://127.0.0.1:8000/docs"]:
    parts = urlsplit(address)
    port = parts.port or {"https": 443, "http": 80}[parts.scheme]
    print(parts.hostname, port, parts.path or "/")
```
```out
desk.example 443 /orders
desk.example 80 /
127.0.0.1 8000 /docs
```

`127.0.0.1`, also called `localhost`, is always the machine you are sitting at. A program that listens on `127.0.0.1` can only be reached from there. To be reachable from outside it has to listen on `0.0.0.0`, which means "on all addresses of this machine".

## Four programs in a row

On a real server the request passes through four layers. Each has one job:

```text
browser -> proxy (nginx) -> server (uvicorn) -> framework (FastAPI) -> your function -> database
           port 443         port 8000, only inside
```

| Layer | Its job | A sign that this layer answers |
|---|---|---|
| proxy | TLS, files such as pictures, passing on to the right app | 502 or 504, if the app behind it is down or too slow |
| server | reads bytes, makes a request out of them, writes the answer | "connection refused" if it is not running |
| framework | finds your function, checks the values, turns the result into JSON | 404, 405, 422 |
| your function | the rules of your desk | everything you decide, and 500 if it crashes |

The app does not see Ben's connection. It sees one from the proxy. So the proxy writes down who really asked:

```http
GET /orders HTTP/1.1
Host: desk.example
X-Forwarded-For: 198.51.100.7
X-Forwarded-Proto: https
```

Anybody can send a header with this name. So a server believes it only if the request comes from its own proxy. uvicorn has a setting for that, `--forwarded-allow-ips`.

## An app without a framework

What does uvicorn hand to FastAPI? The agreement is called ASGI, and it is small. An app is one function with three parameters:

```py run
from fastapi.testclient import TestClient

async def app(scope, receive, send):
    print(scope["type"], scope["method"], scope["path"], scope["query_string"])
    await send({"type": "http.response.start", "status": 200,
                "headers": [(b"content-type", b"text/plain")]})
    await send({"type": "http.response.body", "body": b"Hello from the bottom"})

browser = TestClient(app)
answer = browser.get("/orders?open=true")
print(answer.status_code, answer.text)
```
```out
http GET /orders b'open=true'
200 Hello from the bottom
```

- `scope` is a dictionary with everything the server knows before the body: method, path, query, headers. The query is still raw, as bytes.
- `send` sends the answer, in two steps. First the status and the headers, then the body.
- `receive` gives the body of the request, piece by piece. You use it next.
- `async` and `await` allow the server to look after other requests while this one waits. For now read `await send(...)` as "send this".

There is no FastAPI in this example. `TestClient` plays browser and server, and it works with every app that keeps the agreement.

Reading a body:

```py run
import json
from fastapi.testclient import TestClient

async def read_body(receive):
    body = b""
    while True:
        message = await receive()
        body += message.get("body", b"")
        if not message.get("more_body", False):
            return body

async def app(scope, receive, send):
    order = json.loads(await read_body(receive))
    reply = json.dumps({"got": order["symbol"]}).encode()
    await send({"type": "http.response.start", "status": 201, "headers": [(b"content-type", b"application/json")]})
    await send({"type": "http.response.body", "body": reply})

answer = TestClient(app).post("/orders", json={"symbol": "AAPL", "quantity": 100})
print(answer.status_code, answer.json())
```
```out
201 {'got': 'AAPL'}
```

You know this loop from reading a request by hand: go on until nothing more is announced. The server has already done the work with `Content-Length`.

And here is the same with FastAPI. The object `app` that you create with `FastAPI()` is such a function too, only a much more clever one:

```py run
from fastapi import FastAPI
from fastapi.testclient import TestClient
from pydantic import BaseModel

class Order(BaseModel):
    symbol: str
    quantity: int

app = FastAPI()

@app.post("/orders", status_code=201)
def new_order(order: Order):
    return {"got": order.symbol}

browser = TestClient(app)
print(browser.post("/orders", json={"symbol": "AAPL", "quantity": 100}).json())
print(browser.post("/orders", json={"symbol": "AAPL"}).status_code)
print(browser.get("/orders").status_code)
```
```out
{'got': 'AAPL'}
422
405
```

The app by hand would have accepted the second order, although it has no quantity, and it would have crashed at the third request, which has no body. Here the 422 and the 405 came without a line of yours.

> On your machine you start such an app with `uvicorn main:app --reload`. This means: open the file `main.py`, take the object `app` in it, and start again whenever a file changes.

## A layer around everything

Some things have to happen for every request: measure the time, write a line into the log, add a header. Nobody wants to write that into each function. A **middleware** wraps the whole app:

```py run
from fastapi import FastAPI
from fastapi.testclient import TestClient

app = FastAPI()

@app.middleware("http")
async def note(request, call_next):
    print("in: ", request.method, request.url.path)
    response = await call_next(request)
    response.headers["X-Served-By"] = "desk-1"
    print("out:", response.status_code)
    return response

@app.get("/orders")
def orders():
    print("     working")
    return []

browser = TestClient(app)
print(browser.get("/orders").headers["X-Served-By"])
print(browser.get("/nothing").headers["X-Served-By"])
```
```out
in:  GET /orders
     working
out: 200
desk-1
in:  GET /nothing
out: 404
desk-1
```

- `call_next(request)` hands the request on to the next layer and comes back with the answer.
- What stands before that line happens on the way in, what stands after it on the way out.
- It also runs for the address that does not exist, because it lies around the framework's table of addresses.

If there are several, they lie around each other like the skins of an onion. The one that is added last is the outermost:

```py run
from fastapi import FastAPI
from fastapi.testclient import TestClient

app = FastAPI()

@app.middleware("http")
async def inner(request, call_next):
    print("  inner in")
    response = await call_next(request)
    print("  inner out")
    return response

@app.middleware("http")
async def outer(request, call_next):
    print("outer in")
    response = await call_next(request)
    print("outer out")
    return response

@app.get("/")
def home():
    print("    home")

answer = TestClient(app).get("/")
```
```out
outer in
  inner in
    home
  inner out
outer out
```

The order matters. A layer that measures the time has to be the outermost, or it misses the work of the others.

**In an interview** you may hear: "What happens when I type an address and press Enter?" A good answer goes through the steps of this module in order: name, connection, encryption, request, proxy, server, framework, function, database, and back. Then it names one thing that can go wrong at each step.

# Practice

## Which step has failed
easy | 5 | DNS, TCP, TLS
kind: match
part: From the name to the port
labels: name | connection | TLS | app

Colleagues send you messages from their screens. Which step has failed?

```pairs
could not resolve host: dsek.example => name | The name has a typing mistake, so the directory has no number for it.
connection refused on port 8000 => connection | The machine answers, but no program listens on this port. Has the app been started?
certificate has expired => TLS | The line is open, but the proof that this is the right site is too old.
500 Internal Server Error => app | There is an answer, so everything before it works. A function has crashed.
timed out after 30 seconds, no answer at all => connection | Nobody picks up. Often a firewall that drops the packets.
404 Not Found => app | The app is running and says that it has no such address.
```

### Question
How far did the request get in each case?

### Logic
1. A status code can only come from the last step.
2. "Resolve" is about the name.
3. "Refused" and "timed out" mean that no line was opened.
4. "Certificate" belongs to the encryption.

### Code
Going through the steps in this order saves hours. Nobody has to read the code of the app as long as the name points to the wrong machine.

## Works here, not from outside
easy | 4 | port, localhost
kind: choice
part: From the name to the port

You start your app on a server in the office with `uvicorn main:app --host 127.0.0.1 --port 8000`. On the server itself `http://127.0.0.1:8000/docs` opens. From your laptop, `http://10.0.0.5:8000/docs` says "connection refused", although `10.0.0.5` is the right machine. Why?

```choices
+ The app listens only for calls from its own machine | `127.0.0.1` can be reached only from the inside. With `--host 0.0.0.0` the app listens on all addresses of the machine.
- Port 8000 is only allowed for tests | Any free port works. Which number it is makes no difference.
- The laptop needs a certificate for this | There is no TLS in an address with `http`. And a wrong certificate gives another message.
- The page `/docs` is switched off for other people | Then there would be a status code. Here no line was opened at all.
```

### Question
Which address does the program listen on, and who can reach that address?

### Logic
1. "Refused" means: machine found, nobody listens on this port at this address.
2. The app listens on `127.0.0.1` and not on `10.0.0.5`.

### Code
Behind a proxy on the same machine `127.0.0.1` is exactly right: only the proxy can reach the app, and nobody gets around it. In a container it has to be `0.0.0.0`.

## Which port is it
easy | 6 | port, URL
part: From the name to the port

Write `target(address)`. It returns the host and the port as a pair. Without a port in the address it is 443 for `https` and 80 for `http`.

```py starter
from urllib.parse import urlsplit

def target(address):
    parts = urlsplit(address)
    return parts.hostname, 443
```

```py tests
target("https://desk.example/orders") == ("desk.example", 443)
target("http://desk.example/") == ("desk.example", 80)
target("http://localhost:8000/docs") == ("localhost", 8000)
target("https://desk.example:8443/orders?open=true") == ("desk.example", 8443)
target("HTTPS://Desk.Example") == ("desk.example", 443)
```

### Question
Where do you find the port if it is written down, and what decides if it is not?

### Logic
1. `parts.port` is the number or `None`.
2. If it is `None`, `parts.scheme` decides: `https` or `http`.

### Code
```py
from urllib.parse import urlsplit

def target(address):
    parts = urlsplit(address)
    return parts.hostname, parts.port or {"https": 443, "http": 80}[parts.scheme]
```

`urlsplit` already gives scheme and host in small letters, because capital letters make no difference there. In the path they do.

## Who gives this answer
medium | 5 | proxy, server, framework
kind: match
part: Four programs in a row
labels: proxy | framework | your function

A page shows a status code. Which layer has written it? The site runs behind nginx, with FastAPI.

```pairs
502 Bad Gateway, right after a new version was started => proxy | The proxy is there, but the app behind it does not answer. It is probably still starting, or it crashed at the start.
422 with a list of fields that are wrong => framework | FastAPI compares the body with your model before your function runs.
404 with "There is no order 99" => your function | The address was found. Your code looked for the order and raised this error.
405 Method Not Allowed => framework | It knows the path, but not with this method.
504 Gateway Timeout after 60 seconds => proxy | It waited for the app and gave up. Your function may even still be running.
409 with "This order is already filled" => your function | Only your code knows the rules for orders.
```

### Question
Who can know what the message says?

### Logic
1. "Gateway" is the proxy speaking about the app behind it.
2. Messages about addresses, methods and fields come from the framework.
3. Messages about orders come from you.

### Code
At a 504 the browser has got an error, but the order may have been saved. So never send an order again blindly after a 504. How to do that safely comes later in this course.

## The address of everybody
medium | 9 | proxy, X-Forwarded-For
kind: bug
part: Four programs in a row

The log is supposed to show from which address a request comes. The proxy has the address `10.0.0.1` and puts the real one into `X-Forwarded-For`. A tester has found out how to write any address into the log: call the app directly from `10.0.0.9` and send the header along. Find the line and correct it.

If a request does not come from the proxy, the address of the connection counts.

```py given
PROXY = "10.0.0.1"
```

```py buggy
def who_asks(connection_from, headers):
    told = headers.get("x-forwarded-for")
    if told:  #!bug
        return told
    return connection_from
```

```py tests
who_asks("10.0.0.1", {"x-forwarded-for": "198.51.100.7"}) == "198.51.100.7"
who_asks("10.0.0.9", {"x-forwarded-for": "198.51.100.7"}) == "10.0.0.9"
who_asks("10.0.0.9", {}) == "10.0.0.9"
who_asks("10.0.0.1", {}) == "10.0.0.1"
```

### Question
Who can write this header, and whom do you believe?

### Logic
1. A header is text from the other side. Anybody can send it.
2. Only the proxy is trusted. You recognise it by the address of the connection, which cannot be made up so easily.
3. So the header counts only if the connection comes from the proxy.

### Code
```py
def who_asks(connection_from, headers):
    told = headers.get("x-forwarded-for")
    if told and connection_from == PROXY:
        return told
    return connection_from
```

This is more than a wrong line in a log. If the limit for login attempts is counted per address, somebody could have a new address for each attempt.

## The smallest app
medium | 10 | ASGI
part: An app without a framework

Write an ASGI app without FastAPI:

- `GET /health` answers 200 with the JSON `{"status": "up"}`
- every other path answers 404 with `{"detail": "Not Found"}`

Both with the content type `application/json`. A helper `reply` saves you from writing `send` twice.

```py starter
import json

async def reply(send, status, content):
    await send({"type": "http.response.start", "status": status, "headers": []})
    await send({"type": "http.response.body", "body": b""})

async def app(scope, receive, send):
    await reply(send, 200, {})
```

```py tests
from fastapi.testclient import TestClient
browser = TestClient(app)
good, bad = browser.get("/health"), browser.get("/orders")
(good.status_code, good.text) == (200, '{"status": "up"}')
good.headers.get("content-type") == "application/json"
(bad.status_code, bad.text) == (404, '{"detail": "Not Found"}')
bad.headers.get("content-type") == "application/json"
browser.get("/health?from=monitor").status_code == 200
```

### Question
Where in `scope` is the address? And in which form does `send` want headers and body?

### Logic
1. `scope["path"]` is the path without the query.
2. Headers are pairs of bytes: `(b"content-type", b"application/json")`.
3. The body is bytes too: `json.dumps(content).encode()`.
4. The app only decides which status and content belong to the path.

### Code
```py
import json

async def reply(send, status, content):
    await send({"type": "http.response.start", "status": status,
                "headers": [(b"content-type", b"application/json")]})
    await send({"type": "http.response.body", "body": json.dumps(content).encode()})

async def app(scope, receive, send):
    if scope["path"] == "/health":
        await reply(send, 200, {"status": "up"})
    else:
        await reply(send, 404, {"detail": "Not Found"})
```

FastAPI, Starlette and Django all end in a function with these three parameters. That is why any of them runs on any ASGI server.

## In which order
easy | 5 | server, framework
kind: order
part: An app without a framework

Ben sends a new order. Put the steps into the right order, from the network to your function and back.

```steps
uvicorn reads the bytes and finds method, path and headers
FastAPI looks for the function that belongs to `POST /orders`
FastAPI turns the body into an `Order` and checks it
Your function saves the order and returns a dictionary
FastAPI turns the dictionary into JSON
uvicorn writes the answer into the connection
```

### Question
What does each layer need from the one before it?

### Logic
1. Nobody can look for an address before the bytes have been read.
2. The body is checked for one certain function, so that function has to be known first.
3. On the way back the layers come in the opposite order.

### Code
If the check of the body fails, your function never runs. That is why a `print` in the function shows nothing at a 422.

## The clock around the app
medium | 9 | middleware
part: A layer around everything

Write a middleware that adds the header `X-Seconds` to every answer: how long it took, with three digits after the point, such as `0.250`. Use the function `now()` that is given, it plays the clock.

```py given
from fastapi import FastAPI

clock = {"t": 100.0}

def now():
    return clock["t"]

app = FastAPI()

@app.get("/fast")
def fast():
    return "ok"

@app.get("/slow")
def slow():
    clock["t"] += 0.25
    return "ok"
```

```py starter
@app.middleware("http")
async def measure(request, call_next):
    response = await call_next(request)
    return response
```

```py tests
from fastapi.testclient import TestClient
browser = TestClient(app)
browser.get("/fast").headers.get("X-Seconds") == "0.000"
browser.get("/slow").headers.get("X-Seconds") == "0.250"
browser.get("/nothing").headers.get("X-Seconds") == "0.000"
(browser.get("/slow").status_code, browser.get("/slow").json()) == (200, "ok")
```

### Question
What has to happen before `call_next`, and what after it?

### Logic
1. Read the clock before the request is handed on.
2. After `call_next` read it again. The difference is the time.
3. Write it into `response.headers` as text, with `f"{seconds:.3f}"`.

### Code
```py
@app.middleware("http")
async def measure(request, call_next):
    start = now()
    response = await call_next(request)
    response.headers["X-Seconds"] = f"{now() - start:.3f}"
    return response
```

For a real clock take `time.perf_counter()` and not `time.time()`. The clock of the machine may be set back while a request is running.

## The door that opens too late
hard | 10 | middleware, order
kind: bug
part: A layer around everything

While the desk is being rebuilt, only `/health` may answer. Everything else gets 503. The function for new orders prints nothing on the screen of the browser, so nobody noticed at first: the browser sees 503, and the orders are saved all the same. Find the line and correct it.

```py given
from fastapi import FastAPI
from fastapi.responses import JSONResponse

app = FastAPI()
ORDERS = []
CLOSED = {"on": True}

@app.get("/health")
def health():
    return {"status": "up"}

@app.post("/orders")
def new_order():
    ORDERS.append("order")
    return {"saved": True}
```

```py buggy
@app.middleware("http")
async def closed(request, call_next):
    response = await call_next(request)  #!bug
    if CLOSED["on"] and request.url.path != "/health":
        return JSONResponse({"detail": "Closed for maintenance"}, status_code=503)
    return response
```

```py tests
from fastapi.testclient import TestClient
browser = TestClient(app)
browser.get("/health").status_code == 200
browser.post("/orders").status_code == 503
ORDERS == []
CLOSED["on"] = False
browser.post("/orders").json() == {"saved": True}
ORDERS == ["order"]
```

### Question
When does the function for the order run, before the check or after it?

### Logic
1. `call_next` runs everything inside, also the function that saves.
2. Here that happens in the first line, and the check comes too late.
3. Check first, and hand the request on only if it may pass.

### Code
```py
@app.middleware("http")
async def closed(request, call_next):
    if CLOSED["on"] and request.url.path != "/health":
        return JSONResponse({"detail": "Closed for maintenance"}, status_code=503)
    return await call_next(request)
```

A middleware may answer without calling the app at all. A login check that stands behind `call_next` has the same mistake: the stranger sees an error, but the work is done.
