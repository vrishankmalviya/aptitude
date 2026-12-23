---
title: Keys for programs
about: API keys, scopes, short tokens that renew themselves, and signed requests
minutes: 30
---

People sign in with a password. Programs cannot: a trading script runs at night, and nobody is there to type. So programs get keys. In this module you make keys that you can take back, you give each one only the rights it needs, you build the pair of a short and a long token that mobile apps use, and you check signed requests, the way exchanges do it. Anybody who works with trading systems meets all four.

| Word | In plain words |
|---|---|
| API key | a long random text that a program sends with every request. It says who is calling |
| scope | one right that belongs to a key, for example `orders:write` |
| access token | a pass for a few minutes. The server only checks its signature |
| refresh token | a long-lived ticket that is good for one thing: a new access token |
| HMAC | a mark made from a text and a secret. Only somebody with the secret can make it |
| nonce | a random text that is used once |

## A key for a script

Asha's script asks for prices every minute. It gets a key and sends it in a header with every request. This is how you make one:

```py given
import hashlib, hmac, secrets, time
from dataclasses import dataclass
from typing import Annotated
import jwt
from fastapi import Depends, FastAPI, Header, HTTPException
from fastapi.testclient import TestClient

def digest(text):
    return hashlib.sha256(text.encode()).hexdigest()
```

```py run varies
KEYS = {}                            # the table api_keys

def make_key(user_id, name):
    key_id = secrets.token_hex(4)
    key = f"desk_{key_id}_{secrets.token_hex(24)}"
    KEYS[key_id] = {"user_id": user_id, "name": name, "hash": digest(key), "active": True}
    return key

print("show this once:", make_key(3, "night prices"))
print("in the table:  ", KEYS)
```
```out 316bbf
show this once: desk_68ed9d2c_27e60e2d33baf23b66a0189998b4c6656cea0547a43cb91b
in the table:   {'68ed9d2c': {'user_id': 3, 'name': 'night prices', 'hash': '86b9b23493ef5c544fe21b247e1e7c386ea83f4e342d799711499089e6e01ea1', 'active': True}}
```

- `secrets` makes random texts that nobody can guess. Never use the module `random` for this.
- The key has three parts: the word `desk`, a short number that is not secret, and the secret itself.
- The table holds only the **hash**. If somebody copies the table, they have no working key. This also means that you cannot show the key a second time. Whoever loses it gets a new one.
- The short number helps you. A list can say "the key `desk_7f3a91c2`, for the night prices, made in March", without anybody seeing the secret. And tools that search code for forgotten secrets can recognise the word at the beginning.

For passwords you learned that SHA-256 is too fast. Why is it fine here? A password is short and made by a person, so somebody can try millions of likely ones. This secret is 24 random bytes. Nobody can try even a tiny part of them, however fast the hash is. And a key is checked on every request, so it should be quick.

Checking is the other way round:

```py run
KEYS = {"7f3a91c2": {"user_id": 3, "name": "night prices", "hash": digest("desk_7f3a91c2_abc"), "active": True},
        "11d0e8b7": {"user_id": 2, "name": "old laptop", "hash": digest("desk_11d0e8b7_xyz"), "active": False}}

app = FastAPI()

def caller(x_api_key: Annotated[str, Header()] = ""):
    parts = x_api_key.split("_")
    row = KEYS.get(parts[1]) if len(parts) == 3 else None
    if row is None or not row["active"] or not hmac.compare_digest(row["hash"], digest(x_api_key)):
        raise HTTPException(401, "This key does not work")
    return row

@app.get("/prices")
def prices(key: Annotated[dict, Depends(caller)]):
    return {"AAPL": "187.25", "asked_by": key["name"]}

script = TestClient(app)
for key in ["desk_7f3a91c2_abc", "desk_7f3a91c2_wrong", "desk_11d0e8b7_xyz", ""]:
    answer = script.get("/prices", headers={"X-API-Key": key})
    print(answer.status_code, answer.json())
```
```out
200 {'AAPL': '187.25', 'asked_by': 'night prices'}
401 {'detail': 'This key does not work'}
401 {'detail': 'This key does not work'}
401 {'detail': 'This key does not work'}
```

- The short number finds the row, the hash decides. `hmac.compare_digest` is an `==` for secrets that always takes the same time.
- A key that was switched off stops working with the next request. That is the great advantage over a signed token.
- All failures give the same answer. A thief should not learn which part was right.

Give every script a key of its own, with a name. If one leaks, you switch off one and nothing else stands still. Send a key only in a header, never in the address: addresses end up in logs. And store the time of the last use. A key that nobody has used for three months can go.

## Only the rights it needs

The script reads prices. If its key also sends orders, a leaked key costs real money. So a key has **scopes**, a short list of what it may do:

```py run
KEYS = {"aaaa1111": {"name": "night prices", "scopes": {"prices:read"}, "hash": digest("desk_aaaa1111_k")},
        "bbbb2222": {"name": "robot", "scopes": {"prices:read", "orders:write"}, "hash": digest("desk_bbbb2222_k")}}
app = FastAPI()

def caller(x_api_key: Annotated[str, Header()] = ""):
    row = KEYS.get(x_api_key[5:13])
    if row is None or not hmac.compare_digest(row["hash"], digest(x_api_key)):
        raise HTTPException(401, "This key does not work")
    return row

def needs(scope):
    def check(key: Annotated[dict, Depends(caller)]):
        if scope not in key["scopes"]:
            raise HTTPException(403, f"This key lacks the scope {scope}")
        return key
    return check

@app.post("/orders", dependencies=[Depends(needs("orders:write"))])
def send_order():
    return {"status": "sent"}

for key in ["desk_bbbb2222_k", "desk_aaaa1111_k", "desk_cccc3333_k"]:
    answer = TestClient(app).post("/orders", headers={"X-API-Key": key})
    print(answer.status_code, answer.json())
```
```out
200 {'status': 'sent'}
403 {'detail': 'This key lacks the scope orders:write'}
401 {'detail': 'This key does not work'}
```

- `needs("orders:write")` builds a check for one scope. It is the same pattern as `require("admin")` for roles.
- 401 means: I do not know who you are. 403 means: I know you, but you may not do this.

A scope never gives more than its owner has. Ben may only see orders that belong to Ben, so a key of Ben with `orders:read` shows only Ben's orders. **The scope and the owner are two checks, and both are needed.** Exchanges work the same way: a key for reading, a key for trading, and one for withdrawing money that hardly anybody should ever make.

## Short tokens that renew themselves

A mobile app cannot ask for the password every day, and a stolen pass should not work for a month. Both wishes are met with two tokens:

- The **access token** lives for ten minutes. It is a signed token (JWT), so every server can check it without a database. Nobody can take it back, but it is soon worthless.
- The **refresh token** lives for weeks. It is random, stored as a hash in a table, and it is sent to one address only, to get the next access token. So you can end it at any time.

One more idea makes theft visible: **rotation**. Each refresh token works once. Whoever uses it gets a new one with the new access token.

```py given
SECRET = "only-for-this-lesson-please-no-real-key"
REFRESH = {}                         # the hash of the token -> what we know about it

def new_refresh(user_id, family):
    token = secrets.token_urlsafe(32)
    REFRESH[digest(token)] = {"user_id": user_id, "family": family, "used": False}
    return token

def new_pair(user_id, family):
    access = jwt.encode({"sub": str(user_id), "exp": int(time.time()) + 600}, SECRET, algorithm="HS256")
    return access, new_refresh(user_id, family)

def refresh(token):
    row = REFRESH.get(digest(token))
    if row is None:
        return "sign in again"
    if row["used"]:                  # somebody uses an old one: there are two copies
        for key in [k for k, r in REFRESH.items() if r["family"] == row["family"]]:
            del REFRESH[key]
        return "alarm, sign in again"
    row["used"] = True
    return new_pair(row["user_id"], row["family"])
```

A **family** is one sign-in on one device, with all the refresh tokens that came out of it. Now a thief copies Ben's refresh token:

```py run
_, first = new_pair(2, "ben-phone")
stolen = first                       # the thief has a copy

_, second = refresh(first)           # the app of Ben renews
print("tokens of this family:", len(REFRESH))

print("the thief tries:", refresh(stolen))
print("Ben tries:      ", refresh(second))
print("tokens of this family:", len(REFRESH))
```
```out
tokens of this family: 2
the thief tries: alarm, sign in again
Ben tries:       sign in again
tokens of this family: 0
```

- Ben's app used the token first, and it was marked as used.
- The thief comes with the same one. A used token should never come back, so there must be two copies. The server cannot know which of the two is Ben, so it ends the whole family.
- Ben has to sign in once more. That is unpleasant, but the thief is out.

If the thief had been quicker, it would have been Ben's app that set off the alarm. The result is the same.

An app that sends two refreshes at the same moment sets off the alarm by itself. So let it wait for the first answer. And for a normal website on one server you do not need any of this. A session in a cookie is less work, and you can end it at once.

## Signed requests

An API key travels with every request. Whoever reads one request has the key. Exchanges and banks often use a better way: the secret **never travels**. Both sides know it, and the client uses it to sign each request:

```py given
API_SECRETS = {"ben-robot": b"shared-secret-of-ben"}

@dataclass
class Signed:
    key_id: str
    timestamp: int
    nonce: str
    method: str
    path: str
    body: bytes
    signature: str = ""

def mark(request, secret):
    parts = [str(request.timestamp), request.nonce, request.method, request.path]
    message = "\n".join(parts).encode() + b"\n" + request.body
    return hmac.new(secret, message, hashlib.sha256).hexdigest()
```

```py run
order = Signed("ben-robot", 1_800_000_000, "n-1", "POST", "/orders", b'{"symbol": "AAPL", "qty": 100}')
order.signature = mark(order, b"shared-secret-of-ben")
print(order.signature[:32], "...")

def genuine(request):
    secret = API_SECRETS.get(request.key_id)
    return secret is not None and hmac.compare_digest(mark(request, secret), request.signature)

print("as sent:       ", genuine(order))
order.body = b'{"symbol": "AAPL", "qty": 900}'
print("qty changed:   ", genuine(order))
```
```out
21a5743e8e344ef9799406c944b7abfc ...
as sent:        True
qty changed:    False
```

- `mark` puts together everything that matters: the time, the nonce, the method, the path and the body. Whatever is not in there can be changed by somebody on the way.
- The server works out the same mark with its copy of the secret. If one byte is different, the marks differ.
- The body is signed as raw **bytes**. If you read the JSON first and write it again, a blank may move, and the mark no longer fits. In FastAPI the raw bytes come from `await request.body()`.

One attack is left. Somebody records the request and sends it again, unchanged. The signature is right, and Ben buys a second time. This is a **replay**. Two things stop it, and both are in the signed text:

- The **time**. The server refuses requests that are more than 30 seconds away from its own clock.
- The **nonce**. The server remembers every nonce of the last minute and refuses one that it has seen.

One alone is not enough. With the time only, a replay within 30 seconds works. With the nonce only, you would have to remember every nonce for ever.

There is a price: the server needs the secret itself to work out the mark, a hash of it is not enough. So these secrets are stored encrypted. If your clock is wrong by a minute, all your requests are refused, and a message such as "timestamp outside of the window" is one of the first things people see when they connect to an exchange.

**In an interview**: "How would you let a customer's program send orders?" Name a key per program that is shown once and stored as a hash, scopes, a limit per key, and signed requests with time and nonce against changes and replays. For "how do you log somebody out who has a JWT", say: you cannot, so it must be short, and the refresh token is what you end.

# Practice

## Lost the key
easy | 4 | API key, hash
kind: choice
part: A key for a script

Ben has lost the key of the robot, and writes: "Please send it to me again, it is urgent." What is the right answer?

```choices
+ Make a new key for Ben and switch off the old one | Nobody can show the old one, because only its hash is stored. And a lost key may be in the wrong hands.
- Work out the key from the hash in the table | A hash goes one way only. That is the reason why it is stored.
- Store keys in plain text from now on, so that this is possible | Then one copy of the table gives somebody all keys of all customers.
- Send Ben the key of Asha's script, just for today | Then the orders run under the name of Asha, and nobody can switch off one without the other.
```

### Question
What is in the table `api_keys`? What could a person with full access to the database read there?

### Logic
1. The table has the short number, the name and the hash.
2. Nobody can get from the hash back to the key.
3. "Lost" may mean "somebody else has found it", so the old one must stop working.

### Code
If the robot must not stand still, let two keys be active for a short time: make the new one, change the robot, then switch off the old one. The same steps work for changing keys once a year.

## A key that is shown once
medium | 9 | secrets, SHA-256
part: A key for a script

Write two functions. `KEYS` plays the table.

- `make_key(user_id)` makes a key `desk_<id>_<secret>` with 8 characters for the id and at least 40 for the secret, both random and without `_`. It stores `{"user_id": ..., "hash": ..., "active": True}` under the id, and returns the key. The key itself must not be in the table
- `user_of(key)` gives the `user_id` for a key that is right and active, otherwise `None`. It must never crash, whatever text it gets

```py given
import hashlib, hmac, secrets
KEYS = {}
def digest(text):
    return hashlib.sha256(text.encode()).hexdigest()
```
```py starter
def make_key(user_id):
    key = f"desk_{user_id}"
    KEYS[key] = {"user_id": user_id, "active": True}
    return key

def user_of(key):
    return KEYS[key]["user_id"]
```
```py tests
def attempt(key): result = ["crash"]; exec("try: result[0] = user_of(key)\nexcept Exception as e: result[0] = 'crash: ' + type(e).__name__"); return result[0]
ben, asha = make_key(2), make_key(3)
word, key_id, secret = (ben.split("_") + ["", "", ""])[:3]
[word, len(key_id), len(secret) >= 40, ben.count("_")] == ["desk", 8, True, 2]
sorted(KEYS) == sorted([ben.split("_")[1], asha.split("_")[1]])
[attempt(ben), attempt(asha)] == [2, 3]
(secret in repr(KEYS)) == False
KEYS[key_id]["hash"] == digest(ben)
attempt(ben[:-1] + ("0" if ben[-1] != "0" else "1")) == None
attempt(f"desk_{key_id}_") == None
[attempt(""), attempt("desk"), attempt("desk_99999999_abc"), attempt("a_b_c_d")] == [None, None, None, None]
KEYS[key_id]["active"] = False
[attempt(ben), attempt(asha)] == [None, 3]
len({make_key(2).split("_")[1] for _ in range(20)}) == 20
```

### Question
What do you store, and what do you give away? With which part do you find the row, and with which part do you prove that the key is right?

### Logic
1. `secrets.token_hex(4)` gives 8 characters, `secrets.token_hex(24)` gives 48. Both use only digits and the letters a to f.
2. Store `digest(key)` under the id, and return the key.
3. In `user_of`, split at `_`. If there are not exactly three parts, return `None`.
4. Get the row with `KEYS.get(...)`. Then ask: is there one, is it active, and is the hash the same?

### Code
```py
def make_key(user_id):
    key_id = secrets.token_hex(4)
    key = f"desk_{key_id}_{secrets.token_hex(24)}"
    KEYS[key_id] = {"user_id": user_id, "hash": digest(key), "active": True}
    return key

def user_of(key):
    parts = key.split("_")
    row = KEYS.get(parts[1]) if len(parts) == 3 else None
    if row is None or not row["active"]:
        return None
    return row["user_id"] if hmac.compare_digest(row["hash"], digest(key)) else None
```
With `token_urlsafe` the secret can contain a `_`. Then the split gives four parts, and one key in a few does not work. That is the kind of mistake that is found by customers.

## One right at a time
medium | 8 | scopes, 401, 403
part: Only the rights it needs

Write `needs(scope)`, so that the endpoints below are protected. `caller` is given and answers 401 for an unknown key. A key without the scope gets a 403 with the text `missing scope: ` and the name of the scope. The special scope `admin` is not a master key: it opens only what asks for `admin`.

```py given
from typing import Annotated
from fastapi import Depends, FastAPI, Header, HTTPException
KEYS = {"k-night": {"user_id": 3, "scopes": ["prices:read"]}, "k-robot": {"user_id": 2, "scopes": ["prices:read", "orders:write"]},
        "k-boss": {"user_id": 1, "scopes": ["admin"]}, "k-empty": {"user_id": 3, "scopes": []},
        "k-draft": {"user_id": 3, "scopes": ["orders:write-draft"]}}
def caller(x_api_key: Annotated[str, Header()] = ""):
    if x_api_key not in KEYS: raise HTTPException(401, "This key does not work")
    return KEYS[x_api_key]
```
```py starter
def needs(scope):
    def check(key: Annotated[dict, Depends(caller)]):
        return key
    return check

app = FastAPI()

@app.get("/prices")
def prices(key: Annotated[dict, Depends(needs("prices:read"))]):
    return {"AAPL": "187.25"}

@app.post("/orders")
def send_order(key: Annotated[dict, Depends(needs("orders:write"))]):
    return {"sent_by": key["user_id"]}
```
```py tests
from fastapi.testclient import TestClient
def ask(method, path, key): r = TestClient(app).request(method, path, headers={"X-API-Key": key}); return r.status_code, r.json()
ask("GET", "/prices", "k-night") == (200, {"AAPL": "187.25"})
ask("POST", "/orders", "k-robot") == (200, {"sent_by": 2})
ask("POST", "/orders", "k-night") == (403, {"detail": "missing scope: orders:write"})
ask("GET", "/prices", "k-boss") == (403, {"detail": "missing scope: prices:read"})
ask("GET", "/prices", "k-empty")[0] == 403
ask("POST", "/orders", "k-draft") == (403, {"detail": "missing scope: orders:write"})
ask("POST", "/orders", "k-unknown")[0] == 401
ask("GET", "/prices", "")[0] == 401
needs("orders:read")(key={"scopes": ["orders:read", "orders:write"]}) == {"scopes": ["orders:read", "orders:write"]}
```

### Question
`needs` gives back a function. Which two values does the inner function know, and where does each of them come from?

### Logic
1. `scope` comes from the call `needs("orders:write")`. The inner function remembers it.
2. `key` comes from `caller`, once per request.
3. If `scope` is not in `key["scopes"]`, raise the 403.
4. Otherwise return `key`, because the endpoint wants to know the owner.

### Code
```py
def needs(scope):
    def check(key: Annotated[dict, Depends(caller)]):
        if scope not in key["scopes"]:
            raise HTTPException(403, f"missing scope: {scope}")
        return key
    return check

app = FastAPI()

@app.get("/prices")
def prices(key: Annotated[dict, Depends(needs("prices:read"))]):
    return {"AAPL": "187.25"}

@app.post("/orders")
def send_order(key: Annotated[dict, Depends(needs("orders:write"))]):
    return {"sent_by": key["user_id"]}
```
The 403 names the missing scope. That is help for the owner of the key and no secret for a thief, who can read it in your documentation anyway.

## What is missing here
easy | 4 | scopes, status codes
kind: match
part: Only the rights it needs
labels: 401 | 403 | 404

Ben's robot has a key with the scope `orders:read`. Which status code does each request get? Orders of other people should look as if they did not exist.

```pairs
the header with the key is missing => 401 | The server does not know who is calling.
the key was switched off yesterday => 401 | A dead key says nothing about anybody any more.
`POST /orders` with Ben's key => 403 | The key is known, but it may only read.
`GET /orders/17`, an order of Asha => 404 | The scope fits, the owner does not. A 403 would tell Ben that order 17 exists.
`DELETE /users/3` with Ben's key => 403 | Again a known caller without the right for it.
a key with one wrong letter at the end => 401 | The number may lead to a row, but the hash does not fit.
```

### Question
Go through the checks in their order: is the key good, does it have the scope, does the row belong to its owner? At which of them does each request fail?

### Logic
1. No good key: 401, whatever was asked for.
2. A good key without the scope: 403.
3. Key and scope are fine, but the row belongs to somebody else: 404, as in the module about ownership.

### Code
Forgetting the third check is the most common mistake here. `orders:read` then means "read all orders of all customers".

## Ten minutes or thirty days
medium | 4 | access token, JWT
kind: choice
part: Short tokens that renew themselves

A colleague finds the refresh tokens too much work. So they set the time of the access token (a JWT that is checked by its signature only) to 30 days and remove the rest. What is the biggest problem?

```choices
+ A stolen token works for 30 days, and nobody can stop it | No table is asked. The signature is right until the time in the token is over.
- The server has to store all tokens for 30 days | It stores none. That is why it cannot take one back.
- The signature becomes weaker with time | A signature does not age. It is as good on the last day as on the first.
- Users have to sign in again every ten minutes | With 30 days they sign in less often. That is what the colleague wants, and the price is the point here.
```

### Question
Ben's phone is stolen on day 2. What can you do in each of the two designs, and what do you have to look up for it?

### Logic
1. A JWT is checked without asking anybody. That makes it quick, and it makes it impossible to take back.
2. So its lifetime is the time a thief has.
3. With a refresh token in a table you delete one row, and after ten minutes at most everything is over.

### Code
You could keep a list of blocked tokens and ask it on every request. Then you ask a table each time, and a session would have done the same with less work.

## Use it once
hard | 13 | refresh token, rotation
part: Short tokens that renew themselves

Write `refresh(token, now)`. `TOKENS` plays the table: the hash of a token leads to its row with `user_id`, `family`, `used` and `expires`.

- a good token is marked as used, and a new one is made in the same family for the same user, which is good for `LIFETIME` seconds from `now`. Return the new token
- an unknown or expired token raises `SignInAgain`. It is expired when `now` has reached `expires`
- a token that was used before raises `SignInAgain` too, and **all** tokens of its family are deleted. Other families stay

```py given
import hashlib, secrets
LIFETIME = 14 * 24 * 3600
TOKENS = {}
class SignInAgain(Exception):
    pass
def digest(text):
    return hashlib.sha256(text.encode()).hexdigest()
def sign_in(user_id, family, now):
    token = secrets.token_urlsafe(32)
    TOKENS[digest(token)] = {"user_id": user_id, "family": family, "used": False, "expires": now + LIFETIME}
    return token
```
```py starter
def refresh(token, now):
    row = TOKENS[digest(token)]
    return sign_in(row["user_id"], row["family"], now)
```
```py tests
def attempt(token, now): result = [None]; exec("try: result[0] = refresh(token, now)\nexcept Exception as e: result[0] = type(e).__name__"); return result[0]
def family(name): return [r for r in TOKENS.values() if r["family"] == name]
phone, laptop = sign_in(2, "ben-phone", 1000), sign_in(2, "ben-laptop", 1000)
second = attempt(phone, 2000)
[second != phone, len(second) > 30] == [True, True]
TOKENS[digest(second)] == {"user_id": 2, "family": "ben-phone", "used": False, "expires": 2000 + LIFETIME}
TOKENS[digest(phone)]["used"] == True
third = attempt(second, 3000)
attempt("never-seen", 3000) == "SignInAgain"
len(family("ben-phone")) == 3
attempt(phone, 3100) == "SignInAgain"
[len(family("ben-phone")), len(family("ben-laptop"))] == [0, 1]
attempt(third, 3200) == "SignInAgain"
attempt(laptop, 1000 + LIFETIME) == "SignInAgain"
last = sign_in(3, "asha", 0)
len(attempt(last, LIFETIME - 1)) > 30
```

### Question
Four things can be true of a token: unknown, expired, used, good. Which of them means that somebody else has a copy? What has to stay in the table so that you can notice it?

### Logic
1. Look up the row by `digest(token)` with `.get`. No row: raise the error.
2. Look at `used` first. If it is set, delete every row with the same `family`, then raise the error.
3. Then the time: `now >= row["expires"]` raises the error.
4. A good one: set `used` to `True` and keep the row. If you delete it, a copy that comes later looks like an unknown token, and there is no alarm.
5. `sign_in` with the same user and family makes the new one.

### Code
```py
def refresh(token, now):
    row = TOKENS.get(digest(token))
    if row is None:
        raise SignInAgain()
    if row["used"]:
        for key in [k for k, r in TOKENS.items() if r["family"] == row["family"]]:
            del TOKENS[key]
        raise SignInAgain()
    if now >= row["expires"]:
        raise SignInAgain()
    row["used"] = True
    return sign_in(row["user_id"], row["family"], now)
```
In a real database two requests can come with the same token at the same moment. So marking it has to be one statement: `UPDATE ... SET used = 1 WHERE hash = ? AND used = 0`, and then look at the number of changed rows.

## The order that grew
medium | 7 | HMAC, body
kind: bug
part: Signed requests

A test shows that somebody on the way can change the quantity of an order, and the signature still fits. Click the line that causes it, then repair it.

```py given
import hashlib, hmac
SECRETS = {"ben-robot": b"shared-secret-of-ben"}
def client_mark(secret, timestamp, method, path, body):
    """What the clients send. This part is right."""
    return hmac.new(secret, f"{timestamp}\n{method}\n{path}\n".encode() + body, hashlib.sha256).hexdigest()
def old_client_mark(secret, timestamp, method, path):
    return hmac.new(secret, f"{timestamp}\n{method}\n{path}\n".encode(), hashlib.sha256).hexdigest()
```
```py buggy
def genuine(key_id, timestamp, method, path, body, signature):
    secret = SECRETS.get(key_id)
    if secret is None:
        return False
    message = f"{timestamp}\n{method}\n{path}\n".encode()  #!bug
    expected = hmac.new(secret, message, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, signature)
```
```py tests
BODY, MORE = b'{"symbol": "AAPL", "qty": 100}', b'{"symbol": "AAPL", "qty": 900}'
good = client_mark(b"shared-secret-of-ben", 1000, "POST", "/orders", BODY)
genuine("ben-robot", 1000, "POST", "/orders", BODY, good) == True
genuine("ben-robot", 1000, "POST", "/orders", MORE, good) == False
genuine("ben-robot", 1000, "POST", "/orders", MORE, old_client_mark(b"shared-secret-of-ben", 1000, "POST", "/orders")) == False
genuine("ben-robot", 1001, "POST", "/orders", BODY, good) == False
genuine("ben-robot", 1000, "PUT", "/orders", BODY, good) == False
genuine("nobody", 1000, "POST", "/orders", BODY, good) == False
```

### Question
Which parts of the request go into the mark? Which part holds the quantity?

### Logic
1. The mark protects exactly what goes into it: here the time, the method and the path.
2. The quantity stands in the body, and the body is missing.
3. Add the raw bytes: `... .encode() + body`. The body is bytes already, so it does not need `encode`.

### Code
```py
def genuine(key_id, timestamp, method, path, body, signature):
    secret = SECRETS.get(key_id)
    if secret is None:
        return False
    message = f"{timestamp}\n{method}\n{path}\n".encode() + body
    expected = hmac.new(secret, message, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, signature)
```
The line breaks between the parts matter as well. Without them, the time `1` with the path `2/orders` gives the same text as the time `12` with the path `/orders`.

## The same request twice
hard | 13 | replay, nonce, time window
part: Signed requests

Write `check(request, now)`. It returns `"ok"` or the reason for the refusal. `mark` and the class are given. Check in this order:

1. `"unknown key"` if the `key_id` is not in `SECRETS`
2. `"wrong signature"` if the mark does not fit
3. `"wrong time"` if `timestamp` is more than `WINDOW` seconds before **or** after `now`
4. `"seen before"` if this key has used this nonce already

Only a request that is ok uses up its nonce. Two different keys may use the same nonce.

```py given
import hashlib, hmac
from dataclasses import dataclass
SECRETS = {"ben-robot": b"secret-of-ben", "asha-robot": b"secret-of-asha"}
WINDOW = 30
SEEN = set()
@dataclass
class Request:
    key_id: str
    timestamp: int
    nonce: str
    body: bytes
    signature: str = ""
def mark(request, secret):
    return hmac.new(secret, f"{request.timestamp}\n{request.nonce}\n".encode() + request.body, hashlib.sha256).hexdigest()
```
```py starter
def check(request, now):
    if request.key_id not in SECRETS:
        return "unknown key"
    return "ok"
```
```py tests
def sent(timestamp, nonce, body=b"buy 100", key="ben-robot", secret=None): r = Request(key, timestamp, nonce, body); r.signature = mark(r, secret or SECRETS.get(key, b"x")); return r
check(sent(1000, "n-1"), 1000) == "ok"
check(sent(1000, "n-1"), 1010) == "seen before"
check(sent(1000, "n-2"), 1030) == "ok"
check(sent(1000, "n-3"), 1031) == "wrong time"
check(sent(1000, "n-4"), 970) == "ok"
check(sent(1000, "n-5"), 969) == "wrong time"
check(sent(1000, "n-1", key="asha-robot"), 1000) == "ok"
check(sent(1000, "n-6", key="nobody"), 1000) == "unknown key"
check(sent(1000, "n-7", secret=b"guessed"), 1000) == "wrong signature"
check(sent(1000, "n-7"), 1001) == "ok"
check(sent(1000, "n-8"), 1031) == "wrong time"
check(sent(1031, "n-8"), 1031) == "ok"
changed = sent(1000, "n-9"); changed.body = b"buy 900"
check(changed, 1000) == "wrong signature"
```

### Question
Why does the signature come before the time and the nonce? What could somebody without the secret do if you wrote down every nonce that arrives?

### Logic
1. Get the secret, or answer `unknown key`.
2. Compare `mark(request, secret)` with the signature, with `hmac.compare_digest`. Before that you cannot trust any field.
3. `abs(now - request.timestamp) > WINDOW` covers both directions.
4. Look for the pair `(key_id, nonce)` in `SEEN`. If it is there, refuse.
5. Only at the end, add the pair and return `ok`.

### Code
```py
def check(request, now):
    secret = SECRETS.get(request.key_id)
    if secret is None:
        return "unknown key"
    if not hmac.compare_digest(mark(request, secret), request.signature):
        return "wrong signature"
    if abs(now - request.timestamp) > WINDOW:
        return "wrong time"
    if (request.key_id, request.nonce) in SEEN:
        return "seen before"
    SEEN.add((request.key_id, request.nonce))
    return "ok"
```
If you stored nonces before checking the signature, a stranger could send many wrong requests with nonces that Ben's robot will use soon, and block it. With several servers, `SEEN` has to live in a place that all of them share.

## How long to remember
medium | 5 | nonce, time window
kind: number
part: Signed requests
answer: 60
unit: seconds

A server accepts requests whose time is at most 30 seconds before or after its own clock. It remembers each nonce and throws it away after a while, to save memory. A robot has a clock that runs 30 seconds ahead. For how many seconds after the arrival must its nonce be remembered at least, so that a copy is always refused?

### Question
The request arrives with a time that is 30 seconds in the future. Until when does the time check let a copy of it through?

### Logic
1. The time in the request is the arrival plus 30 seconds.
2. A copy passes the time check until this time plus 30 seconds.
3. So the copy is good for 30 + 30 seconds after the first arrival.

### Code
```py
arrival = 1000
timestamp = arrival + 30
last_moment = timestamp + 30
print(last_moment - arrival)
```
If you remember nonces only for 30 seconds, the copy comes back after 31 and is accepted. It is a small mistake in a number, and no normal test will ever show it.
