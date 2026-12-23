---
title: Working with a server
about: Clone, fetch, pull and push, and what to do when the server says no
minutes: 25
---

Until now everything happened on your machine. A team shares its work over a server, for example GitHub. The server holds one more copy of the repository, and each of you has a complete copy as well. Nothing travels by itself: you **push** your commits, and you **fetch** those of the others.

In this lesson you and Mia work on the project `alpha`. A block with the name Mia shows what Mia does on another machine.

## Get a copy

`git clone` copies the whole repository with all its history, and remembers where it came from. This address gets the short name `origin`.

```git setup
server desk/alpha
as mia
git clone -q https://github.com/desk/alpha.git
cd alpha
printf 'def signal(p):\n    return p[-1] > p[0]\n' > signal.py
git add .
git commit -qm "Add the signal"
git push -q
as you
```

```git run graph
git clone https://github.com/desk/alpha.git
cd alpha
git remote -v
git log --oneline
```
```out
$ git clone https://github.com/desk/alpha.git
Cloning into 'alpha'...
$ cd alpha
$ git remote -v
origin	https://github.com/desk/alpha.git (fetch)
origin	https://github.com/desk/alpha.git (push)
$ git log --oneline
1078a64 (HEAD -> main, origin/main, origin/HEAD) Add the signal
```

There are two names at the commit: `main` is your branch, and `origin/main` is a note: "this is where `main` stood on the server when I last asked".

## Send and receive

`git push` sends your commits. `git status` compares your branch with the note.

```git run graph
echo "FEE = 0.001" > fees.py
git add .
git commit -qm "Add fees"
git status
git push
```
```out
$ echo "FEE = 0.001" > fees.py
$ git add .
$ git commit -qm "Add fees"
$ git status
On branch main
Your branch is ahead of 'origin/main' by 1 commit.
  (use "git push" to publish your local commits)

nothing to commit, working tree clean
$ git push
To https://github.com/desk/alpha.git
   1078a64..22a8006  main -> main
```

Mia does not see this until Mia asks the server.

```git run mia
git log --oneline
git fetch
git status -sb
git pull
git log --oneline
```
```out
$ git log --oneline
1078a64 (HEAD -> main, origin/main) Add the signal
$ git fetch
From https://github.com/desk/alpha
   1078a64..22a8006  main       -> origin/main
$ git status -sb
## main...origin/main [behind 1]
$ git pull
Updating 1078a64..22a8006
Fast-forward
 fees.py | 1 +
 1 file changed, 1 insertion(+)
 create mode 100644 fees.py
$ git log --oneline
22a8006 (HEAD -> main, origin/main) Add fees
1078a64 Add the signal
```

- `git fetch` gets the new commits and moves only the note `origin/main`. Your files do not change, so it is always safe.
- `git pull` is `git fetch` and then a merge into your branch.

## A new branch goes up

The first time, git wants to know where the branch belongs on the server. `-u` connects the two, and from then on `git push` and `git pull` are enough.

```git run
git switch -c research/gap
echo "def gap(): ..." > gap.py
git add .
git commit -qm "Try the gap"
git push -u origin research/gap
git branch -vv
```
```out
$ git switch -c research/gap
Switched to a new branch 'research/gap'
$ echo "def gap(): ..." > gap.py
$ git add .
$ git commit -qm "Try the gap"
$ git push -u origin research/gap
To https://github.com/desk/alpha.git
 * [new branch]      research/gap -> research/gap
branch 'research/gap' set up to track 'origin/research/gap'.
$ git branch -vv
  main         22a8006 [origin/main] Add fees
* research/gap a3b29e6 [origin/research/gap] Try the gap
```

Mia gets your branch with `git fetch` and can switch to it by its name:

```git run mia
git fetch
git switch research/gap
ls
```
```out
$ git fetch
From https://github.com/desk/alpha
 * [new branch]      research/gap -> origin/research/gap
$ git switch research/gap
branch 'research/gap' set up to track 'origin/research/gap'.
Switched to a new branch 'research/gap'
$ ls
fees.py  gap.py  signal.py
```

When a branch is done, delete it on the server with `git push origin --delete research/gap`. The others get rid of the old note with `git fetch --prune`.

## The server says no

You and Mia both made a commit on `main`, and Mia pushed first. Your push would throw Mia's commit away, so the server refuses.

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
echo "print('run')" > run.py
git add .
git commit -qm "Add the run script"
```

```git run
git push
```
```out
$ git push
To https://github.com/desk/alpha.git
 ! [rejected]        main -> main (fetch first)
error: failed to push some refs to 'https://github.com/desk/alpha.git'
hint: Updates were rejected because the remote contains work that you do not
hint: have locally. This is usually caused by another repository pushing to
hint: the same ref. If you want to integrate the remote changes, use
hint: 'git pull' before pushing again.
hint: See the 'Note about fast-forwards' in 'git push --help' for details.
```

"Fetch first" is the solution: get Mia's work, bring both together, push again. There are two ways to bring them together. `git pull --no-rebase` makes a merge commit. `git pull --rebase` puts your commits on top of Mia's, and the history stays a straight line. Most teams prefer the second one for this case.

```git run graph
git pull --rebase
git log --oneline
git push
```
```out
$ git pull --rebase
From https://github.com/desk/alpha
   38390e2..4b8cb1c  main       -> origin/main
Successfully rebased and updated refs/heads/main.
$ git log --oneline
54efede (HEAD -> main) Add the run script
4b8cb1c (origin/main, origin/HEAD) Add the tax
38390e2 Add fees
$ git push
To https://github.com/desk/alpha.git
   4b8cb1c..54efede  main -> main
```

> Never use `git push --force` to get past this message. It makes the server forget the work of the others.

If you do not want to decide each time: `git config --global pull.rebase true`.

# Practice

## Who knows what
easy | 5 | fetch, pull, push
kind: match
part: Send and receive
labels: git fetch | git pull | git push | none of them

Which command do you need?

```pairs
See whether the others did something, without changing your files => git fetch | Only the notes such as origin/main move.
Bring the new commits of the others into your branch => git pull | Fetch, then merge or rebase.
Give your new commits to the others => git push | They still have to fetch them.
Save a new version on your own machine => none of them | That is git commit. It needs no server.
Look at the history of last year => none of them | A clone has the whole history already, git log is enough.
```

### Question
Which commands change something on the server, which change your files, and which only your notes?

### Logic
1. `push`: the server.
2. `fetch`: your notes.
3. `pull`: your notes and your branch.

### Code
Commit, log, diff, branch, merge: all of this works in a plane without a network.

## Your first push
easy | 5 | clone, push
part: Get a copy

Clone `https://github.com/desk/alpha.git`, go into the folder, add a file `README.md` with the text `Alpha research`, commit it with the message `Add a readme`, and push it.

```git setup
server desk/alpha
as mia
git clone -q https://github.com/desk/alpha.git
cd alpha
echo "print('run')" > run.py
git add .
git commit -qm "Start"
git push -q
as you
```
```git tests
The server has your commit: git -C alpha ls-remote --heads origin | wc -l
Nothing is waiting to be pushed: git -C alpha status -sb
Both commits are there: git -C alpha log --format=%s origin/main
The text is right: cat alpha/README.md
```

### Question
How many commands need the network here? Which ones?

### Logic
1. `git clone` with the address makes a folder with the name of the project. Go into it.
2. Write, add, commit as always.
3. `git push` sends the commit.

### Code
```git
git clone https://github.com/desk/alpha.git
cd alpha
echo "Alpha research" > README.md
git add README.md
git commit -m "Add a readme"
git push
```

## A branch on the server
easy | 5 | push, upstream
part: A new branch goes up

You are on the new branch `fix/tax`, and it has one commit. Push it so that later a simple `git push` is enough.

```git setup
server desk/alpha
as mia
git clone -q https://github.com/desk/alpha.git
cd alpha
echo "TAX = 0.2" > tax.py
git add .
git commit -qm "Start"
git push -q
as you
git clone -q https://github.com/desk/alpha.git
cd alpha
git switch -qc fix/tax
echo "TAX = 0.25" > tax.py
git commit -qam "Correct the tax"
```
```git tests
The server has the branch: git branch -r
Both are connected: git rev-parse --abbrev-ref @{upstream}
Nothing is waiting: git status -sb
```

### Question
What does git not know about a branch that exists only on your machine?

### Logic
1. It does not know on which server, and under which name, the branch should be.
2. `-u origin fix/tax` says both and remembers them.

### Code
```git
git push -u origin fix/tax
```
```git alt
git push --set-upstream origin HEAD
```
`git config --global push.autoSetupRemote true` does it for you from now on.

## Rejected
medium | 7 | push, pull, rebase
part: The server says no

Mia was faster. Your push of `main` is refused. Get Mia's commit, put yours on top of it so that the history is a straight line, and push.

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
echo "STOP = 0.02" > stop.py
git add .
git commit -qm "Add the stop"
```
```git tests
The server has all three commits in order: git log --format=%s origin/main
There is no merge commit: git log --merges --format=%s
Nothing is waiting: git status -sb
All files are there: ls
```

### Question
Which commit must be the last one, and which one before it, so that nobody loses anything?

### Logic
1. `git pull --rebase` fetches Mia's commit and puts yours on top.
2. Now your branch contains everything the server has, and the push is accepted.

### Code
```git
git pull --rebase
git push
```
```git alt
git fetch
git rebase origin/main
git push
```

## What is new over there
medium | 5 | fetch, log
kind: trace
part: Send and receive

`origin/main` is only a note. What does the last command print? `main..origin/main` means: what is in `origin/main` and not in `main`.

```git trace
server desk/alpha
as mia
git clone -q https://github.com/desk/alpha.git
cd alpha
git commit -q --allow-empty -m "One"
git push -q
as you
git clone -q https://github.com/desk/alpha.git
cd alpha
as mia
git commit -q --allow-empty -m "Two"
git push -q
git commit -q --allow-empty -m "Three"
as you
git fetch -q
git log --format=%s main..origin/main
```
```out
Two
```

### Question
Which commits of Mia are on the server at the moment of your fetch?

### Logic
1. One was there when you cloned.
2. Two was pushed. Three was committed, but not pushed.
3. After the fetch the note knows Two. Your `main` still stands at One.

### Code
The way round, `origin/main..main`, shows what you have not pushed yet. Both together answer the question "where do we stand?".

## The key was pushed
medium | 4 | push, secrets
kind: choice
part: The server says no

You committed a file with the password of the broker and pushed it. You notice it two minutes later. What comes **first**?

```choices
- Delete the file, commit and push | The old commit still holds it, and everybody can read it there.
- Rewrite the history and force the push | Others may have fetched it already, and servers keep old commits for a while.
+ Change the password at the broker | It must be treated as known. After that you can tidy up in peace.
- Make the repository private | Whoever has a copy keeps it.
```

### Question
Can you be sure that nobody has a copy, whatever you do in git?

### Logic
1. No. Programs search public servers for keys all the time, within seconds.
2. Only an invalid password does no harm.

### Code
Then clean up, and make sure that it cannot happen again: the file goes into `.gitignore`, and keys come from the environment.

## Mia's branch
medium | 6 | fetch, switch
part: A new branch goes up

Mia pushed the branch `research/carry` and asks you to correct one line. Get it, write `HOLD = 5` into `carry.py`, commit with the message `Hold five days`, and push it to the same branch.

```git setup
server desk/alpha
as mia
git clone -q https://github.com/desk/alpha.git
cd alpha
echo "print('run')" > run.py
git add .
git commit -qm "Start"
git push -q
as you
git clone -q https://github.com/desk/alpha.git
cd alpha
as mia
git switch -qc research/carry
echo "HOLD = 50" > carry.py
git add .
git commit -qm "Add carry"
git push -q -u origin research/carry
as you
```
```git tests
The server has your correction: git show origin/research/carry:carry.py
The history of the branch: git log --format=%s origin/research/carry
Your branch is connected with the server: git rev-parse --abbrev-ref @{upstream}
main did not change: git log --format=%s main
```

### Question
Why does `git switch research/carry` not work before you asked the server?

### Logic
1. `git fetch` brings the branch as a note `origin/research/carry`.
2. `git switch research/carry` then makes your own branch from it and connects both.
3. Commit and push as usual.

### Code
```git
git fetch
git switch research/carry
echo "HOLD = 5" > carry.py
git commit -am "Hold five days"
git push
```

## Tidy up on both sides
medium | 5 | push, prune
part: A new branch goes up

The branch `fix/fee` was merged. Delete it on the server and on your machine. Mia deleted `old/test` on the server last week, but you still see the note `origin/old/test`: get rid of it too.

```git setup
server desk/alpha
as mia
git clone -q https://github.com/desk/alpha.git
cd alpha
echo "FEE = 1" > fees.py
git add .
git commit -qm "Start"
git push -q
git push -q origin main:old/test
as you
git clone -q https://github.com/desk/alpha.git
cd alpha
git switch -qc fix/fee
echo "FEE = 2" > fees.py
git commit -qam "Correct the fee"
git push -q -u origin fix/fee
git switch -q main
git merge -q fix/fee
git push -q
as mia
git push -q origin --delete old/test
as you
```
```git tests
Only main is on the server: git ls-remote --heads origin | wc -l
Only main is left as a note: git branch -r | grep -v HEAD
Only main is left on your machine: git branch --format='%(refname:short)'
```

### Question
There are three places with branch names: your branches, your notes, and the server. Which command cleans which place?

### Logic
1. The server: `git push origin --delete fix/fee`. This also removes your note.
2. Your own branch: `git branch -d fix/fee`.
3. Notes of branches that the server no longer has: `git fetch --prune`.

### Code
```git
git push origin --delete fix/fee
git branch -d fix/fee
git fetch --prune
```
```git alt
git branch -d fix/fee
git push origin :fix/fee
git remote prune origin
```
`git config --global fetch.prune true` does the last step at every fetch.

## What is in a clone
easy | 3 | clone
kind: choice
part: Get a copy

The server of the company burns down, and there is no backup. You, Mia and Ben each have a clone, and all of you fetched this morning. What is lost?

```choices
- The whole history, only the newest files are left | A clone contains every commit.
- Everything apart from the branch each one was on | The notes such as origin/fix/fee hold the other branches too.
+ Only what was pushed after your last fetch | Everything else is in your clones, and one of them can become the new server.
- Nothing at all | Commits that somebody pushed at noon may be in nobody's clone but the author's.
```

### Question
What does `git clone` copy: the files, or the commits?

### Logic
1. It copies all commits of all branches.
2. What the server got after your last fetch is not on your machine.

### Code
Issues, comments and reviews on GitHub are not part of the repository. For them you need a real backup.
