---
title: Rebase
about: Put your commits on top of the newest main, and know when not to
minutes: 25
---

You started a branch on Monday. On Wednesday `main` has moved on. A merge joins both lines with an extra commit. A **rebase** does something else: it takes your commits off and puts them on top of the newest `main`, one after the other. The history looks as if you had started today.

## Take off, put on

```git setup
git init -q desk
cd desk
echo "FEE = 0.001" > fees.py
git add .
git commit -qm "Add fees"
git switch -qc gap
echo "def gap(): ..." > gap.py
git add .
git commit -qm "Try the gap"
echo "def gap(): return 1" > gap.py
git commit -qam "Return something"
git switch -q main
echo "TAX = 0.2" > tax.py
git add .
git commit -qm "Add the tax"
git switch -q gap
```

```git run
git log --oneline --all --graph
```
```out
$ git log --oneline --all --graph
* 6239d8c (main) Add the tax
| * 92779e3 (HEAD -> gap) Return something
| * 1ba0746 Try the gap
|/  
* 32918cb Add fees
```
```git run graph
git rebase main
git log --oneline --all --graph
```
```out
$ git rebase main
Successfully rebased and updated refs/heads/gap.
$ git log --oneline --all --graph
* 74a9fe4 (HEAD -> gap) Return something
* e2ed511 Try the gap
* 6239d8c (main) Add the tax
* 32918cb Add fees
```

Mind the direction: you stand on **your** branch and name the new base. Compare the numbers: both commits are new ones, with the same changes and messages. The old ones are put aside, and the picture shows them for a while.

After that, `main` can take the branch with a fast-forward, and there is no merge commit.

## When a commit does not fit

Git puts the commits on one by one. If one of them changes a line that `main` has changed too, it stops there.

```git setup
git init -q desk
cd desk
printf 'FEE = 0.001\nTAX = 0.2\n' > costs.py
git add .
git commit -qm "Add costs"
git switch -qc cheaper
sed -i "s/0.001/0.0005/" costs.py
git commit -qam "Lower the fee"
echo "BORROW = 0.03" > borrow.py
git add .
git commit -qm "Add the borrow rate"
git switch -q main
sed -i "s/0.001/0.002/" costs.py
git commit -qam "Raise the fee"
git switch -q cheaper
```

```git run
git rebase main
cat costs.py
```
```out
$ git rebase main
Auto-merging costs.py
CONFLICT (content): Merge conflict in costs.py
error: could not apply 6199cac... Lower the fee
hint: Resolve all conflicts manually, mark them as resolved with
hint: "git add/rm <conflicted_files>", then run "git rebase --continue".
hint: You can instead skip this commit: run "git rebase --skip".
hint: To abort and get back to the state before "git rebase", run "git rebase --abort".
Could not apply 6199cac... Lower the fee
$ cat costs.py
<<<<<<< HEAD
FEE = 0.002
=======
FEE = 0.0005
>>>>>>> 6199cac (Lower the fee)
TAX = 0.2
```

You solve it as in a merge: write what should be there, stage it, and go on. But not with `git commit`, with `git rebase --continue`.

```git run graph
printf 'FEE = 0.0005\nTAX = 0.2\n' > costs.py
git add costs.py
GIT_EDITOR=true git rebase --continue
git log --oneline
```
```out
$ printf 'FEE = 0.0005\nTAX = 0.2\n' > costs.py
$ git add costs.py
$ GIT_EDITOR=true git rebase --continue
[detached HEAD d40df29] Lower the fee
 1 file changed, 1 insertion(+), 1 deletion(-)
Successfully rebased and updated refs/heads/cheaper.
$ git log --oneline
bfb21ee (HEAD -> cheaper) Add the borrow rate
d40df29 Lower the fee
3e68067 (main) Raise the fee
671775c Add costs
```

`GIT_EDITOR=true` only says: take the message as it is, do not open an editor.

One trap: in a rebase, "ours" and "theirs" are the other way round. Git stands on `main` and puts your commits on it. So "ours" is `main`, and "theirs" is your own commit.

As with a merge: `git rebase --abort` brings everything back.

## The one rule

A rebase replaces commits with new ones. If somebody else has the old ones, there are suddenly two versions of the same work.

> Rebase only commits that you alone have. Never rebase `main` or a branch that others work on.

If your own branch was pushed already, the server has the old commits. After the rebase it refuses a normal push. For **your own** branch you may overwrite, and there is a safe way:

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

```git run
git fetch -q
git rebase origin/main
git push
```
```out
$ git fetch -q
$ git rebase origin/main
Successfully rebased and updated refs/heads/research/gap.
$ git push
To https://github.com/desk/alpha.git
 ! [rejected]        research/gap -> research/gap (non-fast-forward)
error: failed to push some refs to 'https://github.com/desk/alpha.git'
hint: Updates were rejected because the tip of your current branch is behind
hint: its remote counterpart. If you want to integrate the remote changes,
hint: use 'git pull' before pushing again.
hint: See the 'Note about fast-forwards' in 'git push --help' for details.
```
```git run graph
git push --force-with-lease
```
```out
$ git push --force-with-lease
To https://github.com/desk/alpha.git
 + c63e10a...a8b085a research/gap -> research/gap (forced update)
```

`--force-with-lease` overwrites only if the server still has what you saw last. If Mia pushed to your branch in the meantime, it refuses. The plain `--force` overwrites in any case, so forget it.

## Merge or rebase

| | Merge | Rebase |
|---|---|---|
| History | shows what really happened | a straight line, easy to read |
| Commits | stay as they are | are replaced |
| Conflicts | once, for everything | maybe once per commit |
| Good for | bringing a finished branch into `main` | keeping your own branch up to date |

A common agreement: rebase your own branch while you work, merge it at the end.

# Practice

## Put yours on top
easy | 5 | rebase
part: Take off, put on

You are on `carry`. `main` has a new commit. Put your two commits on top of `main`, so that the history is a straight line.

```git setup
git init -q desk
cd desk
echo "FEE = 1" > fees.py
git add .
git commit -qm "Add fees"
git switch -qc carry
echo "HOLD = 5" > carry.py
git add .
git commit -qm "Add carry"
echo "HOLD = 8" > carry.py
git commit -qam "Hold longer"
git switch -q main
echo "TAX = 1" > tax.py
git add .
git commit -qm "Add the tax"
git switch -q carry
```
```git tests
The order is right: git log --format=%s carry
There is no merge commit: git log --merges --format=%s carry
main did not move: git log --format=%s main
Your files are complete: ls
```

### Question
On which branch must you stand, and what do you name?

### Logic
You are on `carry` already. Name the new base: `main`.

### Code
```git
git rebase main
```
```git alt
git rebase main carry
```

## The same commit
easy | 4 | rebase
kind: choice
part: Take off, put on

After a rebase, your commit "Add carry" has the same message, the same author and the same change as before. Why does it have another number?

```choices
- The number contains the time, and time went by | The time of the author stays the same. Even with the same times the number would change.
+ The number is also calculated from the parent | The parent is another commit now, so the number must be another one.
- Git gives numbers at random | The same content always gives the same number.
- The files were changed by the rebase | Your change is the same. Only what lies below it is new.
```

### Question
Which part of the commit did the rebase change?

### Logic
1. A commit holds: the state of the files, the author, the message, and the number of its parent.
2. With a new parent, the content of the commit is another one, and so is the number.

### Code
So each commit guarantees its whole past. Nobody can change an old commit without changing all numbers after it.

## Stop in the middle
medium | 8 | rebase, conflict
part: When a commit does not fit

You are on `limits`. Rebase it on `main`. The first commit does not fit, because both changed `MAX_ORDER`. The right value is `MAX_ORDER = 50`. Bring the rebase to its end, and keep all messages.

```git setup
git init -q desk
cd desk
printf 'MAX_ORDER = 100\n' > limits.py
git add .
git commit -qm "Add limits"
git switch -qc limits
printf 'MAX_ORDER = 50\n' > limits.py
git commit -qam "Smaller orders"
printf 'MAX_DAY = 1000\n' > day.py
git add .
git commit -qm "Add a daily limit"
git switch -q main
printf 'MAX_ORDER = 200\n' > limits.py
git commit -qam "Larger orders"
git switch -q limits
```
```git tests
The limit is right: cat limits.py
All commits are in one line: git log --format=%s
The rebase is finished: git status -sb
The second commit came along: cat day.py
```

### Question
Which command says "this commit is solved, go on with the next one"?

### Logic
1. `git rebase main` stops at the first commit.
2. Write the right content, `git add limits.py`.
3. `git rebase --continue`. It wants to open an editor for the message. `GIT_EDITOR=true` in front keeps the text.

### Code
```git
git rebase main
echo "MAX_ORDER = 50" > limits.py
git add limits.py
GIT_EDITOR=true git rebase --continue
```
```git alt
git rebase main
git restore --theirs limits.py
git add limits.py
git -c core.editor=true rebase --continue
```

## Whose side is ours
medium | 4 | rebase, conflict
kind: choice
part: When a commit does not fit

You are in the middle of `git rebase main` on your branch `limits`, and a file is in conflict. You want to take **your** version of the whole file. Which command?

```choices
- `git restore --ours limits.py` | This is the version of main. In a rebase, git stands on main.
+ `git restore --theirs limits.py` | Your commit is the one that is brought in.
- `git rebase --skip` | It leaves out your commit completely.
- `git rebase --abort` | It stops the whole rebase, and nothing is solved.
```

### Question
On which commit does `HEAD` stand while git puts your commits on one after the other?

### Logic
1. HEAD stands on `main`, plus what was put on already. So "ours" is that.
2. The commit that is being brought in is "theirs", although you wrote it.

### Code
If you mix it up, do not guess: `git show HEAD:limits.py` shows the one side, `git show REBASE_HEAD:limits.py` your own commit.

## May I
easy | 5 | rebase, team
kind: match
part: The one rule
labels: rebase is fine | better not

```pairs
Your branch from this morning, never pushed => rebase is fine | Nobody else has the commits.
main, which was pushed, to remove an ugly commit => better not | Everybody has these commits.
Your own branch, pushed for the tests, nobody else works on it => rebase is fine | Afterwards push with --force-with-lease.
A branch on which you and Ben both commit => better not | Ben would have the old commits, and they come back with the next push.
Two commits that you made since your last push => rebase is fine | Only these two are replaced, and the server does not know them.
```

Is a rebase all right?

### Question
Who has the commits that would be replaced?

### Logic
1. Only you: go ahead.
2. Somebody else too: merge or revert.

### Code
If it did happen to you, and somebody rebased a shared branch: `git fetch`, then `git rebase origin/branch`. Git recognises the changes that are there already and leaves them out.

## Push after a rebase
medium | 7 | rebase, push
part: The one rule

Your branch `fix/tax` is on the server, and nobody else works on it. Rebase it on the newest `main` of the server, and bring the new version of the branch to the server in the safe way.

```git setup
server desk/alpha
as mia
git clone -q https://github.com/desk/alpha.git
cd alpha
echo "TAX = 0.2" > tax.py
git add .
git commit -qm "Add the tax"
git push -q
as you
git clone -q https://github.com/desk/alpha.git
cd alpha
git switch -qc fix/tax
echo "TAX = 0.25" > tax.py
git commit -qam "Correct the tax"
git push -q -u origin fix/tax
as mia
echo "FEE = 0.001" > fees.py
git add .
git commit -qm "Add fees"
git push -q
as you
```
```git tests
The server has the new version: git log --format=%s origin/fix/tax
Nothing is waiting: git status -sb
There is no merge commit: git log --merges --format=%s
```

### Question
What is the newest `main` called after a fetch? And why does the server refuse the normal push?

### Logic
1. `git fetch`, `git rebase origin/main`.
2. The server has the old commit, which is not in your branch any more. A normal push may not throw it away.
3. `--force-with-lease` allows it, if nobody changed the branch in the meantime.

### Code
```git
git fetch
git rebase origin/main
git push --force-with-lease
```
```git alt
git pull --rebase origin main
git push --force-with-lease
```

## Count the commits
medium | 4 | merge, rebase
kind: trace
part: Merge or rebase

What does the last command print?

```git trace
git init -q desk
cd desk
git commit -q --allow-empty -m "A"
git switch -q -c x
echo 1 > x.txt
git add .
git commit -q -m "X1"
echo 2 > x.txt
git commit -q -am "X2"
git switch -q main
echo 1 > m.txt
git add .
git commit -q -m "M"
git switch -q x
git rebase -q main
git switch -q main
git merge -q x
git rev-list --count main
```
```out
4
```

### Question
After the rebase: does the merge need a commit of its own?

### Logic
1. After the rebase the line is A, M, X1, X2.
2. `main` stands at M and can move forward: no merge commit.
3. Four commits. Without the rebase it would be five.

### Code
"Rebase, then fast-forward" is one of the buttons on most servers. The history of `main` is then a straight line, although everybody worked in parallel.

## Which one here
easy | 3 | merge, rebase
kind: choice
part: Merge or rebase

Your branch has 15 commits, and the same configuration line was changed in 6 of them. `main` changed this line too. You want to bring your branch up to date with the least work. What do you choose?

```choices
- Rebase, because the history gets nicer | You would solve the same conflict up to six times.
+ Merge main into the branch | One conflict, once.
- Rebase with `--skip` at each conflict | It leaves out your commits, and your work is gone.
- Start again and copy the files by hand | The history of 15 commits would be lost.
```

### Question
How often does each method stop at this line?

### Logic
1. A rebase puts on each commit alone, so each of the 6 can stop it.
2. A merge compares only the two ends.

### Code
Another way: put your own commits together first, then rebase. The next lesson shows how.
