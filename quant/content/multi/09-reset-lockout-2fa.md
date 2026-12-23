---
title: Reset, lockout and a second factor
about: Forgotten passwords, guessed passwords, and a second lock for the day one is stolen
minutes: 20
---

You need this module only if your site has its own passwords. With a company login that system does all of this, and you can go straight to the next module.

Around the login there are three more things that every real site needs: a way back in for people who forgot their password, a brake for people who guess, and a second lock for the day a password is stolen. After this module you can build all three, and you know what usually goes wrong with them.

| Word | In plain words |
|---|---|
| reset link | a link by mail that lets somebody set a new password, once |
| lockout | an account is closed after too many wrong passwords |
| password spraying | a few common passwords are tried on many accounts |
| second factor, 2FA | one more proof next to the password, such as a code from the phone |
| TOTP | the six digits that an app shows, new ones every 30 seconds |
| recovery code | a code on paper that stands in for a lost phone, once |

## A link that works once

You cannot send people their old password, because you do not have it. You send them a link with a long random text in it, the **token**. Whoever opens the link may set a new password. So treat the token like a password:

- **Random**, from `secrets`, like a session id.
- **Stored as a hash.** If somebody reads your table, open links must not help them.
- **Runs out**, for example after 30 minutes.
- **Works once.** After use it is gone.

The examples share this table and a function that hashes a token:

```py given
import hashlib, secrets
from datetime import datetime, timedelta

RESETS = {}   # hash of the token -> whose it is, and when it runs out

def digest(token):
    return hashlib.sha256(token.encode()).hexdigest()
```

First somebody asks for a link:

```py run
def ask_for_link(user_id, now):
    token = secrets.token_urlsafe(32)
    RESETS[digest(token)] = {"user_id": user_id, "expires": now + timedelta(minutes=30)}
    return token

token = ask_for_link(2, datetime(2026, 1, 12, 10, 0))
print("the token is in the table:", token in RESETS)
print("its hash is in the table: ", digest(token) in RESETS)
print("runs out at", RESETS[digest(token)]["expires"])
```
```out
the token is in the table: False
its hash is in the table:  True
runs out at 2026-01-12 10:30:00
```

- `digest(token)` is a SHA-256 hash. For a password that would be too fast. For a long random text it is fine, because nobody can try them all.
- `now + timedelta(minutes=30)` is the time half an hour from now.
- The token itself goes only into the mail. It is stored nowhere.

Then somebody opens the link:

```py run
def use(token, now):
    entry = RESETS.pop(digest(token), None)
    if entry is None or now >= entry["expires"]:
        return None
    return entry["user_id"]

half_past_ten = datetime(2026, 1, 12, 10, 30)
RESETS[digest("first")] = {"user_id": 2, "expires": half_past_ten}
RESETS[digest("second")] = {"user_id": 2, "expires": half_past_ten}
print("in time:   ", use("first", datetime(2026, 1, 12, 10, 5)))
print("once more: ", use("first", datetime(2026, 1, 12, 10, 6)))
print("too late:  ", use("second", datetime(2026, 1, 12, 10, 31)))
```
```out
in time:    2
once more:  None
too late:   None
```

- The server hashes what came in and looks for this hash.
- `.pop(key, None)` reads the entry and removes it in one step. That is what "once" means.
- `None` stands for all bad cases. The page only says that the link does not work any more.

Three more rules belong to it:

- The page always says the same: "If this address has an account, we sent a link."
- After the new password is set, **end all sessions** of the user. If somebody else was inside, they are out now.
- The address of your site in the link comes from your settings, not from the request. A request has a header `Host` with the name of the site, but the sender writes it, and they can write anything.

## Slow down guessing

A program can send thousands of logins per minute. There are two ways to guess:

- **Many passwords for one account.**
- **A few common passwords for many accounts**, each tried only once or twice. This is password spraying. A limit per account does not notice it.

So count the failures twice: per account, and per IP address. That is the number of the computer that the request comes from.

What happens after too many? The first idea is to lock the account after 5 failures. But then anybody can lock Ben out: five wrong passwords every morning are enough. Better is a **waiting time that grows** and ends by itself.

```py run
def wait_after(failures):
    if failures < 5:
        return 0
    return min(30 * 2 ** (failures - 5), 900)

for n in [4, 5, 6, 7, 8, 20]:
    print(n, "failures: wait", wait_after(n), "seconds")
```
```out
4 failures: wait 0 seconds
5 failures: wait 30 seconds
6 failures: wait 60 seconds
7 failures: wait 120 seconds
8 failures: wait 240 seconds
20 failures: wait 900 seconds
```

- The first four failures cost nothing, because everybody mistypes sometimes.
- `2 ** 3` means 2 times 2 times 2. So the wait doubles with every further failure.
- `min(..., 900)` takes the smaller number. Nobody waits longer than 900 seconds.

Ben loses half a minute after his fifth mistake. A program that guesses gets about a hundred tries per day instead of millions. After a login that works, the count goes back to 0.

During the wait the answer is 429, "too many requests". The header `Retry-After` says how many seconds are left. Look at the wait **before** you check the password, or the slow hash keeps your server busy with every guess.

## A second factor

A password is something you **know**. A second factor is something you **have**, usually your phone. It is like a door that needs a key and a card: whoever finds the key still stands outside.

The usual way is an app that shows six digits, new ones every 30 seconds. The name for it is **TOTP**. Server and phone share a secret, which was handed over once as a QR code. Both work out the digits from this secret and the current time. No message is sent.

```py given
import base64, hashlib, hmac, struct

def code(secret, seconds):
    """The six digits that the app shows at this time."""
    step = int(seconds) // 30
    mac = hmac.new(base64.b32decode(secret), struct.pack(">Q", step), hashlib.sha1).digest()
    at = mac[-1] & 15
    number = struct.unpack(">I", mac[at:at + 4])[0] & 0x7FFFFFFF
    return f"{number % 1_000_000:06d}"
```

This function does what the app does. You do not have to understand all of it, on your site the package `pyotp` does it. Only the line with `step` matters here: time is counted in **steps** of 30 seconds. `//` divides and throws the rest away.

```py run
secret = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ"
for seconds in [59, 60, 89, 90]:
    print("second", seconds, "is step", seconds // 30, "with the code", code(secret, seconds))
```
```out
second 59 is step 1 with the code 287082
second 60 is step 2 with the code 359152
second 89 is step 2 with the code 359152
second 90 is step 3 with the code 969429
```

From second 60 to 89 it is the same step, so the digits stay the same. At 90 a new step begins.

Take care of four things when you build it:

- **Accept the neighbours too**, one step before and one after. Clocks differ, and people type slowly.
- **Accept each code only once.** Remember the last step that was used. Otherwise somebody who looks over a shoulder can use the same digits again.
- **Start the session after the second factor**, not after the password.
- **Give out recovery codes.** Phones get lost. Ten random codes on paper, stored as hashes, each works once.

Codes by SMS are better than nothing, but a phone number can be taken over. The strongest way today is a passkey: the phone or the computer proves itself to your site, and there is nothing to type into a fake page.

# Practice

## What a reset link must be
easy | 4 | password reset
kind: choice
part: A link that works once

Which of these belong to a safe reset link? Pick every one that is right.

```choices
+ It holds a long random value | Nobody can guess it.
+ It stops working after a short time | A mail lies around for years.
+ It stops working once it was used | Somebody else may read the mail later.
+ The server only stores a hash of it | Then a stolen table does not open accounts.
- It contains the user id, so the server knows whose it is | The server looks that up in its table. An id in the link invites people to change it.
- It signs the person in without a new password | Then an old mail is a key to the account.
```

### Question
Think of the link as a password that you send by mail. What can happen to a mail, and what to your table?

### Logic
1. Somebody could guess it: make it random and long.
2. Somebody could find the mail later: let it run out, and let it work once.
3. Somebody could read your table: store the hash only.

### Code
All four together are cheap. If one is missing, the others do not make up for it.

## Reset the password
medium | 10 | password reset, tokens
part: A link that works once

Complete the two functions behind the "forgot password" page.

- `ask(email, now)` makes a token for a known address, valid for 30 minutes. It stores only the `digest` of the token and puts the pair `(email, token)` into the list `MAILS`. For an unknown address it does nothing. It always returns `SENT`.
- `reset(token, password, now)` sets the new password with `set_password(user_id, password)`, ends all sessions of the user and returns `True`. If the token is unknown, used or too old, it returns `False`. Exactly after 30 minutes it is too old.

```py given
import hashlib, secrets
from datetime import datetime, timedelta
USERS = {"ben@desk.example": 2, "asha@desk.example": 3}   # address -> user id
SESSIONS = {"s1": 2, "s2": 2, "s3": 3}   # session id -> user id
PASSWORDS = {2: "old", 3: "old"}   # stands in for the hashes
MAILS = []
SENT = "If this address has an account, we sent a link."
def digest(token): return hashlib.sha256(token.encode()).hexdigest()
def set_password(user_id, password): PASSWORDS[user_id] = password
```
```py starter
RESETS = {}   # digest -> {"user_id": ..., "expires": ...}

def ask(email, now):
    user_id = USERS.get(email)
    if user_id is not None:
        token = secrets.token_urlsafe(32)
        # store it, and send the mail
    return SENT

def reset(token, password, now):
    # find the entry, check it, set the password, end the sessions
    return False
```
```py tests
def at(hour, minute): return datetime(2026, 1, 12, hour, minute)
ask("ben@desk.example", at(10, 0)) == SENT
ask("stranger@desk.example", at(10, 0)) == SENT
[address for address, token in MAILS] == ["ben@desk.example"]
token = MAILS[0][1]
(token in str(RESETS)) == False  # only the digest is stored
reset("made-up", "x", at(10, 1)) == False
reset(token, "new", at(10, 29)) == True
PASSWORDS == {2: "new", 3: "old"}
SESSIONS == {"s3": 3}
reset(token, "newer", at(10, 29)) == False  # the second time
PASSWORDS[2] == "new"
ask("asha@desk.example", at(10, 0)) == SENT
reset(MAILS[-1][1], "late", at(10, 30)) == False  # exactly 30 minutes
PASSWORDS[3] == "old"
SESSIONS == {"s3": 3}
```

### Question
Two halves of one story. The first writes a row and a mail, the second uses up the row.

### Logic
1. In `ask` two lines are missing. One stores `RESETS[digest(token)]` with the user id and `now + timedelta(minutes=30)`. The other is `MAILS.append((email, token))`.
2. In `reset`, start with `entry = RESETS.pop(digest(token), None)`. This makes sure that the link works once.
3. If `entry` is `None`, or `now >= entry["expires"]`, return `False`.
4. Otherwise call `set_password`. Then make a list of the session ids of this user and delete them, as in the module about logout.
5. Return `True`.

### Code
```py
RESETS = {}   # digest -> {"user_id": ..., "expires": ...}

def ask(email, now):
    user_id = USERS.get(email)
    if user_id is not None:
        token = secrets.token_urlsafe(32)
        RESETS[digest(token)] = {"user_id": user_id, "expires": now + timedelta(minutes=30)}
        MAILS.append((email, token))
    return SENT

def reset(token, password, now):
    entry = RESETS.pop(digest(token), None)
    if entry is None or now >= entry["expires"]:
        return False
    set_password(entry["user_id"], password)
    mine = [s for s, owner in SESSIONS.items() if owner == entry["user_id"]]
    for s in mine:
        del SESSIONS[s]
    return True
```
On a real site the mail is sent after the answer. Otherwise a known address takes longer than an unknown one, and the clock gives the secret away again.

## The link to the wrong site
hard | 6 | host header, password reset
kind: bug
part: A link that works once

Users report reset mails whose link leads to `evil.example`. Nobody broke into the server. Click the line that makes this possible, then fix it. `request: Request` gives the function the whole request, and `request.headers` are its headers.

```py given
import secrets
from fastapi import FastAPI, Request
SITE = "https://desk.example"
app = FastAPI()
MAILS = []
```
```py buggy
@app.post("/forgot")
def forgot(email: str, request: Request):
    token = secrets.token_urlsafe(32)
    base = f"https://{request.headers['host']}"  #!bug
    MAILS.append({"to": email, "link": f"{base}/reset?token={token}"})
    return {"message": "If this address has an account, we sent a link."}
```
```py tests
from fastapi.testclient import TestClient
web = TestClient(app)
web.post("/forgot?email=ben@desk.example", headers={"Host": "evil.example"}).status_code == 200
MAILS[0]["link"].split("/reset?token=")[0] == "https://desk.example"
MAILS[0]["to"] == "ben@desk.example"
web.post("/forgot?email=ben@desk.example").status_code == 200
MAILS[1]["link"].split("/reset?token=")[0] == "https://desk.example"
MAILS[0]["link"] != MAILS[1]["link"]
```

### Question
The link is put together from two pieces. Which piece comes from the request, and who writes the request?

### Logic
1. Headers are written by the sender. `Host` is one of them.
2. An attacker asks for a reset for Ben's address and writes `evil.example` into the header. Ben gets a real mail from you, with a real token, and a link to the site of the attacker.
3. If he clicks, the attacker has the token and can set a new password.
4. The address of your own site never changes. It is already there as `SITE`.

### Code
```py
@app.post("/forgot")
def forgot(email: str, request: Request):
    token = secrets.token_urlsafe(32)
    MAILS.append({"to": email, "link": f"{SITE}/reset?token={token}"})
    return {"message": "If this address has an account, we sent a link."}
```
The rule behind it is bigger than this mistake: everything in a request was written by somebody else.

## Lock or slow down
easy | 3 | lockout, denial of service
kind: choice
part: Slow down guessing

A site locks an account for good after 5 wrong passwords. Only the admin can open it again. What is the problem?

```choices
+ Anybody can lock out Ben by typing five wrong passwords | A stranger needs only his email address, and Mia opens accounts all day.
- Five tries are enough to guess a password | Not a good one.
- The admin sees the password when she opens the account | She does not. There is only a hash.
- It does not work, attackers can change their IP address | The count is per account here, so the address of the computer does not matter.
```

### Question
Who can cause a wrong try for Ben's account, and what happens to Ben then?

### Logic
1. A wrong try needs nothing but the email address.
2. So a stranger can close the account whenever they like.
3. A wait that grows and ends by itself slows the stranger down and costs Ben half a minute.

### Code
An attack that keeps people out, instead of getting in, is called denial of service.

## Tries per day
easy | 3 | rate limiting
kind: number
part: Slow down guessing
answer: 96
tolerance: 0
unit: tries

A program guesses Ben's password. After many failures each wait lasts 900 seconds. How many tries per day does the program get then?

### Question
How many waits of 900 seconds fit into one day?

### Logic
1. A day has 24 times 3600 seconds, that is 86,400.
2. One try is allowed after each wait.
3. Divide 86,400 by 900.

### Code
```py
print(24 * 3600 // 900)
```
A list with 10 million common passwords would take almost 300 years. That is why the brake helps even people with a weak password.

## Count the failures
medium | 10 | rate limiting, login
part: Slow down guessing

Complete the three functions of the brake. `key` is an email address or an IP address, and times are plain numbers in seconds.

- `failed(key, now)` counts a failure and remembers its time.
- `wait(key, now)` returns how many seconds are left, 0 if a try is allowed. After 5 failures it is 30 seconds from the last failure on, after 6 it is 60, then 120, always double, but never more than 900.
- `worked(key)` forgets the failures.

```py starter
FAILURES = {}   # key -> (how many failures, time of the last one)

def failed(key, now):
    count, last = FAILURES.get(key, (0, 0))
    ...

def wait(key, now):
    count, last = FAILURES.get(key, (0, 0))
    return 0

def worked(key):
    ...
```
```py tests
def after(key, failures, now=0): [failed(key, now) for _ in range(failures)]; return wait(key, now)
wait("nobody", 0) == 0
after("a", failures=4) == 0
after("b", failures=5) == 30
after("c", failures=6) == 60
after("d", failures=7) == 120
after("e", failures=40) == 900
after("ben", failures=5, now=100) == 30
[wait("ben", 110), wait("ben", 129), wait("ben", 130), wait("ben", 500)] == [20, 1, 0, 0]
wait("asha", 110) == 0
after("ben", failures=1, now=200) == 60
done = worked("ben")
wait("ben", 200) == 0
after("ben", failures=4, now=200) == 0
done = worked("nobody")
```

### Question
For each key you need two things: how many failures, and when the last one was. Everything else can be worked out from them.

### Logic
1. `FAILURES.get(key, (0, 0))` gives the pair for this key, or `(0, 0)` if there was no failure yet. That line is already there.
2. `failed` stores a new pair: `(count + 1, now)`.
3. `wait`: with fewer than 5 failures return 0. Otherwise the length is `min(30 * 2 ** (count - 5), 900)`, as in the lesson.
4. The wait ends at `last + length`. So `last + length - now` is left. This can fall below 0, so take `max(0, ...)`.
5. `worked` removes the key with `.pop(key, None)`.

### Code
```py
FAILURES = {}   # key -> (how many failures, time of the last one)

def failed(key, now):
    count, last = FAILURES.get(key, (0, 0))
    FAILURES[key] = (count + 1, now)

def wait(key, now):
    count, last = FAILURES.get(key, (0, 0))
    if count < 5:
        return 0
    length = min(30 * 2 ** (count - 5), 900)
    return max(0, last + length - now)

def worked(key):
    FAILURES.pop(key, None)
```
Use it twice in the login, once with the email address as the key and once with the IP address.

## When the phone is gone
easy | 3 | 2FA, recovery codes
kind: choice
part: A second factor

Asha uses the six digits. Her phone falls into a lake. What should your site have prepared?

```choices
+ Recovery codes that she got when she switched it on | Each works once and is stored as a hash, like a password.
- A page that switches 2FA off when you know the password | Then the password alone is enough again, for a thief as well.
- The secret of her app, sent by mail | Whoever can read her mail then has her second factor too.
- Nothing, she has to make a new account | Her alerts and settings belong to the old one.
```

### Question
The second factor is there for the day the password is stolen. So may the way back need only the password?

### Logic
1. A way around the second factor is a second door. It must be as strong as the first.
2. Codes on paper are something she **has**, like the phone.
3. If she lost those too, the admin has to find out whether it is her, for example by a call.

### Code
Plan this before you switch 2FA on for everybody. Losing a phone happens every week.

## Login with two factors
easy | 3 | 2FA, login
kind: order
part: A second factor

Put the steps of a login with a second factor in the right order.

```steps
Ben sends his email address and his password
The server checks the password and notes "only the password was right"
Ben types the six digits from his phone
The server checks the digits, and that they were not used before
The server starts the session and sends the cookie
```

### Question
At which moment has Ben proved everything? Nothing that he can use may exist before it.

### Logic
1. The digits are only asked for when the password was right.
2. The session is the key to everything. So it comes last.

### Code
A common mistake: the session starts after the password, and only the page asks for the digits. Then whoever has the password opens `/alerts` directly and never sees that page.

## Check the digits
hard | 11 | TOTP, replay
part: A second factor

`code(secret, seconds)` is given. Complete `check(user, typed, now)`. It returns `True` if `typed` is the code of the current step, of the one before or of the one after. Each code works only once, and after a code was accepted, no older one works either.

`user` is a dictionary. `user["secret"]` is the shared secret, `user["last_step"]` is the step of the last code that was accepted.

```py given
import base64, hashlib, hmac, struct
def code(secret, seconds):
    mac = hmac.new(base64.b32decode(secret), struct.pack(">Q", int(seconds) // 30), hashlib.sha1).digest()
    at = mac[-1] & 15
    return f"{(struct.unpack('>I', mac[at:at + 4])[0] & 0x7FFFFFFF) % 1_000_000:06d}"
```
```py starter
def check(user, typed, now):
    current = now // 30
    for step in [current]:
        if typed == code(user["secret"], step * 30):
            return True
    return False
```
```py tests
SECRET = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ"
def new(): return {"secret": SECRET, "last_step": 0}
def shown_at(seconds): return code(SECRET, seconds)
check(new(), shown_at(1000), now=1000) == True
check(new(), shown_at(970), now=1000) == True  # one step before
check(new(), shown_at(1030), now=1000) == True  # one step after
check(new(), shown_at(940), now=1000) == False
check(new(), shown_at(1060), now=1000) == False
check(new(), "000000", now=1000) == False
check(new(), "", now=1000) == False
ben = new()
check(ben, shown_at(1000), now=1000) == True
check(ben, shown_at(1000), now=1001) == False  # the same code again
check(ben, shown_at(970), now=1002) == False  # an older one
check(ben, shown_at(1030), now=1031) == True
check(ben, shown_at(1000), now=1032) == False
asha = new()
check(asha, shown_at(1030), now=1000) == True  # the clock of her phone is ahead
check(asha, shown_at(1030), now=1001) == False  # the same code again
```

### Question
The starter knows only the current step, and it forgets which codes were used. Which steps are allowed, and which of them have to be left out?

### Logic
1. Three steps are allowed: `current - 1`, `current` and `current + 1`. Put them into the list of the loop.
2. A step is used up if it is not greater than `user["last_step"]`. This covers the same code and all older ones.
3. So the condition has two halves: `step > user["last_step"]` **and** the code fits.
4. Before you return `True`, remember the step: `user["last_step"] = step`.

### Code
```py
def check(user, typed, now):
    current = now // 30
    for step in [current - 1, current, current + 1]:
        if step > user["last_step"] and typed == code(user["secret"], step * 30):
            user["last_step"] = step
            return True
    return False
```
Three codes out of a million are right at any time. So this page needs the brake from above as well, or a program tries them all.
