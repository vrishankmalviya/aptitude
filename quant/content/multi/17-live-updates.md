---
title: Live updates for each user
about: Polling, server-sent events and WebSockets, and everybody only gets what is theirs
minutes: 30
---

At 10:05 a rule finds a signal. Ben has the page open. How does he learn about it without pressing "reload"? There are three ways, and in this module you build all of them for many users. Each time the question is the same one as always: who is asking, and what may they see? You will also find out why the first and plainest way is often the right one.

| Word | In plain words |
|---|---|
| polling | the page asks again and again: is there anything new? |
| stream | an answer that is not finished at once. It arrives piece by piece |
| server-sent events, SSE | a stream of messages from the server to the page |
| WebSocket | a line that stays open, and on which both sides can talk |
| `async`, `await` | a function that can pause while it waits, so that the server can work for others |
| hub | the place on the server that knows which lines are open, and whose they are |

## Ask again and again: polling

All examples start with these lines. Ben has subscribed to the rule `volume`, Asha to `breakout`, and Mia to all three.

```py given
import asyncio, json
from typing import Annotated
from fastapi import Cookie, Depends, FastAPI, Header, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.responses import StreamingResponse
from fastapi.testclient import TestClient

SESSIONS = {"s-mia": 1, "s-ben": 2, "s-asha": 3}
SUBSCRIPTIONS = {1: {"breakout", "gap", "volume"}, 2: {"volume"}, 3: {"breakout"}}
SIGNALS = [
    {"id": 901, "rule": "breakout", "symbol": "AAPL"},
    {"id": 902, "rule": "volume", "symbol": "NVDA"},
    {"id": 903, "rule": "breakout", "symbol": "GLD"},
]

def current_user(session: Annotated[str | None, Cookie()] = None):
    if session not in SESSIONS:
        raise HTTPException(401, "Please sign in")
    return SESSIONS[session]

User = Annotated[int, Depends(current_user)]     # the number of the user
def as_(name=None): return TestClient(app, cookies={"session": f"s-{name}"} if name else {})
```

The page remembers the number of the last signal it has shown, and asks: what came after it?

```py run
app = FastAPI()

def new_for(user_id, after):
    rules = SUBSCRIPTIONS.get(user_id, set())
    return [s for s in SIGNALS if s["id"] > after and s["rule"] in rules]

@app.get("/signals")
def signals(user_id: User, after: int = 0):
    return new_for(user_id, after)

ben = as_("ben")
print("Ben, first time:", ben.get("/signals").json())
print("Ben, later:     ", ben.get("/signals?after=902").json())
SIGNALS.append({"id": 904, "rule": "volume", "symbol": "TSLA"})
print("Ben, once more: ", ben.get("/signals?after=902").json())
print("Asha:           ", as_("asha").get("/signals?after=902").json())
```
```out
Ben, first time: [{'id': 902, 'rule': 'volume', 'symbol': 'NVDA'}]
Ben, later:      []
Ben, once more:  [{'id': 904, 'rule': 'volume', 'symbol': 'TSLA'}]
Asha:            [{'id': 903, 'rule': 'breakout', 'symbol': 'GLD'}]
```

- `new_for` is the heart of this module. It picks signals by two conditions: newer than `after`, and from a rule this user wants to see.
- `SUBSCRIPTIONS.get(user_id, set())` gives an empty set for somebody without subscriptions. Then the list is empty, and there is no error.
- The page sends `after`, the server gets the user from the session. In a real site the procedure `dbo.signals_for` from the module about shared data does the same in the database.

And this is the code in the page. It is only shown here:

```js
let last = 0;

async function ask() {
  if (document.hidden) return;                   // the tab is in the background
  const answer = await fetch(`/signals?after=${last}`);
  if (answer.status === 401) { location.href = "/login"; return; }
  for (const signal of await answer.json()) {
    show(signal);
    last = signal.id;
  }
}

setInterval(ask, 10000);                         // every 10 seconds
```

- `last` is a variable of the page. So every open tab remembers for itself what it has shown, and the server remembers nothing.
- `setInterval` calls `ask` every 10,000 milliseconds.
- When the session has ended, the answer is a 401, and the page goes to the login.

Is that not a lot of work for the server? Count it: 100 people with an open page and one question every 10 seconds make 10 requests per second. Most of the answers are an empty list. A normal server does not even notice. The price is the delay: a new signal is seen up to 10 seconds late, on average 5.

## Keep the line open: server-sent events

With polling, most answers are "nothing new". Server-sent events turn this around. The page asks once, and the server does not finish its answer. It keeps the line open and sends another piece whenever there is something. It is like a radio: you switch it on once, and then you listen.

For this the server needs a function that hands over its answer in pieces. You know `yield` from the module about Depends: it hands over a value and pauses. A function can do this many times:

```py given
def new_for(user_id, after):
    rules = SUBSCRIPTIONS.get(user_id, set())
    return [s for s in SIGNALS if s["id"] > after and s["rule"] in rules]
```

```py run
app = FastAPI()

@app.get("/live")
def live(user_id: User):
    def events():
        for signal in new_for(user_id, 0):
            yield f"id: {signal['id']}\ndata: {json.dumps(signal)}\n\n"
    return StreamingResponse(events(), media_type="text/event-stream")

print(as_("asha").get("/live").text)
```
```out
id: 901
data: {"id": 901, "rule": "breakout", "symbol": "AAPL"}

id: 903
data: {"id": 903, "rule": "breakout", "symbol": "GLD"}
```

- `events` hands over one message per `yield`, and `StreamingResponse` sends each of them at once.
- A message has a line `id:` and a line `data:`. `\n` stands for the end of a line, so `\n\n` makes an empty line behind the message. The empty line says "this message is complete". If you forget it, the browser waits and shows nothing.
- `json.dumps` turns the dictionary into JSON text.
- `text/event-stream` tells the browser what kind of answer this is.

On the page you need two lines:

```js
const live = new EventSource("/live");
live.onmessage = (event) => show(JSON.parse(event.data));
```

`EventSource` is part of every browser. It sends the cookie along, so `current_user` works as for every other address. It also does something useful by itself. When the line breaks, it connects again after a few seconds and tells the server the last `id` it has seen, in the header `Last-Event-ID`. So the server can go on where it stopped:

```py run
app = FastAPI()

@app.get("/live")
def live(user_id: User, last_event_id: Annotated[int, Header()] = 0):
    def events():
        for signal in new_for(user_id, last_event_id):
            yield f"id: {signal['id']}\ndata: {json.dumps(signal)}\n\n"
    return StreamingResponse(events(), media_type="text/event-stream")

print(as_("asha").get("/live", headers={"Last-Event-ID": "901"}).text)
```
```out
id: 903
data: {"id": 903, "rule": "breakout", "symbol": "GLD"}
```

`Header()` tells FastAPI to read the value from a header. The parameter `last_event_id` belongs to the header `Last-Event-ID`. The first time there is no such header, and the stream begins at 0.

Both examples end by themselves, so that this page can go on. On a real server the function keeps running:

```py
async def events(session, user_id, last):
    while session in SESSIONS:
        for signal in new_for(user_id, last):
            yield f"id: {signal['id']}\ndata: {json.dumps(signal)}\n\n"
            last = signal["id"]
        await asyncio.sleep(1)
```

- `async` marks a function that can pause, and `await` is the place where it does. During this second the server works for others. That is how one server can keep hundreds of lines open.
- `time.sleep(1)` would be a serious mistake here. It does not pause, it stops the whole server for a second, for everybody.
- **`while session in SESSIONS` is the line that gets forgotten.** `current_user` checks the session once, when the stream begins. The stream can stay open for hours. When Mia switches Ben off, his session is deleted, and only this line ends his stream.

Three things to know before you use it at work:

- When nothing happens for a minute, other servers on the way may close the line. Send a sign of life every 15 seconds: `: still here\n\n`. The browser ignores a line that begins with a colon.
- A server in front of yours, such as nginx, may collect the pieces and send them all at once. The header `X-Accel-Buffering: no` switches this off.
- Newer versions of FastAPI have an `EventSourceResponse` in `fastapi.sse`. It writes the lines and the sign of life for you.

## Both directions: WebSockets

Polling and server-sent events bring news from the server to the page. On a **WebSocket** both sides can talk at any time, as on the phone. It begins with a normal request, the handshake. After that the line stays open.

```py run
app = FastAPI()

@app.websocket("/ws")
async def line(socket: WebSocket, user_id: User):
    await socket.accept()
    text = await socket.receive_text()
    await socket.send_text(f"Hello user {user_id}, you said: {text}")

with as_("ben").websocket_connect("/ws") as ben:
    ben.send_text("show me NVDA")
    print(ben.receive_text())
```
```out
Hello user 2, you said: show me NVDA
```

- `@app.websocket` stands where `@app.get` stood before. The function runs for as long as the line is open.
- `user_id: User` works here too. The handshake is a request like any other, and the browser sends the cookie along. A stranger gets a 401 before there is a line.
- `accept` picks up the phone. Then both sides use `send_text` and `receive_text`.
- `websocket_connect` plays the page. At the end of the `with` block it hangs up.

In the page it looks like this:

```js
const line = new WebSocket("wss://desk.example/ws");
line.onopen = () => line.send("show me NVDA");
line.onmessage = (event) => show(event.data);
```

You will find examples that put the user or a token into the address, `/ws/2` or `/ws?token=...`. A number in the address can be typed by anybody, and addresses end up in log files. You have a session cookie, so you need neither.

Now a signal comes in while Ben and Asha both have the page open. Who gets it? The server needs a list of the open lines, sorted by person. This is the **hub**. One person can have several tabs open, so there is a set of lines for every user:

```py given
class Hub:
    def __init__(self):
        self.lines = {}                          # user id: the open lines of this user

    def add(self, user_id, socket):
        self.lines.setdefault(user_id, set()).add(socket)

    def remove(self, user_id, socket):
        self.lines[user_id].discard(socket)
        if not self.lines[user_id]:
            del self.lines[user_id]

    async def send(self, user_id, message):
        for socket in self.lines.get(user_id, set()):
            await socket.send_json(message)

def admin_only(user_id: User):
    if user_id != 1:
        raise HTTPException(403, "Admins only")
```

- A class keeps data and the functions that work with it together. `self` is the hub itself, and `self.lines` is its dictionary.
- `setdefault(user_id, set())` gets the set of this user. If there is none yet, it puts an empty one there first.
- `send` goes through the lines of **one** user. There is no function that sends to everybody, and that is on purpose.

```py run
app = FastAPI()
hub = Hub()

@app.websocket("/ws")
async def line(socket: WebSocket, user_id: User):
    await socket.accept()
    hub.add(user_id, socket)
    try:
        while True:
            await socket.receive_text()
    except WebSocketDisconnect:
        hub.remove(user_id, socket)

@app.post("/signals", dependencies=[Depends(admin_only)])
async def publish(signal: dict):
    for user_id, rules in SUBSCRIPTIONS.items():
        if signal["rule"] in rules:
            await hub.send(user_id, signal)

with as_("ben").websocket_connect("/ws") as ben, as_("asha").websocket_connect("/ws") as asha:
    print("people on the line:", len(hub.lines))
    as_("mia").post("/signals", json={"rule": "volume", "symbol": "TSLA"})
    as_("mia").post("/signals", json={"rule": "breakout", "symbol": "XOM"})
    print("Ben: ", ben.receive_json())
    print("Asha:", asha.receive_json())
print("people on the line:", len(hub.lines))
```
```out
people on the line: 2
Ben:  {'rule': 'volume', 'symbol': 'TSLA'}
Asha: {'rule': 'breakout', 'symbol': 'XOM'}
people on the line: 0
```

- `while True` with `receive_text` waits for whatever the page sends. It keeps the line open and notices when it ends.
- When the page is closed, `receive_text` raises a `WebSocketDisconnect`, and the line leaves the hub. Without this the hub grows with every visit.
- `publish` looks at the subscriptions and tells only those who want this rule. The first message that Asha gets is about XOM. The one about TSLA was not for her.

A line can also die without a word, for example when somebody closes a laptop. Then `send_json` raises an error. One dead line must not keep the others from getting their message. So catch the error, take this line out of the hub, and go on with the next one. Let the loop run over a copy, `list(...)`, because Python does not allow you to change a set while a loop runs over it. You will write this in the practice.

**One check is special for WebSockets.** Any other website can open a line to your server as well, from Ben's own browser. A normal answer from your server cannot be read by other pages, the browser takes care of that. For a WebSocket it does not. But it writes into the header `Origin` which page has opened the line, and JavaScript cannot change this header. So compare it:

```py run
app = FastAPI()

def from_our_page(origin: Annotated[str | None, Header()] = None):
    if origin != "https://desk.example":
        raise HTTPException(403, "This page may not connect")

@app.websocket("/ws", dependencies=[Depends(from_our_page)])
async def line(socket: WebSocket, user_id: User):
    await socket.accept()
    await socket.send_text("connected")

for origin in ["https://desk.example", "https://other.example"]:
    try:
        with as_("ben").websocket_connect("/ws", headers={"origin": origin}) as ben:
            print(origin, "->", ben.receive_text())
    except Exception as refused:
        print(origin, "->", refused.status_code)
```
```out
https://desk.example -> connected
https://other.example -> 403
```

Two more things that come with many users:

- When an account is switched off, its open lines have to be closed too. The check at the handshake was hours ago. The hub knows them: `for socket in list(hub.lines.get(user_id, set())): await socket.close()`.
- The hub is in the memory of one program. Many sites run as four or more copies of the same program. Each copy has a hub of its own, and a signal reaches only the people who are connected to this copy. Then you need something between them, for example Redis. Polling reads from the database and does not have this problem.

## Which one when

| | Polling | Server-sent events | WebSocket |
|---|---|---|---|
| Who talks | the page asks | the server | both |
| Delay | some seconds | nearly none | nearly none |
| After a lost connection | the next question works again | the browser connects again by itself | you have to write it |
| Work for you | little | some | most |

**Start with polling.** Signals come a few times per hour, and nobody notices ten seconds. If something has to be there at once, take server-sent events. Take a WebSocket when the page also has to send a lot, as in a chat or a board on which several people draw.

The typical mistake is the same in all three. The live address was written for one user and shows everybody the same list. In the demo it looks great, because there is only one person. So ask three questions about every live address:

1. **Who is asking?** The session, as everywhere.
2. **What may they see?** Their alerts, and signals of the rules they have subscribed to.
3. **Is this still true an hour later?** A line that stays open needs a check that comes back.

And test it with two people. The important line of the test is the one that says what the other person did **not** get.

# Practice

## Questions per second
easy | 3 | polling, load
kind: number
part: Ask again and again: polling
answer: 40
unit: requests per second

The site has 300 users. All of them have the page open in 2 tabs, and every tab asks for news every 15 seconds. How many requests per second does the server get?

### Question
How many tabs are open altogether? And if each of them asks once in 15 seconds, how many ask in one second?

### Logic
1. 300 users with 2 tabs each are 600 tabs.
2. In 15 seconds each tab asks once, so there are 600 questions in 15 seconds.
3. Divide by 15.

### Code
```py
print(300 * 2 / 15)
```
With `if (document.hidden) return;` in the page only the tab in front asks, and it is half of that. Such a line costs nothing and is forgotten often.

## Who asked first
medium | 9 | polling, global variables
part: Ask again and again: polling

This endpoint is left over from the time with one user. The server remembers in `LAST` what it has already shown. With two users, the one who asks first gets the new signal, and the other one never sees it. Change it:

- the page sends `after`, and 0 is used if it is missing. The server remembers nothing
- everybody gets only the signals of the rules they have subscribed to
- somebody without subscriptions gets an empty list

```py given
from typing import Annotated
from fastapi import Cookie, Depends, FastAPI, HTTPException
SESSIONS = {"s-mia": 1, "s-ben": 2, "s-asha": 3, "s-leo": 5}
SUBSCRIPTIONS = {1: {"breakout", "gap", "volume"}, 2: {"volume"}, 3: {"breakout", "volume"}}
SIGNALS = [{"id": 901, "rule": "breakout", "symbol": "AAPL"}, {"id": 902, "rule": "volume", "symbol": "NVDA"},
           {"id": 903, "rule": "breakout", "symbol": "GLD"}, {"id": 904, "rule": "gap", "symbol": "MSFT"}]
def current_user(session: Annotated[str | None, Cookie()] = None):
    if session not in SESSIONS: raise HTTPException(401, "Please sign in")
    return SESSIONS[session]
User = Annotated[int, Depends(current_user)]
app = FastAPI()
```
```py starter
LAST = 0

@app.get("/signals")
def signals(user_id: User):
    global LAST
    new = [s for s in SIGNALS if s["id"] > LAST]
    if new:
        LAST = new[-1]["id"]
    return new
```
```py tests
from fastapi.testclient import TestClient
def ids(session, path): r = TestClient(app, cookies={"session": session}).get(path); return [s["id"] for s in r.json()] if r.status_code == 200 else r.status_code
ids("s-ben", "/signals") == [902]
ids("s-asha", "/signals") == [901, 902, 903]
ids("s-ben", "/signals") == [902]
ids("s-asha", "/signals?after=902") == [903]
ids("s-mia", "/signals?after=903") == [904]
ids("s-mia", "/signals?after=904") == []
ids("s-leo", "/signals") == []
ids("s-nobody", "/signals") == 401
SIGNALS.append({"id": 905, "rule": "volume", "symbol": "XOM"})
ids("s-ben", "/signals?after=902") == [905]
ids("s-asha", "/signals?after=903") == [905]
```

### Question
`LAST` exists once for the whole server. Whose "last" is it? Who should remember this instead?

### Logic
1. What somebody has already seen belongs to their page. So it arrives as the parameter `after: int = 0`.
2. Get the rules of this user. `SUBSCRIPTIONS.get(user_id, set())` also works for Leo, who has none.
3. Return the signals that are newer than `after` and come from one of these rules.
4. `LAST` and `global` disappear.

### Code
```py
@app.get("/signals")
def signals(user_id: User, after: int = 0):
    rules = SUBSCRIPTIONS.get(user_id, set())
    return [s for s in SIGNALS if s["id"] > after and s["rule"] in rules]
```
Now the same question always gives the same answer. That also helps when an answer gets lost on the way: the page asks again and misses nothing.

## A stream for one person
medium | 10 | server-sent events, Last-Event-ID
part: Keep the line open: server-sent events

`GET /live` sends the alerts that have gone off as a stream. At the moment everybody gets the alerts of everybody, and after a lost connection everything comes once more. Change it:

- only for people who are signed in, all others get a 401
- everybody gets only their own alerts
- every message has an `id:` line with the number of the alert and a `data:` line with its text
- if the browser sends `Last-Event-ID`, only alerts with a higher number are sent

```py given
from typing import Annotated
from fastapi import Cookie, Depends, FastAPI, Header, HTTPException
from fastapi.responses import StreamingResponse
SESSIONS = {"s-mia": 1, "s-ben": 2, "s-asha": 3}
FIRED = [{"id": 1, "user_id": 2, "text": "MSFT is below 400"}, {"id": 2, "user_id": 3, "text": "GLD is below 180"},
         {"id": 3, "user_id": 2, "text": "NVDA is above 140"}, {"id": 4, "user_id": 1, "text": "NVDA is below 125"}]
def current_user(session: Annotated[str | None, Cookie()] = None):
    if session not in SESSIONS: raise HTTPException(401, "Please sign in")
    return SESSIONS[session]
User = Annotated[int, Depends(current_user)]
app = FastAPI()
```
```py starter
@app.get("/live")
def live():
    def events():
        for alert in FIRED:
            yield f"data: {alert['text']}\n\n"
    return StreamingResponse(events(), media_type="text/event-stream")
```
```py tests
from fastapi.testclient import TestClient
def live_of(session, **headers): return TestClient(app, cookies={"session": session}).get("/live", headers=headers)
def fields(message): return {line.partition(":")[0]: line.partition(":")[2].strip() for line in message.split("\n")}
def messages(session, **headers): return [fields(m) for m in live_of(session, **headers).text.split("\n\n") if m.strip()]
messages("s-ben") == [{"id": "1", "data": "MSFT is below 400"}, {"id": "3", "data": "NVDA is above 140"}]
messages("s-asha") == [{"id": "2", "data": "GLD is below 180"}]
messages("s-ben", **{"Last-Event-ID": "1"}) == [{"id": "3", "data": "NVDA is above 140"}]
messages("s-ben", **{"Last-Event-ID": "3"}) == []
messages("s-mia", **{"Last-Event-ID": "3"}) == [{"id": "4", "data": "NVDA is below 125"}]
live_of("s-ben").text.endswith("\n\n") == True
live_of("s-ben").headers["content-type"].startswith("text/event-stream") == True
live_of("s-nobody").status_code == 401
```

### Question
Three things are missing: who is listening, which alerts are theirs, and where the stream should go on. Where does each of them come from?

### Logic
1. The user comes from the session: `user_id: User`.
2. The starting point comes from a header: `last_event_id: Annotated[int, Header()] = 0`.
3. In the loop, leave out alerts of others and alerts whose number is not higher.
4. The message begins with `id: ...` and `\n`, then comes the `data:` line, then the empty line.

### Code
```py
@app.get("/live")
def live(user_id: User, last_event_id: Annotated[int, Header()] = 0):
    def events():
        for alert in FIRED:
            if alert["user_id"] == user_id and alert["id"] > last_event_id:
                yield f"id: {alert['id']}\ndata: {alert['text']}\n\n"
    return StreamingResponse(events(), media_type="text/event-stream")
```
Without the `id:` lines the browser has nothing to send back. The stream then starts from the beginning after every short break, and Ben sees his old alerts again and again.

## The stream from nine o'clock
medium | 4 | sessions, streams
kind: choice
part: Keep the line open: server-sent events

At 9:00 Ben opens the page, and his browser starts the stream `/live`. The endpoint asks for `user_id: User`, and its loop is `while True`. At 12:00 Mia switches Ben off and his session is deleted. What happens to the stream?

```choices
+ It goes on, and Ben keeps getting new signals | The check ran at 9:00, when the stream began. Nobody asks again.
- It ends at once, because the session is gone | The loop does not look at the session. It does not know.
- The next message is a 401 | The status code was sent at 9:00, at the beginning of the answer. It cannot change any more.
- The browser notices it and closes the line | The browser is not told. And it is Ben's browser, so it is not on your side.
```

### Question
When does `current_user` run, and how often?

### Logic
1. A dependency runs before the endpoint, once per request.
2. A stream is one single request that lasts for hours.
3. So the check has to be repeated inside the loop.

### Code
Write `while session in SESSIONS` or ask the database every minute. When the stream ends, the browser connects again by itself, and this time it gets the 401.

## One dead line
hard | 12 | WebSocket, hub
part: Both directions: WebSockets

This hub sends every message to everybody, and it stops at the first line that is dead. Repair `send`:

- it sends only to the lines of `user_id`. If this user has none, nothing happens
- if `send_json` raises an error, the line is removed from the hub, and the others still get the message
- when a user has no line left, the user disappears from `lines` too

`FakeLine` plays a line, so you can test the hub without a browser.

```py given
import asyncio
class FakeLine:
    """Plays an open line and keeps what it was told. A dead one raises an error, like a real one."""
    def __init__(self, dead=False):
        self.dead = dead
        self.got = []
    async def send_json(self, message):
        if self.dead:
            raise RuntimeError("this line is closed")
        self.got.append(message)
```
```py starter
class Hub:
    def __init__(self):
        self.lines = {}

    def add(self, user_id, socket):
        self.lines.setdefault(user_id, set()).add(socket)

    def remove(self, user_id, socket):
        self.lines[user_id].discard(socket)
        if not self.lines[user_id]:
            del self.lines[user_id]

    async def send(self, user_id, message):
        for sockets in self.lines.values():
            for socket in sockets:
                await socket.send_json(message)
```
```py tests
FakeLine.__hash__ = lambda self: 0 if self.dead else 1   # the dead line comes first in every set
hub, tab1, tab2, dead, asha = Hub(), FakeLine(), FakeLine(), FakeLine(dead=True), FakeLine()
for user_id, line in [(2, tab1), (2, dead), (2, tab2), (3, asha)]: hub.add(user_id, line)
asyncio.run(hub.send(2, "NVDA"))
(tab1.got, tab2.got) == (["NVDA"], ["NVDA"])
asha.got == []
[len(hub.lines[2]), dead in hub.lines[2]] == [2, False]
asyncio.run(hub.send(3, "GLD"))
(asha.got, tab1.got) == (["GLD"], ["NVDA"])
asyncio.run(hub.send(99, "for nobody"))
sorted(hub.lines) == [2, 3]
hub.add(5, FakeLine(dead=True))
asyncio.run(hub.send(5, "TSLA"))
sorted(hub.lines) == [2, 3]
```

### Question
The loop goes through the lines of one user. What has to happen with one line that fails, so that the loop still reaches the others?

### Logic
1. `self.lines.get(user_id, set())` gives the lines of this user, or an empty set.
2. Loop over a copy: `list(...)`. You are going to remove lines while the loop runs.
3. Put `try` **inside** the loop, around the one `send_json`. Around the whole loop, the first error would end it.
4. In the `except`, call `self.remove(user_id, socket)`. It also takes the user out when the set is empty.

### Code
```py
class Hub:
    def __init__(self):
        self.lines = {}

    def add(self, user_id, socket):
        self.lines.setdefault(user_id, set()).add(socket)

    def remove(self, user_id, socket):
        self.lines[user_id].discard(socket)
        if not self.lines[user_id]:
            del self.lines[user_id]

    async def send(self, user_id, message):
        for socket in list(self.lines.get(user_id, set())):
            try:
                await socket.send_json(message)
            except Exception:
                self.remove(user_id, socket)
```
Without the `try`, one closed laptop is enough, and everybody behind it in the loop gets no more messages. In the log you only see one harmless looking error.

## The number in the address
hard | 13 | WebSocket, session, Origin
part: Both directions: WebSockets

An AI tool has written this endpoint. Asha's number is 3, so everybody who opens `/ws/3` reads along with her. Change it:

- the address is `/ws`, and the user comes from the session. Strangers are refused
- a line from another page than `https://desk.example` is refused
- when a line is closed, it leaves the hub

```py given
from typing import Annotated
from fastapi import Cookie, Depends, FastAPI, Header, HTTPException, WebSocket, WebSocketDisconnect
SESSIONS = {"s-mia": 1, "s-ben": 2, "s-asha": 3}
def current_user(session: Annotated[str | None, Cookie()] = None):
    if session not in SESSIONS: raise HTTPException(401, "Please sign in")
    return SESSIONS[session]
User = Annotated[int, Depends(current_user)]
class Hub:
    def __init__(self): self.lines = {}
    def add(self, user_id, socket): self.lines.setdefault(user_id, set()).add(socket)
    def remove(self, user_id, socket):
        self.lines[user_id].discard(socket)
        if not self.lines[user_id]: del self.lines[user_id]
    async def send(self, user_id, message):
        for socket in list(self.lines.get(user_id, set())): await socket.send_json(message)
hub = Hub()
app = FastAPI()
@app.post("/tell/{user_id}")
async def tell(user_id: int, text: str): await hub.send(user_id, text)      # only for the tests
```
```py starter
@app.websocket("/ws/{user_id}")
async def line(socket: WebSocket, user_id: int):
    await socket.accept()
    hub.add(user_id, socket)
    while True:
        await socket.receive_text()
```
```py tests
from fastapi.testclient import TestClient
OURS, rule = "https://desk.example", TestClient(app)
def connect(session, origin=OURS, path="/ws"): return TestClient(app, cookies={"session": session}).websocket_connect(path, headers={"origin": origin})
def handshake(*who):
    answer = "refused"
    try:
        with connect(*who): answer = "open"
    except Exception: pass
    return answer
handshake("s-ben") == "open"
hub.lines == {}
handshake("s-nobody") == "refused"
handshake("s-ben", "https://other.example") == "refused"
handshake("s-ben", "https://desk.example.other.example") == "refused"
handshake("s-ben", OURS, "/ws/3") == "refused"
def three_lines():
    seen = []
    try:
        with connect("s-ben") as tab1, connect("s-ben") as tab2, connect("s-asha") as asha:
            seen.append({user: len(lines) for user, lines in hub.lines.items()})
            rule.post("/tell/2?text=NVDA"); rule.post("/tell/3?text=GLD")
            seen.append([tab1.receive_json(), tab2.receive_json(), asha.receive_json()])
    except WebSocketDisconnect: pass
    return seen
three_lines() == [{2: 2, 3: 1}, ["NVDA", "NVDA", "GLD"]]
hub.lines == {}
```

### Question
Who decides at the moment whose messages arrive? And what happens to the hub when somebody closes the page?

### Logic
1. Remove the number from the address and take `user_id: User`. The 401 for strangers comes with it.
2. Write a dependency that reads the header `Origin` and raises a 403 for every other page. Put it into `dependencies=[...]`. Compare the whole address with `!=`, not only its beginning.
3. `receive_text` raises `WebSocketDisconnect` when the line is closed. Put `try` around the loop and remove the line in the `except`.

### Code
```py
def from_our_page(origin: Annotated[str | None, Header()] = None):
    if origin != "https://desk.example":
        raise HTTPException(403, "This page may not connect")

@app.websocket("/ws", dependencies=[Depends(from_our_page)])
async def line(socket: WebSocket, user_id: User):
    await socket.accept()
    hub.add(user_id, socket)
    try:
        while True:
            await socket.receive_text()
    except WebSocketDisconnect:
        hub.remove(user_id, socket)
```
Many examples on the internet have the number of the user in the address, because it is short. They want to show how a WebSocket works, not who may use it.

## A line from another page
medium | 4 | Origin, cookies
kind: choice
part: Both directions: WebSockets

Ben is signed in to the alert desk. In a second tab he opens a page that he found in a mail. Its JavaScript runs `new WebSocket("wss://desk.example/ws")`. What keeps this page from reading Ben's messages?

```choices
+ The server compares the header `Origin` with its own address | The browser writes this header, and JavaScript cannot change it.
- The browser only lets a page talk to its own server | This is how it protects normal answers. For a WebSocket there is no such rule.
- The other page does not know Ben's cookie | It does not need to. The browser can send the cookie along by itself.
- The line begins with `wss`, so it is encrypted | Encryption keeps others from listening. Here the other page is one of the two ends.
```

### Question
The line comes from Ben's own browser. How can the server tell which page has opened it?

### Logic
1. The request comes from the right computer and may even have the right cookie.
2. What is different is the page that started it.
3. This is written in the header `Origin`, and only the server can check it.

### Code
A cookie with `SameSite=Lax` is not sent along from another website. That is a second lock, and you should have both.

## Which way fits
easy | 5 | polling, SSE, WebSocket
kind: match
part: Which one when
labels: polling | server-sent events | WebSocket

Choose the smallest solution that is good enough.

```pairs
New signals, a few per hour. Ten seconds later is early enough => polling | The next question brings them. There is nothing to keep open.
Prices that change every second. The page only shows them => server-sent events | One direction, without a pause, and the browser connects again by itself.
A chat in which both see that the other one is typing => WebSocket | Both sides send all the time.
The number of open alerts in the corner of the page => polling | Nobody needs this to the second.
Several people move the same boxes on one board => WebSocket | Every movement of the mouse goes to the server and on to the others.
The lines of a log file, each at the moment it is written => server-sent events | The server talks, the page listens.
```

### Question
Two questions decide it. Does it have to be there at once? And does the page have to send a lot as well?

### Logic
1. If some seconds do not matter: polling.
2. If it has to be there at once and only the server talks: server-sent events.
3. If both sides talk all the time: WebSocket.

### Code
The way from polling to server-sent events is short, because `new_for` stays the same. So you lose nothing when you start with the small solution.

## It works in the demo
medium | 7 | subscriptions, two users
kind: bug
part: Which one when

`publish` tells everybody who has the page open about a new signal, but only if they have subscribed to its rule. In the demo with one person it worked. Now Asha gets signals of rules she never asked for. Click the line that is wrong, then fix it.

```py given
import asyncio
SUBSCRIPTIONS = {1: {"breakout", "gap", "volume"}, 2: {"volume"}, 3: {"breakout"}}
class Hub:
    """Plays the hub and writes down who was told. The users 1, 2, 3 and 5 have the page open."""
    def __init__(self):
        self.lines = {1: {"a line"}, 2: {"a line"}, 3: {"a line"}, 5: {"a line"}}
        self.told = []
    async def send(self, user_id, message):
        self.told.append(user_id)
hub = Hub()
```
```py buggy
async def publish(signal):
    for user_id in hub.lines:
        if any(signal["rule"] in rules for rules in SUBSCRIPTIONS.values()):  #!bug
            await hub.send(user_id, signal)
```
```py tests
def told(rule): hub.told.clear(); asyncio.run(publish({"rule": rule, "symbol": "NVDA"})); return sorted(hub.told)
told("volume") == [1, 2]
told("breakout") == [1, 3]
told("gap") == [1]
told("reversal") == []
```

### Question
The condition decides about one person, `user_id`. Does this person appear in it?

### Logic
1. `any(...)` goes through the subscriptions of all users.
2. So the condition says: somebody has subscribed to this rule. Then everybody is told.
3. The right question is: has **this** user subscribed to it?
4. User 5 has no subscriptions at all, so use `.get(user_id, set())`.

### Code
```py
async def publish(signal):
    for user_id in hub.lines:
        if signal["rule"] in SUBSCRIPTIONS.get(user_id, set()):
            await hub.send(user_id, signal)
```
A test with one user can never find this. With two users and different subscriptions it takes one line, the one that says what Asha did not get.
