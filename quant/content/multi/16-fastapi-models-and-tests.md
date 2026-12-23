---
title: FastAPI: models and tests
about: Strict forms for what comes in and what goes out, and tests that find open doors
minutes: 30
---

Two things can still go wrong at the edge of your site: what people send in, and what you send out. In this module you describe both with models, and FastAPI checks them on every request. Then you write tests with two users, and one test that walks over all addresses of the site. It finds every endpoint without a check, also the one that somebody adds next year.

| Word | In plain words |
|---|---|
| model | the printed form you know from your first endpoints: which fields there are and what may stand in them |
| validator | a small function of your own that checks or cleans one field |
| test | a function that uses your site like a browser and complains when an answer is wrong |
| `assert` | Python for "this must be true, otherwise stop with an error" |
| pytest | the program that finds all your tests and runs them |

## What may come in

Your page can check a form before it is sent. But nobody has to use your page, a request can come from anywhere. So the server needs its own, strict form. In your first models a field only had a type. Now it also gets rules:

```py given
from typing import Annotated, Literal
from fastapi import Cookie, Depends, FastAPI, HTTPException
from fastapi.testclient import TestClient
from pydantic import BaseModel, ConfigDict, Field, field_validator
```

```py run
app = FastAPI()

class NewAlert(BaseModel):
    symbol: str = Field(max_length=10)
    direction: Literal["above", "below"]
    price: float = Field(gt=0)
    note: str = Field(default="", max_length=200)

@app.post("/alerts")
def create(alert: NewAlert):
    return alert

browser = TestClient(app)
good = {"symbol": "AAPL", "direction": "above", "price": 200}
print(browser.post("/alerts", json=good).json())
for wrong in [{"direction": "over"}, {"price": 0}, {"symbol": "A" * 11}]:
    answer = browser.post("/alerts", json=good | wrong)
    print(answer.status_code, answer.json()["detail"][0]["msg"])
```
```out
{'symbol': 'AAPL', 'direction': 'above', 'price': 200.0, 'note': ''}
422 Input should be 'above' or 'below'
422 Input should be greater than 0
422 String should have at most 10 characters
```

Line by line:

- `Literal["above", "below"]` allows one of these two words and nothing else.
- `Field(gt=0)` means greater than 0. There are also `ge` for greater or equal, `lt` for less than and `le` for less or equal.
- `max_length=10` allows at most ten characters. Without a limit somebody can send you a text with ten million letters.
- `note` has a default, so it may be left out.
- `good | wrong` is the good alert with one field replaced.

There is no `if` in the endpoint. Whatever reaches it follows the rules, and everything else has already got a 422.

Two things are still missing. People type `aapl`, or a space too many, and they mean AAPL. And some requests bring fields that you never asked for.

```py run
app = FastAPI()

class NewAlert(BaseModel):
    model_config = ConfigDict(extra="forbid")
    symbol: str = Field(max_length=10)
    price: float = Field(gt=0)

    @field_validator("symbol")
    @classmethod
    def clean(cls, value):
        value = value.strip().upper()
        if value == "":
            raise ValueError("the symbol is empty")
        return value

@app.post("/alerts")
def create(alert: NewAlert):
    return alert

browser = TestClient(app)
print(browser.post("/alerts", json={"symbol": " aapl ", "price": 200}).json())
for body in [{"symbol": " ", "price": 200}, {"symbol": "AAPL", "price": 200, "user_id": 3}]:
    answer = browser.post("/alerts", json=body)
    print(answer.status_code, answer.json()["detail"][0]["loc"], answer.json()["detail"][0]["msg"])
```
```out
{'symbol': 'AAPL', 'price': 200.0}
422 ['body', 'symbol'] Value error, the symbol is empty
422 ['body', 'user_id'] Extra inputs are not permitted
```

- `@field_validator("symbol")` marks a function that gets the value of this field. What it returns is the value from then on. The line `@classmethod` always stands below it. You can copy both as they are.
- `raise ValueError(...)` refuses the value. The browser gets a 422 with your text.
- Without the capitals, an alert for `aapl` would wait forever, because the prices arrive under `AAPL`. Nobody would see an error.
- `extra="forbid"` makes every field an error that is not in the model. Without this line it is dropped without a word.

There is no `user_id` in the model, and there must never be one. The owner comes from the session, as you saw in the module about ownership. Now Ben cannot create an alert in Asha's name, and if he tries, he gets a 422.

## What may go out

In the other direction the danger is bigger, because nobody notices it. The page shows only a name, and everything looks right. But the whole answer has travelled to the browser, and everybody can read it there with F12, under "Network".

The examples use three users with everything the database knows about them:

```py given
USERS = {
    1: {"id": 1, "name": "Mia", "role": "admin", "email": "mia@desk.example", "internal_note": "", "password_hash": "$argon2id$v=19$aGk"},
    2: {"id": 2, "name": "Ben", "role": "user", "email": "ben@desk.example", "internal_note": "trial ends in May", "password_hash": "$argon2id$v=19$YmU"},
    3: {"id": 3, "name": "Asha", "role": "user", "email": "asha@desk.example", "internal_note": "", "password_hash": "$argon2id$v=19$c2E"},
}
```

```py run
app = FastAPI()

@app.get("/leaky/{user_id}")
def leaky(user_id: int):
    return USERS[user_id]

class Person(BaseModel):
    id: int
    name: str

@app.get("/people/{user_id}")
def person(user_id: int) -> Person:
    return USERS[user_id]

browser = TestClient(app)
print(browser.get("/leaky/2").json())
print(browser.get("/people/2").json())
```
```out
{'id': 2, 'name': 'Ben', 'role': 'user', 'email': 'ben@desk.example', 'internal_note': 'trial ends in May', 'password_hash': '$argon2id$v=19$YmU'}
{'id': 2, 'name': 'Ben'}
```

- `-> Person` stands behind the brackets. It says what the endpoint answers.
- FastAPI takes what the function returns and keeps only the fields of the model. The password hash stays on the server, although the function returned it.
- `@app.get("/people/{user_id}", response_model=Person)` does the same. You will meet both forms.

This is how such a leak happens in real life: the endpoint returns what `SELECT * FROM users` gives. Next year somebody adds a column to the table, and on the same day it is in the answer. With a model, a new column stays inside until you add it on purpose.

A model can use another one. Here Ben shares a list of symbols with the others, and the list has an owner. The admin gets a longer form:

```py run
app = FastAPI()

class Person(BaseModel):
    id: int
    name: str

class PersonForAdmin(Person):
    email: str
    internal_note: str

class SharedList(BaseModel):
    title: str
    owner: Person

@app.get("/shared-lists")
def shared_lists() -> list[SharedList]:
    return [{"title": "tech", "owner": USERS[2]}]

print(TestClient(app).get("/shared-lists").json())
print(PersonForAdmin(**USERS[2]))
```
```out
[{'title': 'tech', 'owner': {'id': 2, 'name': 'Ben'}}]
id=2 name='Ben' email='ben@desk.example' internal_note='trial ends in May'
```

- `PersonForAdmin(Person)` takes over the fields of `Person` and adds two more.
- `owner: Person` is a form inside a form. Of the owner, only the id and the name go out. With `owner: dict` everything would.
- `-> list[SharedList]` stands for a list of such forms.
- `PersonForAdmin(**USERS[2])` fills in the form with the values of the dictionary.

Give each group of readers its own address and its own model: `/people` for everybody who is signed in, `/admin/people` for the admin. There is no model with the password hash, because nobody outside needs it.

## Two users in every test

So far you have tried things out by hand: open the page, click, look. A **test** is a function that does this for you, as often as you like. It can also do something you cannot: be two people at once.

That is what you need here. A test with one user cannot find a leak, because there is nobody else whose data could show up. So every test gets at least two.

The site for the next example is built by a function, so that every test starts with a fresh one. With `owner_check=False` it builds the mistake from the module about ownership, where nobody asks whose alert it is:

```py given
SESSIONS = {"s-mia": 1, "s-ben": 2, "s-asha": 3}

def current_user(session: Annotated[str | None, Cookie()] = None):
    if session not in SESSIONS:
        raise HTTPException(401, "Please sign in")
    return USERS[SESSIONS[session]]

User = Annotated[dict, Depends(current_user)]

def make_app(owner_check=True):
    app, alerts = FastAPI(), {}

    @app.post("/alerts")
    def create(symbol: str, user: User):
        number = len(alerts) + 1
        alerts[number] = {"id": number, "owner": user["id"], "symbol": symbol}
        return alerts[number]

    @app.get("/alerts/{number}")
    def read(number: int, user: User):
        if number not in alerts or (owner_check and alerts[number]["owner"] != user["id"]):
            raise HTTPException(404, "No such alert")
        return alerts[number]

    return app
```

```py run fails
def client(app, name=None):
    return TestClient(app, cookies={"session": f"s-{name}"} if name else {})

def test_alert_is_private(app):
    ben, asha = client(app, "ben"), client(app, "asha")
    number = ben.post("/alerts?symbol=AAPL").json()["id"]
    assert ben.get(f"/alerts/{number}").status_code == 200
    assert asha.get(f"/alerts/{number}").status_code == 404

test_alert_is_private(make_app())
print("The good site passes.")
test_alert_is_private(make_app(owner_check=False))
```
```out
The good site passes.
Traceback (most recent call last):
  File "your code", line 12, in <module>
    test_alert_is_private(make_app(owner_check=False))
    ~~~~~~~~~~~~~~~~~~~~~^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
  File "your code", line 8, in test_alert_is_private
    assert asha.get(f"/alerts/{number}").status_code == 404
           ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
AssertionError
```

- `client(app, "ben")` is a browser in which Ben is signed in. It goes through the real check, with a real cookie.
- Ben creates an alert, and the test keeps its number. Do not guess numbers in a test.
- `assert` checks one thing. If it is true, nothing happens. If not, the test stops with an `AssertionError`.
- The first `assert` belongs there too. A site that answers 404 to everybody would pass the second one.
- For the site with the mistake the test stops at the line with Asha. That is exactly what it is for.

On the real site you do not build the app in the test, you load it from your program. Only the database is exchanged, with the line you know from the module about `Depends`:

```py
app.dependency_overrides[get_db] = empty_db
```

Exchange the database, but never `current_user`. Many tests written by an AI do that, because it is shorter. What you replace in a test is not tested any more, and here that would be the door itself.

> On your computer, put the tests into a file whose name begins with `test_`, and start them with the command `pytest`. It runs every function that begins with `test_`. If a test has a parameter such as `app`, pytest looks for a function of that name with the label `@pytest.fixture`.

## A test over all addresses

All these tests look at endpoints that you thought of. The dangerous one is the endpoint that nobody thought of. But FastAPI knows them all: they are in the list `app.routes`. So let a test walk over the whole list.

```py run fails
import re
app = FastAPI(openapi_url=None)

@app.post("/login")
def login():
    return "here the password is checked"

@app.get("/alerts")
def alerts(user: User):
    return []

@app.delete("/alerts/{number}")
def remove(number: int):              # somebody forgot the user
    return "deleted"

PUBLIC = ["POST /login"]

def test_strangers_stay_out():
    stranger = TestClient(app, raise_server_exceptions=False)
    open_doors = []
    for route in app.routes:
        address = re.sub(r"\{.*?\}", "1", route.path)
        for method in getattr(route, "methods", []):
            name = f"{method} {route.path}"
            if name not in PUBLIC and stranger.request(method, address).status_code != 401:
                open_doors.append(name)
    assert open_doors == [], f"open to strangers: {open_doors}"

test_strangers_stay_out()
```
```out
Traceback (most recent call last):
  File "your code", line 29, in <module>
    test_strangers_stay_out()
    ~~~~~~~~~~~~~~~~~~~~~~~^^
  File "your code", line 27, in test_strangers_stay_out
    assert open_doors == [], f"open to strangers: {open_doors}"
           ^^^^^^^^^^^^^^^^
AssertionError: open to strangers: ['DELETE /alerts/{number}']
```

- Each entry of `app.routes` has a `path`, such as `/alerts/{number}`, and its `methods`, such as `DELETE`. A few special addresses have no methods, for example the WebSockets from the module about live updates. `getattr(route, "methods", [])` gives an empty list for them. Test those by hand.
- `re.sub(r"\{.*?\}", "1", ...)` puts a 1 in place of everything in curly brackets. `/alerts/{number}` becomes `/alerts/1`, an address that can be opened.
- `stranger` has no cookie. With `raise_server_exceptions=False` an endpoint that crashes answers with a 500, and the test goes on.
- Everything that is not in `PUBLIC` has to answer 401. The text behind the comma is shown when the `assert` fails.
- `openapi_url=None` switches off `/docs`. Without it the test would find that page too, and it would be right.

Only 401 counts, not 404 and not 422. A stranger who gets a 422 tells you that the server looked at the data first and asked for the person later. That happens when the check stands inside the function instead of in `Depends`.

`PUBLIC` is your decision in writing. Whoever wants to open an address has to add it to this list, and everybody who reads the change will see it.

# Practice

## Accepted or sent back
easy | 4 | Pydantic, Field, Literal
kind: match
part: What may come in
labels: accepted | 422

This is the form for a new alert. Which of these bodies does the server accept?

```py
class NewAlert(BaseModel):
    model_config = ConfigDict(extra="forbid")
    symbol: str = Field(max_length=10)
    direction: Literal["above", "below"]
    price: float = Field(gt=0)
    note: str = Field(default="", max_length=200)
```

```pairs
`{"symbol": "AAPL", "direction": "above", "price": 200}` => accepted | The note has a default, so it may be missing.
`{"symbol": "AAPL", "direction": "over", "price": 200}` => 422 | `over` is not one of the two words.
`{"symbol": "AAPL", "price": 200}` => 422 | `direction` has no default, so it must be there.
`{"symbol": "GLD", "direction": "below", "price": 0}` => 422 | `gt=0` means greater than 0. Zero itself is not allowed.
`{"symbol": "GLD", "direction": "below", "price": 0.5}` => accepted | A small price is still greater than 0.
`{"symbol": "AAPL", "direction": "above", "price": 200, "user_id": 3}` => 422 | `user_id` is not in the form, and `extra="forbid"` turns that into an error.
```

### Question
Go through the form line by line for each body. Is every field there that has no default? Does each value follow its rule? Is there anything too much?

### Logic
1. A field without a default must be there.
2. `Literal` allows only the words in the list.
3. `gt=0` does not include the 0.
4. With `extra="forbid"` there may be no other field.

### Code
The 422 also says which field is wrong and why. Show this text next to the field on your page, and people can fix it themselves.

## A strict form for subscriptions
medium | 10 | Pydantic, validator
part: What may come in

Ben wants to get the signals of one rule for one symbol. The form accepts almost everything at the moment. Give it these rules:

- `rule_name` is `breakout`, `volume` or `gap`.
- `symbol` has at most 10 characters. It is stored without spaces around it, in capitals.
- `per_day` says how many messages he wants at most. It is between 1 and 100, both included. Without it, it is 10.
- Any other field is an error.

```py given
from typing import Literal
from fastapi import FastAPI
from pydantic import BaseModel, ConfigDict, Field, field_validator
app = FastAPI()
```
```py starter
class NewSubscription(BaseModel):
    rule_name: str
    symbol: str
    per_day: int = 10

@app.post("/subscriptions")
def subscribe(new: NewSubscription):
    return new
```
```py tests
from fastapi.testclient import TestClient
def send(**fields): answer = TestClient(app).post("/subscriptions", json=fields); return answer.json() if answer.status_code == 200 else answer.status_code
send(rule_name="gap", symbol="NVDA") == {"rule_name": "gap", "symbol": "NVDA", "per_day": 10}
send(rule_name="volume", symbol=" aapl ", per_day=1) == {"rule_name": "volume", "symbol": "AAPL", "per_day": 1}
send(rule_name="moon", symbol="NVDA") == 422
send(rule_name="gap", symbol="NVDA", per_day=100) == {"rule_name": "gap", "symbol": "NVDA", "per_day": 100}
send(rule_name="gap", symbol="NVDA", per_day=101) == 422
send(rule_name="gap", symbol="NVDA", per_day=0) == 422
send(rule_name="gap", symbol="ABCDEFGHIJK") == 422
send(rule_name="gap", symbol="NVDA", user_id=3) == 422
```

### Question
Four rules, and each has its own tool: a list of allowed words, a limit for a text, two limits for a number, and a function that cleans a value. Which one goes where?

### Logic
1. A list of allowed words is a `Literal[...]`.
2. The length of the text goes into `Field(max_length=10)`.
3. "Between 1 and 100, both included" is `ge=1` and `le=100`. The default goes into the same `Field`.
4. The capitals need a function with `@field_validator("symbol")` and `@classmethod`. It returns the cleaned text.
5. The line `model_config = ConfigDict(extra="forbid")` refuses everything else.

### Code
```py
class NewSubscription(BaseModel):
    model_config = ConfigDict(extra="forbid")
    rule_name: Literal["breakout", "volume", "gap"]
    symbol: str = Field(max_length=10)
    per_day: int = Field(default=10, ge=1, le=100)

    @field_validator("symbol")
    @classmethod
    def clean(cls, value):
        return value.strip().upper()

@app.post("/subscriptions")
def subscribe(new: NewSubscription):
    return new
```
The upper limit looks like a detail. Without it one person can order a million messages a day, and your server has to send them.

## The alert that never fires
easy | 6 | validator, bug
kind: bug
part: What may come in

Ben typed `aapl` and the price 200. The price of AAPL is 201.50, and nothing happens. There is a validator that should turn the symbol into capitals. Click the line that is wrong, then fix it.

```py given
from pydantic import BaseModel, field_validator
PRICES = {"AAPL": 201.5, "MSFT": 418.0}
def fires(alert): return PRICES.get(alert.symbol, 0) > alert.price
```
```py buggy
class NewAlert(BaseModel):
    symbol: str
    price: float

    @field_validator("symbol")
    @classmethod
    def clean(cls, value):
        value.strip().upper()  #!bug
        return value
```
```py tests
NewAlert(symbol="aapl", price=200).symbol == "AAPL"
NewAlert(symbol=" msft ", price=400).symbol == "MSFT"
fires(NewAlert(symbol="aapl", price=200)) == True
fires(NewAlert(symbol="AAPL", price=300)) == False
```

### Question
`value.strip().upper()` works out the text `AAPL`. Where does this result go?

### Logic
1. A text in Python never changes. `.upper()` makes a new text.
2. The line throws the new text away.
3. `return value` gives back the old one.
4. Store the result in `value`, or return it directly.

### Code
```py
class NewAlert(BaseModel):
    symbol: str
    price: float

    @field_validator("symbol")
    @classmethod
    def clean(cls, value):
        return value.strip().upper()
```
There was no error anywhere. The alert was saved, it looked right in the list, and it waited for a symbol that does not exist. Mistakes like this are found by a test that types `aapl`, never by one that types `AAPL`.

## The form inside the form
medium | 8 | response model, leak, bug
kind: bug
part: What may go out

Both endpoints have a model for their answer, so the team feels safe. Then somebody finds the password hash of Ben in the answer of `/shared-lists`. Click the line that is wrong, then fix it.

```py given
from fastapi import FastAPI
from pydantic import BaseModel
BEN = {"id": 2, "name": "Ben", "email": "ben@desk.example", "password_hash": "$argon2id$v=19$YmU"}
class StoredUser(BaseModel):
    id: int
    name: str
    email: str
    password_hash: str
app = FastAPI()
```
```py buggy
class Person(BaseModel):
    id: int
    name: str

class SharedList(BaseModel):
    title: str
    symbols: list[str]
    owner: StoredUser  #!bug

@app.get("/shared-lists")
def shared_lists() -> list[SharedList]:
    return [{"title": "tech", "symbols": ["AAPL", "NVDA"], "owner": BEN}]

@app.get("/people/2")
def person() -> Person:
    return BEN
```
```py tests
from fastapi.testclient import TestClient
browser = TestClient(app)
("argon2" in browser.get("/shared-lists").text) == False
browser.get("/shared-lists").json()[0]["owner"] == {"id": 2, "name": "Ben"}
browser.get("/shared-lists").json()[0]["title"] == "tech"
browser.get("/shared-lists").json()[0]["symbols"] == ["AAPL", "NVDA"]
browser.get("/people/2").json() == {"id": 2, "name": "Ben"}
```

### Question
The answer of `/shared-lists` follows its model exactly. So which model lets the hash through?

### Logic
1. `SharedList` has three fields. Two of them are harmless.
2. The third one is a form of its own, `StoredUser`. It is the form of the database, with every column.
3. FastAPI keeps all fields of that form, so the hash goes out.
4. There is already a form that is made for others to see.

### Code
```py
class Person(BaseModel):
    id: int
    name: str

class SharedList(BaseModel):
    title: str
    symbols: list[str]
    owner: Person

@app.get("/shared-lists")
def shared_lists() -> list[SharedList]:
    return [{"title": "tech", "symbols": ["AAPL", "NVDA"], "owner": BEN}]

@app.get("/people/2")
def person() -> Person:
    return BEN
```
A model only protects if you know what is in it. Keep the models for the database and the models for answers apart, best in two files, and never use one of the first kind in an answer.

## One form for each reader
medium | 9 | response model, public, admin
part: What may go out

At the moment both addresses send everything, also the password hash. Write two models and use them:

- `/people` is for everybody who is signed in. It gives the `id` and the `name`.
- `/admin/people` is for the admin. It gives `id`, `name`, `email` and `is_active`.

```py given
from typing import Annotated
from fastapi import Cookie, Depends, FastAPI, HTTPException
from pydantic import BaseModel
USERS = {1: {"id": 1, "name": "Mia", "email": "mia@desk.example", "is_active": True, "role": "admin", "password_hash": "$argon2id$v=19$aGk"}, 2: {"id": 2, "name": "Ben", "email": "ben@desk.example", "is_active": True, "role": "user", "password_hash": "$argon2id$v=19$YmU"}, 4: {"id": 4, "name": "Noor", "email": "noor@desk.example", "is_active": False, "role": "user", "password_hash": "$argon2id$v=19$bm8"}}
def current_user(session: Annotated[str | None, Cookie()] = None):
    if session not in ["1", "2"]: raise HTTPException(401, "Please sign in")
    return USERS[int(session)]
User = Annotated[dict, Depends(current_user)]
def admin_only(user: User):
    if user["role"] != "admin": raise HTTPException(403, "Admins only")
    return user
Admin = Annotated[dict, Depends(admin_only)]
app = FastAPI()
```
```py starter
@app.get("/people")
def people(user: User):
    return list(USERS.values())

@app.get("/admin/people")
def people_for_admin(admin: Admin):
    return list(USERS.values())
```
```py tests
from fastapi.testclient import TestClient
def ask(user, path): return TestClient(app, cookies={"session": str(user)}).get(path)
ask(2, "/people").json() == [{"id": 1, "name": "Mia"}, {"id": 2, "name": "Ben"}, {"id": 4, "name": "Noor"}]
ask(1, "/admin/people").json()[2] == {"id": 4, "name": "Noor", "email": "noor@desk.example", "is_active": False}
[len(row) for row in ask(1, "/admin/people").json()] == [4, 4, 4]
("argon2" in ask(1, "/people").text, "argon2" in ask(1, "/admin/people").text) == (False, False)
ask(2, "/admin/people").status_code == 403
ask(9, "/people").status_code == 401
```

### Question
Which fields does each group of readers need? And how do you tell FastAPI that the answer is a **list** of such forms?

### Logic
1. One model with `id` and `name`.
2. A second one that takes over the first and adds `email` and `is_active`.
3. Behind the brackets of each endpoint: `-> list[...]` with the right model.
4. The functions themselves do not change. FastAPI leaves out what is not in the model.

### Code
```py
class Person(BaseModel):
    id: int
    name: str

class PersonForAdmin(Person):
    email: str
    is_active: bool

@app.get("/people")
def people(user: User) -> list[Person]:
    return list(USERS.values())

@app.get("/admin/people")
def people_for_admin(admin: Admin) -> list[PersonForAdmin]:
    return list(USERS.values())
```
It would be shorter to build one address that sometimes returns more. Do not do it. With two addresses each answer always has the same fields, and one glance at the model shows who gets what.

## The test with only Ben
easy | 3 | tests, two users
kind: choice
part: Two users in every test

This test passes:

```py
def test_alerts(app):
    ben = client(app, "ben")
    number = ben.post("/alerts?symbol=AAPL").json()["id"]
    assert ben.get(f"/alerts/{number}").status_code == 200
    assert ben.delete(f"/alerts/{number}").status_code == 204
    assert ben.get(f"/alerts/{number}").status_code == 404
```

Which mistake can still be in the site?

```choices
+ Everybody can open the alerts of everybody | In this test there is nobody else who could try it.
- New alerts are not saved | Then the first `assert` would get a 404 and stop.
- Ben cannot open his own alerts | The first `assert` checks exactly this.
- Deleting an alert does nothing | Then the last `assert` would still get a 200.
```

### Question
Imagine each mistake is really there, and go through the test line by line. Which one gets to the end?

### Logic
1. The test creates an alert, reads it, deletes it and looks again. Every step has an `assert`.
2. All of it happens as Ben.
3. What somebody else can see or do is never asked.

### Code
This is the most common gap in tests for a site that used to have one user. The old tests still pass, and that says nothing about the new question: who sees what?

## The check that was replaced
medium | 4 | dependency_overrides, tests
kind: choice
part: Two users in every test

An AI assistant has written forty tests. All of them begin like this:

```py
def fake_user():
    return {"id": 2, "name": "Ben", "role": "user"}

app.dependency_overrides[current_user] = fake_user
```

All forty pass. Then a stranger without a cookie opens the alerts on the real site. Why did no test notice?

```choices
+ The real `current_user` never ran in a test | It was exchanged for `fake_user`. What is replaced is not tested.
- `TestClient` always sends a cookie by itself, so nobody was a stranger | It only sends cookies that you give it or that the site has set.
- Forty tests are not enough | A thousand of this kind would not find it either.
- The line also replaces the check on the real site | It is only set in the program that runs the tests.
```

### Question
Which function decides on the real site who gets in? And which function did that in the tests?

### Logic
1. On the real site `current_user` reads the cookie and refuses strangers.
2. In the tests `fake_user` runs in its place. It lets everybody in, always as Ben.
3. So a mistake in `current_user` cannot show up in any of the forty tests.

### Code
Sign in for real in the tests: put a session for Ben into the test database and send its id as a cookie. That is one small helper, `client(app, "ben")`, and it is written only once.

## Write the test
hard | 13 | pytest, assert, two users
part: Two users in every test

Now you write the test, and your test is tested. `desk()` builds a site that is right. `desk("...")` builds one with a mistake. You do not need to read how it does that. Finish `test_alerts(make_app)`, so that it gets to its end for the right site and stops with an `AssertionError` for each of the wrong ones. It has to check:

1. A stranger gets a 401 for the list `/alerts`.
2. Asha gets a 404 for Ben's alert.
3. Ben's alert is not in Asha's list.
4. Asha cannot delete it. She gets a 404, **and** afterwards Ben still has it.

```py given
from typing import Annotated
from fastapi import Cookie, Depends, FastAPI, HTTPException
from fastapi.testclient import TestClient
def client(app, name=None): return TestClient(app, cookies={"session": name} if name else {})
def desk(mistake=None):
    # builds a small site for alerts, without a mistake or with the one that is asked for
    def current_user(session: Annotated[str | None, Cookie()] = None):
        if session not in ["ben", "asha"] and mistake != "strangers get in": raise HTTPException(401, "Please sign in")
        return session
    User = Annotated[str, Depends(current_user)]
    app, alerts = FastAPI(), {7: {"id": 7, "owner": "mia", "symbol": "GLD"}}
    def find(number, user, open_to_all):
        if number not in alerts or (alerts[number]["owner"] != user and not open_to_all): raise HTTPException(404, "No such alert")
        return alerts[number]
    @app.post("/alerts")
    def create(symbol: str, user: User): number = max(alerts) + 1; alerts[number] = {"id": number, "owner": user, "symbol": symbol}; return alerts[number]
    @app.get("/alerts")
    def all_of_them(user: User): return [a for a in alerts.values() if a["owner"] == user or mistake == "the list shows everything"]
    @app.get("/alerts/{number}")
    def read(number: int, user: User): return find(number, user, mistake == "everybody can read it")
    @app.delete("/alerts/{number}")
    def remove(number: int, user: User):
        if mistake == "says 404 but deletes": owner = alerts.pop(number, {}).get("owner"); return find(number, user, False) if owner != user else "deleted"
        find(number, user, mistake == "everybody can delete it"); del alerts[number]; return "deleted"
    return app
```
```py starter
def test_alerts(make_app):
    app = make_app()
    ben, asha, stranger = client(app, "ben"), client(app, "asha"), client(app)
    number = ben.post("/alerts?symbol=AAPL").json()["id"]
    assert ben.get(f"/alerts/{number}").status_code == 200
```
```py tests
def verdict(mistake):
    try: test_alerts(lambda: desk(mistake)); return "accepted"
    except Exception: return "refused"
test_alerts(desk) == None  # the right site must get through
verdict("strangers get in") == "refused"
verdict("everybody can read it") == "refused"
verdict("the list shows everything") == "refused"
verdict("everybody can delete it") == "refused"
verdict("says 404 but deletes") == "refused"
```

### Question
Each of the four rules becomes one or two lines that begin with `assert`. Who asks, which address, and which answer must come?

### Logic
1. `stranger.get("/alerts")` must have the `status_code` 401.
2. `asha.get(f"/alerts/{number}")` must have 404.
3. `asha.get("/alerts").json()` is a list. In this site Asha has no alerts, so it must be empty.
4. `asha.delete(...)` must have 404. After that, read the alert once more as Ben. It must still be there.

### Code
```py
def test_alerts(make_app):
    app = make_app()
    ben, asha, stranger = client(app, "ben"), client(app, "asha"), client(app)
    number = ben.post("/alerts?symbol=AAPL").json()["id"]
    assert ben.get(f"/alerts/{number}").status_code == 200
    assert stranger.get("/alerts").status_code == 401
    assert asha.get(f"/alerts/{number}").status_code == 404
    assert asha.get("/alerts").json() == []
    assert asha.delete(f"/alerts/{number}").status_code == 404
    assert ben.get(f"/alerts/{number}").status_code == 200
```
The last line finds the meanest mistake: a site that says "no such alert" and deletes it anyway. A status code is only what the site says. Look at the data to see what it did.

## The quick way to green
easy | 3 | tests, public list
kind: choice
part: A test over all addresses

The test over all addresses fails: `open to strangers: ['GET /reports']`. The endpoint is new and shows the sales of the month. An AI assistant offers to add `"GET /reports"` to the list `PUBLIC`, and then all tests pass. What do you do?

```choices
+ Give `/reports` a check, and leave the list as it is | The test has found a real hole. The list is only for addresses that strangers are meant to see.
- Accept it, all tests pass now | The test is quiet, and the sales are still open to the world.
- Delete the test, because it stops you from working | Then the next hole is not found either.
- Call the address `/reports-x7k2`, so that nobody finds it | Addresses get into links, mails and log files. A secret address is no check.
```

### Question
What does an entry in `PUBLIC` mean, in words? Is it true for the sales of the month?

### Logic
1. An entry in the list says: everybody in the world may open this.
2. For a report with sales that is wrong.
3. So the code has to change, not the test.

### Code
"Make the tests pass" is a dangerous task for an assistant, because changing the test is often the shortest way. When a test and the code change together, read the change in the test first.

## The second wall
medium | 10 | routes, admin, tests
part: A test over all addresses

The test from the lesson keeps strangers out. Now do the same for the admin area. Write `admin_doors(app, ben)`. It goes through all addresses of the app that begin with `/admin` and returns a sorted list of those that do **not** answer 403 to Ben. `ben` is a browser in which a normal user is signed in. An entry looks like `GET /admin/users`.

```py given
import re
from fastapi import FastAPI, HTTPException
from fastapi.testclient import TestClient
```
```py starter
def admin_doors(app, ben):
    found = []
    for route in app.routes:
        address = re.sub(r"\{.*?\}", "1", route.path)
        for method in getattr(route, "methods", []):
            name = f"{method} {route.path}"
            ...
    return sorted(found)
```
```py tests
def endpoint(code):
    def run():
        if code != 200: raise HTTPException(code)
    return run
def doors(site):
    app = FastAPI(openapi_url=None)
    for name, code in site.items(): app.add_api_route(name.split(" ")[1], endpoint(code), methods=[name.split(" ")[0]])
    return admin_doors(app, TestClient(app, raise_server_exceptions=False))
doors({"GET /admin/users": 403, "POST /admin/users": 403}) == []
doors({"GET /admin/users": 200, "GET /admin/log": 403}) == ["GET /admin/users"]
doors({"GET /admin/users/{user_id}": 403, "DELETE /admin/users/{user_id}": 200}) == ["DELETE /admin/users/{user_id}"]
doors({"GET /admin/users/{user_id}": 404, "PUT /admin/users/{user_id}": 422}) == ["GET /admin/users/{user_id}", "PUT /admin/users/{user_id}"]
doors({"GET /alerts": 200, "GET /prices": 200, "GET /admin": 403}) == []
doors({"GET /alerts": 200, "POST /admin/users": 200, "GET /admin": 200}) == ["GET /admin", "POST /admin/users"]
```

### Question
Two questions for each entry: does it belong to the admin area, and what does Ben get there? Only if the first answer is yes and the second is not 403, it goes into the list.

### Logic
1. `route.path.startswith("/admin")` tells you whether it belongs to the admin area.
2. `ben.request(method, address).status_code` is what Ben gets.
3. If it is not 403, append `name`, the form with the curly brackets.
4. A 404 or a 422 is a finding too. It means that the server worked with the data before it looked at the role.

### Code
```py
def admin_doors(app, ben):
    found = []
    for route in app.routes:
        address = re.sub(r"\{.*?\}", "1", route.path)
        for method in getattr(route, "methods", []):
            name = f"{method} {route.path}"
            if route.path.startswith("/admin") and ben.request(method, address).status_code != 403:
                found.append(name)
    return sorted(found)
```
Two short tests now watch the whole site: one as a stranger, one as Ben. For the admin group there is not even a public list, because no address in it is meant for him.
