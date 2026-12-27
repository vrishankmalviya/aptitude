---
title: What CI/CD is
about: What happens between your commit and production, the words for it, and how to read a workflow
minutes: 20
---
You change one line in a fee calculation. Then you run the tests, build a package, copy it to a server, restart it, and check that it is alive. On a Friday evening you forget one of these steps, and nobody notices until Monday.

**CI/CD** means that a machine does these steps, the same way every time, for every change. This course starts from nothing. You write real workflow files for GitHub Actions, and the page plays them: it shows which jobs start, what fails, and what the world looks like afterwards. Nothing has to be installed.

## The problem it solves

By hand, three things go wrong again and again:

1. **"It works on my computer."** You have a package installed that is missing from the list. The server does not have it.
2. **Steps are forgotten.** Usually the tests, because "it is only a small change".
3. **Problems come up late.** Ten people work for two weeks, then everything is put together, and nobody knows which change broke it.

The answer to all three: after **every** push, an empty, fresh computer gets the code, installs what the list says, and runs the tests. If something fails, you hear about it minutes later, while you still remember what you did.

A small workflow that does this:

```ci run push to main
name: Tests
on: push

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - run: pip install -r requirements.txt
      - run: pytest
```
```out
push to main: success in 1:37
  test: success, 0:00 to 1:37
    ok      actions/checkout@v7
    ok      Run pip install -r requirements.txt
            Successfully installed build fastapi mypy pytest ruff
    ok      Run pytest
            42 passed in 58.21s
```

Read the picture from top to bottom: a push happened, the job `test` ran for about one and a half minutes, and each of its steps went well. Press **Edit** and remove the line with `pip install`. Then run it again, and you see the first problem from above with your own eyes.

## The words

| Word | Meaning |
|---|---|
| **CI**, continuous integration | Every change is put together with the rest and tested at once |
| **Delivery** | Every good version is ready to go live. A person presses the button |
| **Deployment** | Every good version goes live on its own |
| **Pipeline** | All the steps from the change to production |
| **Workflow** | A file that describes such a chain. On GitHub it lies in `.github/workflows/` |
| **Job** | A group of steps that runs on one computer |
| **Step** | One command, or one ready-made action |
| **Runner** | The computer that a job runs on. Fresh for every job, thrown away afterwards |
| **Artifact** | A file that a run keeps: a package, a report |
| **Green, red** | Everything passed, or something failed |

CD can mean delivery or deployment. The difference is only the button at the end. Trading firms usually keep the button.

There are other tools: GitLab CI, Jenkins, Azure Pipelines, TeamCity. The words differ a little, and the ideas are the same. If you know one, you learn the next one in a day.

## Reading a workflow file

Workflow files are written in **YAML**. It has three forms, and that is nearly everything:

```ci
name: Tests            # a key and its value
env:                   # a key with more keys inside: two spaces deeper
  REGION: eu
branches:              # a list: every item starts with a dash
  - main
  - release
```

The rules that people trip over:

- **Indentation is the structure.** Two spaces per level, never a tab.
- `[main, release]` is a short way to write the same list.
- `|` starts a text over several lines. You need it for steps with more than one command.
- Text that looks like a number becomes one: `3.10` is the number 3.1. Write `"3.10"`.
- A colon **followed by a space** starts a value. So `run: echo "Total: 5"` is an error, although it looks harmless. Use `run: |` and put the command on the next line.

```ci run push to main
on: push

jobs:
  hello:
    runs-on: ubuntu-latest
    steps:
      - run: echo "One command"
      - name: Two commands
        run: |
          echo "First"
          echo "Second"
```
```out
push to main: success in 0:07
  hello: success, 0:00 to 0:07
    ok      Run echo "One command"
            One command
    ok      Two commands
            First
            Second
```

A file that breaks a rule does not run at all. GitHub shows the line and a short message. The messages in this page are the original ones:

```ci run invalid push to main
on: push

jobs:
  hello:
    run-on: ubuntu-latest
    steps:
      - run: echo "Hello"
```
```out
Line 5: Unexpected value 'run-on'
Line 5: Required property is missing: runs-on
```

It has to be `runs-on`. The second message is only a consequence of the first mistake. So always repair the first message first, and then look again.

# Practice

## Which word is it
easy | 4 | words
kind: match
part: The words
labels: workflow | job | step | runner | artifact

What is it called?

```pairs
The file .github/workflows/tests.yml => workflow | The description of the whole chain
The computer that is new for each job => runner | It is thrown away afterwards
pip install -r requirements.txt => step | One command inside a job
The test report that you download after the run => artifact | A file that the run keeps
Three commands that share one computer => job | Everything inside a job sees the same files
```

### Question
Which one is a file, which one is a computer, which one is a group, and which one is a single command?

### Logic
1. From large to small: workflow, job, step.
2. A job runs on a runner.
3. What should survive the runner becomes an artifact.

### Code
The most important sentence of the whole subject: each job starts on an **empty** computer. Many mysteries end there.

## Delivery or deployment
easy | 3 | words
kind: choice
part: The words

After every change on main, the desk gets a tested package. The head of trading presses a button when it should go live. What is this?

```choices
+ Continuous delivery | Always ready, and a person decides about the moment
- Continuous deployment | Then it would go live without the button
- Only continuous integration | There is already a finished package that can be shipped
- No CI/CD at all, because a person is involved | The button is a decision, not a step that can be forgotten
```

### Question
What happens on its own, and what does a person do?

### Logic
1. Testing and packaging happen on their own: that is at least CI.
2. The package is ready to go live at any time: delivery.
3. The last step needs a person, so it is not deployment.

### Code
In trading, delivery with a button is normal, because nobody wants a new version in the middle of the market open.

## From the change to production
easy | 4 | pipeline
kind: order
part: The problem it solves

Bring the way of a change into a good order.

```steps
You push a commit
A fresh computer gets the code
The packages from the list are installed
The tests run
A package is built from exactly this code
The package goes to a test server
The same package goes to production
```

### Question
What has to be there before the tests can run? And what should be built only when they passed?

### Logic
1. Without the code there is nothing to install.
2. Without the packages, the tests cannot start.
3. Build once, and send **the same** package everywhere. If you build again for production, you ship something that nobody has tested.

### Code
The idea behind it: cheap checks first, expensive ones later, production last. Each step gives you a little more trust.

## Works on my computer
easy | 5 | fresh runner
kind: choice
part: The problem it solves

`pytest` passes on your laptop. In the workflow, the same commit fails with `ModuleNotFoundError: No module named 'numpy'`. What is the most likely reason?

```choices
+ numpy is on your laptop, but not in requirements.txt | The runner starts empty and gets only what the list names
- The runner has no internet | Then installing the other packages would have failed first
- GitHub does not support numpy | A runner can install whatever pip can
- The test is flaky, so start it again | The same thing would happen again, every time
```

### Question
What does your laptop have that a fresh computer does not?

### Logic
1. The runner has what the workflow installs, and nothing else.
2. The workflow installs what the list says.
3. So the list is not complete.

### Code
This is not an annoying failure but a good one. Your server would have had the same gap, only later and with real orders.

## Say hello
easy | 6 | first workflow
part: Reading a workflow file

Write your first workflow. It starts on every push. It has one job called `hello` on `ubuntu-latest`, and one step that runs `echo "Good morning, desk"`.

```ci tests
push to main: hello == success
push to fees: hello == success
push to main: log of hello has "Good morning, desk" == yes
push to main: jobs == hello
```

### Question
Which three things does every workflow need: what starts it, which jobs, and what else?

### Logic
1. `on:` says when.
2. `jobs:` holds the jobs. The name of the job stands two spaces deeper.
3. Every job needs `runs-on:` and `steps:`.
4. Each step is a list item, so it starts with a dash.

### Code
```ci
on: push

jobs:
  hello:
    runs-on: ubuntu-latest
    steps:
      - run: echo "Good morning, desk"
```
`name:` at the top is optional. Without it, GitHub shows the path of the file.

## The file that does not start
easy | 6 | yaml, indentation
kind: bug
part: Reading a workflow file

This workflow never runs. GitHub only says that the file is not valid. Click the line with the mistake, then repair it.

```ci buggy
on: push

jobs:
  test:
    runs-on: ubuntu-latest
    steps: #!bug
      uses: actions/checkout@v7
      run: pip install -r requirements.txt
```
```ci tests
push to main: test == success
push to main: test ran "pip install" == yes
```

### Question
What kind of thing is `steps`: one single thing, or a list?

### Logic
1. `steps` is a list, so each entry starts with a dash.
2. Here `uses` and `run` are keys of one single thing.
3. They are also two different steps, so there have to be two dashes.

### Code
```ci
on: push

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - run: pip install -r requirements.txt
```
The original message is "A mapping was not expected". Mapping is the YAML word for keys with values. Whenever you read it, a dash is missing.

## Several lines in one step
medium | 6 | yaml
part: Reading a workflow file

Write a workflow for every push with one job `report`. It has a single step with the name `Write the report`, which runs three commands on three lines: `mkdir out`, `echo "42 tests" > out/report.txt` and `cat out/report.txt`.

```ci tests
push to main: report == success
push to main: step "Write the report" of report == success
push to main: log of report has "42 tests" == yes
```

### Question
How do you write a text over several lines in YAML?

### Logic
1. A step may have a `name` and a `run`. Only the first of them has the dash.
2. `run: |` starts a text over several lines, each one two spaces deeper.

### Code
```ci
on: push

jobs:
  report:
    runs-on: ubuntu-latest
    steps:
      - name: Write the report
        run: |
          mkdir out
          echo "42 tests" > out/report.txt
          cat out/report.txt
```
Without the `|`, YAML would join the lines into a single one, and the shell would see one long, wrong command.
