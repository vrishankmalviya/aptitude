---
title: Models that let nothing wrong in
about: Limits, money, times, fixed choices and your own rules, checked before your code runs
minutes: 30
---

A backend trusts nobody. Whatever arrives, from a page, a partner or your own script, is checked at the door. FastAPI leaves this to **Pydantic**: you describe what correct data looks like, and wrong data never reaches your function. A good description replaces a hundred lines of `if`. In this module you describe orders so precisely that nonsense cannot get in.

| Word | In plain words |
|---|---|
| model | a class that describes which fields data has and what they may contain |
| validate | check data against such a description |
| `Decimal` | a number that counts in tens like you do, without rounding errors |
| enum | a type with a fixed list of allowed values |
| time zone offset | how far a local clock is away from UTC, such as `+02:00` |

## Limits for each field

The type alone is not enough. `quantity: int` lets minus five through. `Field` adds limits:

```py run
from typing import Annotated
from pydantic import BaseModel, Field, ValidationError

class Order(BaseModel):
    symbol: Annotated[str, Field(pattern=r"^[A-Z]{1,5}$")]
    quantity: Annotated[int, Field(gt=0, le=100_000)]
    note: Annotated[str, Field(max_length=20)] = ""

print(Order(symbol="AAPL", quantity=100))
try:
    Order(symbol="apple", quantity=0, note="as fast as you possibly can")
except ValidationError as error:
    for problem in error.errors():
        print(problem["loc"], "|", problem["msg"], "|", problem["input"])
```
```out
symbol='AAPL' quantity=100 note=''
('symbol',) | String should match pattern '^[A-Z]{1,5}$' | apple
('quantity',) | Input should be greater than 0 | 0
('note',) | String should have at most 20 characters | as fast as you possibly can
```

- `Annotated[int, Field(gt=0, le=100_000)]` reads as "an `int`, and it has these limits": greater than 0, less than or equal to 100,000.
- `pattern` is a regular expression: from start `^` to end `$` one to five capital letters.
- `= ""` behind the type makes the field optional, with this value if it is missing.
- Pydantic collects **all** problems and does not stop at the first one. So the page can mark every wrong field at once.

A limit you use often gets a name of its own:

```py given
from datetime import datetime, timezone
from decimal import Decimal
from enum import Enum
from typing import Annotated, Literal
from pydantic import AwareDatetime, BaseModel, ConfigDict, Field, ValidationError, field_validator, model_validator

Symbol = Annotated[str, Field(pattern=r"^[A-Z]{1,5}$")]
Quantity = Annotated[int, Field(gt=0, le=100_000)]

def try_it(model, **data):
    try:
        print("ok   ", repr(model(**data)))
    except ValidationError as error:
        for p in error.errors():
            print("wrong", ".".join(map(str, p["loc"])) or "(whole)", "|", p["msg"])
```

`Symbol` and `Quantity` can now stand in every model. `try_it` builds a model from data and prints the result or the problems. All following examples use these lines.

One more thing happens at the door. Pydantic is generous with types: the text `"100"` becomes the number 100. That is useful, because everything in an address is text. In a JSON body it hides mistakes of the sender. And fields that nobody knows are thrown away silently:

```py run
class Loose(BaseModel):
    symbol: Symbol
    quantity: Quantity

class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    symbol: Symbol
    quantity: Quantity

try_it(Loose, symbol="AAPL", quantity="100", limt=195)
try_it(Strict, symbol="AAPL", quantity="100", limt=195)
```
```out
ok    Loose(symbol='AAPL', quantity=100)
wrong quantity | Input should be a valid integer
wrong limt | Extra inputs are not permitted
```

Look at `limt`. The sender wanted a limit and made a typing mistake. The loose model says "ok", and an order without any limit goes to the exchange. `extra="forbid"` turns this into an error that the sender sees at once.

## Money and time

A `float` cannot hold most decimal numbers exactly:

```py run
print(0.1 + 0.2)
print(Decimal("0.1") + Decimal("0.2"))
print(Decimal(0.1))
print(3 * 0.1 == 0.3, 3 * Decimal("0.1") == Decimal("0.3"))
```
```out
0.30000000000000004
0.3
0.1000000000000000055511151231257827021181583404541015625
False True
```

- `Decimal("0.1")` with quotes is exactly one tenth.
- `Decimal(0.1)` without quotes takes over the error that the `float` already has. So never go through a `float` on the way to money.

In a model you can also say how many digits there may be:

```py run
Price = Annotated[Decimal, Field(gt=0, max_digits=12, decimal_places=4)]

class Order(BaseModel):
    symbol: Symbol
    limit: Price

order = Order(symbol="AAPL", limit="195.50")
print(order.limit * 100)
print(order.model_dump_json())
try_it(Order, symbol="AAPL", limit="195.50001")
try_it(Order, symbol="AAPL", limit="-1")
```
```out
19550.00
{"symbol":"AAPL","limit":"195.50"}
wrong limit | Decimal input should have no more than 4 decimal places
wrong limit | Input should be greater than 0
```

In JSON the price becomes the text `"195.50"` and not a number. That is on purpose: JavaScript and many other readers turn every JSON number into a `float`, and the exact value would be lost on the way.

Times have a trap of their own. `2026-03-02T09:30:00` does not say where the clock hangs. Is that 09:30 in New York or in London? Pydantic has a type that insists on the answer:

```py run
class Fill(BaseModel):
    price: Decimal
    at: AwareDatetime

try_it(Fill, price="195.5", at="2026-03-02T09:30:00")
fill = Fill(price="195.5", at="2026-03-02T09:30:00-05:00")
print(fill.at)
print(fill.at.astimezone(timezone.utc))
```
```out
wrong at | Input should have timezone info
2026-03-02 09:30:00-05:00
2026-03-02 14:30:00+00:00
```

- "Aware" means: the time knows its distance from UTC.
- `-05:00` is New York in winter. `astimezone(timezone.utc)` gives the same moment on the clock of UTC.
- Store UTC, and turn it into local time only for the screen.

## Only these values

An order is a buy or a sell, and nothing else. A plain `str` would accept `"BUY"`, `"Buy"`, `"b"` and `"hold"`. An enum has a fixed list:

```py run
class Side(str, Enum):
    buy = "buy"
    sell = "sell"

class Order(BaseModel):
    symbol: Symbol
    side: Side

order = Order(symbol="AAPL", side="buy")
print(order.side is Side.buy, order.side == "buy")
print(order.model_dump(mode="json"))
try_it(Order, symbol="AAPL", side="Buy")
```
```out
True True
{'symbol': 'AAPL', 'side': 'buy'}
wrong side | Input should be 'buy' or 'sell'
```

- `Side.buy` can be compared with `is` and with the text, because the class is also a `str`.
- `mode="json"` gives plain values that JSON knows. Without it the dictionary holds the enum itself.
- The message lists what is allowed, so the sender can help themselves.

For a small list in one place `Literal["buy", "sell"]` is shorter. An enum pays off when your own code uses the values too.

Models can stand inside each other. The problem then says exactly where it is. This basket has several orders, called legs:

```py run
class Leg(BaseModel):
    symbol: Symbol
    side: Literal["buy", "sell"]
    quantity: Quantity

class Basket(BaseModel):
    name: str
    legs: Annotated[list[Leg], Field(min_length=1, max_length=50)]

try_it(Basket, name="pair", legs=[
    {"symbol": "AAPL", "side": "buy", "quantity": 100},
    {"symbol": "MSFT", "side": "sell", "quantity": 0},
])
try_it(Basket, name="empty", legs=[])
```
```out
wrong legs.1.quantity | Input should be greater than 0
wrong legs | List should have at least 1 item after validation, not 0
```

`legs.1.quantity` means: in the list `legs`, the entry with index 1, there the field `quantity`. Counting starts at 0, so it is the second one.

## Your own rules

Some rules cannot be written as a limit. For one field there is `field_validator`. It gets the value and returns the one that should be stored:

```py run
class Order(BaseModel):
    symbol: Symbol
    quantity: Quantity

    @field_validator("symbol", mode="before")
    @classmethod
    def tidy(cls, value):
        return value.strip().upper() if isinstance(value, str) else value

    @field_validator("quantity")
    @classmethod
    def whole_lots(cls, value):
        if value % 10:
            raise ValueError("only whole lots of 10")
        return value

try_it(Order, symbol=" aapl ", quantity=100)
try_it(Order, symbol="AAPL", quantity=105)
```
```out
ok    Order(symbol='AAPL', quantity=100)
wrong quantity | Value error, only whole lots of 10
```

- `mode="before"` runs before Pydantic looks at the value. That is the place for tidying up.
- Without it, your function runs after type and limits were checked. That is the place for rules, because the value is already a correct `int`.
- A `ValueError` becomes a normal problem in the list. In FastAPI it is a 422.
- Never forget `return value`. A validator without it stores `None`.

If a rule needs **two** fields, take `model_validator`. It runs when all fields are there:

```py run
class Kind(str, Enum):
    market = "market"
    limit = "limit"

class Order(BaseModel):
    symbol: Symbol
    kind: Kind
    limit: Decimal | None = None

    @model_validator(mode="after")
    def limit_fits_kind(self):
        if self.kind == Kind.limit and self.limit is None:
            raise ValueError("a limit order needs a limit")
        if self.kind == Kind.market and self.limit is not None:
            raise ValueError("a market order has no limit")
        return self

try_it(Order, symbol="AAPL", kind="limit", limit="195.5")
try_it(Order, symbol="AAPL", kind="limit")
try_it(Order, symbol="AAPL", kind="market", limit="195.5")
```
```out
ok    Order(symbol='AAPL', kind=<Kind.limit: 'limit'>, limit=Decimal('195.5'))
wrong (whole) | Value error, a limit order needs a limit
wrong (whole) | Value error, a market order has no limit
```

Where is the border? A model checks what can be seen in the data itself. "Is there enough money?" and "does this symbol exist?" need the database and the state of this moment. These questions belong into your function, and their answers are 409 or 404.

**In an interview** a common task is "What is wrong with this endpoint?", and the answer is often in the model: a price as `float`, a quantity without limits, a time without a zone, a side as free text. Look at these four first.

# Practice

## Four fields that let everything in
easy | 5 | Pydantic, review
kind: choice
part: Limits for each field

An AI wrote this model for new orders. Which problems are real? Pick every one that is right.

```py
class NewOrder(BaseModel):
    symbol: str
    quantity: int
    note: str = ""
```

```choices
+ A quantity of -100 is accepted | A plain `int` has no lower limit. In a careless system "buy -100" becomes a sale.
+ The symbol may be an empty text | `""` is a `str`. A pattern or a minimum length keeps it out.
+ A misspelled extra field is ignored | Without `extra="forbid"` the sender never finds out about the typing mistake.
- The text `"abc"` is accepted as quantity | It cannot become an `int`, so this is a 422 already.
- An order without `note` is refused | The `= ""` makes the field optional.
```

### Question
For each line: which values does it let through that no order should have?

### Logic
1. A type only says "number" or "text".
2. Everything about how big, how long and which letters has to be written down.
3. Check what a default value does, too.

### Code
Put the limits into named types such as `Symbol` and `Quantity`. Then the next model cannot forget them.

## Limits for a price alert
easy | 7 | Field, Annotated
part: Limits for each field

Complete the model `Alert`:

- `symbol`: one to five capital letters
- `above`: a price greater than 0 and at most 100000
- `note`: at most 50 characters, may be missing, then it is `""`
- unknown fields are an error

```py starter
from typing import Annotated
from pydantic import BaseModel, ConfigDict, Field

class Alert(BaseModel):
    symbol: str
    above: float
    note: str = ""
```

```py tests
from pydantic import ValidationError
def wrong(**data):
    try: Alert(**data)
    except ValidationError as e: return sorted(".".join(map(str, p["loc"])) for p in e.errors())
    return []
wrong(symbol="AAPL", above=200) == []
Alert(symbol="AAPL", above=200).note == ""
wrong(symbol="aapl", above=200) == ["symbol"]
wrong(symbol="AAPL ", above=200) == ["symbol"]
wrong(symbol="", above=0) == ["above", "symbol"]
wrong(symbol="ABCDEF", above=100001) == ["above", "symbol"]
wrong(symbol="A", above=100000, note="x" * 50) == []
wrong(symbol="A", above=1, note="x" * 51) == ["note"]
wrong(symbol="AAPL", above=200, bellow=100) == ["bellow"]
```

### Question
Which words does `Field` have for "greater than", "at most" and "not longer than"?

### Logic
1. `pattern=r"^[A-Z]{1,5}$"` for the symbol. Without `^` and `$` one fitting piece in the middle would be enough.
2. `gt=0, le=100_000` for the price. `gt` leaves the 0 out, `ge` would let it in.
3. `max_length=50` for the note, and the default stays behind it.
4. `model_config = ConfigDict(extra="forbid")` for the unknown fields.

### Code
```py
from typing import Annotated
from pydantic import BaseModel, ConfigDict, Field

class Alert(BaseModel):
    model_config = ConfigDict(extra="forbid")
    symbol: Annotated[str, Field(pattern=r"^[A-Z]{1,5}$")]
    above: Annotated[float, Field(gt=0, le=100_000)]
    note: Annotated[str, Field(max_length=50)] = ""
```

A length limit is also protection. Without it somebody can send a note of 50 megabytes, and your database stores it.

## What is left of the cent
easy | 4 | Decimal, float
kind: trace
part: Money and time

What does this program print?

```py trace
from decimal import Decimal
print(Decimal("1.10") + Decimal("2.20"))
print(1.1 + 2.2 == 3.3)
print(Decimal("1.10") * 3)
```
```out
3.30
False
3.30
```

### Question
Which of the numbers are exact, and does a `Decimal` remember its zeros?

### Logic
1. `Decimal` from a text is exact and keeps the number of digits.
2. `1.1` and `2.2` are `float`, already a tiny bit off, and so is their sum.

### Code
The error of one `float` is far below a cent. Added up over a million fills and compared with `==`, it is the reason why two reports differ and nobody knows why.

## Total of an order
medium | 8 | Decimal, model
part: Money and time

Write the model `Fill` and the function `total`.

- `Fill` has `quantity` (whole number greater than 0), `price` (`Decimal`, greater than 0, at most 4 digits after the point) and `at` (a time that knows its zone).
- `total(fills)` returns the sum of quantity times price as `Decimal`, rounded to two digits. For an empty list it is `Decimal("0.00")`.

```py starter
from decimal import Decimal
from typing import Annotated
from pydantic import AwareDatetime, BaseModel, Field

class Fill(BaseModel):
    quantity: int
    price: float
    at: str

def total(fills):
    return sum(f.quantity * f.price for f in fills)
```

```py tests
from pydantic import ValidationError
AT = "2026-03-02T14:30:00Z"
def wrong(**data):
    try: Fill(**data)
    except ValidationError as e: return sorted(p["loc"][0] for p in e.errors())
    return []
(wrong(quantity=1, price="10.1234", at=AT), wrong(quantity=0, price="10.12345", at=AT)) == ([], ["price", "quantity"])
wrong(quantity=1, price="1", at="2026-03-02T14:30:00") == ["at"]
wrong(quantity=1, price="0", at="yesterday") == ["at", "price"]
total([Fill(quantity=3, price="33.33", at=AT), Fill(quantity=1, price="0.01", at=AT)]) == Decimal("100.00")
str(total([Fill(quantity=3, price="0.1", at=AT)])) == "0.30"
str(total([])) == "0.00"
str(total([Fill(quantity=1, price="2.3456", at=AT)])) == "2.35"
```

### Question
What does `sum` start with, and what happens if you round at the end instead of at each fill?

### Logic
1. `Annotated[Decimal, Field(gt=0, decimal_places=4)]` for the price, `AwareDatetime` for the time.
2. `sum(..., Decimal("0"))` starts with a `Decimal`, so the empty list works too.
3. `.quantize(Decimal("0.01"))` rounds to two digits and keeps the zeros.

### Code
```py
from decimal import Decimal
from typing import Annotated
from pydantic import AwareDatetime, BaseModel, Field

class Fill(BaseModel):
    quantity: Annotated[int, Field(gt=0)]
    price: Annotated[Decimal, Field(gt=0, decimal_places=4)]
    at: AwareDatetime

def total(fills):
    return sum((f.quantity * f.price for f in fills), Decimal("0")).quantize(Decimal("0.01"))
```

`quantize` rounds a half to the even neighbour, so 0.125 becomes 0.12. Ask which rule your bookkeeping uses before you round money anywhere.

## The price that lost its zeros
medium | 5 | Decimal, JSON
kind: choice
part: Money and time

A page shows a price as `195.5` although the database holds `195.5000`. For another price it shows `0.30000000000000004`. The endpoint returns the dictionary `{"price": float(row.price)}`. What is the best repair?

```choices
+ Return a model with the field `price: Decimal` | Pydantic writes it as the text `"195.5000"`. Nothing is rounded on the way, and the page formats it.
- Round in the endpoint to two digits | Prices with four digits exist. And after rounding it is a `float` again.
- Let the page cut off everything after two digits | The wrong value has already travelled. The next program that reads it has the same problem.
- Store the price as a text in the database | Then the database can neither compare nor add prices correctly.
```

### Question
At which point is the exact value lost for the first time?

### Logic
1. The database has the exact value.
2. `float(...)` throws the exactness away.
3. So the repair is to leave out this step, up to the page.

### Code
Be careful with dictionaries that contain a `Decimal`. If an endpoint has no model for its answer, FastAPI turns the `Decimal` into a JSON number. With a model it stays a text.

## Buy or sell
easy | 6 | enum
part: Only these values

Write an enum `Status` with the values `open`, `filled` and `cancelled`, and the model `Order` with `id` (int) and `status`, which is `open` if it is missing. Then write `is_done(order)`: true for `filled` and `cancelled`.

```py starter
from enum import Enum
from pydantic import BaseModel

class Order(BaseModel):
    id: int
    status: str = "open"

def is_done(order):
    return order.status == "done"
```

```py tests
from pydantic import ValidationError
def wrong(**data):
    try: Order(**data)
    except ValidationError as e: return [p["loc"][0] for p in e.errors()]
    return []
(Order(id=7).status, is_done(Order(id=7))) == ("open", False)
Order(id=7, status="filled").status is Status.filled
[is_done(Order(id=7, status=s)) for s in ["open", "filled", "cancelled"]] == [False, True, True]
(wrong(id=7, status="Filled"), wrong(id=7, status="done"), wrong(id=7, status="")) == (["status"], ["status"], ["status"])
Order(id=7, status="cancelled").model_dump(mode="json") == {"id": 7, "status": "cancelled"}
```

### Question
How do you write a class whose values are also ordinary texts?

### Logic
1. `class Status(str, Enum)` with one line per value.
2. In the model the type is `Status`, the default is `Status.open`.
3. `is_done` compares with the two values that are the end.

### Code
```py
from enum import Enum
from pydantic import BaseModel

class Status(str, Enum):
    open = "open"
    filled = "filled"
    cancelled = "cancelled"

class Order(BaseModel):
    id: int
    status: Status = Status.open

def is_done(order):
    return order.status in (Status.filled, Status.cancelled)
```

If somebody writes `Status.canceled` in the code, Python complains at once. The text `"canceled"` would have been wrong without a sound.

## Where is the mistake
easy | 3 | errors, nested models
kind: word
part: Only these values
answer: 2 | two

A partner sends a basket with 40 legs, and your backend answers with a 422 that contains `"loc": ["body", "legs", 2, "side"]`. The partner asks: which index does the wrong leg have in their list, counted the way Python counts?

### Question
What do the four parts of `loc` mean?

### Logic
1. `body`: the mistake is in the body, not in the address.
2. `legs`: in the list with this name.
3. The number is the place in the list, `side` is the field.

### Code
```py
print(["body", "legs", 2, "side"][2])
```

For people it is the third leg. When you write a message for a person, add one.

## The rule that empties the field
medium | 7 | field_validator
kind: bug
part: Your own rules

Symbols should be stored in capital letters. Since this validator was added, every order has the symbol `None`, and no error appears. Find the line and correct it.

```py given
from pydantic import BaseModel, ValidationError, field_validator
```

```py buggy
class Order(BaseModel):
    symbol: str
    quantity: int

    @field_validator("symbol")
    @classmethod
    def capital(cls, value):
        if not value.strip():
            raise ValueError("a symbol is needed")
        value.strip().upper()  #!bug
```

```py tests
Order(symbol="aapl", quantity=1).symbol == "AAPL"
Order(symbol=" msft ", quantity=1).symbol == "MSFT"
def wrong(**data):
    try: Order(**data)
    except ValidationError as e: return [p["msg"] for p in e.errors()]
    return []
wrong(symbol="  ", quantity=1) == ["Value error, a symbol is needed"]
```

### Question
What does a function return if no `return` is reached?

### Logic
1. The last line calculates the right text and throws it away.
2. The function ends without `return`, so it gives `None`.
3. Pydantic stores what the validator returns.

### Code
```py
class Order(BaseModel):
    symbol: str
    quantity: int

    @field_validator("symbol")
    @classmethod
    def capital(cls, value):
        if not value.strip():
            raise ValueError("a symbol is needed")
        return value.strip().upper()
```

This is dangerous because nothing complains: the check of the type is already over when your validator returns `None`. Always test a validator with a good value too, not only with bad ones.

## From and to
medium | 9 | model_validator
part: Your own rules

A report has a period. Write the model `Period` with `start` and `end`, both plain dates (`date`). Rules:

- `end` must not be before `start`. The same day is fine. Message: `end is before start`
- at most 366 days, both ends counted. Message: `at most 366 days`

```py starter
from datetime import date
from pydantic import BaseModel, model_validator

class Period(BaseModel):
    start: date
    end: date
```

```py tests
from pydantic import ValidationError
def wrong(start, end):
    try: Period(start=start, end=end)
    except ValidationError as e: return [p["msg"] for p in e.errors()]
    return []
wrong("2026-03-02", "2026-03-06") == []
wrong("2026-03-02", "2026-03-02") == []
wrong("2026-03-02", "2026-03-01") == ["Value error, end is before start"]
wrong("2024-01-01", "2024-12-31") == []
wrong("2025-01-01", "2026-01-01") == []
wrong("2025-01-01", "2026-01-02") == ["Value error, at most 366 days"]
Period(start="2026-03-02", end="2026-03-06").end == date(2026, 3, 6)
```

### Question
Why does a `field_validator` for `end` not fit here? And how many days lie between two dates if both count?

### Logic
1. The rule needs both fields, so `model_validator(mode="after")`.
2. `self.end < self.start` is the first mistake.
3. `(self.end - self.start).days + 1` counts both ends.
4. Return `self` at the end.

### Code
```py
from datetime import date
from pydantic import BaseModel, model_validator

class Period(BaseModel):
    start: date
    end: date

    @model_validator(mode="after")
    def in_order(self):
        if self.end < self.start:
            raise ValueError("end is before start")
        if (self.end - self.start).days + 1 > 366:
            raise ValueError("at most 366 days")
        return self
```

The second rule protects the database. Without it somebody asks for the report from the year 1 to the year 9999.

## Model or function
medium | 5 | validation, 409
kind: match
part: Your own rules
labels: model | your function

Where does each rule for a new order belong?

```pairs
The quantity is greater than 0 => model | It can be seen in the data alone.
A limit order has a limit => model | Two fields of the same order. No database is needed.
Ben has enough cash for it => your function | This depends on the state of the account at this moment.
The symbol has one to five capital letters => model | A pattern is enough.
The symbol is traded at our desk => your function | Somebody has to look it up, and the answer may change tomorrow.
The market is open => your function | It depends on the clock and the calendar. The same order is right at ten and wrong at midnight.
```

### Question
Can you decide it with nothing but the order in your hand?

### Logic
1. If the data is enough, the model checks it, and the answer is a 422.
2. If you have to look something up, your function does it, and the answer is a 404 or a 409.

### Code
A model that asks the database is hard to test and slow in places where nobody expects it. Keep it free of all contact with the outside.
