---
title: Tables for many users
about: Users and roles, an owner for every old row, unique per person, and saying goodbye
minutes: 25
lang: tsql
tables: users, roles, user_roles, sessions
---

Your tables were built for one person. In this module you change them for many. Users and roles get tables of their own, every row that is already there gets an owner, and "each symbol only once" becomes "once per person". The site has data that must not get lost, and it should keep running while you work. That is why the order of the steps matters so much here.

| Word | In plain words |
|---|---|
| constraint | a rule that the database checks on every change |
| `UNIQUE` | a constraint: this value may appear only once in the column |
| `ALTER TABLE` | changes a table that already exists |
| link table | a table that only says which rows of two other tables belong together |
| index | a sorted list that leads to the rows, like the index at the end of a book |
| cascade | when a row is deleted, the rows that belong to it are deleted as well |

## Users, roles and the link between them

The table `users` has one row per person. Its key is a number and not the email address, because people change their address. But the address has to be unique too. People sign in with it, and one address must lead to one person. `UNIQUE` is the rule for this:

```tsql run fails
ALTER TABLE users ADD CONSTRAINT uq_users_email UNIQUE (email);

INSERT INTO users (user_id, email, name, is_active, created_on)
VALUES (6, 'Ben@desk.example', 'Benjamin', 1, '2026-01-13');
```
```out
Msg 2627, Level 14, State 1, Line 3
Violation of UNIQUE KEY constraint 'uq_users_email'. Cannot insert duplicate key in object 'dbo.users'. The duplicate key value is (Ben@desk.example).
The statement has been terminated.
```

- `ADD CONSTRAINT` gives the table a new rule. The rule has a name, `uq_users_email`, and the name is in the error message. So choose one that tells you something.
- The address is taken, also with a capital B. SQL Server ignores capitals when it compares text, unless somebody has set it up differently.
- Your Python code catches this error and answers with a 409: this address is taken.
- If two old rows already share an address, the `ALTER TABLE` is refused. Then clean up first.

Could Python look first whether the address is free, and then insert it? Two people who click at the same moment would both hear "free". Only the database sees both of them. So let Python check for a friendly message, and let the rule in the database decide.

Now the roles. A column `role` in `users` is enough as long as everybody has exactly one. But Mia is an admin and a normal user, and next month there may be an analyst. So the possible roles get a table, `roles`, and a third table says who has which one:

```tsql
CREATE TABLE user_roles (
    user_id INT NOT NULL REFERENCES users (user_id),
    role_id INT NOT NULL REFERENCES roles (role_id),
    PRIMARY KEY (user_id, role_id)
);
```

This is a **link table**. One row means: this user has this role.

- The primary key has two columns. A user may be there many times and a role too, but every pair only once.
- The foreign keys refuse a user or a role that does not exist. A typing mistake such as `amdin` cannot get in.
- To give somebody a role you insert one row. To take it away you delete one row.

To read it, you go from the person to the link, and from the link to the role. That is a `JOIN` two times:

```tsql run
SELECT u.name, r.name AS role
FROM users AS u
JOIN user_roles AS ur ON ur.user_id = u.user_id
JOIN roles AS r ON r.role_id = ur.role_id
ORDER BY u.name, r.name;
```
```out
| name | role |
| Asha | user |
| Ben | user |
| Mia | admin |
| Mia | user |
| Noor | user |
```

Mia is there twice, once for each role. Leo is missing. He has no role yet, so he may do nothing, and that is the safe side.

The backend needs the roles of one person on every request. This is the query behind `require("admin")`:

```tsql run
CREATE PROCEDURE dbo.roles_of
    @user_id INT
AS
SELECT r.name AS role
FROM dbo.user_roles AS ur
JOIN dbo.roles AS r ON r.role_id = ur.role_id
WHERE ur.user_id = @user_id
ORDER BY r.name;
GO
EXEC dbo.roles_of @user_id = 1;
EXEC dbo.roles_of @user_id = 5;
```
```out
| role |
| admin |
| user |
| role |
(no rows)
```

Mia gets two rows, Leo an empty list. Python asks whether `admin` is in the list, and for Leo the answer is no.

## Give every row an owner

This is `price_alerts` from the time when only Mia used the site:

```tsql setup
CREATE TABLE price_alerts (alert_id INT PRIMARY KEY, symbol VARCHAR(10) NOT NULL, direction VARCHAR(5) NOT NULL, price DECIMAL(10,2) NOT NULL);
INSERT INTO price_alerts VALUES (55, 'AAPL', 'above', 200), (62, 'NVDA', 'below', 125), (63, 'GLD', 'below', 180);
GO
```

```tsql run
SELECT alert_id, symbol, direction, price
FROM price_alerts;
```
```out
| alert_id | symbol | direction | price |
| 55 | AAPL | above | 200.00 |
| 62 | NVDA | below | 125.00 |
| 63 | GLD | below | 180.00 |
```

Whose alerts are these? The table cannot say. It needs a column `user_id`. The direct way is refused:

```tsql run fails
ALTER TABLE price_alerts ADD user_id INT NOT NULL;
```
```out
Msg 4901, Level 16, State 1, Line 1
ALTER TABLE only allows columns to be added that can contain nulls, or have a DEFAULT definition specified, or the column being added is an identity or timestamp column, or alternatively if none of the previous conditions are satisfied the table must be empty to allow addition of this column. Column 'user_id' cannot be added to non-empty table 'price_alerts' because it does not satisfy these conditions.
```

A long message for a short reason: the three old rows would have no value in the new column, and `NOT NULL` forbids that. So you go in small steps. Each example below continues where the one before it ended.

**Step 1: add the column, empty for now.**

```tsql run
ALTER TABLE price_alerts ADD user_id INT NULL;
GO
SELECT alert_id, user_id, symbol, price
FROM price_alerts;
```
```out
| alert_id | user_id | symbol | price |
| 55 | NULL | AAPL | 200.00 |
| 62 | NULL | NVDA | 125.00 |
| 63 | NULL | GLD | 180.00 |
```

The old code does not notice the new column and goes on working. `GO` is needed here. The database checks a whole piece before it runs it, and without `GO` it would say that there is no column `user_id`.

```tsql setup
ALTER TABLE price_alerts ADD user_id INT NULL;
GO
```

Now start the new version of your Python code, the one that writes `user_id` into every new alert. From this moment on, no more rows without an owner can appear. Until step 2 is done, Mia does not see her old alerts, so do it right after the start. The module about going live shows how to avoid even this short gap.

**Step 2: fill in the owner of the old rows.**

```tsql run
UPDATE price_alerts
SET user_id = 1
WHERE user_id IS NULL;

SELECT @@ROWCOUNT AS filled;
```
```out
| filled |
| 3 |
```

Until today Mia was the only user, so the old rows are hers. Because of `WHERE user_id IS NULL` you can run this twice without harm: a row that has an owner keeps them. If the table already had a text such as `created_by`, you would fill in one person after the other.

```tsql setup
UPDATE price_alerts SET user_id = 1 WHERE user_id IS NULL;
GO
```

**Step 3: forbid empty values.**

```tsql run fails
ALTER TABLE price_alerts ALTER COLUMN user_id INT NOT NULL;

INSERT INTO price_alerts (alert_id, symbol, direction, price)
VALUES (64, 'TSLA', 'above', 300);
```
```out
Msg 515, Level 16, State 1, Line 3
Cannot insert the value NULL into column 'user_id', table 'practice.dbo.price_alerts'; column does not allow nulls. INSERT fails.
The statement has been terminated.
```

The first statement worked. The `INSERT` plays a forgotten piece of old code that does not know about owners, and it is stopped. That is good news. An error you see today is better than an alert that belongs to nobody.

If some rows are still empty, the `ALTER TABLE` itself fails. Then go back to step 2.

```tsql setup
ALTER TABLE price_alerts ALTER COLUMN user_id INT NOT NULL;
GO
```

**Steps 4 and 5: only owners who exist, and a fast way to their rows.**

```tsql run
ALTER TABLE price_alerts
ADD CONSTRAINT fk_price_alerts_user FOREIGN KEY (user_id) REFERENCES users (user_id);

CREATE INDEX ix_price_alerts_user ON price_alerts (user_id);

SELECT alert_id, symbol FROM price_alerts WHERE user_id = 1;
```
```out
| alert_id | symbol |
| 55 | AAPL |
| 62 | NVDA |
| 63 | GLD |
```

- The foreign key is written after the fact here, with a name. The database also checks the old rows.
- The **index** is a sorted list of the owners. The database looks up user 1 and goes directly to the rows, instead of reading the whole table. From now on nearly every query says `WHERE user_id = ...`, so it is worth it.
- A foreign key does not bring an index with it. You have to create it yourself, and you do it last. SQL Server can refuse to change a column that an index already uses.

AI tools like to offer a shortcut that does it all in one line:

```tsql
ALTER TABLE price_alerts ADD user_id INT NOT NULL DEFAULT 1;
```

`DEFAULT 1` means: if nobody says whose row this is, it is Mia's. The old rows are right at once. But from now on a forgotten owner is no error any more. The alert is stored for the wrong person, and nobody notices. **Never leave a default on the column with the owner.**

## Unique per user

The table `watchlist` has got its column `user_id` in the same way. Mia follows AAPL and NVDA.

```tsql setup
CREATE TABLE watchlist (symbol VARCHAR(10) NOT NULL CONSTRAINT pk_watchlist PRIMARY KEY, user_id INT NOT NULL REFERENCES users (user_id));
INSERT INTO watchlist (user_id, symbol) VALUES (1, 'AAPL'), (1, 'NVDA');
GO
```

Now Ben wants to follow AAPL as well:

```tsql run fails
INSERT INTO watchlist (user_id, symbol) VALUES (2, 'AAPL');
```
```out
Msg 2627, Level 14, State 1, Line 1
Violation of PRIMARY KEY constraint 'pk_watchlist'. Cannot insert duplicate key in object 'dbo.watchlist'. The duplicate key value is (AAPL).
The statement has been terminated.
```

The primary key of this table is still `symbol`, so every symbol may be there once. For one person that was right. For many it means: who comes first gets it. As long as you test with one user, you never see this.

A key cannot be changed. You remove it and make a new one:

```tsql run fails
ALTER TABLE watchlist DROP CONSTRAINT pk_watchlist;
ALTER TABLE watchlist ADD CONSTRAINT pk_watchlist PRIMARY KEY (user_id, symbol);

INSERT INTO watchlist (user_id, symbol) VALUES (2, 'AAPL');
SELECT user_id, symbol FROM watchlist ORDER BY user_id, symbol;

INSERT INTO watchlist (user_id, symbol) VALUES (2, 'AAPL');
```
```out
| user_id | symbol |
| 1 | AAPL |
| 1 | NVDA |
| 2 | AAPL |
Msg 2627, Level 14, State 1, Line 7
Violation of PRIMARY KEY constraint 'pk_watchlist'. Cannot insert duplicate key in object 'dbo.watchlist'. The duplicate key value is (2, AAPL).
The statement has been terminated.
```

- Now the **pair** has to be new. Mia and Ben both follow AAPL.
- The last line is Ben's second click on the same star. The pair `(2, AAPL)` is there already, so it is refused.
- `user_id` stands first in the key. The database keeps the rows sorted by user, and finds the list of Ben quickly.

If nobody gave the old key a name, SQL Server made one up. This query shows it: `SELECT name FROM sys.indexes WHERE object_id = OBJECT_ID('watchlist') AND is_primary_key = 1;`

Go through every `PRIMARY KEY` and every `UNIQUE` in your database with one question: **once on the whole site, or once per person?**

| What | How often | Key or rule |
|---|---|---|
| the email address of a user | once on the site | `UNIQUE (email)` |
| a symbol on a watchlist | once per person | `(user_id, symbol)` |
| the settings of a person | one row per person | `(user_id)` |

## When a user leaves

Asha leaves the company. The first idea is to delete her:

```tsql run fails
DELETE FROM users WHERE user_id = 3;
```
```out
Msg 547, Level 16, State 1, Line 1
The DELETE statement conflicted with the REFERENCE constraint "fk_user_roles_user_id". The conflict occurred in database "practice", table "dbo.user_roles", column 'user_id'.
The statement has been terminated.
```

Other tables point to her, and the database protects them. You could delete all those rows first. But then nobody can say any more who changed a price in January. So people are not deleted, they are **switched off**. That is what `is_active` is for:

```tsql run
UPDATE users SET is_active = 0 WHERE user_id = 3;

SELECT session_id, expires_at FROM sessions WHERE user_id = 3;
```
```out
| session_id | expires_at |
| s-c8e1 | 2026-01-12 17:10:00 |
```

Half of it is missing. The login will refuse her from now on, but she does not have to sign in: her browser still has a session that is good until the evening. It is like crossing a name off the list at the door while the person is already inside. So end her sessions as well, and put both into one procedure. Then nobody can do one and forget the other:

```tsql run
CREATE PROCEDURE dbo.switch_off
    @user_id INT
AS
UPDATE dbo.users SET is_active = 0 WHERE user_id = @user_id;
DELETE FROM dbo.sessions WHERE user_id = @user_id;
GO
EXEC dbo.switch_off @user_id = 3;

SELECT name, is_active FROM users WHERE user_id = 3;
SELECT COUNT(*) AS sessions_left FROM sessions WHERE user_id = 3;
```
```out
| name | is_active |
| Asha | 0 |
| sessions_left |
| 0 |
```

A procedure may hold several statements. Everything up to `GO` belongs to it. When Python calls it, both changes count from `db.commit()` on, or none of them.

Sometimes a real `DELETE` is right, for example for a test account. Then some rows should go along, because they mean nothing without the person. You write this into the foreign key:

```tsql run
CREATE TABLE dashboards (
    user_id INT PRIMARY KEY REFERENCES users (user_id) ON DELETE CASCADE,
    theme VARCHAR(10) NOT NULL
);
INSERT INTO dashboards (user_id, theme) VALUES (1, 'light'), (5, 'dark');

DELETE FROM users WHERE user_id = 5;

SELECT user_id, theme FROM dashboards;
```
```out
| user_id | theme |
| 1 | light |
```

`ON DELETE CASCADE` means: when the user goes, this row goes too. Leo was a test account without any history. His dashboard disappeared with him. Without these words the `DELETE` would have been refused.

Use it for sessions, watchlists and settings. **Never use it for the audit log.** The log says who did what. With a cascade, whoever deletes an admin also deletes the traces of everything this admin did. The refusal is what you want there.

And if a person asks you to remove their data? Overwrite the name and the address, and keep the number:

```tsql run
UPDATE users
SET name = 'Former user', email = CONCAT('user-', user_id, '@deleted.example'), is_active = 0
WHERE user_id = 3;

SELECT user_id, name, email, is_active FROM users WHERE user_id = 3;
```
```out
| user_id | name | email | is_active |
| 3 | Former user | user-3@deleted.example | 0 |
```

`CONCAT` puts texts and numbers together. Old rows still point to user 3, but nobody can read who that was. The number in the address keeps it unique.

> How long which data has to be kept, and when it has to go, is not a technical question. Ask the person who decides this in your company before you build it.

# Practice

## Where does the role go
easy | 4 | roles, link table
kind: choice
part: Users, roles and the link between them

Mia is an admin and a normal user at the same time. Next month there will be analysts too. How do you store who has which role?

```choices
+ A link table with one row per user and role | A new role for somebody is one new row. The foreign keys refuse a role that does not exist.
- One text column in `users`, for example `admin,user` | No rule can look into a text. `amdin` gets stored, and a search for `admin` also finds `no-admin`.
- One column per role: `is_admin`, `is_analyst` and so on | Every new role needs a change of the table and of every query that reads it.
- Two tables, one for admins and one for normal users | Mia would be in both, with two numbers. Which of them owns her alerts?
```

### Question
Think of the day when a fourth role appears. What do you have to change for each of the four ideas? And who notices a typing mistake?

### Logic
1. A person can have many roles, and a role can belong to many people. Such a relation needs a table of its own.
2. Only a column with a foreign key is checked by the database.
3. A new role should be a new row, not a new column.

### Code
The same pattern returns everywhere: users and teams, watchlists and symbols, users and the rules they subscribe to.

## Who is an admin
medium | 7 | JOIN, link table
part: Users, roles and the link between them

Mia asks for a list of everybody who can use the admin page at the moment. Show `name` and `email` of all users who have the role `admin` and are not switched off, sorted by `name`.

```tsql starter
SELECT u.name, u.email
FROM users AS u;
```
```tsql hidden
UPDATE dbo.roles SET name = CASE role_id WHEN 1 THEN 'user' WHEN 2 THEN 'admin' ELSE name END;
```

### Question
The table `users` does not know the roles. Which two tables do you need to get from a person to the word `admin`?

### Logic
1. From `users` to `user_roles` with the number of the user.
2. From there to `roles` with the number of the role.
3. Two conditions: the name of the role is `admin`, and `is_active` is 1.
4. Do not look for `role_id = 1`. The number can be another one in another database, the name is what you mean.

### Code
```tsql
SELECT u.name, u.email
FROM users AS u
JOIN user_roles AS ur ON ur.user_id = u.user_id
JOIN roles AS r ON r.role_id = ur.role_id
WHERE r.name = 'admin' AND u.is_active = 1
ORDER BY u.name;
```
Run this list once a month and show it to somebody who knows the people. It is often longer than everybody thought.

## The change while the site is running
medium | 5 | migration, order
kind: order
part: Give every row an owner

`price_alerts` gets the column `user_id`. The site keeps running, so until you start the new version, the old code goes on adding alerts without an owner. Nobody may see an error, and at the end no alert may be without an owner. Put the steps in order.

```steps
Add the column `user_id`, which may be empty for now
Start the new version of the code, which writes `user_id` into every new alert
Give all alerts that have no owner yet to Mia
Change the column to `NOT NULL`
Add the index on `user_id`
```

### Question
Which step would fail, or leave a gap, if another one had not happened before it?

### Logic
1. The new code writes into the column, so the column has to be there first.
2. As long as the old code runs, new empty rows appear. So fill the gaps after the change of the code, not before.
3. `NOT NULL` is refused while one row is empty.
4. The index comes last, because a column that an index uses may not be changed any more.

### Code
This pattern works for most changes of a table: first allow more, then change the code, then forbid the old way. The word to search for is "expand and contract".

## One line instead of five
medium | 4 | DEFAULT, bugs in AI code
kind: choice
part: Give every row an owner

An AI tool suggests `ALTER TABLE price_alerts ADD user_id INT NOT NULL DEFAULT 1;` and it works at once. Two weeks later, one forgotten piece of code still creates alerts without naming an owner. Ben uses it. What happens?

```choices
+ The alert is stored, and it belongs to Mia | The default fills the gap without a word. Ben misses his alert, and Mia gets a message she never asked for.
- The database refuses the alert | `NOT NULL` alone would do that. The default gives the column a value, so no rule is broken.
- The alert is stored without an owner | `NOT NULL` does not allow this.
- The alert belongs to Ben, because he is signed in | The database does not know who is signed in. Only your Python code does.
```

### Question
The code sends no `user_id`. Which value does the database put there, and who is that?

### Logic
1. The `INSERT` names no owner.
2. The column has a default, so the database takes 1.
3. User 1 is Mia. No rule is broken, so there is no error.

### Code
A default is fine for things such as `is_active` or the time a row was created. For the owner there is no sensible default value, only a wrong one.

## The notes get an owner
medium | 12 | ALTER TABLE, NOT NULL, foreign key, index
part: Give every row an owner
tables: users

The table `notes` has the columns `note_id` and `body`, and all old notes are from Mia (user 1). Change it so that

- there is a column `user_id INT`, and all old notes belong to Mia
- a note without an owner is refused
- a note for a user who does not exist is refused
- there is an index on `user_id` with the name `ix_notes_user`

```tsql setup
CREATE TABLE dbo.notes (note_id INT IDENTITY(1,1) PRIMARY KEY, body NVARCHAR(200) NOT NULL);
INSERT INTO dbo.notes (body) VALUES (N'AAPL looks strong'), (N'Ask about GLD'), (N'NVDA reports on Wednesday');
```
```tsql starter
SELECT * FROM notes;
```
```tsql verify
SELECT note_id, user_id, body FROM dbo.notes ORDER BY note_id;
BEGIN TRY INSERT INTO dbo.notes (body) VALUES (N'Whose is this?'); SELECT 'stored' AS note_without_owner; END TRY BEGIN CATCH SELECT 'refused' AS note_without_owner; END CATCH;
BEGIN TRY INSERT INTO dbo.notes (user_id, body) VALUES (99, N'From nobody'); SELECT 'stored' AS note_for_user_99; END TRY BEGIN CATCH SELECT 'refused' AS note_for_user_99; END CATCH;
BEGIN TRY INSERT INTO dbo.notes (user_id, body) VALUES (2, N'From Ben'); SELECT 'stored' AS note_for_ben; END TRY BEGIN CATCH SELECT 'refused' AS note_for_ben; END CATCH;
SELECT i.name AS index_name, c.name AS first_column FROM sys.indexes i JOIN sys.index_columns ic ON ic.object_id = i.object_id AND ic.index_id = i.index_id JOIN sys.columns c ON c.object_id = ic.object_id AND c.column_id = ic.column_id WHERE i.object_id = OBJECT_ID('dbo.notes') AND ic.key_ordinal = 1 AND i.is_primary_key = 0;
```

### Question
There are three notes already, so the direct way fails. Which steps lead there? Afterwards your table is tested with a note of Ben, a note of nobody and a note of user 99.

### Logic
1. Add the column as `NULL`, then a `GO`.
2. `UPDATE` the rows without an owner to user 1.
3. `ALTER TABLE ... ALTER COLUMN user_id INT NOT NULL`.
4. Add the foreign key with `ALTER TABLE ... ADD CONSTRAINT`.
5. `CREATE INDEX ix_notes_user ON notes (user_id)`.

### Code
```tsql
ALTER TABLE notes ADD user_id INT NULL;
GO
UPDATE notes SET user_id = 1 WHERE user_id IS NULL;

ALTER TABLE notes ALTER COLUMN user_id INT NOT NULL;

ALTER TABLE notes
ADD CONSTRAINT fk_notes_user FOREIGN KEY (user_id) REFERENCES users (user_id);

CREATE INDEX ix_notes_user ON notes (user_id);
```
Save such a script as a file next to your code, with a number: `001_notes_get_an_owner.sql`. Then the test database and the real one get the same change.

## Once per person or once at all
easy | 4 | primary key, UNIQUE
kind: match
part: Unique per user
labels: once on the site | once per person

How often may each of these exist?

```pairs
An email address in `users` => once on the site | People sign in with it. One address has to lead to one person.
A symbol on a watchlist => once per person | Mia and Ben may both follow AAPL, but nobody twice.
The name of a saved filter, such as "morning" => once per person | Nobody should have to look for a name that no other user has taken.
The number of an alert => once on the site | It is in the address `/alerts/57`, and there it must mean exactly one row.
A role with the name `admin` in `roles` => once on the site | With two of them nobody knows which one a check means.
The choice between a light and a dark page => once per person | One row per user, so `user_id` alone is the primary key.
```

### Question
Imagine that Ben and Mia both want the same value. Is that fine, or does it make something unclear?

### Logic
1. Things that identify something for everybody exist once on the site.
2. Things that somebody chose for themselves exist once per person. `user_id` belongs into the key.

### Code
In a database that was built for one person, all these rules look alike. You have to go through them one by one, no tool can know which of them you mean.

## A watchlist for everybody
hard | 14 | primary key, ALTER TABLE
part: Unique per user
tables: users

This `watchlist` still knows only Mia. It has the columns `symbol` and `added_on`, and its primary key `pk_watchlist` is `(symbol)`. Change it so that everybody can have a list: all old rows belong to Mia (user 1), every row needs an owner who exists, two people can follow the same symbol, and nobody can follow it twice.

```tsql setup
CREATE TABLE dbo.watchlist (symbol VARCHAR(10) NOT NULL CONSTRAINT pk_watchlist PRIMARY KEY, added_on DATE NOT NULL);
INSERT INTO dbo.watchlist (symbol, added_on) VALUES ('AAPL', '2026-01-02'), ('NVDA', '2026-01-03'), ('GLD', '2026-01-09');
```
```tsql starter
SELECT * FROM watchlist;
```
```tsql verify
SELECT user_id, symbol, added_on FROM dbo.watchlist ORDER BY user_id, symbol;
BEGIN TRY INSERT INTO dbo.watchlist (user_id, symbol, added_on) VALUES (2, 'AAPL', '2026-01-13'); SELECT 'stored' AS ben_follows_aapl; END TRY BEGIN CATCH SELECT 'refused' AS ben_follows_aapl; END CATCH;
BEGIN TRY INSERT INTO dbo.watchlist (user_id, symbol, added_on) VALUES (2, 'AAPL', '2026-01-14'); SELECT 'stored' AS ben_follows_aapl_twice; END TRY BEGIN CATCH SELECT 'refused' AS ben_follows_aapl_twice; END CATCH;
BEGIN TRY INSERT INTO dbo.watchlist (user_id, symbol, added_on) VALUES (2, 'GLD', '2026-01-14'); SELECT 'stored' AS ben_follows_a_second_symbol; END TRY BEGIN CATCH SELECT 'refused' AS ben_follows_a_second_symbol; END CATCH;
BEGIN TRY INSERT INTO dbo.watchlist (user_id, symbol, added_on) VALUES (99, 'TSLA', '2026-01-14'); SELECT 'stored' AS user_99_follows_tsla; END TRY BEGIN CATCH SELECT 'refused' AS user_99_follows_tsla; END CATCH;
BEGIN TRY INSERT INTO dbo.watchlist (symbol, added_on) VALUES ('TSLA', '2026-01-14'); SELECT 'stored' AS nobody_follows_tsla; END TRY BEGIN CATCH SELECT 'refused' AS nobody_follows_tsla; END CATCH;
SELECT COUNT(*) AS primary_keys FROM sys.indexes WHERE object_id = OBJECT_ID('dbo.watchlist') AND is_primary_key = 1;
```

### Question
Two changes are in this task: the rows need an owner, and the key has to change from `(symbol)` to the pair. Which one has to come first?

### Logic
1. First the owner, in the steps you know: the column as `NULL`, `GO`, the `UPDATE`, then `NOT NULL`. A primary key does not accept a column that may be empty.
2. Then the foreign key to `users`.
3. Remove the old key with `DROP CONSTRAINT pk_watchlist`.
4. Make the new one with `(user_id, symbol)`.

### Code
```tsql
ALTER TABLE watchlist ADD user_id INT NULL;
GO
UPDATE watchlist SET user_id = 1 WHERE user_id IS NULL;

ALTER TABLE watchlist ALTER COLUMN user_id INT NOT NULL;
ALTER TABLE watchlist
ADD CONSTRAINT fk_watchlist_user FOREIGN KEY (user_id) REFERENCES users (user_id);

ALTER TABLE watchlist DROP CONSTRAINT pk_watchlist;
ALTER TABLE watchlist ADD CONSTRAINT pk_watchlist PRIMARY KEY (user_id, symbol);
```
No extra index is needed here. The key starts with `user_id`, so it already leads to the rows of one person.

## Still inside
medium | 7 | sessions, JOIN
part: When a user leaves

Somebody switched off a few users in the past and may have forgotten their sessions. Show `session_id`, `name` and `expires_at` of every session that belongs to a user who is switched off, sorted by `session_id`.

```tsql starter
SELECT s.session_id, s.expires_at
FROM sessions AS s;
```

### Question
A session only knows the number of its user. Where do you find out whether this user is switched off, and what they are called?

### Logic
1. Join `sessions` with `users` on `user_id`.
2. Keep the rows whose `is_active` is 0.
3. Sort by `session_id`.

### Code
```tsql
SELECT s.session_id, u.name, s.expires_at
FROM sessions AS s
JOIN users AS u ON u.user_id = s.user_id
WHERE u.is_active = 0
ORDER BY s.session_id;
```
This list should always be empty. Let `current_user` ask for `is_active` on every request as well. Then a session that was forgotten does no harm.

## Goes along or stays
easy | 4 | cascade, audit log
kind: match
part: When a user leaves
labels: goes along | stays

An account is really deleted. Which rows go along with it, and which have to stay?

```pairs
The sessions of the person => goes along | Nobody may use them any more.
The colours and the layout of their dashboard => goes along | This means nothing without the person.
The line "user 6 changed the role of user 3" in the audit log => stays | The log answers questions about the past. It is worth nothing if lines can disappear.
Their watchlist => goes along | Only they needed it.
The signals that the rules have found => stays | They were worked out for everybody and belong to nobody.
The role `analyst`, which only this person had => stays | The role is a row in `roles`. Only the link in `user_roles` goes.
```

### Question
Ask for each one: does it still mean something when the person is gone? And would somebody want to ask about it next year?

### Logic
1. Settings and lists of the person mean nothing without them: `ON DELETE CASCADE`.
2. A record of what happened is there for others. It stays, and its foreign key refuses the `DELETE`.
3. Shared data has no owner, so nothing happens to it.

### Code
If the audit log refuses the `DELETE`, that is an answer: this account has a history. Switch it off instead.

## Switch off and write it down
medium | 11 | procedure, sessions, audit log
part: When a user leaves
tables: users, sessions

The admin page gets a button "switch off". Write the procedure `dbo.switch_off_user` with the parameters `@user_id INT` and `@actor_id INT`. The actor is the admin who clicked. The procedure

1. sets `is_active` of this user to 0
2. ends all sessions of this user
3. adds a row to `audit`: `actor_id`, `action` with the text `switch_off`, and `target_id`, the user it was about

```tsql setup
CREATE TABLE dbo.audit (log_id INT IDENTITY(1,1) PRIMARY KEY, at DATETIME2 NOT NULL DEFAULT SYSDATETIME(), actor_id INT NOT NULL REFERENCES dbo.users (user_id), action VARCHAR(20) NOT NULL, target_id INT NOT NULL REFERENCES dbo.users (user_id));
```
```tsql starter
CREATE PROCEDURE dbo.switch_off_user
    @user_id INT,
    @actor_id INT
AS
UPDATE dbo.users SET is_active = 0 WHERE user_id = @user_id;
```
```tsql verify
EXEC dbo.switch_off_user @user_id = 2, @actor_id = 1;
EXEC dbo.switch_off_user @actor_id = 1, @user_id = 3;
SELECT user_id, name, is_active FROM dbo.users ORDER BY user_id;
SELECT session_id, user_id FROM dbo.sessions ORDER BY session_id;
SELECT log_id, actor_id, action, target_id FROM dbo.audit ORDER BY log_id;
```

### Question
The first step is there. Which rows does the second one remove, and what does somebody want to read in the log next year?

### Logic
1. The `DELETE` for the sessions needs the same condition as the `UPDATE`: this user, and nobody else.
2. The `INSERT` names three columns. `log_id` and `at`, the time, are filled in by the database.
3. Do not mix up the two numbers. `@actor_id` did it, `@user_id` is who it happened to.

### Code
```tsql
CREATE PROCEDURE dbo.switch_off_user
    @user_id INT,
    @actor_id INT
AS
UPDATE dbo.users SET is_active = 0 WHERE user_id = @user_id;

DELETE FROM dbo.sessions WHERE user_id = @user_id;

INSERT INTO dbo.audit (actor_id, action, target_id)
VALUES (@actor_id, 'switch_off', @user_id);
```
`@actor_id` comes from the session of the admin, never from the page. Otherwise anybody could write into the log that it was Mia.
