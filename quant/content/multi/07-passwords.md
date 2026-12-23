---
title: Passwords
about: Store them so that even you cannot read them
minutes: 20
---

If your site has its own accounts, you keep the keys to people's lives, because most people use the same password in several places. So the goal is this: if somebody steals your whole database tonight, they cannot read a single password. You cannot either. After this module you can store passwords like that, check them at the login, and choose rules for new ones that help.

If everybody will sign in with a company account, your site stores no passwords. Then the first two parts are enough to follow the next module.

| Word | In plain words |
|---|---|
| hash | a fingerprint of a text. It cannot be turned back into the text |
| salt | a few random characters that are mixed in, so that equal passwords get different hashes |
| Argon2 | a hash that is slow on purpose, made for passwords |
| verify | check whether a typed password belongs to a stored hash |

## Never store the password

What you store instead is a **hash**. It is like a fingerprint: a finger always leaves the same print, but nobody can build the finger from the print.

```py run
import hashlib

print(hashlib.sha256(b"sunshine").hexdigest())
print(hashlib.sha256(b"sunshine").hexdigest())
print(hashlib.sha256(b"Sunshine").hexdigest())
```
```out
a941a4c4fd0c01cddef61b8be963bf4c1e2b0811c037ce3f1835fddf6ef6c223
a941a4c4fd0c01cddef61b8be963bf4c1e2b0811c037ce3f1835fddf6ef6c223
e807b101a1033737035afea7b9302182995e624190f32b0b4d53688ead8596d5
```

- `sha256` is a well-known hash function. It wants bytes, so the password stands there as `b"..."`.
- `.hexdigest()` writes the result as 64 characters.
- The same password gives the same hash. One capital letter, and the hash is a completely different one.

So a site can check a password without keeping it. When somebody signs up, it stores the hash. When they sign in, it hashes what was typed and compares.

But this first version has two holes.

**Hole 1: equal passwords have equal hashes.** Whoever sees the table knows at once who has the same password. And there are finished lists with the hashes of millions of common passwords. The answer is a **salt**: a few random characters, new ones for each user, that are mixed in before hashing.

```py run
import hashlib, secrets

def salted(password):
    salt = secrets.token_hex(8)
    return salt, hashlib.sha256((salt + password).encode()).hexdigest()

salt_1, hash_1 = salted("sunshine")
salt_2, hash_2 = salted("sunshine")
print("same salt:", salt_1 == salt_2)
print("same hash:", hash_1 == hash_2)
```
```out
same salt: False
same hash: False
```

- `secrets.token_hex(8)` makes 16 random characters. This is the salt.
- `(salt + password).encode()` joins the two texts and turns them into bytes.
- The function returns both, because both are stored. The server needs the salt again at the next login. It is no secret.

**Hole 2: it is too fast.** SHA-256 was built for speed. One good graphics card tries about ten billion passwords per second. The answer is a hash that is **slow on purpose**.

```py run
fast = 10_000_000_000   # tries per second with SHA-256
slow = 10               # tries per second if one hash takes 0.1 seconds
print(f"in one minute, fast hash: {fast * 60:,}")
print(f"in one minute, slow hash: {slow * 60:,}")
```
```out
in one minute, fast hash: 600,000,000,000
in one minute, slow hash: 600
```

Nobody who signs in minds a tenth of a second. For somebody who wants to try a billion passwords it is the end.

## Hash and verify

You do not build this yourself. **Argon2id** is made for passwords: it is slow, it needs a lot of memory, and it takes care of the salt. In Python the package `pwdlib` brings it. The documentation of FastAPI uses it too.

```py run varies
from pwdlib import PasswordHash

passwords = PasswordHash.recommended()
stored = passwords.hash("correct horse battery")
print(stored)
```
```out 95f102
$argon2id$v=19$m=65536,t=3,p=1$bn0Hx+Y2a/dsjI37BEw+aw$cbUVFvzmGVD5p3J9elb+zq0PTsm/1iEaJLCsJ48QW7k
```

- `PasswordHash.recommended()` is a tool with good settings. You make it once, when your program starts.
- `passwords.hash(...)` makes the text that you store. Read it from left to right: the method (`argon2id`), its settings, the salt, the hash. In the settings `m` is the memory in kilobytes, `t` the rounds and `p` the threads.
- All of it goes into one column of the table. Make it wide enough, `VARCHAR(255)`.

At the login you ask whether the typed password fits:

```py run
from pwdlib import PasswordHash

passwords = PasswordHash.recommended()
stored = passwords.hash("correct horse battery")
print(passwords.verify("correct horse battery", stored))
print(passwords.verify("Correct horse battery", stored))
print(passwords.hash("correct horse battery") == stored)
```
```out
True
False
False
```

- `verify(typed, stored)` takes the salt out of the stored text, hashes the typed password with it and compares.
- The last line shows a mistake. Hashing again takes a new salt, so the result is another text every time. Never compare hashes with `==`, always use `verify`.

You will also meet `bcrypt`. It is older and still fine, but it only looks at the first 72 bytes of a password.

> What "slow enough" means changes with the computers. OWASP, a group that writes down security rules for websites, currently names 19 MiB of memory, 2 rounds and 1 thread as the least for Argon2id. `PasswordHash.recommended()` uses more than that.

## Say as little as possible

A login page talks to strangers, and everything it says can help one of them.

**One message for every failure.** "Unknown email address" tells a stranger who has an account here. "Wrong password" tells them that the address is right. Say "Email or password is wrong" in both cases.

**The same time for every failure.** For an unknown address there is no hash to check, so the answer comes at once. For a known address the slow hash takes a tenth of a second. With a stopwatch a stranger finds out who has an account. So check against a **dummy hash** when there is no user, a hash that belongs to nobody.

```py run
from pwdlib import PasswordHash

passwords = PasswordHash.recommended()
USERS = {"ben@desk.example": {"id": 2, "hash": passwords.hash("correct horse battery")}}
DUMMY = passwords.hash("nobody has this password")

def login(email, password):
    user = USERS.get(email.strip().lower())
    good = passwords.verify(password, user["hash"] if user else DUMMY)
    if user and good:
        return user["id"]
    return None

print(login("Ben@desk.example ", "correct horse battery"))
print(login("ben@desk.example", "guess"))
print(login("stranger@desk.example", "guess"))
```
```out
2
None
None
```

- `email.strip().lower()` takes away spaces at the ends and capital letters. Then `Ben@` and `ben@` are the same person.
- `user["hash"] if user else DUMMY` means: the hash of the user if there is one, otherwise the dummy.
- `verify` runs in every case. Only after that the function decides.

## Rules for new passwords

What to ask of a new password is not a matter of taste. NIST, the American office for standards, gives this advice in its document SP 800-63B-4:

- At least **15 characters** if the password is the only protection. At least **8** if people always need a second proof as well, such as a code from their phone.
- Allow long ones, **64 characters** or more, and every character, also spaces.
- **No rules** such as "one capital letter and one digit". People then write `Password1!`.
- **No forced change** every 90 days. People then write `Summer1`, `Summer2`. Ask for a new password when there is a reason, for example when the old one was stolen.
- Compare new passwords with a list of common and stolen ones, and refuse those.

Let people paste as well, or password managers do not work. And tell them the good news: a few words in a row are long, and they can be remembered.

## When the settings get old

Computers get faster, and in five years today's settings are too weak. You cannot make new hashes on your own, because you do not know the passwords. There is one moment when you do: **while somebody signs in**. If their hash is old, make a new one right then.

```py run
from pwdlib import PasswordHash
from pwdlib.hashers.argon2 import Argon2Hasher

old = PasswordHash((Argon2Hasher(time_cost=1, memory_cost=8192, parallelism=1),))
now = PasswordHash((Argon2Hasher(time_cost=3, memory_cost=65536, parallelism=1),))

stored = old.hash("correct horse battery")
good, new_hash = now.verify_and_update("correct horse battery", stored)
print("right password:", good)
print("old settings:  ", stored.split("$")[3])
print("new settings:  ", new_hash.split("$")[3])

good, new_hash = now.verify_and_update("correct horse battery", new_hash)
print("next time:     ", good, new_hash)
```
```out
right password: True
old settings:   m=8192,t=1,p=1
new settings:   m=65536,t=3,p=1
next time:      True None
```

- `PasswordHash((Argon2Hasher(...),))` sets the memory and the rounds by hand. `old` has weak settings, `now` has better ones.
- `verify_and_update(typed, stored)` returns two things. The first says whether the password is right. The second is a new hash if the old one is out of date, otherwise `None`.
- `.split("$")[3]` cuts the settings out of the stored text, so that you can see them.

# Practice

## Read the stolen table
easy | 4 | hashing, salt
kind: choice
part: Never store the password

Somebody stole this table. The passwords are stored as plain SHA-256 without a salt. What can they see at once?

```text
ben    a941a4c4fd0c01cddef61b8be963bf4c1e2b0811c037ce3f1835fddf6ef6c223
asha   9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08
noor   a941a4c4fd0c01cddef61b8be963bf4c1e2b0811c037ce3f1835fddf6ef6c223
```

```choices
+ Ben and Noor have the same password | Same password, same hash. A salt per user prevents exactly this.
- The length of each password | A hash always has the same length, whatever went in.
- That Asha has the strongest password | Nothing in a hash shows how strong the password is.
- Nothing, a hash cannot be turned back | It cannot be turned back, but two of them can be compared, and common passwords are in finished lists.
```

### Question
You do not need to break a hash to learn something from it. Look at the three lines and compare.

### Logic
1. The same password always gives the same hash.
2. Two lines are equal. So the passwords were equal.
3. With a random salt per user, the two hashes would differ.

### Code
The second value is the hash of the word `test`. A search engine finds it in a second. That is how useful finished lists are.

## Why slow is good
easy | 4 | hashing, brute force
kind: number
part: Never store the password
answer: 11.6
tolerance: 0.1
unit: days

An attacker has a list with 10 million common passwords and one stolen hash. Each try takes 0.1 seconds on their computer. How many days does the whole list take, for this one user? Round to one digit after the point.

### Question
Number of tries times the time of one try, then turn seconds into days.

### Logic
1. 10 million times 0.1 seconds are 1 million seconds.
2. A day has 86,400 seconds.
3. Divide. And because each user has their own salt, it takes that long again for the next user.

### Code
```py
print(round(10_000_000 * 0.1 / 86_400, 1))
```
With SHA-256 and ten billion tries per second, the same list takes a thousandth of a second. A password that is on the list still falls after some days, so refuse common ones.

## Create an account
easy | 5 | pwdlib, registration
part: Hash and verify

This sign-up works, but it stores the password itself. Change it so that `USERS` holds only the hash, under the key `"hash"`. The rest is fine: the address is written in small letters, and for an address that is taken the answer is `False`.

```py given
from pwdlib import PasswordHash
from pwdlib.hashers.argon2 import Argon2Hasher
passwords = PasswordHash((Argon2Hasher(time_cost=1, memory_cost=8192, parallelism=1),))  # small settings, so the tests are quick
```
```py starter
USERS = {}   # email -> {"hash": ...}

def register(email, password):
    email = email.strip().lower()
    if email in USERS:
        return False
    USERS[email] = {"password": password}
    return True
```
```py tests
register("Ben@Desk.example ", "correct horse battery") == True
list(USERS) == ["ben@desk.example"]
list(USERS["ben@desk.example"]) == ["hash"]
("correct horse battery" in str(USERS)) == False
passwords.verify("correct horse battery", USERS["ben@desk.example"]["hash"]) == True
register("ben@desk.example", "another long password") == False
passwords.verify("correct horse battery", USERS["ben@desk.example"]["hash"]) == True
register("asha@desk.example", "correct horse battery") == True
USERS["asha@desk.example"]["hash"] != USERS["ben@desk.example"]["hash"]
```

### Question
One line writes into the table. What should stand there instead of the password?

### Logic
1. `passwords.hash(password)` makes the text to store, with its own salt.
2. Store it under the key `"hash"`.
3. The password itself must not be kept, not under another name and not "for now".

### Code
```py
USERS = {}   # email -> {"hash": ...}

def register(email, password):
    email = email.strip().lower()
    if email in USERS:
        return False
    USERS[email] = {"hash": passwords.hash(password)}
    return True
```
Look for the password in other places as well. Log files and error reports are where it is found most often.

## The login that never works
medium | 6 | pwdlib, bug
kind: bug
part: Hash and verify

Nobody can sign in, although the passwords are right. Click the line with the mistake, then fix it.

```py given
from pwdlib import PasswordHash
from pwdlib.hashers.argon2 import Argon2Hasher
passwords = PasswordHash((Argon2Hasher(time_cost=1, memory_cost=8192, parallelism=1),))
USERS = {"ben@desk.example": {"id": 2, "hash": passwords.hash("correct horse battery")}, "asha@desk.example": {"id": 3, "hash": passwords.hash("winter in Lisbon 7")}}
```
```py buggy
def login(email, password):
    user = USERS.get(email.strip().lower())
    if user is None:
        return None
    if passwords.hash(password) == user["hash"]:  #!bug
        return user["id"]
    return None
```
```py tests
login("ben@desk.example", "correct horse battery") == 2
login("asha@desk.example", "winter in Lisbon 7") == 3
login("asha@desk.example", "correct horse battery") == None
login("ben@desk.example", "") == None
login("noor@desk.example", "correct horse battery") == None
```

### Question
What do you get when you hash the same password twice?

### Logic
1. Each call of `hash` takes a new random salt.
2. So the two texts are never equal, even for the right password.
3. `verify` reads the salt out of the stored text and works with that one.

### Code
```py
def login(email, password):
    user = USERS.get(email.strip().lower())
    if user is None:
        return None
    if passwords.verify(password, user["hash"]):
        return user["id"]
    return None
```
This function works now, but it still tells strangers something. The next part is about that.

## Which message helps a stranger
easy | 4 | login, user enumeration
kind: match
part: Say as little as possible
labels: fine | tells too much

A stranger tries addresses on your login page. Which answers tell them something they should not know?

```pairs
"Email or password is wrong" => fine | The same words for both mistakes.
"There is no account with this address" => tells too much | Now they know who has no account, and by trying, who has one.
"Wrong password, 2 tries left for this account" => tells too much | It confirms that the account exists.
"If this address has an account, we sent a link" => fine | The same sentence for every address.
"This address is already registered" on the sign-up page => tells too much | Better: always say "we sent you a mail", and write the rest in the mail.
"Too many tries, wait 30 seconds", for every address => fine | It appears for unknown addresses as well, so it says nothing about the account.
```

### Question
For each message ask: would the text be different for an address without an account?

### Logic
1. If the answer depends on whether the account exists, it tells too much.
2. If everybody gets the same words, it is fine.
3. The sign-up page and the "forgot password" page count as well. People forget those.

### Code
For a site that only colleagues can reach this matters less than for a public one. It costs nothing, so do it from the start.

## The clock gives it away
medium | 9 | login, timing
part: Say as little as possible

This login answers at once when the address is unknown or the account is switched off, and slowly when it has to check a hash. Change it so that it calls `passwords.verify` **exactly once** in every case. Without a user it checks against `DUMMY`. The result stays the same: the user id, or `None`.

```py given
CHECKS = []
class Slow:
    """Stands in for a real password hasher and counts how often it is used."""
    def hash(self, password): return "hash:" + password
    def verify(self, password, stored): CHECKS.append(stored); return stored == "hash:" + password
passwords = Slow()
DUMMY = passwords.hash("nobody has this password")
USERS = {"ben@desk.example": {"id": 2, "hash": passwords.hash("correct horse"), "active": True}, "noor@desk.example": {"id": 4, "hash": passwords.hash("old password"), "active": False}}
```
```py starter
def login(email, password):
    user = USERS.get(email)
    if user is None or not user["active"]:
        return None
    if not passwords.verify(password, user["hash"]):
        return None
    return user["id"]
```
```py tests
def attempt(email, password): CHECKS.clear(); return login(email, password), len(CHECKS)
attempt("ben@desk.example", "correct horse") == (2, 1)
attempt("ben@desk.example", "wrong") == (None, 1)
attempt("nobody@desk.example", "wrong") == (None, 1)
attempt("noor@desk.example", "old password") == (None, 1)
attempt("nobody@desk.example", "nobody has this password") == (None, 1)
```

### Question
There are four kinds of attempts: right, wrong, unknown address, account switched off. Each must take the same steps. The tests show the result and the number of checks.

### Logic
1. Decide first which hash is checked: the one of the user, or the dummy if there is no user.
2. Call `verify` with it, always, and keep the result in a variable.
3. Only then decide: is there a user, is the account active, was the password right?
4. Look at the last test. Even the password of the dummy must not sign anybody in.

### Code
```py
def login(email, password):
    user = USERS.get(email)
    good = passwords.verify(password, user["hash"] if user else DUMMY)
    if user is None or not user["active"] or not good:
        return None
    return user["id"]
```
Every early `return` in a login is a small hint for the outside. Do the work first, decide at the end.

## A rule that helps
easy | 3 | password rules, NIST
kind: choice
part: Rules for new passwords

A colleague sends you five ideas for the sign-up page. Which one makes the accounts safer?

```choices
+ Refuse passwords from a list of stolen ones | Attackers try exactly these lists first.
- Ask for at least one digit and one symbol | People write `Password1!`, and every attacker knows that.
- Ask for a new password every 90 days | People count up: `Summer1`, `Summer2`.
- Allow at most 12 characters, so that nobody forgets it | Length is what helps most. A short one is found quickly.
- Forbid pasting into the field | Then password managers do not work, and people choose short ones.
```

### Question
Think of what people do when they meet each rule. Does the password get harder to guess?

### Logic
1. A rule that annoys people leads to patterns, and attackers know the patterns.
2. A long password that is on no list is good, whatever characters it has.

### Code
Many sites still have the old rules. If somebody asks for them, show them the document of NIST.

## Good rules for new passwords
medium | 7 | validation, NIST
part: Rules for new passwords

`problem(password)` is called on the sign-up page. It returns a text if something is wrong, or `None` if the password is fine. The password is the only protection here. Change the function so that the text begins with:

- `short:` for fewer than 15 characters
- `long:` for more than 128 characters
- `common:` if the password is in `COMMON`, whether with capital letters or without

Nothing else is refused.

```py starter
COMMON = {"passwordpassword", "123456789012345", "correct horse battery staple", "qwertyuiopasdfgh"}

def problem(password):
    if len(password) < 8:
        return "short: use at least 8 characters"
    return None
```
```py tests
def begin(p): return (problem(p) or "fine").split(":")[0]
begin("sunshine") == "short"
begin("a" * 14) == "short"
begin("e" * 15) == "fine"
begin("winter in lisbon") == "fine"
begin("x" * 128) == "fine"
begin("x" * 129) == "long"
begin("passwordpassword") == "common"
begin("Correct Horse Battery Staple") == "common"
begin("ünïcödé größer als") == "fine"
```

### Question
Three checks in a row. The first one that fits decides what the person reads.

### Logic
1. `len(password)` counts the characters. "Fewer than 15" is `< 15`, "more than 128" is `> 128`.
2. `COMMON` is a set, a collection you can ask with `in`: `"abc" in COMMON`. Its words are in small letters, so ask with `password.lower()`.
3. The `return None` stays at the end. It is reached when no check has fitted.

### Code
```py
COMMON = {"passwordpassword", "123456789012345", "correct horse battery staple", "qwertyuiopasdfgh"}

def problem(password):
    if len(password) < 15:
        return "short: use at least 15 characters, a few words are fine"
    if len(password) > 128:
        return "long: use at most 128 characters"
    if password.lower() in COMMON:
        return "common: this one is on every list, take another"
    return None
```
The upper limit is there because hashing a whole book would keep the server busy. A real list has millions of entries. There are free ones to download.

## A year later
easy | 3 | rehash, planning
kind: choice
part: When the settings get old

You want stronger settings for all 500 users. Which plan works?

```choices
+ Rehash each user at their next login | Then you know the password for a moment. After a while only the inactive ones are left.
- Run a script over the table tonight that rehashes all of them | The script does not know the passwords. It can only hash the old hash.
- Decrypt the old hashes, then hash them again | A hash is not encrypted. There is no way back.
- Send everybody their password by mail and ask them to type it again | You do not have the passwords, and a mail is no place for one.
```

### Question
What do you need to make a new hash, and when do you have it?

### Logic
1. A new hash needs the password itself.
2. The table does not have it, and nobody else on your side does.
3. The person types it at the login. That is the moment.

### Code
Some people never come back. After a few months, delete their old hashes. If they return, they set a new password with a link by mail.

## Upgrade on the way in
medium | 7 | rehash, verify_and_update
part: When the settings get old

Your old site stored hashes with weak settings. Change `login` so that a user with an old hash gets a new one at the next successful login. A wrong password must change nothing.

```py given
from pwdlib import PasswordHash
from pwdlib.hashers.argon2 import Argon2Hasher
OLD = PasswordHash((Argon2Hasher(time_cost=1, memory_cost=1024, parallelism=1),))
passwords = PasswordHash((Argon2Hasher(time_cost=2, memory_cost=8192, parallelism=1),))
USERS = {"ben": {"id": 2, "hash": OLD.hash("correct horse battery")}, "asha": {"id": 3, "hash": passwords.hash("winter in Lisbon 7")}}
```
```py starter
def login(name, password):
    user = USERS[name]
    if not passwords.verify(password, user["hash"]):
        return None
    return user["id"]
```
```py tests
def settings(name): return USERS[name]["hash"].split("$")[3]
ben_before, asha_before = USERS["ben"]["hash"], USERS["asha"]["hash"]
login("ben", "wrong password") == None
USERS["ben"]["hash"] == ben_before
login("ben", "correct horse battery") == 2
settings("ben") == "m=8192,t=2,p=1"
login("ben", "correct horse battery") == 2
login("asha", "winter in Lisbon 7") == 3
USERS["asha"]["hash"] == asha_before
```

### Question
There is one moment when you know the password of a user. Which function checks it and gives you a new hash at the same time?

### Logic
1. `good, new_hash = passwords.verify_and_update(password, user["hash"])` gives you both results.
2. If `good` is `False`, return `None` as before.
3. If there is a `new_hash`, store it in `user["hash"]`.
4. If `new_hash` is `None`, the old one is up to date. Then store nothing, or you would throw the good hash away.

### Code
```py
def login(name, password):
    user = USERS[name]
    good, new_hash = passwords.verify_and_update(password, user["hash"])
    if not good:
        return None
    if new_hash:
        user["hash"] = new_hash
    return user["id"]
```
Nobody notices anything, and after some weeks most of the table is up to date.
