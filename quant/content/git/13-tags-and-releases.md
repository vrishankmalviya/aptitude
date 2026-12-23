---
title: Tags and releases
about: Give versions a name, see what is new, and repair an old version
minutes: 20
---

"Which version is running in production?" If the answer is "the one from Tuesday, I think", you have a problem on the day something breaks. A **tag** is a name for one commit that never moves.

## A name that stays

A branch moves with every commit. A tag stays. For releases use an **annotated** tag with `-a`: it stores who set it, when, and a message.

```git setup
git init -q desk
cd desk
echo "FEE = 0.001" > fees.py
git add .
git commit -qm "Add fees"
echo "def signal(p): ..." > signal.py
git add .
git commit -qm "Add the signal"
```

```git run graph
git tag -a v1.0 -m "First version in production"
echo "TAX = 0.2" > tax.py
git add .
git commit -qm "Add the tax"
git tag
git show v1.0 --stat
```
```out
$ git tag -a v1.0 -m "First version in production"
$ echo "TAX = 0.2" > tax.py
$ git add .
$ git commit -qm "Add the tax"
$ git tag
v1.0
$ git show v1.0 --stat
tag v1.0
Tagger: You <you@desk.example>
Date:   Mon Mar 2 09:06:00 2026 +0000

First version in production

commit 37b232d8695596ec35174b09190fb10b9f8d03d5 (tag: v1.0)
Author: You <you@desk.example>
Date:   Mon Mar 2 09:05:00 2026 +0000

    Add the signal

 signal.py | 1 +
 1 file changed, 1 insertion(+)
```

A tag can be set later too: `git tag -a v0.9 -m "..." HEAD~2`. Without `-a` it is only a name without date and message, fine for private marks.

Tags do **not** travel with `git push`. Send them by name, `git push origin v1.0`, or with `git push --follow-tags`.

> Never move a tag that others have. If `v1.0` was wrong, make `v1.0.1`. Otherwise two people have two different versions with the same name.

## Version numbers

Most projects use three numbers, `MAJOR.MINOR.PATCH`:

- **PATCH** 1.4.2 → 1.4.3: a mistake was repaired, nothing else changes.
- **MINOR** 1.4.3 → 1.5.0: something new, everything old still works.
- **MAJOR** 1.5.0 → 2.0.0: something works differently, and users must adapt.

For a trading model there is one more rule that helps: if the **numbers** in a backtest change, it is never only a patch.

`git describe` tells you where you are, seen from the last annotated tag:

```git run
git describe
echo "STOP = 0.02" > stop.py
git add .
git commit -qm "Add the stop"
git describe
```
```out
$ git describe
v1.0-1-g4bbaac9
$ echo "STOP = 0.02" > stop.py
$ git add .
$ git commit -qm "Add the stop"
$ git describe
v1.0-2-g4fdb1ff
```

Read `v1.0-2-g…` as: two commits after `v1.0`, and `g` stands for git, followed by the number of the commit. This line belongs into every log file and on every report.

## What is new

The commits between two versions, one line each, are the raw material for the release notes:

```git run
git tag -a v1.1 -m "Tax and stop"
git log --oneline v1.0..v1.1
git diff --stat v1.0 v1.1
git shortlog v1.0..v1.1
```
```out
$ git tag -a v1.1 -m "Tax and stop"
$ git log --oneline v1.0..v1.1
4fdb1ff (HEAD -> main, tag: v1.1) Add the stop
4bbaac9 Add the tax
$ git diff --stat v1.0 v1.1
 stop.py | 1 +
 tax.py  | 1 +
 2 files changed, 2 insertions(+)
$ git shortlog v1.0..v1.1
You (2):
      Add the tax
      Add the stop
```

If the messages are good, the release notes are nearly written.

## Repair an old version

`v1.1` runs in production. On `main` there are new things that are not tested yet. Now a mistake is found in production. You cannot give out `main`. So start a branch **at the tag**, repair, and tag the repair:

```git run graph
echo "def new(): ..." > new.py
git add .
git commit -qm "Half finished feature"
git switch -qc hotfix/tax v1.1
echo "TAX = 0.25" > tax.py
git commit -qam "Correct the tax"
git tag -a v1.1.1 -m "Correct the tax"
git switch -q main
git merge hotfix/tax -m "Bring the tax repair into main"
git branch -d hotfix/tax
```
```out
$ echo "def new(): ..." > new.py
$ git add .
$ git commit -qm "Half finished feature"
$ git switch -qc hotfix/tax v1.1
$ echo "TAX = 0.25" > tax.py
$ git commit -qam "Correct the tax"
$ git tag -a v1.1.1 -m "Correct the tax"
$ git switch -q main
$ git merge hotfix/tax -m "Bring the tax repair into main"
Merge made by the 'ort' strategy.
 tax.py | 2 +-
 1 file changed, 1 insertion(+), 1 deletion(-)
$ git branch -d hotfix/tax
Deleted branch hotfix/tax (was ff7927a).
```

The last step is forgotten most often. Without the merge the mistake comes back with the next release.

With `git switch --detach v1.0` you only look at an old version. "Detached HEAD" means: you stand on a commit, not on a branch. That is fine for looking and testing. If you commit there, make a branch first.

# Practice

## Branch or tag
easy | 4 | tag, branch
kind: match
part: A name that stays
labels: tag | branch

```pairs
The version that was sent to production on March 2 => tag | It must always mean the same commit.
Work on the new risk model => branch | It moves on with every commit.
The code that produced the numbers in the report for the investors => tag | In two years you must be able to calculate them again.
The repair of version 1.1, still in work => branch | When it is done, it gets a tag.
The commit on which the model was approved => tag | A date and a message belong to it, so annotated.
```

What do you use?

### Question
Should the name move when somebody commits?

### Logic
1. Yes: branch.
2. No: tag.

### Code
Technically both are the same, a name for a commit. The difference is only that git moves a branch and leaves a tag alone.

## Tag the release
easy | 5 | tag, push
part: A name that stays

Set an annotated tag `v2.0` with the message `New risk model` on the current commit, and send it to the server.

```git setup
server desk/alpha
git clone -q https://github.com/desk/alpha.git
cd alpha
echo "RISK = 2" > risk.py
git add .
git commit -qm "New risk model"
git push -q
```
```git tests
The tag is annotated: git cat-file -t v2.0
Its message is right: git tag -l --format='%(contents:subject)' v2.0
It is on the right commit: git log -1 --format=%s v2.0
The server has it: git ls-remote --tags origin | grep -c 'refs/tags/v2.0$'
```

### Question
Does a normal `git push` send the tag?

### Logic
1. No, tags are sent by name.
2. For the annotation: `-a` for the kind, `-m` for the message.

### Code
```git
git tag -a v2.0 -m "New risk model"
git push origin v2.0
```
```git alt
git tag -a v2.0 -m "New risk model"
git push --follow-tags
```

## Too late for the tag
medium | 5 | tag
part: A name that stays

Nobody set a tag when version 1.0 was released. It was the commit `Release 1.0`, and since then there were more commits. Set the annotated tag `v1.0` with the message `Released in February` on the right commit.

```git setup
git init -q desk
cd desk
for w in "Add fees" "Release 1.0" "Add the tax" "Add the stop"; do echo "$w" >> log.txt; git add .; git commit -qm "$w"; done
```
```git tests
The tag is on the right commit: git log -1 --format=%s v1.0
It is annotated: git cat-file -t v1.0
The message is right: git tag -l --format='%(contents:subject)' v1.0
```

### Question
How do you tell `git tag` that you do not mean the current commit?

### Logic
1. The commit stands at the end of the command.
2. `git log --oneline` shows that it is two steps back: `HEAD~2`.

### Code
```git
git log --oneline
git tag -a v1.0 -m "Released in February" HEAD~2
```
```git alt
git tag -a v1.0 -m "Released in February" ":/Release 1.0"
```
`:/text` means the newest commit whose message matches the text.

## Which number comes next
easy | 5 | versions
kind: match
part: Version numbers
labels: 1.4.3 | 1.5.0 | 2.0.0

The current version is 1.4.2. What is the next one?

```pairs
The program crashed on an empty file, this is repaired => 1.4.3 | A repair, nothing else changes.
A new report, everything old works as before => 1.5.0 | Something new, nobody has to adapt.
load(path) is now called read(path, date) => 2.0.0 | Every program that uses it breaks.
A typo in a help text => 1.4.3 | The smallest kind of change.
Orders are now in lots, no longer in shares => 2.0.0 | Whoever does not adapt trades a hundred times too much.
```

### Question
What happens to somebody who installs the new version and changes nothing in their own code?

### Logic
1. Nothing, only fewer mistakes: PATCH.
2. Nothing, but there is more: MINOR.
3. Something breaks or means something else: MAJOR.

### Code
When a larger number goes up, the smaller ones go back to 0: after 1.4.2 comes 1.5.0, not 1.5.2.

## Read the description
easy | 3 | describe
kind: trace
part: Version numbers

What does the last command print? `--abbrev=0` leaves out everything but the tag.

```git trace
git init -q desk
cd desk
git commit -q --allow-empty -m "A"
git tag -a v1.0 -m "One"
git commit -q --allow-empty -m "B"
git tag -a v1.1 -m "One one"
git commit -q --allow-empty -m "C"
git tag note
git describe --abbrev=0
```
```out
v1.1
```

### Question
Which tags does `git describe` consider? What kind of tag is `note`?

### Logic
1. Only annotated ones. `note` was set without `-a`.
2. The nearest annotated one before C is `v1.1`.

### Code
Without `--abbrev=0` it would be `v1.1-1-g` and the number of the commit. With `--dirty` it adds `-dirty` if the folder has changes that are not committed. Such a run cannot be repeated.

## What goes into the notes
medium | 4 | log, range
kind: trace
part: What is new

What does the last command print?

```git trace
git init -q desk
cd desk
git commit -q --allow-empty -m "Add fees"
git tag v1.0
git commit -q --allow-empty -m "Add the tax"
git commit -q --allow-empty -m "Add the stop"
git tag v1.1
git commit -q --allow-empty -m "Try something"
git log --format=%s v1.0..v1.1
```
```out
Add the stop
Add the tax
```

### Question
Does the range contain the commit of `v1.0`? Does it contain the one of `v1.1`?

### Logic
1. `v1.0..v1.1` means: what `v1.1` has and `v1.0` does not have.
2. So without `Add fees`, and with `Add the stop`. The newest comes first.
3. `Try something` came later.

### Code
`git log v1.1..` shows what is waiting for the next release.

## Only the merged pieces
easy | 3 | log
kind: choice
part: What is new

Every piece of work comes into `main` with a merge commit. For the release notes you want one line per piece, not the single commits. Which command?

```choices
- `git log --oneline v1.0..v1.1` | It lists all commits, also the small steps inside the branches.
+ `git log --oneline --first-parent v1.0..v1.1` | Along main only: one line per merge.
- `git log --oneline --no-merges v1.0..v1.1` | It leaves out the merges and shows only the small steps.
- `git diff v1.0 v1.1` | It shows changed lines, not pieces of work.
```

### Question
Which parent of a merge commit is the old `main`?

### Logic
1. The first one.
2. Whoever follows only the first parents walks along `main` and does not enter the branches.

### Code
If your team uses "squash and merge", the normal log has this form anyway.

## The mistake in production
hard | 9 | tag, hotfix, merge
part: Repair an old version

`v1.4.0` runs in production. On `main` there is unfinished work. In `v1.4.0`, `BORROW` must be `0.03`.

1. Repair it on a branch `hotfix/borrow` that starts at the tag, with the message `Correct the borrow rate`.
2. Set the annotated tag `v1.4.1` with the same text.
3. Bring the repair into `main` with a merge, and delete the branch. At the end you are on `main`.

```git setup
git init -q desk
cd desk
echo "BORROW = 0.3" > borrow.py
git add .
git commit -qm "Add the borrow rate"
git tag -a v1.4.0 -m "March release"
echo "def new(): ..." > new.py
git add .
git commit -qm "Unfinished work"
```
```git tests
The new version has the repair: git show v1.4.1:borrow.py
The new version does not have the unfinished work: git ls-tree --name-only v1.4.1
The tag is annotated: git cat-file -t v1.4.1
main has the repair too: git show main:borrow.py
main still has the new work: git show main:new.py
Only main is left: git branch --format='%(refname:short)'
You are on main: git branch --show-current
```

### Question
What would happen if you started the repair on `main`?

### Logic
1. The unfinished work would go into production.
2. `git switch -c hotfix/borrow v1.4.0`, repair, commit, tag.
3. `git switch main`, `git merge`, `git branch -d`.

### Code
```git
git switch -c hotfix/borrow v1.4.0
echo "BORROW = 0.03" > borrow.py
git commit -am "Correct the borrow rate"
git tag -a v1.4.1 -m "Correct the borrow rate"
git switch main
git merge --no-edit hotfix/borrow
git branch -d hotfix/borrow
```

## Where am I
easy | 3 | detached
kind: choice
part: Repair an old version

You typed `git switch --detach v1.0`, tested the old version, and made two commits there. Now you type `git switch main`. What happens to the two commits?

```choices
- They are now on main | main did not move, you only went back to it.
- They are now a part of v1.0 | A tag never moves.
+ No name holds them any more | Git prints their number as a warning. Make a branch there: `git branch rescue <number>`.
- Git deleted them at once | They stay in the reflog for weeks, but they are hard to find.
```

### Question
Which name moved forward when you made the two commits?

### Logic
1. Only HEAD, because you were not on a branch.
2. When HEAD leaves, no name is left.

### Code
Before you commit on an old version: `git switch -c fix/something`. Then the commits have a name from the beginning.
