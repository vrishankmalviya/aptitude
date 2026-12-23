---
title: The first commit
about: Start a repository, stage, commit, read the history
minutes: 20
---

Git keeps versions of a folder. You decide when a version is worth keeping, and later you can go back to any of them. Every trading desk that writes code works this way.

Every idea below comes with commands and what they print. Then it is your turn: write the commands in the editor, one per line. **Run** shows what git answers, **Check** tests the result. Each run starts from the same repository, so try things out. You cannot break anything.

## A folder git watches

`git init` turns a folder into a **repository**. `git status` tells you where you stand. It only looks and never changes anything, so run it whenever you are unsure.

```git run
mkdir desk
cd desk
git init
git status
```
```out
$ mkdir desk
$ cd desk
$ git init
Initialized empty Git repository in /home/you/desk/.git/
$ git status
On branch main

No commits yet

nothing to commit (create/copy files and use "git add" to track)
```

Git is watching, but nothing is saved yet. Now a file appears.

```git run
echo "FEE = 0.001" > fees.py
git status
```
```out
$ echo "FEE = 0.001" > fees.py
$ git status
On branch main

No commits yet

Untracked files:
  (use "git add <file>..." to include in what will be committed)
	fees.py

nothing added to commit but untracked files present (use "git add" to track)
```

A new file is **untracked**: git sees it and leaves it alone until you say otherwise. The short form says the same in one line per file. `??` means untracked.

```git run
git status --short
```
```out
$ git status --short
?? fees.py
```

Everything git knows is in the hidden folder `.git`. Delete that folder and the history is gone, while your files stay.

```git run
ls -a
```
```out
$ ls -a
.  ..  .git  fees.py
```

> Run `git init` in the project folder, never in your home folder. Otherwise git wants to watch every file you own.

## Stage, then commit

Saving takes two steps. `git add` puts a file on the **stage**, the list of what goes into the next commit. `git commit` saves exactly what is on the stage, with a message.

```git run graph
git add fees.py
git status --short
git commit -m "Add the exchange fee"
```
```out
$ git add fees.py
$ git status --short
A  fees.py
$ git commit -m "Add the exchange fee"
[main (root-commit) 13f2650] Add the exchange fee
 1 file changed, 1 insertion(+)
 create mode 100644 fees.py
```

`A` meant added to the stage. After the commit the stage is empty again, and the first commit stands in the picture. The seven characters next to it are the start of its **hash**, the name git gave it.

Change the file, and the same two steps save the next version.

```git run graph
echo "TAX = 0.2" >> fees.py
git status --short
git add fees.py
git status --short
git commit -m "Add the tax rate"
```
```out
$ echo "TAX = 0.2" >> fees.py
$ git status --short
 M fees.py
$ git add fees.py
$ git status --short
M  fees.py
$ git commit -m "Add the tax rate"
[main 8b3bc48] Add the tax rate
 1 file changed, 1 insertion(+)
```

Look at the two letters closely. ` M` in the second column is a change in your folder that is not staged. `M ` in the first column is staged.

The stage holds the file as it was at the moment of `git add`. If you change it again afterwards, the later change is not in the commit.

```git run
echo "SLIPPAGE = 0.0005" >> fees.py
git add fees.py
echo "BORROW = 0.03" >> fees.py
git status --short
git commit -m "Add slippage"
git status --short
```
```out
$ echo "SLIPPAGE = 0.0005" >> fees.py
$ git add fees.py
$ echo "BORROW = 0.03" >> fees.py
$ git status --short
MM fees.py
$ git commit -m "Add slippage"
[main d4a32d2] Add slippage
 1 file changed, 1 insertion(+)
$ git status --short
 M fees.py
```

`MM` said it: one change staged, another one not. The borrow rate is still waiting in your folder.

`git commit -am "message"` stages every tracked file that changed and commits in one go. It skips untracked files.

```git run
git commit -am "Add the borrow rate"
git status
```
```out
$ git commit -am "Add the borrow rate"
[main d2470e8] Add the borrow rate
 1 file changed, 1 insertion(+)
$ git status
On branch main
nothing to commit, working tree clean
```

## Read the history

`git log` shows the commits, newest first.

```git run
git log
```
```out
$ git log
commit d2470e85b7e166ed50d9c1bbf93365b652b9f489 (HEAD -> main)
Author: You <you@desk.example>
Date:   Mon Mar 2 09:16:00 2026 +0000

    Add the borrow rate

commit d4a32d23b9ee72470cadea07fc87684935c81d5d
Author: You <you@desk.example>
Date:   Mon Mar 2 09:14:00 2026 +0000

    Add slippage

commit 8b3bc4858bb5cc7a41ea43d8adda02ac27aad185
Author: You <you@desk.example>
Date:   Mon Mar 2 09:11:00 2026 +0000

    Add the tax rate

commit 13f265045593c04d34d7826e9b0adc9116906cea
Author: You <you@desk.example>
Date:   Mon Mar 2 09:07:00 2026 +0000

    Add the exchange fee
```

One line per commit is easier to read. `-2` shows only the last two.

```git run
git log --oneline
git log --oneline -2
```
```out
$ git log --oneline
d2470e8 (HEAD -> main) Add the borrow rate
d4a32d2 Add slippage
8b3bc48 Add the tax rate
13f2650 Add the exchange fee
$ git log --oneline -2
d2470e8 (HEAD -> main) Add the borrow rate
d4a32d2 Add slippage
```

`git show` opens one commit: who, when, why, and the lines that changed. `+` lines were added, `-` lines were removed. Without a hash it shows the last commit, which is called `HEAD`.

```git run
git show
```
```out
$ git show
commit d2470e85b7e166ed50d9c1bbf93365b652b9f489 (HEAD -> main)
Author: You <you@desk.example>
Date:   Mon Mar 2 09:16:00 2026 +0000

    Add the borrow rate

diff --git a/fees.py b/fees.py
index e57c45a..60fb16b 100644
--- a/fees.py
+++ b/fees.py
@@ -1,3 +1,4 @@
 FEE = 0.001
 TAX = 0.2
 SLIPPAGE = 0.0005
+BORROW = 0.03
```

`HEAD~1` is the commit before it, `HEAD~2` the one before that. `--stat` shows only which files changed.

```git run
git show --stat HEAD~2
```
```out
$ git show --stat HEAD~2
commit 8b3bc4858bb5cc7a41ea43d8adda02ac27aad185
Author: You <you@desk.example>
Date:   Mon Mar 2 09:11:00 2026 +0000

    Add the tax rate

 fees.py | 1 +
 1 file changed, 1 insertion(+)
```

`git log -- file` lists only the commits that touched this file. That is how you find out since when something is the way it is.

```git run
echo "print('daily report')" > report.py
git add report.py
git commit -qm "Add the daily report"
git log --oneline -- report.py
```
```out
$ echo "print('daily report')" > report.py
$ git add report.py
$ git commit -qm "Add the daily report"
$ git log --oneline -- report.py
f863884 (HEAD -> main) Add the daily report
```

## One idea per commit

A commit is useful later if it holds one idea and its message says why. You will want to read it, undo it or copy it to another branch as one piece.

Here two ideas are mixed in your folder: a fix and a new feature. Add them one at a time.

```git run graph
echo "print('fees corrected')" >> report.py
echo "def sharpe(returns): ..." > stats.py
git status --short
git add report.py
git commit -m "Fix the fee line in the report"
git add stats.py
git commit -m "Add the Sharpe ratio"
```
```out
$ echo "print('fees corrected')" >> report.py
$ echo "def sharpe(returns): ..." > stats.py
$ git status --short
 M report.py
?? stats.py
$ git add report.py
$ git commit -m "Fix the fee line in the report"
[main 03d8511] Fix the fee line in the report
 1 file changed, 1 insertion(+)
$ git add stats.py
$ git commit -m "Add the Sharpe ratio"
[main 4d04cca] Add the Sharpe ratio
 1 file changed, 1 insertion(+)
 create mode 100644 stats.py
```

`git add .` stages everything in the folder, including files you never meant to share. Look at `git status --short` first.

A good message completes the sentence "This commit will ...". *Fix the fee line in the report* tells you something in half a year. *Changes* does not.

# Practice

## Watch the right folder
easy | 3 | init, status
part: A folder git watches

Your home folder holds the folder `research` with two files. Turn `research` into a repository. Your home folder itself must not become one. Do not commit anything yet.

```git setup
mkdir research
echo "WINDOW = 20" > research/momentum.py
echo "FEE = 0.001" > research/costs.py
```
```git tests
The folder research is a repository: git -C research status --short
The home folder is not: git status --short
```

### Question
You start in `~`, your home folder. The files are one level deeper, in `research`. After your work git must watch `research` and nothing above it.

### Logic
`git init` works on the folder you are in. So go there first, or tell it the folder by name.

### Code
```git
cd research
git init
```
```git alt
git init research
```
Both give the same result. Check with `git status` before you go on: it lists the two files as untracked.

## Read the two letters
easy | 4 | status, stage
kind: trace
part: A folder git watches

What does the last command print? Mind the spaces: the first column is the stage, the second one is your folder.

```git trace
git init -q desk
cd desk
echo "FEE = 0.001" > fees.py
echo "TAX = 0.2" > tax.py
git add fees.py
git status --short
```
```out
A  fees.py
?? tax.py
```

### Question
Two files were made, and one of them was staged. `git status --short` prints one line per file: two characters, a space, the name.

### Logic
`fees.py` is new and on the stage, so its first character is `A` and its second one a space. `tax.py` was never added. Git shows two question marks for it. Files on the stage come first.

### Code
The first line has two spaces before the name: one is the empty second column, the other one separates the letters from the name.

## Commit only one of two files
easy | 4 | add, commit
part: Stage, then commit

In `desk` there are two new files. `fees.py` is ready, `scratch.txt` is private notes. Commit `fees.py` with the message `Add the fees`. Leave `scratch.txt` alone.

```git setup
git init -q desk
cd desk
echo "FEE = 0.001" > fees.py
echo "ask Ben about borrow costs" > scratch.txt
```
```git tests
There is one commit with the right message: git log --format=%s
It holds only fees.py: git show --name-only --format= HEAD
The notes are still there and untracked: git status --short
```

### Question
One commit, one file in it. Afterwards git still lists `scratch.txt` as untracked.

### Logic
The commit takes what is on the stage. So put only `fees.py` there. `git add .` would take both.

### Code
```git
git add fees.py
git commit -m "Add the fees"
```

## What went into the commit
medium | 5 | stage, commit
kind: trace
part: Stage, then commit

The file changes twice, but it is staged only once. `git show HEAD:limits.py` prints the file as the last commit has it. What does it print here?

```git trace
git init -q desk
cd desk
echo "MAX_ORDER = 100" > limits.py
git add limits.py
echo "MAX_DAY = 5000" >> limits.py
git commit -qm "Add limits"
git show HEAD:limits.py
```
```out
MAX_ORDER = 100
```

### Question
Work out what was on the stage at the moment of the commit. The version in the folder does not matter.

### Logic
`git add` copies the file to the stage. At that moment it had one line. The second line came later and only changed the folder, so the commit does not have it.

### Code
Only the first line was committed. `git status --short` would now show ` M limits.py`, because the folder is one line ahead of the commit.

## Save the change that was left out
easy | 4 | add, commit
part: Stage, then commit

Somebody staged `limits.py`, changed it once more and committed. The second limit is missing from the commit. Save it as a second commit with the message `Add the daily limit`.

```git setup
git init -q desk
cd desk
echo "MAX_ORDER = 100" > limits.py
git add limits.py
echo "MAX_DAY = 5000" >> limits.py
git commit -qm "Add the order limit"
```
```git tests
Two commits: git log --format=%s
The last commit has both limits: git show HEAD:limits.py
Nothing is left over: git status --short
```

### Question
`git status` shows a change that is not committed yet. That is the missing line.

### Logic
Stage the file again, then commit. Or let `commit -a` stage it for you, since the file is already tracked.

### Code
```git
git add limits.py
git commit -m "Add the daily limit"
```
```git alt
git commit -am "Add the daily limit"
```

## The commit that changed the fee
medium | 6 | log, show
part: Read the history

The fee in `fees.py` was right once and is wrong now. Find the commit that changed it. Mark it with a tag: `git tag found <hash>` puts the name `found` on a commit.

```git setup
git init -q desk
cd desk
printf 'FEE = 0.001\nTAX = 0.2\n' > fees.py
git add fees.py
git commit -qm "Add fees and tax"
echo "print('report')" > report.py
git add report.py
git commit -qm "Add the report"
printf 'FEE = 0.01\nTAX = 0.2\n' > fees.py
git commit -qam "Clean up"
echo "print('done')" >> report.py
git commit -qam "Say when the report is done"
printf 'FEE = 0.01\nTAX = 0.25\n' > fees.py
git commit -qam "New tax rate"
```
```git tests
The tag is on the right commit: git log -1 --format=%s found
```

### Question
Two commits after the first one touched `fees.py`. Only one of them changed the line with `FEE`.

### Logic
`git log --oneline -- fees.py` leaves the commits that touched this file. Open them one by one with `git show` and read the `-` and `+` lines.

### Code
```git
git log --oneline -- fees.py
git show HEAD~2
git tag found HEAD~2
```
The change hid behind the message *Clean up*. `git log -p -- fees.py` shows all changes to the file in one go, which is often the fastest way.

## Newest first
easy | 3 | log
kind: trace
part: Read the history

What does the last command print? `--format=%s` prints only the message of each commit.

```git trace
git init -q desk
cd desk
git commit -q --allow-empty -m "Load prices"
git commit -q --allow-empty -m "Clean prices"
git commit -q --allow-empty -m "Compute returns"
git log -2 --format=%s
```
```out
Compute returns
Clean prices
```

### Question
Three commits were made. The last command shows two of them, one message per line.

### Logic
`git log` starts at the newest commit and walks back. `-2` stops after two.

### Code
The newest one comes first. `--allow-empty` lets a commit through that changes no file, which is handy for trying things out.

## Two ideas, two commits
medium | 6 | add, commit
part: One idea per commit

Two things changed in `desk`: `fees.py` has a corrected fee, and `borrow.py` is new. Make two commits. The first one is the fix with the message `Correct the fee`, the second one is the new file with the message `Add borrow costs`.

```git setup
git init -q desk
cd desk
echo "FEE = 0.01" > fees.py
git add fees.py
git commit -qm "Add the fee"
echo "FEE = 0.001" > fees.py
echo "BORROW = 0.03" > borrow.py
```
```git tests
Three commits, the fix before the new file: git log --format=%s
The fix changed only fees.py: git show --name-only --format= HEAD~1
The last commit holds only borrow.py: git show --name-only --format= HEAD
Nothing is left over: git status --short
```

### Question
At the end the log shows three commits. Each of the two new ones touches exactly one file.

### Logic
Stage one file, commit, then stage the other one and commit again. The order of the commits is the order in which you make them.

### Code
```git
git add fees.py
git commit -m "Correct the fee"
git add borrow.py
git commit -m "Add borrow costs"
```

## The key that must not get in
medium | 6 | add, stage, secrets
kind: bug
part: One idea per commit

A colleague typed these lines to save a new strategy. One of them put something into the commit that must never be there. Click it. Then commit it the right way, with the same message.

```git setup
git init -q desk
cd desk
echo "def signal(prices): ..." > strategy.py
echo "def size(signal): ..." > sizing.py
echo "BROKER_KEY=8f31c0aa" > broker.env
```
```git buggy
git status --short
git add .  #!bug
git commit -m "Add the strategy"
git log --oneline
```
```git tests
One commit with the right message: git log --format=%s
It holds the two code files and nothing else: git show --name-only --format= HEAD
The key is still untracked: git status --short
```

### Question
Look at the files in the folder. One of them holds a key for the broker. Which line takes it into the commit?

### Logic
`git add .` takes everything in the folder, the key included. Name the files you want instead.

### Code
```git
git add strategy.py sizing.py
git commit -m "Add the strategy"
```
A key that was pushed once counts as stolen, even if you delete it in the next commit, because the history still has it. In the next lesson `.gitignore` makes sure git never offers the file again.
