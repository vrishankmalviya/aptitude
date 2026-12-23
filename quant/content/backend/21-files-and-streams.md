---
title: Files and big answers
about: Take uploads safely, send a million rows without filling the memory, read imports line by line
minutes: 25
---

A desk lives on files: the fills of the broker come as a CSV every evening, and somebody wants the trades of the whole year for a spreadsheet. With 50 rows everything works. With 5 million rows the same code fills the memory, and the server dies in front of everybody. In this module you take files from strangers without trusting them, and you send and read big ones piece by piece.

| Word | In plain words |
|---|---|
| upload, download | a file goes to the server, a file comes from the server |
| multipart | the format in which a browser sends a form with files |
| stream | data that flows in pieces, and is never in memory as a whole |
| generator | a function with `yield`. It hands out one piece, stops, and goes on when the next one is wanted |
| media type | the kind of a file, for example `text/csv` |

## Take a file

```py given
import csv, io, secrets, tracemalloc
from pathlib import PurePath
from urllib.parse import quote
from fastapi import FastAPI, HTTPException, Response, UploadFile
from fastapi.responses import StreamingResponse
from fastapi.testclient import TestClient
```

```py run
app = FastAPI()

@app.post("/imports")
def take_file(file: UploadFile):
    first = file.file.read(20)
    return {"name": file.filename, "type": file.content_type, "size": file.size, "starts_with": first.decode()}

page = TestClient(app)
fills = b"order_id,symbol,qty\n1,AAPL,60\n2,GLD,20\n"
print(page.post("/imports", files={"file": ("fills.csv", fills, "text/csv")}).json())
print(page.post("/imports", files={"file": ("../../app/main.py", b"import os", "text/csv")}).json())
```
```out
{'name': 'fills.csv', 'type': 'text/csv', 'size': 39, 'starts_with': 'order_id,symbol,qty\n'}
{'name': '../../app/main.py', 'type': 'text/csv', 'size': 9, 'starts_with': 'import os'}
```

`UploadFile` gives you the file. `file.file` is an open file that you read from. The second upload shows the point: **the name and the type are claims of the sender.** The name would lead out of your folder, and the type says CSV for something that is a program. So there are four rules:

- **Limit the size.** `file.size` is counted by the server, so you can trust it. But FastAPI has already received the whole file by then. For the real limit there is a setting in the proxy in front of your server, which cuts the connection.
- **Never use their name as a path.** Make a name of your own. Keep theirs as a text that is shown, nothing more.
- **Look inside.** The type in the header proves nothing. Check the first bytes, or the first line of a CSV. A PDF, for example, begins with `%PDF`.
- **Store it where nothing is run.** Not in the folder with your code, and not in a folder that the web server shows directly. Most teams use an object store, a service that keeps files under a key.

```py run
app = FastAPI()
STORE, LIMIT = {}, 1_000                     # STORE plays the disk

@app.post("/imports", status_code=201)
def take_file(file: UploadFile):
    if file.size > LIMIT:
        raise HTTPException(413, "The file is too big")
    if file.file.readline().strip() != b"order_id,symbol,qty":
        raise HTTPException(422, "The first line must be: order_id,symbol,qty")
    file.file.seek(0)
    key = secrets.token_hex(8)
    STORE[key] = file.file.read()
    return {"import_id": key, "name": PurePath(file.filename).name[:100]}

page = TestClient(app)
good = b"order_id,symbol,qty\n1,AAPL,60\n"
for name, content in [("fills.csv", good), ("../../main.py", b"import os"), ("big.csv", b"x" * 2_000)]:
    answer = page.post("/imports", files={"file": (name, content, "text/csv")})
    print(answer.status_code, {k: v for k, v in answer.json().items() if k != "import_id"})
print(len(STORE), "file in the store")
```
```out
201 {'name': 'fills.csv'}
422 {'detail': 'The first line must be: order_id,symbol,qty'}
413 {'detail': 'The file is too big'}
1 file in the store
```

- **413** means Content Too Large.
- `readline` reads one line only. `seek(0)` goes back to the beginning, so that the whole file is stored and not only the rest.
- `PurePath(...).name` keeps the last part of a path.

## Send a big answer in pieces

An export is often written like this: get all rows, build one long text, send it. Every row is in memory twice before the first byte goes out. A generator does it row by row:

```py run
def rows_from_database(n):
    for number in range(1, n + 1):
        print("  the database gives row", number)
        yield number, "AAPL", 100 * number

def as_csv(rows):
    yield "order_id,symbol,qty\n"
    for row in rows:
        yield ",".join(str(value) for value in row) + "\n"

for piece in as_csv(rows_from_database(2)):
    print("to the browser:", piece.strip())
```
```out
to the browser: order_id,symbol,qty
  the database gives row 1
to the browser: 1,AAPL,100
  the database gives row 2
to the browser: 2,AAPL,200
```

Look at the order. Row 1 has left before row 2 is read. At no moment are there more rows in memory than one. How much is that worth with 100,000 rows?

```py run varies
def rows(n):
    for number in range(n):
        yield number, "AAPL", 100

def as_csv(rows):
    yield "order_id,symbol,qty\n"
    for row in rows:
        yield ",".join(str(value) for value in row) + "\n"

tracemalloc.start()
everything = "".join([line for line in as_csv(rows(100_000))])
print("as one text: ", round(tracemalloc.get_traced_memory()[1] / 1000), "kB")
del everything
tracemalloc.reset_peak()
for piece in as_csv(rows(100_000)):
    pass
print("in pieces:   ", round(tracemalloc.get_traced_memory()[1] / 1000), "kB")
tracemalloc.stop()
```
```out 36db6b
as one text:  5478 kB
in pieces:    1 kB
```

Ten million rows need the same little amount as ten, because the pieces never come together. In FastAPI you give the generator to a `StreamingResponse`:

```py run
app = FastAPI()

@app.get("/exports/orders")
def export():
    def lines():
        text = io.StringIO()
        writer = csv.writer(text)
        for row in [("order_id", "symbol", "note"), (1, "AAPL", 'sell, but "slowly"'), (2, "GLD", "ok")]:
            writer.writerow(row)
            yield text.getvalue()
            text.seek(0)
            text.truncate()
    return StreamingResponse(lines(), media_type="text/csv")

answer = TestClient(app).get("/exports/orders")
print(answer.headers["content-type"])
print(answer.text)
```
```out
text/csv; charset=utf-8
order_id,symbol,note
1,AAPL,"sell, but ""slowly"""
2,GLD,ok
```

- The module `csv` puts quotes where they are needed. A note with a comma would otherwise break the columns. Do not build CSV with `join` when texts from people are in it.
- `text` is a small piece of paper: one row is written on it, sent, and wiped away.

Two things to know. The rows must come from the database in pieces too: loop over the cursor, and do not call `fetchall()`. And the status 200 goes out **before** the first row. If the database breaks after row 5,000, you cannot turn it into a 500 any more. The browser gets a file that ends too early. So write the number of rows into a last line, or make big exports as a job in the background and offer the file only when it is complete.

## Read an import line by line

The other direction has the same trap: `file.read().splitlines()` holds the file twice. An open file can be read line by line, and `csv.DictReader` makes a dictionary of each line:

```py run
upload = io.BytesIO(b"order_id,symbol,qty\n1,AAPL,60\n2,GLD,twenty\n\n3,,5\n4,NVDA,10\n")

def read_fills(binary):
    text = io.TextIOWrapper(binary, encoding="utf-8", newline="")
    reader = csv.DictReader(text)
    for row in reader:
        try:
            if not row["symbol"]:
                raise ValueError("the symbol is missing")
            yield reader.line_num, {"order_id": int(row["order_id"]), "symbol": row["symbol"], "qty": int(row["qty"])}, None
        except ValueError as error:
            yield reader.line_num, None, str(error)

for line, fill, problem in read_fills(upload):
    print(line, fill or "BAD: " + problem)
```
```out
2 {'order_id': 1, 'symbol': 'AAPL', 'qty': 60}
3 BAD: invalid literal for int() with base 10: 'twenty'
5 BAD: the symbol is missing
6 {'order_id': 4, 'symbol': 'NVDA', 'qty': 10}
```

- `TextIOWrapper` turns bytes into text while you read. The encoding is named, so that a strange character is an error here and not a wrong letter in the table.
- `reader.line_num` is the number of the line in the file. "Line 3: invalid literal for int() with base 10: 'twenty'" can be repaired. "The import failed" cannot.
- Empty lines are skipped by `DictReader`.

What do you do with the bad lines? Decide it before you write the code. For the fills of a broker: **all or nothing**. Read everything once, collect the problems, and if there is one, store nothing and send back the list. Half an import is the worst result, because nobody knows which half.

And the good lines? One `INSERT` with its own commit per line is slow, one list with all of them needs the memory again. So you send them in pieces of about a thousand, with `executemany`, inside one transaction.

## The headers of a download

The browser decides with three headers what it does with a file:

```py run
def download_headers(name):
    plain = name.encode("ascii", "ignore").decode().replace('"', "").replace("\\", "")
    return {"Content-Disposition": f"attachment; filename=\"{plain}\"; filename*=UTF-8''{quote(name)}",
            "X-Content-Type-Options": "nosniff"}

print(download_headers("orders-2026-03.csv"))
print(download_headers("Übersicht März.csv"))
```
```out
{'Content-Disposition': 'attachment; filename="orders-2026-03.csv"; filename*=UTF-8\'\'orders-2026-03.csv', 'X-Content-Type-Options': 'nosniff'}
{'Content-Disposition': 'attachment; filename="bersicht Mrz.csv"; filename*=UTF-8\'\'%C3%9Cbersicht%20M%C3%A4rz.csv', 'X-Content-Type-Options': 'nosniff'}
```

- `Content-Disposition: attachment` means: save it, do not show it. With `inline` the browser shows it if it can.
- `filename` is the proposed name, for old programs in plain letters. `filename*` is the same in a form that allows every letter.
- `X-Content-Type-Options: nosniff` forbids the browser to guess the type. Without it, a "text file" with a script inside may be treated as a page.

A file that a stranger has uploaded should always go out as an `attachment`. Shown on your own address, an HTML file could run a script in the name of your page.

For files on the disk there is `FileResponse(path, filename="orders.csv")`. It sends in pieces, sets these headers and can continue a broken download: the browser asks for the missing part with the header `Range` and gets a **206** Partial Content.

Before you send any file, there is the old question: may this person have it? A file with a number in its address needs the same check of the owner as every other row.

**In an interview**: "Your export works in the test and kills the server in production. Why?" Say that the whole result is built in memory, that a generator with a `StreamingResponse` and a loop over the cursor keeps it small, and that for very long exports a background job is better, because a connection that is open for twenty minutes will break sooner or later.

# Practice

## Whose name is it
easy | 4 | upload, file name
kind: choice
part: Take a file

An upload arrives with the file name `../../app/settings.py`. The code does `open("uploads/" + file.filename, "wb")` and writes the content. What is the best way to make this safe?

```choices
+ Store it under a random name of your own | The sender has no influence on where it goes. Their name is only a text to show.
- Remove every `../` from the name | From `....//` you get `../` again after one round. And two people with `fills.csv` still overwrite each other.
- Check that the name ends in `.csv` | `../../app/x.csv` ends in it too, and still leaves the folder.
- Check that the content type is `text/csv` | The sender writes this header. It can say anything.
```

### Question
Who chose this name? What can happen even with a harmless name such as `fills.csv`, if two people use it?

### Logic
1. A name from outside is a value from outside, like any other.
2. You can try to clean it, and you will forget a case.
3. If the name does not matter for the place, there is nothing to clean.

### Code
Store the key, the shown name, the owner and the time in a table. Then the download finds the file through the row, and the same query checks who may have it.

## A careful upload
hard | 12 | UploadFile, 413, 422
part: Take a file

Change `take_file` so that it believes nothing:

- more than `LIMIT` bytes: 413
- the first line is not exactly `symbol,price` (a line break or blanks behind it are fine): 422
- otherwise store the **whole** content in `STORE` under a new random key of at least 16 characters, and answer 201 with `{"import_id": <key>, "name": <the last part of their name>, "lines": <number of lines after the first>}`
- after a refusal nothing is in the store

```py given
import secrets
from pathlib import PurePath
from fastapi import FastAPI, HTTPException, UploadFile
STORE, LIMIT = {}, 500
app = FastAPI()
```
```py starter
@app.post("/imports")
def take_file(file: UploadFile):
    STORE[file.filename] = file.file.read()
    return {"import_id": file.filename, "name": file.filename, "lines": 0}
```
```py tests
from fastapi.testclient import TestClient
page = TestClient(app)
def send(name, content, kind="text/csv"): return page.post("/imports", files={"file": (name, content, kind)})
GOOD = b"symbol,price\nAAPL,187.25\nGLD,214.10\n"
first = send("prices.csv", GOOD)
[first.status_code, first.json()["name"], first.json()["lines"]] == [201, "prices.csv", 2]
STORE == {first.json()["import_id"]: GOOD}
second = send("prices.csv", GOOD)
[len(STORE), first.json()["import_id"] != second.json()["import_id"], len(second.json()["import_id"]) >= 16] == [2, True, True]
send("prices.csv", b"symbol,price\r\nAAPL,1\r\n").json()["lines"] == 1
climb = send("../../app/main.csv", GOOD)
[climb.status_code, climb.json()["name"], any("main" in key for key in STORE)] == [201, "main.csv", False]
before = len(STORE)
send("main.csv", b"import os\n").status_code == 422
send("prices.csv", b"symbol,price,extra\n").status_code == 422
send("prices.csv", b"symbol,price\n" + b"x" * 488).status_code == 413
send("empty.csv", b"").status_code == 422
len(STORE) == before
send("prices.csv", b"symbol,price\n" + b"x" * 487).status_code == 201
```

### Question
Which three things does the sender claim, and which of them can you check? What happens to the first line after you have read it?

### Logic
1. `file.size > LIMIT` first. Exactly `LIMIT` bytes are still allowed.
2. `file.file.readline().strip()` against `b"symbol,price"`. These are bytes, so the `b` is needed.
3. `file.file.seek(0)`, or the first line is missing in what you store.
4. The key comes from `secrets.token_hex(16)`.
5. The lines after the first: `len(content.splitlines()) - 1`.

### Code
```py
@app.post("/imports", status_code=201)
def take_file(file: UploadFile):
    if file.size > LIMIT:
        raise HTTPException(413, "The file is too big")
    if file.file.readline().strip() != b"symbol,price":
        raise HTTPException(422, "The first line must be: symbol,price")
    file.file.seek(0)
    content = file.file.read()
    key = secrets.token_hex(16)
    STORE[key] = content
    return {"import_id": key, "name": PurePath(file.filename).name, "lines": len(content.splitlines()) - 1}
```
Reading it all at once is fine here, because the size was checked before. For big files you would copy piece by piece, with `shutil.copyfileobj(file.file, target)`.

## How much memory
easy | 3 | memory, stream
kind: number
part: Send a big answer in pieces
answer: 4
unit: GB

An export has 5 million rows, and each row needs about 200 bytes in memory. The code collects them all in a list and then sends them. Four people start this export at the same time. How many GB does the server need for the rows alone?

### Question
How big is one export? Do the four people share anything?

### Logic
1. 5,000,000 rows of 200 bytes are 1,000,000,000 bytes, so 1 GB.
2. Each request builds its own list.
3. Four times 1 GB.

### Code
```py
print(4 * 5_000_000 * 200 / 1_000_000_000)
```
As a stream, each of the four needs a few kilobytes. On a small server with 2 GB, the second person who clicks on "export" stops the whole site for everybody.

## An export that flows
medium | 9 | generator, StreamingResponse
part: Send a big answer in pieces

`GET /exports/fills` builds everything in memory. Change it into a stream.

- `csv_lines(rows)` is a generator. It first yields `fill_id,symbol,qty` and then one line per row, each with `\n` at the end. It takes the next row only when the line before it was handed out
- the last line is `# <number of rows> rows`, so that somebody can see that the file is complete
- the endpoint sends it as `text/csv`

```py given
from fastapi import FastAPI
from fastapi.responses import StreamingResponse
TAKEN = []
def all_fills(n=3):
    """Plays a cursor: it hands out one row after the other and writes down that it was asked."""
    for number in range(1, n + 1):
        TAKEN.append(number)
        yield 500 + number, "AAPL", 10 * number
app = FastAPI()
```
```py starter
def csv_lines(rows):
    text = "fill_id,symbol,qty\n"
    for fill_id, symbol, qty in list(rows):
        text += f"{fill_id},{symbol},{qty}\n"
    return [text]

@app.get("/exports/fills")
def export():
    return "".join(csv_lines(all_fills()))
```
```py tests
from fastapi.testclient import TestClient
answer = TestClient(app).get("/exports/fills")
answer.text == "fill_id,symbol,qty\n501,AAPL,10\n502,AAPL,20\n503,AAPL,30\n# 3 rows\n"
answer.headers["content-type"].startswith("text/csv") == True
TAKEN.clear()
lines = iter(csv_lines(all_fills(1000)))
[next(lines), next(lines), len(TAKEN)] == ["fill_id,symbol,qty\n", "501,AAPL,10\n", 1]
[next(lines), len(TAKEN)] == ["502,AAPL,20\n", 2]
list(csv_lines([])) == ["fill_id,symbol,qty\n", "# 0 rows\n"]
```

### Question
Which word turns a function into one that hands out piece after piece? Which call in the starter takes all rows at once?

### Logic
1. `list(rows)` empties the cursor before the first line exists. Loop over `rows` directly.
2. Write `yield` for the first line, and one `yield` per row.
3. Count the rows in a variable, and yield the last line after the loop.
4. The endpoint returns `StreamingResponse(csv_lines(all_fills()), media_type="text/csv")`.

### Code
```py
def csv_lines(rows):
    yield "fill_id,symbol,qty\n"
    count = 0
    for fill_id, symbol, qty in rows:
        count += 1
        yield f"{fill_id},{symbol},{qty}\n"
    yield f"# {count} rows\n"

@app.get("/exports/fills")
def export():
    return StreamingResponse(csv_lines(all_fills()), media_type="text/csv")
```
In real code, send a few hundred rows per piece. One tiny piece per row means a lot of small packages on the way, and that costs time.

## Broken in the middle
medium | 4 | stream, status code
kind: choice
part: Send a big answer in pieces

An export streams 80,000 rows. After row 30,000 the database connection breaks, and the generator raises an error. What does the person at the browser get?

```choices
+ A 200 and a file that ends after row 30,000 | The status went out before the first row. It cannot be taken back, so the file has to show by itself whether it is complete.
- A 500 and no file | It would need a status code that is chosen at the end. But it stands at the beginning of the answer.
- A complete file, because the server starts the query again | The generator has ended with an error. Nobody starts it again.
- A 206 Partial Content with the first part | 206 is the answer to a request for a part. The server did not know in advance that there would only be a part.
```

### Question
In which order do the parts of an answer travel? What has already arrived when the error happens?

### Logic
1. First the status line, then the headers, then the body.
2. With a stream the body begins to flow while the query is still running.
3. After 30,000 rows the 200 is long gone.

### Code
Many programs do notice that the connection ended without the proper end mark, and call the download "failed". But a person who opens the file in a spreadsheet sees 30,000 rows and no warning. A last line with the count makes it visible.

## Tell them which line
hard | 12 | csv, import, errors
part: Read an import line by line

Write `check_import(lines)`. `lines` gives the text lines of a CSV file with the columns `order_id`, `symbol` and `qty`. It returns `(fills, problems)`:

- if every line is good, `fills` is the list of `(order_id, symbol, qty)` with whole numbers, and `problems` is empty
- if any line is bad, `fills` is empty, and `problems` holds one text per bad line: `line <number>: <reason>`. The number is the one in the file, and the header is line 1
- reasons, checked in this order: `order_id is not a number`, `symbol is missing`, `qty is not a number`, `qty must be above zero`, `order_id appears twice`

```py given
import csv
```
```py starter
def check_import(lines):
    fills = []
    for row in csv.DictReader(lines):
        fills.append((int(row["order_id"]), row["symbol"], int(row["qty"])))
    return fills, []
```
```py tests
HEAD = "order_id,symbol,qty\n"
check_import([HEAD, "1,AAPL,60\n", "2,GLD,20\n"]) == ([(1, "AAPL", 60), (2, "GLD", 20)], [])
check_import([HEAD, "1,AAPL,60\n", "2,GLD,twenty\n", "x,GLD,5\n"]) == ([], ["line 3: qty is not a number", "line 4: order_id is not a number"])
check_import([HEAD, "1,,60\n", "2,GLD,0\n", "3,GLD,-5\n"]) == ([], ["line 2: symbol is missing", "line 3: qty must be above zero", "line 4: qty must be above zero"])
check_import([HEAD, "1,AAPL,60\n", "1,AAPL,40\n"]) == ([], ["line 3: order_id appears twice"])
check_import([HEAD, "\n", "1,AAPL,60\n", "\n", "2,GLD,1.5\n"]) == ([], ["line 5: qty is not a number"])
check_import([HEAD, "7\n"]) == ([], ["line 2: symbol is missing"])
check_import([HEAD, "7,AAPL\n"]) == ([], ["line 2: qty is not a number"])
check_import([HEAD]) == ([], [])
check_import([HEAD, ",,\n"]) == ([], ["line 2: order_id is not a number"])
```

### Question
How do you find out the reason for one row without stopping the whole import? Where does the number of the line come from, if empty lines are skipped?

### Logic
1. Keep the reader in a variable. `reader.line_num` is the line that was read last, empty lines included.
2. A small function helps: it gives the reason for a row, or `None`. Write it in the order of the list.
3. A row that is too short has `None` in the missing columns. `int(None)` raises a `TypeError`, not a `ValueError`. So catch both.
4. Remember the order numbers in a set, to notice one that comes twice.
5. At the end: if there are problems, return an empty list and the problems.

### Code
```py
def whole_number(text):
    try:
        return int(text)
    except (TypeError, ValueError):
        return None

def reason(row, seen):
    order_id, qty = whole_number(row["order_id"]), whole_number(row["qty"])
    if order_id is None:
        return "order_id is not a number"
    if not row["symbol"]:
        return "symbol is missing"
    if qty is None:
        return "qty is not a number"
    if qty <= 0:
        return "qty must be above zero"
    if order_id in seen:
        return "order_id appears twice"
    return None

def check_import(lines):
    reader, fills, problems, seen = csv.DictReader(lines), [], [], set()
    for row in reader:
        problem = reason(row, seen)
        if problem:
            problems.append(f"line {reader.line_num}: {problem}")
        else:
            seen.add(int(row["order_id"]))
            fills.append((int(row["order_id"]), row["symbol"], int(row["qty"])))
    return ([], problems) if problems else (fills, [])
```
Stop after about fifty problems in real code. If somebody uploads the wrong file, nobody wants to read 200,000 messages.

## Pieces of a thousand
medium | 7 | generator, batches
part: Read an import line by line

Write the generator `batches(rows, size)`. It hands out lists with `size` rows each, the last one may be shorter. It must not read more rows than it needs for the next list, because the file may be bigger than the memory. For no rows it hands out nothing.

```py starter
def batches(rows, size):
    rows = list(rows)
    yield rows[:size]
```
```py tests
[list(b) for b in batches(range(5), 2)] == [[0, 1], [2, 3], [4]]
[list(b) for b in batches(range(4), 2)] == [[0, 1], [2, 3]]
[list(b) for b in batches([], 2)] == []
[list(b) for b in batches(iter("abc"), 10)] == [["a", "b", "c"]]
kept = list(batches(range(5), 2))
[list(b) for b in kept] == [[0, 1], [2, 3], [4]]
taken = []
def file_lines(): yield from (taken.append(n) or n for n in range(1000))
pieces = batches(file_lines(), 10)
[list(next(pieces)), len(taken)] == [list(range(10)), 10]
[list(next(pieces))[0], len(taken)] == [10, 20]
```

### Question
You collect rows in a list. When do you hand it out? What is left in it at the end?

### Logic
1. Start with an empty list `piece`.
2. Append each row. When the list has `size` rows, `yield` it and begin a new one.
3. After the loop there may be a rest. Hand it out only if it is not empty.
4. Begin a **new** list with `piece = []`. If you clear the old one, the list that you have handed out is empty too.

### Code
```py
def batches(rows, size):
    piece = []
    for row in rows:
        piece.append(row)
        if len(piece) == size:
            yield piece
            piece = []
    if piece:
        yield piece
```
Python has this ready since version 3.12: `itertools.batched(rows, size)`. For an import, loop over the pieces and hand each one to `db.executemany`. One `with db:` around the whole loop keeps the import all or nothing.

## A name for the download
medium | 7 | Content-Disposition
part: The headers of a download

`GET /files/{key}` sends an uploaded file back. At the moment the browser shows it inside your site, also if it is an HTML page with a script. Change it:

- the browser saves the file, with its name from `FILES`
- the type is always `application/octet-stream`, which means "some bytes", and the browser must not guess another one
- double quotes and line breaks in the name are removed, so that they cannot break the header
- an unknown key is a 404

```py given
from fastapi import FastAPI, HTTPException, Response
FILES = {"k1": ("fills.csv", b"1,AAPL\n"), "k2": ("page.html", b"<script>steal()</script>"), "k3": ('a"b\r\nSet-Cookie: x.csv', b"x")}
app = FastAPI()
```
```py starter
@app.get("/files/{key}")
def download(key: str):
    name, content = FILES[key]
    return Response(content, media_type="text/html")
```
```py tests
from fastapi.testclient import TestClient
page = TestClient(app, raise_server_exceptions=False)
def head(key, name): return page.get(f"/files/{key}").headers.get(name)
page.get("/files/k1").content == b"1,AAPL\n"
head("k1", "content-disposition") == 'attachment; filename="fills.csv"'
head("k2", "content-disposition") == 'attachment; filename="page.html"'
head("k2", "content-type") == "application/octet-stream"
head("k2", "x-content-type-options") == "nosniff"
head("k3", "content-disposition") == 'attachment; filename="abSet-Cookie: x.csv"'
head("k3", "set-cookie") == None
page.get("/files/nothing").status_code == 404
```

### Question
Which header says "save it", and which one forbids the browser to guess? Which characters end a name or a header?

### Logic
1. `FILES.get(key)` or a check before it, for the 404.
2. Clean the name with `replace` for `"`, `\r` and `\n`.
3. Give `Response` a dictionary `headers` with `Content-Disposition` and `X-Content-Type-Options`.
4. `media_type="application/octet-stream"`.

### Code
```py
@app.get("/files/{key}")
def download(key: str):
    if key not in FILES:
        raise HTTPException(404, "No such file")
    name, content = FILES[key]
    for bad in '"\r\n':
        name = name.replace(bad, "")
    return Response(content, media_type="application/octet-stream",
                    headers={"Content-Disposition": f'attachment; filename="{name}"', "X-Content-Type-Options": "nosniff"})
```
A line break in a header would begin a new header, chosen by the person who named the file. Most servers refuse to send such a header, and then the download is a 500. Clean names avoid both.

## Which header does it
easy | 4 | headers, download
kind: match
part: The headers of a download
labels: Content-Disposition | Content-Type | nosniff | Range

Which header is responsible?

```pairs
the browser saves the file instead of showing it => Content-Disposition | The value begins with `attachment`.
the file is called `orders-march.csv` in the download folder => Content-Disposition | The name stands in the same header, behind `filename=`.
the browser knows that it gets a CSV and not a picture => Content-Type | The media type, here `text/csv`.
a text file with a script in it is not treated as a web page => nosniff | The browser must believe the type and may not guess.
a download that broke at 80 percent goes on from there => Range | The browser sends it and asks for the rest. The answer is a 206.
```

### Question
What the file is, what to do with it, and which part of it: which header answers which question?

### Logic
1. `Content-Type` says what it is.
2. `Content-Disposition` says what to do with it, and what it is called.
3. `X-Content-Type-Options: nosniff` says: believe the type.
4. `Range` comes from the browser, the others from the server.

### Code
If a download has the wrong name or opens in the page, look into the developer tools at the headers of the answer. You see the reason in one line.
