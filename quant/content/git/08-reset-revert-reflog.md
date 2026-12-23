---
title: Undo commits, find lost ones
about: Reset, revert, and the diary in which git writes down everything
minutes: 25
---

A commit was a mistake. There are two ways to undo it, and the difference matters:

| | What it does | When |
|---|---|---|
| `git revert` | makes a **new** commit that does the opposite | others have the commit already |
| `git reset` | moves the branch back, the commit disappears from the history | only you have it |

And if you undid the wrong thing: git keeps a diary, and nearly everything can be brought back.

## Revert: undo in public

The bad commit is on `main`, and it is pushed. You cannot take it away from the others. So you add a commit that takes back its changes. The rest of the work stays.

```git setup
git init -q desk
cd desk
printf 'FEE = 0.001\n' > fees.py
git add .
git commit -qm "Add fees"
printf 'MAX_ORDER = 1000000\n' > limits.py
git add .
git commit -qm "Raise the order limit"
printf 'TAX = 0.2\n' > tax.py
git add .
git commit -qm "Add the tax"
```

```git run graph
git log --oneline
git revert --no-edit HEAD~1
ls
git log --oneline
```
```out
$ git log --oneline
6ec50cb (HEAD -> main) Add the tax
cc58551 Raise the order limit
32918cb Add fees
$ git revert --no-edit HEAD~1
[main 1bb108a] Revert "Raise the order limit"
 Date: Mon Mar 2 09:09:00 2026 +0000
 1 file changed, 1 deletion(-)
 delete mode 100644 limits.py
$ ls
fees.py  tax.py
$ git log --oneline
1bb108a (HEAD -> main) Revert "Raise the order limit"
6ec50cb Add the tax
cc58551 Raise the order limit
32918cb Add fees
```

`HEAD~1` is the commit before the last one. You can also use the number from the log. The history tells the truth: it was done, and it was taken back. In a real case write the reason into the message.

To revert a merge commit, say which side stays: `git revert -m 1 <merge>` keeps the line of `main`.

## Reset: three strengths

`git reset` moves your branch to another commit. The option says what happens to the changes that were in the removed commits:

| | Branch | Stage | Folder |
|---|---|---|---|
| `--soft` | moves | keeps the changes | keeps the changes |
| `--mixed` (default) | moves | is emptied | keeps the changes |
| `--hard` | moves | is emptied | **is overwritten** |

```git setup
git init -q desk
cd desk
echo "FEE = 1" > fees.py
git add .
git commit -qm "Start"
echo "FEE = 2" > fees.py
git commit -qam "Two"
echo "FEE = 3" > fees.py
git commit -qam "Three"
```

```git run
git reset --soft HEAD~1
git log --oneline
git status --short
cat fees.py
```
```out
$ git reset --soft HEAD~1
$ git log --oneline
e3a6068 (HEAD -> main) Two
2e2e6ef Start
$ git status --short
M  fees.py
$ cat fees.py
FEE = 3
```

The commit is gone, but its change waits on the stage. Now the same with the strongest form:

```git run
git commit -qm "Three again"
git reset --hard HEAD~1
git status --short
cat fees.py
```
```out
$ git commit -qm "Three again"
$ git reset --hard HEAD~1
HEAD is now at e3a6068 Two
$ git status --short
$ cat fees.py
FEE = 2
```

Everything is as it was in commit Two. Changes in tracked files that you had not committed would be lost here, and no diary knows them.

## The diary

Git writes down each move of `HEAD`: every commit, reset, switch, merge. This is the **reflog**. A commit that no branch holds any more stays there for weeks (30 days by default).

```git run
git reflog
```
```out
$ git reflog
e3a6068 (HEAD -> main) HEAD@{0}: reset: moving to HEAD~1
1a226ce HEAD@{1}: commit: Three again
e3a6068 (HEAD -> main) HEAD@{2}: reset: moving to HEAD~1
bf9e4e7 HEAD@{3}: commit: Three
e3a6068 (HEAD -> main) HEAD@{4}: commit: Two
2e2e6ef HEAD@{5}: commit (initial): Start
```

`HEAD@{1}` means "where I was one step before". So a reset that was too much is easy to undo:

```git run graph
git reset --hard HEAD@{1}
git log --oneline
cat fees.py
```
```out
$ git reset --hard HEAD@{1}
HEAD is now at 1a226ce Three again
$ git log --oneline
1a226ce (HEAD -> main) Three again
e3a6068 Two
2e2e6ef Start
$ cat fees.py
FEE = 3
```

A deleted branch comes back in the same way: find its last commit in the reflog, and make a branch there with `git branch name <number>`.

> The reflog is only on your machine and only knows what was committed. So commit often. A bad commit can be repaired, a change that was never committed cannot.

## One file from the past

You do not want to go back, you only want the old version of one file:

```git run
git restore --source=HEAD~2 fees.py
cat fees.py
git status --short
```
```out
$ git restore --source=HEAD~2 fees.py
$ cat fees.py
FEE = 1
$ git status --short
 M fees.py
```

The history does not change. The old content is now a normal change in your folder, and you can commit it. To only look at it: `git show HEAD~2:fees.py`.

# Practice

## Revert or reset
easy | 5 | revert, reset
kind: match
part: Revert: undo in public
labels: git revert | git reset

```pairs
The commit was pushed an hour ago, and Mia has already fetched it => git revert | The others keep a consistent history.
You committed ten seconds ago and did not push => git reset | Nobody will ever know.
A change that has been live in production for a week causes losses => git revert | The history must show what ran when.
Your three commits on a branch of your own should become one, nothing is pushed => git reset | Go back softly and commit once.
```

Which one fits?

### Question
For each line: does anybody apart from you have the commit?

### Logic
1. Yes: only a new commit is safe.
2. No: you can move your branch as you like.

### Code
If you are not sure whether it was pushed: `git status` says "ahead of origin/main by 2 commits". These two are yours alone.

## Take it back
easy | 5 | revert
part: Revert: undo in public

`main` has four commits. The second one, `Trade on Sundays`, was a mistake, and all of them are pushed. Undo exactly this one with a new commit. The files of the later commits stay.

```git setup
git init -q desk
cd desk
echo "FEE = 0.001" > fees.py
git add .
git commit -qm "Add fees"
echo "DAYS = 7" > calendar.py
git add .
git commit -qm "Trade on Sundays"
echo "TAX = 0.2" > tax.py
git add .
git commit -qm "Add the tax"
echo "STOP = 0.02" > stop.py
git add .
git commit -qm "Add the stop"
```
```git tests
The file of the bad commit is gone: ls
There are five commits: git log --format=%s
Nothing is left over: git status --short
```

### Question
How do you name the second of four commits, if you count from the end?

### Logic
1. HEAD is the fourth, `HEAD~1` the third, `HEAD~2` the second.
2. `git revert --no-edit HEAD~2` makes the new commit with the usual message.

### Code
```git
git revert --no-edit HEAD~2
```
```git alt
git revert HEAD~2 --no-edit
```

## What survives
medium | 6 | reset
kind: match
part: Reset: three strengths
labels: --soft | --mixed | --hard

You are one commit too far. Which strength of `git reset HEAD~1` do you need?

```pairs
The content is right, only the message and one more file are missing => --soft | Everything stays on the stage, ready for a new commit.
You want to choose again, file by file, what belongs into the commit => --mixed | The changes are in the folder, the stage is empty.
The commit and its changes are worthless => --hard | Branch, stage and folder go back.
The two last commits should become one, use HEAD~2 => --soft | The sum of both is on the stage. Commit once.
```

### Question
For each line: where do you want to find the changes afterwards?

### Logic
1. On the stage: `--soft`.
2. In the folder: `--mixed`, this is also what you get without an option.
3. Nowhere: `--hard`.

### Code
`git commit --amend` is nearly the same as `git reset --soft HEAD~1` followed by a new commit.

## Three become one
medium | 5 | reset, soft
part: Reset: three strengths

Your last three commits belong together, and nothing is pushed. Make one commit out of them with the message `Add the loader`. The commit `Start` stays.

```git setup
git init -q desk
cd desk
echo "print('run')" > run.py
git add .
git commit -qm "Start"
echo "def load(): ..." > load.py
git add .
git commit -qm "loader"
echo "import csv" > load.py
git commit -qam "forgot the import"
echo "date,close" > sample.csv
git add .
git commit -qm "sample file"
```
```git tests
Two commits: git log --format=%s
The loader has its last version: git show HEAD:load.py
Both files are in the last commit: git show --format= --name-only HEAD
Nothing is left over: git status --short
```

### Question
Where must the branch go back to, and where should the changes be then?

### Logic
1. Three commits back: `HEAD~3`.
2. `--soft` leaves the sum of all three on the stage.
3. One commit.

### Code
```git
git reset --soft HEAD~3
git commit -m "Add the loader"
```
```git alt
git reset HEAD~3
git add .
git commit -m "Add the loader"
```

## The reset that was too much
medium | 6 | reflog, reset
part: The diary

You wanted to remove one commit and typed `git reset --hard HEAD~3`. Now two good commits are gone too. Bring `main` back to where it was before the reset, and then remove only the last commit, `Bad idea`.

```git setup
git init -q desk
cd desk
echo "FEE = 1" > fees.py
git add .
git commit -qm "Start"
echo "TAX = 1" > tax.py
git add .
git commit -qm "Add the tax"
echo "STOP = 1" > stop.py
git add .
git commit -qm "Add the stop"
echo "BET = 100" > bet.py
git add .
git commit -qm "Bad idea"
git reset -q --hard HEAD~3
```
```git tests
The two good commits are back: git log --format=%s
Their files are back: ls
Nothing is left over: git status --short
```

### Question
What does `git reflog` show in the line `HEAD@{1}`?

### Logic
1. `HEAD@{0}` is now, after the reset. `HEAD@{1}` is the state before it, the commit `Bad idea`.
2. Go there with `reset --hard`.
3. Then one step back.

### Code
```git
git reset --hard HEAD@{1}
git reset --hard HEAD~1
```
```git alt
git reset --hard HEAD@{1}~1
```
Before each dangerous command you can also set a name yourself: `git branch backup`. It costs nothing.

## The branch is gone
hard | 7 | reflog, branch
part: The diary

You deleted the branch `research/carry` with `-D`, and it was never pushed. Bring it back with both of its commits. Stay on `main`.

```git setup
git init -q desk
cd desk
echo "print('run')" > run.py
git add .
git commit -qm "Start"
git switch -qc research/carry
echo "HOLD = 5" > carry.py
git add .
git commit -qm "Add carry"
echo "HOLD = 8" > carry.py
git commit -qam "Hold longer"
git switch -q main
echo "print('go')" > run.py
git commit -qam "Better message"
git branch -qD research/carry
```
```git tests
The branch is back with its commits: git log --format=%s research/carry
The last version is there: git show research/carry:carry.py
You are on main: git branch --show-current
main did not change: git log --format=%s main
```

### Question
On which commit did `HEAD` stand before you switched back to `main`? How many steps ago was this?

### Logic
1. The newest entries of `git reflog`: `HEAD@{0}` the commit on `main`, `HEAD@{1}` the switch to `main`, `HEAD@{2}` the last commit on the branch.
2. Make a branch there: `git branch research/carry HEAD@{2}`.
3. With a real repository you would look for the message in the list and take the number in front of it.

### Code
```git
git reflog
git branch research/carry HEAD@{2}
```
```git alt
git branch research/carry "HEAD@{2}"
```
When you delete a branch, git prints "was 3f2a1b9". This number is all you need.

## Two steps in the diary
medium | 4 | reflog
kind: trace
part: The diary

What does the last command print?

```git trace
git init -q desk
cd desk
git commit -q --allow-empty -m "A"
git commit -q --allow-empty -m "B"
git commit -q --allow-empty -m "C"
git reset -q --hard HEAD~2
git commit -q --allow-empty -m "D"
git log -1 --format=%s HEAD@{2}
```
```out
C
```

### Question
Write down where HEAD was after each command, the newest first.

### Logic
1. `HEAD@{0}`: D.
2. `HEAD@{1}`: after the reset, A.
3. `HEAD@{2}`: C.

### Code
Do not mix up `HEAD~2` and `HEAD@{2}`. The first one goes back in the history of the commits, the second one in your own steps.

## Yesterday it worked
medium | 5 | restore, source
part: One file from the past

`signal.py` was good in the first commit. Two later commits made it worse, but they also changed other files that you want to keep. Bring back the first version of `signal.py` and commit it with the message `Go back to the simple signal`.

```git setup
git init -q desk
cd desk
echo "def signal(p): return p[-1] > p[0]" > signal.py
echo "FEE = 1" > fees.py
git add .
git commit -qm "Start"
echo "def signal(p): return sum(p) > 7" > signal.py
echo "FEE = 2" > fees.py
git commit -qam "Second try"
echo "def signal(p): return True" > signal.py
echo "TAX = 1" > tax.py
git add .
git commit -qm "Third try"
```
```git tests
The signal is the first version: cat signal.py
The fee stays new: cat fees.py
It is saved in a commit of its own: git log --format=%s
The commit changes only the signal: git show --format= --name-only HEAD
```

### Question
Would `git revert` of the two commits be right here?

### Logic
1. No, it would also take back the fee and the tax.
2. `git restore --source=HEAD~2 signal.py` copies one file from the old commit into your folder.
3. Commit it.

### Code
```git
git restore --source=HEAD~2 signal.py
git commit -am "Go back to the simple signal"
```
```git alt
git checkout HEAD~2 -- signal.py
git commit -m "Go back to the simple signal"
```

## Look without touching
easy | 3 | show
kind: word
part: One file from the past
answer: git show HEAD~3:fees.py

You only want to **see** `fees.py` as it was three commits ago. Nothing in your folder may change. Write the whole command.

### Question
A version of a file has two parts: the commit and the path. Which sign stands between them?

### Logic
`git show` prints it, and the version is written as `commit:path`.

### Code
`git show HEAD~3:fees.py`. To compare it with today: `git diff HEAD~3 -- fees.py`.
