---
title: Lists that grow
about: Filter, sort and send a list page by page, also when new rows arrive in the meantime
minutes: 25
---

`GET /fills` works on the first day, with twelve fills. A year later there are two million, and the same endpoint sends all of them. The page freezes, the database is busy, and everybody else waits. Almost every backend gets this problem, and it comes without a warning. In this module you build lists that stay fast: with filters, a safe way to sort, and pages.

| Word | In plain words |
|---|---|
| page | one part of a long list, for example 50 rows |
| offset | how many rows to skip before the page begins |
| cursor | a bookmark: "go on after this row" |
| tie | two rows with the same value in the column you sort by |

## Filters from the address

Filters are parameters behind the `?`. Each one is optional, and those that are there all have to fit:

```py given
from datetime import datetime, timezone
from typing import Annotated, Literal
from fastapi import FastAPI, HTTPException, Query
from fastapi.testclient import TestClient
import sqlite3

def new_db():
    db = sqlite3.connect(":memory:", check_same_thread=False)
    db.row_factory = sqlite3.Row
    db.execute("CREATE TABLE fills (id INTEGER PRIMARY KEY, symbol TEXT, quantity INTEGER, day TEXT)")
    db.executemany("INSERT INTO fills (symbol, quantity, day) VALUES (?, ?, ?)", [
        ("AAPL", 100, "2026-03-02"), ("MSFT", 50, "2026-03-02"), ("AAPL", 20, "2026-03-03"), ("TSLA", 10, "2026-03-03"),
        ("AAPL", 70, "2026-03-04"), ("MSFT", 30, "2026-03-04"), ("NVDA", 90, "2026-03-05"), ("AAPL", 40, "2026-03-05")])
    return db

def rows(cursor):
    return [dict(row) for row in cursor]
```

This is a small database in the memory of Python, with eight fills in it. `rows` turns a result into a list of dictionaries. The examples below all use it.

```py run
app, db = FastAPI(), new_db()

@app.get("/fills")
def fills(symbol: str | None = None, since: str | None = None):
    where, values = [], []
    if symbol is not None:
        where.append("symbol = ?")
        values.append(symbol)
    if since is not None:
        where.append("day >= ?")
        values.append(since)
    sql = "SELECT id, symbol, day FROM fills"
    if where:
        sql += " WHERE " + " AND ".join(where)
    print(sql, values)
    return rows(db.execute(sql, values))

browser = TestClient(app)
print(len(browser.get("/fills").json()))
print(browser.get("/fills?symbol=AAPL&since=2026-03-04").json())
```
```out
SELECT id, symbol, day FROM fills []
8
SELECT id, symbol, day FROM fills WHERE symbol = ? AND day >= ? ['AAPL', '2026-03-04']
[{'id': 5, 'symbol': 'AAPL', 'day': '2026-03-04'}, {'id': 8, 'symbol': 'AAPL', 'day': '2026-03-05'}]
```

- `where` collects the conditions, `values` the values that belong to them. Both grow together.
- The text of the SQL is made only of pieces that **you** have written. What comes from the address goes into `values`, and the database puts it in place of the question marks. So nobody can smuggle SQL into the query.
- Without any filter there is no `WHERE` at all.

Filter in the database and not in Python. `[f for f in all_fills if ...]` would fetch two million rows first, to throw most of them away.

## Sort by what the user picks

A click on the head of a column should sort the list. A question mark can stand for a value, but not for the name of a column. So the name has to get into the text of the SQL, and that is dangerous. The way out: the text from the address is only used to **look up** a name that you have written yourself.

```py run
app, db = FastAPI(), new_db()
COLUMNS = {"day": "day", "quantity": "quantity", "symbol": "symbol"}

@app.get("/fills")
def fills(sort: str = "-day"):
    down = sort.startswith("-")
    column = COLUMNS.get(sort.lstrip("-"))
    if column is None:
        raise HTTPException(422, f"sort must be one of {sorted(COLUMNS)}")
    sql = f"SELECT id, quantity FROM fills ORDER BY {column} {'DESC' if down else 'ASC'}, id"
    return [(r["id"], r["quantity"]) for r in rows(db.execute(sql))]

browser = TestClient(app)
print(browser.get("/fills?sort=quantity").json()[:3])
print(browser.get("/fills?sort=-quantity").json()[:3])
print(browser.get("/fills?sort=quantity;DROP TABLE fills").json())
```
```out
[[4, 10], [3, 20], [6, 30]]
[[1, 100], [7, 90], [5, 70]]
{'detail': "sort must be one of ['day', 'quantity', 'symbol']"}
```

- A minus in front means "the biggest first". Many APIs do it this way: `?sort=-quantity`.
- `COLUMNS.get(...)` gives a name from your own list or nothing.
- `, id` at the end is small and important. Three fills may have the same day. Without a second column the database may give them in any order, and in another order at the next call. With `id` as the last column every row has exactly one place.

## Pages with an offset

The simplest page: skip some rows, then take some.

```py run
app, db = FastAPI(), new_db()

@app.get("/fills")
def fills(limit: Annotated[int, Query(ge=1, le=100)] = 50, offset: Annotated[int, Query(ge=0)] = 0):
    items = rows(db.execute("SELECT id, symbol FROM fills ORDER BY id DESC LIMIT ? OFFSET ?", (limit, offset)))
    total = db.execute("SELECT COUNT(*) FROM fills").fetchone()[0]
    return {"items": items, "total": total}

browser = TestClient(app)
print(browser.get("/fills?limit=3").json())
print(browser.get("/fills?limit=3&offset=6").json())
print(browser.get("/fills?limit=1000000").status_code)
```
```out
{'items': [{'id': 8, 'symbol': 'AAPL'}, {'id': 7, 'symbol': 'NVDA'}, {'id': 6, 'symbol': 'MSFT'}], 'total': 8}
{'items': [{'id': 2, 'symbol': 'MSFT'}, {'id': 1, 'symbol': 'AAPL'}], 'total': 8}
422
```

- `limit` has a default **and** an upper border. The border is the most important part. Without it `?limit=1000000` brings back the problem you wanted to solve.
- The answer is an object with `items` and not a bare list. So there is room for `total` now, and for other things later, without breaking the programs that use it.
- In SQL Server the same reads `ORDER BY id DESC OFFSET 6 ROWS FETCH NEXT 3 ROWS ONLY`.

An offset has two weak points. The first is speed: to skip 100,000 rows the database has to go through 100,000 rows. The second is worse, because nobody sees it. Watch what happens if a new fill arrives between two pages:

```py run
db = new_db()

def page(offset):
    return [r["id"] for r in db.execute("SELECT id FROM fills ORDER BY id DESC LIMIT 3 OFFSET ?", (offset,))]

print("page 1:", page(0))
db.execute("INSERT INTO fills (symbol, quantity, day) VALUES ('AMD', 5, '2026-03-06')")
print("page 2:", page(3))
```
```out
page 1: [8, 7, 6]
page 2: [6, 5, 4]
```

Fill 6 came twice. The new row pushed all others one place down. For a page that people look at this is a small flaw. For a program that adds up all fills the total is wrong. And if a row is deleted in the meantime, another one is missing.

## Pages with a cursor

A bookmark does not care about what happens further up. Instead of "skip 3 rows" the program says "go on after fill 6":

```py run
app, db = FastAPI(), new_db()

@app.get("/fills")
def fills(limit: Annotated[int, Query(ge=1, le=100)] = 3, after: int | None = None):
    sql, values = "SELECT id, symbol FROM fills", []
    if after is not None:
        sql, values = sql + " WHERE id < ?", [after]
    found = rows(db.execute(sql + " ORDER BY id DESC LIMIT ?", [*values, limit + 1]))
    items = found[:limit]
    return {"items": items, "next": items[-1]["id"] if len(found) > limit else None}

browser = TestClient(app)
answer = browser.get("/fills").json()
print([i["id"] for i in answer["items"]], "next:", answer["next"])
db.execute("INSERT INTO fills (symbol, quantity, day) VALUES ('AMD', 5, '2026-03-06')")
while answer["next"]:
    answer = browser.get("/fills", params={"after": answer["next"]}).json()
    print([i["id"] for i in answer["items"]], "next:", answer["next"])
```
```out
[8, 7, 6] next: 6
[5, 4, 3] next: 3
[2, 1] next: None
```

- The list goes from new to old, so "after fill 6" means `id < 6`.
- The query asks for one row more than the page needs. If it comes, there is another page. This saves the count.
- `next` is the bookmark for the next call. `None` means: that was the end.
- With an index on the column the database jumps straight to the bookmark. Page 30,000 is as fast as page 1.

If you sort by something that has ties, such as the day, the bookmark needs both columns. "After" then means: an earlier day, or the same day and a smaller id.

```py run
db = new_db()

def page(after=None, limit=3):
    sql, values = "SELECT day, id FROM fills", []
    if after:
        day, number = after
        sql += " WHERE day < ? OR (day = ? AND id < ?)"
        values = [day, day, number]
    return [(r["day"], r["id"]) for r in db.execute(sql + " ORDER BY day DESC, id DESC LIMIT ?", [*values, limit])]

first = page()
print(first)
print(page(after=first[-1]))
```
```out
[('2026-03-05', 8), ('2026-03-05', 7), ('2026-03-04', 6)]
[('2026-03-04', 5), ('2026-03-03', 4), ('2026-03-03', 3)]
```

| | Offset | Cursor |
|---|---|---|
| jump to page 7 | yes | no, only onwards |
| new rows in the meantime | rows come twice or are missing | stays right |
| far back in the list | slow | fast |
| good for | a small list with page numbers | feeds, exports, programs that fetch everything |

**In an interview** the question is "How would you page through ten million rows?". Name the cursor, the unique last column for ties, and the index on exactly these columns.

# Practice

## Filters that work together
easy | 8 | filter, query parameters
part: Filters from the address

Write `find(symbol=None, at_least=None)`. It returns the SQL text and the list of values for `SELECT id FROM fills`. Each filter is optional: `symbol` must be equal, `quantity` must be at least `at_least`. At the end stands ` ORDER BY id`.

For `find("AAPL", 50)` that is `"SELECT id FROM fills WHERE symbol = ? AND quantity >= ? ORDER BY id"` and `["AAPL", 50]`.

```py starter
def find(symbol=None, at_least=None):
    where, values = [], []
    sql = "SELECT id FROM fills"
    return sql + " ORDER BY id", values
```

```py tests
find() == ("SELECT id FROM fills ORDER BY id", [])
find("AAPL") == ("SELECT id FROM fills WHERE symbol = ? ORDER BY id", ["AAPL"])
find(at_least=50) == ("SELECT id FROM fills WHERE quantity >= ? ORDER BY id", [50])
find("AAPL", 50) == ("SELECT id FROM fills WHERE symbol = ? AND quantity >= ? ORDER BY id", ["AAPL", 50])
find(at_least=0) == ("SELECT id FROM fills WHERE quantity >= ? ORDER BY id", [0])
find("x' OR 1=1") == ("SELECT id FROM fills WHERE symbol = ? ORDER BY id", ["x' OR 1=1"])
```

### Question
How do you know whether a filter was given? What about `at_least=0`?

### Logic
1. For each filter that is not `None`, add the condition with a `?` to `where` and the value to `values`.
2. Join the conditions with ` AND `. Only if there is at least one, put ` WHERE ` in front.
3. Add ` ORDER BY id`.

### Code
```py
def find(symbol=None, at_least=None):
    where, values = [], []
    if symbol is not None:
        where.append("symbol = ?")
        values.append(symbol)
    if at_least is not None:
        where.append("quantity >= ?")
        values.append(at_least)
    sql = "SELECT id FROM fills"
    if where:
        sql += " WHERE " + " AND ".join(where)
    return sql + " ORDER BY id", values
```

`if at_least:` would throw away the zero. It is one of the most common mistakes with optional numbers.

## Where to filter
easy | 4 | performance, filter
kind: choice
part: Filters from the address

An AI wrote this endpoint. It is correct, and with the test data it is fast. What will happen in a year, with two million fills?

```py
@app.get("/fills")
def fills(symbol: str):
    everything = db.execute("SELECT * FROM fills").fetchall()
    return [dict(f) for f in everything if f["symbol"] == symbol]
```

```choices
+ Every call fetches all two million rows | The database sends everything, and Python throws most of it away. Ten users at once fill the memory of the server.
- The result gets wrong | It stays right. That is why no test notices the problem.
- The database refuses such long answers | It does not. It works until the end, and that takes a long time.
- Nothing, because Python is fast enough | Moving the rows costs the time, not the comparison.
```

### Question
Which rows travel from the database to Python, and how many of them are needed?

### Logic
1. The query has no `WHERE`.
2. So all rows travel, for each call.
3. A `WHERE symbol = ?` with an index would read only the rows that fit.

### Code
Look for this pattern when you read generated code: a query without `WHERE`, followed by an `if` in Python.

## Sort, but only by these
medium | 8 | sort, allow list
part: Sort by what the user picks

Write `order_by(sort)`. It turns the text from the address into the end of a query:

- `"quantity"` gives `"ORDER BY quantity ASC, id ASC"`
- `"-quantity"` gives `"ORDER BY quantity DESC, id DESC"`
- allowed are `quantity`, `symbol`, and `time`. The column for `time` is called `filled_at` in the database
- everything else raises a `ValueError`

```py starter
def order_by(sort):
    return f"ORDER BY {sort} ASC, id ASC"
```

```py tests
def refused(sort):
    try: return order_by(sort)
    except ValueError: return "refused"
order_by("quantity") == "ORDER BY quantity ASC, id ASC"
order_by("-quantity") == "ORDER BY quantity DESC, id DESC"
order_by("-time") == "ORDER BY filled_at DESC, id DESC"
order_by("symbol") == "ORDER BY symbol ASC, id ASC"
refused("filled_at") == "refused"
refused("id; DROP TABLE fills") == "refused"
refused("") == "refused"
refused("--quantity") == "refused"
```

### Question
Which part of the result may come from the address, and which must come from you?

### Logic
1. Write a dictionary: name in the address, column in the database.
2. A minus at the start means `DESC`. Take away exactly one, with `removeprefix("-")`.
3. Look the rest up. If it is not there, raise the `ValueError`.
4. Build the text from the column of your dictionary.

### Code
```py
COLUMNS = {"quantity": "quantity", "symbol": "symbol", "time": "filled_at"}

def order_by(sort):
    way = "DESC" if sort.startswith("-") else "ASC"
    name = sort.removeprefix("-")
    if name not in COLUMNS:
        raise ValueError(f"cannot sort by {name!r}")
    return f"ORDER BY {COLUMNS[name]} {way}, id {way}"
```

The dictionary has a second use: you can rename a column in the database, and nobody outside has to change an address.

## The list that jumps
medium | 5 | sort, ties
kind: choice
part: Sort by what the user picks

Two hundred fills have the same day. The page shows them with `ORDER BY day DESC LIMIT 50 OFFSET 50`. Users say that some fills appear on two pages, and others never. No new fills came in. What is the reason?

```choices
+ The order within one day is not defined | For equal values the database may choose any order, and another one in the next query.
- `OFFSET` begins to count at 1 | It counts how many rows are skipped. 50 skips exactly the first page.
- The browser shows an old copy | An old copy would show an old page, and not mix two of them.
- `DESC` does not work with dates | It does, with texts and numbers too.
```

### Question
What does the database do with rows that are equal in the column you sort by?

### Logic
1. All 200 rows are equal for `ORDER BY day`.
2. Any order of them is a correct answer to this query.
3. Each page is a new query, and may get another order.

### Code
`ORDER BY day DESC, id DESC` gives every row exactly one place. Make it a habit: the last column of the sort order is always unique.

## A page with borders
easy | 9 | limit, offset
part: Pages with an offset

Write `GET /symbols` with pages. `limit` is 1 to 5 and 3 if it is missing, `offset` is at least 0 and 0 if it is missing. The answer is `{"items": [...], "total": 7}`. Values outside the borders are a 422.

```py given
from typing import Annotated
from fastapi import FastAPI, Query

app = FastAPI()
SYMBOLS = ["AAPL", "AMD", "GLD", "MSFT", "NVDA", "SPY", "TSLA"]
```

```py starter
@app.get("/symbols")
def symbols(limit: int = 3, offset: int = 0):
    return {"items": SYMBOLS}
```

```py tests
from fastapi.testclient import TestClient
browser = TestClient(app)
browser.get("/symbols").json() == {"items": ["AAPL", "AMD", "GLD"], "total": 7}
browser.get("/symbols?limit=2&offset=5").json() == {"items": ["SPY", "TSLA"], "total": 7}
browser.get("/symbols?offset=6").json() == {"items": ["TSLA"], "total": 7}
browser.get("/symbols?offset=50").json() == {"items": [], "total": 7}
[browser.get(f"/symbols?{q}").status_code for q in ["limit=5", "limit=6", "limit=0", "offset=-1"]] == [200, 422, 422, 422]
```

### Question
Where do the borders stand, and which piece of the list is page number two?

### Logic
1. `Annotated[int, Query(ge=1, le=5)]` for `limit`, `Annotated[int, Query(ge=0)]` for `offset`.
2. The page is `SYMBOLS[offset : offset + limit]`. A slice beyond the end is empty and no error.
3. `total` is the length of the whole list.

### Code
```py
@app.get("/symbols")
def symbols(limit: Annotated[int, Query(ge=1, le=5)] = 3, offset: Annotated[int, Query(ge=0)] = 0):
    return {"items": SYMBOLS[offset : offset + limit], "total": len(SYMBOLS)}
```

Without `ge=0` an offset of -1 gives the last symbols in Python. A database would answer with an error, and that would be a 500.

## How many are skipped
easy | 3 | offset
kind: number
part: Pages with an offset
answer: 499950
tolerance: 0
unit: rows

A page shows 50 fills. Somebody opens page 10,000 of a list with an offset. How many rows does the database have to go through and throw away before it reaches the first row of this page?

### Question
How many pages lie before page 10,000?

### Logic
1. 9,999 pages lie before it.
2. Each has 50 rows.

### Code
```py
print(9_999 * 50)
```

With a cursor and an index the answer is close to zero. The database goes straight to the bookmark.

## The report that is off
medium | 5 | offset, cursor
kind: choice
part: Pages with an offset

Every evening a script fetches all fills of the day, 100 at a time, with `offset`, newest first. It adds up the quantities. While it runs, late fills keep coming in. Some days the total is too high. Why?

```choices
+ New rows push others onto the next page | The rows that move down are fetched twice, and the script counts them twice.
- The script is too slow for so many pages | A slow script gives the same total, only later.
- The late fills should not count at all | They belong to the day. But counting them would be right, and counting others twice is wrong.
- `offset` leaves out the last page | The last page is only shorter than the others.
```

### Question
The script has rows 1 to 100. One new row comes in at the top. Which rows does it get with `offset=100`?

### Logic
1. The row that was number 100 is number 101 now.
2. `offset=100` begins at number 101, so this row comes again.

### Code
A cursor solves it. Or the script goes from old to new, so that new rows are added at the end and nothing moves.

## The bookmark
medium | 10 | cursor
part: Pages with a cursor

Write `page(limit, after=None)` for the list `FILLS`, which goes from new to old. The result is `{"items": [...], "next": ...}`: at most `limit` numbers that come after the bookmark, and the bookmark for the next page. `next` is `None` if nothing more follows. A bookmark that was deleted in the meantime must still work.

```py given
FILLS = [90, 80, 70, 60, 50, 40]
```

```py starter
def page(limit, after=None):
    return {"items": FILLS[:limit], "next": None}
```

```py tests
page(2) == {"items": [90, 80], "next": 80}
page(2, after=80) == {"items": [70, 60], "next": 60}
page(2, after=60) == {"items": [50, 40], "next": None}
page(10) == {"items": [90, 80, 70, 60, 50, 40], "next": None}
page(2, after=40) == {"items": [], "next": None}
FILLS.remove(80)
page(2, after=80) == {"items": [70, 60], "next": 60}
FILLS.insert(0, 100)
page(3, after=60) == {"items": [50, 40], "next": None}
```

### Question
What does "after 80" mean for the numbers, if the list goes from big to small?

### Logic
1. Take all numbers smaller than the bookmark, or all if there is none. Do not search for the bookmark itself, it may be gone.
2. Take one more than the page needs.
3. If that extra one is there, `next` is the last number of the page. Otherwise it is `None`.

### Code
```py
def page(limit, after=None):
    found = [f for f in FILLS if after is None or f < after][: limit + 1]
    items = found[:limit]
    return {"items": items, "next": items[-1] if len(found) > limit else None}
```

`FILLS.index(after)` would crash on a deleted bookmark. "Smaller than" works with any value.

## The tie at the edge
hard | 12 | cursor, ties
kind: bug
part: Pages with a cursor

Fills are sorted by day, newest first, and by id for the same day. The page works, but the total of all pages is too small. Some fills never appear. Find the line and correct it. You need all fills, each exactly once.

```py given
import sqlite3
db = sqlite3.connect(":memory:")
db.execute("CREATE TABLE fills (id INTEGER PRIMARY KEY, day TEXT)")
db.executemany("INSERT INTO fills VALUES (?, ?)", [(1, "2026-03-02"), (2, "2026-03-03"), (3, "2026-03-03"), (4, "2026-03-03"), (5, "2026-03-04"), (6, "2026-03-02")])
```

```py buggy
def page(after=None, limit=2):
    sql, values = "SELECT day, id FROM fills", {"limit": limit}
    if after:
        values |= {"day": after[0], "id": after[1]}
        sql += " WHERE day < :day"  #!bug
    return db.execute(sql + " ORDER BY day DESC, id DESC LIMIT :limit", values).fetchall()

def everything(limit=2):
    ids, last = [], None
    while found := page(last, limit):
        ids += [number for day, number in found]
        last = found[-1]
    return ids
```

```py tests
everything(2) == [5, 4, 3, 2, 6, 1]
everything(1) == [5, 4, 3, 2, 6, 1]
everything(4) == [5, 4, 3, 2, 6, 1]
page(("2026-03-03", 3)) == [("2026-03-03", 2), ("2026-03-02", 6)]
page(("2026-03-02", 1)) == []
```

### Question
The page ends at fill 4 of 3 March. Which fills come after it, and does this condition find them?

### Logic
1. "After" has two cases: an earlier day, or the same day with a smaller id.
2. The condition knows only the first case, so the rest of the day is lost.
3. Join both with `OR`, and put brackets around the second.

### Code
```py
def page(after=None, limit=2):
    sql, values = "SELECT day, id FROM fills", {"limit": limit}
    if after:
        values |= {"day": after[0], "id": after[1]}
        sql += " WHERE day < :day OR (day = :day AND id < :id)"
    return db.execute(sql + " ORDER BY day DESC, id DESC LIMIT :limit", values).fetchall()

def everything(limit=2):
    ids, last = [], None
    while found := page(last, limit):
        ids += [number for day, number in found]
        last = found[-1]
    return ids
```

`day <= :day` without the id would be the opposite mistake: the same fills come again and again, and the loop never ends. Test pages always with ties that lie across the border of a page.
