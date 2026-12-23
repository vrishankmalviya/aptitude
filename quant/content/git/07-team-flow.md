---
title: How a team works
about: Short branches, pull requests, reviews, and a main branch that always works
minutes: 25
---

On a trading desk `main` is what runs, or what can run tonight. So nobody commits to it directly. Every change takes the same way: a short branch, a pull request, a review with tests, a merge.

## The way of a change

1. Start a branch from the newest `main`.
2. Make small commits and push the branch.
3. Open a **pull request** on the server: "please take these commits into `main`". The others read them, and a machine runs the tests.
4. When it is approved, the server merges. You get the new `main` and delete the branch.

The pull request is not a command of git. It is a page on the server, and everything around it is what you know already. Here `main` is protected, so a direct push is refused:

```git setup
server desk/alpha
as mia
git clone -q https://github.com/desk/alpha.git
cd alpha
echo "FEE = 0.001" > fees.py
git add .
git commit -qm "Add fees"
git push -q
as you
git clone -q https://github.com/desk/alpha.git
cd alpha
protect desk/alpha main
```

```git run
echo "FEE = 0.002" > fees.py
git commit -qam "Raise the fee"
git push
```
```out
$ echo "FEE = 0.002" > fees.py
$ git commit -qam "Raise the fee"
$ git push
remote: error: GH006: Protected branch update failed for refs/heads/main.
remote: error: Changes must be made through a pull request.
remote: error: hook declined to update refs/heads/main
To https://github.com/desk/alpha.git
 ! [remote rejected] main -> main (hook declined)
error: failed to push some refs to 'https://github.com/desk/alpha.git'
```

The commit is on the wrong branch. You know the repair: make a branch at this commit, and move `main` back to where the server is.

```git run graph
git switch -c fix/fee
git branch -f main origin/main
git push -u origin fix/fee
```
```out
$ git switch -c fix/fee
Switched to a new branch 'fix/fee'
$ git branch -f main origin/main
branch 'main' set up to track 'origin/main'.
$ git push -u origin fix/fee
To https://github.com/desk/alpha.git
 * [new branch]      fix/fee -> fix/fee
branch 'fix/fee' set up to track 'origin/fix/fee'.
```

Now you open the pull request in the browser. After the approval the server merges, here done by a program with the name Release Bot. Then you clean up:

```git run bot
git clone -q https://github.com/desk/alpha.git
cd alpha
git merge -q --no-ff origin/fix/fee -m "Merge pull request 1: raise the fee"
git push -q
```
```out
$ git clone -q https://github.com/desk/alpha.git
$ cd alpha
$ git merge -q --no-ff origin/fix/fee -m "Merge pull request 1: raise the fee"
$ git push -q
```
```git run graph
git switch -q main
git pull
git branch -d fix/fee
```
```out
$ git switch -q main
$ git pull
From https://github.com/desk/alpha
   38390e2..dabfcb5  main       -> origin/main
Updating 38390e2..dabfcb5
Fast-forward
 fees.py | 2 +-
 1 file changed, 1 insertion(+), 1 deletion(-)
$ git branch -d fix/fee
Deleted branch fix/fee (was ff82f90).
```

## Keep up with main

While you work, `main` moves on. If you wait until the end, you get all conflicts at once. So bring the new `main` into your branch every day: with a merge, or with `git rebase`, which the lesson on rebasing explains.

```git setup
server desk/alpha
as mia
git clone -q https://github.com/desk/alpha.git
cd alpha
echo "FEE = 0.001" > fees.py
git add .
git commit -qm "Add fees"
git push -q
as you
git clone -q https://github.com/desk/alpha.git
cd alpha
git switch -qc research/gap
echo "def gap(): ..." > gap.py
git add .
git commit -qm "Try the gap"
git push -q -u origin research/gap
as mia
echo "TAX = 0.2" > tax.py
git add .
git commit -qm "Add the tax"
git push -q
as you
```

```git run graph
git fetch
git merge origin/main --no-edit
git push
```
```out
$ git fetch
From https://github.com/desk/alpha
   38390e2..1b8a036  main       -> origin/main
$ git merge origin/main --no-edit
Merge made by the 'ort' strategy.
 tax.py | 1 +
 1 file changed, 1 insertion(+)
 create mode 100644 tax.py
$ git push
To https://github.com/desk/alpha.git
   c63e10a..3a012ed  research/gap -> research/gap
```

There is no need to switch to `main` first. `origin/main` is the newest state after a fetch.

## What the reviewer sees

A reviewer reads the difference between your branch and the point where it left `main`. You can look at exactly the same thing before you ask anybody. That is what the **three dots** are for:

```git run
git diff --stat origin/main...
git log --oneline origin/main..
```
```out
$ git diff --stat origin/main...
 gap.py | 1 +
 1 file changed, 1 insertion(+)
$ git log --oneline origin/main..
3a012ed (HEAD -> research/gap, origin/research/gap) Merge remote-tracking branch 'origin/main' into research/gap
c63e10a Try the gap
```

Two dots with `log`: the commits that are only in your branch. Three dots with `diff`: what your branch changed since it left.

Make it easy for the reviewer:

- **Small.** 100 changed lines are read carefully, 2,000 are approved without reading.
- **One topic.** Moving files and changing the logic go into two pull requests.
- **Say why.** The code shows what changed. The text says why, and how you tested it.

> Review code from an AI even more strictly. It looks tidy and confident, also when a sign is wrong. Ask: does it use data from the future, are costs included, what happens with missing values, what if it runs twice?

## Many commits or one

A branch often contains "typo", "fix test", "again". On `main` you want one clean commit. The server can do this with the button "squash and merge". In git it is `merge --squash`: it puts the sum of all changes on the stage, and you commit once.

```git setup
git init -q desk
cd desk
echo "print('run')" > run.py
git add .
git commit -qm "Start"
git switch -qc signal
echo "def signal(p): ..." > signal.py
git add .
git commit -qm "Signal"
echo "def signal(p): return p[-1]" > signal.py
git commit -qam "typo"
echo "def signal(p): return p[-1] > p[0]" > signal.py
git commit -qam "now really"
git switch -q main
```

```git run graph
git merge --squash signal
git commit -qm "Add the momentum signal"
git log --oneline
```
```out
$ git merge --squash signal
Updating 06abc5b..f5af77c
Fast-forward
Squash commit -- not updating HEAD
 signal.py | 1 +
 1 file changed, 1 insertion(+)
 create mode 100644 signal.py
$ git commit -qm "Add the momentum signal"
$ git log --oneline
3baad4a (HEAD -> main) Add the momentum signal
06abc5b Start
```

The new commit has no connection to the old branch. So git does not consider the branch merged, and you must delete it with `-D`.

# Practice

## The order of things
easy | 5 | workflow
kind: choice
part: The way of a change

You want to correct the fee. In which order?

```choices
- Commit on main, push main, tell the others | main is protected, and nobody has looked at it.
- Branch, commit, merge into main on your machine, push main | Nobody has reviewed it, and the server refuses it.
+ Fetch, branch from origin/main, commit, push the branch, pull request | The review and the tests come before the merge.
- Pull request, commit, branch, push, fetch | A pull request needs a pushed branch to show something.
```

### Question
Where does the review have to be, before or after the change is in `main`?

### Logic
1. Start from the newest state: fetch.
2. The server can only show what was pushed.
3. The merge comes at the very end, and the server does it.

### Code
The whole flow takes ten minutes for a small change. If it takes days, the changes are too large.

## Start from the newest state
easy | 5 | fetch, switch
part: The way of a change

Your `main` is three days old. Without changing your own `main`, start a branch `feature/slippage` from the newest `main` of the server. Add `slippage.py` with the content `SLIP = 0.0001`, commit it with the message `Add slippage`, and push the branch with a connection.

```git setup
server desk/alpha
as mia
git clone -q https://github.com/desk/alpha.git
cd alpha
echo "FEE = 0.001" > fees.py
git add .
git commit -qm "Add fees"
git push -q
as you
git clone -q https://github.com/desk/alpha.git
cd alpha
as mia
echo "TAX = 0.2" > tax.py
git add .
git commit -qm "Add the tax"
git push -q
as you
```
```git tests
The branch starts from the newest main: git log --format=%s origin/feature/slippage
It is connected with its own branch on the server: git rev-parse --abbrev-ref feature/slippage@{upstream}
The content is right: git show feature/slippage:slippage.py
Your main did not move: git log --format=%s main
```

### Question
Which name stands for the newest `main` after a fetch?

### Logic
1. `git fetch`, then `git switch -c feature/slippage origin/main`.
2. Git connects the new branch with `origin/main` in this case. The option `--no-track` prevents it, or `push -u` sets the right connection afterwards.

### Code
```git
git fetch
git switch -c feature/slippage origin/main
echo "SLIP = 0.0001" > slippage.py
git add slippage.py
git commit -m "Add slippage"
git push -u origin feature/slippage
```
```git alt
git fetch
git switch --no-track -c feature/slippage origin/main
echo "SLIP = 0.0001" > slippage.py
git add .
git commit -m "Add slippage"
git push -u origin HEAD
```

## Bring main into your branch
medium | 7 | merge, conflict
part: Keep up with main

You are on `research/stop`, and it is pushed. Mia changed the same line on `main`. Bring the newest `main` of the server into your branch. The right value is yours, `STOP = 0.05`. Use the message `Bring in main`, and push.

```git setup
server desk/alpha
as mia
git clone -q https://github.com/desk/alpha.git
cd alpha
echo "STOP = 0.02" > stop.py
git add .
git commit -qm "Add the stop"
git push -q
as you
git clone -q https://github.com/desk/alpha.git
cd alpha
git switch -qc research/stop
echo "STOP = 0.05" > stop.py
git commit -qam "Try a wider stop"
git push -q -u origin research/stop
as mia
echo "STOP = 0.03" > stop.py
echo "TAX = 0.2" > tax.py
git add .
git commit -qm "Raise the stop, add the tax"
git push -q
as you
```
```git tests
The stop is yours: git show origin/research/stop:stop.py
The tax of Mia is there: git show origin/research/stop:tax.py
Nothing of main is missing: git log --format=%s research/stop..origin/main
It is one merge commit: git log -1 --merges --format=%s
Nothing is waiting: git status -sb
```

### Question
You stay on your branch the whole time. What do you merge into it?

### Logic
1. `git fetch`, then `git merge origin/main`. It stops with a conflict.
2. "Ours" is your branch: `git restore --ours stop.py`.
3. Stage, commit, push.

### Code
```git
git fetch
git merge origin/main
git restore --ours stop.py
git add stop.py
git commit -m "Bring in main"
git push
```
```git alt
git pull --no-rebase origin main
echo "STOP = 0.05" > stop.py
git add .
git commit -m "Bring in main"
git push
```
The conflict is now decided once, in your branch. The merge of the pull request will have none.

## The branch that got old
easy | 3 | merge, workflow
kind: choice
part: Keep up with main

Your branch is three weeks old. `main` has 80 new commits, and the merge shows conflicts in 14 files. What would have helped most?

```choices
- Merging into `main` without a pull request | The conflicts would be the same, and nobody would have looked at the result.
- Using `git push --force` more often | It overwrites the work of others and solves no conflict.
+ Bringing `main` into the branch every day | Then there are one or two small conflicts at a time, and you still know what you did.
- Never changing a file that somebody else changes | In a team that works on one project this is not possible.
```

### Question
When is it easier to decide a conflict: on the day you wrote the line, or three weeks later?

### Logic
1. The number of conflicts grows with the age of the branch.
2. Small and early beats large and late.

### Code
Even better is a branch that lives for one or two days. Large work can be merged in parts, switched off by a setting until it is complete.

## Two dots or three
medium | 5 | diff, log
kind: trace
part: What the reviewer sees

After you started your branch, Mia added `tax.py` to `main`. You added `gap.py`. What does the last command print?

```git trace
git init -q desk
cd desk
echo "FEE = 1" > fees.py
git add .
git commit -qm "Start"
git switch -qc gap
echo "def gap(): ..." > gap.py
git add .
git commit -qm "Add the gap"
git switch -q main
echo "TAX = 1" > tax.py
git add .
git commit -qm "Add the tax"
git switch -q gap
git diff --name-only main...gap
```
```out
gap.py
```

### Question
Three dots start from the point where the branches separated. What did `gap` change since then?

### Logic
1. At the point of separation there was only `fees.py`.
2. Your branch added `gap.py`. The tax of Mia is not your change.

### Code
With two dots, `git diff main..gap` compares the two ends. It would also show `tax.py`, as deleted, although you never touched it. This confuses many people in reviews.

## One clean commit
medium | 5 | squash
part: Many commits or one

The branch `sizing` has three commits, two of them called "fix". Bring the result as **one** commit with the message `Size by volatility` into `main`, and delete the branch.

```git setup
git init -q desk
cd desk
echo "print('run')" > run.py
git add .
git commit -qm "Start"
git switch -qc sizing
echo "def size(v): return 1 / v" > sizing.py
git add .
git commit -qm "Size by volatility, first try"
echo "def size(v): return 0.1 / v" > sizing.py
git commit -qam "fix"
echo "def size(v): return min(0.1 / v, 1)" > sizing.py
git commit -qam "fix"
git switch -q main
```
```git tests
main has two commits: git log --format=%s main
The result is the last version: git show main:sizing.py
There is no merge commit: git log --merges --format=%s
The branch is gone: git branch --format='%(refname:short)'
Nothing is left over: git status --short
```

### Question
What does `--squash` leave for you to do?

### Logic
1. `git merge --squash sizing` only fills the stage.
2. You commit with a good message.
3. Git does not see a connection to the branch, so `-d` refuses and you need `-D`.

### Code
```git
git merge --squash sizing
git commit -m "Size by volatility"
git branch -D sizing
```
Use it for small branches. If a branch contains several good commits, keep them: later they help you find the one that broke something.

## Too large to review
easy | 4 | review
kind: choice
part: What the reviewer sees

An AI tool wrote a pull request: it renames 40 files, formats the whole code anew, and changes how slippage is calculated. All tests pass. What do you do?

```choices
- Approve it, the tests pass | The tests may not cover the slippage. And nobody can see this change among thousands of lines.
- Read only the files with "slippage" in their name | The change may be somewhere else, for example in a default value.
+ Ask for three pull requests | Then the one that changes the numbers can be read line by line.
- Reject it, AI code is not allowed | The origin is not the problem, the size and the mixture are.
```

### Question
Which part of this change can cost money, and how easy is it to find?

### Logic
1. Renaming and formatting change no result. They can be checked by a machine.
2. The new slippage changes every backtest. It needs a person who thinks.

### Code
For the part with the slippage, also ask for the result of one known backtest before and after. If a number moved, the text must say why.

## What did I change
easy | 3 | diff, log
kind: word
part: What the reviewer sees
answer: git log --oneline origin/main.. | git log --oneline origin/main..HEAD | git log origin/main.. --oneline | git log origin/main..HEAD --oneline

You are on your branch. Which command lists, one line each, the commits that are in your branch but not in `origin/main`? Write the whole command.

### Question
Two dots mean: in the right one, not in the left one. What may you leave out if the right one is where you are?

### Logic
`origin/main..HEAD`, and `HEAD` can be left out. `--oneline` makes it short.

### Code
`git log --oneline origin/main..` is the list the reviewer will see. Read it before you open the pull request.

## You broke the rule by accident
hard | 8 | branch, reset, push
part: The way of a change

You made two commits on `main` and tried to push. The server refused, because `main` is protected. Repair everything: the two commits go to a new branch `feature/borrow`, which is pushed and connected. Your `main` stands exactly where `origin/main` stands. At the end you are on `feature/borrow`.

```git setup
server desk/alpha
as mia
git clone -q https://github.com/desk/alpha.git
cd alpha
echo "FEE = 0.001" > fees.py
git add .
git commit -qm "Add fees"
git push -q
as you
git clone -q https://github.com/desk/alpha.git
cd alpha
protect desk/alpha main
echo "BORROW = 0.03" > borrow.py
git add .
git commit -qm "Add the borrow rate"
echo "BORROW = 0.04" > borrow.py
git commit -qam "Correct the borrow rate"
```
```git tests
The server has the new branch: git log --format=%s origin/feature/borrow
Your main is where the server is: git log --format=%s main
You are on the new branch: git branch --show-current
It is connected: git rev-parse --abbrev-ref @{upstream}
```

### Question
Is any commit in the wrong place? Or is it only a name?

### Logic
1. The commits are fine. Give them a new name: `git switch -c feature/borrow`.
2. Put the name `main` back: `git branch -f main origin/main`.
3. Push the branch with `-u`.

### Code
```git
git switch -c feature/borrow
git branch -f main origin/main
git push -u origin feature/borrow
```
```git alt
git branch feature/borrow
git reset --hard origin/main
git switch feature/borrow
git push -u origin feature/borrow
```

## Which merge button
medium | 4 | squash, merge
kind: match
part: Many commits or one
labels: merge commit | squash

Servers offer several buttons. Which one fits better?

```pairs
Seven commits: "wip", "typo", "fix", "fix again" => squash | One clean commit is worth more than seven steps nobody understands.
Four good commits: new table, new reader, tests, switch over => merge commit | Each one can be read, tested and taken back alone.
A one line correction with one commit => squash | It stays one commit, without an extra merge commit.
A branch on which three people worked, with their names on the commits => merge commit | Squash would put everything under one name.
```

### Question
Will the single commits be useful to somebody in half a year?

### Logic
1. If yes, keep them.
2. If they are only steps of trying, put them together.

### Code
More important than the choice: the whole team does it in the same way.
