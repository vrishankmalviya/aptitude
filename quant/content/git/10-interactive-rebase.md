---
title: Tidy up your commits
about: Put together, reword, reorder, drop and split commits before others see them
minutes: 25
---

While you work, you save often: "wip", "fix", "try again". That is right. But a reviewer wants to read three clear steps. Between the two lies one command: `git rebase -i`. It shows your last commits as a list, you edit the list, and git builds them anew.

> The same rule as always: only commits that nobody else has.

## The list

`git rebase -i HEAD~3` means: take the last three commits. Git opens an editor with one line per commit, **the oldest first**. You change the word in front of each line:

| Word | What happens |
|---|---|
| `pick` | keep it |
| `reword` | keep it, but change the message |
| `squash` | put it together with the one above, and edit the message |
| `fixup` | the same, but throw its message away |
| `drop` | leave it out |
| `edit` | stop here, so that you can change it |

You can also change the order of the lines. Below a command here, lines with `  | ` are what you save in the editor. In place of the number, the message of the commit is enough.

```git setup
git init -q desk
cd desk
echo "print('run')" > run.py
git add .
git commit -qm "Start"
echo "def load(): ..." > load.py
git add .
git commit -qm "Add the loader"
echo "import csv" > load.py
git commit -qam "wip"
echo "def size(v): return 0.1 / v" > size.py
git add .
git commit -qm "Size by volatility"
```

```git run graph
git log --oneline
git rebase -i HEAD~3
  | pick Add the loader
  | fixup wip
  | pick Size by volatility
git log --oneline
```
```out
$ git log --oneline
0fb8265 (HEAD -> main) Size by volatility
34fab19 wip
37c51fb Add the loader
06abc5b Start
$ git rebase -i HEAD~3
  | pick Add the loader
  | fixup wip
  | pick Size by volatility
Successfully rebased and updated refs/heads/main.
$ git log --oneline
aa7d599 (HEAD -> main) Size by volatility
0889fd7 Add the loader
06abc5b Start
```

"wip" went into "Add the loader", and its message is gone. The content at the end is exactly the same as before. Only the way to it is shorter.

## Better messages

`reword` stops at the commit and opens a second editor with the message. In the scripts here, `  ---` separates what you save in the first editor from what you save in the next one.

```git run
git rebase -i HEAD~2
  | reword Add the loader
  | pick Size by volatility
  ---
  | Read prices from CSV files
git log --oneline
```
```out
$ git rebase -i HEAD~2
  | reword Add the loader
  | pick Size by volatility
  ---
  | Read prices from CSV files
[detached HEAD ac855b1] Read prices from CSV files
 Date: Mon Mar 2 09:05:00 2026 +0000
 1 file changed, 1 insertion(+)
 create mode 100644 load.py
Successfully rebased and updated refs/heads/main.
$ git log --oneline
aa06fce (HEAD -> main) Size by volatility
ac855b1 Read prices from CSV files
06abc5b Start
```

A good message completes the sentence "If you take this commit, it will ...": *Correct the rounding of fees*. If it is not obvious, leave a line empty and write **why** below it.

## Repair an old commit

You find a mistake that belongs in a commit three steps back. Make a **fixup commit** for it, and let git sort it to the right place:

```git setup
git init -q desk
cd desk
echo "FEE = 0.01" > fees.py
git add .
git commit -qm "Start"
echo "MAX_ORDER = 1000" > limits.py
git add .
git commit -qm "Add limits"
echo "TAX = 0.2" > tax.py
git add .
git commit -qm "Add the tax"
```

```git run graph
echo "MAX_ORDER = 100" > limits.py
git commit -qa --fixup HEAD~1
git log --oneline
GIT_SEQUENCE_EDITOR=true git rebase -i --autosquash HEAD~3
git log --oneline
git show HEAD~1:limits.py
```
```out
$ echo "MAX_ORDER = 100" > limits.py
$ git commit -qa --fixup HEAD~1
$ git log --oneline
44c1cff (HEAD -> main) fixup! Add limits
7604ff2 Add the tax
2f0c3bf Add limits
30c3ee6 Start
$ GIT_SEQUENCE_EDITOR=true git rebase -i --autosquash HEAD~3
Successfully rebased and updated refs/heads/main.
$ git log --oneline
c9a78f8 (HEAD -> main) Add the tax
e9f4082 Add limits
30c3ee6 Start
$ git show HEAD~1:limits.py
MAX_ORDER = 100
```

`--fixup` gives the commit the name of the one it belongs to. `--autosquash` moves it there and marks it with `fixup`. `GIT_SEQUENCE_EDITOR=true` only says: the list is fine, do not open it.

## Split a commit

A commit contains two topics. Stop at it with `edit`, take it apart, and commit twice:

```git setup
git init -q desk
cd desk
echo "print('run')" > run.py
git add .
git commit -qm "Start"
echo "FEE = 0.001" > fees.py
echo "def signal(p): ..." > signal.py
git add .
git commit -qm "Fees and signal"
echo "TAX = 0.2" > tax.py
git add .
git commit -qm "Add the tax"
```

```git run
git rebase -i HEAD~2
  | edit Fees and signal
  | pick Add the tax
git reset HEAD~1
git add fees.py
git commit -qm "Add fees"
git add signal.py
git commit -qm "Add the signal"
git rebase --continue
git log --oneline
```
```out
$ git rebase -i HEAD~2
  | edit Fees and signal
  | pick Add the tax
Stopped at f027d8d...  Fees and signal
You can amend the commit now, with

  git commit --amend 

Once you are satisfied with your changes, run

  git rebase --continue
$ git reset HEAD~1
$ git add fees.py
$ git commit -qm "Add fees"
$ git add signal.py
$ git commit -qm "Add the signal"
$ git rebase --continue
Successfully rebased and updated refs/heads/main.
$ git log --oneline
c25fc71 (HEAD -> main) Add the tax
7cd0c62 Add the signal
84e6dda Add fees
06abc5b Start
```

`git reset HEAD~1` takes the commit back and leaves its files in the folder. This works anywhere, not only in a rebase.

# Practice

## Which word
easy | 5 | rebase, interactive
kind: match
part: The list
labels: reword | fixup | drop | edit | pick

What do you write in front of the line?

```pairs
The commit is good, but its message is "asdf" => reword | It keeps the content and asks for a new message.
"typo", a small correction of the commit above => fixup | It goes into the one above, and nobody needs its message.
A print for debugging that was committed alone => drop | The commit disappears together with its change.
One commit with two topics => edit | Git stops there, and you take it apart.
A commit that is fine => pick | Nothing happens to it.
```

### Question
For each line: does the content stay, does the message stay, does it remain a commit of its own?

### Logic
1. Content stays, new message: `reword`.
2. Content stays, no commit of its own: `fixup`.
3. Content goes: `drop`.
4. You want to do something by hand: `edit`.

### Code
The list in the editor explains all words at its end. You do not have to remember them.

## Three into one
easy | 6 | squash, fixup
part: The list

The last three commits belong together. Make one commit with the message `Add the stop` out of them. `Start` stays as it is.

```git setup
git init -q desk
cd desk
echo "print('run')" > run.py
git add .
git commit -qm "Start"
echo "STOP = 0.2" > stop.py
git add .
git commit -qm "Add the stop"
echo "STOP = 0.02" > stop.py
git commit -qam "oops, one zero too few"
echo "STOP = 0.02  # two percent" > stop.py
git commit -qam "comment"
```
```git tests
Two commits: git log --format=%s
The content is the last version: git show HEAD:stop.py
Nothing is left over: git status -sb
```

### Question
Which of the three lines keeps the word `pick`?

### Logic
1. The oldest one is at the top. It has the right message, so it stays `pick`.
2. The other two become `fixup`.

### Code
```git
git rebase -i HEAD~3
  | pick Add the stop
  | fixup oops, one zero too few
  | fixup comment
```
```git alt
git reset --soft HEAD~3
git commit -m "Add the stop"
```

## The print has to go
medium | 6 | drop, reorder
part: The list

Of the last three commits, `Debug output` must disappear, and the other two should change places: `Add the test` comes first, `Add the signal` second.

```git setup
git init -q desk
cd desk
echo "print('run')" > run.py
git add .
git commit -qm "Start"
echo "def signal(p): return p[-1] > p[0]" > signal.py
git add .
git commit -qm "Add the signal"
echo "print('here')" > debug.py
git add .
git commit -qm "Debug output"
echo "assert True" > test_signal.py
git add .
git commit -qm "Add the test"
```
```git tests
The order is right: git log --format=%s
The debug file is gone: ls
The rebase is finished: git status -sb
```

### Question
What is the newest commit in the list: the first line or the last one?

### Logic
1. The first line is the oldest. So write `Add the test` above `Add the signal`.
2. `drop` in front of the third, or simply leave its line out.

### Code
```git
git rebase -i HEAD~3
  | pick Add the test
  | pick Add the signal
  | drop Debug output
```
```git alt
git rebase -i HEAD~3
  | pick Add the test
  | pick Add the signal
```
Changing the order is only harmless if the commits do not touch the same lines. Otherwise there is a conflict, as in any rebase.

## Say it better
medium | 6 | reword
part: Better messages

The commit before the last one has the message `stuff`. It should be `Charge the borrow rate for short positions`. The content and the last commit stay.

```git setup
git init -q desk
cd desk
echo "print('run')" > run.py
git add .
git commit -qm "Start"
echo "BORROW = 0.03" > borrow.py
git add .
git commit -qm "stuff"
echo "TAX = 0.2" > tax.py
git add .
git commit -qm "Add the tax"
```
```git tests
The messages are right: git log --format=%s
The files are complete: ls
The rebase is finished: git status -sb
```

### Question
Why is `git commit --amend` not enough here?

### Logic
1. `--amend` only reaches the last commit.
2. Take the last two into the list, and write `reword` in front of `stuff`.
3. In the second editor, save the new message.

### Code
```git
git rebase -i HEAD~2
  | reword stuff
  | pick Add the tax
  ---
  | Charge the borrow rate for short positions
```
```git alt
git rebase -i HEAD~2
  | edit stuff
  | pick Add the tax
git commit --amend -m "Charge the borrow rate for short positions"
git rebase --continue
```

## A message for the future
easy | 4 | messages
kind: choice
part: Better messages

In a year, somebody asks why orders are cut into pieces of 5,000 shares. Which message helps most?

```choices
- `Change order size` | It repeats what the diff shows anyway.
- `Fix bug reported by Mia` | Which bug? In a year nobody remembers the talk.
+ `Cut orders at 5,000 shares: larger ones moved the price in the March test` | What, and why, in one line.
- `Update execution.py, line 80, MAX_SLICE from 20000 to 5000` | All of this is in the diff. The reason is missing.
```

### Question
What can nobody find out from the changed lines, however long they look at them?

### Logic
1. The diff shows what and where.
2. Only the message can say why.

### Code
Longer reasons go below an empty line. With `git log -S5000` or `git blame` people will find your sentence exactly when they need it.

## The mistake three commits back
hard | 8 | fixup, autosquash
part: Repair an old commit

In the commit `Add fees`, the fee should be `FEE = 0.0005`. Two more commits lie above it, and nothing is pushed. Repair it so that there are still four commits, with the same messages and in the same order.

```git setup
git init -q desk
cd desk
echo "print('run')" > run.py
git add .
git commit -qm "Start"
echo "FEE = 0.005" > fees.py
git add .
git commit -qm "Add fees"
echo "TAX = 0.2" > tax.py
git add .
git commit -qm "Add the tax"
echo "STOP = 0.02" > stop.py
git add .
git commit -qm "Add the stop"
```
```git tests
Four commits, same messages: git log --format=%s
The commit itself is right now: git show HEAD~2:fees.py
The rebase is finished: git status -sb
```

### Question
You can commit the correction now, at the end. How does it get to the right place?

### Logic
1. Write the right value and commit it with `--fixup HEAD~2`, because `Add fees` is two steps back.
2. Then rebase the last four commits with `--autosquash`.

### Code
```git
echo "FEE = 0.0005" > fees.py
git commit -a --fixup HEAD~2
GIT_SEQUENCE_EDITOR=true git rebase -i --autosquash HEAD~4
```
```git alt
git rebase -i HEAD~3
  | edit Add fees
  | pick Add the tax
  | pick Add the stop
echo "FEE = 0.0005" > fees.py
git commit -a --amend --no-edit
git rebase --continue
```
`git config --global rebase.autosquash true` makes this the normal case for `rebase -i`.

## How many are left
easy | 3 | rebase, autosquash
kind: number
part: Repair an old commit
answer: 3
unit: commits

Your branch has these commits, the oldest first: `Add fees`, `Add the tax`, `fixup! Add fees`, `Add the stop`, `fixup! Add fees`. You run `git rebase -i --autosquash` over all five and save the list as it is. How many commits are there afterwards?

### Question
Where do the two commits with `fixup!` go?

### Logic
1. Both go directly below `Add fees` and become a part of it.
2. `Add fees`, `Add the tax` and `Add the stop` stay.

### Code
```py
commits = ["Add fees", "Add the tax", "fixup! Add fees", "Add the stop", "fixup! Add fees"]
print(sum(not c.startswith("fixup!") for c in commits))
```
The final content is the same as before. If a fixup touches a line that a later commit has changed, there is a conflict to solve.

## Two topics, two commits
hard | 9 | edit, split
part: Split a commit

The commit `Many things` contains the new fee in `fees.py` and a new file `report.py`. Split it into two commits, first `Lower the fee`, then `Add the report`. The commit `Add the stop` stays on top.

```git setup
git init -q desk
cd desk
echo "FEE = 0.001" > fees.py
git add .
git commit -qm "Start"
echo "FEE = 0.0005" > fees.py
echo "print('report')" > report.py
git add .
git commit -qm "Many things"
echo "STOP = 0.02" > stop.py
git add .
git commit -qm "Add the stop"
```
```git tests
Four commits in the right order: git log --format=%s
The first one changes only the fee: git show --format= --name-only HEAD~2
The second one only adds the report: git show --format= --name-only HEAD~1
The rebase is finished: git status -sb
```

### Question
When git stops at the commit, it is already made. How do you get its changes back into the folder?

### Logic
1. `git rebase -i HEAD~2` with `edit` in front of `Many things`.
2. `git reset HEAD~1` takes the commit back, its changes stay in the folder.
3. Two times add and commit, then `git rebase --continue`.

### Code
```git
git rebase -i HEAD~2
  | edit Many things
  | pick Add the stop
git reset HEAD~1
git add fees.py
git commit -m "Lower the fee"
git add report.py
git commit -m "Add the report"
git rebase --continue
```
If both topics are in the same file, use `git add -p` for the first commit.

## Lost in the middle
easy | 3 | rebase, abort
kind: word
part: Split a commit
answer: git rebase --abort

You are in the middle of an interactive rebase and no longer know what you did. Which command brings back everything as it was before you started? Write the whole command.

### Question
The state before the rebase is still there. Which option gives up in the middle?

### Logic
Merge, rebase, cherry-pick and revert all have the same three: `--continue`, `--skip` and `--abort`.

### Code
`git rebase --abort`. If you notice the mistake only **after** the rebase, the reflog helps: `git reset --hard ORIG_HEAD` goes back to the state before it.
