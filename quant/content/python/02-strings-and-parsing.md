---
title: Strings and parsing
about: Take apart quote lines, FIX messages and option symbols
minutes: 30
---
Market data and order messages arrive as text. Somebody has to turn that text into numbers without letting a bad line through, and in your first year that somebody is you.

## Cutting text

A string is a row of characters with positions that start at 0. Negative positions count from the end. A slice `s[a:b]` includes `a` and stops before `b`.

```py run
code = "ESZ26"            # E-mini S&P 500, December 2026
print(code[0], code[-1])
print(code[:2], code[2], code[3:])
print(len(code), code[::-1])
```
```out
E 6
ES Z 26
5 62ZSE
```

Strings cannot be changed in place. Every method returns a new string, so `s.strip()` on a line of its own does nothing useful. Write `s = s.strip()`.

## Splitting and joining

```py run
line = "  AAPL, 190.25 ,100\n"
parts = [p.strip() for p in line.split(",")]
print(parts)

symbol, price, qty = parts[0], float(parts[1]), int(parts[2])
print(symbol, price * qty)

print("|".join(["35=D", "55=AAPL", "54=1"]))
```
```out
['AAPL', '190.25', '100']
AAPL 19025.0
35=D|55=AAPL|54=1
```

`strip()` removes spaces and line ends from both sides. `split(",")` cuts at every comma. `join` goes the other way and is much faster than adding strings in a loop.

`partition` cuts once and always returns three pieces, which makes it the safer choice for `key=value` text:

```py run
key, _, value = "58=price=190.25 ok".partition("=")
print(key, "->", value)
```
```out
58 -> price=190.25 ok
```

## FIX, the language of orders

Most brokers and exchanges speak FIX. A message is a list of `tag=value` fields with an invisible separator between them (byte 1, called SOH). People write it as `|` when they show it.

| Tag | Meaning | Example |
|---|---|---|
| 35 | message type | `D` is a new order, `8` an execution report |
| 55 | symbol | `AAPL` |
| 54 | side | `1` is buy, `2` is sell |
| 38 | quantity | `100` |
| 44 | price | `190.25` |
| 10 | checksum | three digits, always last |

```py run
raw = "8=FIX.4.4\x0135=D\x0155=AAPL\x0154=1\x0138=100\x0144=190.25\x0110=128\x01"
fields = dict(f.split("=", 1) for f in raw.split("\x01") if f)
print(fields["55"], int(fields["38"]), float(fields["44"]))
```
```out
AAPL 100 190.25
```

The `1` in `split("=", 1)` cuts at the first `=` only. Free text in tag 58 may hold more of them. The `if f` drops the empty piece after the last separator.

## Dates and times

Use ISO format, `2026-01-05T09:30:00`, wherever you have a choice. It sorts correctly as text and nobody confuses day and month.

```py run
from datetime import datetime, timedelta

t = datetime.fromisoformat("2026-01-05T09:30:00.250")
print(t.time(), t + timedelta(minutes=5))
print(datetime.strptime("20260105-14:30:00", "%Y%m%d-%H:%M:%S"))
print(t.strftime("%d %b %Y"))
```
```out
09:30:00.250000 2026-01-05 09:35:00.250000
2026-01-05 14:30:00
05 Jan 2026
```

## Patterns

A regular expression describes the shape of a text. Use one when the shape is fixed and simple methods get messy. `\d` is a digit, `{6}` means six of them, `+` means one or more, and `(?P<name>…)` gives a piece a name.

```py run
import re

shape = re.compile(r"(?P<root>[A-Z]{1,3})(?P<month>[FGHJKMNQUVXZ])(?P<year>\d{1,2})")
for text in ["ESZ26", "CLF7", "hello"]:
    m = shape.fullmatch(text)
    print(text, m.groupdict() if m else "not a futures code")
```
```out
ESZ26 {'root': 'ES', 'month': 'Z', 'year': '26'}
CLF7 {'root': 'CL', 'month': 'F', 'year': '7'}
hello not a futures code
```

`fullmatch` demands that the whole text fits. `match` is happy with a good start, which is how `ESZ26garbage` gets into a database.

## Text and bytes

A network connection gives you `bytes`, not `str`. `decode` turns bytes into text and `encode` goes back. A `bytes` object is a row of numbers from 0 to 255, which is what a checksum adds up.

```py run
data = b"35=D"
print(data[0], sum(data), data.decode("ascii"))
```
```out
51 233 35=D
```

## Fail loudly

A parser has two honest answers: the parsed value, or an error that says which input was bad. Returning 0 or an empty string for a line you could not read turns a parsing problem into a trading problem.

```py run fails
def parse_qty(text):
    try:
        qty = int(text)
    except ValueError:
        raise ValueError(f"quantity is not a whole number: {text!r}") from None
    if qty <= 0:
        raise ValueError(f"quantity must be positive: {qty}")
    return qty

print(parse_qty("100"))
print(parse_qty("1OO"))
```
```out
100
Traceback (most recent call last):
  File "your code", line 11, in <module>
    print(parse_qty("1OO"))
          ~~~~~~~~~^^^^^^^
  File "your code", line 5, in parse_qty
    raise ValueError(f"quantity is not a whole number: {text!r}") from None
ValueError: quantity is not a whole number: '1OO'
```

The second text has two letters O in it. The `!r` in the message prints the quotes, so stray spaces and look-alike letters become visible.

# Practice

## Read a FIX message
easy | 7 | FIX, dict

Write `parse_fix(msg)` that turns a message with `|` as separator into a dictionary from tag (an `int`) to value (a `str`). A value may contain `=`.

```py starter
def parse_fix(msg):
    ...
```
```py tests
parse_fix("35=D|55=AAPL|54=1|38=100|") == {35: "D", 55: "AAPL", 54: "1", 38: "100"}
parse_fix("35=8|58=limit=190|") == {35: "8", 58: "limit=190"}  # only the first = separates
parse_fix("35=0") == {35: "0"}  # no separator at the end
parse_fix("") == {}
```

### Question
Each piece between two bars is `tag=value`. The tag becomes a whole number and the key of the dictionary. The value stays text.

### Logic
1. Cut the message at every `|`.
2. Skip empty pieces. There is one after the last bar.
3. Cut each piece at the **first** `=`.
4. Turn the left side into an `int` and store the right side under it.

### Code
```py
def parse_fix(msg):
    fields = {}
    for part in msg.split("|"):
        if not part:
            continue
        tag, _, value = part.partition("=")
        fields[int(tag)] = value
    return fields
```
Real FIX also has repeating groups, where the same tag shows up several times. A plain dictionary keeps only the last one, so libraries hold a list of pairs instead.

## What the slices print
easy | 4 | slicing, reading code
kind: trace

Type exactly what this prints.

```py trace
s = "AAPL US 190C"
print(s[:4])
print(s[-4:-1])
print(s[5:7].lower() + s[-1])
print(s[20:] == "")
```
```out
AAPL
190
usC
True
```

### Question
Count positions from 0. The spaces count as characters too.

### Logic
The text has 12 characters. `s[-4:-1]` starts four from the end and stops before the last one. A slice outside the string gives an empty string and no error, while a single position such as `s[20]` would raise one.

### Code
- `s[:4]` is `AAPL`.
- `s[-4:-1]` is `190`, because the `C` is left out.
- `s[5:7]` is `US`, in small letters `us`, plus the last character `C`: `usC`.
- `s[20:]` is empty, so the comparison is `True`.

## Clean a quote line
medium | 10 | parsing, errors

A vendor sends lines such as `" aapl , 190.25 , 100 "`. Write `parse_quote(line)` that returns `(symbol, price, qty)` with the symbol in capitals. Raise `ValueError` when there are not exactly three fields, when the symbol is empty, when a number cannot be read, or when price or quantity is not above zero.

```py starter
def parse_quote(line):
    ...
```
```py tests
parse_quote(" aapl , 190.25 , 100 ") == ("AAPL", 190.25, 100)
parse_quote("MSFT,412,5\n") == ("MSFT", 412.0, 5)
raises(ValueError, lambda: parse_quote("AAPL,190.25"))  # a field is missing
raises(ValueError, lambda: parse_quote(" ,190.25,100"))  # no symbol
raises(ValueError, lambda: parse_quote("AAPL,abc,100"))
raises(ValueError, lambda: parse_quote("AAPL,190.25,0"))
raises(ValueError, lambda: parse_quote("AAPL,nan,100"))  # float("nan") is legal Python
```

### Question
Good lines come back as three clean values. Every other line must raise `ValueError`, never return half a result.

Look at the last check. `float("nan")` works in Python and gives "not a number", which slips through a test such as `if price <= 0`.

### Logic
1. Split at commas and strip each piece.
2. Check that there are three pieces before you unpack them.
3. Convert. `float` and `int` already raise `ValueError` for bad text.
4. Test for what you **want** and reject the rest: `if not price > 0`. Comparisons with `nan` are always false, so this form catches it. `if price <= 0` does not.

### Code
```py
def parse_quote(line):
    parts = [p.strip() for p in line.split(",")]
    if len(parts) != 3:
        raise ValueError(f"expected 3 fields, got {len(parts)}: {line!r}")
    symbol, price, qty = parts[0].upper(), float(parts[1]), int(parts[2])
    if not symbol or not price > 0 or not qty > 0:
        raise ValueError(f"bad quote: {line!r}")
    return symbol, price, qty
```
Infinity still gets through, because it is above zero. For live prices add `math.isfinite(price)` and a check against the last good price.

## The comma inside the quotes
medium | 9 | CSV, debugging
kind: bug

This loads the notional column from a CSV export. It breaks on rows where the number is written with a thousands separator inside quotes, such as `AAPL,"19,025.00"`. Click the line that is wrong, then fix the function.

```py buggy
def notionals(text):
    out = {}
    for line in text.strip().splitlines()[1:]:
        symbol, value = line.split(",")  #!bug
        out[symbol] = float(value)
    return out
```
```py tests
notionals("symbol,notional\nAAPL,500.5\nMSFT,20\n") == {"AAPL": 500.5, "MSFT": 20.0}
notionals('symbol,notional\nAAPL,"19,025.00"\nMSFT,20\n') == {"AAPL": 19025.0, "MSFT": 20.0}
notionals("symbol,notional\n") == {}
```

### Question
In CSV a value that contains a comma is wrapped in double quotes. The comma inside the quotes belongs to the value and does not separate columns.

### Logic
`split(",")` knows nothing about quotes and cuts this row into three pieces. Writing your own quote handling is a trap, because quotes can be escaped and values can span lines. Python ships a CSV reader that knows the rules. After reading, take the thousands separators out of the number.

### Code
```py
import csv
import io

def notionals(text):
    rows = csv.reader(io.StringIO(text))
    next(rows)
    return {symbol: float(value.replace(",", "")) for symbol, value in rows}
```
With files, open them with `newline=""` and pass the file to `csv.reader` directly.

## Take an option symbol apart
medium | 12 | slicing, dates

US listed options have 21-character names: six for the root padded with spaces, six for the expiry as `YYMMDD`, one for `C` or `P`, and eight for the strike times 1000. Write `parse_option(name)` that returns `(root, expiry, kind, strike)` with `expiry` as `"2026-01-16"` and `strike` as a float.

```py starter
def parse_option(name):
    ...
```
```py tests
parse_option("AAPL  260116C00190000") == ("AAPL", "2026-01-16", "C", 190.0)
parse_option("SPXW  261231P05012500") == ("SPXW", "2026-12-31", "P", 5012.5)
parse_option("F     270115C00012370") == ("F", "2027-01-15", "C", 12.37)
raises(ValueError, lambda: parse_option("AAPL260116C00190000"))  # the padding is missing
raises(ValueError, lambda: parse_option("AAPL  260230C00190000"))  # 30 February
```

### Question
`AAPL  260116C00190000` is the AAPL call that expires on 16 January 2026 with a strike of 190.000. Every part has a fixed width, so positions are all you need.

### Logic
1. If the length is not 21, raise an error. Slices never complain by themselves.
2. Characters 0 to 5 are the root, 6 to 11 the date, 12 the kind, 13 to 20 the strike.
3. Let `strptime` read the date. It also rejects dates that do not exist.
4. Reject any kind other than `C` and `P`.
5. The strike is a whole number of thousandths, so divide by 1000.

### Code
```py
from datetime import datetime

def parse_option(name):
    if len(name) != 21:
        raise ValueError(f"expected 21 characters, got {len(name)}: {name!r}")
    expiry = datetime.strptime(name[6:12], "%y%m%d").strftime("%Y-%m-%d")
    kind = name[12]
    if kind not in "CP":
        raise ValueError(f"unknown option type {kind!r}")
    return name[:6].rstrip(), expiry, kind, int(name[13:]) / 1000
```
For fixed-width formats, check the length first. A name that is one character short would shift every field and still look plausible.

## The FIX checksum
hard | 14 | bytes, FIX, interview

The last field of a FIX message is `10=NNN`. The number is the sum of all bytes before that field, separators included, modulo 256, written with three digits. The separator is byte 1. Write `checksum_ok(msg)` for a message given as `bytes`. A message without a proper checksum field is not valid.

```py starter
def checksum_ok(msg: bytes) -> bool:
    ...
```
```py tests
checksum_ok(b"8=FIX.4.2\x019=5\x0135=0\x0110=161\x01") == True
checksum_ok(b"8=FIX.4.2\x019=5\x0135=1\x0110=161\x01") == False  # one byte changed
checksum_ok(b"34=12\x0110=008\x01") == True  # leading zeros
checksum_ok(b"34=12\x0110=8\x01") == False  # three digits are required
checksum_ok(b"35=0\x01") == False
checksum_ok(b"") == False
```

### Question
Everything up to and including the separator in front of `10=` is added up byte by byte. Divide by 256 and keep the remainder. The message is fine when the three digits after `10=` show that same number.

### Logic
1. The checksum field has a fixed length: `10=`, three digits, one separator. That is seven bytes at the end.
2. Cut the message into the body and those seven bytes.
3. Build the text the last seven bytes **should** be from the sum of the body, and compare.

Building the expected field and comparing it whole is easier than parsing the given one. It covers missing fields, missing digits and a missing separator in one go.

### Code
```py
def checksum_ok(msg: bytes) -> bool:
    body, tail = msg[:-7], msg[-7:]
    return bool(body) and body.endswith(b"\x01") and tail == b"10=%03d\x01" % (sum(body) % 256)
```
Iterating over `bytes` gives numbers, so `sum(body)` needs no conversion. The idea "build what it should be and compare" works for most format checks.
