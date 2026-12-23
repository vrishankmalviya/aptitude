---
title: See what changed
about: Read a diff, stage only a part, keep files out, rename and delete
minutes: 20
---

Before you save a version, look at it. Most mistakes in a commit are easy to see in the two lines that changed, and hard to find a month later.

## Compare your folder with the stage

`git diff` shows what you changed but did not stage. `-` is the old line, `+` is the new one. Lines without a sign did not change, they only show you where you are.

```git setup
git init -q desk
cd desk
printf 'FEE = 0.001\nTAX = 0.2\nBORROW = 0.03\n' > costs.py
echo "MAX_ORDER = 100" > limits.py
git add .
git commit -qm "Add costs and limits"
```

```git run
sed -i "s/0.001/0.002/" costs.py
git diff
```
```out
$ sed -i "s/0.001/0.002/" costs.py
$ git diff
diff --git a/costs.py b/costs.py
index b5633a3..4f31fe0 100644
--- a/costs.py
+++ b/costs.py
@@ -1,3 +1,3 @@
-FEE = 0.001
+FEE = 0.002
 TAX = 0.2
 BORROW = 0.03
```

`@@ -1,3 +1,3 @@` says where: from line 1, three lines before and three lines after.

Once a change is staged, `git diff` is silent about it. `git diff --staged` shows what the next commit will hold.

```git run
git add costs.py
echo "MAX_DAY = 5000" >> limits.py
git diff --staged
git diff
```
```out
$ git add costs.py
$ echo "MAX_DAY = 5000" >> limits.py
$ git diff --staged
diff --git a/costs.py b/costs.py
index b5633a3..4f31fe0 100644
--- a/costs.py
+++ b/costs.py
@@ -1,3 +1,3 @@
-FEE = 0.001
+FEE = 0.002
 TAX = 0.2
 BORROW = 0.03
$ git diff
diff --git a/limits.py b/limits.py
index 9dbab96..cb63288 100644
--- a/limits.py
+++ b/limits.py
@@ -1 +1,2 @@
 MAX_ORDER = 100
+MAX_DAY = 5000
```

So there are three places, and each command compares two of them:

| Command | Compares |
|---|---|
| `git diff` | your folder with the stage |
| `git diff --staged` | the stage with the last commit |
| `git diff HEAD` | your folder with the last commit |

`--stat` gives only the files and the number of lines.

```git run
git diff HEAD --stat
```
```out
$ git diff HEAD --stat
 costs.py  | 2 +-
 limits.py | 1 +
 2 files changed, 2 insertions(+), 1 deletion(-)
```

## Stage only a part of a file

You fixed the fee, and further down you left a note to yourself. Only the fix belongs in the commit. `git add -p` goes through the changes piece by piece and asks about each one: `y` stages it, `n` leaves it.

Below a command, a line that starts with `  > ` is an answer you type.

```git setup
git init -q desk
cd desk
printf 'FEE = 0.001\nTAX = 0.2\n\n\ndef cost(notional):\n    return notional * FEE\n\n\ndef tax(profit):\n    return profit * TAX\n' > costs.py
git add .
git commit -qm "Add costs"
sed -i "s/0.001/0.002/" costs.py
echo "# TODO: ask Ben" >> costs.py
```

```git run
git add -p costs.py
  > y
  > n
git diff --staged --stat
git status --short
```
```out
$ git add -p costs.py
diff --git a/costs.py b/costs.py
index 2c1f960..d8d1e36 100644
--- a/costs.py
+++ b/costs.py
@@ -1,4 +1,4 @@
-FEE = 0.001
+FEE = 0.002
 TAX = 0.2
 
 
(1/2) Stage this hunk [y,n,q,a,d,j,J,g,/,e,?]? y
@@ -8,3 +8,4 @@ def cost(notional):
 
 def tax(profit):
     return profit * TAX
+# TODO: ask Ben
(2/2) Stage this hunk [y,n,q,a,d,K,g,/,e,?]? n

$ git diff --staged --stat
 costs.py | 2 +-
 1 file changed, 1 insertion(+), 1 deletion(-)
$ git status --short
MM costs.py
```

`MM` means: one part of this file is staged, another part is not. The commit takes the first part only.

```git run graph
git commit -qm "Raise the fee"
git diff
```
```out
$ git commit -qm "Raise the fee"
$ git diff
diff --git a/costs.py b/costs.py
index f45632d..d8d1e36 100644
--- a/costs.py
+++ b/costs.py
@@ -8,3 +8,4 @@ def cost(notional):
 
 def tax(profit):
     return profit * TAX
+# TODO: ask Ben
```

The note is still in your folder and nowhere else.

## Keep files out

Data, caches and keys do not belong in git. Name them in a file called `.gitignore`, and git stops offering them. One pattern per line: `*.csv` is every CSV file, `data/` is a whole folder.

```git setup
git init -q desk
cd desk
mkdir data
echo "SPY,512.30" > data/prices.csv
echo "KEY=8f31c0aa" > broker.env
echo "print('run')" > run.py
```

```git run
git status --short
printf 'data/\n*.env\n' > .gitignore
git status --short
```
```out
$ git status --short
?? broker.env
?? data/
?? run.py
$ printf 'data/\n*.env\n' > .gitignore
$ git status --short
?? .gitignore
?? run.py
```

Commit `.gitignore` itself, so everybody on the team has the same rules. `git check-ignore -v` tells you which line hides a file.

```git run
git add .
git commit -qm "Add the run script"
git check-ignore -v broker.env
git ls-files
```
```out
$ git add .
$ git commit -qm "Add the run script"
$ git check-ignore -v broker.env
.gitignore:2:*.env	broker.env
$ git ls-files
.gitignore
run.py
```

`.gitignore` only works for files git does not know yet. A file that was committed once stays in. Take it out with `git rm --cached`. The file on your disk stays, git just stops following it.

```git run
echo "cache" > run.log
git add run.log
git commit -qm "Oops, a log file"
git rm --cached run.log
echo "*.log" >> .gitignore
git commit -qam "Stop following log files"
git ls-files
ls
```
```out
$ echo "cache" > run.log
$ git add run.log
$ git commit -qm "Oops, a log file"
$ git rm --cached run.log
rm 'run.log'
$ echo "*.log" >> .gitignore
$ git commit -qam "Stop following log files"
$ git ls-files
.gitignore
run.py
$ ls
broker.env  data  run.log  run.py
```

> The old commit still has the file. For a log that is fine. For a password it is not: change the password, whatever you do in git.

## Rename and delete

`git mv` renames a file and stages the change in one step. `git rm` does the same for deleting.

```git setup
git init -q desk
cd desk
printf 'def signal(prices):\n    return prices[-1] > prices[0]\n' > strat.py
echo "old" > unused.py
git add .
git commit -qm "Add the strategy"
```

```git run
git mv strat.py momentum.py
git rm -q unused.py
git status --short
git commit -qm "Rename the strategy, drop the unused file"
```
```out
$ git mv strat.py momentum.py
$ git rm -q unused.py
$ git status --short
R  strat.py -> momentum.py
D  unused.py
$ git commit -qm "Rename the strategy, drop the unused file"
```

`R` is a rename, `D` a deletion. Git does not store renames. It notices that the new file looks like the old one.

After a rename, `git log` starts at the new name. `--follow` goes further back.

```git run
git log --oneline -- momentum.py
git log --oneline --follow -- momentum.py
```
```out
$ git log --oneline -- momentum.py
473b6f7 (HEAD -> main) Rename the strategy, drop the unused file
$ git log --oneline --follow -- momentum.py
473b6f7 (HEAD -> main) Rename the strategy, drop the unused file
60717d6 Add the strategy
```

# Practice

## What does the diff say
easy | 4 | diff
kind: choice
part: Compare your folder with the stage

You run `git diff` and see this:

```
-MAX_ORDER = 100
+MAX_ORDER = 1000
```

What happened?

```choices
+ The limit was raised from 100 to 1000 in your folder | `-` is the old line, `+` the new one, and `git diff` compares the folder with the stage. So the change is not staged yet.
- The limit was lowered from 1000 to 100 | It is the other way round: `-` is what was there before.
- A line was deleted, and an unrelated line was added | Git shows a changed line as one line out and one line in. That is a change, not two unrelated events.
- The change is committed already | A committed change does not show up in `git diff`. It would be in `git show`.
```

### Question
Read the two signs, then think about which two places `git diff` compares.

### Logic
A line with `-` is only in the older place, a line with `+` only in the newer one. Without any option, the older place is the stage and the newer one is your folder.

### Code
The limit went from 100 to 1000, and the change waits in the folder. An extra zero in a limit is exactly the kind of thing you want to see before you commit.

## Which diff is empty
medium | 5 | diff, stage
kind: trace
part: Compare your folder with the stage

What does this print? `--name-only` prints just the names of the files.

```git trace
git init -q desk
cd desk
echo "FEE = 0.001" > fees.py
echo "TAX = 0.2" > tax.py
git add .
git commit -qm "Start"
echo "FEE = 0.002" > fees.py
echo "TAX = 0.25" > tax.py
git add tax.py
git diff --staged --name-only
```
```out
tax.py
```

### Question
Both files changed. Only one of the changes is on the stage. The last command looks at the stage.

### Logic
`--staged` compares the stage with the last commit. `tax.py` was added again, so its new version is there. `fees.py` was changed only in the folder.

### Code
`git diff --name-only` without `--staged` would print the other one, `fees.py`.

## Only the fix goes in
medium | 6 | add, patch
part: Stage only a part of a file

`costs.py` has two changes: the fee at the top is right now, and at the bottom there is a line for debugging. Commit only the fee, with the message `Correct the fee`. The debug line stays in your folder.

Answers to `git add -p` go below the command, one per line, with `  > ` in front.

```git setup
git init -q desk
cd desk
printf 'FEE = 0.01\nTAX = 0.2\n\n\ndef cost(notional):\n    return notional * FEE\n\n\ndef tax(profit):\n    return profit * TAX\n' > costs.py
git add .
git commit -qm "Add costs"
sed -i "s/0.01/0.001/" costs.py
echo "print('debug', cost(100))" >> costs.py
```
```git tests
Two commits: git log --format=%s
The fee is right in the last commit: git show HEAD:costs.py
The debug line is still in the folder: tail -1 costs.py
Only the debug line is left over: git diff --stat
```

### Question
One file, two changes, one commit with the first change. `git add costs.py` would take both.

### Logic
Let git ask you about each piece. The first piece is the fee: yes. The second one is the debug line: no. Then commit what is staged.

### Code
```git
git add -p costs.py
  > y
  > n
git commit -m "Correct the fee"
```
```git alt
git add -p
  > y
  > q
git commit -m "Correct the fee"
```
`q` stops asking and leaves the rest. Do not use `commit -a` here, it would stage the debug line again.

## What the commit will hold
easy | 3 | diff, stage
kind: word
part: Stage only a part of a file
answer: git diff --staged | git diff --cached

You staged some pieces with `git add -p`. Which command shows exactly what the next commit will hold? Write the whole command.

### Question
You want to compare the stage with the last commit, before you commit.

### Logic
`git diff` alone shows the opposite: what is not staged. One option turns it to the stage.

### Code
`git diff --staged`. The older name `--cached` does the same. Make it a habit before every commit.

## Hide the data and the key
easy | 5 | gitignore
part: Keep files out

In `desk` there is a script, a folder `data` with price files, and `broker.env` with a key. Write a `.gitignore` that hides the folder and every `.env` file. Then commit the script and the `.gitignore` with the message `Add the loader`.

```git setup
git init -q desk
cd desk
mkdir data
echo "SPY,512.30" > data/spy.csv
echo "QQQ,440.10" > data/qqq.csv
echo "KEY=8f31c0aa" > broker.env
echo "print('load')" > load.py
```
```git tests
One commit with the right message: git log --format=%s
The commit holds the script and the rules: git ls-files
Nothing else is offered: git status --short
A second key file would be hidden too: git check-ignore other.env
A new data file would be hidden too: git check-ignore data/new.csv
```

### Question
Afterwards git follows two files, `.gitignore` and `load.py`, and offers no others. The rules have to work for files that come later, so no file names, but patterns.

### Logic
A folder is named with a slash at the end. All files with an ending are `*` and the ending. Write both lines into `.gitignore` first. Then even `git add .` is safe.

### Code
```git
printf 'data/\n*.env\n' > .gitignore
git add .
git commit -m "Add the loader"
```
```git alt
echo "data/" > .gitignore
echo "*.env" >> .gitignore
git add .gitignore load.py
git commit -m "Add the loader"
```

## The rule that came too late
medium | 6 | gitignore, rm
kind: bug
part: Keep files out

`prices.csv` was committed by mistake. A colleague wants git to stop following it but keep the file on the disk. After these commands git still follows it. Click the line that does not do what they think, then fix it.

```git setup
git init -q desk
cd desk
echo "print('load')" > load.py
echo "SPY,512.30" > prices.csv
git add .
git commit -qm "Add the loader"
```
```git buggy
echo "*.csv" > .gitignore
git add .gitignore prices.csv  #!bug
git commit -m "Stop following price files"
git ls-files
```
```git tests
Git no longer follows the file: git ls-files
The file is still on the disk: cat prices.csv
It is saved in a commit: git log --format=%s
Nothing is left over: git status --short
```

### Question
The rule in `.gitignore` is right. But git already knows this file, and rules only count for files it does not know.

### Logic
Take the file off git's list without touching the disk. That is `git rm` with one option. Then commit that together with the rule.

### Code
```git
echo "*.csv" > .gitignore
git rm --cached prices.csv
git add .gitignore
git commit -m "Stop following price files"
```
`git rm prices.csv` without `--cached` would delete your file as well.

## Rename without losing the past
easy | 4 | mv, rename
part: Rename and delete

Rename `strat.py` to `mean_reversion.py` and delete `old_notes.txt`. Commit both together with the message `Tidy up`.

```git setup
git init -q desk
cd desk
printf 'def signal(prices):\n    mean = sum(prices) / len(prices)\n    return mean - prices[-1]\n' > strat.py
echo "ideas from last year" > old_notes.txt
git add .
git commit -qm "Add the strategy"
```
```git tests
The new name is there, the old files are gone: git ls-files
Git sees a rename and a deletion: git show --format= --name-status -M HEAD
Two commits: git log --format=%s
Nothing is left over: git status --short
```

### Question
One commit with two changes in it: a file with a new name, and a file less.

### Logic
`git mv` and `git rm` change the folder and the stage together, so after them you only commit.

### Code
```git
git mv strat.py mean_reversion.py
git rm old_notes.txt
git commit -m "Tidy up"
```
```git alt
mv strat.py mean_reversion.py
rm old_notes.txt
git add -A
git commit -m "Tidy up"
```
`git add -A` stages everything, deletions included. Git finds the rename either way.

## Two letters after a rename
medium | 4 | status, rename
kind: trace
part: Rename and delete

What does the last command print?

```git trace
git init -q desk
cd desk
echo "def run(): ..." > job.py
echo "old" > old.py
git add .
git commit -qm "Start"
git mv job.py nightly.py
rm old.py
git status --short
```
```out
R  job.py -> nightly.py
 D old.py
```

### Question
One file was renamed with git, the other one deleted without git. Mind which column the letters stand in.

### Logic
`git mv` stages the rename, so `R` is in the first column. `rm` only changed the folder. Git misses the file there, and that is the second column.

### Code
`git add old.py` or `git rm old.py` would stage the deletion. Then the `D` moves to the first column.
