---
title: Merges and conflicts
about: Bring two lines of work together, and stay calm when git asks you
minutes: 30
---

Two people changed the same project. `git merge` brings both lines together. In most cases it needs no help. When both changed the same line, git cannot know who is right, and asks you.

## Just move forward

`main` did not change while you worked on your branch. Then there is nothing to combine: the name `main` moves forward to your commit. This is a **fast-forward**.

```git setup
git init -q desk
cd desk
printf 'FEE = 0.001\nTAX = 0.2\n' > costs.py
git add .
git commit -qm "Add costs"
git switch -qc signal
echo "def signal(p): ..." > signal.py
git add .
git commit -qm "Add the signal"
git switch -q main
```

```git run graph
git merge signal
git log --oneline
```
```out
$ git merge signal
Updating 671775c..3e2c121
Fast-forward
 signal.py | 1 +
 1 file changed, 1 insertion(+)
 create mode 100644 signal.py
$ git log --oneline
3e2c121 (HEAD -> main, signal) Add the signal
671775c Add costs
```

Mind the direction: you stand on the branch that **receives**, and name the one that is brought in.

## A commit with two parents

Now both lines have new commits. Git looks for the last commit they have in common, compares both sides with it, and combines the changes. The result is a **merge commit** with two parents.

```git run graph
git switch -qc fees
sed -i "s/0.001/0.002/" costs.py
git commit -qam "Raise the fee"
git switch -q main
echo "print('run')" > run.py
git add .
git commit -qm "Add the run script"
git merge fees -m "Merge the new fee"
git log --oneline --graph
```
```out
$ git switch -qc fees
$ sed -i "s/0.001/0.002/" costs.py
$ git commit -qam "Raise the fee"
$ git switch -q main
$ echo "print('run')" > run.py
$ git add .
$ git commit -qm "Add the run script"
$ git merge fees -m "Merge the new fee"
Merge made by the 'ort' strategy.
 costs.py | 2 +-
 1 file changed, 1 insertion(+), 1 deletion(-)
$ git log --oneline --graph
*   1c076cf (HEAD -> main) Merge the new fee
|\  
| * 21de64b (fees) Raise the fee
* | bac4290 Add the run script
|/  
* 3e2c121 (signal) Add the signal
* 671775c Add costs
```

Even changes in the **same file** are combined without a question, as long as they are in different places of the file.

`git merge --no-ff` makes a merge commit even when a fast-forward is possible. Teams use it to see later what belonged together.

## When both changed the same line

```git setup
git init -q desk
cd desk
printf 'FEE = 0.001\nTAX = 0.2\nBORROW = 0.03\n' > costs.py
git add .
git commit -qm "Add costs"
git switch -qc cheaper
sed -i "s/FEE = 0.001/FEE = 0.0005/" costs.py
git commit -qam "New broker, lower fee"
git switch -q main
sed -i "s/FEE = 0.001/FEE = 0.002/" costs.py
git commit -qam "The fee was raised"
```

```git run
git merge cheaper
git status --short
cat costs.py
```
```out
$ git merge cheaper
Auto-merging costs.py
CONFLICT (content): Merge conflict in costs.py
Automatic merge failed; fix conflicts and then commit the result.
$ git status --short
UU costs.py
$ cat costs.py
<<<<<<< HEAD
FEE = 0.002
=======
FEE = 0.0005
>>>>>>> cheaper
TAX = 0.2
BORROW = 0.03
```

Do not panic. Git stopped in the middle, and shows both versions inside the file:

- between `<<<<<<< HEAD` and `=======` is yours, the branch you are on
- between `=======` and `>>>>>>> cheaper` is the other one
- everything outside was combined already

Now **decide**. Not "which side is right", but "what should be there". Edit the file, remove all three marker lines, then stage it and commit.

```git run graph
printf 'FEE = 0.0005\nTAX = 0.2\nBORROW = 0.03\n' > costs.py
git add costs.py
git commit -m "Merge the new broker"
git log --oneline --graph
```
```out
$ printf 'FEE = 0.0005\nTAX = 0.2\nBORROW = 0.03\n' > costs.py
$ git add costs.py
$ git commit -m "Merge the new broker"
[main e8f340f] Merge the new broker
$ git log --oneline --graph
*   e8f340f (HEAD -> main) Merge the new broker
|\  
| * ad61f2b (cheaper) New broker, lower fee
* | ef6dd4f The fee was raised
|/  
* 3c49945 Add costs
```

If you are lost, `git merge --abort` brings back the state from before the merge. It costs nothing, so use it.

For a whole file you can take one side: `git restore --ours costs.py` or `git restore --theirs costs.py`. During a merge, "ours" is the branch you are on.

> Conflicts are small if merges are frequent. A branch that lives for a day has nearly none. A branch that lives for a month is an adventure.

## Merged cleanly and still broken

Git compares lines. It does not understand the code. Mia renames a function, and Ben calls it by its old name in another file. No line is in conflict, and the program is broken.

```git setup
git init -q desk
cd desk
printf 'def cost(n):\n    return n * 0.001\n' > costs.py
git add .
git commit -qm "Add costs"
git switch -qc rename
sed -i "s/def cost/def fee/" costs.py
git commit -qam "Call it fee"
git switch -q main
printf 'from costs import cost\nprint(cost(100))\n' > report.py
git add .
git commit -qm "Add a report"
```

```git run
git merge rename -m "Merge the new name"
cat report.py costs.py
```
```out
$ git merge rename -m "Merge the new name"
Merge made by the 'ort' strategy.
 costs.py | 2 +-
 1 file changed, 1 insertion(+), 1 deletion(-)
$ cat report.py costs.py
from costs import cost
print(cost(100))
def fee(n):
    return n * 0.001
```

So **run the tests after every merge**, also when git was happy. `git merge` without a conflict only means that no line was changed twice.

# Practice

## Bring it in
easy | 4 | merge
part: Just move forward

The branch `limits` is finished. Bring it into `main`, and then delete it.

```git setup
git init -q desk
cd desk
echo "print('run')" > run.py
git add .
git commit -qm "Start"
git switch -qc limits
echo "MAX_ORDER = 100" > limits.py
git add .
git commit -qm "Add limits"
```
```git tests
The limits are in main: git show main:limits.py
You are on main: git branch --show-current
The branch is gone: git branch --format='%(refname:short)'
The history is a straight line: git log --format=%s
```

### Question
On which branch are you now, and on which one must you be for the merge?

### Logic
1. Go to the branch that receives: `main`.
2. Name the one that is brought in.
3. After that, `-d` has no objection.

### Code
```git
git switch main
git merge limits
git branch -d limits
```

## Which kind of merge
easy | 3 | merge, fast-forward
kind: choice
part: Just move forward

You are on `main`. In which case does `git merge feature` make **no** new commit?

```choices
- `main` got one commit since `feature` began, in another file | Two lines exist, so git needs a commit that joins them.
+ `main` got no commit since `feature` began | The name `main` can simply move forward to the last commit of `feature`.
- `feature` has more than ten commits | The number does not matter.
- `feature` and `main` changed the same file in different places | Git combines them, but this needs a merge commit.
```

### Question
When is there nothing to combine?

### Logic
1. A merge commit joins two lines.
2. If one line is only a continuation of the other, the name moves forward.

### Code
`git merge --ff-only feature` allows only this case and stops otherwise. Some teams use it as their rule for `main`.

## Keep the group visible
medium | 5 | merge, no-ff
part: A commit with two parents

The branch `vol-target` has two commits, and `main` did not move. Merge it so that a merge commit is made anyway, with the message `Add volatility targeting`. Later everybody can see that the two commits belonged together.

```git setup
git init -q desk
cd desk
echo "print('run')" > run.py
git add .
git commit -qm "Start"
git switch -qc vol-target
echo "def vol(p): ..." > vol.py
git add .
git commit -qm "Measure volatility"
echo "def size(v): return 0.1 / v" > size.py
git add .
git commit -qm "Size by volatility"
git switch -q main
```
```git tests
main has two entries of its own: git log --first-parent --format=%s main
All commits are there: git log --format=%s main
The top commit is a merge: git log -1 --merges --format=%s main
```

### Question
What would git do here without an option, and what would the history look like?

### Logic
1. Without an option it would move `main` forward, and nobody could see the group any more.
2. `--no-ff` forbids that.

### Code
```git
git merge --no-ff vol-target -m "Add volatility targeting"
```
One more advantage: to take the whole feature back later, one commit is enough, `git revert -m 1` with the merge commit.

## Will there be a conflict
easy | 5 | merge, conflict
kind: match
part: When both changed the same line
labels: git combines it | conflict

Both branches started at the same commit. What happens at the merge?

```pairs
Mia changed line 3 of costs.py, Ben changed line 80 of costs.py => git combines it | Different places in one file.
Mia changed the fee to 0.002, Ben changed the same line to 0.003 => conflict | The same line, two different results.
Mia changed the fee to 0.002, Ben did exactly the same => git combines it | Both sides agree, there is nothing to decide.
Mia deleted old.py, Ben changed a line in old.py => conflict | Should Ben's change live or the file go? Only a person knows.
Mia added a.py, Ben added b.py => git combines it | Two new files do not touch each other.
```

### Question
In which cases would you have to ask Mia and Ben before you can decide?

### Logic
1. Only one side changed something: git takes the change.
2. Both sides changed it in the same way: no problem.
3. Both sides changed it differently: conflict.

### Code
Lines directly next to each other count as the same place too. Git is careful here.

## Decide the conflict
medium | 7 | merge, conflict
part: When both changed the same line

You are on `main`. Merge the branch `risk`. Both changed the same line in `limits.py`. The right result keeps the smaller order limit from `risk` **and** the new daily limit from `main`:

```
MAX_ORDER = 50
MAX_DAY = 8000
```

Use the message `Merge the risk limits`.

```git setup
git init -q desk
cd desk
printf 'MAX_ORDER = 100\nMAX_DAY = 5000\n' > limits.py
git add .
git commit -qm "Add limits"
git switch -qc risk
printf 'MAX_ORDER = 50\nMAX_DAY = 5000\n' > limits.py
git commit -qam "Smaller orders"
git switch -q main
printf 'MAX_ORDER = 100\nMAX_DAY = 8000\n' > limits.py
git commit -qam "Raise the daily limit"
```
```git tests
The file has both decisions: cat limits.py
It is committed: git show HEAD:limits.py
The commit has two parents: git log -1 --format=%s --merges
Nothing is left over: git status --short
```

### Question
Neither side is right alone. What must the file look like at the end, and how does git learn that you are done?

### Logic
1. `git merge risk` stops with a conflict.
2. Write the right content into the file, without the marker lines.
3. `git add` tells git that this file is decided. Then commit.

### Code
```git
git merge risk
printf 'MAX_ORDER = 50\nMAX_DAY = 8000\n' > limits.py
git add limits.py
git commit -m "Merge the risk limits"
```
In an editor you would delete the wrong lines and the markers by hand. Editors for code have buttons for it, but they do the same.

## Read the markers
easy | 4 | conflict
kind: choice
part: When both changed the same line

You are on `main` and merge `vol-target`. The file shows this:

```
<<<<<<< HEAD
SIZE = 0.02
=======
SIZE = 0.01
>>>>>>> vol-target
```

Which statement is right?

```choices
- `main` has 0.01, the branch has 0.02 | It is the other way round. HEAD is where you stand.
+ `main` has 0.02, the branch has 0.01 | The upper part is yours, the lower part is the one you bring in.
- Git has chosen 0.02 already | It has chosen nothing. Both lines and the markers are in the file.
- Both lines were in the last common commit | There was a third value, or the same one as on one side. The markers do not show it.
```

### Question
What does HEAD mean, and on which branch are you standing?

### Logic
1. HEAD is the current branch, `main`.
2. The name behind `>>>>>>>` is the branch that is brought in.

### Code
With `git config --global merge.conflictStyle diff3` git also shows the common version in the middle. Then you see who changed what, and most conflicts become easy.

## Get out of here
easy | 3 | merge, abort
part: When both changed the same line

You are in the middle of a merge with conflicts and notice that you wanted another branch. Go back to the state before the merge. Then merge `fix/fee`, which has no conflict.

```git setup
git init -q desk
cd desk
echo "FEE = 1" > fees.py
echo "TAX = 1" > tax.py
git add .
git commit -qm "Start"
git switch -qc fix/fee
echo "FEE = 2" > fees.py
git commit -qam "Correct the fee"
git switch -q main
git switch -qc old/tax
echo "TAX = 3" > tax.py
git commit -qam "Old idea"
git switch -q main
echo "TAX = 2" > tax.py
git commit -qam "New tax"
git merge -q old/tax
```
```git tests
The old idea is not in main: git log --format=%s --first-parent main
The tax is the one of main: cat tax.py
The fee is corrected: cat fees.py
No merge is waiting: git status --short
```

### Question
`git status` in this state prints the command that you need.

### Logic
1. `git merge --abort` brings back stage and folder.
2. After that, start the right merge. If git opens an editor for the message, the text that is there is fine. `--no-edit` skips it.

### Code
```git
git merge --abort
git merge --no-edit fix/fee
```

## Take their file
medium | 6 | conflict, theirs
part: When both changed the same line

`main` receives the branch `new-model`. Two files are in conflict. For `params.json`, a file written by a program, the version of the **branch** is right. For `limits.py`, the version of `main` is right. Finish the merge with the message `Merge the new model`.

```git setup
git init -q desk
cd desk
echo '{"a": 1, "b": 2}' > params.json
echo "MAX_ORDER = 100" > limits.py
git add .
git commit -qm "Start"
git switch -qc new-model
echo '{"a": 7, "b": 9}' > params.json
echo "MAX_ORDER = 500" > limits.py
git commit -qam "Train again"
git switch -q main
echo '{"a": 2, "b": 2}' > params.json
echo "MAX_ORDER = 80" > limits.py
git commit -qam "Tune by hand"
```
```git tests
The parameters are from the branch: cat params.json
The limit is from main: cat limits.py
The merge is finished: git log -1 --format=%s --merges
Nothing is left over: git status --short
```

### Question
Which word stands for the branch you are on, and which for the one you bring in?

### Logic
1. "Ours" is `main`, "theirs" is `new-model`.
2. `git restore --theirs params.json` and `git restore --ours limits.py` write one side into the folder.
3. Stage both, then commit.

### Code
```git
git merge new-model
git restore --theirs params.json
git restore --ours limits.py
git add params.json limits.py
git commit -m "Merge the new model"
```
```git alt
git merge new-model
git checkout --theirs params.json
git checkout --ours limits.py
git add .
git commit -m "Merge the new model"
```
Files that are written by a program should not be merged by hand. Better still: do not keep them in git, but write them again from the merged source.

## The merge that git liked
medium | 6 | merge, tests
part: Merged cleanly and still broken

`main` calls `cost(100)` in `report.py`. The branch `rename` renamed the function to `fee`. Merge `rename` into `main`, and repair `report.py` **inside the same merge commit**, so that no commit on `main` is broken. The message is `Merge the rename`. The option `--no-commit` lets git stop before the commit.

```git setup
git init -q desk
cd desk
printf 'def cost(n):\n    return n * 0.001\n' > costs.py
git add .
git commit -qm "Add costs"
git switch -qc rename
sed -i "s/def cost/def fee/" costs.py
git commit -qam "Call it fee"
git switch -q main
printf 'from costs import cost\nprint(cost(100))\n' > report.py
git add .
git commit -qm "Add a report"
```
```git tests
The report uses the new name: cat report.py
The function has the new name: cat costs.py
One merge commit on top: git log --first-parent --format=%s
Everything is committed: git status --short
```

### Question
After the merge, which file is still wrong? How can its repair become a part of the merge commit?

### Logic
1. `git merge --no-commit rename` prepares everything and waits.
2. Change `cost` to `fee` in `report.py` and stage it.
3. Commit with the message.

### Code
```git
git merge --no-commit rename
printf 'from costs import fee\nprint(fee(100))\n' > report.py
git add report.py
git commit -m "Merge the rename"
```
```git alt
git merge rename -m "Merge the rename"
sed -i "s/cost(100)/fee(100)/; s/import cost/import fee/" report.py
git commit -a --amend --no-edit
```
In a team the usual way is different: bring `main` into your branch first, repair and test there, and only then merge into `main`.

## Why did nobody notice
easy | 3 | merge, tests
kind: choice
part: Merged cleanly and still broken

Two branches passed all tests. The merge had no conflict. Now `main` is broken. How can that be?

```choices
- Git lost a line while it merged | Git takes every change of both sides. If it cannot, it says so.
- One of the two branches was not tested after all | Both were tested, each one alone.
+ Each branch was tested alone, the combination never | The renamed function and the new call only meet in the merge.
- A fast-forward leaves out the tests | Git never runs tests by itself, in no kind of merge.
```

### Question
Which version of the code existed for the first time after the merge?

### Logic
1. Branch A works with the old rest. Branch B works with the old rest.
2. A and B together are a new program that nobody has run yet.

### Code
Good servers test exactly this combination before they allow the merge. Without such a server: bring `main` into your branch, run the tests, then merge.

## What does a merge commit know
medium | 4 | merge, parents
kind: trace
part: A commit with two parents

What does the last command print? `HEAD^1` is the first parent, `HEAD^2` the second one.

```git trace
git init -q desk
cd desk
git commit -q --allow-empty -m "Start"
git switch -q -c fees
git commit -q --allow-empty -m "Raise the fee"
git switch -q main
git commit -q --allow-empty -m "Add a report"
git merge -q fees -m "Merge fees"
git log -1 --format=%s HEAD^1
git log -1 --format=%s HEAD^2
```
```out
Raise the fee
```

### Question
Which commit was the last one of `main` before the merge? Which one was brought in?

### Logic
1. The first parent is always the branch you were on.
2. The second one is the branch you named.
3. Only the last command counts here.

### Code
This is why `git log --first-parent main` is so useful: it shows only what happened on `main` itself, one line per merged piece of work.
