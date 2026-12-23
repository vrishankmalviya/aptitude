---
title: How git stores it
about: Three kinds of objects and some names. After this, no command is magic any more.
minutes: 25
---

Git is much simpler inside than it looks from outside. There is a store of **objects**, and there are **names** that point at them. When you know both, you can explain every command of this course.

## Content gets a number

Put a content into git, and you get a number of 40 characters. It is calculated from the content alone (with a method called SHA-1). The same content always has the same number, on every machine in the world.

```git run
git init -q desk
cd desk
echo "FEE = 0.001" > fees.py
git hash-object fees.py
echo "FEE = 0.002" > fees.py
git hash-object fees.py
echo "FEE = 0.001" > copy.py
git hash-object copy.py
```
```out
$ git init -q desk
$ cd desk
$ echo "FEE = 0.001" > fees.py
$ git hash-object fees.py
6663ac27f181f900e0211febf9e16df1492afc16
$ echo "FEE = 0.002" > fees.py
$ git hash-object fees.py
d1b9dd840dfbd41d4e1b89e31261e2b2d438b6fc
$ echo "FEE = 0.001" > copy.py
$ git hash-object copy.py
6663ac27f181f900e0211febf9e16df1492afc16
```

The first and the last one are equal: another name, the same content. So git stores this content only once, no matter in how many files, folders and versions it appears. That is why a repository with thousands of commits is small.

## Three kinds of objects

- A **blob** is the content of a file, without its name.
- A **tree** is a folder: a list of names, each with the number of a blob or another tree.
- A **commit** is one tree, the numbers of its parents, author, time and message.

```git setup
git init -q desk
cd desk
mkdir src
echo "FEE = 0.001" > fees.py
echo "print('run')" > src/run.py
git add .
git commit -qm "First version"
echo "FEE = 0.002" > fees.py
git commit -qam "Raise the fee"
```

`git cat-file -p` prints any object. Begin at the commit and follow the numbers:

```git run
git cat-file -p HEAD
git cat-file -p HEAD^{tree}
git cat-file -p HEAD:fees.py
```
```out
$ git cat-file -p HEAD
tree b43380984bb2874686cc5747871068fe49538341
parent ac32a03f7e5ab0d1c9022e97b4c138ea7ef6ec00
author You <you@desk.example> 1772442240 +0000
committer You <you@desk.example> 1772442240 +0000

Raise the fee
$ git cat-file -p HEAD^{tree}
100644 blob d1b9dd840dfbd41d4e1b89e31261e2b2d438b6fc	fees.py
040000 tree 6f64528a098a80d8e345b0fb3e45adfa6eb38c01	src
$ git cat-file -p HEAD:fees.py
FEE = 0.002
```

So a commit holds **the complete state** of the project, not the difference to the one before. When git shows a difference, it calculates it at this moment from two states.

Only what changed is new. Compare the trees of both commits: the folder `src` has the same number, because nothing changed in it.

```git run
git rev-parse HEAD:src HEAD~1:src
git rev-parse HEAD:fees.py HEAD~1:fees.py
```
```out
$ git rev-parse HEAD:src HEAD~1:src
6f64528a098a80d8e345b0fb3e45adfa6eb38c01
6f64528a098a80d8e345b0fb3e45adfa6eb38c01
$ git rev-parse HEAD:fees.py HEAD~1:fees.py
d1b9dd840dfbd41d4e1b89e31261e2b2d438b6fc
6663ac27f181f900e0211febf9e16df1492afc16
```

This also makes comparing fast: the same number means the same content, and git does not even look inside.

## Names

A branch is a small file with the number of a commit. Really nothing else:

```git run
cat .git/HEAD
cat .git/refs/heads/main
git rev-parse main
git branch test
ls .git/refs/heads
```
```out
$ cat .git/HEAD
ref: refs/heads/main
$ cat .git/refs/heads/main
945f8a30eba219617c0950163103b587626f34ac
$ git rev-parse main
945f8a30eba219617c0950163103b587626f34ac
$ git branch test
$ ls .git/refs/heads
main  test
```

- `HEAD` holds the name of the branch you are on.
- A commit writes the new objects, and then changes the number in the file of the branch.
- `git reset` changes only this number. `git branch` writes a new small file.

Now many things are clear: why a branch costs nothing, why a deleted branch can be brought back, and why a commit gets another number when its parent changes.

## The stage, and tidying up

The stage is a list as well: for each file, its name and the number of its blob. `git add` stores the blob **at once** and writes the number into the list.

```git run
echo "FEE = 0.003" > fees.py
git add fees.py
git ls-files --stage
```
```out
$ echo "FEE = 0.003" > fees.py
$ git add fees.py
$ git ls-files --stage
100644 81f1a6a8c0907821c1f6d337a1aeb924d1e5a878 0	fees.py
100644 4927be6796ed42f7a5c83808e2e26fcb6b3d4ca6 0	src/run.py
```

So a file that was staged once is stored, even if you never commit it. `git fsck` can find it again. And objects that no name leads to are removed by `git gc` after some weeks. Until then nothing is lost.

What this means for secrets: a password in a commit stays readable in the store, even if the next commit deletes the file.

# Practice

## Which object holds it
easy | 5 | objects
kind: match
part: Three kinds of objects
labels: blob | tree | commit

```pairs
The content of fees.py => blob | Only the content, without the name.
The name fees.py => tree | The tree connects names with contents.
The message "Raise the fee" => commit | Together with author, time and parents.
The list of files in the folder src => tree | Every folder is a tree of its own.
Which commit came before => commit | The number of the parent.
```

Which kind of object holds it?

### Question
If you rename a file and change nothing else, which object can stay the same?

### Logic
1. The blob, because it does not know its name.
2. The tree and the commit are new.

### Code
This is why git finds renames: the same blob number under another name.

## The same number
medium | 4 | hash, blob
kind: trace
part: Content gets a number

What does the last command print? `sort -u` removes lines that are equal, and `wc -l` counts what is left.

```git trace
git init -q desk
cd desk
echo "A" > one.txt
echo "A" > two.txt
echo "B" > three.txt
mkdir old
echo "A" > old/one.txt
git add .
git ls-files --stage | cut -d' ' -f2 | sort -u | wc -l
```
```out
2
```

### Question
How many different **contents** do the four files have?

### Logic
1. Three files contain "A", one contains "B".
2. Two contents, two numbers. Name and folder do not matter.

### Code
A file of 100 megabytes that you copy into five folders is stored once. But if one byte changes in each version, each version is a new object. That is why large data files do not belong in git.

## Walk to the file
medium | 6 | cat-file, tree
part: Three kinds of objects

Without `git show` and without `git log`: print the content that `src/run.py` had in the **first** commit into the file `answer.txt`. `git cat-file -p` can print a version written as `commit:path`.

```git setup
git init -q desk
cd desk
mkdir src
echo "print('one')" > src/run.py
git add .
git commit -qm "First"
echo "print('two')" > src/run.py
git commit -qam "Second"
echo "print('three')" > src/run.py
git commit -qam "Third"
```
```git tests
The answer is the first version: cat answer.txt
The file itself did not change: cat src/run.py
```

### Question
How do you name the first of three commits, and how the file in it?

### Logic
1. `HEAD~2` is the first one.
2. `HEAD~2:src/run.py` is the number of the blob, written as a path.
3. `>` writes the output into a file.

### Code
```git
git cat-file -p HEAD~2:src/run.py > answer.txt
```
```git alt
git cat-file -p $(git rev-parse HEAD~2:src/run.py) > answer.txt
```

## A branch by hand
medium | 5 | refs
part: Names

A branch is only a file with a number. Prove it: create the branch `by-hand` at the current commit **without** `git branch`, `git switch` or `git checkout`. `git rev-parse HEAD` prints the number.

```git setup
git init -q desk
cd desk
echo "FEE = 1" > fees.py
git add .
git commit -qm "Start"
```
```git tests
The branch exists: git branch --format='%(refname:short)'
It is on the right commit: git log -1 --format=%s by-hand
You are still on main: git branch --show-current
```

### Question
In which folder are the files of the branches, and what do they contain?

### Logic
1. `.git/refs/heads/` holds one file per branch.
2. Write the number of the commit into a new file there.

### Code
```git
git rev-parse HEAD > .git/refs/heads/by-hand
```
```git alt
cp .git/refs/heads/main .git/refs/heads/by-hand
```
In real work use `git branch`, or `git update-ref` in scripts. But after this exercise you will never be afraid of branches again.

## What moves
easy | 4 | refs, HEAD
kind: choice
part: Names

You are on `main` and make a commit. Which file with a name changes?

```choices
- `.git/HEAD` | It contains "ref: refs/heads/main" before and after.
+ `.git/refs/heads/main` | It gets the number of the new commit.
- Both of them | HEAD only says on which branch you are, and this did not change.
- None, commits have no names | The branch must lead to the new commit, or nobody would find it.
```

### Question
What does HEAD contain when you are on a branch: a number, or the name of the branch?

### Logic
1. The name of the branch. So it does not have to change.
2. The branch gets the new number.

### Code
With a detached HEAD it is the other way round: HEAD holds the number itself, and a commit changes HEAD.

## Difference or state
easy | 3 | commit
kind: choice
part: Three kinds of objects

A project has 10,000 files. You change one of them and commit. What does the new commit contain?

```choices
- Only the changed lines | The difference is calculated when you ask for it.
- Copies of all 10,000 files | Contents that did not change are only named, not stored again.
+ The complete state, with one new file content | One new blob, new trees above it, everything else is reused.
- Only the changed file, all others are read from the commit before | Each commit is complete in itself.
```

### Question
What must be new, and what can be used again because the content has the same number?

### Logic
1. New: one blob, the tree of its folder, the trees above it, the commit.
2. All other numbers are the same as before.

### Code
Later, `git gc` packs similar objects together and stores small differences. This is only a way to save space. The idea stays: each commit is a complete state.

## Rescue from the stage
hard | 7 | fsck, stage
part: The stage, and tidying up

You wrote `model.py`, staged it, and then deleted it by mistake with `git rm -f`. It was never committed. But the content was stored when you staged it. Find it with `git fsck --lost-found` and write it into `model.py` again. `git cat-file -p` prints an object, and `cut -d' ' -f3` takes the third word of a line.

```git setup
git init -q desk
cd desk
echo "print('run')" > run.py
git add .
git commit -qm "Start"
printf 'def model(x):\n    return 0.3 * x + 0.1\n' > model.py
git add model.py
git rm -qf model.py
```
```git tests
The model is back: cat model.py
The history did not change: git log --format=%s
```

### Question
What does `git fsck` print for an object that no name leads to?

### Logic
1. A line like `dangling blob 3f2a...`. The third word is the number.
2. `git cat-file -p <number> > model.py`.

### Code
```git
git fsck --lost-found
git cat-file -p $(git fsck 2>/dev/null | grep "dangling blob" | cut -d' ' -f3) > model.py
```
```git alt
git show $(git fsck --lost-found 2>/dev/null | grep blob | cut -d' ' -f3) > model.py
```
With many such objects you have to look into each of them. So: commit early, then the reflog helps, and it is much easier.

## What git add does
easy | 3 | stage
kind: choice
part: The stage, and tidying up

You stage `fees.py`, then change it once more, then commit without another `git add`. Which version is in the commit?

```choices
- The newest one from the folder | The commit does not look into the folder.
+ The one from the moment of `git add` | The stage holds the number of that content.
- Both, one after the other | A commit has one state.
- None, git asks which one you mean | Git does not ask, `git status` would have told you.
```

### Question
What does the stage remember: a file name, or a content?

### Logic
1. `git add` stores the content at once and writes down its number.
2. The commit takes the numbers of the stage.

### Code
`git status` shows such a file twice: under "to be committed" and under "not staged".

## Change one letter
medium | 4 | hash, commit
kind: number
part: Content gets a number
answer: 5
unit: objects

In a project, `fees.py` lies directly in the main folder. The folder `src` holds 50 files. You change one letter in `src/signal/exit.py` and commit. How many new objects does git store? Count blobs, trees and commits.

### Question
Which folders lie on the way from the main folder to the file?

### Logic
1. One blob for the new content of `exit.py`.
2. A new tree for each folder on the way: `signal`, `src`, and the main folder. That makes three.
3. One commit. Together five objects.

### Code
```py
blob, trees, commit = 1, len(["main folder", "src", "src/signal"]), 1
print(blob + trees + commit)
```
The other 50 files are only named again, through the numbers that they had before.
