---
title: Branches
about: Work on two things at once without mixing them
minutes: 20
---

You are in the middle of a new signal, and the fee calculation in production is wrong. With branches this is no problem: the half finished signal stays on its own line, and the repair starts from the version that works.

## A name on a commit

A **branch** is a name that points at a commit. Nothing is copied. When you commit, the name of the branch you are on moves forward to the new commit. `HEAD` means "where I am".

```git setup
git init -q desk
cd desk
echo "FEE = 0.001" > fees.py
git add .
git commit -qm "Add fees"
echo "print('run')" > run.py
git add .
git commit -qm "Add the run script"
```

```git run graph
git switch -c signal
git branch
echo "def signal(p): ..." > signal.py
git add .
git commit -qm "Start the signal"
git log --oneline
```
```out
$ git switch -c signal
Switched to a new branch 'signal'
$ git branch
  main
* signal
$ echo "def signal(p): ..." > signal.py
$ git add .
$ git commit -qm "Start the signal"
$ git log --oneline
5d4ca83 (HEAD -> signal) Start the signal
84ee20a (main) Add the run script
32918cb Add fees
```

`git switch -c signal` creates the branch and goes there. The star marks where you are. `main` stayed at the old commit, and `signal` moved on.

## Go back and forth

When you switch, git changes the files in your folder to the version of that branch.

```git run graph
git switch main
ls
echo "FEE = 0.002" > fees.py
git commit -qam "Correct the fee"
git switch signal
ls
cat fees.py
```
```out
$ git switch main
Switched to branch 'main'
$ ls
fees.py  run.py
$ echo "FEE = 0.002" > fees.py
$ git commit -qam "Correct the fee"
$ git switch signal
Switched to branch 'signal'
$ ls
fees.py  run.py  signal.py
$ cat fees.py
FEE = 0.001
```

On `main` there is no `signal.py`, and on `signal` the fee is still the old one. Now the history has two lines. `git log` shows only the commits behind you. With `--all --graph` you see all of them.

```git run
git log --oneline --all --graph
```
```out
$ git log --oneline --all --graph
* 001c29c (main) Correct the fee
| * 5d4ca83 (HEAD -> signal) Start the signal
|/  
* 84ee20a Add the run script
* 32918cb Add fees
```

`git switch -` goes back to where you were before, like `cd -`.

## Switch with unfinished work

You changed a file and did not commit. If the change does not get in the way, git takes it along. If it would be overwritten, git refuses.

```git run
echo "def signal(p): return p[-1]" > signal.py
git switch main
git status --short
```
```out
$ echo "def signal(p): return p[-1]" > signal.py
$ git switch main
error: Your local changes to the following files would be overwritten by checkout:
	signal.py
Please commit your changes or stash them before you switch branches.
Aborting
$ git status --short
 M signal.py
```

`signal.py` does not exist on `main`, so your change would have no place there, and git refuses. Nothing is lost. The simple way out: commit the unfinished work on its own branch with the message `WIP` (work in progress), and tidy up later.

```git run
git commit -qam "WIP: use the last price"
git switch main
git status --short
```
```out
$ git commit -qam "WIP: use the last price"
$ git switch main
Switched to branch 'main'
$ git status --short
```

## Tidy up

A branch that was merged is no longer needed. `-d` deletes it, but only if its commits are also in another branch. Otherwise git warns you.

```git run
git branch old-idea
git branch -d old-idea
git branch -d signal
```
```out
$ git branch old-idea
$ git branch -d old-idea
Deleted branch old-idea (was 001c29c).
$ git branch -d signal
error: the branch 'signal' is not fully merged.
If you are sure you want to delete it, run 'git branch -D signal'
```

`-D` deletes in any case. `git branch -m new-name` renames the branch you are on. `git branch -v` shows the last commit of each one.

```git run
git branch -m signal momentum
git branch -v
```
```out
$ git branch -m signal momentum
$ git branch -v
* main     001c29c Correct the fee
  momentum e2f1266 WIP: use the last price
```

> Good names say what for: `fix/fee-rounding`, `research/overnight-gap`. A slash is allowed, a space is not.

# Practice

## Your first branch
easy | 4 | switch, branch
part: A name on a commit

Create a branch `fix/fee` and go there. Change the content of `fees.py` to `FEE = 0.0005` and commit it with the message `Lower the fee`. `main` stays as it is.

```git setup
git init -q desk
cd desk
echo "FEE = 0.001" > fees.py
git add .
git commit -qm "Add fees"
```
```git tests
You are on the new branch: git branch --show-current
The new fee is on the branch: git show fix/fee:fees.py
main still has the old fee: git show main:fees.py
The history of the branch: git log --format=%s fix/fee
```

### Question
Which must come first, the commit or the branch?

### Logic
1. A commit moves the branch you are on. So create the branch first and go there.
2. `git switch -c` does both.

### Code
```git
git switch -c fix/fee
echo "FEE = 0.0005" > fees.py
git commit -am "Lower the fee"
```
```git alt
git branch fix/fee
git switch fix/fee
echo "FEE = 0.0005" > fees.py
git add fees.py
git commit -m "Lower the fee"
```
In older texts you find `git checkout -b fix/fee`. It is the same.

## Where do the names point
easy | 4 | branch, HEAD
kind: trace
part: A name on a commit

What does the last command print? `%D` prints the names that point at a commit.

```git trace
git init -q desk
cd desk
git commit -q --allow-empty -m "One"
git branch a
git commit -q --allow-empty -m "Two"
git switch -q -c b
git commit -q --allow-empty -m "Three"
git log --format="%s: %D"
```
```out
Three: HEAD -> b
Two: main
One: a
```

### Question
Write the three commits in a line. After each command, move only the name you are on.

### Logic
1. `git branch a` creates `a` at commit One and stays on `main`.
2. Commit Two moves `main`.
3. `b` starts at Two, and commit Three moves only `b`.

### Code
A branch that is not the current one never moves by itself. This is why `a` still stands at the first commit.

## Two lines of work
medium | 6 | switch, branch
part: Go back and forth

You are on `signal` with a finished commit. Now the fee on `main` has to be corrected: start a branch `hotfix` **from `main`**, write `FEE = 0.002` into `fees.py`, and commit it with the message `Correct the fee`. At the end go back to `signal`.

```git setup
git init -q desk
cd desk
echo "FEE = 0.01" > fees.py
git add .
git commit -qm "Add fees"
git switch -qc signal
echo "def signal(p): ..." > signal.py
git add .
git commit -qm "Add the signal"
```
```git tests
You are back on signal: git branch --show-current
The hotfix has the new fee: git show hotfix:fees.py
The hotfix does not contain the signal: git log --format=%s hotfix
The signal is untouched: git log --format=%s signal
main did not move: git log --format=%s main
```

### Question
Where does a new branch start if you do not say it?

### Logic
1. It starts where you are. If you create it now, the unfinished signal goes into the hotfix.
2. So go to `main` first, or name the start: `git switch -c hotfix main`.

### Code
```git
git switch -c hotfix main
echo "FEE = 0.002" > fees.py
git commit -am "Correct the fee"
git switch signal
```
```git alt
git switch main
git switch -c hotfix
echo "FEE = 0.002" > fees.py
git add .
git commit -m "Correct the fee"
git switch -
git switch signal
```

## Git says no
easy | 4 | switch
kind: choice
part: Switch with unfinished work

You try to switch and see this:

```
error: Your local changes to the following files would be overwritten by checkout:
	fees.py
Please commit your changes or stash them before you switch branches.
Aborting
```

What happened to your changes?

```choices
- They are lost, because git has overwritten your file | "Would be" and "Aborting": nothing was done.
- Git committed them for you on the old branch | Git never commits by itself.
+ They are still in your folder, and you did not switch | Git refused, so that they are not lost.
- They moved with you to the other branch | You did not switch, so nothing moved.
```

### Question
Which two words in the message tell you whether git did anything?

### Logic
1. "Would be overwritten" is about what git avoided.
2. "Aborting" says that it stopped before doing anything.

### Code
Read the last line of an error first. Most messages of git name the next step, here: commit or stash.

## On the wrong branch
medium | 6 | branch, switch
part: Switch with unfinished work

You changed `signal.py` and only now notice that you are on `main`. Nothing is committed yet. Bring the change to a new branch `research/exit`, commit it there with the message `Exit after three days`, and leave `main` as it was.

```git setup
git init -q desk
cd desk
printf 'def signal(p):\n    return p[-1] > p[0]\n' > signal.py
git add .
git commit -qm "Add the signal"
echo "HOLD = 3" >> signal.py
```
```git tests
The change is on the new branch: git show research/exit:signal.py
main has the old version: git show main:signal.py
The history of the new branch: git log --format=%s research/exit
You are on the new branch: git branch --show-current
```

### Question
What does `git switch -c` do with changes that are not committed?

### Logic
1. A new branch starts at the same commit, so no file has to change, and your work comes along.
2. After that, commit as usual.

### Code
```git
git switch -c research/exit
git commit -am "Exit after three days"
```
```git alt
git checkout -b research/exit
git add signal.py
git commit -m "Exit after three days"
```
Everybody works on the wrong branch once a week. As long as nothing is committed, one command repairs it.

## Already committed on main
hard | 7 | branch, reset
part: A name on a commit

This time you were faster: the commit `Try a wider stop` is already on `main`, but it belongs on a new branch `research/stop`. Nothing is pushed. Repair it: the new branch has the commit, and `main` points at the commit before. A branch is only a name, so think about which names have to move. `git reset --hard HEAD~1` moves the current branch back by one commit.

```git setup
git init -q desk
cd desk
echo "STOP = 0.02" > stop.py
git add .
git commit -qm "Add the stop"
echo "STOP = 0.05" > stop.py
git commit -qam "Try a wider stop"
```
```git tests
The new branch has both commits: git log --format=%s research/stop
main has only the first one: git log --format=%s main
The new stop is on the branch: git show research/stop:stop.py
The old stop is on main: git show main:stop.py
```

### Question
Before you move `main` back: which name keeps the commit from getting lost?

### Logic
1. Create the branch at the current commit, without going there: `git branch research/stop`.
2. Now `main` can move back by one. The commit is still held by the new name.

### Code
```git
git branch research/stop
git reset --hard HEAD~1
```
```git alt
git switch -c research/stop
git branch -f main HEAD~1
```
No commit was moved or copied here, only a name.

## Delete what is done
medium | 5 | branch
part: Tidy up

Three branches are left over. `fix/typo` and `fix/fee` are already contained in `main`. `research/gap` has a commit that is nowhere else, but the idea is dead, and you want it gone too. Delete all three.

```git setup
git init -q desk
cd desk
echo "FEE = 1" > fees.py
git add .
git commit -qm "Start"
git branch fix/typo
git switch -qc fix/fee
echo "FEE = 2" > fees.py
git commit -qam "Correct the fee"
git switch -q main
git merge -q fix/fee
git switch -qc research/gap
echo "def gap(): ..." > gap.py
git add .
git commit -qm "Try the gap"
git switch -q main
```
```git tests
Only main is left: git branch --format='%(refname:short)'
main is untouched: git log --format=%s main
```

### Question
For which of the three will git warn you, and why?

### Logic
1. `-d` deletes only what is contained elsewhere: this works for the two `fix` branches.
2. For `research/gap` you must say that you mean it: `-D`.

### Code
```git
git branch -d fix/typo fix/fee
git branch -D research/gap
```
```git alt
git branch -D fix/typo fix/fee research/gap
```
Get used to `-d`. It protects you from the day on which you mix up two names.

## The name was wrong
easy | 3 | branch, rename
part: Tidy up

You are on the branch `test2`. Nobody will understand this name next month. Rename the branch to `research/overnight-gap`. Its commits stay the same.

```git setup
git init -q desk
cd desk
echo "print('run')" > run.py
git add .
git commit -qm "Start"
git switch -qc test2
echo "def gap(): ..." > gap.py
git add .
git commit -qm "Trade the overnight gap"
```
```git tests
The new name is there, the old one is gone: git branch --format='%(refname:short)'
You are on it: git branch --show-current
The commits are the same: git log --format=%s
```

### Question
A branch is a name on a commit. Does anything have to be copied to change the name?

### Logic
`git branch -m` with the new name renames the branch you are on. With two names it renames any other branch.

### Code
```git
git branch -m research/overnight-gap
```
```git alt
git branch -m test2 research/overnight-gap
```
If the branch was pushed already, the server still has the old name. Then push the new one and delete the old one there.

## All of them in one picture
easy | 3 | log
kind: word
part: Go back and forth
answer: git log --oneline --all --graph | git log --oneline --graph --all | git log --all --oneline --graph | git log --all --graph --oneline | git log --graph --oneline --all | git log --graph --all --oneline

Which command prints the commits of **all** branches, one line each, with the lines between them drawn at the left? Write the whole command.

### Question
You need three options: one for the short form, one for the picture, one for all branches.

### Logic
`--oneline` makes it short, `--graph` draws the lines, `--all` includes the branches you are not on.

### Code
`git log --oneline --graph --all`. Many people make it a short command of their own: `git config --global alias.tree "log --oneline --graph --all"`, and from then on `git tree`.
