---
title: Errors and transactions
about: What really happens after an error, and the template that keeps half-finished work out
minutes: 35
tables: accounts, orders, fills
---
Most T-SQL written without care keeps going after an error. Money is taken from one account and never arrives at the other. This module shows what the server does by default, and the few lines that make it safe.

## An error does not stop the script

```tsql run fails
INSERT INTO dbo.accounts (account_id, owner, cash) VALUES (4, 'Dina', -5);
PRINT 'still running';
INSERT INTO dbo.accounts (account_id, owner, cash) VALUES (5, 'Eli', 5);
SELECT owner, cash FROM dbo.accounts WHERE account_id > 3;
```
```out
Msg 547, Level 16, State 1, Line 1
The INSERT statement conflicted with the CHECK constraint "ck_accounts". The conflict occurred in database "practice", table "dbo.accounts", column 'cash'.
The statement has been terminated.
still running
| owner | cash |
| Eli | 5.00 |
```

The first insert breaks the rule that cash may not be negative. Only this **statement** is undone. The rest of the script runs as if nothing had happened.

The same holds inside a transaction. `COMMIT` then stores the half that worked:

```tsql run fails
BEGIN TRANSACTION;
UPDATE dbo.accounts SET cash = cash + 500 WHERE owner = 'Asha';
UPDATE dbo.accounts SET cash = cash - 500 WHERE owner = 'Ben';
COMMIT;
SELECT owner, cash FROM dbo.accounts ORDER BY owner;
```
```out
Msg 547, Level 16, State 1, Line 3
The UPDATE statement conflicted with the CHECK constraint "ck_accounts". The conflict occurred in database "practice", table "dbo.accounts", column 'cash'.
The statement has been terminated.
| owner | cash |
| Asha | 1500.00 |
| Ben | 250.00 |
| Chen | 75.50 |
```

Ben has only 250, so his update failed. Asha got 500 out of nothing. Postgres would have undone both. Remember this difference if you know Postgres.

## XACT_ABORT

With `SET XACT_ABORT ON`, an error like this ends the whole batch and rolls the transaction back:

```tsql run fails
SET XACT_ABORT ON;
BEGIN TRANSACTION;
UPDATE dbo.accounts SET cash = cash + 500 WHERE owner = 'Asha';
UPDATE dbo.accounts SET cash = cash - 500 WHERE owner = 'Ben';
COMMIT;
GO
SELECT owner, cash FROM dbo.accounts ORDER BY owner;
```
```out
Msg 547, Level 16, State 1, Line 4
The UPDATE statement conflicted with the CHECK constraint "ck_accounts". The conflict occurred in database "practice", table "dbo.accounts", column 'cash'.
| owner | cash |
| Asha | 1000.00 |
| Ben | 250.00 |
| Chen | 75.50 |
```

## TRY and CATCH

An error inside `TRY` jumps to `CATCH`. There, functions tell you what went wrong:

```tsql run
BEGIN TRY
    UPDATE dbo.accounts SET cash = cash - 500 WHERE owner = 'Ben';
    PRINT 'not reached';
END TRY
BEGIN CATCH
    SELECT ERROR_NUMBER() AS number_, ERROR_LINE() AS line_, LEFT(ERROR_MESSAGE(), 60) AS message_;
END CATCH;
```
```out
| number_ | line_ | message_ |
| 547 | 2 | The UPDATE statement conflicted with the CHECK constraint "c |
```

After `CATCH` the script goes on normally. The caller learns **nothing**. A `CATCH` that only prints or logs has swallowed the error.

## The template

```tsql run fails
CREATE PROCEDURE dbo.move_cash @from VARCHAR(20), @to VARCHAR(20), @amount DECIMAL(12,2)
AS
BEGIN
    SET NOCOUNT, XACT_ABORT ON;
    BEGIN TRY
        BEGIN TRANSACTION;
        UPDATE dbo.accounts SET cash = cash - @amount WHERE owner = @from;
        UPDATE dbo.accounts SET cash = cash + @amount WHERE owner = @to;
        COMMIT;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK;
        THROW;
    END CATCH
END;
GO
EXEC dbo.move_cash 'Asha', 'Ben', 100;
EXEC dbo.move_cash 'Ben', 'Asha', 9999;
GO
SELECT owner, cash FROM dbo.accounts ORDER BY owner;
```
```out
Msg 547, Level 16, State 1, Procedure dbo.move_cash, Line 7
The UPDATE statement conflicted with the CHECK constraint "ck_accounts". The conflict occurred in database "practice", table "dbo.accounts", column 'cash'.
| owner | cash |
| Asha | 900.00 |
| Ben | 350.00 |
| Chen | 75.50 |
```

Three parts matter: `XACT_ABORT ON`, a `ROLLBACK` if a transaction is open, and `THROW` without arguments, which passes the original error on to the caller. Put your logging between rollback and `THROW`.

## Your own errors

`THROW number, 'text', state` raises an error of your own. The number must be 50000 or higher, and the statement before it must end with a semicolon. `RAISERROR` is the older form. It does not stop the script, which surprises people.

```tsql run fails
DECLARE @qty INT = -5;
IF @qty <= 0
    THROW 50001, 'Quantity must be above zero.', 1;
PRINT 'not reached';
```
```out
Msg 50001, Level 16, State 1, Line 3
Quantity must be above zero.
```

## Nested transactions do not exist

`BEGIN TRANSACTION` inside a transaction only raises a counter, `@@TRANCOUNT`. Each `COMMIT` lowers it, and only the last one stores anything. A single `ROLLBACK` undoes **everything** and sets the counter to 0, no matter how deep you are.

So a procedure that rolls back also undoes the work of its caller. If you need to undo a part only, set a savepoint:

```tsql run
BEGIN TRANSACTION;
UPDATE dbo.accounts SET cash = cash + 1 WHERE owner = 'Asha';
SAVE TRANSACTION before_ben;
UPDATE dbo.accounts SET cash = cash + 1 WHERE owner = 'Ben';
ROLLBACK TRANSACTION before_ben;
COMMIT;
SELECT owner, cash FROM dbo.accounts ORDER BY owner;
```
```out
| owner | cash |
| Asha | 1001.00 |
| Ben | 250.00 |
| Chen | 75.50 |
```

## Try again

Some errors go away by themselves. A deadlock (error 1205) means that the server picked your transaction as the victim, and running it again usually works. Retry the **whole** transaction, a few times, with a pause. Never retry blindly: a broken rule stays broken, and a repeated insert may be a double trade.

| Setting or function | Meaning |
|---|---|
| `@@TRANCOUNT` | how many `BEGIN TRANSACTION` are open |
| `XACT_STATE()` | 1 can commit, -1 can only roll back, 0 no transaction |
| `ERROR_NUMBER()`, `ERROR_MESSAGE()` | the error, only inside `CATCH` |
| `THROW;` | pass the caught error on |

> Interviewers ask you to write a safe transfer on a whiteboard. They look for three things: the transaction, the rollback in `CATCH`, and that the error reaches the caller.

# Practice

## Count the transactions
easy | 5 | TRANCOUNT, nesting
kind: trace

What are the four printed numbers, and what does Asha have at the end? She starts with 1000 in the visible data.

```tsql trace
BEGIN TRANSACTION;
UPDATE dbo.accounts SET cash = 1 WHERE owner = 'Asha';
BEGIN TRANSACTION;
PRINT @@TRANCOUNT;
UPDATE dbo.accounts SET cash = 2 WHERE owner = 'Asha';
COMMIT;
PRINT @@TRANCOUNT;
ROLLBACK;
PRINT @@TRANCOUNT;
SELECT cash FROM dbo.accounts WHERE owner = 'Asha';
```
```out
2
1
0
| cash |
| 1000.00 |
```

### Question
There is an inner `COMMIT` and an outer `ROLLBACK`. Does the inner one store anything?

### Logic
1. Two times `BEGIN` gives a count of 2.
2. The inner `COMMIT` only lowers the counter to 1. Nothing is stored yet.
3. `ROLLBACK` undoes everything since the **first** `BEGIN` and sets the counter to 0.
4. Asha has her old balance.

### Code
```tsql
PRINT 2;
PRINT 1;
PRINT 0;
SELECT CAST(1000 AS DECIMAL(12,2)) AS cash;
```
So a library procedure with its own `BEGIN` and `COMMIT` gives no guarantee when it is called inside your transaction. It is stored when you commit.

## Money from nowhere
medium | 9 | XACT_ABORT, debugging
kind: bug

The procedure moves money between two accounts. If the second update breaks a rule, the first one stays in place. Click the line that lets this happen, then fix the procedure. It must leave both accounts unchanged when anything fails.

```tsql buggy
CREATE PROCEDURE dbo.move_cash @from VARCHAR(20), @to VARCHAR(20), @amount DECIMAL(12,2)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT OFF;  --!bug
    BEGIN TRANSACTION;
    UPDATE dbo.accounts SET cash = cash + @amount WHERE owner = @to;
    UPDATE dbo.accounts SET cash = cash - @amount WHERE owner = @from;
    COMMIT;
END;
```
```tsql verify
BEGIN TRY EXEC dbo.move_cash 'Ben', 'Asha', 9999; END TRY BEGIN CATCH PRINT 'failed'; END CATCH;
IF @@TRANCOUNT > 0 ROLLBACK;
GO
EXEC dbo.move_cash 'Ben', 'Asha', 8888;
GO
IF @@TRANCOUNT > 0 ROLLBACK;
SELECT owner, cash FROM dbo.accounts ORDER BY owner;
GO
EXEC dbo.move_cash 'Asha', 'Chen', 10;
SELECT owner, cash FROM dbo.accounts ORDER BY owner;
```

### Question
The transaction is there, and still half of it is stored. What does the server do after the failed update?

### Logic
Without `XACT_ABORT`, only the failing statement is undone. The next line is `COMMIT`, and it stores the first update. Switch the setting on, so that any error rolls back the whole transaction.

### Code
```tsql
CREATE PROCEDURE dbo.move_cash @from VARCHAR(20), @to VARCHAR(20), @amount DECIMAL(12,2)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;
    BEGIN TRANSACTION;
    UPDATE dbo.accounts SET cash = cash + @amount WHERE owner = @to;
    UPDATE dbo.accounts SET cash = cash - @amount WHERE owner = @from;
    COMMIT;
END;
```
`OFF` is the default, so leaving the line out has the same effect. Many teams require `SET XACT_ABORT ON` in every procedure that writes.

## The error nobody saw
medium | 11 | CATCH, THROW, debugging
kind: bug

`dbo.pay_fee` takes a fee from an account. When the balance is too small, the caller should get the error, and no transaction may stay open. In fact the caller sees nothing at all. Click the line that hides the error, then fix the procedure.

```tsql buggy
CREATE PROCEDURE dbo.pay_fee @owner VARCHAR(20), @fee DECIMAL(12,2)
AS
BEGIN
    SET NOCOUNT, XACT_ABORT ON;
    BEGIN TRY
        BEGIN TRANSACTION;
        UPDATE dbo.accounts SET cash = cash - @fee WHERE owner = @owner;
        COMMIT;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK;
        PRINT 'could not pay';  --!bug
    END CATCH
END;
```
```tsql verify
DECLARE @r TABLE (step INT, result VARCHAR(20));
BEGIN TRY EXEC dbo.pay_fee 'Asha', 1; INSERT INTO @r VALUES (1, 'ok'); END TRY BEGIN CATCH INSERT INTO @r VALUES (1, CONCAT('error ', ERROR_NUMBER())); END CATCH;
BEGIN TRY EXEC dbo.pay_fee 'Chen', 100000; INSERT INTO @r VALUES (2, 'ok'); END TRY BEGIN CATCH INSERT INTO @r VALUES (2, CONCAT('error ', ERROR_NUMBER())); END CATCH;
SELECT step, result FROM @r ORDER BY step;
SELECT @@TRANCOUNT AS open_transactions;
SELECT owner, cash FROM dbo.accounts ORDER BY owner;
```

### Question
What does the caller know after `CATCH` has printed its line? What would a program see that calls this procedure?

### Logic
A message is not an error. The procedure ends normally, and the program believes that the fee was paid. After cleaning up, raise the original error again.

### Code
```tsql
CREATE PROCEDURE dbo.pay_fee @owner VARCHAR(20), @fee DECIMAL(12,2)
AS
BEGIN
    SET NOCOUNT, XACT_ABORT ON;
    BEGIN TRY
        BEGIN TRANSACTION;
        UPDATE dbo.accounts SET cash = cash - @fee WHERE owner = @owner;
        COMMIT;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK;
        THROW;
    END CATCH
END;
```
Swallowed errors are the most expensive kind. The job is green, the report is empty, and somebody finds out weeks later.

## A transfer you can trust
medium | 14 | transactions, THROW, validation, interview

Write `dbo.transfer @from INT, @to INT, @amount DECIMAL(12,2)`, which moves cash between two account numbers. Errors must reach the caller with these numbers, and in every error case nothing may change:

- `50001` if the amount is missing or not above zero
- `50002` if one of the accounts does not exist
- `50003` if the balance is too small

The checks happen in this order.

```tsql verify
DECLARE @r TABLE (step INT, result INT);
BEGIN TRY EXEC dbo.transfer 1, 3, 40.25; INSERT INTO @r VALUES (1, 0); END TRY BEGIN CATCH INSERT INTO @r VALUES (1, ERROR_NUMBER()); END CATCH;
BEGIN TRY EXEC dbo.transfer 1, 3, 0; INSERT INTO @r VALUES (2, 0); END TRY BEGIN CATCH INSERT INTO @r VALUES (2, ERROR_NUMBER()); END CATCH;
BEGIN TRY EXEC dbo.transfer 1, 3, NULL; INSERT INTO @r VALUES (3, 0); END TRY BEGIN CATCH INSERT INTO @r VALUES (3, ERROR_NUMBER()); END CATCH;
BEGIN TRY EXEC dbo.transfer 1, 77, 1; INSERT INTO @r VALUES (4, 0); END TRY BEGIN CATCH INSERT INTO @r VALUES (4, ERROR_NUMBER()); END CATCH;
BEGIN TRY EXEC dbo.transfer 77, 1, 1; INSERT INTO @r VALUES (5, 0); END TRY BEGIN CATCH INSERT INTO @r VALUES (5, ERROR_NUMBER()); END CATCH;
BEGIN TRY EXEC dbo.transfer 3, 1, 5000; INSERT INTO @r VALUES (6, 0); END TRY BEGIN CATCH INSERT INTO @r VALUES (6, ERROR_NUMBER()); END CATCH;
DECLARE @all DECIMAL(12,2) = (SELECT cash FROM dbo.accounts WHERE account_id = 3);
BEGIN TRY EXEC dbo.transfer 3, 1, @all; INSERT INTO @r VALUES (7, 0); END TRY BEGIN CATCH INSERT INTO @r VALUES (7, ERROR_NUMBER()); END CATCH;
SELECT step, result FROM @r ORDER BY step;
SELECT @@TRANCOUNT AS open_transactions;
SELECT account_id, cash FROM dbo.accounts ORDER BY account_id;
```

### Question
Three problems with three numbers. A transfer to an account that does not exist would otherwise be the nastiest case: the update changes 0 rows, which is no error, and the money is gone.

### Logic
1. Check the amount before you touch anything.
2. Open the transaction. Take the money with **one** update that also demands a sufficient balance.
3. If it changed no row, find out why: the account is missing, or the balance is too small.
4. Give the money to the other account. If that changed no row, the account does not exist.
5. Any error goes to `CATCH`: roll back and pass it on.

### Code
```tsql
CREATE PROCEDURE dbo.transfer @from INT, @to INT, @amount DECIMAL(12,2)
AS
BEGIN
    SET NOCOUNT, XACT_ABORT ON;
    BEGIN TRY
        IF @amount IS NULL OR @amount <= 0
            THROW 50001, 'The amount must be above zero.', 1;

        BEGIN TRANSACTION;

        IF (SELECT COUNT(*) FROM dbo.accounts WITH (UPDLOCK) WHERE account_id IN (@from, @to)) < 2
            THROW 50002, 'Unknown account.', 1;

        UPDATE dbo.accounts SET cash = cash - @amount WHERE account_id = @from AND cash >= @amount;
        IF @@ROWCOUNT = 0
            THROW 50003, 'Not enough cash.', 1;

        UPDATE dbo.accounts SET cash = cash + @amount WHERE account_id = @to;
        COMMIT;
    END TRY
    BEGIN CATCH
        IF @@TRANCOUNT > 0 ROLLBACK;
        THROW;
    END CATCH
END;
```
The balance check is part of the update. Reading the balance first and updating later leaves a gap in which a second transfer can spend the same money.

## One bad row should not stop the rest
hard | 16 | TRY, loops, logging

`dbo.requests` holds payments: `req_id`, `account_id`, `amount` (negative amounts take money away). Apply them one by one in the order of `req_id` by adding `amount` to the cash of the account. If a request fails because of a rule in the database, skip it and write `req_id` and the error number into `dbo.failed_requests`. A request for an unknown account counts as failed with the number 50002. All others must be applied.

```tsql setup
CREATE TABLE dbo.requests (req_id INT PRIMARY KEY, account_id INT NOT NULL, amount DECIMAL(12,2) NULL);
INSERT INTO dbo.requests VALUES (1, 1, -30), (2, 3, -100000), (3, 3, 20), (4, 42, 5), (5, 2, NULL), (6, 2, -10), (7, 3, -5);
CREATE TABLE dbo.failed_requests (req_id INT PRIMARY KEY, error_number INT NOT NULL);
```
```tsql verify
SELECT account_id, cash FROM dbo.accounts ORDER BY account_id;
SELECT req_id, error_number FROM dbo.failed_requests ORDER BY req_id;
SELECT @@TRANCOUNT AS open_transactions;
```
```tsql hidden
DELETE FROM dbo.requests WHERE req_id = 2;
INSERT INTO dbo.requests VALUES (2, 3, -100000);
```

### Question
Request 2 would make the balance negative, 4 has no account, and 5 would set the cash to `NULL`. The other four must go through, and 3 and 7 use the same account as the failed 2.

### Logic
1. Go through the requests in order. A loop over the next larger id is enough.
2. Put each request into its own `TRY`, so that a failure ends only this round.
3. After the update, check that a row was changed. If not, raise your own error.
4. In `CATCH`, write the number into the log and go on.

### Code
```tsql
DECLARE @id INT = 0, @acc INT, @amount DECIMAL(12,2);
WHILE 1 = 1
BEGIN
    SELECT TOP (1) @id = req_id, @acc = account_id, @amount = amount
    FROM dbo.requests WHERE req_id > @id ORDER BY req_id;
    IF @@ROWCOUNT = 0 BREAK;

    BEGIN TRY
        UPDATE dbo.accounts SET cash = cash + @amount WHERE account_id = @acc;
        IF @@ROWCOUNT = 0 THROW 50002, 'Unknown account.', 1;
    END TRY
    BEGIN CATCH
        INSERT INTO dbo.failed_requests (req_id, error_number) VALUES (@id, ERROR_NUMBER());
    END CATCH
END
```
Here a loop is right: each request must succeed or fail alone, and later ones depend on the balance the earlier ones left. Alarm on the number of failures, or the log will fill up unread.
