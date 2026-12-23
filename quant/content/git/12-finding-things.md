---
title: Find who, when and why
about: Search the history, ask each line where it comes from, and find the commit that broke something
minutes: 25
---

Yesterday the backtest earned 12 percent, today it earns 4. Somewhere in 60 commits something changed. The history holds the answer, if you know how to ask.

## Search in the history

`git log` can filter. You can combine all of these:

| Option | Shows commits |
|---|---|
| `-- fees.py` | that changed this file |
| `--author=Mia` | by a person |
| `--since=2026-02-01 --until=2026-03-01` | from a period |
| `--grep=slippage` | with a word in the **message** |
| `-S0.002` | that added or removed this text in the **code** |

```git setup
at 2026-02-02 09:00
git init -q desk
cd desk
printf 'FEE = 0.001\nSLIP = 0.0005\n' > costs.py
printf 'def signal(p):\n    return p[-1] > p[0]\n' > signal.py
git add .
git commit -qm "Add costs and the signal"
at 2026-02-09 09:00
sed -i "s/FEE = 0.001/FEE = 0.002/" costs.py
git commit -qam "New price list of the broker" --author="Mia Chen <mia@desk.example>"
at 2026-02-16 09:00
printf 'def signal(p):\n    return p[-1] > sum(p) / len(p)\n' > signal.py
git commit -qam "Compare with the mean"
at 2026-02-23 09:00
sed -i "s/SLIP = 0.0005/SLIP = 0.0001/" costs.py
git commit -qam "Tune the backtest"
```

```git run
git log --oneline -- costs.py
git log --format="%h %an %ad %s" --date=short -S0.002
git log --oneline --since=2026-02-10 --until=2026-02-20
```
```out
$ git log --oneline -- costs.py
95b520b (HEAD -> main) Tune the backtest
4ffd8f7 New price list of the broker
eee762c Add costs and the signal
$ git log --format="%h %an %ad %s" --date=short -S0.002
4ffd8f7 Mia Chen 2026-02-09 New price list of the broker
$ git log --oneline --since=2026-02-10 --until=2026-02-20
9713566 Compare with the mean
```

With `-p` behind any of them you see the changes too. `git log -p -- costs.py` is the complete story of one file.

To search the files as they are now, use `git grep`. It looks only in files that git follows, and it is fast:

```git run
git grep -n SLIP
```
```out
$ git grep -n SLIP
costs.py:2:SLIP = 0.0001
```

## Ask each line

`git blame` prints for every line who changed it last, and in which commit. The name is unfriendly. The useful part is not the person, but the **commit**: its message tells you why.

```git run
git blame costs.py
git show --stat 'HEAD^{/price list}'
```
```out
$ git blame costs.py
4ffd8f77 (Mia Chen 2026-02-09 09:01:00 +0000 1) FEE = 0.002
95b520b8 (You      2026-02-23 09:01:00 +0000 2) SLIP = 0.0001
$ git show --stat 'HEAD^{/price list}'
commit 4ffd8f77c167b4b6a243a4c9ec1e6c592210f1c2
Author: Mia Chen <mia@desk.example>
Date:   Mon Feb 9 09:01:00 2026 +0000

    New price list of the broker

 costs.py | 2 +-
 1 file changed, 1 insertion(+), 1 deletion(-)
```

`HEAD^{/price list}` means: the newest commit with this text in its message. Usually you copy the number from the list.

`git log -L 2,2:costs.py` shows the whole story of line 2, not only the last change.

## Cut in half until you have it

You know a good commit and a bad one, with 60 commits between them. Test the one in the middle: is it bad, then the mistake is in the first half. After six tests you have it. This is a binary search, and `git bisect` does the counting.

```git setup
git init -q desk
cd desk
echo "SLIP = 5" > costs.py
git add .
git commit -qm "Version 1"
for i in 2 3 4 5; do echo "note $i" >> notes.txt; git add .; git commit -qm "Version $i"; done
echo "SLIP = 1" > costs.py
git commit -qam "Version 6"
for i in 7 8 9 10; do echo "note $i" >> notes.txt; git commit -qam "Version $i"; done
```

```git run
git bisect start
git bisect bad HEAD
git bisect good HEAD~9
cat costs.py
```
```out
$ git bisect start
status: waiting for both good and bad commits
$ git bisect bad HEAD
status: waiting for good commit(s), bad commit known
$ git bisect good HEAD~9
Bisecting: 4 revisions left to test after this (roughly 2 steps)
[9d06ef3214efdc8e4820eae062da5a2c23aea110] Version 5
$ cat costs.py
SLIP = 5
```

Git has checked out a commit in the middle. You test it, here by looking at the file, and tell git the result:

```git run
git bisect good
cat costs.py
git bisect bad
cat costs.py
git bisect bad
git bisect reset
```
```out
$ git bisect good
Bisecting: 2 revisions left to test after this (roughly 1 step)
[22d534e825bdeceaa80560fd091b5c53dd0ee796] Version 7
$ cat costs.py
SLIP = 1
$ git bisect bad
Bisecting: 0 revisions left to test after this (roughly 0 steps)
[ef966d1562c3eab26c3cdefe9cadea35c3ef276d] Version 6
$ cat costs.py
SLIP = 1
$ git bisect bad
ef966d1562c3eab26c3cdefe9cadea35c3ef276d is the first bad commit
commit ef966d1562c3eab26c3cdefe9cadea35c3ef276d
Author: You <you@desk.example>
Date:   Mon Mar 2 09:12:00 2026 +0000

    Version 6

 costs.py | 2 +-
 1 file changed, 1 insertion(+), 1 deletion(-)
$ git bisect reset
Previous HEAD position was ef966d1 Version 6
Switched to branch 'main'
```

If a command can decide it, git does all of this alone. The command must end with 0 for good and with 1 for bad. `grep -q` does exactly this:

```git run
git bisect start HEAD HEAD~9
git bisect run grep -q "SLIP = 5" costs.py
git bisect reset
```
```out
$ git bisect start HEAD HEAD~9
Bisecting: 4 revisions left to test after this (roughly 2 steps)
[9d06ef3214efdc8e4820eae062da5a2c23aea110] Version 5
$ git bisect run grep -q "SLIP = 5" costs.py
running 'grep' '-q' 'SLIP = 5' 'costs.py'
Bisecting: 2 revisions left to test after this (roughly 1 step)
[22d534e825bdeceaa80560fd091b5c53dd0ee796] Version 7
running 'grep' '-q' 'SLIP = 5' 'costs.py'
Bisecting: 0 revisions left to test after this (roughly 0 steps)
[ef966d1562c3eab26c3cdefe9cadea35c3ef276d] Version 6
running 'grep' '-q' 'SLIP = 5' 'costs.py'
ef966d1562c3eab26c3cdefe9cadea35c3ef276d is the first bad commit
commit ef966d1562c3eab26c3cdefe9cadea35c3ef276d
Author: You <you@desk.example>
Date:   Mon Mar 2 09:12:00 2026 +0000

    Version 6

 costs.py | 2 +-
 1 file changed, 1 insertion(+), 1 deletion(-)
bisect found first bad commit
$ git bisect reset
Previous HEAD position was ef966d1 Version 6
Switched to branch 'main'
```

In real work this is `git bisect run pytest tests/test_costs.py`. It is one more reason for small commits that all work: a commit that does not even start cannot be tested. `git bisect skip` leaves it out.

# Practice

## Which question to which command
easy | 5 | log, blame, grep
kind: match
part: Search in the history
labels: git log -S | git log --grep | git blame | git grep | git bisect

```pairs
Where in today's code is MAX_ORDER used? => git grep | It searches the files as they are now.
Why is the third line of limits.py like this? => git blame | It gives the commit of each line, and the commit has a message.
In which commit did the number 0.0005 disappear? => git log -S | It finds commits that added or removed a text.
Which commits talk about slippage in their message? => git log --grep | It searches the messages.
Which of the last 200 commits made the backtest slower? => git bisect | Nothing in the text tells you, you have to test.
```

Which command answers the question?

### Question
What do you search: today's files, old changes, messages, or a behaviour?

### Logic
1. Files of today: `git grep`.
2. One line: `git blame`.
3. A text that came or went: `log -S`.
4. A message: `log --grep`.
5. A behaviour: `bisect`.

### Code
`-S` and `--grep` are mixed up most often. `-S` looks into the code, `--grep` into the message.

## When did it change
medium | 5 | log, pickaxe
part: Search in the history

At some time the number `5000` disappeared from the code. Find the commit and set a tag `found` on it. (`git tag found <commit>`)

```git setup
git init -q desk
cd desk
printf 'MAX_ORDER = 100\nMAX_DAY = 5000\n' > limits.py
git add .
git commit -qm "Add limits"
printf 'MAX_ORDER = 80\nMAX_DAY = 5000\n' > limits.py
git commit -qam "Smaller orders"
printf 'MAX_ORDER = 80\nMAX_DAY = 9000\n' > limits.py
git commit -qam "Prepare the demo"
printf 'MAX_ORDER = 90\nMAX_DAY = 9000\n' > limits.py
git commit -qam "Orders again"
echo "print('run')" > run.py
git add .
git commit -qm "Add the run script"
```
```git tests
The tag is on the right commit: git log -1 --format=%s found
The history did not change: git log --format=%s
```

### Question
Which option shows only commits in which a certain text was added or removed?

### Logic
1. `git log --oneline -S5000 -- limits.py` shows two commits: the one that brought the number, and the one that took it away.
2. The newer one is the answer, `Prepare the demo`. It is two steps back.

### Code
```git
git log --oneline -S5000
git tag found HEAD~2
```
```git alt
git tag found $(git log -1 --format=%h -S5000)
```
Look at the message: "Prepare the demo". A limit was changed for a demo and stayed like that. This is how expensive mistakes look.

## Mia in February
easy | 4 | log
kind: trace
part: Search in the history

What does the last command print?

```git trace
at 2026-01-20 09:00
git init -q desk
cd desk
M="Mia Chen <mia@desk.example>"
git commit -q --allow-empty --author="$M" -m "Start"
at 2026-02-05 09:00
git commit -q --allow-empty --author="$M" -m "Add fees"
git commit -q --allow-empty -m "Add the tax"
at 2026-03-05 09:00
git commit -q --allow-empty --author="$M" -m "Raise the fee"
git log --format=%s --author=Mia --since=2026-02-01 --until=2026-03-01
```
```out
Add fees
```

### Question
Which commits are by Mia, and which of them lie between the two dates?

### Logic
1. By Mia: Start (January), Add fees (February), Raise the fee (March).
2. Only one lies in February.

### Code
For a report: `git shortlog -sn --since="1 month ago"` counts the commits of each person.

## Who knows why
easy | 4 | blame
kind: choice
part: Ask each line

`git blame` shows your name on every line of a file that Mia wrote. Yesterday you ran a program that formats the code. What does this mean?

```choices
- You are responsible for the whole file now | Blame shows who changed the line last, not who understands it.
- Git mixed up the names | It works as intended.
+ Your formatting hides the real story | Use `git log -L` or `git blame -w` to look behind it.
- Mia's commits are lost | They are all in the history, blame only shows the last change.
```

### Question
What exactly does blame print: the author of the idea, or of the last change?

### Logic
1. The last change of each line, even if only spaces moved.
2. The older ones are still there, one step further back.

### Code
Put a formatting commit alone, and list its number in a file `.git-blame-ignore-revs`. With `git config blame.ignoreRevsFile .git-blame-ignore-revs`, blame jumps over it.

## The reason behind the line
medium | 5 | blame, show
part: Ask each line

In `limits.py`, the third line looks strange. Find the commit that wrote it, and set a tag `why` on it.

```git setup
git init -q desk
cd desk
printf 'MAX_ORDER = 100\nMAX_DAY = 5000\nMAX_OPEN = 20\n' > limits.py
git add .
git commit -qm "Add limits"
sed -i "s/MAX_OPEN = 20/MAX_OPEN = 3/" limits.py
git commit -qam "The broker allows three open orders for small accounts"
sed -i "s/MAX_ORDER = 100/MAX_ORDER = 80/" limits.py
git commit -qam "Smaller orders"
sed -i "s/MAX_DAY = 5000/MAX_DAY = 7000/" limits.py
git commit -qam "Raise the daily limit"
```
```git tests
The tag is on the right commit: git log -1 --format=%s why
The history did not change: git log --format=%s
```

### Question
Which command prints a commit in front of each line?

### Logic
1. `git blame limits.py`, or only line 3 with `-L 3,3`.
2. Take the number in front of the line, or count: it is two steps back.

### Code
```git
git blame -L 3,3 limits.py
git tag why HEAD~2
```
```git alt
git tag why $(git blame -s -L 3,3 limits.py | cut -d' ' -f1)
```
Now nobody will "correct" the 3 back to 20. The message was worth the ten seconds.

## Six steps for sixty
easy | 3 | bisect
kind: number
part: Cut in half until you have it
answer: 10
unit: tests

Between the last good and the first bad version lie about 1,000 commits. How many of them does `git bisect` have to test at most?

### Question
How often can you halve 1,000 until one is left?

### Logic
1. 1,000, 500, 250, 125, 63, 32, 16, 8, 4, 2, 1.
2. That is 10 steps.

### Code
```py
import math
print(math.ceil(math.log2(1000)))
```
Even with a test that takes five minutes, you have the answer in less than an hour.

## Let git search
hard | 8 | bisect
part: Cut in half until you have it

In one of the 20 commits, somebody wrote the wrong sign: `PNL = -1` in place of `PNL = 1` in `pnl.py`. The first commit was good, the last one is bad. Let git find the commit, mark it with the tag `guilty`, and end the bisect.

`git bisect run` with a command that ends with 0 for a good version. After it, the name `refs/bisect/bad` points at the first bad commit.

```git setup
git init -q desk
cd desk
echo "PNL = 1" > pnl.py
git add .
git commit -qm "Step 1"
for i in 2 3 4 5 6 7 8 9 10 11 12; do echo "$i" >> notes.txt; git add .; git commit -qm "Step $i"; done
echo "PNL = -1" > pnl.py
git commit -qam "Step 13"
for i in 14 15 16 17 18 19 20; do echo "$i" >> notes.txt; git commit -qam "Step $i"; done
```
```git tests
The right commit is marked: git log -1 --format=%s guilty
The bisect is over: git bisect log 2>&1 | head -1
You are back on main: git branch --show-current
```

### Question
Which command says "good" by ending with 0, if the line is right?

### Logic
1. `git bisect start HEAD HEAD~19`: first the bad one, then the good one.
2. `git bisect run grep -q "PNL = 1" pnl.py`.
3. Set the tag **before** the reset, because the reset removes the marks.

### Code
```git
git bisect start HEAD HEAD~19
git bisect run grep -q "PNL = 1" pnl.py
git tag guilty refs/bisect/bad
git bisect reset
```
```git alt
git tag guilty $(git log -1 --format=%h -S"PNL = -1")
```
The short way with `-S` works here because you know the text. With a wrong **result** you do not know it, and only bisect helps.

## Good or bad
medium | 4 | bisect
kind: choice
part: Cut in half until you have it

During a bisect, git gives you a commit that does not even start: a file is missing. You cannot say whether the mistake you are looking for is in it. What do you do?

```choices
- `git bisect bad`, because it does not work | It has another mistake. Git would search in the wrong half.
- `git bisect good`, to go on quickly | A guess can lead to a wrong commit, and you would not notice.
+ `git bisect skip` | Git takes a neighbour instead and tells you if the result stays unclear.
- `git bisect reset` and give up | One bad commit is no reason to stop.
```

### Question
What do the words good and bad stand for: for "works at all", or for the one mistake you are looking for?

### Logic
1. Only for the one mistake.
2. If you cannot test, say so: skip.

### Code
In a script for `bisect run`, the exit code 125 means skip. For example: `python -c "import backtest" || exit 125`.
