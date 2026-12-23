---
title: Undo before the commit
about: Throw away a change, take something off the stage, repair the last commit, clean up
minutes: 20
---

Things go wrong all the time, and most of them are easy to undo if you know **where** the change is: in your folder, on the stage, or already in the last commit. Each place has its own command.

| Where is it? | Undo with |
|---|---|
| in the folder, not staged | `git restore file` |
| on the stage | `git restore --staged file` |
| in the last commit, not pushed yet | `git commit --amend` |
| a new file git does not know | `git clean` |

`git status` always tells you the place, and it even prints the command.

## Throw away a change

You tried something in `limits.py`, and it was a bad idea. `git restore` brings back the last staged or committed version.

```git setup
git init -q desk
cd desk
printf 'MAX_ORDER = 100\nMAX_DAY = 5000\n' > limits.py
echo "FEE = 0.001" > fees.py
git add .
git commit -qm "Add limits and fees"
```

```git run
echo "MAX_ORDER = 999999" > limits.py
git status --short
git restore limits.py
cat limits.py
git status --short
```
```out
$ echo "MAX_ORDER = 999999" > limits.py
$ git status --short
 M limits.py
$ git restore limits.py
$ cat limits.py
MAX_ORDER = 100
MAX_DAY = 5000
$ git status --short
```

Be careful: a change that was never staged or committed is **gone** after that. Git has no copy of it. So look at `git diff` first.

If you deleted a file by mistake, the same command brings it back.

```git run
rm fees.py
git restore fees.py
ls
```
```out
$ rm fees.py
$ git restore fees.py
$ ls
fees.py  limits.py
```

`git restore .` does it for all files below the folder you are in. In older texts you will read `git checkout -- limits.py`. It does the same.

## Take it off the stage

You staged too much. `git restore --staged` takes a file off the stage and leaves your folder as it is. Nothing is lost.

```git run
echo "MAX_DAY = 8000" >> limits.py
echo "KEY=123" > secret.env
git add .
git status --short
git restore --staged secret.env
git status --short
```
```out
$ echo "MAX_DAY = 8000" >> limits.py
$ echo "KEY=123" > secret.env
$ git add .
$ git status --short
M  limits.py
A  secret.env
$ git restore --staged secret.env
$ git status --short
M  limits.py
?? secret.env
```

The first column is the stage, the second one your folder. `secret.env` went back from `A` to `??`, and the file is still there.

## Repair the last commit

You committed, and one second later you see a typo in the message, or a file is missing. `--amend` replaces the last commit with a new one.

```git setup
git init -q desk
cd desk
echo "FEE = 0.001" > fees.py
git add .
git commit -qm "Add fees"
echo "TAX = 0.2" > tax.py
echo "from tax import TAX" >> fees.py
git add fees.py
git commit -qm "Use teh tax"
```

```git run graph
git log --oneline
git add tax.py
git commit --amend -m "Use the tax"
git log --oneline
git show --stat --format=%s HEAD
```
```out
$ git log --oneline
9738438 (HEAD -> main) Use teh tax
32918cb Add fees
$ git add tax.py
$ git commit --amend -m "Use the tax"
[main 35ff869] Use the tax
 Date: Mon Mar 2 09:05:00 2026 +0000
 2 files changed, 2 insertions(+)
 create mode 100644 tax.py
$ git log --oneline
35ff869 (HEAD -> main) Use the tax
32918cb Add fees
$ git show --stat --format=%s HEAD
Use the tax

 fees.py | 1 +
 tax.py  | 1 +
 2 files changed, 2 insertions(+)
```

There are still two commits, but the last one has another number. It is a new commit, and the old one was put aside. With `--no-edit` you keep the message and only change the content.

> Only amend what nobody else has. If the commit was pushed already, others may have built on it. Then make a new commit.

## Files that git does not know

A test left files behind. `git clean` deletes files that are not tracked. Because they cannot be brought back, git wants `-f`. Always run it with `-n` first, it only shows what would happen.

```git setup
git init -q desk
cd desk
echo "*.log" > .gitignore
echo "print('run')" > run.py
git add .
git commit -qm "Add the run script"
mkdir tmp
echo 1 > tmp/a.csv
echo 2 > out.csv
echo "started" > run.log
```

```git run
git clean -n
git clean -nd
git clean -fd
ls
```
```out
$ git clean -n
Would remove out.csv
$ git clean -nd
Would remove out.csv
Would remove tmp/
$ git clean -fd
Removing out.csv
Removing tmp/
$ ls
run.log  run.py
```

`-d` includes folders. Ignored files such as `run.log` stay, because they may be your settings or keys. `-x` would delete them too.

# Practice

## Where is the change
easy | 4 | status, restore
kind: match
part: Take it off the stage
labels: git restore file | git restore --staged file | git commit --amend | git clean -f file

You want to undo each of these, and nothing more. Which command?

```pairs
A change in your folder that you never staged => git restore file | It brings back the version of the stage.
A file on the stage that should not be in the next commit => git restore --staged file | The file in your folder stays as it is.
A typo in the message of the last commit, not pushed => git commit --amend | It replaces the last commit.
A new file from a test run, never added => git clean -f file | Git has no version to restore, the file is simply deleted.
A tracked file you deleted by mistake with rm => git restore file | The stage still has it.
```

### Question
Ask for each line: which of the places holds the thing that must go?

### Logic
1. Folder, tracked file: `restore`.
2. Stage: `restore --staged`.
3. Last commit: `--amend`.
4. Git never knew it: `clean`.

### Code
When you are not sure, run `git status`. It prints the right command for each group.

## The bad experiment
easy | 4 | restore
part: Throw away a change

You changed `signal.py` and `limits.py`. The change in `limits.py` is good and stays. The one in `signal.py` was a bad idea: bring back the committed version. Do not commit.

```git setup
git init -q desk
cd desk
printf 'def signal(p):\n    return p[-1] > p[0]\n' > signal.py
echo "MAX_ORDER = 100" > limits.py
git add .
git commit -qm "Start"
printf 'def signal(p):\n    return True\n' > signal.py
echo "MAX_ORDER = 80" > limits.py
```
```git tests
The signal is the old one: cat signal.py
The new limit is still there: cat limits.py
Only the limit is changed: git status --short
There is still one commit: git log --format=%s
```

### Question
Both files have changes that are not staged. Only one of them must go.

### Logic
`git restore` with the name of the file. With a dot in place of the name you would lose both.

### Code
```git
git restore signal.py
```
```git alt
git checkout -- signal.py
```

## One file too many
easy | 5 | restore, stage
part: Take it off the stage

Everything was staged with `git add .`, including `notes.txt`, which is private. Take it off the stage, keep it in your folder, and commit the rest with the message `Add the sizing rule`.

```git setup
git init -q desk
cd desk
echo "print('run')" > run.py
git add .
git commit -qm "Start"
echo "def size(cash): return cash // 100" > sizing.py
echo "ask for a raise" > notes.txt
git add .
```
```git tests
The commit holds only the rule: git show --format=%s --name-only HEAD
The notes are still in the folder: cat notes.txt
Git does not follow the notes: git status --short
```

### Question
What is on the stage now, and what should be there when you commit?

### Logic
1. `git restore --staged notes.txt` changes only the stage.
2. Then commit without `-a` and without another `git add .`.

### Code
```git
git restore --staged notes.txt
git commit -m "Add the sizing rule"
```
```git alt
git reset notes.txt
git commit -m "Add the sizing rule"
```
`git rm --cached notes.txt` also works for a file that is new.

## The forgotten file
easy | 5 | amend
part: Repair the last commit

The last commit should have contained `costs.py` too, and you forgot to add it. It is not pushed. Put it into the last commit, and keep its message.

```git setup
git init -q desk
cd desk
echo "print('run')" > run.py
git add .
git commit -qm "Start"
echo "from costs import FEE" > backtest.py
echo "FEE = 0.001" > costs.py
git add backtest.py
git commit -qm "Add the backtest"
```
```git tests
Still two commits: git log --format=%s
Both files are in the last one: git show --format= --name-only HEAD
Nothing is left over: git status --short
```

### Question
You want two commits at the end, not three.

### Logic
1. Stage the file.
2. Replace the last commit. `--no-edit` keeps the message.

### Code
```git
git add costs.py
git commit --amend --no-edit
```
```git alt
git add .
git commit --amend -m "Add the backtest"
```
Before a push this is normal work. Nobody ever needs to know.

## The same commit or another one
medium | 4 | amend
kind: choice
part: Repair the last commit

You pushed a commit an hour ago, and Ben already works on top of it. Now you find a typo in the message. What do you do?

```choices
- `git commit --amend`, then push again | The server refuses, because your commit is another one now. Forcing it would leave Ben with a commit that no longer exists for others.
- `git restore --staged` and commit again | The stage is empty. The commit is not on the stage.
+ Leave it as it is | A typo in a message does no harm. If the content is wrong, make a new commit.
- `git clean -f` and start again | It deletes files that git does not know, and has nothing to do with commits.
```

### Question
What does `--amend` really do with the old commit?

### Logic
1. It makes a new commit with another number and puts the old one aside.
2. For you the old one is gone. For Ben it is the base of his work.

### Code
Rule for the whole course: change only the history that you alone have.

## Look before you delete
medium | 5 | clean
part: Files that git does not know

A test left the folder `out` and the file `debug.csv` behind. Delete both with git. `config.env` is ignored and must survive, and so must your new file `idea.py`, which you have not added yet. Add `idea.py` to the stage first, then clean.

```git setup
git init -q desk
cd desk
echo "*.env" > .gitignore
echo "print('run')" > run.py
git add .
git commit -qm "Start"
mkdir out
echo 1 > out/a.csv
echo 2 > debug.csv
echo "KEY=1" > config.env
echo "def idea(): ..." > idea.py
```
```git tests
The folder is tidy: ls
The idea is staged: git status --short
Nothing would be cleaned any more: git clean -nd
```

### Question
Which files does `git clean` spare? How can you protect `idea.py` from it?

### Logic
1. It spares what git knows: committed and staged files. So `git add idea.py` protects the file.
2. It spares ignored files, as long as you do not write `-x`.
3. A folder needs `-d`. Run it with `-n` first.

### Code
```git
git add idea.py
git clean -nd
git clean -fd
```
```git alt
git add idea.py
git clean -fd out debug.csv
```

## One letter too many
easy | 3 | clean
kind: choice
part: Files that git does not know

In your folder there is a file `broker.env` with your key, hidden by `.gitignore`, and a lot of old test output. Which command deletes the output and can also delete the key?

```choices
- `git clean -n` | It deletes nothing at all, it only shows.
- `git clean -fd` | It leaves ignored files alone.
+ `git clean -fdx` | The `x` includes ignored files, so the key is gone.
- `git restore .` | It brings back tracked files and does not delete anything.
```

### Question
Which files does git normally leave alone when it cleans, and which letter changes that?

### Logic
1. Ignored files are spared by default, because they are often settings.
2. `-x` takes this protection away.

### Code
`git clean -fdx` is useful before a fresh build. Run `git clean -ndx` first and read the list to the end.

## What is left of it
medium | 5 | restore, stage
kind: trace
part: Throw away a change

What does the last command print? Think about which version `git restore` brings back.

```git trace
git init -q desk
cd desk
echo "FEE = 1" > fees.py
git add .
git commit -qm "Start"
echo "FEE = 2" > fees.py
git add fees.py
echo "FEE = 3" > fees.py
git restore fees.py
cat fees.py
```
```out
FEE = 2
```

### Question
There are three versions: in the last commit, on the stage and in the folder. Which one does `git restore` copy from?

### Logic
1. Commit: 1. Stage: 2. Folder: 3.
2. Without an option, the version of the **stage** is copied into the folder.

### Code
To get the version of the last commit, name the source: `git restore --source=HEAD fees.py`. With `--staged --worktree` it goes to both places at once.

## Everything back to the last commit
medium | 5 | restore
part: Throw away a change

The experiment went wrong completely: some changes are staged, some are not, and the file `model.py` was deleted. Bring back everything as it was in the last commit, both on the stage and in the folder. Use one command. The untracked file `notes.txt` stays.

```git setup
git init -q desk
cd desk
echo "FEE = 1" > fees.py
echo "def model(): ..." > model.py
git add .
git commit -qm "Start"
echo "FEE = 2" > fees.py
git add fees.py
echo "FEE = 3" > fees.py
git rm -q model.py
echo "remember this" > notes.txt
```
```git tests
The fee is the old one: cat fees.py
The model is back: cat model.py
Nothing is staged or changed: git status --short
```

### Question
`git restore` can write to two places. Which source do both need?

### Logic
1. `--staged` writes to the stage, `--worktree` to the folder. Give both.
2. With `--staged` the source is the last commit.
3. The dot means all files here.

### Code
```git
git restore --staged --worktree .
```
```git alt
git reset --hard
```
`git reset --hard` does the same and is used a lot. Look twice before you press enter: both throw away work without asking.
