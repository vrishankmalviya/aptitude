---
title: The rescue exam
about: Ten accidents from real life. For each one: look, think, repair.
minutes: 30
---

You know all the commands now. In real life nobody tells you which one to use. Somebody only says "help, everything is gone". This module trains exactly this.

## First look, then act

Most losses do not come from the first mistake, but from hasty attempts to repair it. Three looks, before you do anything:

```git setup
server desk/alpha
git clone -q https://github.com/desk/alpha.git
cd alpha
echo "FEE = 1" > fees.py
git add .
git commit -qm "Add fees"
git push -q
echo "TAX = 1" > tax.py
git add .
git commit -qm "Add the tax"
echo "TAX = 2" > tax.py
```

```git run graph
git status -sb
git log --oneline --graph --all -8
git reflog -4
```
```out
$ git status -sb
## main...origin/main [ahead 1]
 M tax.py
$ git log --oneline --graph --all -8
* 5625307 (HEAD -> main) Add the tax
* 74abdc5 (origin/main) Add fees
$ git reflog -4
5625307 (HEAD -> main) HEAD@{0}: commit: Add the tax
74abdc5 (origin/main) HEAD@{1}: commit (initial): Add fees
```

- `git status` tells you in which situation you are, and often the way out as well.
- The graph shows where the names point.
- The reflog shows what you did last.

And a net for everything that follows: `git branch backup`. It costs nothing, and you can come back to this point at any time.

## Which tool for which accident

| What happened | What helps |
|---|---|
| a file is broken, nothing committed | `git restore file` |
| the last commit is wrong, not pushed | `git commit --amend` or `git reset` |
| a pushed commit is wrong | `git revert` |
| a commit or a branch is gone | `git reflog`, then `git branch name <number>` |
| the commit is on the wrong branch | make the right branch there, then move the wrong one back |
| in the middle of a merge or a rebase | `--abort` |
| something was staged, never committed | `git fsck --lost-found` |

Only one thing is really gone: changes that were neither committed nor staged nor stashed. So commit early. You can tidy up later.

# Practice

## Ask the right question first
easy | 4 | rescue
kind: match
part: First look, then act
labels: git status | git log --graph --all | git reflog

```pairs
Am I in the middle of a merge? => git status | It says so, and how to go on or stop.
Where was main before my last reset? => git reflog | It remembers every step of HEAD.
Which branches contain Mia's commit? => git log --graph --all | You see all lines at once.
Did I forget to stage a file? => git status | Under "not staged" or "untracked".
How far did my branch and main move apart? => git log --graph --all | Two lines, and the point where they split.
Which commit did I have checked out an hour ago? => git reflog | With a time, if you add --date=relative.
```

Which look answers the question?

### Question
Is it about now, about the commits, or about what you did?

### Logic
1. Now: status.
2. The commits: log.
3. What you did: reflog.

### Code
Type these three, before you type anything you found on the internet.

## Really gone
medium | 4 | rescue
kind: match
part: First look, then act
labels: can be saved | gone

```pairs
A commit that you removed with git reset --hard => can be saved | It is in the reflog for weeks.
Two hours of work, never staged, then git restore . => gone | Git never saw this content. Maybe your editor has a copy.
A branch that you deleted with git branch -D => can be saved | Git printed its last number, and the reflog has it as well.
A file that was staged and then overwritten => can be saved | git fsck finds the content.
A stash that you dropped by mistake => can be saved | It was a commit. git fsck shows it.
A new file that git never followed, after git clean -fd => gone | Clean deletes for good. First look with -n.
```

What is the situation?

### Question
Did git ever store this content?

### Logic
1. Committed, staged or stashed: there is an object, and it can be found.
2. Only in the folder: git does not know it.

### Code
Two commands can destroy unsaved work without asking: `git restore` and `git clean`. `git reset --hard` is the third.

## The branch is gone
medium | 6 | reflog, branch
part: Which tool for which accident

You deleted the branch `signal` with `-D`, although it was not merged. You are on `main`. Bring it back with both commits.

```git setup
git init -q desk
cd desk
echo "FEE = 1" > fees.py
git add .
git commit -qm "Start"
git switch -qc signal
echo "a" > signal.py
git add .
git commit -qm "Signal, part one"
echo "b" > signal.py
git commit -qam "Signal, part two"
git switch -q main
git branch -qD signal
```
```git tests
The branch is back with both commits: git log --format=%s signal
main did not change: git log --format=%s main
You are on main: git branch --show-current
```

### Question
Where was HEAD just before you switched to `main`?

### Logic
1. `git reflog` shows the switch at the top, and below it the last commit on `signal`.
2. This is `HEAD@{1}`.
3. A new branch with the same name at this place.

### Code
```git
git reflog
git branch signal HEAD@{1}
```
```git alt
git switch -c signal HEAD@{1}
git switch main
```

## On the wrong branch
medium | 7 | branch, reset
part: Which tool for which accident

You made two commits on `main`, but they belong on a new branch `feature/stop`. Nothing is pushed. At the end `main` is at `Start` again, the two commits are on `feature/stop`, and you are on `feature/stop`.

```git setup
git init -q desk
cd desk
echo "FEE = 1" > fees.py
git add .
git commit -qm "Start"
echo "STOP = 1" > stop.py
git add .
git commit -qm "Add the stop"
echo "STOP = 2" > stop.py
git commit -qam "Wider stop"
```
```git tests
The branch has both commits: git log --format=%s feature/stop
main is at the start: git log --format=%s main
You are on the branch: git branch --show-current
Nothing is lost: cat stop.py
```

### Question
A branch is only a name. Which two names have to be moved?

### Logic
1. A new name at the current commit: `git switch -c feature/stop`.
2. Then move `main` back by two. You are not on it any more, so `git branch -f main main~2` does it.

### Code
```git
git switch -c feature/stop
git branch -f main main~2
```
```git alt
git branch feature/stop
git reset --hard HEAD~2
git switch feature/stop
```

## The reset was too much
medium | 6 | reflog, reset
part: Which tool for which accident

You wanted to take back one commit, but you typed `git reset --hard HEAD~3`. Bring `main` to the right place: only the last commit, `Debug output`, should be gone.

```git setup
git init -q desk
cd desk
for w in "Start" "Add fees" "Add the tax" "Debug output"; do echo "$w" >> log.txt; git add .; git commit -qm "$w"; done
git reset -q --hard HEAD~3
```
```git tests
The history is right: git log --format=%s
The file fits: cat log.txt
The folder is clean: git status --porcelain
```

### Question
Which name does the commit before the reset have? And which one lies directly below it?

### Logic
1. Before the reset, HEAD was at `HEAD@{1}`, which is `Debug output`. `ORIG_HEAD` is the same.
2. One step below it: `HEAD@{1}~1`.

### Code
```git
git reset --hard HEAD@{1}~1
```
```git alt
git reset --hard ORIG_HEAD
git reset --hard HEAD~1
```

## Pushed and broken
medium | 6 | revert, push
part: Which tool for which accident

The commit `Lower the limit` is on the server and breaks production. After it came one more, correct commit. Take back only the broken one, in a way that causes no trouble for the others, and push. Leave the message that git suggests.

```git setup
server desk/alpha
git clone -q https://github.com/desk/alpha.git
cd alpha
echo "LIMIT = 100" > limits.py
git add .
git commit -qm "Add limits"
echo "LIMIT = 0" > limits.py
git commit -qam "Lower the limit"
echo "FEE = 1" > fees.py
git add .
git commit -qm "Add fees"
git push -q
```
```git tests
The limit is right again: git show origin/main:limits.py
The fees are still there: git show origin/main:fees.py
The history was only extended: git log --format=%s origin/main
```

### Question
May you remove a commit that others already have?

### Logic
1. No. So a new commit that does the opposite: `git revert`.
2. The broken one is one step back: `HEAD~1`.
3. `--no-edit` takes the suggested message.

### Code
```git
git revert --no-edit HEAD~1
git push
```
```git alt
git revert -n HEAD~1
git commit -m 'Revert "Lower the limit"'
git push
```
The second way gives a shorter message. In real work keep the line "This reverts commit ...".

## Stuck in a merge
easy | 5 | merge, abort
part: Which tool for which accident

You came back after lunch, and `git status` talks about a merge with conflicts. You do not remember it and want to go back to the state before. No commit may get lost.

```git setup
git init -q desk
cd desk
echo "FEE = 1" > fees.py
git add .
git commit -qm "Start"
git switch -qc fee
echo "FEE = 2" > fees.py
git commit -qam "Fee is two"
git switch -q main
echo "FEE = 3" > fees.py
git commit -qam "Fee is three"
git merge fee
```
```git tests
The merge is over: git status -sb
The file is as before: cat fees.py
Both branches are as before: git log --all --format=%s
```

### Question
Which word stops merge, rebase, cherry-pick and revert in the same way?

### Logic
1. `git status` names it: use "git merge --abort" to abort the merge.
2. It brings back the state before the merge.

### Code
```git
git merge --abort
```
```git alt
git reset --hard HEAD
```

## The secret in the last commits
hard | 9 | rebase, secrets
part: Which tool for which accident

Three commits are not pushed yet. In the middle one, `Connect`, there is a file `key.txt` with a password, together with `broker.py`. Remove `key.txt` so that **no** commit of the branch contains it. All three messages stay.

```git setup
git init -q desk
cd desk
echo "print('run')" > run.py
git add .
git commit -qm "Start"
echo "connect()" > broker.py
echo "hunter2" > key.txt
git add .
git commit -qm "Connect"
echo "send()" > orders.py
git add .
git commit -qm "Send orders"
```
```git tests
No commit contains the file: git log --format=%s -- key.txt
All messages are there: git log --format=%s
The other file of the commit stayed: git show HEAD~1 --format= --name-only
The rebase is finished: git status -sb | head -1
```

### Question
Why is it not enough to delete the file and commit?

### Logic
1. The commit `Connect` would still have it.
2. Stop at this commit in an interactive rebase with `edit`.
3. `git rm --cached key.txt`, `git commit --amend --no-edit`, `git rebase --continue`.

### Code
```git
git rebase -i HEAD~2
  | edit Connect
  | pick Send orders
git rm --cached key.txt
git commit --amend --no-edit
git rebase --continue
```
```git alt
git reset --soft HEAD~2
git restore --staged .
git add broker.py
git commit -m "Connect"
git add orders.py
git commit -m "Send orders"
```
If it was pushed already, the password counts as known. Change it first.

## Two people, one branch
hard | 9 | fetch, rebase, conflict
part: Which tool for which accident

Your push is refused: Mia was faster, and both of you changed `LIMIT`. Put your commit on top of Mia's, solve the conflict so that the file says `LIMIT = 70`, and push. No merge commit, and nothing from Mia may get lost.

```git setup
server desk/alpha
as mia
git clone -q https://github.com/desk/alpha.git
cd alpha
echo "LIMIT = 100" > limits.py
git add .
git commit -qm "Add limits"
git push -q
as you
git clone -q https://github.com/desk/alpha.git
cd alpha
as mia
echo "LIMIT = 80" > limits.py
git commit -qam "Limit of 80"
git push -q
as you
echo "LIMIT = 70" > limits.py
git commit -qam "Limit of 70"
git push -q
```
```git tests
The server has all three: git log --format=%s origin/main
The limit is right: git show origin/main:limits.py
Nothing is waiting: git status -sb
```

### Question
What do you need before you can put your commit on top of Mia's?

### Logic
1. Mia's commit: `git fetch`. Then `git rebase origin/main`, or both at once with `git pull --rebase`.
2. Solve it, `git add limits.py`, `git rebase --continue`.
3. A normal push is enough now, without force.

### Code
```git
git pull --rebase
echo "LIMIT = 70" > limits.py
git add limits.py
GIT_EDITOR=true git rebase --continue
git push
```
```git alt
git fetch
git rebase origin/main
git checkout --theirs limits.py
git add limits.py
GIT_EDITOR=true git rebase --continue
git push
```

## The helper went too far
hard | 8 | reflog, reset, restore
part: Which tool for which accident

An AI helper should only correct the fee. It made one commit, `Improve everything`, that changes `fees.py` and also rewrites `risk.py`. Nothing is pushed. Keep the new `fees.py`, but bring `risk.py` back to its state before. At the end there is one commit after `Start`, with the message `Correct the fee`.

```git setup
git init -q desk
cd desk
echo "FEE = 0.01" > fees.py
printf 'MAX_LOSS = 0.02\nSTOP = True\n' > risk.py
git add .
git commit -qm "Start"
echo "FEE = 0.001" > fees.py
printf 'MAX_LOSS = 0.5\n' > risk.py
git commit -qam "Improve everything"
```
```git tests
One commit with the right message: git log --format=%s
It changes only the fee: git show --format= --name-only
The risk rules are the old ones: cat risk.py
The folder is clean: git status --porcelain
```

### Question
From which commit do you take `risk.py`? And how do you change the last commit in place of making a new one?

### Logic
1. `git restore --source=HEAD~1 --staged --worktree risk.py` takes the old state, in the folder and on the stage.
2. `git commit --amend -m "Correct the fee"`.

### Code
```git
git restore --source=HEAD~1 --staged --worktree risk.py
git commit --amend -m "Correct the fee"
```
```git alt
git reset HEAD~1
git restore risk.py
git commit -am "Correct the fee"
```
This is the daily work with AI helpers: read the diff file by file, and take only what belongs to the task. A limit that quietly went from 0.02 to 0.5 is the reason why.
