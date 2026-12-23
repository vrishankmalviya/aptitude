---
title: The database from zero
about: Read, add, change and join rows, what keys are for, and how Python asks
minutes: 30
lang: tsql
tables: users, price_alerts
---

Everything your site must still know tomorrow is in the database: who may sign in, and which alert belongs to whom. In this module you read rows, you add, change and delete them, and you put two tables together. At the end you give a query a name, so that your Python backend can call it. Nearly every change from one user to many starts here, with one more column in a table.

| Word | In plain words |
|---|---|
| table | a sheet with a name and fixed columns, for example `users` |
| row | one line of the sheet, for example one user |
| column | one kind of value, for example `email`. Every row has the same columns |
| query | a question to the database |
| SQL | the language for these questions. T-SQL is the version that SQL Server understands |
| statement | one complete command. It ends with a `;` |

## Rows and columns

The alert desk has a table `users` with one row per person. This query shows it:

```tsql run
SELECT user_id, name, email, is_active
FROM users;
```
```out
| user_id | name | email | is_active |
| 1 | Mia | mia@desk.example | 1 |
| 2 | Ben | ben@desk.example | 1 |
| 3 | Asha | asha@desk.example | 1 |
| 4 | Noor | noor@desk.example | 0 |
| 5 | Leo | leo@desk.example | 1 |
```

- `SELECT` lists the columns you want to see, with a comma between them.
- `FROM` says which table they come from.
- `is_active` is 1 for yes and 0 for no. Noor was switched off.

SQL words are written in capitals by habit. `select` works as well.

At work you type queries into a program such as SQL Server Management Studio. Here the page runs them, and you can change every example: press **Edit**, type, press **Run**. Try `SELECT * FROM users;` first. The star means "all columns". It is good for looking around. In a program you name the columns, so that a new one in the table does not end up in the browser by accident.

The second table is called `price_alerts`. Each row is a wish such as "tell Ben when AAPL is above 195". Most of the time you do not want all rows. `WHERE` picks some of them:

```tsql run
SELECT alert_id, symbol, direction, price
FROM price_alerts
WHERE user_id = 2;
```
```out
| alert_id | symbol | direction | price |
| 56 | MSFT | below | 400.00 |
| 58 | NVDA | above | 140.00 |
| 60 | AAPL | above | 195.00 |
```

- `user_id = 2` is the condition. Only rows for which it is true come back. User 2 is Ben.
- It is one `=`, not two as in Python.
- Numbers stand as they are. Text needs single quotes: `WHERE symbol = 'AAPL'`.
- There is also `<`, `>`, `<=`, `>=`, and `<>` for "is not equal". `AND` and `OR` connect two conditions.

The next line sorts the result:

```tsql run
SELECT alert_id, symbol, price
FROM price_alerts
WHERE direction = 'above'
ORDER BY price DESC, alert_id;
```
```out
| alert_id | symbol | price |
| 55 | AAPL | 200.00 |
| 57 | AAPL | 195.00 |
| 60 | AAPL | 195.00 |
| 58 | NVDA | 140.00 |
| 61 | XOM | 110.00 |
```

- `ORDER BY price` puts the smallest price first. `DESC` turns this around.
- 195 is there twice. Then the second column decides, here `alert_id`.

Without `ORDER BY` the database promises no order at all. The rows can look sorted for a year and then come differently one morning.

Now a value that is special. `fired_at` holds the time when an alert went off. What does it hold while the alert is still waiting? The time is not known yet, and SQL has its own word for this: `NULL`.

```tsql run
SELECT alert_id, symbol, fired_at FROM price_alerts WHERE user_id = 2;

SELECT alert_id FROM price_alerts WHERE user_id = 2 AND fired_at = NULL;

SELECT alert_id FROM price_alerts WHERE user_id = 2 AND fired_at IS NULL;
```
```out
| alert_id | symbol | fired_at |
| 56 | MSFT | 2026-01-08 10:15:00 |
| 58 | NVDA | NULL |
| 60 | AAPL | NULL |
| alert_id |
(no rows)
| alert_id |
| 58 |
| 60 |
```

- The first query shows all three alerts of Ben. Two of them have no time yet.
- The second one finds nothing. `NULL` means "unknown". Is one unknown time equal to another unknown time? The database cannot say yes, and it only returns rows for a yes.
- The third one asks what you mean: `IS NULL`. The opposite is `IS NOT NULL`.

The wrong version gives no error message. The page shows an empty list, and an empty list looks like "there are none". So when a list is empty and should not be, look for `= NULL`.

## Add, change, remove

`INSERT` adds a row:

```tsql run
INSERT INTO price_alerts (alert_id, user_id, symbol, direction, price)
VALUES (63, 2, 'TSLA', 'above', 300);

SELECT alert_id, symbol, direction, price, fired_at
FROM price_alerts
WHERE user_id = 2;
```
```out
| alert_id | symbol | direction | price | fired_at |
| 56 | MSFT | below | 400.00 | 2026-01-08 10:15:00 |
| 58 | NVDA | above | 140.00 | NULL |
| 60 | AAPL | above | 195.00 | NULL |
| 63 | TSLA | above | 300.00 | NULL |
```

- The first brackets name the columns, the second hold the values, in the same order.
- `fired_at` was not mentioned, so it is `NULL`. The new alert is waiting.

In a real database alert 63 stays from now on. On this page every example starts again with the same rows, so you cannot break anything.

`UPDATE` changes rows that are there:

```tsql run
UPDATE price_alerts
SET price = price + 5
WHERE alert_id = 58;

SELECT @@ROWCOUNT AS changed;

SELECT alert_id, symbol, price FROM price_alerts WHERE alert_id = 58;
```
```out
| changed |
| 1 |
| alert_id | symbol | price |
| 58 | NVDA | 145.00 |
```

- `SET` says what the column becomes. On the right you may use the old value. The price was 140.
- `WHERE` says which rows are meant, as in a `SELECT`.
- `@@ROWCOUNT` is the number of rows that the statement before it touched. Ask for it directly after the change, because the next statement gives it a new value.
- `AS changed` gives the column of the result a name.

`DELETE` removes rows. Here it runs twice:

```tsql run
DELETE FROM price_alerts WHERE alert_id = 58;
SELECT @@ROWCOUNT AS deleted;

DELETE FROM price_alerts WHERE alert_id = 58;
SELECT @@ROWCOUNT AS deleted;
```
```out
| deleted |
| 1 |
| deleted |
| 0 |
```

The second time nothing fits, and for the database that is no error. It did what you said: remove all rows with the number 58. If your backend wants to answer with a 404, "no such alert", it has to look at this number.

Now the most expensive mistake in SQL. One line is missing:

```tsql run
UPDATE price_alerts
SET price = 145;

SELECT @@ROWCOUNT AS changed;

SELECT alert_id, user_id, symbol, price FROM price_alerts;
```
```out
| changed |
| 8 |
| alert_id | user_id | symbol | price |
| 55 | 1 | AAPL | 145.00 |
| 56 | 2 | MSFT | 145.00 |
| 57 | 3 | AAPL | 145.00 |
| 58 | 2 | NVDA | 145.00 |
| 59 | 3 | GLD | 145.00 |
| 60 | 2 | AAPL | 145.00 |
| 61 | 4 | XOM | 145.00 |
| 62 | 1 | NVDA | 145.00 |
```

Every alert of every person has the price 145 now. Without `WHERE` all rows are meant, and nobody asks "are you sure?". `DELETE FROM price_alerts;` empties the whole table in the same way.

Three habits protect you:

1. Write a `SELECT` with the same `WHERE` first, and look at the rows.
2. Then turn it into the `UPDATE` or the `DELETE`.
3. Compare `@@ROWCOUNT` with what you expected. An 8 where you expected a 1 is an alarm.

## Keys

Two people can have the same name. So a name cannot tell the database which row you mean. That is why every row gets a number that is used only once, the **primary key**. In `users` it is `user_id`, in `price_alerts` it is `alert_id`. The database guards it:

```tsql run fails
INSERT INTO price_alerts (alert_id, user_id, symbol, direction, price)
VALUES (55, 2, 'TSLA', 'above', 300);
```
```out
Msg 2627, Level 14, State 1, Line 1
Violation of PRIMARY KEY constraint 'pk_price_alerts'. Cannot insert duplicate key in object 'dbo.price_alerts'. The duplicate key value is (55).
The statement has been terminated.
```

The number 55 is taken, so nothing was stored. Look for three things in such a message: the rule that was broken (`PRIMARY KEY`), the table (`dbo.price_alerts`) and the value (`55`). A rule like this is called a constraint. `dbo` is the standard folder for tables in SQL Server. `users` and `dbo.users` are the same table.

An alert also has a `user_id`. That is the number of its owner in the other table. A column that points to another table is a **foreign key**, and its rule is: this number must exist over there.

```tsql run fails
INSERT INTO price_alerts (alert_id, user_id, symbol, direction, price)
VALUES (63, 99, 'TSLA', 'above', 300);
```
```out
Msg 547, Level 16, State 1, Line 1
The INSERT statement conflicted with the FOREIGN KEY constraint "fk_price_alerts_user_id". The conflict occurred in database "practice", table "dbo.users", column 'user_id'.
The statement has been terminated.
```

There is no user 99. The message names the rule (`FOREIGN KEY`), the table where the number is missing (`dbo.users`) and the column.

The rule works in the other direction too. `DELETE FROM users WHERE user_id = 2;` is refused, because three alerts point to Ben. They would belong to nobody.

Both rules are written down when somebody creates the table. Here is a small new one, for notes:

```tsql run
CREATE TABLE notes (
    note_id INT IDENTITY(1,1) PRIMARY KEY,
    user_id INT NOT NULL REFERENCES users (user_id),
    body NVARCHAR(200) NOT NULL
);

INSERT INTO notes (user_id, body) VALUES (2, 'Ask Mia about TSLA');
INSERT INTO notes (user_id, body) VALUES (3, 'GLD is quiet today');

SELECT note_id, user_id, body FROM notes;
```
```out
| note_id | user_id | body |
| 1 | 2 | Ask Mia about TSLA |
| 2 | 3 | GLD is quiet today |
```

- One line per column: its name, its type, its rules.
- `INT` is a whole number. `NVARCHAR(200)` is text with at most 200 characters.
- `IDENTITY(1,1)` lets the database give out the numbers: start with 1, then always 1 more. So the `INSERT` leaves `note_id` out.
- `NOT NULL` means that a value is required.
- `REFERENCES users (user_id)` is the foreign key.

A few more types you will meet: `VARCHAR(10)` for short codes such as a symbol, `DECIMAL(10,2)` for prices, `DATETIME2` for a date with a time, `BIT` for 0 or 1.

## Two tables at once

The list of alerts says "user 2". The page should say "Ben". The name is in the other table, so you use both:

```tsql run
SELECT a.alert_id, u.name, a.symbol, a.price
FROM price_alerts AS a
JOIN users AS u ON u.user_id = a.user_id
ORDER BY a.alert_id;
```
```out
| alert_id | name | symbol | price |
| 55 | Mia | AAPL | 200.00 |
| 56 | Ben | MSFT | 400.00 |
| 57 | Asha | AAPL | 195.00 |
| 58 | Ben | NVDA | 140.00 |
| 59 | Asha | GLD | 180.00 |
| 60 | Ben | AAPL | 195.00 |
| 61 | Noor | XOM | 110.00 |
| 62 | Mia | NVDA | 125.00 |
```

- `JOIN users` adds the second table.
- `ON` says which rows belong together: those with the same `user_id` in both.
- `AS a` and `AS u` give the tables short names. `a.symbol` is the column `symbol` of the alerts. Both tables have a `user_id`, so you have to say which one you mean.

It works like a phone book. The alert only has a number, and the other table tells you whose it is.

Another question you will ask often is "how many per user?":

```tsql run
SELECT user_id, COUNT(*) AS alerts
FROM price_alerts
GROUP BY user_id
ORDER BY user_id;
```
```out
| user_id | alerts |
| 1 | 2 |
| 2 | 3 |
| 3 | 2 |
| 4 | 1 |
```

- `GROUP BY user_id` puts all rows with the same `user_id` on one pile.
- `COUNT(*)` counts the rows of each pile. You get one row per pile.
- After `SELECT` you may only write what the pile has in common, here `user_id`, or something that is counted.

Somebody is missing in this list: user 5, Leo. He has no alert, so there is no pile for him. A `JOIN` would lose him too, because it only keeps rows that find a partner. A `LEFT JOIN` keeps every row of the first table:

```tsql run
SELECT u.name, COUNT(a.alert_id) AS alerts
FROM users AS u
LEFT JOIN price_alerts AS a ON a.user_id = u.user_id
GROUP BY u.user_id, u.name
ORDER BY u.name;
```
```out
| name | alerts |
| Asha | 2 |
| Ben | 3 |
| Leo | 0 |
| Mia | 2 |
| Noor | 1 |
```

Leo found no partner, so the columns of `a` are `NULL` in his row. `COUNT(a.alert_id)` leaves out every `NULL`, and he gets a 0. `COUNT(*)` counts rows, and would say 1.

## A stored procedure

Your backend needs the alerts of one user again and again. You can give this query a name and keep it in the database. That is a **stored procedure**. It is like a function in Python, only that it lives in the database.

```tsql run
CREATE PROCEDURE dbo.alerts_of
    @user_id INT
AS
SELECT alert_id, symbol, direction, price
FROM dbo.price_alerts
WHERE user_id = @user_id
ORDER BY alert_id;
GO
EXEC dbo.alerts_of @user_id = 2;
EXEC dbo.alerts_of @user_id = 3;
```
```out
| alert_id | symbol | direction | price |
| 56 | MSFT | below | 400.00 |
| 58 | NVDA | above | 140.00 |
| 60 | AAPL | above | 195.00 |
| alert_id | symbol | direction | price |
| 57 | AAPL | above | 195.00 |
| 59 | GLD | below | 180.00 |
```

- `@user_id INT` is the parameter, the value that the caller hands over. In T-SQL such names begin with `@`.
- After `AS` comes the query you know. Where the 2 was, there is `@user_id` now.
- `GO` stands on a line of its own. It ends the definition, and what follows is a new piece.
- `EXEC` runs the procedure. The same query gives Ben his rows and Asha hers.

This is how Python calls it. The block is only shown, because it needs a real SQL Server. `pyodbc` is the package that connects the two.

```py
import pyodbc

db = pyodbc.connect(ADDRESS)     # where the database is, from your settings

def alerts_of(user_id):
    rows = db.execute("EXEC dbo.alerts_of @user_id = ?", user_id).fetchall()
    return [{"id": row.alert_id, "symbol": row.symbol, "price": float(row.price)} for row in rows]
```

- `?` is a placeholder. The value travels next to the text, not inside it.
- `fetchall()` gets all rows. Each row has its columns by name, such as `row.symbol`.
- After an `INSERT`, `UPDATE` or `DELETE` you also need `db.commit()`. Without it the change is gone as soon as the connection closes. If a new alert disappears again after a restart, look here first.

**Never glue a value into the text of a query**, not with `+` and not with an f-string:

```py
db.execute(f"SELECT alert_id, user_id, symbol FROM price_alerts WHERE user_id = {text}")     # never do this
```

`text` came from the browser, so a stranger decides what it says. If they send `2 OR 1 = 1`, the database receives this:

```tsql run
SELECT alert_id, user_id, symbol
FROM price_alerts
WHERE user_id = 2 OR 1 = 1;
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

`1 = 1` is true for every row, so the stranger gets the alerts of everybody. This is called **SQL injection**. With a `?`, the same text arrives as a value. It is not a number, so there is an error and no data.

> AI tools often write the f-string version, because it looks tidy. Search your code for `execute(f"` and look at every place you find. A value in curly brackets has to become a `?`.

# Practice

## Who can sign in
easy | 4 | SELECT, WHERE, ORDER BY
part: Rows and columns

The admin page needs a list of the people who can sign in. The query below shows everybody. Add two lines: only users with `is_active` 1, sorted by `name`.

```tsql starter
SELECT name, email
FROM users;
```

### Question
You see the name and the address of every user. Noor was switched off and should not be there. Which line picks rows, and which line sorts them?

### Logic
1. `WHERE` picks the rows. It comes after `FROM`.
2. `is_active` is a number, 1 or 0, so it needs no quotes.
3. `ORDER BY` comes last.
4. The `;` ends the statement, so it moves to the end of the last line.

### Code
```tsql
SELECT name, email
FROM users
WHERE is_active = 1
ORDER BY name;
```
You may use a column in `WHERE` that you do not show. The page does not need to know that there is an `is_active`.

## What is Ben waiting for
easy | 6 | NULL, WHERE, ORDER BY
part: Rows and columns

Ben is user 2. Show `alert_id`, `symbol` and `price` of his alerts that are still waiting, the highest price first. An alert is waiting as long as its `fired_at` is `NULL`.

```tsql starter
SELECT *
FROM price_alerts;
```

### Question
Two things must be true for a row: it belongs to Ben, and it has not gone off yet. How do you ask for a value that is not there?

### Logic
1. Name the three columns instead of the star.
2. Connect the two conditions with `AND`.
3. Ask for the missing time with `IS NULL`. `= NULL` is never true.
4. Highest first is `DESC`.

### Code
```tsql
SELECT alert_id, symbol, price
FROM price_alerts
WHERE user_id = 2 AND fired_at IS NULL
ORDER BY price DESC;
```
In Python you write `is None`, in SQL `IS NULL`. The idea is the same. Only in SQL the wrong way stays silent.

## The bin next to alert 58
easy | 3 | DELETE, WHERE
kind: choice
part: Add, change, remove

Ben clicks the bin next to alert 58. The code of the page was written by an AI tool, and this statement reaches the database:

```tsql
DELETE FROM price_alerts WHERE user_id = 2;
```

What happens?

```choices
+ All three alerts of Ben are deleted | The condition is true for every row with `user_id` 2.
- Only alert 58 is deleted | Nothing in the statement says 58. The database cannot know what was clicked.
- An error, because the number of the alert is missing | For the database this is a complete statement. It has no idea that something was forgotten.
- Ben is deleted from `users` | The statement names `price_alerts`. No other table is touched.
```

### Question
Forget what Ben wanted. Read the condition and go through the rows: for which of them is it true?

### Logic
1. The table is `price_alerts`, so it is about alerts.
2. The condition is `user_id = 2`. Alerts 56, 58 and 60 have this user.
3. All rows that fit are removed.

### Code
The right condition has both: `WHERE alert_id = 58 AND user_id = 2`. The first part says which alert, the second makes sure that it is his. You will meet this pair again in the module about ownership.

## A new alert and a split
medium | 9 | INSERT, UPDATE
part: Add, change, remove

Two things happened this morning. Write one statement for each.

1. Asha (user 3) wants a new alert. It gets the number 90: `MSFT`, `below`, 390.
2. NVDA was split. Every share became four, and the price fell to a quarter. Divide the price of every `NVDA` alert that is still waiting by 4. Alerts that have already gone off stay as they are.

```tsql starter
SELECT * FROM price_alerts;
```
```tsql verify
SELECT alert_id, user_id, symbol, direction, price, fired_at FROM dbo.price_alerts ORDER BY alert_id;
```

### Question
The first task adds one row. The second changes rows that are there. Which rows exactly? After your two statements the whole table is compared.

### Logic
1. `INSERT INTO price_alerts (columns) VALUES (values)`. Leave `fired_at` out, then it is `NULL`.
2. `UPDATE price_alerts SET price = price / 4`. The old price stands on the right.
3. Two conditions belong to it: the symbol, and that the alert is still waiting.
4. You can check yourself with a `SELECT` at the end.

### Code
```tsql
INSERT INTO price_alerts (alert_id, user_id, symbol, direction, price)
VALUES (90, 3, 'MSFT', 'below', 390);

UPDATE price_alerts
SET price = price / 4
WHERE symbol = 'NVDA' AND fired_at IS NULL;
```
Alert 62 went off at 125, before the split. If you change it, the history of the site becomes wrong, and nobody sees why.

## Which rule says no
easy | 5 | primary key, foreign key
kind: match
part: Keys
labels: primary key | foreign key | allowed

The tables hold the users 1 to 5 and the alerts 55 to 62. Leo (user 5) has no alert. Each line is tried on its own. Which rule stops it, or is it allowed?

```pairs
A new alert with the number 56 => primary key | 56 is taken. Every number is used only once.
A new alert 63 for user 42 => foreign key | There is no user 42 it could belong to.
A new alert 63 for Noor, who is switched off => allowed | The key only asks whether user 4 exists. That she was switched off is something your code has to check.
A second alert for Ben with the same symbol and price, number 63 => allowed | The number is new. Everything else may be the same twice.
Deleting Ben from `users` => foreign key | Alerts still point to him.
Deleting Leo from `users` => allowed | Nothing points to him.
Changing the `user_id` of alert 57 to 42 => foreign key | The rule also holds for changes, not only for new rows.
```

### Question
A primary key asks: is this number new? A foreign key asks: does this number exist in the other table? Go through the lines with these two questions.

### Logic
1. For a new alert, check its own number first, then the number of its owner.
2. For a user who is deleted, ask whether alerts still point to them.
3. Nothing else is checked. The keys know nothing about "switched off" or "twice the same wish".

### Code
The keys are the last safety net. They catch what your Python code forgot, also when somebody changes the tables by hand.

## A table for reports
medium | 9 | CREATE TABLE, keys
part: Keys

Users will get a report by mail. Create the table `reports`. The columns are there already, the rules are missing:

- `report_id` is the primary key, and the database gives out the numbers: 1, 2, 3 and so on
- `user_id` is required and must be a user who exists
- `title` is required
- `sent_at` may be empty

```tsql starter
CREATE TABLE reports (
    report_id INT,
    user_id INT,
    title NVARCHAR(80),
    sent_at DATETIME2 NULL
);
```
```tsql verify
BEGIN TRY INSERT INTO dbo.reports (user_id, title) VALUES (1, 'Week 1'), (3, 'Week 1'); END TRY BEGIN CATCH END CATCH;
SELECT report_id, user_id, title, sent_at FROM dbo.reports ORDER BY report_id;
BEGIN TRY INSERT INTO dbo.reports (user_id, title) VALUES (99, 'Week 1'); SELECT 'stored' AS report_for_user_99; END TRY BEGIN CATCH SELECT 'refused' AS report_for_user_99; END CATCH;
BEGIN TRY INSERT INTO dbo.reports (user_id, title) VALUES (NULL, 'Week 1'); SELECT 'stored' AS report_without_user; END TRY BEGIN CATCH SELECT 'refused' AS report_without_user; END CATCH;
BEGIN TRY INSERT INTO dbo.reports (user_id, title) VALUES (1, NULL); SELECT 'stored' AS report_without_title; END TRY BEGIN CATCH SELECT 'refused' AS report_without_title; END CATCH;
SELECT COUNT(*) AS primary_keys FROM sys.indexes WHERE object_id = OBJECT_ID('dbo.reports') AND is_primary_key = 1;
```

### Question
Your table is tested with good and bad rows: two reports that are fine, one for a user who does not exist, one without a user, one without a title. Which words in the definition refuse the bad ones?

### Logic
1. The first column needs two things: `IDENTITY(1,1)` for the numbers and `PRIMARY KEY`.
2. `user_id` needs `NOT NULL`. A foreign key alone lets `NULL` through.
3. `REFERENCES users (user_id)` makes sure that the user exists.
4. `title` needs `NOT NULL`.

### Code
```tsql
CREATE TABLE reports (
    report_id INT IDENTITY(1,1) PRIMARY KEY,
    user_id INT NOT NULL REFERENCES users (user_id),
    title NVARCHAR(80) NOT NULL,
    sent_at DATETIME2 NULL
);
```
A `user_id` that may be `NULL` is a row without an owner. In a site for many people, somebody will ask one day whose row it is, and the table has no answer.

## Names for the admin list
medium | 7 | JOIN
part: Two tables at once

The admin page shows all alerts that are still waiting, but only with the number of the owner. Show `name`, `symbol`, `direction` and `price` instead. Sort by `name`, and for the same name by `alert_id`.

```tsql starter
SELECT a.user_id, a.symbol, a.direction, a.price
FROM price_alerts AS a;
```

### Question
The name is in `users`. What do the two tables have in common, so that the database can put the right rows together?

### Logic
1. Add the second table with `JOIN users AS u`.
2. `ON u.user_id = a.user_id` connects an alert with its owner.
3. Then pick the alerts that wait. `WHERE` comes after the `JOIN`.
4. Sort by `u.name, a.alert_id`.

### Code
```tsql
SELECT u.name, a.symbol, a.direction, a.price
FROM price_alerts AS a
JOIN users AS u ON u.user_id = a.user_id
WHERE a.fired_at IS NULL
ORDER BY u.name, a.alert_id;
```
If you forget the `ON` rule or get it wrong, every alert is paired with several people. A list that is suddenly much longer than the table is the sign for this.

## Alerts per person
medium | 9 | LEFT JOIN, COUNT, GROUP BY
part: Two tables at once

The admin wants to know who uses the alerts. Show `name` and `alerts`, the number of alerts, for every user who is switched on. People without an alert are in the list with a 0. Most alerts first, and for the same number by `name`.

```tsql starter
SELECT u.name
FROM users AS u;
```

### Question
Leo has no alert and must still be in the list. Which table comes first, and what do you count so that he gets a 0 and not a 1?

### Logic
1. Start with `users`, because everybody in it should appear.
2. `LEFT JOIN price_alerts AS a` keeps people without an alert.
3. `WHERE u.is_active = 1` leaves out who was switched off.
4. One pile per person: `GROUP BY u.user_id, u.name`.
5. `COUNT(a.alert_id)` counts only alerts that are there. Give it the name `alerts` with `AS`.
6. You can sort by the new name: `ORDER BY alerts DESC, u.name`.

### Code
```tsql
SELECT u.name, COUNT(a.alert_id) AS alerts
FROM users AS u
LEFT JOIN price_alerts AS a ON a.user_id = u.user_id
WHERE u.is_active = 1
GROUP BY u.user_id, u.name
ORDER BY alerts DESC, u.name;
```
`u.user_id` is in the `GROUP BY` for the day when there are two people called Ben. Without it their alerts would land on the same pile.

## Give the query a name
medium | 8 | stored procedure, parameter
part: A stored procedure
order: yes

The backend needs the waiting alerts of one user. Write the procedure `dbo.waiting_for` with the parameter `@user_id INT`. It returns `alert_id`, `symbol`, `direction` and `price` of the alerts of this user that have not gone off, sorted by `alert_id`.

```tsql starter
CREATE PROCEDURE dbo.waiting_for
    @user_id INT
AS
SELECT alert_id
FROM dbo.price_alerts;
```
```tsql verify
EXEC dbo.waiting_for @user_id = 1;
EXEC dbo.waiting_for @user_id = 99;
EXEC dbo.waiting_for @user_id = 3;
EXEC dbo.waiting_for @user_id = 2;
```

### Question
The shape is there, but at the moment everybody gets the alerts of everybody. Your procedure is called for the users 1, 3 and 2, and for user 99, who does not exist.

### Logic
1. Name the four columns.
2. Two conditions: the owner is `@user_id`, and `fired_at` is `NULL`.
3. Sort by `alert_id`.
4. For user 99 no row fits. The answer is an empty list, not an error.

### Code
```tsql
CREATE PROCEDURE dbo.waiting_for
    @user_id INT
AS
SELECT alert_id, symbol, direction, price
FROM dbo.price_alerts
WHERE user_id = @user_id AND fired_at IS NULL
ORDER BY alert_id;
```
If you write `user_id = 2` in the procedure, it works for Ben, and Asha sees his alerts. That is how "one user is built in" looks in a database.

## Which calls are safe
easy | 4 | placeholders, SQL injection
kind: choice
part: A stored procedure

`symbol` and `user_id` came from the browser. Which of these lines are safe? Pick every one that is right.

```choices
+ `db.execute("EXEC dbo.alerts_of @user_id = ?", user_id)` | The value travels next to the text and stays a value.
- `db.execute(f"EXEC dbo.alerts_of @user_id = {user_id}")` | The f-string puts the text of a stranger into the command, also when it calls a procedure.
- `db.execute("SELECT alert_id FROM price_alerts WHERE symbol = '" + symbol + "'")` | Quotes do not help. The stranger sends a quote as well and goes on writing behind it.
+ `db.execute("SELECT alert_id FROM price_alerts WHERE symbol = ? AND user_id = ?", symbol, user_id)` | Two placeholders, two values, in the same order.
- `db.execute("DELETE FROM price_alerts WHERE symbol = '%s'" % symbol)` | `%` builds the text first, then sends it. That is gluing too.
```

### Question
In which lines is the finished text of the query the same, whatever the stranger sends?

### Logic
1. Look at the text between the quotes. With a `?` in it, the text never changes.
2. `+`, `%` and an f-string build a new text from the value. Then the value can become a part of the command.
3. A procedure does not protect you if the call itself is glued together.

### Code
There is one more reason for `?`: a name such as O'Brien contains a quote. Glued into the text it breaks the query, as a placeholder it works.
