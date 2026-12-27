---
title: Database changes
about: Why the database makes deployments dangerous, and how to change it without stopping anything
minutes: 30
---
You can put back an old version of your code in seconds. You cannot do that with a database: the data that arrived in the meantime is there. That is why most really bad deployments have to do with a table.

A change to a table is called a **migration**. It is a small file with SQL, has a number, lies in the repository, and is run **once** on each database, in order. A table in the database remembers which ones were done.

## Two versions at the same time

During a deployment, the old and the new version run next to each other for a while. Both use the same database. So the following ends badly:

```sql
ALTER TABLE orders RENAME COLUMN qty TO quantity;
```

If the migration comes first, the old version breaks, because `qty` is gone. If the code comes first, the new version breaks, because `quantity` is not there yet. **There is no right order.** A change that has to happen at the same moment as the code cannot be done safely at all.

## Expand, move, contract

So you do it in several small steps, and after each one **both** versions work:

| Step | Database | Code |
|---|---|---|
| 1. Expand | Add the new column `quantity`, allowed to be empty | Old code does not notice |
| 2. | | Writes both columns, still reads `qty` |
| 3. Move | Copy the old rows, in small portions | |
| 4. | | Reads `quantity`, still writes both |
| 5. | | Only uses `quantity` |
| 6. Contract | Remove `qty` | Nobody uses it any more |

That is a lot of steps for one name. But each of them is harmless, and up to step 5 you can go back every time. Between the steps there can be days.

Which changes are harmless in **one** step?

| Harmless | Dangerous |
|---|---|
| A new table | Rename a column or table |
| A new column that may be empty | Remove a column that is still used |
| A new index, made with `CONCURRENTLY` | A new column that must not be empty and has no default |
| | Change the type of a large column |

One more thing about large tables: some commands lock the table. If that takes four minutes, nobody can place an order for four minutes. In PostgreSQL, set `lock_timeout`, so that a migration gives up after a few seconds instead of making everybody wait behind it.

## Migrations in the pipeline

The migration is a step of its own, **before** the new code starts. And it runs only once, not on each server:

```ci given
scripts/migrate.sh
migrate.sh needs DATABASE_URL
secret DATABASE_URL
```
```ci run push to main / push to main, migrate.sh fails
on:
  push:
    branches: [main]

concurrency: production

jobs:
  migrate:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - run: ./scripts/migrate.sh
        env:
          DATABASE_URL: ${{ secrets.DATABASE_URL }}

  deploy:
    needs: migrate
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - run: ./scripts/deploy.sh production "$GITHUB_SHA"
```
```out
push to main: success in 0:49
  migrate: success, 0:00 to 0:22
    ok      actions/checkout@v7
    ok      Run ./scripts/migrate.sh
            migrate.sh: done
  deploy: success, 0:22 to 0:49
    ok      actions/checkout@v7
    ok      Run ./scripts/deploy.sh production "$GITHUB_SHA"
            this commit is live on production
  live now: staging v1, production this commit
push to main, migrate.sh fails: failure in 0:15
  migrate: failure, 0:00 to 0:15
    ok      actions/checkout@v7
    failed  Run ./scripts/migrate.sh
            migrate.sh: something went wrong
            Error: Process completed with exit code 1.
  deploy: skipped, migrate was not successful
```

If the migration fails, the old code stays live, and it still fits the database. That works only because the migration is harmless for the old code.

In pull requests you test migrations against a fresh database: run all of them from the first to the last, then the tests. This finds typing errors. It does **not** find that a command takes four minutes with 200 million rows. For that you need a copy with real sizes.

# Practice

## Before or after
medium | 5 | order
kind: order
part: Expand, move, contract

The column `qty` should become `quantity`, without stopping anything. Bring the steps into order.

```steps
Add the column quantity, empty rows allowed
New code writes qty and quantity, and reads qty
Copy qty into quantity for all old rows
New code reads quantity, and still writes both
New code uses only quantity
Remove the column qty
```

### Question
What must be true before the code may read the new column? What must be true before the old one may go?

### Logic
1. Before reading, every row must be filled. So write both first, then copy the old rows.
2. If you copied first, rows from the time in between would be missing.
3. Remove only what no running version uses.

### Code
Between "reads quantity" and "uses only quantity" a rollback is still possible, because `qty` is kept up to date. That is why this step is not a waste.

## Harmless or not
easy | 5 | migrations
kind: match
part: Two versions at the same time
labels: harmless | breaks the old version

The old version is still running while the migration happens. What does it do to it?

```pairs
CREATE TABLE audit_log (...) => harmless | The old code does not know the table
ALTER TABLE orders ADD COLUMN note text => harmless | Empty rows are allowed
ALTER TABLE orders DROP COLUMN fee, which the old code reads => breaks the old version | Every query with fee fails
ALTER TABLE orders ADD COLUMN venue text NOT NULL => breaks the old version | Its INSERT does not name the column. With existing rows the command fails right away
ALTER TABLE fills RENAME TO executions => breaks the old version | The table it knows is gone
```

### Question
Put yourself in the place of the old code: does each of your queries still work?

### Logic
1. Something new that you do not know about does no harm, as long as nobody demands it from you.
2. What you use must stay.
3. A new column without a default that must be filled breaks every INSERT of the old code.

### Code
That is the whole test for a review: go through the queries of the version that is **live now**, not those of the new one.

## The migration comes first
medium | 9 | needs, migrations
part: Migrations in the pipeline

Write a workflow for pushes to `main`. `test`: checkout, install `requirements.txt`, `pytest`. Then `migrate`: checkout, `./scripts/migrate.sh` with `DATABASE_URL` from the secret of the same name. Then `deploy`: checkout, `./scripts/deploy.sh production "$GITHUB_SHA"`.

```ci given
scripts/migrate.sh
migrate.sh needs DATABASE_URL
secret DATABASE_URL
```
```ci tests
push to main: order == test > migrate > deploy
push to main: did == migrate.sh, deploy.sh production this commit
push to main, pytest fails: did == nothing
push to main, migrate.sh fails: version on production == v1
```

### Question
What must not happen when the tests are red? What must not happen when the migration fails?

### Logic
1. If the tests are red, the database must not be touched.
2. If the migration fails, the new code must not start.
3. Two `needs` in a row do exactly that.

### Code
```ci
on:
  push:
    branches: [main]

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - run: pip install -r requirements.txt
      - run: pytest

  migrate:
    needs: test
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - run: ./scripts/migrate.sh
        env:
          DATABASE_URL: ${{ secrets.DATABASE_URL }}

  deploy:
    needs: migrate
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - run: ./scripts/deploy.sh production "$GITHUB_SHA"
```
For the database you should also have `concurrency`. Two migrations at the same time are among the worst things that can happen to a table.

## Three times the same migration
medium | 6 | matrix, migrations
kind: bug
part: Migrations in the pipeline

There are two regions with their own servers but one shared database. Since the second region was added, the migration sometimes fails with "column already exists". Click the line that makes it run twice, and repair it: `migrate` becomes a job of its own before `deploy`.

```ci given
scripts/migrate.sh
```
```ci buggy
on:
  push:
    branches: [main]

jobs:
  deploy:
    runs-on: ubuntu-latest
    strategy:
      matrix:
        region: [london, tokyo]
    steps:
      - uses: actions/checkout@v7
      - run: ./scripts/migrate.sh #!bug
      - run: ./scripts/deploy.sh ${{ matrix.region }} "$GITHUB_SHA"
```
```ci tests
push to main: did == migrate.sh, deploy.sh london this commit, deploy.sh tokyo this commit
push to main: group of migrate == migrate
push to main: order == migrate > deploy (london) + deploy (tokyo)
push to main, migrate.sh fails: version on tokyo == nothing
```

### Question
How often does each step of a job with a matrix run?

### Logic
1. Once per region, and that at the same time.
2. There is only one database, so the migration must run only once.
3. A job of its own, and `deploy` waits for it.

### Code
```ci
on:
  push:
    branches: [main]

jobs:
  migrate:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - run: ./scripts/migrate.sh

  deploy:
    needs: migrate
    runs-on: ubuntu-latest
    strategy:
      matrix:
        region: [london, tokyo]
    steps:
      - uses: actions/checkout@v7
      - run: ./scripts/deploy.sh ${{ matrix.region }} "$GITHUB_SHA"
```
The same mistake exists without a matrix: a program that runs its migrations by itself at the start, on five servers at once.

## A small migration tool
medium | 15 | idempotence
part: Migrations in the pipeline

Write `plan(files, done)`. `files` are names such as `"003_add_note.sql"`, in any order. `done` is the list of names that ran already. Return the names that are still missing, sorted by the number in front. Raise a `ValueError` if a number appears twice, if a file in `done` no longer exists, or if a missing one has a **smaller** number than the highest one that is done.

```py tests
plan(["002_b.sql", "001_a.sql", "010_c.sql"], ["001_a.sql"]) == ["002_b.sql", "010_c.sql"]
plan(["001_a.sql"], ["001_a.sql"]) == []
plan([], []) == []
raises(ValueError, plan, ["001_a.sql", "001_b.sql"], [])
raises(ValueError, plan, ["001_a.sql"], ["001_a.sql", "002_b.sql"])
raises(ValueError, plan, ["001_a.sql", "002_b.sql", "003_c.sql"], ["001_a.sql", "003_c.sql"])
plan(["9_i.sql", "10_j.sql"], []) == ["9_i.sql", "10_j.sql"]
```

### Question
How do two files with the same number come about? And one with a smaller number?

### Logic
1. Two people work on two branches, and both take the next number. After the merge there are two.
2. A smaller number appears when a branch is merged late. In production, the later one has already run.
3. Get the number with `int(name.split("_")[0])`, and check the three rules.
4. Then return the missing ones, sorted by the number and not by the text.

### Code
```py
def plan(files, done):
    number = lambda name: int(name.split("_")[0])
    if len({number(f) for f in files}) != len(files):
        raise ValueError("a number appears twice")
    if set(done) - set(files):
        raise ValueError("a migration that ran is gone")
    missing = sorted(set(files) - set(done), key=number)
    if missing and done and number(missing[0]) < max(number(f) for f in done):
        raise ValueError(f"{missing[0]} comes too late")
    return missing
```
If this check runs in every pull request, you find such a conflict at your desk and not in production.

## Copy in portions
medium | 6 | locks
kind: choice
part: Expand, move, contract

`orders` has 200 million rows. How do you copy `qty` into `quantity`, while trading goes on?

```choices
+ In portions of 5,000 rows, each its own transaction | Every lock is short, and it can be stopped and continued
- One UPDATE over the whole table | It holds locks on all rows for minutes, and everybody waits
- At night, one UPDATE over the whole table | Somewhere it is always day, and it can still be running in the morning
- Stop trading for an hour | That works, but it is exactly what you want to avoid
```

### Question
How long does a single transaction hold its locks?

### Logic
1. A lock lasts until the end of the transaction.
2. Many short transactions let the others in between.
3. With `WHERE quantity IS NULL`, you can start again at any time.

### Code
```sql
UPDATE orders SET quantity = qty
WHERE id BETWEEN 1 AND 5000 AND quantity IS NULL;
```
Then the next 5,000, with a short pause. Afterwards count: there must be no row left where the two differ.

## Can you still go back
hard | 6 | rollback, migrations
kind: choice
part: Two versions at the same time

A new version is live, and its migration removed the column `fee`. An hour later you find a mistake in the calculation. The old version read `fee`. What now?

```choices
+ Repair forwards with a new version | The old one would not work any more
- Roll back the code | It asks for fee in every query, and the column is gone
- Roll back the code and restore the backup | Then all orders of the last hour are lost
- Add the column again, empty, and roll back | The queries work, but every fee is empty, and that is worse than an error
```

### Question
What does the old version need, and is it still there?

### Logic
1. The old code needs the values in `fee`.
2. They are gone.
3. So the way back is closed, and only the way forwards is left.

### Code
The mistake was made earlier: code and removal in one deployment. Leave the column there for one or two weeks. It costs a little space, and it keeps the way back open.
