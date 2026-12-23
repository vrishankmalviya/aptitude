---
title: Cookies, sessions and tokens
about: How a server that forgets everything still knows it is you
minutes: 20
---

A server forgets you after every answer. The next request arrives, and nothing in it says that it comes from the same person as the one a second ago. So the browser has to show something with each request that says who it is. After this module you can hand out such a proof, check it and take it back. Without it your site cannot tell Ben from Asha, and nobody can have their own alerts.

| Word | In plain words |
|---|---|
| cookie | a small text that the server gives to the browser, and the browser shows it again with every request |
| session | an entry on the server that says: this number belongs to Ben |
| token | a text that says who you are and carries a seal |
| signature | the seal, which only somebody with the secret key can make |
| JWT | the usual standard for such a token |

## The browser shows a cookie

A **cookie** is like a cloakroom ticket. The server hands it out once, the browser keeps it and shows it again on every visit. The browser does this by itself, your page needs no code for it.

First the server hands one out:

```py run
from fastapi import FastAPI, Response
from fastapi.testclient import TestClient

app = FastAPI()

@app.post("/hello")
def hello(name: str, response: Response):
    response.set_cookie("visitor", name)
    return "Nice to meet you"

ben = TestClient(app)
answer = ben.post("/hello?name=Ben")
print(answer.json())
print(answer.headers["set-cookie"])
```
```out
Nice to meet you
visitor=Ben; Path=/; SameSite=lax
```

- `response: Response` gives you the answer that FastAPI is about to send. So you can add something to it.
- `response.set_cookie("visitor", name)` adds a header called `Set-Cookie`. This cookie has the name `visitor` and the value `Ben`.
- From now on Ben's browser adds the header `Cookie: visitor=Ben` to every request to this site.

Then the server reads it:

```py run
from typing import Annotated
from fastapi import Cookie, FastAPI
from fastapi.testclient import TestClient

app = FastAPI()

@app.get("/who")
def who(visitor: Annotated[str | None, Cookie()] = None):
    return visitor

ben = TestClient(app, cookies={"visitor": "Ben"})   # a browser that already has the cookie
stranger = TestClient(app)
print("Ben:", ben.get("/who").json())
print("stranger:", stranger.get("/who").json())
```
```out
Ben: Ben
stranger: None
```

The parameter `visitor` works like the one for a header in the module about requests. Read it piece by piece:

- `str | None` is the type: a text, or nothing.
- `Cookie()` says where the value comes from: the cookie with the same name as the parameter. Without it, FastAPI would look for `?visitor=` in the address.
- `Annotated[type, note]` is how Python sticks this note on the type. FastAPI reads it.
- `= None` is the value for a browser without this cookie. Without it, the stranger would get a 422.

This is not a login yet. A cookie lies on the user's computer, and the user can change it. Press F12 in your browser and look under "Application" or "Storage". There are the cookies of the site you have open, and you can type into them. Ben turns `visitor=Ben` into `visitor=Mia`, and the server believes him. So a cookie must never say **who** somebody is, unless the server can notice a change. The next two parts show two ways to do that.

A cookie that matters needs these settings:

```py
response.set_cookie("session", value, httponly=True, secure=True, samesite="lax", max_age=1800)
```

| Setting | Effect |
|---|---|
| `httponly=True` | JavaScript cannot read it, so a script that sneaks into your page cannot steal it |
| `secure=True` | it is only sent over HTTPS, the encrypted way, so nobody can read it on the way |
| `samesite="lax"` | it is not sent when another website makes the browser POST to yours |
| `max_age=1800` | the browser throws it away after 1800 seconds. Without this setting it goes when the browser closes |

## A session: the server remembers

Back to the cloakroom. The number on your ticket says nothing about you. The list behind the counter says which coat belongs to it. A **session** works the same way: the cookie holds nothing but a long **random number**, and the server keeps a table that says to whom it belongs.

```py run
import secrets

SESSIONS = {}   # session id -> user id

def start(user_id):
    session_id = secrets.token_urlsafe(32)
    SESSIONS[session_id] = user_id
    return session_id

ben = start(2)
print("length of the id:", len(ben))
print("it belongs to user", SESSIONS.get(ben))
print("a made-up id:", SESSIONS.get("abc123"))
```
```out
length of the id: 43
it belongs to user 2
a made-up id: None
```

- `secrets.token_urlsafe(32)` makes a long random text. This is the **session id**, and it goes into the cookie.
- `SESSIONS[session_id] = user_id` writes down whose it is. On your site this is a table in the database.
- `SESSIONS.get(...)` looks it up. For an id that the server never gave out it finds `None`.

Now it does not help Ben to change his cookie. Another number belongs to nobody, and there are far too many to guess one.

Always use `secrets` for this, never `random`. The numbers of `random` are made for games and simulations. Whoever has seen enough of them can work out the next ones.

The best thing about a session: you can **end** it whenever you want.

```py run
SESSIONS = {"s-ben": 2, "s-asha": 3}
SESSIONS.pop("s-ben", None)
SESSIONS.pop("s-ben", None)
print("Ben's cookie now belongs to", SESSIONS.get("s-ben"))
print(SESSIONS)
```
```out
Ben's cookie now belongs to None
{'s-asha': 3}
```

`.pop(key, None)` removes an entry from a dictionary. The `None` means: if there is nothing under this key, that is fine. Without it, the third line would stop with an error.

The entry is gone, so the cookie is worth nothing now. That is true for every copy of it as well.

## A token: the server signs

The second way needs no table. The server writes the user into the cookie and puts a seal on it, the **signature**. It is like the seal on a certificate: everybody can read the text, but only one office has the stamp. And this seal is made from the text itself, so it fits only this one text.

```py given
import hashlib, hmac

KEY = b"only-the-server-knows-this"

def mark(text):
    return hmac.new(KEY, text.encode(), hashlib.sha256).hexdigest()
```

`mark` makes the seal for a text. The examples below use it.

- `b"..."` is a text as **bytes**, the numbers that a computer stores for the letters. Functions that sign want bytes. `text.encode()` turns a normal text into bytes.
- `hmac.new(KEY, ..., hashlib.sha256)` mixes the secret key with the text.
- `.hexdigest()` gives the result back as a text of 64 characters.

```py run
print(mark("user=2"))
print(mark("user=2"))
print(mark("user=1"))
```
```out
632b4d802fa1c92d3c007fe9f17aac63c4e900c62701607d562093e585af3873
632b4d802fa1c92d3c007fe9f17aac63c4e900c62701607d562093e585af3873
6539b485c6c9c7429a2bb961e4491c73629fd724a501a0bd12916c8f6d8688a3
```

The same text always has the same seal. One other character, and the seal is a completely different one. Text and seal together are a **token**:

```py run
def sign(text):
    return f"{text}.{mark(text)}"

def read(token):
    text, seal = token.split(".")
    if hmac.compare_digest(seal, mark(text)):
        return text
    return None

token = sign("user=2")
print(token)
print("unchanged:", read(token))
print("changed:  ", read(token.replace("user=2", "user=1")))
```
```out
user=2.632b4d802fa1c92d3c007fe9f17aac63c4e900c62701607d562093e585af3873
unchanged: user=2
changed:   None
```

- `sign` writes the text, a dot and the seal.
- `read` makes the seal **again** from the text that arrived, and compares it with the seal that arrived.
- `hmac.compare_digest(a, b)` is an `==` for secrets. It always takes the same time, so nobody can measure how many letters were already right.

Ben can still change the text in his cookie. But he cannot make the seal that belongs to it, because he does not have the key.

A **JWT** (JSON Web Token) is this idea as a standard. The package PyJWT makes and reads them. You install it as `PyJWT` and import it as `jwt`:

```py run
import jwt

SECRET = "a-long-secret-that-only-the-server-knows"
token = jwt.encode({"sub": "2", "exp": 4102444800}, SECRET, algorithm="HS256")
print(token)
print(jwt.decode(token, SECRET, algorithms=["HS256"]))
```
```out
eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIyIiwiZXhwIjo0MTAyNDQ0ODAwfQ.TUFmzmNs4d1GgUBZWHRFTpOz-TpdkTPR2KtUqtcvAIg
{'sub': '2', 'exp': 4102444800}
```

- The token has three parts with dots between them: a header, the data, the signature.
- The data are a dictionary. Its entries are called **claims**. `sub` is the user. `exp` is the time at which the token runs out, in seconds since 1970.
- `jwt.decode` checks the seal and the end time and gives the data back. If one of them is wrong, it raises an error.

Now look what somebody can do who has the token but **not** the key:

```py run
import base64

token = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIyIiwiZXhwIjo0MTAyNDQ0ODAwfQ.TUFmzmNs4d1GgUBZWHRFTpOz-TpdkTPR2KtUqtcvAIg"
middle = token.split(".")[1]
print(base64.urlsafe_b64decode(middle + "=="))
```
```out
b'{"sub":"2","exp":4102444800}'
```

**Base64** is a way to write any data with letters and digits only. It is a way of writing, not a lock, and everybody can turn it back. The `==` fills up the end, which tokens leave out.

So a signature protects against **changes**, not against **reading**. Never put a password or anything private into a token.

## Which one to choose

| | Session | Token (JWT) |
|---|---|---|
| Where the truth is | table on the server | in the token |
| Look something up on every request | yes, one row | no |
| End it at once | delete the row | not possible, it is valid until it runs out |
| A new role | works at the next request | works when a new token is made |
| Good for | websites with a login | calls between servers, company login |

For a website with one server and one database, take **sessions**. One lookup per request costs almost nothing. Logging out, switching somebody off and changing a role work at once.

Code from an AI often brings a JWT instead, because so many examples on the internet do. Then somebody needs a logout and builds a table of blocked tokens. That is a session again, only with more work.

You will still meet tokens. The company login hands you one, and it has to be checked correctly.

# Practice

## Change the cookie
easy | 3 | cookies, trust
kind: choice
part: The browser shows a cookie

After the login the site sets the cookie `user=ben`. On every request the server reads the name from it. What is wrong?

```choices
+ Ben can change it to `user=mia` and is Mia | The cookie lies on his computer. The server believes whatever arrives.
- Cookies are deleted after an hour | That depends on `max_age`. It is not the problem here.
- The name should be the email address instead | Then he writes Mia's email address into it.
- Nothing, a cookie is sent encrypted | HTTPS protects it on the way. Ben sits at the beginning of the way and can write what he likes.
```

### Question
Who can write into a cookie, and does the server have a way to notice?

### Logic
1. A cookie is a text on the user's computer.
2. The browser shows it in the developer tools, and there it can be changed.
3. The server compares it with nothing. So any name is accepted.

### Code
Two ways out: a random number that the server looks up (session), or a seal that shows every change (token).

## Read the cookie
easy | 4 | cookies, Annotated
part: The browser shows a cookie

Some people like a dark page. Their browser has a cookie with the name `theme`, for example `theme=dark`. `GET /theme` should return its value, and `"light"` for a browser without the cookie. At the moment it looks in the wrong place. Change the parameter.

```py given
from typing import Annotated
from fastapi import Cookie, FastAPI
app = FastAPI()
```
```py starter
@app.get("/theme")
def show_theme(theme: str = "light"):
    return theme
```
```py tests
from fastapi.testclient import TestClient
def ask(cookies, address="/theme"): return TestClient(app, cookies=cookies).get(address).json()
ask({"theme": "dark"}) == "dark"
ask({"theme": "blue"}) == "blue"
ask({}) == "light"
ask({"visitor": "dark"}) == "light"
ask({}, "/theme?theme=dark") == "light"
```

### Question
Where does FastAPI look for `theme` now, and which note tells it to look into the cookies?

### Logic
1. A plain `theme: str` is read from the address, after the `?`.
2. `Cookie()` is the note that says: take it from the cookie with this name.
3. The note is put on the type with `Annotated[str, Cookie()]`.
4. The `= "light"` at the end stays. It is the value for browsers without the cookie.

### Code
```py
@app.get("/theme")
def show_theme(theme: Annotated[str, Cookie()] = "light"):
    return theme
```
A color may live in a plain cookie. If somebody changes it, they get another color and nothing else.

## The settings of a cookie
easy | 5 | cookies, HttpOnly, Secure, SameSite
part: The browser shows a cookie

Complete `POST /login`. It sets a cookie with the name `session` and the value `NEW_ID`. JavaScript cannot read it, it is only sent over HTTPS, it is not sent with a POST from other sites (`lax`), and it lives for 8 hours.

```py starter
from fastapi import FastAPI, Response

app = FastAPI()
NEW_ID = "s-3f9a71c0"

@app.post("/login")
def login(response: Response):
    # set the cookie here
    return {"ok": True}
```
```py tests
from fastapi.testclient import TestClient
header = TestClient(app).post("/login").headers.get("set-cookie", "")
parts = [p.strip().lower() for p in header.split(";")]
parts[0] == "session=s-3f9a71c0"
("httponly" in parts) == True
("secure" in parts) == True
("samesite=lax" in parts) == True
("max-age=28800" in parts) == True
```

### Question
One call sets the cookie. Each wish in the text is one argument of it.

### Logic
1. `response.set_cookie(name, value, ...)` writes the header `Set-Cookie`.
2. "JavaScript cannot read it" is `httponly`, "only over HTTPS" is `secure`.
3. `max_age` counts in seconds. 8 hours are `8 * 3600`.

### Code
```py
from fastapi import FastAPI, Response

app = FastAPI()
NEW_ID = "s-3f9a71c0"

@app.post("/login")
def login(response: Response):
    response.set_cookie("session", NEW_ID, httponly=True, secure=True, samesite="lax", max_age=8 * 3600)
    return {"ok": True}
```
A cookie without `httponly` looks and works the same, so nobody notices when it is missing. Look at the header once, for every cookie that matters.

## A good session id
easy | 3 | randomness, secrets
kind: choice
part: A session: the server remembers

Which value is good as a session id?

```choices
+ `secrets.token_urlsafe(32)` | A long random text from a source that is made for secrets. Nobody can guess it or work it out.
- The next free number, such as `1042` | If yours is 1042, somebody else has 1041.
- The name and the time of the login, such as `ben-09:14` | Both can be guessed. There are only 1440 minutes in a day.
- `random.randint(1, 1_000_000_000_000)` | Large, but `random` is made for simulations. After enough numbers the next one can be worked out.
```

### Question
A stranger knows how your code works, knows Ben's name, and can try thousands of values. Which value still tells them nothing?

### Logic
1. Leave out what follows from things that are known: a name, a time.
2. Leave out what follows from other values: a counter, and `random`.
3. What is left comes from a source made for secrets.

### Code
"It looks random" is not enough. Ask instead: could somebody who knows my code work it out?

## Start, look up, end
easy | 8 | sessions, secrets
part: A session: the server remembers

Write the three functions of a session store:

- `start(user_id)` makes a new id with `secrets.token_urlsafe(32)`, writes down whose it is, and returns the id.
- `user_of(session_id)` returns the user id, or `None` if there is no such session. For a browser without a cookie it is called with `None`.
- `end(session_id)` removes the session. If it is already gone, nothing happens.

```py starter
import secrets

SESSIONS = {}   # session id -> user id

def start(user_id):
    session_id = ...
    return session_id

def user_of(session_id):
    return ...

def end(session_id):
    ...
```
```py tests
a = start(2)
b = start(2)
c = start(3)
len({a, b, c}) == 3
min(len(str(a)), len(str(b)), len(str(c))) >= 40
[user_of(a), user_of(b), user_of(c)] == [2, 2, 3]
user_of("made-up") == None
user_of(None) == None
once = end(a)
[user_of(a), user_of(b), user_of(c)] == [None, 2, 3]
twice = end(a)
unknown = end("made-up")
[user_of(a), user_of(b), user_of(c)] == [None, 2, 3]
```

### Question
A dictionary from the random id to the user. Ben can have two sessions at once, on his computer and on his phone.

### Logic
1. The key is the session id, not the user. Otherwise the second login would throw out the first.
2. An unknown id must not cause an error. `.get(...)` returns `None` then.
3. `.pop(key, None)` removes the entry and does not mind if there is none.

### Code
```py
import secrets

SESSIONS = {}   # session id -> user id

def start(user_id):
    session_id = secrets.token_urlsafe(32)
    SESSIONS[session_id] = user_id
    return session_id

def user_of(session_id):
    return SESSIONS.get(session_id)

def end(session_id):
    SESSIONS.pop(session_id, None)
```
On your site this is a table. A dictionary is empty after every restart, and then everybody has to sign in again.

## With or without the key
easy | 3 | signatures, tokens
kind: match
part: A token: the server signs
labels: anybody can | needs the key

Ben has the signed token from his cookie, but not the secret key of the server. What can he do with it?

```pairs
Read what is written inside => anybody can | The text is not encrypted, only sealed.
Make the right seal for a changed text => needs the key | That is the whole point of a signature.
Write another user id into the text => anybody can | But the old seal does not fit any more, and the server refuses it.
Make a new token for Mia that the server accepts => needs the key | A token without a seal that fits is only a text.
Copy the token to another computer and use it there => anybody can | The seal still fits. That is why cookies need `httponly` and `secure`.
```

### Question
Think of the certificate: what can everybody do with it, and what can only the office with the stamp do?

### Logic
1. Reading, copying and scribbling need no stamp.
2. Only making a seal that fits needs the key.

### Code
Two dangers are left: a stolen token, and a key that gets out. Whoever has the key can be any user.

## Read a token
medium | 6 | JWT, base64
part: A token: the server signs

Show that a token is no safe place for secrets. Complete `peek(token)`. It returns the data of a JWT as a dictionary, **without** the key and without the package `jwt`.

```py starter
import base64, json

def peek(token):
    middle = token     # take only the second of the three parts
    data = b"{}"       # decode the middle part here
    return json.loads(data)
```
```py tests
import jwt
peek(jwt.encode({"sub": "2", "role": "user"}, "k" * 32, algorithm="HS256")) == {"sub": "2", "role": "user"}
peek(jwt.encode({"sub": "17"}, "another key, also unknown to peek", algorithm="HS256")) == {"sub": "17"}
peek(jwt.encode({"sub": "3", "name": "Asha", "exp": 4102444800}, "k" * 32, algorithm="HS256")) == {"sub": "3", "name": "Asha", "exp": 4102444800}
peek(jwt.encode({"sub": "3", "note": "really???"}, "k" * 32, algorithm="HS256")) == {"sub": "3", "note": "really???"}
```

### Question
Cut the token at the dots, take the part in the middle, and turn the base64 back.

### Logic
1. `token.split(".")` gives a list with three parts. The data are the part with the index 1.
2. `base64.urlsafe_b64decode(...)` turns it back. Add `"=="` to the end first, as in the lesson.
3. `json.loads` is already there. It makes a dictionary from the JSON text.

### Code
```py
import base64, json

def peek(token):
    middle = token.split(".")[1]
    data = base64.urlsafe_b64decode(middle + "==")
    return json.loads(data)
```
That is all it takes. A token may say "user 2, valid until six o'clock", but never anything that Ben must not read. The `urlsafe` matters: tokens write `-` and `_` where normal base64 has `+` and `/`.

## Notice a change
hard | 9 | HMAC, signatures
part: A token: the server signs

`sign(user_id)` makes a small token that looks like `2.<seal>`. `check(token)` should return the user id as a number. At the moment it believes everything. Change it: it returns the number only if the seal fits, otherwise `None`. It must survive any text that a stranger sends, also one without a dot or with letters such as `ä`.

```py given
import hashlib, hmac
KEY = b"only-the-server-knows-this"
def mark(text):
    return hmac.new(KEY, text.encode(), hashlib.sha256).hexdigest()
def sign(user_id):
    return f"{user_id}.{mark(str(user_id))}"
```
```py starter
def check(token):
    text, dot, seal = token.partition(".")
    return int(text)
```
```py tests
t = sign(2)
check(t) == 2
check(sign(31)) == 31
check("1." + t.split(".")[1]) == None
check(t[:-1]) == None
check("2.") == None
check("2") == None
check("") == None
check("abc.def") == None
check("2.\u00e4\u00f6") == None
```

### Question
What would the right seal for `text` be, and is it the one that arrived?

### Logic
1. `partition(".")` cuts at the first dot. It always gives three parts, also when there is no dot. Then `seal` is an empty text.
2. `mark(text)` makes the seal that belongs to the text.
3. Compare it with `seal`. If they differ, return `None`. This has to come **before** `int(text)`, because `int("abc")` is an error.
4. `hmac.compare_digest` refuses texts with letters such as `ä`. Give it bytes instead: `seal.encode()` on one side, `mark(text).encode()` on the other.

### Code
```py
def check(token):
    text, dot, seal = token.partition(".")
    if not hmac.compare_digest(seal.encode(), mark(text).encode()):
        return None
    return int(text)
```
First check the seal, then use the text. For real work take a finished package such as `jwt`. This exercise is here so that you know what it does.

## Session or token
easy | 4 | sessions, JWT, trade-offs
kind: match
part: Which one to choose
labels: session | token

Which of the two fits the sentence?

```pairs
Mia switches Ben off, and his next click already fails => session | The server looks at its table on every request.
The server needs no lookup to know who is asking => token | Everything it needs is in the token itself.
Asha clicks "sign out everywhere" and it works at once => session | Delete her rows, and all her cookies are worthless.
It stays valid until it runs out, whatever happens => token | A signature cannot be taken back.
The company login hands you one after the sign-in => token | You check its signature and then start your own session.
The cookie holds nothing but a random number => session | All the meaning is in the table.
```

### Question
For each sentence ask: does the server look something up, or does the browser bring everything along?

### Logic
1. What must work "at once" needs a table that the server controls.
2. What works without a lookup means that the information is in the token.

### Code
For your site: sessions for the browser, and tokens only where another system gives you one.

## The stolen laptop
medium | 5 | JWT, revocation
kind: choice
part: Which one to choose

The site uses tokens that are valid for 24 hours. Ben signed in at 9:00. At 10:00 his laptop is stolen, and Mia switches off his account. What is true?

```choices
+ The thief can go on using the site until 9:00 tomorrow | The token is still sealed correctly. Only a look into the users table on every request would show that the account is off.
- The token stops working at 10:00, because the account is off | The server does not ask the table. That is the whole idea of a token.
- Changing Ben's password makes the token invalid | The token was not made from the password. It does not notice.
- The thief needs Ben's password to use the token | Whoever has the token is Ben, as with a session cookie.
```

### Question
What does the server check when a token arrives: a table or a seal?

### Logic
1. The seal was right at 9:00 and stays right.
2. The end time inside says 9:00 tomorrow.
3. Nothing in the token changes when somebody edits a table.

### Code
To stop the thief you need a lookup on each request. Then you have a session, and a session needs no token.
