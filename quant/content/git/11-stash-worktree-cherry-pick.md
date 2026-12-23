---
title: Do something else for a moment
about: Put work aside, use two folders at once, take one single commit
minutes: 20
---

You are in the middle of something, and an urgent task comes in. Three tools help here, each for another case.

| Tool | For |
|---|---|
| `git stash` | put unfinished changes aside for some minutes |
| `git worktree` | have two branches open at the same time, in two folders |
| `git cherry-pick` | take one commit from another branch |

## Put it aside

`git stash` takes your changes out of the folder and keeps them on a pile. The folder is clean, and you can switch.

```git setup
git init -q desk
cd desk
echo "FEE = 0.001" > fees.py
echo "def signal(p): ..." > signal.py
git add .
git commit -qm "Start"
```

```git run
echo "def signal(p): return p[-1]" > signal.py
git stash push -m "signal, half done"
git status --short
cat signal.py
git stash list
```
```out
$ echo "def signal(p): return p[-1]" > signal.py
$ git stash push -m "signal, half done"
Saved working directory and index state On main: signal, half done
$ git status --short
$ cat signal.py
def signal(p): ...
$ git stash list
stash@{0}: On main: signal, half done
```

Now do the urgent thing. After that, `git stash pop` puts the changes back and removes them from the pile.

```git run
echo "FEE = 0.002" > fees.py
git commit -qam "Correct the fee"
git stash pop
```
```out
$ echo "FEE = 0.002" > fees.py
$ git commit -qam "Correct the fee"
$ git stash pop
On branch main
Changes not staged for commit:
  (use "git add <file>..." to update what will be committed)
  (use "git restore <file>..." to discard changes in working directory)
	modified:   signal.py

no changes added to commit (use "git add" and/or "git commit -a")
Dropped refs/stash@{0} (54b1a1a3dbe43a8a12b679c7ae730c3adfe1aad2)
```

- `git stash show -p` shows what is on the pile, `git stash drop` throws the top one away.
- New files that git does not know stay in the folder. With `-u` they go along.
- `git stash apply` puts the changes back, but keeps them on the pile as well.

> The pile is only for minutes. For longer, commit on a branch with the message `WIP`. Old stashes are forgotten, and nobody knows what they were for.

## Two folders at once

A backtest runs for two hours in your folder, and the files must not change while it runs. But you want to go on working. `git worktree` opens a second folder for another branch, with the same repository behind it.

```git run
git worktree add -b hotfix ../desk-hotfix
git worktree list
cd ../desk-hotfix
echo "TAX = 0.2" > tax.py
git add .
git commit -qm "Add the tax"
cd ../desk
git log --oneline --all
```
```out
$ git worktree add -b hotfix ../desk-hotfix
Preparing worktree (new branch 'hotfix')
HEAD is now at ed210dd Correct the fee
$ git worktree list
/home/you/desk         ed210dd [main]
/home/you/desk-hotfix  ed210dd [hotfix]
$ cd ../desk-hotfix
$ echo "TAX = 0.2" > tax.py
$ git add .
$ git commit -qm "Add the tax"
$ cd ../desk
$ git log --oneline --all
ead0197 (hotfix) Add the tax
ed210dd (HEAD -> main) Correct the fee
55924a7 Start
```

There is no second clone, and nothing to push between the two folders: a commit in one is known in the other at once. A branch can only be open in one folder at a time. When you are done:

```git run
git worktree remove ../desk-hotfix
git worktree list
```
```out
$ git worktree remove ../desk-hotfix
$ git worktree list
/home/you/desk  ed210dd [main]
```

The branch `hotfix` and its commit stay. This is also the best way to let several AI helpers work at the same time: each one gets a branch and a folder, and they do not get in each other's way.

## Take one commit

On the branch `research` there is a correction that `main` needs now. The rest of the branch is not ready. `git cherry-pick` copies this one commit.

```git setup
git init -q desk
cd desk
printf 'FEE = 0.01\nTAX = 0.2\n' > costs.py
git add .
git commit -qm "Start"
git switch -qc research
echo "def gap(): ..." > gap.py
git add .
git commit -qm "Try the gap"
sed -i "s/0.01/0.001/" costs.py
git commit -qam "Correct the fee, one zero was missing"
echo "def gap(): return 1" > gap.py
git commit -qam "Go on with the gap"
git switch -q main
```

```git run graph
git log --oneline research
git cherry-pick research~1
git log --oneline
cat costs.py
```
```out
$ git log --oneline research
128daf3 (research) Go on with the gap
ee88568 Correct the fee, one zero was missing
18e40cf Try the gap
0dca851 (HEAD -> main) Start
$ git cherry-pick research~1
[main 8e2031b] Correct the fee, one zero was missing
 Date: Mon Mar 2 09:07:00 2026 +0000
 1 file changed, 1 insertion(+), 1 deletion(-)
$ git log --oneline
8e2031b (HEAD -> main) Correct the fee, one zero was missing
0dca851 Start
$ cat costs.py
FEE = 0.001
TAX = 0.2
```

`research~1` is the commit before the last one of the branch. The copy has another number, but the same change and message. With `-x` git adds the line "cherry picked from commit ..." to the message, so everybody can see where it came from.

If the commit does not fit, there is a conflict. Solve it, stage it, then `git cherry-pick --continue`.

# Practice

## Which tool
easy | 5 | stash, worktree, cherry-pick
kind: match
part: Put it aside
labels: git stash | git worktree | git cherry-pick

```pairs
A quick look at main, in ten minutes you go on => git stash | Aside and back, nothing is left over.
A long backtest runs in this folder, and you want to work on a repair => git worktree | The files of the running program must not change.
The release branch needs exactly one correction from main => git cherry-pick | One commit, not all of them.
Three AI helpers work on three tasks in the same project => git worktree | Each one with its own folder and branch.
git pull refuses, because you have one changed line => git stash | Aside, pull, back again.
```

Which one fits?

### Question
Is it about unfinished changes, about two folders, or about a finished commit?

### Logic
1. Not committed, short: stash.
2. Two states at the same time: worktree.
3. One finished commit in another place: cherry-pick.

### Code
`git pull --autostash` does the last case by itself: aside, pull, back.

## Aside and back
easy | 6 | stash
part: Put it aside

You are on `signal` with a change in `signal.py` that is not committed. Put it aside, correct the fee on `main` (`FEE = 0.002`, message `Correct the fee`), go back to `signal`, and bring your change back.

```git setup
git init -q desk
cd desk
echo "FEE = 0.001" > fees.py
echo "def signal(p): ..." > signal.py
git add .
git commit -qm "Start"
git switch -qc signal
echo "def signal(p): return p[0]" > signal.py
git commit -qam "First idea"
echo "def signal(p): return p[-1]" > signal.py
```
```git tests
The fee is corrected on main: git show main:fees.py
You are back on signal: git branch --show-current
Your change is back and not committed: git diff --stat
The change is right: cat signal.py
The pile is empty: git stash list
```

### Question
What stands on the pile while you are on `main`? Which command takes it off again?

### Logic
1. `git stash`, `git switch main`, edit, commit.
2. `git switch signal`, `git stash pop`.

### Code
```git
git stash
git switch main
echo "FEE = 0.002" > fees.py
git commit -am "Correct the fee"
git switch signal
git stash pop
```
```git alt
git worktree add ../quick main
echo "FEE = 0.002" > ../quick/fees.py
git -C ../quick commit -am "Correct the fee"
git worktree remove ../quick
```
The second way uses a worktree, and your change does not have to move at all.

## What stays behind
medium | 4 | stash
kind: trace
part: Put it aside

What does the last command print?

```git trace
git init -q desk
cd desk
echo "FEE = 1" > fees.py
git add .
git commit -qm "Start"
echo "FEE = 2" > fees.py
echo "remember" > notes.txt
git stash -q
git status --short
```
```out
?? notes.txt
```

### Question
Which of the two files does git know?

### Logic
1. `fees.py` is tracked, its change goes on the pile.
2. `notes.txt` is new. Without `-u` it stays in the folder.

### Code
This is a frequent surprise: you put your work aside, switch the branch, and the new file is still there. Use `git stash -u`.

## The second folder
medium | 6 | worktree
part: Two folders at once

Open a second folder `../desk-release` for a new branch `release`, starting at the tag `v1.0`. In this folder, write `FEE = 0.0009` into `fees.py` and commit it with the message `Correct the fee for the release`. Your own folder stays on `main`.

```git setup
git init -q desk
cd desk
echo "FEE = 0.001" > fees.py
git add .
git commit -qm "Version one"
git tag v1.0
echo "def new(): ..." > new.py
git add .
git commit -qm "Something new"
```
```git tests
The release has the corrected fee: git show release:fees.py
The release does not contain the new things: git log --format=%s release
Your folder is still on main: git branch --show-current
The second folder is on release: git -C ../desk-release branch --show-current
```

### Question
What must `git worktree add` know: a folder, a new branch, and what else?

### Logic
1. `git worktree add -b release ../desk-release v1.0`: new branch, folder, starting point.
2. Go there, or use `git -C ../desk-release` for the commands.

### Code
```git
git worktree add -b release ../desk-release v1.0
cd ../desk-release
echo "FEE = 0.0009" > fees.py
git commit -am "Correct the fee for the release"
```
```git alt
git branch release v1.0
git worktree add ../desk-release release
echo "FEE = 0.0009" > ../desk-release/fees.py
git -C ../desk-release commit -am "Correct the fee for the release"
```

## Only once
easy | 3 | worktree
kind: choice
part: Two folders at once

You are on `main` in the folder `desk` and type `git worktree add ../desk2 main`. Git refuses. Why?

```choices
- A repository can have only one worktree | It can have many.
- The folder `../desk2` must exist first | Git creates it.
+ `main` is already open in `desk` | Two folders with the same branch would move it under each other's feet.
- `main` can never be opened in a second folder | It can, if no other folder has it open.
```

### Question
What would happen to the folder `desk` if you committed to `main` in the other one?

### Logic
1. `main` would move on, but the files in `desk` would not.
2. So git allows each branch only once.

### Code
Take a new branch with `-b`, or only look around with `git worktree add --detach ../desk2 main`.

## One commit, please
medium | 6 | cherry-pick
part: Take one commit

You are on `release`. From the branch `main`, take only the commit `Correct the tax`. It is the second newest on `main`. The two others stay out.

```git setup
git init -q desk
cd desk
printf 'FEE = 1\nTAX = 9\n' > costs.py
git add .
git commit -qm "Start"
git branch release
echo "def a(): ..." > a.py
git add .
git commit -qm "New feature"
printf 'FEE = 1\nTAX = 2\n' > costs.py
git commit -qam "Correct the tax"
echo "def b(): ..." > b.py
git add .
git commit -qm "Another feature"
git switch -q release
```
```git tests
The release has two commits: git log --format=%s release
The tax is right: cat costs.py
No feature came along: ls
main did not change: git log --format=%s main
```

### Question
How do you name the second newest commit of a branch without a number?

### Logic
1. `main` is the newest, `main~1` the one before it.
2. You stand on the branch that receives.

### Code
```git
git cherry-pick main~1
```
```git alt
git cherry-pick -x main~1
git commit --amend -m "Correct the tax"
```

## It does not fit
hard | 8 | cherry-pick, conflict
part: Take one commit

You are on `release` and pick the commit `Lower the fee` from `main`. The line looks different there, so there is a conflict. The right result for the release is `FEE = 0.0005  # release`. Finish the cherry-pick and keep the message of the commit.

```git setup
git init -q desk
cd desk
echo "FEE = 0.001" > fees.py
git add .
git commit -qm "Start"
git switch -qc release
echo "FEE = 0.001  # release" > fees.py
git commit -qam "Mark the release"
git switch -q main
echo "FEE = 0.0005" > fees.py
git commit -qam "Lower the fee"
git switch -q release
```
```git tests
The fee is right: cat fees.py
Three commits: git log --format=%s
The cherry-pick is finished: git status -sb
```

### Question
It is the same procedure as in a rebase. Which command goes on after you have solved the conflict?

### Logic
1. `git cherry-pick main` stops.
2. Write the file, `git add fees.py`.
3. `git cherry-pick --continue`. `GIT_EDITOR=true` in front keeps the message.

### Code
```git
git cherry-pick main
echo "FEE = 0.0005  # release" > fees.py
git add fees.py
GIT_EDITOR=true git cherry-pick --continue
```
```git alt
git cherry-pick main
echo "FEE = 0.0005  # release" > fees.py
git commit -am "Lower the fee"
```

## Picked twice
easy | 3 | cherry-pick, merge
kind: choice
part: Take one commit

You picked the commit "Correct the fee" from `research` into `main`. A week later `research` is finished and is merged into `main`. What happens to the correction?

```choices
- It is applied twice, and the fee is wrong | Git compares the results. Both sides have the same line.
- The merge always stops with a conflict | Both sides made the same change, there is nothing to decide.
+ The content is right, the history has it twice | Once as the copy, once as the original.
- Git finds the copy and removes it from the history | A merge never removes commits.
```

### Question
What does git compare at a merge: the list of commits, or the content of both sides?

### Logic
1. The content. The same change on both sides counts as one.
2. But both commits stay in the history.

### Code
So picking is for exceptions. If you need many commits of a branch, merge the branch.
