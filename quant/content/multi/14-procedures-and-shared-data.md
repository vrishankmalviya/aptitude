---
title: Procedures, shared data and row-level security
about: Pass the user to every procedure, store shared things once, and add a second lock
minutes: 30
lang: tsql
tables: users, price_alerts, signals, subscriptions
---

Your tables now know whose row is whose. The procedures have to use it. In this module you write procedures that can only touch the rows of one person. You store signals once and still show everybody their own selection, and you keep the layout of a dashboard on the server. At the end the database itself checks the owner a second time, for the day when somebody forgets a `WHERE`.

| Word | In plain words |
|---|---|
| `THROW` | ends a procedure with an error of your own |
| shared data | the same for everybody, so it is stored once |
| subscription | a row that says: this person wants to see this |
| row-level security | the database decides for every row who may see it |
| policy | the rule that switches this on for a table |
| connection pool | open connections to the database that requests borrow one after the other |

## Every procedure takes the user

In the site for one person, `delete_alert` needed the number of the alert and nothing else. Now it also has to know who is asking:

```tsql run fails
CREATE PROCEDURE dbo.delete_alert
    @user_id INT,
    @alert_id INT
AS
SET NOCOUNT ON;

DELETE FROM dbo.price_alerts
WHERE alert_id = @alert_id AND user_id = @user_id;

IF @@ROWCOUNT = 0
    THROW 50404, 'No such alert', 1;
GO
EXEC dbo.delete_alert @user_id = 2, @alert_id = 58;
SELECT alert_id, symbol FROM price_alerts WHERE user_id = 2;

EXEC dbo.delete_alert @user_id = 2, @alert_id = 57;
```
```out
| alert_id | symbol |
| 56 | MSFT |
| 60 | AAPL |
Msg 50404, Level 16, State 1, Procedure dbo.delete_alert, Line 11
No such alert
```

- `@user_id` is the first parameter, in every procedure for personal data, and always with this name. Then you notice at once when it is missing somewhere.
- The `WHERE` has both numbers. You know this pair from the module about ownership.
- `IF @@ROWCOUNT = 0` asks: was nothing deleted? Only then the next statement runs.
- `THROW` stops with an error of your own: a number, a text, and a 1 that you always write. Numbers from 50000 on are free for you. 50404 is there to remind you of the 404.
- `SET NOCOUNT ON` switches off the message "1 row affected" after every step. Put it at the top of every procedure that changes something. `pyodbc` stops reading at the first of these messages and can miss an error that comes after it.

Ben deleted his alert 58. Then he tried 57, which belongs to Asha. He gets the same answer as for an alert that does not exist.

In Python the error becomes a 404. `except` catches what the database reports, and the last `raise` passes on every error that is not yours:

```py
def delete_alert(user_id, alert_id):      # user_id comes from the session, as always
    try:
        db.execute("EXEC dbo.delete_alert @user_id = ?, @alert_id = ?", user_id, alert_id)
        db.commit()
    except pyodbc.Error as error:
        if "(50404)" in str(error):
            raise HTTPException(404, "No such alert")
        raise
```

A procedure can also give back a number, for example 1 for "not found". But the caller has to look at a number, and nobody can overlook an error.

**The user never gets a default.** Look at this version. AI tools write it often, because it is so flexible:

```tsql run
CREATE PROCEDURE dbo.alerts_of
    @user_id INT = NULL
AS
SELECT alert_id, user_id, symbol
FROM dbo.price_alerts
WHERE @user_id IS NULL OR user_id = @user_id;
GO
EXEC dbo.alerts_of;
```
```out
| alert_id | user_id | symbol |
| 55 | 1 | AAPL |
| 56 | 2 | MSFT |
| 57 | 3 | AAPL |
| 58 | 2 | NVDA |
| 59 | 3 | GLD |
| 60 | 2 | AAPL |
| 61 | 4 | XOM |
| 62 | 1 | NVDA |
```

`= NULL` behind the type means: the caller may leave this value out. The condition then says: no user given, so show everything. For a filter such as `@symbol` that is a good pattern. For the owner it turns a forgotten value into a leak.

Without the default, forgetting is harmless. If the parameter is missing, the database refuses the call. If Python hands over `None`, it arrives as `NULL`, no row is equal to `NULL`, and the list is empty.

If the admin needs the alerts of somebody else, give that a procedure of its own, with its own endpoint and a line in the log.

## Work out once, show to many

A rule such as `breakout` looks at the prices and finds a signal. The result is the same for everybody. So the rule runs once, and the signal is stored once. What differs from person to person is the choice: which rules do I want to see? This is in the table `subscriptions`, with one row per user and rule.

```tsql run
SELECT s.signal_id, s.rule_name, s.symbol, s.fired_at
FROM signals AS s
JOIN subscriptions AS sub ON sub.rule_name = s.rule_name
WHERE sub.user_id = 2
ORDER BY s.signal_id;
```
```out
| signal_id | rule_name | symbol | fired_at |
| 902 | volume | NVDA | 2026-01-12 09:40:00 |
| 905 | volume | AAPL | 2026-01-12 11:20:00 |
```

- The two tables are joined by the name of the rule. `signals` has no owner and needs none.
- `WHERE sub.user_id = 2` takes only what Ben has subscribed to, here `volume`. Without this line every signal appears once for each person who subscribed to its rule. If a list suddenly shows everything twice, look here.

The tempting mistake is to give `signals` a `user_id` as well, and to store a copy of every signal for every person. Then

- the table grows with every new user,
- a wrong signal has to be corrected in every copy,
- a new user starts with an empty past,
- the same rule runs once per person and always finds the same.

Before you add a `user_id` to a table, ask: is this about the world, or about a person?

| About the world, stored once | About a person, with `user_id` |
|---|---|
| prices, signals, the list of rules | subscriptions, alerts, watchlist, layout |

Sometimes both meet. "Ben has read signal 902" is personal, although the signal is shared. Then you need a small table with `(user_id, signal_id)`, and the signal itself stays as it is.

## Dashboard settings as JSON

Everybody arranges their dashboard differently: which boxes, in which order, light or dark. That would be many columns, and one more for every new idea. But the database never has to search in these settings. So you can store them as one text in JSON, with one row per person:

```tsql run fails
CREATE TABLE dashboards (
    user_id INT PRIMARY KEY REFERENCES users (user_id) ON DELETE CASCADE,
    layout NVARCHAR(MAX) NOT NULL CHECK (ISJSON(layout) = 1),
    version INT NOT NULL DEFAULT 1
);

INSERT INTO dashboards (user_id, layout)
VALUES (1, N'{"theme": "dark", "boxes": ["alerts", "signals"]}');

INSERT INTO dashboards (user_id, layout)
VALUES (2, N'{"theme": "dark", "boxes": [');
```
```out
Msg 547, Level 16, State 1, Line 10
The INSERT statement conflicted with the CHECK constraint "CK__dashboards__2". The conflict occurred in database "practice", table "dbo.dashboards", column 'layout'.
The statement has been terminated.
```

- `user_id` alone is the primary key, so there is at most one row per person.
- `NVARCHAR(MAX)` is text of any length. The `N` in front of a text keeps letters of all alphabets.
- `CHECK` is a rule you write yourself. `ISJSON(layout) = 1` accepts only text that is complete JSON. The second one was cut off in the middle, so it is refused.
- `version` is needed further down.

Most of the time you do not look inside. Python passes the whole text to the page, and the page knows what to do with it. When you do need one value, `JSON_VALUE` gets it. `$` stands for the whole text, `$.theme` for the field `theme` in it:

```tsql setup
CREATE TABLE dashboards (user_id INT PRIMARY KEY REFERENCES users (user_id) ON DELETE CASCADE, layout NVARCHAR(MAX) NOT NULL CHECK (ISJSON(layout) = 1), version INT NOT NULL DEFAULT 1);
INSERT INTO dashboards (user_id, layout) VALUES (1, N'{"theme": "dark", "boxes": ["alerts", "signals"]}'), (3, N'{"theme": "light", "boxes": ["signals"]}');
GO
```

```tsql run
SELECT user_id, JSON_VALUE(layout, '$.theme') AS theme, version
FROM dashboards
ORDER BY user_id;
```
```out
| user_id | theme | version |
| 1 | dark | 1 |
| 3 | light | 1 |
```

Now saving. The first time there is no row yet, later there is one. So the procedure tries to change the row, and if there was none, it adds one:

```tsql run
CREATE PROCEDURE dbo.save_layout
    @user_id INT,
    @layout NVARCHAR(MAX)
AS
SET NOCOUNT ON;

UPDATE dbo.dashboards
SET layout = @layout, version = version + 1
WHERE user_id = @user_id;

IF @@ROWCOUNT = 0
    INSERT INTO dbo.dashboards (user_id, layout) VALUES (@user_id, @layout);
GO
EXEC dbo.save_layout @user_id = 2, @layout = N'{"theme": "dark"}';
EXEC dbo.save_layout @user_id = 2, @layout = N'{"theme": "light"}';

SELECT user_id, layout, version FROM dashboards WHERE user_id = 2;
```
```out
| user_id | layout | version |
| 2 | {"theme": "light"} | 2 |
```

One problem is left. Mia has the page open twice, at her desk and on her laptop. Both have loaded version 1. She arranges the boxes on the laptop and saves. An hour later she changes the colour at her desk and saves too. The desk sends its old layout, and the work of the morning is gone, without any message.

The cure is the column `version`. The page remembers which version it has loaded and sends it back. The row is only changed if it still has this version:

```tsql run fails
CREATE PROCEDURE dbo.change_layout
    @user_id INT,
    @layout NVARCHAR(MAX),
    @version INT
AS
SET NOCOUNT ON;

UPDATE dbo.dashboards
SET layout = @layout, version = version + 1
WHERE user_id = @user_id AND version = @version;

IF @@ROWCOUNT = 0
    THROW 50409, 'Changed in the meantime', 1;
GO
EXEC dbo.change_layout @user_id = 1, @layout = N'{"theme": "dark", "boxes": ["signals", "alerts"]}', @version = 1;
SELECT layout, version FROM dashboards WHERE user_id = 1;

EXEC dbo.change_layout @user_id = 1, @layout = N'{"theme": "light", "boxes": ["alerts", "signals"]}', @version = 1;
```
```out
| layout | version |
| {"theme": "dark", "boxes": ["signals", "alerts"]} | 2 |
Msg 50409, Level 16, State 1, Procedure dbo.change_layout, Line 13
Changed in the meantime
```

The laptop was first, and the row has version 2 now. The desk still says 1, no row fits, and it gets an error. Python turns 50409 into a 409, and the page asks: "This was changed somewhere else. Load it again?" It is like two people with a printed copy of the same list. The number on the copy shows who has the old one.

## The database checks as well: row-level security

Every procedure has the owner in its `WHERE`. One day somebody writes a new one and forgets it. **Row-level security** is a second lock for this day: the database itself adds the condition to every query on a table. It takes three things.

**First, the connection has to say for whom it works.** You can stick a small note to a connection:

```tsql run
EXEC sp_set_session_context @key = N'user_id', @value = 2;

SELECT CAST(SESSION_CONTEXT(N'user_id') AS INT) AS me;
```
```out
| me |
| 2 |
```

`sp_set_session_context` writes the note, `SESSION_CONTEXT` reads it, and `CAST ... AS INT` makes a number of it. "Session" means the connection to the database here, not the login in the browser.

**Second, a function that answers one question: may this row be seen?** It gets the owner of a row. It returns one row for yes, and no row for no:

```tsql run
CREATE FUNCTION dbo.is_mine (@user_id INT)
RETURNS TABLE
WITH SCHEMABINDING
AS
RETURN SELECT 1 AS ok
       WHERE @user_id = CAST(SESSION_CONTEXT(N'user_id') AS INT);
GO
EXEC sp_set_session_context @key = N'user_id', @value = 2;
SELECT ok FROM dbo.is_mine(2);
SELECT ok FROM dbo.is_mine(3);
```
```out
| ok |
| 1 |
| ok |
(no rows)
```

The connection works for Ben. A row of user 2 is his, a row of user 3 is not. `WITH SCHEMABINDING` has to be there. It makes sure that nobody changes a table the function depends on.

```tsql setup
CREATE FUNCTION dbo.is_mine (@user_id INT)
RETURNS TABLE
WITH SCHEMABINDING
AS
RETURN SELECT 1 AS ok
       WHERE @user_id = CAST(SESSION_CONTEXT(N'user_id') AS INT);
GO
```

**Third, a policy that puts the function on a table:**

```tsql run
CREATE SECURITY POLICY dbo.own_alerts
    ADD FILTER PREDICATE dbo.is_mine(user_id) ON dbo.price_alerts;
GO
SELECT COUNT(*) AS without_a_user FROM price_alerts;

EXEC sp_set_session_context @key = N'user_id', @value = 2;
SELECT alert_id, user_id, symbol FROM price_alerts;

DELETE FROM price_alerts;
SELECT @@ROWCOUNT AS deleted;
```
```out
| without_a_user |
| 0 |
| alert_id | user_id | symbol |
| 56 | 2 | MSFT |
| 58 | 2 | NVDA |
| 60 | 2 | AAPL |
| deleted |
| 3 |
```

- The filter calls the function with the `user_id` of every row. What does not fit is invisible.
- Without a note nobody sees anything. The table looks empty, because no row is equal to `NULL`. Closed unless opened, as with the roles.
- The `SELECT` has no `WHERE`, and Ben still gets only his rows.
- Even the `DELETE` without a `WHERE` removed 3 rows and not 8.

A filter hides rows. It does not stop somebody from adding a row for another person. For that there is the block predicate:

```tsql setup
CREATE SECURITY POLICY dbo.own_alerts
    ADD FILTER PREDICATE dbo.is_mine(user_id) ON dbo.price_alerts;
GO
```

```tsql run fails
ALTER SECURITY POLICY dbo.own_alerts
    ADD BLOCK PREDICATE dbo.is_mine(user_id) ON dbo.price_alerts;
GO
EXEC sp_set_session_context @key = N'user_id', @value = 2;

INSERT INTO price_alerts (alert_id, user_id, symbol, direction, price)
VALUES (63, 3, 'TSLA', 'above', 300);
```
```out
Msg 33504, Level 16, State 1, Line 6
The attempted operation failed because the target object 'practice.dbo.price_alerts' has a block predicate that conflicts with this operation. If the operation is performed on a view, the block predicate might be enforced on the underlying table. Modify the operation to target only the rows that are allowed by the block predicate.
The statement has been terminated.
```

Ben tried to give Asha an alert, and the database refused.

**Where Python writes the note.** Opening a connection takes time, so programs keep some open and lend them to one request after the other. This is a connection pool. The note sticks to the connection, not to the request. If Ben's note is still there when Asha's request gets the connection, she sees his alerts. So write it every time, in the one place where a request gets its connection:

```py
def connection_for(user_id):
    db = pyodbc.connect(ADDRESS)
    db.execute("EXEC sp_set_session_context @key = N'user_id', @value = ?, @read_only = 1", user_id)
    return db
```

`@read_only = 1` locks the note until the connection is closed. After that nobody can change it, not even a statement that somebody has smuggled in.

> Some pools never close a connection, they lend it out again as it is. The one of SQLAlchemy does this. There the second request would get an error because of `@read_only = 1`. Leave it out in this case, and write the note anew for every request.

Two surprises you should know about:

- Jobs that run at night have no user, so they see an empty table. There is no error, only a job that finds nothing. Give such a job a note of its own, and let the function accept it: `OR CAST(SESSION_CONTEXT(N'job') AS INT) = 1`.
- The policy also counts for you. In Management Studio the table looks empty until you write a note.

Keep the owner in every `WHERE` all the same. The policy is the second lock. The first one makes the code readable, and it is still there when somebody switches the second one off.

# Practice

## Anybody's price
easy | 6 | ownership, UPDATE
kind: bug
part: Every procedure takes the user

`dbo.change_price` was written by an AI tool. It takes the user as a parameter, and everything works in the test with one user. Still Ben can change the alerts of Asha with it. Click the line that is wrong, then fix it.

```tsql buggy
CREATE PROCEDURE dbo.change_price
    @user_id INT,
    @alert_id INT,
    @price DECIMAL(10,2)
AS
SET NOCOUNT ON;

UPDATE dbo.price_alerts
SET price = @price
WHERE alert_id = @alert_id;  --!bug

IF @@ROWCOUNT = 0
    THROW 50404, 'No such alert', 1;
```
```tsql verify
DECLARE @r TABLE (step INT, answer VARCHAR(20));
BEGIN TRY EXEC dbo.change_price @user_id = 2, @alert_id = 58, @price = 141; INSERT INTO @r VALUES (1, 'done'); END TRY BEGIN CATCH INSERT INTO @r VALUES (1, CONCAT('error ', ERROR_NUMBER())); END CATCH;
BEGIN TRY EXEC dbo.change_price @user_id = 2, @alert_id = 57, @price = 1; INSERT INTO @r VALUES (2, 'done'); END TRY BEGIN CATCH INSERT INTO @r VALUES (2, CONCAT('error ', ERROR_NUMBER())); END CATCH;
BEGIN TRY EXEC dbo.change_price @user_id = 3, @alert_id = 79, @price = 139; INSERT INTO @r VALUES (3, 'done'); END TRY BEGIN CATCH INSERT INTO @r VALUES (3, CONCAT('error ', ERROR_NUMBER())); END CATCH;
BEGIN TRY EXEC dbo.change_price @user_id = 2, @alert_id = 79, @price = 1; INSERT INTO @r VALUES (4, 'done'); END TRY BEGIN CATCH INSERT INTO @r VALUES (4, CONCAT('error ', ERROR_NUMBER())); END CATCH;
SELECT step, answer FROM @r ORDER BY step;
SELECT alert_id, user_id, price FROM dbo.price_alerts ORDER BY alert_id;
```

### Question
The procedure receives `@user_id`. Where does it use it?

### Logic
1. Read the parameters one by one and look for each of them in the body.
2. `@user_id` is never used. The caller believes that it is checked.
3. The condition needs both numbers. Then somebody else's alert means 0 rows, and the 404 below it works by itself.

### Code
```tsql
CREATE PROCEDURE dbo.change_price
    @user_id INT,
    @alert_id INT,
    @price DECIMAL(10,2)
AS
SET NOCOUNT ON;

UPDATE dbo.price_alerts
SET price = @price
WHERE alert_id = @alert_id AND user_id = @user_id;

IF @@ROWCOUNT = 0
    THROW 50404, 'No such alert', 1;
```
A parameter that is not used gives no warning. When you review procedures, search for `@user_id` and count: once in the head, and at least once in every statement on personal data.

## Switch an alert on again
medium | 9 | procedure, THROW
part: Every procedure takes the user

An alert that has gone off can be switched on again. Then its `fired_at` becomes `NULL`. Write the procedure `dbo.restart_alert` with `@user_id INT` and `@alert_id INT`. It works only for an alert of this user that has gone off. In every other case nothing changes, and it stops with the error 50404 and the text `No such alert`.

```tsql starter
CREATE PROCEDURE dbo.restart_alert
    @user_id INT,
    @alert_id INT
AS
SET NOCOUNT ON;

SELECT alert_id, user_id, fired_at
FROM dbo.price_alerts
WHERE alert_id = @alert_id;
```
```tsql verify
DECLARE @r TABLE (step INT, answer VARCHAR(20));
BEGIN TRY EXEC dbo.restart_alert @user_id = 1, @alert_id = 56; INSERT INTO @r VALUES (1, 'done'); END TRY BEGIN CATCH INSERT INTO @r VALUES (1, CONCAT('error ', ERROR_NUMBER())); END CATCH;
BEGIN TRY EXEC dbo.restart_alert @user_id = 2, @alert_id = 56; INSERT INTO @r VALUES (2, 'done'); END TRY BEGIN CATCH INSERT INTO @r VALUES (2, CONCAT('error ', ERROR_NUMBER())); END CATCH;
BEGIN TRY EXEC dbo.restart_alert @user_id = 2, @alert_id = 58; INSERT INTO @r VALUES (3, 'done'); END TRY BEGIN CATCH INSERT INTO @r VALUES (3, CONCAT('error ', ERROR_NUMBER())); END CATCH;
BEGIN TRY EXEC dbo.restart_alert @user_id = 3, @alert_id = 74; INSERT INTO @r VALUES (4, 'done'); END TRY BEGIN CATCH INSERT INTO @r VALUES (4, CONCAT('error ', ERROR_NUMBER())); END CATCH;
BEGIN TRY EXEC dbo.restart_alert @user_id = 7, @alert_id = 74; INSERT INTO @r VALUES (5, 'done'); END TRY BEGIN CATCH INSERT INTO @r VALUES (5, CONCAT('error ', ERROR_NUMBER())); END CATCH;
SELECT step, answer FROM @r ORDER BY step;
SELECT alert_id, user_id, fired_at FROM dbo.price_alerts ORDER BY alert_id;
```

### Question
One `UPDATE` with three conditions is enough. What do you get for free when a row does not fit?

### Logic
1. `UPDATE dbo.price_alerts SET fired_at = NULL`. In `SET` you write `= NULL`, because here it is not a question.
2. The conditions: this alert, this user, and `fired_at IS NOT NULL`.
3. If `@@ROWCOUNT` is 0, `THROW` with 50404.

### Code
```tsql
CREATE PROCEDURE dbo.restart_alert
    @user_id INT,
    @alert_id INT
AS
SET NOCOUNT ON;

UPDATE dbo.price_alerts
SET fired_at = NULL
WHERE alert_id = @alert_id AND user_id = @user_id AND fired_at IS NOT NULL;

IF @@ROWCOUNT = 0
    THROW 50404, 'No such alert', 1;
```
You could look first and change afterwards. But between the two steps somebody else can change the row. One statement with all conditions has no such gap.

## The export button
medium | 4 | default values, one-user traps
kind: choice
part: Every procedure takes the user

This procedure is left over from the time with one user:

```tsql
CREATE PROCEDURE dbo.export_alerts
    @symbol VARCHAR(10) = NULL,
    @user_id INT = 1
AS
SELECT alert_id, symbol, price
FROM dbo.price_alerts
WHERE user_id = @user_id AND (@symbol IS NULL OR symbol = @symbol);
```

Ben clicks on "Export" for AAPL. The Python code runs `EXEC dbo.export_alerts @symbol = ?` and passes no user. What does Ben get?

```choices
+ The AAPL alerts of Mia | The value that is missing becomes 1, and user 1 is Mia.
- His own AAPL alerts | The procedure cannot know that it is Ben. Nobody told it.
- An error, because the user is missing | Without `= 1` this would happen, and that would be better.
- The AAPL alerts of everybody | That is what the default `NULL` with `@user_id IS NULL OR` does. Here the default is a person.
```

### Question
Which value does `@user_id` have when the caller does not mention it?

### Logic
1. A parameter with a default may be left out.
2. Then it has the value behind the `=`, here 1.
3. The file looks right, with a few alerts for AAPL in it. Ben may not even notice that they are not his.

### Code
Search all your procedures for `@user_id INT =`. Every hit is a place where one user is built in.

## A copy for everybody
easy | 3 | shared data
kind: number
part: Work out once, show to many
answer: 5000000
unit: rows

The rules find 500 signals per trading day, and the site has 40 users. Somebody stores a copy of every signal for every user. How many rows does the table have after a year with 250 trading days?

### Question
How many rows come in on one day? And how many on 250 days?

### Logic
1. One day: 500 signals, 40 copies of each.
2. A year: 250 times as much.

### Code
```py
print(500 * 40 * 250)
```
Stored once, it is 125,000 rows, and the number does not change when ten more people join. The subscriptions of all 40 users are perhaps 200 rows.

## Only what is new for me
medium | 9 | JOIN, subscriptions
part: Work out once, show to many
order: yes

The page of each user asks every few seconds for new signals. Write the procedure `dbo.signals_for` with `@user_id INT` and `@after INT`. It returns `signal_id`, `rule_name` and `symbol` of all signals of the rules this user has subscribed to, but only those with a `signal_id` greater than `@after`. Sort by `signal_id`.

```tsql starter
CREATE PROCEDURE dbo.signals_for
    @user_id INT,
    @after INT
AS
SELECT s.signal_id, s.rule_name, s.symbol
FROM dbo.signals AS s
ORDER BY s.signal_id;
```
```tsql verify
EXEC dbo.signals_for @user_id = 2, @after = 0;
EXEC dbo.signals_for @user_id = 2, @after = 902;
EXEC dbo.signals_for @user_id = 3, @after = 901;
EXEC dbo.signals_for @user_id = 5, @after = 0;
EXEC dbo.signals_for @user_id = 7, @after = 951;
EXEC dbo.signals_for @user_id = 3, @after = 0;
```

### Question
The starter shows every signal to everybody. Which table knows what this user wants to see, and which value connects it with a signal?

### Logic
1. Join `subscriptions` over `rule_name`.
2. Only the subscriptions of `@user_id`. Without this, a signal comes several times.
3. `signal_id > @after`. With `>=` the page would get the last signal again and again.
4. A user without subscriptions gets an empty list.

### Code
```tsql
CREATE PROCEDURE dbo.signals_for
    @user_id INT,
    @after INT
AS
SELECT s.signal_id, s.rule_name, s.symbol
FROM dbo.signals AS s
JOIN dbo.subscriptions AS sub ON sub.rule_name = s.rule_name
WHERE sub.user_id = @user_id AND s.signal_id > @after
ORDER BY s.signal_id;
```
You will need exactly this procedure in the module about live updates.

## In the JSON or in a column
easy | 4 | JSON, table design
kind: match
part: Dashboard settings as JSON
labels: JSON | own column

What can go into the JSON text of the layout, and what needs a column of its own?

```pairs
The order of the boxes on the page => JSON | Only the page reads it, always as a whole.
The user the layout belongs to => own column | It is the key, and it has to point to a user who exists. No foreign key can look into a text.
Light or dark => JSON | A setting for the page. The database never searches for it.
The price at which an alert goes off => own column | A job compares it with every new price. For that it has to be a number the database can search.
Whether the account is switched off => own column | Every login and every request asks for it.
The width of a chart => JSON | Next month there will be three more settings like this, without a change to the table.
```

### Question
Ask for each value: does the database have to search for it, compare it or check it? Or does only the page read it?

### Logic
1. What stands in a `WHERE`, in a `JOIN` or in a key needs a column.
2. What only the page reads, and always all at once, can be JSON.

### Code
A good sign that something has grown out of the JSON: you begin to write `JSON_VALUE` in a `WHERE`. Then give it a column.

## Save without overwriting
medium | 12 | version, conflict
part: Dashboard settings as JSON
tables: users

The page loads a layout together with its version, and sends the version back when it saves. If somebody has no layout yet, the page sends version 0. The starter ignores all this and overwrites. Change `dbo.save_layout`:

- With `@version` 0 it adds the row, as now. A new row has version 1.
- Otherwise it changes the row, but only if the row still has the version `@version`. Then `version` goes up by 1.
- If no row fits, it stops with the error 50409 and the text `Changed in the meantime`.

```tsql setup
CREATE TABLE dbo.dashboards (user_id INT PRIMARY KEY REFERENCES dbo.users (user_id), layout NVARCHAR(MAX) NOT NULL CHECK (ISJSON(layout) = 1), version INT NOT NULL DEFAULT 1);
INSERT INTO dbo.dashboards (user_id, layout, version) VALUES (1, N'{"theme": "dark"}', 4), (3, N'{"theme": "light"}', 1);
```
```tsql starter
CREATE PROCEDURE dbo.save_layout
    @user_id INT,
    @layout NVARCHAR(MAX),
    @version INT
AS
SET NOCOUNT ON;

IF @version = 0
    INSERT INTO dbo.dashboards (user_id, layout) VALUES (@user_id, @layout);
ELSE
    UPDATE dbo.dashboards
    SET layout = @layout
    WHERE user_id = @user_id;
```
```tsql verify
DECLARE @r TABLE (step INT, answer VARCHAR(20));
BEGIN TRY EXEC dbo.save_layout @user_id = 1, @layout = N'{"theme": "laptop"}', @version = 4; INSERT INTO @r VALUES (1, 'saved'); END TRY BEGIN CATCH INSERT INTO @r VALUES (1, CONCAT('error ', ERROR_NUMBER())); END CATCH;
BEGIN TRY EXEC dbo.save_layout @user_id = 1, @layout = N'{"theme": "desk"}', @version = 4; INSERT INTO @r VALUES (2, 'saved'); END TRY BEGIN CATCH INSERT INTO @r VALUES (2, CONCAT('error ', ERROR_NUMBER())); END CATCH;
BEGIN TRY EXEC dbo.save_layout @user_id = 2, @layout = N'{"theme": "first"}', @version = 0; INSERT INTO @r VALUES (3, 'saved'); END TRY BEGIN CATCH INSERT INTO @r VALUES (3, CONCAT('error ', ERROR_NUMBER())); END CATCH;
BEGIN TRY EXEC dbo.save_layout @user_id = 2, @layout = N'{"theme": "second"}', @version = 1; INSERT INTO @r VALUES (4, 'saved'); END TRY BEGIN CATCH INSERT INTO @r VALUES (4, CONCAT('error ', ERROR_NUMBER())); END CATCH;
BEGIN TRY EXEC dbo.save_layout @user_id = 1, @layout = N'{"theme": "again"}', @version = 5; INSERT INTO @r VALUES (5, 'saved'); END TRY BEGIN CATCH INSERT INTO @r VALUES (5, CONCAT('error ', ERROR_NUMBER())); END CATCH;
SELECT step, answer FROM @r ORDER BY step;
SELECT user_id, layout, version FROM dbo.dashboards ORDER BY user_id;
```

### Question
`IF ... ELSE` chooses between adding and changing. What is missing in the `UPDATE`, and how does the caller learn that nothing was saved?

### Logic
1. The `UPDATE` also has to raise the version: `version = version + 1`.
2. Its condition gets a second part: `version = @version`.
3. After the `IF ... ELSE`, `@@ROWCOUNT` holds the number of rows of the statement that ran. After an `INSERT` it is 1.
4. If it is 0, `THROW` with 50409.

### Code
```tsql
CREATE PROCEDURE dbo.save_layout
    @user_id INT,
    @layout NVARCHAR(MAX),
    @version INT
AS
SET NOCOUNT ON;

IF @version = 0
    INSERT INTO dbo.dashboards (user_id, layout) VALUES (@user_id, @layout);
ELSE
    UPDATE dbo.dashboards
    SET layout = @layout, version = version + 1
    WHERE user_id = @user_id AND version = @version;

IF @@ROWCOUNT = 0
    THROW 50409, 'Changed in the meantime', 1;
```
And if two tabs send version 0 at the same time? The primary key refuses the second row. That is an error too, and nothing gets lost.

## A second lock for the watchlist
hard | 14 | row-level security
part: The database checks as well: row-level security
tables: users, watchlist

Protect the table `dbo.watchlist` with row-level security. Both pieces are there, but the function says yes to everything. Change them so that

- a connection with the key `user_id` sees and writes only the rows of this user
- a connection with the key `job` set to 1 sees all rows
- a connection without a key sees nothing
- nobody can add a row for somebody else

```tsql starter
CREATE FUNCTION dbo.may_see (@user_id INT)
RETURNS TABLE
WITH SCHEMABINDING
AS
RETURN SELECT 1 AS ok;
GO
CREATE SECURITY POLICY dbo.own_watchlist
    ADD FILTER PREDICATE dbo.may_see(user_id) ON dbo.watchlist;
```
```tsql verify
EXEC sp_set_session_context N'user_id', NULL; EXEC sp_set_session_context N'job', NULL;
SELECT COUNT(*) AS rows_without_a_key FROM dbo.watchlist;
EXEC sp_set_session_context N'user_id', 2;
SELECT user_id, symbol AS ben_sees FROM dbo.watchlist ORDER BY user_id, symbol;
BEGIN TRY INSERT INTO dbo.watchlist (user_id, symbol, added_on) VALUES (2, 'TSLA', '2026-01-13'); SELECT 'stored' AS ben_adds_for_himself; END TRY BEGIN CATCH SELECT 'refused' AS ben_adds_for_himself; END CATCH;
BEGIN TRY INSERT INTO dbo.watchlist (user_id, symbol, added_on) VALUES (3, 'TSLA', '2026-01-13'); SELECT 'stored' AS ben_adds_for_asha; END TRY BEGIN CATCH SELECT 'refused' AS ben_adds_for_asha; END CATCH;
DELETE FROM dbo.watchlist WHERE symbol = 'AAPL';
EXEC sp_set_session_context N'user_id', 3;
SELECT user_id, symbol AS asha_sees FROM dbo.watchlist ORDER BY user_id, symbol;
EXEC sp_set_session_context N'user_id', NULL; EXEC sp_set_session_context N'job', 1;
SELECT user_id, symbol AS the_job_sees FROM dbo.watchlist ORDER BY user_id, symbol;
```

### Question
The function is asked for every row: may the connection see it? In which two cases is the answer yes?

### Logic
1. Case one: the owner of the row, `@user_id`, is equal to the key `user_id` of the connection.
2. Case two: the key `job` is 1. Connect the two with `OR`.
3. Read a key with `CAST(SESSION_CONTEXT(N'...') AS INT)`. If it was never set, it is `NULL`, and a comparison with `NULL` is never a yes.
4. The policy needs a second line for writing: `ADD BLOCK PREDICATE`. A comma stands between the two lines.

### Code
```tsql
CREATE FUNCTION dbo.may_see (@user_id INT)
RETURNS TABLE
WITH SCHEMABINDING
AS
RETURN SELECT 1 AS ok
       WHERE @user_id = CAST(SESSION_CONTEXT(N'user_id') AS INT)
          OR CAST(SESSION_CONTEXT(N'job') AS INT) = 1;
GO
CREATE SECURITY POLICY dbo.own_watchlist
    ADD FILTER PREDICATE dbo.may_see(user_id) ON dbo.watchlist,
    ADD BLOCK PREDICATE dbo.may_see(user_id) ON dbo.watchlist;
```
The check also lets Ben delete every row with AAPL, without naming an owner. Only his own is gone. The ones of Mia and Asha are still there.

## The night after the policy
medium | 4 | row-level security, jobs
kind: choice
part: The database checks as well: row-level security

A job checks all alerts every night. Since yesterday there is a policy on the table, and the job reports "0 alerts checked". There is no error message. What is the best repair?

```choices
+ The job sets a key of its own, and the function accepts it | The exception is visible in one place and counts for the job only.
- The function also says yes when no user is set | Then every forgotten key opens the table to everybody. This was the case the lock was made for.
- The policy is switched off at night and on again in the morning | For hours nobody is protected, and one crash leaves it open.
- The job runs as user 1, because Mia is the admin | The function compares owners. The job would check the alerts of Mia and no others.
```

### Question
Why does the job see nothing? Look for a repair that does not open the door for anybody else.

### Logic
1. The job has no user, so no row fits.
2. It needs a way in that a normal request can never have by accident.
3. "Forgotten" and "allowed to see everything" must never look the same.

### Code
Before you switch on a policy, make a list of everything that reads the table: endpoints, jobs, reports, the export. Whatever has no user will find nothing the next morning.

## The borrowed connection
medium | 4 | connection pool, session context
kind: choice
part: The database checks as well: row-level security

Ben's request borrows a connection from the pool, writes his number into the context and gives the connection back. This pool lends it out again as it is. Now Asha's request gets the same connection. Somebody forgot to write the context for this address, and the query has no owner in its `WHERE`. What does Asha see?

```choices
+ The alerts of Ben | The note with the 2 is still on the connection.
- Nothing | This would be right for a connection without a note. This one has an old one.
- Her own alerts | Nobody told the database that it is Asha.
- The alerts of everybody | The policy still filters, but for the wrong person.
```

### Question
What does the database know about the person? Where is this written, and who wrote it last?

### Logic
1. The policy looks at the note on the connection, and nowhere else.
2. The last one who wrote it was Ben's request.
3. So the filter works perfectly, for Ben.

### Code
This mistake appears only when several people use the site at the same moment, never in a test with one person. Write the context in the one function that hands out connections, and nobody can forget it.
