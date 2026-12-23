---
title: Company login
about: How "Sign in with your company account" works, and what your server must check
minutes: 20
---

You need this module only if people will sign in with the account of their company, or with an account they have somewhere else. If your site has its own passwords, leave it out and go on with the module about roles.

You know the button "Sign in with Microsoft" or "Sign in with Google". Your site sends the person there, they sign in with the account they already have, and they come back with a proof. Your site never sees a password. If only colleagues use it, this is usually the best choice: there are no passwords to look after, and whoever leaves the company can no longer sign in. After this module you know what happens at each step, and you can check the proof.

| Word | In plain words |
|---|---|
| provider | the system where people sign in, for example the one of your company |
| single sign-on, SSO | one account for many sites |
| OAuth2 | the rules for sending a browser to the provider and back |
| OpenID Connect, OIDC | an addition to OAuth2 that answers "who is it?" |
| ID token | the proof, a signed token that says who signed in |
| client id, client secret | the name and the password of **your site** at the provider |

## The round trip

Three take part: the browser of Asha, **your site** and the **provider**. It works like a passport. You do not find out yourself who somebody is. An office that you trust has done that, and you only check the passport it gave out.

Before anything works, you register your site once at the provider. You tell it the address that people come back to. You get a **client id**, which is public, and a **client secret**, which is not.

Then a login goes like this:

1. Asha clicks "Sign in". Your site sends her browser to the provider.
2. She signs in **there**. Your site is not involved.
3. The provider sends her browser back to your site, with a short-lived **code** in the address.
4. Your server sends this code and the client secret directly to the provider. The browser does not see that.
5. The provider answers with the **ID token**.
6. Your server checks the token, finds her in your table `users` and starts a session, as after a password.

Step 1 is nothing but a link with a few values in it:

```py run
from urllib.parse import urlencode

values = {
    "client_id": "alert-desk",
    "redirect_uri": "https://desk.example/auth/callback",
    "response_type": "code",
    "scope": "openid email",
}
link = "https://login.provider.example/authorize?" + urlencode(values)
for part in link.split("&"):
    print(part)
```
```out
https://login.provider.example/authorize?client_id=alert-desk
redirect_uri=https%3A%2F%2Fdesk.example%2Fauth%2Fcallback
response_type=code
scope=openid+email
```

- `urlencode` turns a dictionary into the part of an address after the `?`. Characters with a special meaning are rewritten, so `/` becomes `%2F`.
- `client_id` says which site is asking. `redirect_uri` is the address to come back to.
- `response_type` asks for the code of step 3. `scope` says what you want to know: who she is (`openid`) and her address (`email`).

The next part adds three random values to this link.

Why a code in step 3, and not the token at once? Many can see an address. It stays in the history of the browser and in log files. A code does no harm there, because it works only once and only together with your client secret.

## State, nonce and PKCE

Three random values travel along. Each one stops one kind of cheating:

| Value | What your server does | What it stops |
|---|---|---|
| `state` | remembers it for this browser and compares it when the browser comes back | a login that somebody else started is finished in her browser |
| `nonce` | remembers it and compares it with the one inside the ID token | an old token is used again |
| PKCE | keeps a secret, sends its hash in step 1 and the secret in step 4 | a stolen code is used by somebody else |

The first one is left out most often. Without `state` this is possible: attackers start a login and sign in with their own account. They stop before their browser opens the link of step 3, and send this link to Asha. She clicks, and now she is signed in to your site **with the account of the attackers**. She enters her watchlist, and they read it.

PKCE (say "pixy") is a hash and a comparison:

```py run
import hashlib, secrets

def fingerprint(text):
    return hashlib.sha256(text.encode()).hexdigest()

secret = secrets.token_urlsafe(48)
sent_in_step_1 = fingerprint(secret)

print("your server in step 4:", fingerprint(secret) == sent_in_step_1)
print("a thief in step 4:    ", fingerprint("a guess") == sent_in_step_1)
```
```out
your server in step 4: True
a thief in step 4:     False
```

- In step 1 the provider gets only the hash. Everybody may see it, because it cannot be turned back.
- In step 4 your server sends the secret itself. The provider hashes it and compares.
- A thief who caught the code on the way does not have the secret, so the code is worth nothing.

The real protocol writes the hash a little differently, in base64. You do not build this yourself, a package such as Authlib does it. Your job is to notice when code from an AI leaves one of the three out. Search it for `state`, `nonce` and `code_challenge`, which is the name of the hash in PKCE.

## Check the ID token

The ID token is a JWT. These claims are inside:

| Claim | Meaning | Your server checks |
|---|---|---|
| `iss` | who made it | is it **your** provider |
| `aud` | for which site | is it **your** client id |
| `exp` | when it runs out | is it still valid |
| `nonce` | your random value | is it the one you remember |
| `sub` | the person, an id that never changes | is it there, then it finds the user |

The provider signs with a **private key** that nobody else has. You check with its **public key**, which everybody may have. In the module about tokens one key did both. Here you can check a seal, but you cannot make one.

```py given
import jwt
from cryptography.hazmat.primitives.asymmetric import ec

PROVIDER = "https://login.provider.example"
private_key = ec.generate_private_key(ec.SECP256R1())
PUBLIC_KEY = private_key.public_key()

def provider_signs(**changes):
    claims = {"iss": PROVIDER, "aud": "alert-desk", "sub": "a-31", "exp": 4102444800}
    return jwt.encode(claims | changes, private_key, algorithm="ES256")
```

This block plays the provider. `provider_signs()` makes a good token for Asha, and `provider_signs(aud="other-site")` makes one in which this claim is different.

```py run
def read(token):
    try:
        claims = jwt.decode(token, PUBLIC_KEY, algorithms=["ES256"], audience="alert-desk", issuer=PROVIDER)
    except jwt.InvalidTokenError as error:
        return type(error).__name__
    return claims["sub"]

print("a good one:        ", read(provider_signs()))
print("for another site:  ", read(provider_signs(aud="other-site")))
print("from somebody else:", read(provider_signs(iss="https://evil.example")))
print("run out:           ", read(provider_signs(exp=1000)))
```
```out
a good one:         a-31
for another site:   InvalidAudienceError
from somebody else: InvalidIssuerError
run out:            ExpiredSignatureError
```

- `jwt.decode` checks the signature with the public key, and that the token has not run out.
- `audience` is your client id and `issuer` is your provider. `decode` compares them with `aud` and `iss`.
- `try` and `except` mean: run this, and if it raises this error, go on below instead of stopping. Here the example shows the name of the error. Your site answers 401.
- `algorithms=["ES256"]` says which kind of signature you accept. The token names one too, but the token was written by whoever sent it. So the list has to come from you.

`aud` is the check that is forgotten most. Without it, a token that Asha got for some other site opens yours as well. And `decode` knows nothing about the `nonce`. You compare that one yourself.

## From token to user

The provider says **who** it is. What they may do on your site stays your decision. So you keep your own table `users`, with two more columns: `issuer` and `subject`.

**Find people by `iss` and `sub`, not by the email address.** An address can change. After somebody has left, it can go to a new colleague. The `sub` of a person never changes and is never given to anybody else.

```py run
PROVIDER = "https://login.provider.example"
USERS = [{"id": 1, "issuer": PROVIDER, "subject": "a-07", "email": "mia@desk.example", "role": "admin"}]

def user_for(claims):
    for user in USERS:
        if user["issuer"] == claims["iss"] and user["subject"] == claims["sub"]:
            return user
    new = {"id": len(USERS) + 1, "issuer": claims["iss"], "subject": claims["sub"], "email": claims["email"], "role": "user"}
    USERS.append(new)
    return new

asha = user_for({"iss": PROVIDER, "sub": "a-31", "email": "asha@desk.example"})
again = user_for({"iss": PROVIDER, "sub": "a-31", "email": "asha.new@desk.example"})
print("Asha is user", asha["id"], "and with a new address still user", again["id"])

colleague = user_for({"iss": PROVIDER, "sub": "a-99", "email": "mia@desk.example"})
print("a new colleague with Mia's old address:", colleague["id"], colleague["role"])
```
```out
Asha is user 2 and with a new address still user 2
a new colleague with Mia's old address: 3 user
```

- The loop looks for the pair of `issuer` and `subject`. The address plays no role.
- The new colleague has the address that Mia had before. By address he would be the admin now. By `sub` he is somebody new.
- Whoever comes for the first time gets the **lowest** role. Only an admin can raise it.

If only invited people may get in, do not add anybody here. Answer 403, and let Mia add them first.

# Practice

## Order of the round trip
easy | 4 | OAuth2, OIDC
kind: order
part: The round trip

Asha clicks "Sign in with the company account". Put the steps in order.

```steps
Your site sends her browser to the provider
She signs in at the provider
The provider sends her browser back with a code
Your server swaps the code and the client secret for an ID token
Your server checks the signature and the claims of the token
Your server finds her in the table and starts a session
```

### Question
Two steps happen at the provider, the others at your site. When does your server learn who she is?

### Logic
1. It begins with sending her away and ends with a session, as always.
2. The browser only ever carries the code.
3. The token goes from server to server, and you check it before you believe it.

### Code
From the last step on, everything is as if she had typed a password. The rest of your site does not need to know how somebody signed in.

## What the browser may see
medium | 4 | client secret, OAuth2
kind: match
part: The round trip
labels: may be seen | must stay on the server

Which of these may appear in the browser, and which must stay on your server?

```pairs
The client id => may be seen | It is in the link to the provider. It only says which site this is.
The client secret => must stay on the server | Whoever has it can pretend to be your site.
The code in the address back => may be seen | It works once, for a few minutes, and only together with the client secret.
The address to come back to => may be seen | It is in the link, and the provider only accepts the ones you registered.
The ID token => must stay on the server | The browser does not need it. It gets a session cookie from you instead.
```

### Question
Everything in an address can be seen. What could a stranger do with each of these five?

### Logic
1. Some are only names: the client id, the address to come back to.
2. Some prove something: the client secret, the ID token.
3. The code lies between them. It is harmless because it needs the client secret.

### Code
If you find a client secret in JavaScript or in a git repository, it is burnt. Make a new one at the provider, then remove the old one there.

## Which value stops it
easy | 3 | state, nonce, PKCE
kind: match
part: State, nonce and PKCE
labels: state | nonce | PKCE

Four attacks. Which of the three values stops each of them?

```pairs
Somebody sends Asha a link, and one click would sign her in to the account of a stranger => state | Her browser never started this login, so there is nothing to compare with.
Somebody catches the code on the way and wants to swap it for a token => PKCE | That needs the secret, and only its hash was ever sent.
Somebody finds an ID token in a log file and wants to use it once more => nonce | The value inside belongs to a login that is over.
A browser comes back from the provider, but it never left from your site => state | You remember no value for this browser.
```

### Question
Ask for each attack what is misused: the way back, the code, or the token.

### Logic
1. `state` guards the way back to your site. It belongs to one browser.
2. PKCE guards the code. It belongs to the server that started the login.
3. `nonce` guards the token. It belongs to one login.

### Code
You do not have to know the three by heart. It is enough if you look for them in the code.

## Come back to the right browser
medium | 8 | state, CSRF
part: State, nonce and PKCE

`begin(browser)` makes a random `state` and remembers it for this browser. `finish(browser, state)` is called when the browser comes back. `browser` is a dictionary that belongs to one browser.

An AI wrote `finish`, and it has two holes. A browser that never started a login and sends no `state` gets in. And a value can be used again and again. Fix both. A value is gone after the first try, also after a wrong one.

```py starter
import secrets

def begin(browser):
    browser["state"] = secrets.token_urlsafe(24)
    return browser["state"]

def finish(browser, state):
    return browser.get("state") == state
```
```py tests
asha, thief = {}, {}
for_asha, for_thief = begin(asha), begin(thief)
for_asha != for_thief
finish(asha, for_thief) == False  # the value of the thief
finish(asha, for_asha) == False  # gone after the wrong try
new_one = begin(asha)
finish(asha, new_one) == True
finish(asha, new_one) == False  # the second time
finish({}, None) == False  # never started, nothing sent
finish({}, "") == False
finish({}, for_asha) == False
finish(thief, None) == False
```

### Question
What does `browser.get("state")` return if nothing was stored? And what is `None == None`?

### Logic
1. `.pop("state", None)` instead of `.get("state")` reads the value and removes it at the same time. That closes the second hole.
2. If nothing was stored, the result is `None`. Then the answer must be `False`, whatever was sent.
3. Only if there is a stored value, compare it with the one that came.

### Code
```py
import secrets

def begin(browser):
    browser["state"] = secrets.token_urlsafe(24)
    return browser["state"]

def finish(browser, state):
    stored = browser.pop("state", None)
    if stored is None:
        return False
    return stored == state
```
Two missing values that count as equal are a classic in AI-written code. Test every check once with nothing at all.

## Whose login is it
medium | 4 | state, login CSRF
kind: choice
part: State, nonce and PKCE

A site does not use `state`. An attacker signs in at the provider with an account of their own, stops before the last step and sends Asha the link `https://desk.example/auth/callback?code=...`. She clicks. What happens?

```choices
+ She is signed in to the site as the attacker | The code belongs to the account of the attacker. What she enters from now on lands there, and the attacker can read it.
- The attacker is signed in as Asha | That would need a code that belongs to her account.
- The site shows an error, a code works only in one browser | Only `state` ties the login to a browser, and it is missing.
- Asha's password is sent to the attacker | Her password never appears in any of these steps.
```

### Question
To whom does the code in the link belong, and who uses it?

### Logic
1. The code was made when the attacker signed in. So it stands for the attacker.
2. Asha's browser hands it to your server, and your server starts a session for the person the code stands for.
3. So she works in the account of a stranger without noticing.

### Code
It sounds harmless, until she uploads something or connects her broker account. How to notice: open the way back in a fresh browser window. It must answer with an error.

## Which claim tells you
easy | 3 | JWT, claims
kind: match
part: Check the ID token
labels: iss | aud | exp | sub

Your server gets ID tokens. Which claim do you look at?

```pairs
The token was made for the website of the canteen => aud | It names the site a token is for. Yours is `alert-desk`.
The token is from last month => exp | It says until when a token is good.
The token was made by a provider that you do not use => iss | It names who made the token.
You want to find the row of this person in `users` => sub | It is the fixed id of the person at this provider.
```

### Question
Four questions, four claims: by whom, for whom, until when, about whom.

### Logic
1. `iss` is short for issuer, `aud` for audience.
2. `exp` is short for expires, `sub` for subject.

### Code
`iss`, `aud` and `exp` must be right, or the token is refused. Only then `sub` means anything.

## Check every claim
medium | 9 | JWT, claims
part: Check the ID token

The signature is already checked. Complete `problem(claims, nonce, now)` for the rest. It returns the name of the first claim that is wrong, in the order `iss`, `aud`, `exp`, `nonce`, `sub`, or `None` if all is well.

- `iss` must be `ISSUER`, and `aud` must be `CLIENT_ID`.
- `exp` is a number of seconds. The token is good while `now` is smaller.
- `nonce` must be the one that your server remembers.
- `sub` must be there and not be empty.

A missing claim counts as wrong, also if `nonce` is `None`.

```py given
ISSUER = "https://login.provider.example"
CLIENT_ID = "alert-desk"
```
```py starter
def problem(claims, nonce, now):
    if claims.get("iss") != ISSUER:
        return "iss"
    # aud, exp, nonce and sub are still missing
    return None
```
```py tests
good = {"iss": ISSUER, "aud": CLIENT_ID, "exp": 2000, "nonce": "n1", "sub": "a-31"}
def changed(**new): return problem(good | new, "n1", 1000)
def without(name): return problem({k: v for k, v in good.items() if k != name}, "n1", 1000)
problem(good, "n1", 1000) == None
changed(iss="https://login.provider.example.evil.example") == "iss"
changed(aud="canteen") == "aud"
changed(aud="alert-desk-2") == "aud"
changed(exp=1001) == None
changed(exp=1000) == "exp"
changed(exp=999) == "exp"
changed(nonce="n0") == "nonce"
changed(sub="") == "sub"
changed(aud="canteen", exp=1) == "aud"
[without(name) for name in ["iss", "aud", "exp", "nonce", "sub"]] == ["iss", "aud", "exp", "nonce", "sub"]
problem({"iss": ISSUER, "aud": CLIENT_ID, "exp": 2000, "sub": "a-31"}, None, 1000) == "nonce"
```

### Question
Four more checks like the first one, in a fixed order. What does `claims.get(...)` give you when a claim is missing?

### Logic
1. `aud` works like `iss`: compare with `!=` and return the name.
2. `exp`: a missing one is `None`, and `None` cannot be compared with a number. So ask first: `if not claims.get("exp") or now >= claims["exp"]`.
3. `nonce`: if it is missing **and** your server remembers none, both are `None` and look equal. So ask for `not claims.get("nonce")` first here too.
4. `sub`: `not claims.get("sub")` is true for a missing one and for an empty text.

### Code
```py
def problem(claims, nonce, now):
    if claims.get("iss") != ISSUER:
        return "iss"
    if claims.get("aud") != CLIENT_ID:
        return "aud"
    if not claims.get("exp") or now >= claims["exp"]:
        return "exp"
    if not claims.get("nonce") or claims["nonce"] != nonce:
        return "nonce"
    if not claims.get("sub"):
        return "sub"
    return None
```
`jwt.decode` does the first three for you, if you pass `issuer` and `audience`. The nonce is yours.

## A forged token gets in
hard | 6 | JWT, bug
kind: bug
part: Check the ID token

This function reads the ID token of the provider. A tester made a token with a key of his own and got in as the admin. Click the line that allows it, then fix it. Real tokens still have to work.

```py given
import jwt
from cryptography.hazmat.primitives.asymmetric import ec
private_key = ec.generate_private_key(ec.SECP256R1())
PUBLIC_KEY = private_key.public_key()
def token(sub, key=private_key, aud="alert-desk"): return jwt.encode({"iss": "https://login.provider.example", "aud": aud, "exp": 4102444800, "sub": sub}, key, algorithm="ES256")
```
```py buggy
def subject_of(token):
    claims = jwt.decode(
        token,
        PUBLIC_KEY,
        algorithms=["ES256"],
        audience="alert-desk",
        options={"verify_signature": False},  #!bug
    )
    return claims["sub"]
```
```py tests
testers_key = ec.generate_private_key(ec.SECP256R1())
def ask(token):
    try: return subject_of(token)
    except jwt.InvalidTokenError: return "refused"
ask(token("a-31")) == "a-31"
ask(token("a-07")) == "a-07"
ask(token("a-07", key=testers_key)) == "refused"
ask(token("a-07", aud="canteen")) == "refused"
ask("no token at all") == "refused"
```

### Question
Without a checked signature a token is only a text that somebody wrote. Which line switches the check off?

### Logic
1. The function gets a key and a list of algorithms, so it looks safe.
2. Read the lines one by one and say aloud what each asks for. One of them says "do not verify the signature". Then the key is not used at all.
3. Take this line out. The rest is right.

### Code
```py
def subject_of(token):
    claims = jwt.decode(
        token,
        PUBLIC_KEY,
        algorithms=["ES256"],
        audience="alert-desk",
        issuer="https://login.provider.example",
    )
    return claims["sub"]
```
Such options get into code while somebody is testing, and then they stay. Search every project for `verify_signature` and `verify=False` before it goes live.

## Who decides about the admin
easy | 3 | roles, SSO
kind: choice
part: From token to user

Your site uses the company login. Where does the information come from that Mia is an admin of the alert desk?

```choices
+ From your own table, where an admin has set it | The provider says who she is. What she may do on your site is your decision.
- From the email address, everybody at `desk.example` is an admin | Then every colleague can switch off accounts.
- From a cookie called `role` | She could write it herself, and so could Ben.
- From the order, whoever signs in first is the admin | On the day after a restart with an empty table that might be a stranger.
```

### Question
Which part answers "who are you", and which part answers "what may you do"?

### Logic
1. The provider answers the first question, with a signed token.
2. The second one is about your features. The provider does not know them.
3. So the role is in your table, and only an admin changes it.

### Code
Before there is any admin, the first one is set by hand, with one `UPDATE` in the database.

## Match by the right field
medium | 9 | users, provisioning
part: From token to user

This `sign_in(claims)` finds people by their email address. So a new colleague with Mia's old address is the admin. Change it:

- It finds the user by `issuer` **and** `subject`.
- If `active` is `False`, it raises `HTTPException(403, "Switched off")` and changes nothing.
- Otherwise it stores the email address from the token and returns the id.
- Somebody new is still added with `add_user`.

```py given
from fastapi import HTTPException
USERS = [
    {"id": 1, "issuer": "https://login.provider.example", "subject": "a-07", "email": "mia@desk.example", "role": "admin", "active": True},
    {"id": 4, "issuer": "https://login.provider.example", "subject": "a-20", "email": "noor@desk.example", "role": "user", "active": False},
]
def add_user(issuer, subject, email):
    user = {"id": max(u["id"] for u in USERS) + 1, "issuer": issuer, "subject": subject, "email": email, "role": "user", "active": True}
    USERS.append(user)
    return user
```
```py starter
def sign_in(claims):
    for user in USERS:
        if user["email"] == claims["email"]:
            return user["id"]
    user = add_user(claims["iss"], claims["sub"], claims["email"])
    return user["id"]
```
```py tests
P = "https://login.provider.example"
def attempt(iss, sub, email):
    try: return sign_in({"iss": iss, "sub": sub, "email": email})
    except HTTPException as e: return e.status_code
attempt(P, "a-07", "mia.new@desk.example") == 1
USERS[0]["email"] == "mia.new@desk.example"
attempt(P, "a-31", "asha@desk.example") == 5
attempt(P, "a-31", "asha@desk.example") == 5  # not added twice
attempt(P, "a-99", "mia.new@desk.example") == 6  # the address of Mia, another person
USERS[-1]["role"] == "user"
attempt("https://other.example", "a-07", "x@desk.example") == 7  # the same sub at another provider
attempt(P, "a-20", "noor.new@desk.example") == 403
USERS[1]["email"] == "noor@desk.example"
len(USERS) == 5
```

### Question
Two people can have the same address, one after the other. Two providers can use the same `sub`. Which pair belongs to exactly one person?

### Logic
1. Change the condition in the loop: `user["issuer"] == claims["iss"] and user["subject"] == claims["sub"]`.
2. Inside the `if` you have found the user. Look at `user["active"]` first, before you change anything.
3. Then store the address and return the id.
4. The two lines after the loop stay. They are for people who were not found.

### Code
```py
def sign_in(claims):
    for user in USERS:
        if user["issuer"] == claims["iss"] and user["subject"] == claims["sub"]:
            if not user["active"]:
                raise HTTPException(403, "Switched off")
            user["email"] = claims["email"]
            return user["id"]
    user = add_user(claims["iss"], claims["sub"], claims["email"])
    return user["id"]
```
In the database, a `UNIQUE` rule on `(issuer, subject)` makes sure that nobody is added twice, even if two requests come at the same moment.
