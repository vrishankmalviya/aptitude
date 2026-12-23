---
title: Tables as classes with SQLAlchemy
about: Classes, sessions and select, the SQL behind them, and the trap that makes pages slow
minutes: 30
---

Most Python backends do not write every query as text. They use SQLAlchemy: a class describes a table, an object is a row, and the library writes the SQL. In this module you learn the parts that you meet in every project. In each example you also see the SQL that is really sent. Whoever cannot read that will build slow pages without knowing why.

| Word | In plain words |
|---|---|
| ORM | object relational mapper: a library that turns rows into objects and back |
| engine | knows the address of the database and keeps the connections |
| session | your worktable. It holds the objects you loaded and writes down what you change |
| flush | send the waiting changes to the database, but do not finish the transaction |
| relationship | an attribute that leads to the objects of another table |
| lazy loading | a relationship is only read at the moment when you touch it |

## A class for each table

```py given
from sqlalchemy import ForeignKey, String, create_engine, event, func, select, text, update
from sqlalchemy.orm import DeclarativeBase, Mapped, Session, mapped_column, relationship, selectinload
from sqlalchemy.pool import StaticPool

class Base(DeclarativeBase):
    pass

class Trader(Base):
    __tablename__ = "traders"
    trader_id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(30), unique=True)
    orders: Mapped[list["Order"]] = relationship(back_populates="trader")

class Order(Base):
    __tablename__ = "orders"
    order_id: Mapped[int] = mapped_column(primary_key=True)
    trader_id: Mapped[int] = mapped_column(ForeignKey("traders.trader_id"))
    symbol: Mapped[str] = mapped_column(String(10))
    qty: Mapped[int]
    limit_cents: Mapped[int | None]
    status: Mapped[str] = mapped_column(String(10), default="open")
    trader: Mapped["Trader"] = relationship(back_populates="orders")

engine = create_engine("sqlite://", poolclass=StaticPool)      # a database in memory
Base.metadata.create_all(engine)                               # makes the tables

with Session(engine) as session:
    session.add_all([Trader(trader_id=2, name="Ben"), Trader(trader_id=3, name="Asha")])
    session.add_all([Order(trader_id=2, symbol="AAPL", qty=100, limit_cents=18700), Order(trader_id=3, symbol="AAPL", qty=50),
                     Order(trader_id=2, symbol="GLD", qty=20, status="filled"), Order(trader_id=2, symbol="NVDA", qty=10)])
    session.commit()

seen = []                                                      # every query that is sent is written down here
@event.listens_for(engine, "before_cursor_execute")
def remember(connection, cursor, statement, *rest):
    seen.append(" ".join(statement.split()))
```

Read the class `Order` from top to bottom:

- `Base` is the common parent. It collects all table classes, so that `create_all` can make the tables.
- `__tablename__` is the name of the table.
- `Mapped[int]` is a column with whole numbers that is never empty: `NOT NULL`. `Mapped[int | None]` may be `NULL`.
- `mapped_column(...)` says more: the primary key, a foreign key, the length of a text, a value for new objects.
- `trader` is not a column. It is a way from the order to the object of its trader. More about this below.

Now store an order and look at the SQL:

```py run
with Session(engine) as session:
    order = Order(trader_id=3, symbol="SPY", qty=5)
    session.add(order)
    print("after add:   ", order.order_id, seen)
    session.commit()
    print("after commit:", order.order_id)

for query in seen:
    print("  ", query)
```
```out
after add:    None []
after commit: 5
   INSERT INTO orders (trader_id, symbol, qty, limit_cents, status) VALUES (?, ?, ?, ?, ?)
   SELECT orders.order_id AS orders_order_id, orders.trader_id AS orders_trader_id, orders.symbol AS orders_symbol, orders.qty AS orders_qty, orders.limit_cents AS orders_limit_cents, orders.status AS orders_status FROM orders WHERE orders.order_id = ?
```

- `session.add(order)` sends nothing. The session only remembers that there is a new object.
- `commit` sends the `INSERT` and saves it for good. Now the order has its number.
- The `SELECT` at the end is there because of `order.order_id` in the last `print`. After a `commit`, the session no longer trusts its objects, because somebody else may have changed the row. It reads them again when you touch them.
- `?` are placeholders. SQLAlchemy always sends values separately, so an O'Hara does no harm.

`create_all` makes tables that are missing. It does **not** change a table that is already there. For a database with real data you need migrations, which have a module of their own.

## Questions with select

A query is built from Python pieces and sent when you hand it to the session:

```py run
with Session(engine) as session:
    query = select(Order).where(Order.trader_id == 2, Order.status == "open").order_by(Order.symbol)
    for order in session.scalars(query):
        print(order.symbol, order.qty, order.limit_cents)

    print(session.get(Order, 1).symbol, session.get(Order, 99))

print(seen[0])
```
```out
AAPL 100 18700
NVDA 10 None
AAPL None
SELECT orders.order_id, orders.trader_id, orders.symbol, orders.qty, orders.limit_cents, orders.status FROM orders WHERE orders.trader_id = ? AND orders.status = ? ORDER BY orders.symbol
```

- `select(Order)` asks for whole objects. `where` with two conditions means `AND`.
- `Order.status == "open"` looks like a comparison in Python, but it makes a piece of SQL. The database does the filtering.
- `session.scalars(query)` gives the objects. `.all()` makes a list of them, `.first()` takes one or `None`.
- `session.get(Order, 1)` finds one row by its primary key, or gives `None`.

Not every question is about whole objects. Sums and counts work as in SQL, and then the result is rows:

```py run
with Session(engine) as session:
    query = (select(Trader.name, func.count(Order.order_id).label("orders"), func.sum(Order.qty).label("shares"))
             .join(Order, Order.trader_id == Trader.trader_id)
             .group_by(Trader.name)
             .order_by(Trader.name))
    for row in session.execute(query):
        print(row.name, row.orders, row.shares)

print(seen[0])
```
```out
Asha 1 50
Ben 3 130
SELECT traders.name, count(orders.order_id) AS orders, sum(orders.qty) AS shares FROM traders JOIN orders ON orders.trader_id = traders.trader_id GROUP BY traders.name ORDER BY traders.name
```

`scalars` is for one thing per row, `execute` for several values per row. Compare the printed SQL with the Python line by line. Every piece has its place there.

## Relations, and the trap in them

`order.trader` gives the object of the trader, and `trader.orders` the list of the orders. No `JOIN`, no second query to write. It is very comfortable, and here is the price:

```py run
with Session(engine) as session:
    for trader in session.scalars(select(Trader).order_by(Trader.name)):
        print(trader.name, [order.symbol for order in trader.orders])

print(len(seen), "queries")
for query in seen:
    print("  ", query[:60], "...", query[-28:])
```
```out
Asha ['AAPL']
Ben ['AAPL', 'GLD', 'NVDA']
3 queries
   SELECT traders.trader_id, traders.name FROM traders ORDER BY ... raders ORDER BY traders.name
   SELECT orders.order_id AS orders_order_id, orders.trader_id  ... s WHERE ? = orders.trader_id
   SELECT orders.order_id AS orders_order_id, orders.trader_id  ... s WHERE ? = orders.trader_id
```

Three queries for two traders. The first gets the traders. Then every `trader.orders` sends one more, at the moment when it is touched. This is **lazy loading**, and in a loop it is the N+1 problem in disguise. In plain SQL you would have seen the query inside the loop. Here a dot is enough.

You say beforehand what you are going to need:

```py run
with Session(engine) as session:
    query = select(Trader).options(selectinload(Trader.orders)).order_by(Trader.name)
    for trader in session.scalars(query):
        print(trader.name, [order.symbol for order in trader.orders])

print(len(seen), "queries")
print(seen[1][-60:])
```
```out
Asha ['AAPL']
Ben ['AAPL', 'GLD', 'NVDA']
2 queries
S orders_status FROM orders WHERE orders.trader_id IN (?, ?)
```

`selectinload` gets all the orders of all the traders with one second query, `WHERE ... IN (...)`. Two queries, for 2 traders or for 2,000. For the other direction, from many orders to their one trader, there is also `joinedload`, which puts a `JOIN` into the first query.

Lazy loading has a second trap. It needs an open session:

```py run
with Session(engine) as session:
    order = session.scalars(select(Order).where(Order.order_id == 1)).one()

print(order.symbol)
try:
    print(order.trader.name)
except Exception as error:
    print(type(error).__name__)
```
```out
AAPL
DetachedInstanceError
```

The symbol was loaded together with the order. The trader was not, and after the `with` block nobody is left to ask for it. Detached means: this object no longer belongs to a session. In a web application this happens when an endpoint returns an object, the session is closed, and only then the answer is built. The way out is the same: load it beforehand. Or turn the object into your answer model while the session is open.

> `relationship(lazy="raise")` turns every forgotten load into an error. A team that sets it finds its N+1 problems in the first test and not in production.

## What the session does for you

You do not write an `UPDATE`. You change the object, and the session notices:

```py run
with Session(engine) as session:
    order = session.get(Order, 1)
    same = session.get(Order, 1)
    print("the same object:", order is same)
    order.qty = 80
    order.symbol = "AAPL"
    session.commit()

for query in seen:
    print("  ", query[:75])
```
```out
the same object: True
   SELECT orders.order_id AS orders_order_id, orders.trader_id AS orders_trade
   UPDATE orders SET qty=? WHERE orders.order_id = ?
```

- The second `get` sent no query. A session holds **one object per row**, so two parts of your program that load order 1 work with the same object.
- Only `qty` is in the `UPDATE`. The symbol was set to what it already was.

Often you need the number of a new row before the task is finished. Then there is `flush`:

```py run
with Session(engine) as session:
    order = Order(trader_id=2, symbol="SPY", qty=5)
    session.add(order)
    session.flush()
    print("number:", order.order_id)
    session.rollback()
    print("in the table:", session.get(Order, 5))
```
```out
number: 5
in the table: None
```

`flush` sends the `INSERT`, and the database chooses a number. But the transaction is still open. After the `rollback` the row is gone. **Flush is "send it", commit is "it counts".** The session also flushes by itself before every query, so that your query sees your own changes.

For a task with several changes, let `begin` do the work. It commits at the end of the block and rolls back after an error:

```py run
def cancel_all(session, trader_id):
    for order in session.scalars(select(Order).where(Order.trader_id == trader_id, Order.status == "open")):
        order.status = "cancelled"

try:
    with Session(engine) as session, session.begin():
        cancel_all(session, 2)
        raise RuntimeError("the line to the exchange broke")
except RuntimeError as error:
    print("error:", error)

with Session(engine) as session:
    print([o.status for o in session.scalars(select(Order).where(Order.trader_id == 2))])
```
```out
error: the line to the exchange broke
['open', 'filled', 'open']
```

Nothing was cancelled half. As a rule: one request, one session, one `begin` around the whole task. A session belongs to one request alone. Never share it between two.

## When plain SQL is better

An ORM is good at loading a few objects, changing them and saving them. It is bad at two things.

**Many rows at once.** `cancel_all` above loads every order, changes it in Python and sends the changes back. For 10,000 orders that is a lot of traffic for one sentence of SQL. You can write this sentence with the same classes:

```py run
with Session(engine) as session, session.begin():
    result = session.execute(update(Order).where(Order.trader_id == 2, Order.status == "open").values(status="cancelled"))
    print(result.rowcount, "orders cancelled")

print(len(seen), "query:", seen[0])
```
```out
2 orders cancelled
1 query: UPDATE orders SET status=? WHERE orders.trader_id = ? AND orders.status = ?
```

**Reports.** Window functions, running sums and as-of joins are possible with SQLAlchemy, but hard to read. Write them as SQL. `text` sends your own query, and `:trader_id` is the placeholder:

```py run
report = text("""
    SELECT symbol, qty, SUM(qty) OVER (ORDER BY order_id) AS running
    FROM orders
    WHERE trader_id = :trader_id
    ORDER BY order_id""")

with Session(engine) as session:
    for row in session.execute(report, {"trader_id": 2}):
        print(row.symbol, row.qty, row.running)
```
```out
AAPL 100 100
GLD 20 120
NVDA 10 130
```

Values still go in as placeholders, never with an f-string. A stored procedure is called the same way, with `text("EXEC dbo.daily_report @day = :day")`.

You do not have to choose one way for the whole project. Classes for the daily work, SQL for the reports, both in the repository.

**In an interview** the question is often: "What are the drawbacks of an ORM?" Name the N+1 problem through lazy loading and how you prevent it, say that you switch on the log of the queries (`create_engine(..., echo=True)`) while you develop, and that you write bulk changes and reports as SQL. Whoever only says "it is slow" has not used one.

# Practice

## A table for the alerts
easy | 6 | mapped_column, NULL
part: A class for each table

Finish the class `PriceAlert` for the table `price_alerts`. It has these columns:

- `alert_id`, a whole number, the primary key
- `symbol`, a text of at most 10 characters, never empty
- `price_cents`, a whole number, never empty
- `note`, a text that may be empty (`NULL`)
- `active`, `True` for new alerts if nobody says anything else

```py given
from sqlalchemy import String, create_engine, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import DeclarativeBase, Mapped, Session, mapped_column
from sqlalchemy.pool import StaticPool
class Base(DeclarativeBase):
    pass
```
```py starter
class PriceAlert(Base):
    __tablename__ = "price_alerts"
    alert_id: Mapped[int] = mapped_column(primary_key=True)
```
```py tests
engine = create_engine("sqlite://", poolclass=StaticPool); Base.metadata.create_all(engine)
def store(**values): s = Session(engine); s.add(PriceAlert(**values)); s.commit(); s.close(); return "stored"
def attempt(**values): result = ["refused"]; exec("try: result[0] = store(**values)\nexcept IntegrityError: pass"); return result[0]
sorted(PriceAlert.__table__.columns.keys()) == ["active", "alert_id", "note", "price_cents", "symbol"]
attempt(symbol="AAPL", price_cents=20000) == "stored"
attempt(symbol="GLD", price_cents=18000, note="from the phone", active=False) == "stored"
attempt(symbol="GLD") == "refused"
attempt(price_cents=18000) == "refused"
[(a.alert_id, a.symbol, a.note, a.active) for a in Session(engine).scalars(select(PriceAlert).order_by(PriceAlert.alert_id))] == [(1, "AAPL", None, True), (2, "GLD", "from the phone", False)]
PriceAlert.__table__.c.symbol.type.length == 10
```

### Question
What stands in the square brackets of `Mapped[...]` for a column that may be `NULL`, and what for the others?

### Logic
1. `Mapped[str]` and `Mapped[int]` are never empty.
2. For `note` write `Mapped[str | None]`.
3. A length and a default go into `mapped_column(...)`: `String(10)` and `default=True`.
4. A column that needs nothing more has no `=` part: `price_cents: Mapped[int]`.

### Code
```py
class PriceAlert(Base):
    __tablename__ = "price_alerts"
    alert_id: Mapped[int] = mapped_column(primary_key=True)
    symbol: Mapped[str] = mapped_column(String(10))
    price_cents: Mapped[int]
    note: Mapped[str | None]
    active: Mapped[bool] = mapped_column(default=True)
```
`default` is filled in by Python. An import that writes to the table without your class does not get it. For a default in the database itself there is `server_default`.

## The column that does not arrive
easy | 4 | create_all, tables
kind: choice
part: A class for each table

You add `venue: Mapped[str | None]` to the class `Order` and start the application. `Base.metadata.create_all(engine)` runs without an error. The first page that shows orders fails with "no such column: orders.venue". Why?

```choices
+ `create_all` only makes tables that do not exist yet | `orders` was there, so it was left as it is. The new column needs an `ALTER TABLE`.
- The new column has to be the last one in the class | The order in the class does not matter. The queries name every column.
- `venue` may be `NULL`, and such columns are made later | A column that may be empty is a normal column. It is made together with its table.
- The session still has an old copy of the class | The class in your program is new. That is why the query asks for `venue`, and the database does not know it.
```

### Question
There are two places that describe the table: your class and the database. Which of them did the new line change?

### Logic
1. The class is new, so SQLAlchemy writes `orders.venue` into every query.
2. `create_all` looks whether a table called `orders` exists. It does, so nothing happens.
3. The table keeps its old columns.

### Code
On your own machine you delete the test database and start again. With real data you write a migration: a small script that changes the table and keeps the rows.

## The biggest open orders
medium | 8 | select, where, order_by
part: Questions with select

Write `biggest_open(session, symbol, n)`. It gives a list of the `n` biggest open orders in a symbol, the biggest first. If two have the same quantity, the one with the smaller `order_id` comes first. The filtering is done by the database.

```py given
from sqlalchemy import Index, String, create_engine, event, select
from sqlalchemy.orm import DeclarativeBase, Mapped, Session, mapped_column
from sqlalchemy.pool import StaticPool
class Base(DeclarativeBase): pass
class Order(Base):
    __tablename__ = "orders"
    __table_args__ = (Index("ix_orders", "symbol", "status", "qty"),)
    order_id: Mapped[int] = mapped_column(primary_key=True)
    symbol: Mapped[str] = mapped_column(String(10))
    qty: Mapped[int]
    status: Mapped[str] = mapped_column(String(10), default="open")
engine = create_engine("sqlite://", poolclass=StaticPool)
Base.metadata.create_all(engine)
with Session(engine) as session:
    session.add_all([Order(symbol="AAPL", qty=q, status=s) for q, s in [(50, "open"), (900, "filled"), (100, "open"), (70, "open"), (100, "open")]])
    session.add_all([Order(symbol="GLD", qty=500), Order(symbol="NVDA", qty=20, status="cancelled")])
    session.commit()
```
```py starter
def biggest_open(session, symbol, n):
    query = select(Order)
    return session.scalars(query).all()
```
```py tests
def ids(symbol, n): return [o.order_id for o in biggest_open(Session(engine), symbol, n)]
def rows_read(symbol, n): seen = []; hook = lambda *a: seen.append(a[2]); event.listen(engine, "before_cursor_execute", hook); ids(symbol, n); event.remove(engine, "before_cursor_execute", hook); return seen
ids("AAPL", 2) == [3, 5]
ids("AAPL", 3) == [3, 5, 4]
ids("AAPL", 10) == [3, 5, 4, 1]
ids("GLD", 1) == [6]
ids("NVDA", 5) == []
("LIMIT" in rows_read("AAPL", 2)[0]) == True
```

### Question
Write the query in SQL first. Which piece of `select` belongs to each part of it?

### Logic
1. Two conditions in `where`: the symbol and the status.
2. `order_by(Order.qty.desc(), Order.order_id)`: big ones first, then the smaller number.
3. `.limit(n)` lets the database stop after `n` rows.
4. `session.scalars(query).all()` gives the list.

### Code
```py
def biggest_open(session, symbol, n):
    query = (select(Order)
             .where(Order.symbol == symbol, Order.status == "open")
             .order_by(Order.qty.desc(), Order.order_id)
             .limit(n))
    return session.scalars(query).all()
```
With `[:n]` at the end instead of `.limit(n)` the result is the same, but every open order travels to your program first.

## Who does the filtering
easy | 4 | select, where
kind: choice
part: Questions with select

The table `orders` has two million rows. An AI tool has written this line for the orders of Ben:

```py
mine = [o for o in session.scalars(select(Order)) if o.trader_id == 2]
```

The result is right. What is wrong with it?

```choices
+ All two million rows travel to the program, for the few of Ben | The condition stands in Python, so the database never hears of it. It belongs into `where`.
- `o.trader_id == 2` makes a piece of SQL and is always true | That holds for the class, `Order.trader_id`. Here `o` is an object, and its number is compared normally.
- It sends one query for each order in the table | It is one single query. The trouble is the size of its answer.
- Nothing, SQLAlchemy moves the condition into the query | It cannot look into your `if`. It sends exactly what you gave to `select`.
```

### Question
Which part of this line is sent to the database, and which part runs in Python?

### Logic
1. Sent is `select(Order)`: every order there is.
2. The `if` runs in your program, once for each object that has arrived.
3. `select(Order).where(Order.trader_id == 2)` would have sent the condition along.

### Code
On your laptop with 40 test rows both ways are equally quick. That is why you should look at the queries and not at the clock.

## The slow list of traders
hard | 10 | lazy loading, selectinload
part: Relations, and the trap in them

`overview(session)` gives a list of `(name, number of open orders, last symbol)`, sorted by name. The last symbol is the one of the order with the highest number, or `None` without orders. The result is right, but it sends one query per trader. Change it so that at most two queries are sent, for any number of traders.

```py given
from sqlalchemy import ForeignKey, String, create_engine, event, func, select
from sqlalchemy.orm import DeclarativeBase, Mapped, Session, joinedload, mapped_column, relationship, selectinload
from sqlalchemy.pool import StaticPool
class Base(DeclarativeBase): pass
class Trader(Base):
    __tablename__ = "traders"
    trader_id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(30))
    orders: Mapped[list["Order"]] = relationship(back_populates="trader", order_by="Order.order_id")
class Order(Base):
    __tablename__ = "orders"
    order_id: Mapped[int] = mapped_column(primary_key=True)
    trader_id: Mapped[int] = mapped_column(ForeignKey("traders.trader_id"))
    symbol: Mapped[str] = mapped_column(String(10))
    status: Mapped[str] = mapped_column(String(10), default="open")
    trader: Mapped["Trader"] = relationship(back_populates="orders")
def new_engine(extra=0):
    engine = create_engine("sqlite://", poolclass=StaticPool); Base.metadata.create_all(engine)
    with Session(engine) as session:
        session.add_all([Trader(trader_id=1, name="Mia"), Trader(trader_id=2, name="Ben"), Trader(trader_id=3, name="Asha")])
        session.add_all([Order(trader_id=t, symbol=x, status=s) for t, x, s in [(2, "AAPL", "open"), (3, "AAPL", "filled"), (2, "GLD", "filled"), (2, "NVDA", "open")]])
        session.add_all([Trader(trader_id=100 + n, name=f"bot {n:03}", orders=[Order(symbol="SPY")]) for n in range(extra)])
        session.commit()
    return engine
```
```py starter
def overview(session):
    result = []
    for trader in session.scalars(select(Trader).order_by(Trader.name)):
        waiting = [o for o in trader.orders if o.status == "open"]
        last = trader.orders[-1].symbol if trader.orders else None
        result.append((trader.name, len(waiting), last))
    return result
```
```py tests
def counted(engine): seen = []; hook = lambda *a: seen.append(a[2]); event.listen(engine, "before_cursor_execute", hook); s = Session(engine); overview(s); s.close(); event.remove(engine, "before_cursor_execute", hook); return len(seen)
few, many = new_engine(), new_engine(extra=60)
overview(Session(few)) == [("Asha", 0, "AAPL"), ("Ben", 2, "NVDA"), ("Mia", 0, None)]
counted(few) <= 2
len(overview(Session(many))) == 63
overview(Session(many))[-1] == ("bot 059", 1, "SPY")
counted(many) <= 2
```

### Question
At which line does the extra query go out? What can you add to the `select` so that the orders are already there?

### Logic
1. `trader.orders` is loaded when it is touched, once per trader.
2. `selectinload(Trader.orders)` inside `.options(...)` tells SQLAlchemy that you will need them.
3. The loop stays as it is. The orders of all traders arrive with one second query.

### Code
```py
def overview(session):
    result = []
    query = select(Trader).options(selectinload(Trader.orders)).order_by(Trader.name)
    for trader in session.scalars(query):
        waiting = [o for o in trader.orders if o.status == "open"]
        last = trader.orders[-1].symbol if trader.orders else None
        result.append((trader.name, len(waiting), last))
    return result
```
It is one more word in the query, and 64 queries became 2. If you only needed the counts, a `GROUP BY` would be better still, because then no order would have to be loaded at all.

## The closed session
medium | 6 | session, lazy loading
kind: bug
part: Relations, and the trap in them

The page of an order shows the name of its trader. `order_page` fails with a `DetachedInstanceError`. Click the line that causes it, then repair it.

```py given
from sqlalchemy import ForeignKey, String, create_engine, event, func, select
from sqlalchemy.orm import DeclarativeBase, Mapped, Session, joinedload, mapped_column, relationship, selectinload
from sqlalchemy.pool import StaticPool
class Base(DeclarativeBase): pass
class Trader(Base):
    __tablename__ = "traders"
    trader_id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(30))
class Order(Base):
    __tablename__ = "orders"
    order_id: Mapped[int] = mapped_column(primary_key=True)
    trader_id: Mapped[int] = mapped_column(ForeignKey("traders.trader_id"))
    symbol: Mapped[str] = mapped_column(String(10))
    trader: Mapped["Trader"] = relationship()
engine = create_engine("sqlite://", poolclass=StaticPool)
Base.metadata.create_all(engine)
with Session(engine) as session:
    session.add_all([Trader(trader_id=2, name="Ben"), Trader(trader_id=3, name="Asha"), Order(trader_id=2, symbol="AAPL"), Order(trader_id=3, symbol="GLD")])
    session.commit()
```
```py buggy
def load_order(order_id):
    with Session(engine) as session:
        query = select(Order).where(Order.order_id == order_id)  #!bug
        return session.scalars(query).one_or_none()

def order_page(order_id):
    order = load_order(order_id)
    if order is None:
        return "not found"
    return f"{order.symbol}, sent by {order.trader.name}"
```
```py tests
order_page(1) == "AAPL, sent by Ben"
order_page(2) == "GLD, sent by Asha"
order_page(99) == "not found"
from sqlalchemy.orm import object_session
object_session(load_order(1)) == None
load_order(1).symbol == "AAPL"
```

### Question
Which attribute of the order is not a column? When is it read, and is the session still open then?

### Logic
1. `order.symbol` works, because it arrived with the order.
2. `order.trader` is lazy. It would send a query when `order_page` touches it, but the `with` block is over.
3. Ask for the trader in the query itself: `.options(joinedload(Order.trader))`. `selectinload` works too.

### Code
```py
def load_order(order_id):
    with Session(engine) as session:
        query = select(Order).options(joinedload(Order.trader)).where(Order.order_id == order_id)
        return session.scalars(query).one_or_none()

def order_page(order_id):
    order = load_order(order_id)
    if order is None:
        return "not found"
    return f"{order.symbol}, sent by {order.trader.name}"
```
Do not repair it by leaving the session open for ever. Then the error is gone, and in its place you have a connection that never comes back.

## Sent or saved
easy | 4 | flush, commit
kind: match
part: What the session does for you
labels: only in Python | sent, not saved | saved

`order` is a new object. Where does it stand after each of these moments?

```pairs
session.add(order) has run => only in Python | The session remembers it. No query has been sent.
session.flush() has run => sent, not saved | The `INSERT` was sent and the order has a number. The transaction is still open.
you ran a select on orders after session.add(order) => sent, not saved | The session flushes before a query, so that you see your own changes.
session.commit() has run => saved | From now on everybody sees it, also after a restart.
a session.begin() block has ended without an error => saved | `begin` commits at the end of its block.
order = Order(symbol="AAPL") has run => only in Python | The session does not even know it yet.
```

### Question
For each moment ask two things. Has an `INSERT` been sent? And if the power went off now, would the row be there tomorrow?

### Logic
1. `add` only makes a note.
2. `flush` sends. Before a `select` it happens by itself.
3. Only a `commit` saves, and the end of a `begin` block is one.

### Code
If a new row is there for you and for nobody else, you have flushed and not committed. This is the usual reason when a test passes and the page stays empty.

## Replace an order
hard | 11 | session, begin, rollback
part: What the session does for you

A trader wants to change a price. On this desk that means: the old order is cancelled, and a new one is sent. Write `replace(engine, order_id, new_limit)`:

- the old order gets the status `cancelled`
- a new order with the same `symbol` and `qty`, the new `limit_cents`, the status `open`, and `replaces` = the number of the old one
- it returns the number of the new order
- if the old order does not exist or is not `open`, it raises a `ValueError`
- both changes count, or none. A `limit_cents` of 0 or less is refused by the database, and then the old order must still be open

```py given
from sqlalchemy import CheckConstraint, String, create_engine, event, func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import DeclarativeBase, Mapped, Session, mapped_column
from sqlalchemy.pool import StaticPool
class Base(DeclarativeBase): pass
class Order(Base):
    __tablename__ = "orders"
    __table_args__ = (CheckConstraint("limit_cents > 0"),)
    order_id: Mapped[int] = mapped_column(primary_key=True)
    symbol: Mapped[str] = mapped_column(String(10))
    qty: Mapped[int]
    limit_cents: Mapped[int]
    status: Mapped[str] = mapped_column(String(10), default="open")
    replaces: Mapped[int | None]
def new_engine():
    engine = create_engine("sqlite://", poolclass=StaticPool); Base.metadata.create_all(engine)
    with Session(engine) as session:
        session.add_all([Order(symbol="AAPL", qty=100, limit_cents=18700), Order(symbol="GLD", qty=20, limit_cents=21400, status="filled")])
        session.commit()
    return engine
```
```py starter
def replace(engine, order_id, new_limit):
    with Session(engine) as session:
        old = session.get(Order, order_id)
        old.status = "cancelled"
        session.commit()
        new = Order(symbol=old.symbol, qty=old.qty, limit_cents=new_limit)
        session.add(new)
        session.commit()
```
```py tests
def orders(engine): return [(o.order_id, o.symbol, o.qty, o.limit_cents, o.status, o.replaces) for o in Session(engine).scalars(select(Order).order_by(Order.order_id))]
def attempt(engine, *what): result = [None]; exec("try: result[0] = replace(engine, *what)\nexcept Exception as e: result[0] = type(e).__name__"); return result[0]
engine = new_engine()
attempt(engine, 1, 18650) == 3
orders(engine) == [(1, "AAPL", 100, 18700, "cancelled", None), (2, "GLD", 20, 21400, "filled", None), (3, "AAPL", 100, 18650, "open", 1)]
attempt(engine, 2, 21300) == "ValueError"
attempt(engine, 1, 18600) == "ValueError"
attempt(engine, 99, 18600) == "ValueError"
attempt(engine, 3, 0) == "IntegrityError"
orders(engine)[2:] == [(3, "AAPL", 100, 18650, "open", 1)]
len(orders(engine)) == 3
```

### Question
The starter commits twice. What does the table look like when the second half fails? And how do you get the new number without a `commit` in between?

### Logic
1. `with Session(engine) as session, session.begin():` makes one transaction out of the whole block.
2. Load the old order. If it is `None` or its status is not `open`, raise the `ValueError`.
3. Change the status, make the new object with `replaces=order_id`, `session.add(new)`.
4. `session.flush()` sends both. Now `new.order_id` is known.
5. Return the number from inside the block. The `commit` happens when the block is left. An error leads to a `rollback`.

### Code
```py
def replace(engine, order_id, new_limit):
    with Session(engine) as session, session.begin():
        old = session.get(Order, order_id)
        if old is None or old.status != "open":
            raise ValueError("there is no such open order")
        old.status = "cancelled"
        new = Order(symbol=old.symbol, qty=old.qty, limit_cents=new_limit, replaces=order_id)
        session.add(new)
        session.flush()
        return new.order_id
```
With two commits, a refused price leaves the trader without any order. The old one is cancelled, the new one never came. In a quiet test this does not show, because the second half never fails there.

## Cancel everything of one trader
medium | 7 | update, many rows
part: When plain SQL is better

Mia needs an emergency button: `cancel_all(session, trader_id)` sets every `open` order of a trader to `cancelled` and returns how many there were. The version below loads all of them first. Do it with **one** query. The caller commits.

```py given
from sqlalchemy import ForeignKey, String, create_engine, event, func, select, update
from sqlalchemy.orm import DeclarativeBase, Mapped, Session, mapped_column
from sqlalchemy.pool import StaticPool
class Base(DeclarativeBase): pass
class Order(Base):
    __tablename__ = "orders"
    order_id: Mapped[int] = mapped_column(primary_key=True)
    trader_id: Mapped[int]
    status: Mapped[str] = mapped_column(String(10), default="open")
engine = create_engine("sqlite://", poolclass=StaticPool)
Base.metadata.create_all(engine)
with Session(engine) as session:
    session.add_all([Order(trader_id=2) for _ in range(300)] + [Order(trader_id=3), Order(trader_id=2, status="filled")])
    session.commit()
```
```py starter
def cancel_all(session, trader_id):
    orders = session.scalars(select(Order).where(Order.trader_id == trader_id, Order.status == "open")).all()
    for order in orders:
        order.status = "cancelled"
    return len(orders)
```
```py tests
def press(trader_id): seen = []; hook = lambda *a: seen.append(a[2]); event.listen(engine, "before_cursor_execute", hook); s = Session(engine); n = cancel_all(s, trader_id); s.commit(); s.close(); event.remove(engine, "before_cursor_execute", hook); return n, len(seen)
def statuses(trader_id): return dict(tuple(r) for r in Session(engine).execute(select(Order.status, func.count()).where(Order.trader_id == trader_id).group_by(Order.status)))
press(2) == (300, 1)
statuses(2) == {"cancelled": 300, "filled": 1}
statuses(3) == {"open": 1}
press(2) == (0, 1)
press(9) == (0, 1)
def undone(): s = Session(engine); cancel_all(s, 3); s.rollback(); return statuses(3)
undone() == {"open": 1}
```

### Question
Say it as one sentence of SQL. Which part of the sentence is the condition, and what tells you how many rows it has changed?

### Logic
1. `update(Order)` takes a `where` like `select` does, and `values(status="cancelled")` for the new value.
2. Send it with `session.execute(...)`.
3. The result has `rowcount`, the number of changed rows.
4. No `commit` in here. The function that knows the whole task does that.

### Code
```py
def cancel_all(session, trader_id):
    result = session.execute(update(Order)
                             .where(Order.trader_id == trader_id, Order.status == "open")
                             .values(status="cancelled"))
    return result.rowcount
```
It is not only quicker. Between loading and saving, an order can be filled. The single `UPDATE` looks at the status at the moment when it changes the row.

## Classes or SQL
medium | 5 | ORM, SQL
kind: match
part: When plain SQL is better
labels: classes | plain SQL

You have both. Which way fits each task better?

```pairs
load order 17, check it and change its price => classes | One object, one small change. This is what a session is made for.
a report with running sums and ranks per symbol => plain SQL | Window functions are clear in SQL and hard to read in Python pieces.
delete the two million ticks of last year => plain SQL | One `DELETE`, or many small ones. Loading the rows as objects would only cost time.
store a new trader with three alerts => classes | Four objects that belong together. The session sends them in the right order and fills in the numbers.
call a stored procedure of the database team => plain SQL | The logic is already there. You only send `EXEC` with the values.
show one order with its fills on a page => classes | A few rows with a relation. With `selectinload` it is two small queries.
```

### Question
Is it about a few things that your program works with, or about a large amount that only the database has to touch?

### Logic
1. A few objects, loaded, changed, saved: classes.
2. Many rows with the same change: one sentence of SQL.
3. A hard calculation over many rows: SQL, because the data is already there.

### Code
Both kinds belong in the repository. The rest of the program calls `repository.daily_report(day)` and does not know how it is done.
