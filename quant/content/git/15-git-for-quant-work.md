---
title: Git for quant work
about: Which code and which data made this result, and how to keep secrets and data files out
minutes: 25
---

In March you showed a strategy with a Sharpe ratio of 1.8. In June somebody asks you to run it again, and you get 1.1. Was it the code, the data or a setting? If you wrote down three things in March, you know the answer in five minutes. If not, never.

| What | How you write it down |
|---|---|
| the code | the number of the commit |
| the data | a fingerprint of the file |
| the settings | in a file that is committed too |

## Which code made this result

Write the number of the commit into every result. `git describe --always --dirty` prints it, and adds `-dirty` if there are changes that are not committed.

```git setup
git init -q desk
cd desk
echo "print('sharpe 1.8')" > backtest.py
echo "LOOKBACK = 20" > config.py
git add .
git commit -qm "Backtest with a lookback of 20 days"
```

```git run
echo "$(git describe --always --dirty) sharpe=1.8" >> ../runs.log
echo "LOOKBACK = 25" > config.py
echo "$(git describe --always --dirty) sharpe=2.1" >> ../runs.log
cat ../runs.log
```
```out
$ echo "$(git describe --always --dirty) sharpe=1.8" >> ../runs.log
$ echo "LOOKBACK = 25" > config.py
$ echo "$(git describe --always --dirty) sharpe=2.1" >> ../runs.log
$ cat ../runs.log
5b17a19 sharpe=1.8
5b17a19-dirty sharpe=2.1
```

The second line is worthless. Nobody can get back to this code, because it was never saved. So the rule for results that count:

> No commit, no result. A run on a dirty folder is only a try.

A script can enforce it. `git status --porcelain` prints nothing if everything is committed, and `test -z` asks "is this empty?":

```git run
test -z "$(git status --porcelain)" || echo "Commit first, then run."
git commit -qam "Lookback of 25 days"
test -z "$(git status --porcelain)" && echo "Clean, go on."
```
```out
$ test -z "$(git status --porcelain)" || echo "Commit first, then run."
Commit first, then run.
$ git commit -qam "Lookback of 25 days"
$ test -z "$(git status --porcelain)" && echo "Clean, go on."
Clean, go on.
```

In Python it is one line: `subprocess.run(["git", "describe", "--always", "--dirty"], capture_output=True, text=True).stdout.strip()`.

## Data stays outside

A price file of 500 megabytes does not belong in git. Every version is kept forever, and everybody who clones gets all of them. But you must notice if the data changes. So commit a **fingerprint** of it.

```git setup
git init -q desk
cd desk
printf 'data/\n*.parquet\n' > .gitignore
mkdir data
printf 'day,close\n2026-03-02,100.5\n2026-03-03,101.2\n' > data/prices.csv
echo "print('run')" > run.py
git add .
git commit -qm "Start"
```

```git run
git hash-object data/prices.csv > data.lock
git add data.lock
git commit -qm "Fingerprint of the prices"
printf 'day,close\n2026-03-02,100.5\n2026-03-03,101.9\n' > data/prices.csv
git status --short
test "$(git hash-object data/prices.csv)" = "$(cat data.lock)" || echo "The prices are not the same as before!"
```
```out
$ git hash-object data/prices.csv > data.lock
$ git add data.lock
$ git commit -qm "Fingerprint of the prices"
$ printf 'day,close\n2026-03-02,100.5\n2026-03-03,101.9\n' > data/prices.csv
$ git status --short
$ test "$(git hash-object data/prices.csv)" = "$(cat data.lock)" || echo "The prices are not the same as before!"
The prices are not the same as before!
```

One digit in one price, and the check notices it. Vendors do correct old prices, without telling you. The file itself lies in a shared storage, best with the date in its name, and nobody overwrites it. (Tools like DVC do the same with more comfort.)

## Try things without fear

Each idea gets a branch. If it fails, the branch still shows **that** you tried it and what came out. This matters more than it seems: if you tried 40 ideas and show only the best one, the result is mostly luck.

```git setup
git init -q desk
cd desk
echo "LOOKBACK = 20" > config.py
echo "idea,sharpe" > results.csv
git add .
git commit -qm "Start"
```

```git run graph
git switch -qc exp/lookback-60
echo "LOOKBACK = 60" > config.py
git commit -qam "Try a lookback of 60 days"
git switch -q main
echo "lookback-60,0.4" >> results.csv
git commit -qam "Result: 60 days is too slow"
git branch --list "exp/*"
```
```out
$ git switch -qc exp/lookback-60
$ echo "LOOKBACK = 60" > config.py
$ git commit -qam "Try a lookback of 60 days"
$ git switch -q main
$ echo "lookback-60,0.4" >> results.csv
$ git commit -qam "Result: 60 days is too slow"
$ git branch --list "exp/*"
  exp/lookback-60
```

The list of results is on `main`, with the bad ones too. The code of the failed idea stays on its branch.

**Notebooks** are difficult: outputs and pictures are stored in the file, so every run is a change, and the diff is not readable. Clear the outputs before you commit (`nbstripout` does it by itself), and move code that you want to keep into a `.py` file.

## Keep secrets out

A key in a public repository is found within minutes. And deleting it in the next commit does not help, because the old commit still has it. A **hook** stops you before it happens. It is a small script in `.git/hooks/pre-commit`. If it ends with 1, there is no commit.

```git run
cat > .git/hooks/pre-commit << 'END'
#!/bin/sh
if git diff --cached | grep -q "^+.*API_KEY *= *.[A-Za-z0-9]"; then
  echo "Stop: this looks like a secret." >&2
  exit 1
fi
END
chmod +x .git/hooks/pre-commit
echo 'API_KEY = "k9f3a7"' > broker.py
git add broker.py
git commit -m "Connect to the broker"
echo 'API_KEY = os.environ["BROKER_KEY"]' > broker.py
git add broker.py
git commit -m "Connect to the broker"
```
```out
$ cat > .git/hooks/pre-commit << 'END'
> #!/bin/sh
> if git diff --cached | grep -q "^+.*API_KEY *= *.[A-Za-z0-9]"; then
>   echo "Stop: this looks like a secret." >&2
>   exit 1
> fi
> END
$ chmod +x .git/hooks/pre-commit
$ echo 'API_KEY = "k9f3a7"' > broker.py
$ git add broker.py
$ git commit -m "Connect to the broker"
Stop: this looks like a secret.
$ echo 'API_KEY = os.environ["BROKER_KEY"]' > broker.py
$ git add broker.py
$ git commit -m "Connect to the broker"
Stop: this looks like a secret.
```

The second try was stopped as well. Look at the rule: a letter follows after the equals sign and one more character, so `os.environ` matches too. A check that raises a false alarm is annoying, and people switch it off. You repair it in the practice.

Hooks lie in `.git`, so they are not in the clone of the others. Teams put them into a normal folder and run `git config core.hooksPath hooks`, or use the tool `pre-commit`.

If a secret did get out: **first make it invalid** at the broker, then think about the history. The order matters.

# Practice

## In git or not
easy | 5 | data, secrets
kind: match
part: Data stays outside
labels: into git | not into git

```pairs
The settings of the backtest, 30 lines => into git | They are as important as the code.
Tick data of a month, 12 gigabytes => not into git | It goes into a storage, only the fingerprint is committed.
A small example file for the tests, 20 rows => into git | The tests need it, and it never changes.
The password of the database => not into git | It comes from the environment.
The fingerprint of the price file => into git | One line, and you notice every change in the data.
The folder with the Python packages => not into git | A list of names and versions is enough.
```

Where does it belong?

### Question
Is it small text that somebody wrote, or something large or secret?

### Logic
1. Small, readable, written by people: into git.
2. Large or produced by a program: outside, with a fingerprint.
3. Secret: never.

### Code
A good question for doubtful cases: do I want to see the difference line by line? If yes, it belongs in git.

## A result with a name
easy | 5 | describe, log
part: Which code made this result

Commit the change with the message `Lower the fee`. Then append one line to `runs.log`: the short number of the commit, a space, and `sharpe=1.4`. (`runs.log` is ignored by git.)

```git setup
git init -q desk
cd desk
echo "runs.log" > .gitignore
echo "FEE = 0.002" > config.py
git add .
git commit -qm "Start"
echo "FEE = 0.001" > config.py
```
```git tests
The change is committed: git log --format=%s
The folder is clean: git status --porcelain
The line names the current commit: test "$(cut -d' ' -f1 runs.log)" = "$(git rev-parse --short HEAD)" && echo yes || echo no
The result is in the line: cut -d' ' -f2 runs.log
```

### Question
Why must the commit come first?

### Logic
1. Before the commit, this version of the code has no number.
2. `$(...)` puts the output of a command into the text: `echo "$(git rev-parse --short HEAD) sharpe=1.4"`.
3. `>>` appends.

### Code
```git
git commit -am "Lower the fee"
echo "$(git describe --always --dirty) sharpe=1.4" >> runs.log
```
```git alt
git commit -am "Lower the fee"
echo "$(git rev-parse --short HEAD) sharpe=1.4" >> runs.log
```

## The number says dirty
medium | 4 | describe
kind: choice
part: Which code made this result

In the log of an important backtest you read `v2.1-3-g4be1c22-dirty`. What do you know about the code of this run?

```choices
- It is exactly the commit 4be1c22 | "dirty" says that there were changes on top of it.
- It is the version 2.1 | Three commits came after it.
+ It is 4be1c22 plus unknown changes | They were not committed, so the run cannot be repeated.
- The commit 4be1c22 is broken | "dirty" is about the folder, not about the commit.
```

### Question
What do the three parts after `v2.1` mean?

### Logic
1. `3`: three commits after the tag.
2. `g4be1c22`: at this commit.
3. `dirty`: with changes that were not saved.

### Code
Let the program refuse to write a report in this case. A warning in a log is read by nobody.

## Get the old result back
medium | 7 | show, log
part: Which code made this result

In `runs.log` you see that the best run was made with the commit in the second line. Since then `config.py` has changed. Bring back `config.py` as it was in this run, and commit it with the message `Back to the settings of the best run`.

```git setup
git init -q desk
cd desk
echo "runs.log" > .gitignore
echo "LOOKBACK = 10" > config.py
git add .
git commit -qm "Lookback 10"
echo "$(git rev-parse --short HEAD) sharpe=0.7" >> runs.log
echo "LOOKBACK = 35" > config.py
git commit -qam "Lookback 35"
echo "$(git rev-parse --short HEAD) sharpe=1.6" >> runs.log
echo "LOOKBACK = 90" > config.py
git commit -qam "Lookback 90"
echo "$(git rev-parse --short HEAD) sharpe=0.2" >> runs.log
```
```git tests
The settings are the ones of the best run: cat config.py
The history says what you did: git log --format=%s
Nothing is left over: git status --porcelain
```

### Question
How do you bring one file from an old commit into your folder without going back completely?

### Logic
1. `cat runs.log` shows the number.
2. `git restore --source=<number> config.py`.
3. Commit it as a new step. The way there stays visible.

### Code
```git
cat runs.log
git restore --source=$(sed -n 2p runs.log | cut -d' ' -f1) config.py
git commit -am "Back to the settings of the best run"
```
```git alt
git checkout HEAD~1 -- config.py
git commit -m "Back to the settings of the best run"
```

## Did the prices change
medium | 7 | data, hash
part: Data stays outside

`prices.lock` holds the fingerprint of `data/prices.csv` from the last run. Write a script `check.sh` that prints `same` if the file still has this fingerprint, and `changed` if not. The folder `data` is ignored by git. Commit the script with the message `Check the prices`.

```git setup
git init -q desk
cd desk
echo "data/" > .gitignore
mkdir data
printf 'day,close\n2026-03-02,100.5\n' > data/prices.csv
git hash-object data/prices.csv > prices.lock
git add .
git commit -qm "Start"
```
```git tests
With the old prices it says same: sh check.sh
With other prices it says changed: echo "2026-03-03,99" >> data/prices.csv; sh check.sh
The script is committed: git show --format=%s --name-only
```

### Question
Which command calculates the fingerprint of a file? What do you compare it with?

### Logic
1. `git hash-object data/prices.csv` prints the number.
2. `cat prices.lock` prints the old one.
3. `if [ "$a" = "$b" ]; then ... else ... fi`.

### Code
```git
cat > check.sh << 'END'
if [ "$(git hash-object data/prices.csv)" = "$(cat prices.lock)" ]; then
  echo same
else
  echo changed
fi
END
git add check.sh
git commit -m "Check the prices"
```
```git alt
echo 'test "$(git hash-object data/prices.csv)" = "$(cat prices.lock)" && echo same || echo changed' > check.sh
git add check.sh
git commit -m "Check the prices"
```
`sha256sum` does the same job outside of git. What counts is only that the number is committed and that somebody compares it.

## Forty ideas
medium | 4 | experiments
kind: choice
part: Try things without fear

A colleague tried 40 variants of a signal and shows you the best one, with a Sharpe ratio of 1.9. The 39 others were deleted, branches included. What is the problem?

```choices
- The best variant could have a bug | Possible, but it is not the special problem here.
- The repository is missing 39 useful branches | Nobody needs the code of all of them.
+ You cannot judge whether 1.9 is skill or luck | The best of 40 random signals looks good too.
- Branches should never be deleted | Deleting is fine, if the result was written down first.
```

### Question
What is the best result that you would expect if all 40 variants were worth nothing?

### Logic
1. The best of many tries is always good, even with pure chance.
2. To correct for this, you must know how many tries there were.

### Code
So: one line per try in a file on `main`, also for the failures. The module about overfitting shows how to calculate with it.

## Write down the failure
medium | 7 | branch, experiments
part: Try things without fear

You are on `main`. Try the idea on a branch `exp/no-monday`: a file `filter.py` with `SKIP = "Mon"`, committed as `Try to skip Mondays`. It does not work. So write only the result on `main`: append `no-monday,-0.1` to `results.csv` and commit it as `Result: skipping Mondays does not help`. The branch stays, and you end on `main`.

```git setup
git init -q desk
cd desk
printf 'idea,sharpe\nbase,0.9\n' > results.csv
git add .
git commit -qm "Start"
```
```git tests
The idea is on its branch: git show exp/no-monday:filter.py
The result is on main: git show main:results.csv
The idea is not on main: git ls-tree --name-only main
Both messages are right: git log --all --format=%s | sort
You are on main: git branch --show-current
```

### Question
Which file belongs on which branch?

### Logic
1. The code of the failed idea: only on its branch.
2. The knowledge about it: on `main`, where everybody sees it.

### Code
```git
git switch -c exp/no-monday
echo 'SKIP = "Mon"' > filter.py
git add filter.py
git commit -m "Try to skip Mondays"
git switch main
echo "no-monday,-0.1" >> results.csv
git commit -am "Result: skipping Mondays does not help"
```
```git alt
git worktree add -b exp/no-monday ../try
echo 'SKIP = "Mon"' > ../try/filter.py
git -C ../try add .
git -C ../try commit -m "Try to skip Mondays"
git worktree remove ../try
echo "no-monday,-0.1" >> results.csv
git commit -am "Result: skipping Mondays does not help"
```

## Repair the hook
hard | 9 | hook, secrets
kind: bug
part: Keep secrets out

This hook should stop a key that is written as text, `API_KEY = "k9f3a7"`, but allow `API_KEY = os.environ["BROKER_KEY"]`. At the moment it stops both. Repair it: the text after the equals sign must begin with a quote, `"` or `'`.

```git setup
git init -q desk
cd desk
echo "print('run')" > run.py
git add .
git commit -qm "Start"
```
```git buggy
cat > .git/hooks/pre-commit << 'END'
#!/bin/sh
if git diff --cached | grep -q "^+.*API_KEY *= *.[A-Za-z0-9]"; then  #!bug
  echo "Stop: this looks like a secret." >&2
  exit 1
fi
END
chmod +x .git/hooks/pre-commit
```
```git tests
The key as text is stopped: echo 'API_KEY = "k9f3a7"' > a.py; git add a.py; git commit -qm "Key" 2>&1; git log --format=%s
The other quotes are stopped too: echo "API_KEY='k9f3a7'" > a.py; git add a.py; git commit -qm "Key" 2>&1; git log --format=%s
The environment is allowed: echo 'API_KEY = os.environ["BROKER_KEY"]' > a.py; git add a.py; git commit -qm "Read the key" 2>&1; git log --format=%s
Removing an old key is allowed: echo 'API_KEY = "k9"' > a.py; git add a.py; git commit -qnm "Old"; git rm -qf a.py; git commit -qm "Remove the key" 2>&1; git log -1 --format=%s
```

### Question
In the pattern, the `.` stands for any character. Which characters do you really want to allow there?

### Logic
1. `["']` means: one of these two.
2. Inside a text in double quotes, the double quote needs a backslash: `[\"']`.
3. The `^+` stays: it looks only at added lines, so you can still remove an old key.

### Code
```git
cat > .git/hooks/pre-commit << 'END'
#!/bin/sh
if git diff --cached | grep -q "^+.*API_KEY *= *[\"'][A-Za-z0-9]"; then
  echo "Stop: this looks like a secret." >&2
  exit 1
fi
END
chmod +x .git/hooks/pre-commit
```
A hook is a seat belt, not a wall: `git commit --no-verify` goes around it. So the server checks once more.

## It is out
medium | 5 | secrets
kind: order
part: Keep secrets out

You notice that the key of the broker account is in a commit that was pushed an hour ago. Put the steps into the right order.

```steps
Make the key invalid at the broker and create a new one
Check in the broker's list whether somebody used the old key
Put the new key into the environment, and let the code read it from there
Remove the old key from the history and tell the team, because the commits get new numbers
Add a hook, so that it does not happen again
```

### Question
What stops the damage at once? What can wait until tomorrow?

### Logic
1. An invalid key is harmless, no matter who has it.
2. Then you want to know what happened.
3. The history is only tidying up. Copies of it may exist anywhere.

### Code
If you begin with the history, the key is valid for one more hour, and everybody who watches the repository now knows that it is interesting.
