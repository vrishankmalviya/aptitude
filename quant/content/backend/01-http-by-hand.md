---
title: HTTP by hand
about: Read a request as raw text, answer it in plain Python, and see what a framework does for you
minutes: 25
---

FastAPI hides a lot: you write a function, and an answer arrives in the browser. In this module you do its work yourself, in plain Python. You take a request apart, find the function that belongs to it, and write the answer. After that nothing between browser and endpoint is magic any more, and you can read any request that a tool or a log file shows you.

| Word | In plain words |
|---|---|
| byte | a number from 0 to 255, the only thing a network cable can carry |
| encode, decode | turn text into bytes, and bytes back into text |
| connection | an open line between two programs, both can write into it |
| `Content-Length` | the header that says how many bytes the body has |
| router | the part that decides which function answers which address |

## A request is a row of bytes

Ben's browser wants to see order 7. This is everything it sends:

```py run
request = (
    "GET /orders/7 HTTP/1.1\r\n"
    "Host: desk.example\r\n"
    "Accept: application/json\r\n"
    "\r\n"
)
print(request)
data = request.encode()
print(data[:24])
print(len(data), "bytes")
```
```out
GET /orders/7 HTTP/1.1
Host: desk.example
Accept: application/json


b'GET /orders/7 HTTP/1.1\r\n'
72 bytes
```

- `\r\n` is the end of a line in HTTP. These are two characters, "carriage return" and "line feed". In a normal text file `\n` alone is enough, here it has to be both.
- The empty line at the end says: the headers are over. Without it the server keeps waiting for more headers.
- `.encode()` turns the text into bytes. That is what travels. The `b` in front of the quotes shows that these are bytes and not text.

A request with data has a body after the empty line, and one more header that says how long it is:

```py run
import json

body = json.dumps({"symbol": "AAPL", "quantity": 100}).encode()
head = (
    "POST /orders HTTP/1.1\r\n"
    "Host: desk.example\r\n"
    "Content-Type: application/json\r\n"
    f"Content-Length: {len(body)}\r\n"
    "\r\n"
)
print((head.encode() + body).decode())
```
```out
POST /orders HTTP/1.1
Host: desk.example
Content-Type: application/json
Content-Length: 35

{"symbol": "AAPL", "quantity": 100}
```

## Take it apart

The server gets the bytes and has to find out what they mean. Three cuts are enough: the empty line separates head and body, `\r\n` separates the lines of the head, and spaces separate the three words of the first line.

```py run
data = (b"GET /orders?symbol=AAPL&open=true HTTP/1.1\r\n"
        b"Host: desk.example\r\n"
        b"Accept: application/json\r\n"
        b"\r\n")

head, body = data.split(b"\r\n\r\n", 1)
first, *lines = head.decode().split("\r\n")
method, target, version = first.split(" ")
print(method, target, version)

headers = {}
for line in lines:
    name, value = line.split(":", 1)
    headers[name.strip().lower()] = value.strip()
print(headers)
```
```out
GET /orders?symbol=AAPL&open=true HTTP/1.1
{'host': 'desk.example', 'accept': 'application/json'}
```

- `split(b"\r\n\r\n", 1)` cuts only once, at the first empty line. A body may contain empty lines too, and they must stay in it.
- `first, *lines` puts the first line in `first` and all others in the list `lines`.
- `.lower()` matters: `Host`, `host` and `HOST` are the same header. Whoever stores the names in small letters finds them later.

The second word of the first line still holds two things, the path and the query. Python has a tool for that:

```py run
from urllib.parse import parse_qs, unquote, urlsplit

target = "/orders?symbol=BRK%20B&open=true"
parts = urlsplit(target)
print(parts.path)
print(parts.query)
print(parse_qs(parts.query))
print(unquote("BRK%20B"))
```
```out
/orders
symbol=BRK%20B&open=true
{'symbol': ['BRK B'], 'open': ['true']}
BRK B
```

A space cannot stand in an address, because the spaces separate the words of the first line. So it is written as `%20`, a percent sign and the number of the character. `parse_qs` turns that back. It gives a list for every name, because a name may come more than once, as in `?symbol=AAPL&symbol=MSFT`.

## How long is the body

A connection is not a parcel. It is a pipe: the bytes come out in the right order, but nobody says where a message ends, and they may arrive in small pieces. This class plays such a connection. `recv(n)` gives at most `n` bytes, and at most what has arrived so far. An empty result means that the other side has hung up:

```py given
class Connection:
    """A pretend network connection. The bytes arrive in pieces."""
    def __init__(self, *pieces):
        self.pieces = list(pieces)
        self.sent = b""

    def recv(self, n):
        if not self.pieces:
            return b""
        piece = self.pieces.pop(0)
        if len(piece) > n:
            self.pieces.insert(0, piece[n:])
        return piece[:n]

    def sendall(self, data):
        self.sent += data
```

A server that reads once and believes that it has everything works on your own machine and fails on the road:

```py run
line = Connection(b"POST /orders HTTP/1.1\r\nContent-Length: 33\r\n\r\n",
                  b'{"symbol": "AAPL", ',
                  b'"quantity": 1}')
print(line.recv(1000))
print("Is this all?")
```
```out
b'POST /orders HTTP/1.1\r\nContent-Length: 33\r\n\r\n'
Is this all?
```

So the server does two things. It reads until it has seen the empty line. Then it knows `Content-Length`, and reads on until it has that many bytes of the body:

```py run
def read_request(line):
    data = b""
    while b"\r\n\r\n" not in data:
        piece = line.recv(1000)
        if not piece:
            return None
        data += piece
    head, body = data.split(b"\r\n\r\n", 1)
    length = 0
    for row in head.decode().split("\r\n")[1:]:
        name, value = row.split(":", 1)
        if name.lower() == "content-length":
            length = int(value)
    while len(body) < length:
        piece = line.recv(1000)
        if not piece:
            return None
        body += piece
    return head.decode(), body

line = Connection(b"POST /orders HTTP/1.1\r\nContent-Le", b"ngth: 33\r\n\r\n",
                  b'{"symbol": "AAPL", ', b'"quantity": 1}')
head, body = read_request(line)
print(body)
print(len(body))
```
```out
b'{"symbol": "AAPL", "quantity": 1}'
33
```

- `return None` stands for "the other side hung up in the middle". Half an order must never be treated as an order.
- The length counts **bytes**, not characters. `é` or `€` is one character but takes two or three bytes. So count after `.encode()`, never before.

```py run
note = "Limit 5 €"
print(len(note), "characters")
print(len(note.encode()), "bytes")
```
```out
9 characters
11 bytes
```

## Write the answer

An answer looks almost the same as a request. Only the first line is different: version, status code, and a short text for people:

```py run
import json

def answer(status, content):
    words = {200: "OK", 201: "Created", 400: "Bad Request", 404: "Not Found", 405: "Method Not Allowed"}
    body = json.dumps(content).encode()
    head = (
        f"HTTP/1.1 {status} {words[status]}\r\n"
        "Content-Type: application/json\r\n"
        f"Content-Length: {len(body)}\r\n"
        "\r\n"
    )
    return head.encode() + body

print(answer(200, {"id": 7, "symbol": "AAPL"}).decode())
print()
print(answer(404, {"detail": "There is no order 99"}).decode())
```
```out
HTTP/1.1 200 OK
Content-Type: application/json
Content-Length: 27

{"id": 7, "symbol": "AAPL"}

HTTP/1.1 404 Not Found
Content-Type: application/json
Content-Length: 34

{"detail": "There is no order 99"}
```

The browser reads the answer the way you read the request: the head up to the empty line, then as many bytes as the head promised. If the promise is too big, it waits for bytes that never come. If it is too small, the end is missing.

> This text form is version 1.1 of HTTP. HTTP/2 and HTTP/3 send the same things, a method, a path, headers and a body, in a packed form that people cannot read. The meaning is the same, so everything you learn here stays true.

## A table of addresses

Now the last piece. A server has many functions, and has to find the right one. The simplest way is a dictionary with method and path as the key:

```py run
def all_orders():
    return [{"id": 7, "symbol": "AAPL"}]

def health():
    return {"status": "up"}

ROUTES = {
    ("GET", "/orders"): all_orders,
    ("GET", "/health"): health,
}

def handle(method, path):
    function = ROUTES.get((method, path))
    if function is None:
        return 404, {"detail": "Not Found"}
    return 200, function()

print(handle("GET", "/orders"))
print(handle("GET", "/health"))
print(handle("GET", "/order"))
```
```out
(200, [{'id': 7, 'symbol': 'AAPL'}])
(200, {'status': 'up'})
(404, {'detail': 'Not Found'})
```

Functions are values in Python. `ROUTES` holds them without calling them, and `function()` calls the one that was found.

And now you can see what `@app.get("/orders")` is. It is a function that puts your function into such a table:

```py run
ROUTES = {}

def get(path):
    def put_into_table(function):
        ROUTES["GET", path] = function
        return function
    return put_into_table

@get("/orders")
def all_orders():
    return [{"id": 7, "symbol": "AAPL"}]

print({key: function.__name__ for key, function in ROUTES.items()})
print(ROUTES["GET", "/orders"]())
```
```out
{('GET', '/orders'): 'all_orders'}
[{'id': 7, 'symbol': 'AAPL'}]
```

- `get("/orders")` gives back the function `put_into_table`.
- The `@` line calls it with the function below. It is stored in the table and given back unchanged.

FastAPI does the same, and more: it finds `/orders/{id}` for any number, turns the text of the address into the types you asked for, checks the body, and writes the answer.

# Practice

## The end of the headers
easy | 3 | HTTP, raw request
kind: choice
part: A request is a row of bytes

A colleague tests a server with a small script. It sends these bytes and then waits. The server waits too, and after 30 seconds it gives up. What is missing?

```py
b"GET /orders HTTP/1.1\r\nHost: desk.example\r\n"
```

```choices
+ An empty line at the end | The server reads headers until it sees `\r\n\r\n`. Until then another header could still come.
- A `Content-Length` header | A request without a body does not need one.
- A body | A GET normally has none.
- The word `END` in the last line | HTTP has no such word. The empty line does this job.
```

### Question
How does the server know that no more headers will come?

### Logic
1. Headers have no fixed number, so something has to mark their end.
2. That mark is an empty line, so the text ends with `\r\n` twice.
3. Here it stands there only once.

### Code
Both sides wait for each other, and nobody has made a visible mistake. That is typical for errors in this layer: no message, only silence until somebody gives up.

## Write a request
easy | 6 | HTTP, encode
part: A request is a row of bytes

Write `request(method, path, content=None)`. It returns the bytes of a request to `desk.example`.

- The first line and the header `Host` are always there.
- If there is `content`, it is sent as JSON, with the headers `Content-Type: application/json` and `Content-Length`.
- Without `content` there is no body, and neither of these two headers.

```py starter
import json

def request(method, path, content=None):
    lines = [f"{method} {path} HTTP/1.1", "Host: desk.example"]
    body = b""
    # add the body and its two headers here
    return ("\r\n".join(lines)).encode() + body
```

```py tests
request("GET", "/orders") == b"GET /orders HTTP/1.1\r\nHost: desk.example\r\n\r\n"
request("DELETE", "/orders/7") == b"DELETE /orders/7 HTTP/1.1\r\nHost: desk.example\r\n\r\n"
head, body = request("POST", "/orders", {"symbol": "AAPL"}).split(b"\r\n\r\n", 1)
json.loads(body) == {"symbol": "AAPL"}
sorted(head.decode().split("\r\n")[1:]) == [f"Content-Length: {len(body)}", "Content-Type: application/json", "Host: desk.example"]
head, body = request("POST", "/notes", {"text": "5 €"}).split(b"\r\n\r\n", 1)
f"Content-Length: {len(body)}" in head.decode()
request("PUT", "/orders", []).endswith(b"\r\n\r\n[]")
```

### Question
What comes between the last header and the body? And of what do you count the length, of the text or of the bytes?

### Logic
1. If `content` is not `None`, turn it into bytes: `json.dumps(content).encode()`.
2. Add the two headers to `lines`. The length is `len(body)`, counted in bytes.
3. Join the lines with `\r\n`, and add `\r\n\r\n` before the body: once to end the last header, once for the empty line.

### Code
```py
import json

def request(method, path, content=None):
    lines = [f"{method} {path} HTTP/1.1", "Host: desk.example"]
    body = b""
    if content is not None:
        body = json.dumps(content).encode()
        lines += ["Content-Type: application/json", f"Content-Length: {len(body)}"]
    return ("\r\n".join(lines) + "\r\n\r\n").encode() + body
```

`if content` would be wrong here: an empty list is a real content, but Python treats it as false.

## Path and query
easy | 6 | parsing, query
part: Take it apart

Write `first_line(line)`. It takes the first line of a request and returns the method, the path, and the query as a dictionary with one text for each name. If a name comes twice, the last one counts.

`"GET /orders?symbol=AAPL&open=true HTTP/1.1"` gives `("GET", "/orders", {"symbol": "AAPL", "open": "true"})`.

```py starter
from urllib.parse import parse_qs, urlsplit

def first_line(line):
    method, target, version = line.split(" ")
    return method, target, {}
```

```py tests
first_line("GET /orders?symbol=AAPL&open=true HTTP/1.1") == ("GET", "/orders", {"symbol": "AAPL", "open": "true"})
first_line("DELETE /orders/7 HTTP/1.1") == ("DELETE", "/orders/7", {})
first_line("GET /search?name=BRK%20B HTTP/1.1") == ("GET", "/search", {"name": "BRK B"})
first_line("GET /orders?symbol=AAPL&symbol=MSFT HTTP/1.1") == ("GET", "/orders", {"symbol": "MSFT"})
```

### Question
Which tool cuts the address, and what does `parse_qs` give for each name?

### Logic
1. `urlsplit(target)` gives `.path` and `.query`.
2. `parse_qs` gives a list of values for each name, already without `%20`.
3. Take the last value of each list.

### Code
```py
from urllib.parse import parse_qs, urlsplit

def first_line(line):
    method, target, version = line.split(" ")
    parts = urlsplit(target)
    query = {name: values[-1] for name, values in parse_qs(parts.query).items()}
    return method, parts.path, query
```

Do not cut the query with `split("&")` and `split("=")` yourself. It works until the first value with a space, an `=` or an `é` in it.

## The key that is not found
easy | 6 | headers, parsing
kind: bug
part: Take it apart

`read_headers` reads the headers, and `length_of` looks up how long the body is. With the browser of the author it worked. A partner's program sends `content-length: 34`, and the server thinks that there is no body. Find the line and correct it.

```py buggy
def read_headers(lines):
    headers = {}
    for line in lines:
        name, value = line.split(":", 1)
        headers[name.strip()] = value.strip()  #!bug
    return headers

def length_of(lines):
    return int(read_headers(lines).get("content-length", 0))
```

```py tests
length_of(["Host: desk.example", "Content-Length: 34"]) == 34
length_of(["host: desk.example", "content-length: 34"]) == 34
length_of(["CONTENT-LENGTH:34"]) == 34
length_of(["Host: desk.example"]) == 0
read_headers(["Host: desk.example:8000", "Accept: */*"]) == {"host": "desk.example:8000", "accept": "*/*"}
```

### Question
Are `Content-Length` and `content-length` the same key for a dictionary? And for HTTP?

### Logic
1. For HTTP the names of headers are the same in capital and small letters.
2. A dictionary makes a difference between them.
3. So the names are stored in one form, and looked up in the same one.

### Code
```py
def read_headers(lines):
    headers = {}
    for line in lines:
        name, value = line.split(":", 1)
        headers[name.strip().lower()] = value.strip()
    return headers

def length_of(lines):
    return int(read_headers(lines).get("content-length", 0))
```

HTTP/2 even sends all header names in small letters. In FastAPI `request.headers` does not care how you write them.

## Characters and bytes
easy | 3 | encode, Content-Length
kind: trace
part: How long is the body

What does this program print?

```py trace
name = "Zoë"
print(len(name))
print(len(name.encode()))
print(len("AAPL".encode()))
```
```out
3
4
4
```

### Question
Which letters need more than one byte?

### Logic
1. `len` of a text counts characters.
2. Encoded as UTF-8, plain English letters and digits take one byte each, `ë` takes two.

### Code
A server that writes the number of characters into `Content-Length` works in every test with English text. The first customer called Zoë gets an answer that ends too early.

## Half an order
medium | 8 | connection, Content-Length
kind: bug
part: How long is the body

`read_body` gets the connection, the first bytes of the body that have already arrived, and the length from the header. Most orders come in complete. Now and then one ends in the middle of the text. Find the line and correct it.

If the other side hangs up too early, the result is `None`.

```py given
class Connection:
    """A pretend network connection. The bytes arrive in pieces."""
    def __init__(self, *pieces):
        self.pieces = list(pieces)

    def recv(self, n):
        if not self.pieces:
            return b""
        piece = self.pieces.pop(0)
        if len(piece) > n:
            self.pieces.insert(0, piece[n:])
        return piece[:n]
```

```py buggy
def read_body(line, body, length):
    if len(body) < length:  #!bug
        piece = line.recv(1000)
        if not piece:
            return None
        body += piece
    return body
```

```py tests
read_body(Connection(), b"abcd", 4) == b"abcd"
read_body(Connection(b"cd"), b"ab", 4) == b"abcd"
read_body(Connection(b"b", b"c", b"d"), b"a", 4) == b"abcd"
read_body(Connection(b"b", b"c"), b"a", 4) == None
read_body(Connection(), b"", 0) == b""
```

### Question
How often does this code read, and how many pieces can there be?

### Logic
1. `if` reads once more at most.
2. The rest can come in any number of pieces.
3. So the reading has to go on as long as bytes are missing.

### Code
```py
def read_body(line, body, length):
    while len(body) < length:
        piece = line.recv(1000)
        if not piece:
            return None
        body += piece
    return body
```

On your own machine the pieces are almost always big, so tests never see this. The same mistake is common in programs that read a price feed: a message is cut in two, and the program takes the first half for a whole one.

## The answer in bytes
medium | 8 | response, status code
part: Write the answer

Write `answer(status, content=None)`. It returns the bytes of an answer.

- The first line is `HTTP/1.1`, the status and its text. The texts are in `WORDS`.
- With `content`, the body is JSON, and the headers `Content-Type: application/json` and `Content-Length` are there.
- `204` means "done, and there is nothing to show". Such an answer has no body and none of the two headers.

```py starter
import json

WORDS = {200: "OK", 201: "Created", 204: "No Content", 404: "Not Found"}

def answer(status, content=None):
    lines = [f"HTTP/1.1 {status}"]
    return ("\r\n".join(lines) + "\r\n\r\n").encode()
```

```py tests
answer(204) == b"HTTP/1.1 204 No Content\r\n\r\n"
head, body = answer(200, {"id": 7}).split(b"\r\n\r\n", 1)
head.decode().split("\r\n")[0] == "HTTP/1.1 200 OK"
json.loads(body) == {"id": 7}
sorted(head.decode().split("\r\n")[1:]) == [f"Content-Length: {len(body)}", "Content-Type: application/json"]
head, body = answer(200, []).split(b"\r\n\r\n", 1)
(body, "Content-Length: 2" in head.decode()) == (b"[]", True)
head, body = answer(404, {"detail": "No order for Zoë"}).split(b"\r\n\r\n", 1)
(head.decode().split("\r\n")[0], f"Content-Length: {len(body)}" in head.decode()) == ("HTTP/1.1 404 Not Found", True)
```

### Question
An empty list of orders: is that "nothing to show", or is it an answer with the content `[]`?

### Logic
1. Start with the first line: status and `WORDS[status]`.
2. If there is content (`is not None`), make the bytes and add the two headers.
3. Head, empty line, body.

### Code
```py
import json

WORDS = {200: "OK", 201: "Created", 204: "No Content", 404: "Not Found"}

def answer(status, content=None):
    lines = [f"HTTP/1.1 {status} {WORDS[status]}"]
    body = b""
    if content is not None:
        body = json.dumps(content).encode()
        lines += ["Content-Type: application/json", f"Content-Length: {len(body)}"]
    return ("\r\n".join(lines) + "\r\n\r\n").encode() + body
```

"No orders" is a good answer with status 200 and the body `[]`. The page can go through an empty list without a special case.

## The page that never finishes
medium | 4 | response, Content-Length
kind: choice
part: Write the answer

Somebody added a line to the answer of an old hand-written server. Since then the page shows all the data, but the browser goes on loading for a minute. This is the answer:

```http
HTTP/1.1 200 OK
Content-Type: application/json
Content-Length: 120

{"id": 7, "symbol": "AAPL"}
```

What is going on?

```choices
+ The browser waits for 120 bytes | The body has 27 bytes. The header promised 120, so the browser believes that more is on its way.
- The status should be 201 | The status says how it went. It has nothing to do with the end of the answer.
- The JSON is broken somewhere | It is complete and correct. Broken JSON would give an error, not a long wait.
- The browser is slow with big JSON | It handles far bigger answers in a moment.
```

### Question
How does the browser know that the answer is complete?

### Logic
1. It reads the head and finds the promised length.
2. It then reads until it has that many bytes.
3. If fewer come, it waits, until one side closes the connection.

### Code
A promise that is too small is harder to see: the browser stops early, and the end of the text is missing. Let one place in the code write both the body and its length, then they always fit.

## Not here, or not like this
medium | 9 | router, 404, 405
part: A table of addresses

There is a difference between "this address does not exist" (404) and "it exists, but not for this method" (405). Write `handle(method, path)` for the table `ROUTES`. It returns status and content:

- The function that fits is called: `(200, result)`.
- Unknown path: `(404, {"detail": "Not Found"})`.
- Known path, other method: `(405, {"allow": [...]})` with the methods that do exist, sorted.

```py starter
ROUTES = {
    ("GET", "/orders"): lambda: [7, 8],
    ("POST", "/orders"): lambda: {"id": 9},
    ("GET", "/health"): lambda: {"status": "up"},
}

def handle(method, path):
    return 404, {"detail": "Not Found"}
```

```py tests
handle("GET", "/orders") == (200, [7, 8])
handle("POST", "/orders") == (200, {"id": 9})
handle("GET", "/order") == (404, {"detail": "Not Found"})
handle("DELETE", "/orders") == (405, {"allow": ["GET", "POST"]})
handle("POST", "/health") == (405, {"allow": ["GET"]})
ROUTES["PUT", "/limits"] = lambda: "saved"
(handle("PUT", "/limits"), handle("GET", "/limits")) == ((200, "saved"), (405, {"allow": ["PUT"]}))
```

### Question
You did not find the pair of method and path. What else do you have to know to choose between 404 and 405?

### Logic
1. Look up `(method, path)`. If it is there, call the function.
2. Otherwise collect the methods of all entries with this path.
3. If the list is empty, the path is unknown. If not, the method is wrong.

### Code
```py
ROUTES = {
    ("GET", "/orders"): lambda: [7, 8],
    ("POST", "/orders"): lambda: {"id": 9},
    ("GET", "/health"): lambda: {"status": "up"},
}

def handle(method, path):
    if (method, path) in ROUTES:
        return 200, ROUTES[method, path]()
    allowed = sorted(m for m, p in ROUTES if p == path)
    if allowed:
        return 405, {"allow": allowed}
    return 404, {"detail": "Not Found"}
```

A real server puts the methods into the header `Allow`. When you see a 405 in your own work, the address is right and the method is wrong. That saves you from searching in the wrong place.

## A number in the address
hard | 12 | router, path
part: A table of addresses

Now addresses like `/orders/{id}`. Write `find(path)`. `PATTERNS` holds the patterns in order. The result is the first pattern that fits and the values from the address, as text: `("/orders/{id}", {"id": "7"})`. If none fits, it is `None`.

A `{name}` stands for exactly one part between two slashes, and that part must not be empty.

```py starter
PATTERNS = ["/orders", "/orders/open", "/orders/{id}", "/orders/{id}/fills/{nr}"]

def find(path):
    if path in PATTERNS:
        return path, {}
    return None
```

```py tests
find("/orders") == ("/orders", {})
find("/orders/7") == ("/orders/{id}", {"id": "7"})
find("/orders/open") == ("/orders/open", {})
find("/orders/7/fills/2") == ("/orders/{id}/fills/{nr}", {"id": "7", "nr": "2"})
find("/orders/7/fills") == None
find("/orders/") == None
find("/trades/7") == None
find("/orders/7/bills/2") == None
```

### Question
Cut both the pattern and the path at the slashes. When do the two lists fit together?

### Logic
1. `"/orders/7".split("/")` gives `["", "orders", "7"]`. Do the same with the pattern.
2. If the lists differ in length, this pattern does not fit.
3. Go through both with `zip`. A `{name}` takes any text that is not empty, everything else has to be equal.
4. If one part does not fit, go on with the next pattern.

### Code
```py
PATTERNS = ["/orders", "/orders/open", "/orders/{id}", "/orders/{id}/fills/{nr}"]

def fits(pattern, path):
    wanted, given = pattern.split("/"), path.split("/")
    if len(wanted) != len(given):
        return None
    values = {}
    for want, part in zip(wanted, given):
        if want.startswith("{") and part:
            values[want[1:-1]] = part
        elif want != part:
            return None
    return values

def find(path):
    for pattern in PATTERNS:
        values = fits(pattern, path)
        if values is not None:
            return pattern, values
    return None
```

The order of the patterns decides: if `/orders/{id}` stood first, `/orders/open` would be order "open". FastAPI works the same way, so write the fixed addresses above the ones with a value in them.
