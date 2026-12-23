---
title: From your laptop to the users
about: Read a Dockerfile, release in small steps, stop without losing work, go back in a minute
minutes: 30
---

"But it works on my machine." The most famous sentence of the trade has a reason: your machine has another Python, another package, another setting. And even if the service runs on the server, the next question comes at once: how do you exchange it for a new version while 300 people work with it? This module shows the way that a change takes in most companies today, and the decisions on it that you should be able to explain. You do not have to install anything. Reading, understanding and the logic behind it are enough here.

| Word | In plain words |
|---|---|
| image | a package with your program and everything it needs, down to Python itself |
| container | a running image, shut off from other programs on the same machine |
| layer | one step of an image. It is stored for itself and used again |
| pipeline | a program that tests, builds and releases every change by itself |
| canary | a new version that gets only a few of the requests at first |
| rollback | going back to the version before |

## The same everywhere

An **image** is a frozen file system: a small Linux, Python, your packages, your code. It runs the same on your laptop, on the test server and in production. The recipe for it is called `Dockerfile`. This is a complete one for a FastAPI service:

```text
FROM python:3.13-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY app/ app/
RUN useradd --no-create-home desk
USER desk
EXPOSE 8000
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
```

| Line | What it does |
|---|---|
| `FROM` | the image to begin with. `slim` is a small Linux with Python |
| `WORKDIR` | the folder for everything that follows |
| `COPY`, `RUN` | bring files in, run a command **while building** |
| `USER` | from here on without the rights of an administrator |
| `EXPOSE` | a note which port the program uses. It opens nothing by itself |
| `CMD` | what runs **when the container starts** |

Why is `requirements.txt` copied alone, before the code? Each line makes a **layer**, and layers are kept. If nothing has changed for a line, and for none of the lines before it, the stored layer is taken. Play it through:

```py run
STEPS = [("FROM python:3.13-slim", None, 0), ("COPY requirements.txt .", "requirements.txt", 1),
         ("RUN pip install", None, 90), ("COPY app/ app/", "app/", 1)]

def build(steps, changed):
    seconds, again = 0, False
    for name, uses, cost in steps:
        again = again or uses in changed
        seconds += cost if again else 0
        print("  build again" if again else "  take stored", "|", name)
    return seconds

print(build(STEPS, changed={"app/"}), "seconds")

bad = [STEPS[0], ("COPY . .", "app/", 1), ("RUN pip install", None, 90)]
print(build(bad, changed={"app/"}), "seconds")
```
```out
  take stored | FROM python:3.13-slim
  take stored | COPY requirements.txt .
  take stored | RUN pip install
  build again | COPY app/ app/
1 seconds
  take stored | FROM python:3.13-slim
  build again | COPY . .
  build again | RUN pip install
91 seconds
```

You change your code twenty times a day and the packages once a month. So **what changes rarely comes first**. In the second version every changed letter costs an installation.

Three mistakes that you will find in real Dockerfiles, and in generated ones:

- **A secret in the image.** `COPY .env .` or `ENV DB_PASSWORD=...` puts the password into a layer. Deleting it in a later line does not help, because the earlier layer is still there, and everybody who can load the image can read it. Settings come from outside when the container starts.
- **`FROM python:latest`.** Today this is one version, in half a year another. Name the version. For the packages too: `fastapi==0.136.1` and not `fastapi`.
- **No `.dockerignore`.** Without this list `COPY . .` also takes `.git`, `.env` and your test data along.

And one thing that surprises everybody once: a container forgets. What it writes into its own files is gone with it. Data belongs into the database or into a storage of its own.

## From a commit to the server

Nobody should copy files onto a server by hand. A **pipeline** does it, the same way each time:

```text
commit -> tests -> build the image -> try it on the test system -> release -> watch
             |            |
           red: stop    one image, with the number of the commit
```

- The image is built **once**. Exactly this one is tested and then released. If you build again for production, you release something that nobody has tested.
- Its name contains the commit, such as `desk-api:4f2a91c`. So you always know which code is running, and you can go back to a certain one. `latest` tells you nothing.
- The difference between test and production lies only in the settings from outside.
- If the tables change, the migration runs as a step of its own before the new version. The old code has to be able to live with it.

## Release in small steps

The tests are green, and still a new version can fail with real users. So you do not switch everybody over at once.

| Way | How | Good | Price |
|---|---|---|---|
| rolling | the servers get the new version one after the other | needs no additional machines | old and new run side by side for some minutes |
| blue and green | the new version stands complete beside the old one, then one switch | going back is the same switch | twice the machines for a while |
| canary | 5 % of the requests go to the new one, then 25 %, then all | a mistake hits only few | you need good numbers to compare |

The canary is the most careful one, and it is only worth something if somebody compares. A program can do that:

```py run
def verdict(old, new, at_least=500):
    """old and new are pairs: requests, failures."""
    if new[0] < at_least:
        return "wait"
    old_share, new_share = old[1] / old[0], new[1] / new[0]
    return "go back" if new_share > 2 * old_share + 0.002 else "go on"

print(verdict(old=(9500, 19), new=(100, 1)))
print(verdict(old=(9500, 19), new=(500, 2)))
print(verdict(old=(9500, 19), new=(500, 9)))
```
```out
wait
go on
go back
```

- With 100 requests nothing can be said. One failure is 1 %, and it may be chance.
- The comparison is with the **old version at the same time**, not with yesterday. If the database is slow today, both get worse, and the new version is not to blame.

Do not only look at errors. A version that answers everything at once with an empty list has an excellent error share. Compare something from the business as well, such as orders per minute.

**Release is not the same as switching on.** With a **feature flag** the new code is already on all servers, but asleep. A setting decides who sees it:

```py run
import hashlib

def is_on(flag, user_id, percent):
    number = int(hashlib.sha256(f"{flag}:{user_id}".encode()).hexdigest(), 16) % 100
    return number < percent

print([user for user in range(1, 31) if is_on("new-ticket", user, 10)])
print([user for user in range(1, 31) if is_on("new-ticket", user, 30)])
print(sum(is_on("new-ticket", user, 10) for user in range(100_000)))
```
```out
[10, 21, 22, 28, 30]
[3, 4, 5, 6, 10, 13, 14, 21, 22, 26, 27, 28, 30]
9958
```

- The hash makes a number from 0 to 99 out of flag and user, and always the same one. So Ben does not see the new page now and the old one after the next click.
- Whoever was in at 10 % is still in at 30 %.
- Switching off takes a second, without a release. Remove the flag from the code when everybody has the new version. Old flags are a dark corner in which bugs live.

## Stop without losing anything

With each release servers are stopped. If you just pull the plug, all requests that are being worked on are cut off. The platform gives you a chance: it first sends the signal **SIGTERM**, which means "please finish". Some time later, often 30 seconds, comes **SIGKILL**, and that one does not ask.

What a good service does in between:

1. Say "not ready", so that the load balancer sends nothing new.
2. Wait a few seconds, because the load balancer notices it only with the next check.
3. Finish the requests that are running.
4. Put jobs back that have only just begun, so that another worker takes them.
5. Close the connections and end.

```py run
class Server:
    def __init__(self):
        self.ready, self.running = True, {}

    def start(self, name, seconds):
        if not self.ready:
            return "503"
        self.running[name] = seconds
        return "started"

    def stop(self, patience):
        self.ready = False
        finished = [name for name, seconds in self.running.items() if seconds <= patience]
        cut = [name for name, seconds in self.running.items() if seconds > patience]
        return finished, cut

server = Server()
print(server.start("order 7", 0.2), server.start("big report", 90))
print(server.stop(patience=30))
print(server.start("order 8", 0.2))
```
```out
started started
(['order 7'], ['big report'])
503
```

The report takes 90 seconds and will always be cut off, with every release. So long work does not belong into a request. It belongs into a job that can be begun again.

With uvicorn you get most of this for free: after SIGTERM it takes no new connections, waits for the running requests, and then the part after `yield` in the lifespan runs. But only if the signal arrives. Look at `CMD` again: with the square brackets the program gets it directly. Written as `CMD uvicorn app.main:app` a shell stands in between, and it does not always hand the signal on. Then every stop takes 30 seconds and ends with SIGKILL.

## Back in one minute

Something will go wrong, so practise the way back before you need it:

- **Back first, search later.** If the numbers get bad after a release, start the old image again. Nobody has to know the reason for that. You look for it afterwards, in peace.
- **The database must fit the old code.** This works if each migration only adds. If the new version has dropped a column, the way back is closed.
- **Small releases.** If a release has three changes, you know quickly which one it was. With three hundred you search all night.

**In an interview**: "How do you bring a change to production without a pause?" Name the way: tests, one image, a migration that also fits the old code, a canary with a comparison, clean stopping, and the old image ready. If you then add "and I have tried the way back", you have said more than most.

# Practice

## Which layers are built again
easy | 8 | layers
part: The same everywhere

Write `rebuilt(steps, changed)`. Each step is a pair: its text and the file or folder it uses (or `None`). `changed` is a set of files. Return the texts of all steps that have to run again: the first one that uses something changed, and all after it.

```py starter
def rebuilt(steps, changed):
    return [text for text, uses in steps if uses in changed]
```

```py tests
S = [("FROM python", None), ("COPY requirements.txt", "requirements.txt"), ("RUN pip install", None), ("COPY app", "app"), ("USER desk", None)]
rebuilt(S, {"app"}) == ["COPY app", "USER desk"]
rebuilt(S, {"requirements.txt"}) == ["COPY requirements.txt", "RUN pip install", "COPY app", "USER desk"]
rebuilt(S, {"requirements.txt", "app"}) == ["COPY requirements.txt", "RUN pip install", "COPY app", "USER desk"]
rebuilt(S, {"README.md"}) == []
rebuilt(S, set()) == []
```

### Question
Why does `RUN pip install` have to run again, although it uses no file itself?

### Logic
1. Each layer stands on the ones below it.
2. Look for the first step whose file is in `changed`.
3. Return the texts from there to the end, or an empty list.

### Code
```py
def rebuilt(steps, changed):
    for n, (text, uses) in enumerate(steps):
        if uses in changed:
            return [text for text, _ in steps[n:]]
    return []
```

A build that takes 3 seconds and not 90 changes how people work: they release small things more often.

## What is wrong with this image
medium | 6 | Dockerfile, secrets
kind: choice
part: The same everywhere

An AI has written this file. The container starts and works. Which criticism is right? Pick every one.

```text
FROM python:latest
COPY . /app
WORKDIR /app
ENV DB_PASSWORD=summer-2026
RUN pip install -r requirements.txt
RUN rm .env
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0"]
```

```choices
+ The password is in the image | `ENV` stores it. Everybody who can load the image can read it.
+ `.env` is still there in spite of `rm` | It lies in the layer of `COPY`. The later line only hides it.
+ Every change of the code installs all packages again | `COPY . /app` comes before `pip install`.
+ The program runs with administrator rights | There is no `USER`. A hole in the service is then a hole with all rights in the container.
- `CMD` must not have square brackets | It should have them. This way the program gets the stop signal directly.
- `--host 0.0.0.0` is a security hole | Without it nobody outside the container could reach the service. What is open to the world is decided further outside.
```

### Question
Go line by line: what is stored in this layer, and who can read it?

### Logic
1. `latest` is another version tomorrow.
2. Everything that was copied once stays in its layer.
3. The order decides what is built again.
4. What is missing? `USER` and a `.dockerignore`.

### Code
A password that was in an image counts as known. Changing the file is not enough, the password itself has to be changed.

## One image for all
medium | 4 | pipeline
kind: choice
part: From a commit to the server

A team builds an image for the test system, tries it for two days, and then builds a new image from the same commit for production. It fails there with an error that nobody has seen before. What is the most likely reason?

```choices
+ A package has got a new version in between | `fastapi` without a number means "the newest". So the second image was never tested.
- The commit was a different one | It says it was the same.
- Production has more users than the test system | That may cause slowness, but no unknown error right after the start.
- Two images of one commit cannot exist side by side | They can. That is exactly the problem here.
```

### Question
What can be different, although the code is the same?

### Logic
1. Building means loading things from outside.
2. Two days later the outside has changed.
3. Only the very same image is certain to be the same.

### Code
Two rules prevent it: build once, and write down exact versions. The second one helps even if somebody has to build again one day.

## The way of a change
easy | 5 | pipeline
kind: order
part: From a commit to the server

A change adds a column and code that uses it. Put the steps in the right order.

```steps
Run the tests for the commit
Build one image with the number of the commit
Start this image on the test system and try it
Run the migration that adds the column
Give the new image a small part of the requests
Compare with the old version, then switch over the rest
```

### Question
What does the new code need before it gets its first request?

### Logic
1. Tests are the cheapest check, so they come first.
2. What is tested must be the same image that goes live.
3. The column has to be there before the code that uses it.
4. The old code still runs during the migration, and must not notice the new column.

### Code
When a column is removed, the order is the other way round: first the code that no longer needs it, everywhere, and the migration last.

## Go on or go back
medium | 9 | canary
part: Release in small steps

Write `verdict(old, new)`. Both are dictionaries with `requests`, `errors` and `p99` (in ms).

1. Fewer than 1,000 requests for the new version: `"wait"`
2. The error share of the new one is more than 1 percentage point above the old one: `"go back"`
3. The `p99` of the new one is more than 1.5 times the old one: `"go back"`
4. Otherwise `"go on"`

But if the new one has at least 50 errors and more than half of its requests failed, do not wait for 1,000: `"go back"`.

```py starter
def verdict(old, new):
    return "go on"
```

```py tests
def v(requests, errors, p99=100): return verdict({"requests": 90_000, "errors": 900, "p99": 100}, {"requests": requests, "errors": errors, "p99": p99})
v(1000, 10) == "go on"
v(999, 20) == "wait"
(v(1000, 20), v(1000, 21)) == ("go on", "go back")
(v(5000, 50, 150), v(5000, 50, 151)) == ("go on", "go back")
(v(60, 50), v(60, 49), v(200, 100), v(200, 101)) == ("go back", "wait", "wait", "go back")
v(0, 0) == "wait"
```

### Question
In which order do you have to ask, so that a disaster is not overlooked while you wait?

### Logic
1. First the emergency: `errors >= 50` and `errors > requests / 2`.
2. Then too few requests: wait. This also keeps you from dividing by 0.
3. Then compare the shares, then the durations.

### Code
```py
def verdict(old, new):
    if new["errors"] >= 50 and new["errors"] > new["requests"] / 2:
        return "go back"
    if new["requests"] < 1000:
        return "wait"
    # with whole numbers, so that no rounding decides at the limit
    worse = new["errors"] * old["requests"] - old["errors"] * new["requests"]
    if worse * 100 > new["requests"] * old["requests"]:
        return "go back"
    if new["p99"] > 1.5 * old["p99"]:
        return "go back"
    return "go on"
```

`new_share - old_share > 0.01` is easier to read and good enough in practice. But exactly at the limit, 0.02 minus 0.01 can be a tiny bit more or less than 0.01 for a computer.

## The page that flickers
medium | 9 | feature flag, hash
kind: bug
part: Release in small steps

The new order form is switched on for 20 % of the users. They complain: sometimes it is there, sometimes the old one. Correct the marked line. It should use SHA-256 of the text `flag:user_id`, as a whole number, modulo 100.

```py given
import hashlib, random
```

```py buggy
def is_on(flag, user_id, percent):
    number = random.randrange(100)  #!bug
    return number < percent
```

```py tests
all(is_on("form", 7, 50) == is_on("form", 7, 50) for _ in range(50)) == True
[u for u in range(1, 21) if is_on("form", u, 20)] == [u for u in range(1, 21) if int(hashlib.sha256(f"form:{u}".encode()).hexdigest(), 16) % 100 < 20]
1800 < sum(is_on("form", u, 20) for u in range(10_000)) < 2200
all(is_on("form", u, 40) for u in range(500) if is_on("form", u, 20)) == True
[is_on("form", u, 50) for u in range(100)] != [is_on("chart", u, 50) for u in range(100)]
(any(is_on("form", u, 0) for u in range(1000)), all(is_on("form", u, 100) for u in range(1000))) == (False, True)
```

### Question
What must stay the same for a user with every click, and on every server?

### Logic
1. A new random number for each call means a new decision for each click.
2. The number has to follow from the user and the flag.
3. The `hash()` of Python is no help for texts: it gives other values in every process.

### Code
```py
def is_on(flag, user_id, percent):
    number = int(hashlib.sha256(f"{flag}:{user_id}".encode()).hexdigest(), 16) % 100
    return number < percent
```

The name of the flag is part of the text for a reason. Without it, always the same users would be the first to get every new thing, together with every new bug.

## Please finish
hard | 11 | shutdown
part: Stop without losing anything

Write the class `Worker`. It works on jobs until it is asked to stop.

- `run(jobs, clock)` takes one job after the other from the list `jobs` (from the front) and calls `job(clock)`. It ends when the list is empty or the worker is stopping, and returns the number of finished jobs.
- `stop()` may be called at any time, also from inside a job. The current job is finished, and no new one is started. Jobs that were not started stay in the list.
- If a job raises an exception, it goes back to the front of the list, and the exception goes on to the caller.

```py starter
class Worker:
    def run(self, jobs, clock):
        for job in jobs:
            job(clock)
        return len(jobs)
```

```py tests
log = []
def job(name, then=None):
    def work(clock): log.append(name); then and then(); clock["t"] += 1
    work.title = name
    return work
def names(jobs): return [j.title for j in jobs]
clock = {"t": 0}
w = Worker(); jobs = [job("a"), job("b"), job("c")]
(w.run(jobs, clock), names(jobs), clock["t"]) == (3, [], 3)
w = Worker(); jobs = [job("d"), job("e", w.stop), job("f")]
(w.run(jobs, clock), names(jobs), clock["t"]) == (2, ["f"], 5)
(w.run(jobs, clock), names(jobs)) == (0, ["f"])
log == ["a", "b", "c", "d", "e"]
def boom(): raise RuntimeError("broken")
def crash():
    w = Worker(); jobs = [job("g"), job("h", boom), job("i")]
    try: w.run(jobs, clock)
    except RuntimeError as e: return str(e), names(jobs)
    return "no error", names(jobs)
crash() == ("broken", ["h", "i"])
w = Worker(); stopped = w.stop(); jobs = [job("j")]
(w.run(jobs, clock), names(jobs)) == (0, ["j"])
```

### Question
At which single place does the worker have to look whether it should stop?

### Logic
1. A flag `self.stopping`, `False` at the beginning. `stop()` sets it.
2. `while jobs and not self.stopping`: take the first job with `jobs.pop(0)`.
3. Run it in a `try`. After an exception, `jobs.insert(0, job)` and `raise`.
4. Count the finished ones.

### Code
```py
class Worker:
    def __init__(self):
        self.stopping = False

    def stop(self):
        self.stopping = True

    def run(self, jobs, clock):
        finished = 0
        while jobs and not self.stopping:
            job = jobs.pop(0)
            try:
                job(clock)
            except Exception:
                jobs.insert(0, job)
                raise
            finished += 1
        return finished
```

In a real worker one line connects it with the platform: `signal.signal(signal.SIGTERM, lambda *_: worker.stop())`. The list is a table in the database there, so nothing is lost even if SIGKILL comes.

## Always thirty seconds
medium | 4 | SIGTERM
kind: choice
part: Stop without losing anything

Each time the service is stopped, exactly 30 seconds pass, and then some requests end with an error. What is the most likely cause?

```choices
+ The program never gets SIGTERM, and SIGKILL ends it after 30 seconds | For example because `CMD` is written without brackets, and a shell stands in between.
- There is always a request that takes 30 seconds | Then the time would be different each time.
- The database needs 30 seconds to say goodbye | Closing a connection takes thousandths of a second.
- The load balancer waits 30 seconds before it starts | It has nothing to do with the end of the program.
```

### Question
Who waits for exactly the same time, no matter what is going on?

### Logic
1. A time that is always the same looks like a limit and not like work.
2. The platform waits this long between the friendly signal and the hard one.
3. So the friendly one had no effect.

### Code
Test it once by hand: stop the container and look at the clock. A service without requests should be gone in a second or two.

## Three in the afternoon
easy | 4 | rollback
kind: choice
part: Back in one minute

Ten minutes after a release 8 % of all orders fail. Before it was 0.1 %. You have an idea what it might be, and the repair would take about 20 minutes. What do you do?

```choices
+ Start the old version again, then look for the reason | One minute, and orders work again. The search has time afterwards.
- Repair it quickly and release it again | Twenty minutes with 8 % failures, if the idea is right. If not, longer.
- Wait and see whether it calms down | A number that jumps with the release does not calm down by itself.
- Restart all servers with the new version | The same code will do the same thing.
```

### Question
Which way ends the damage soonest, even if you are wrong about the cause?

### Logic
1. The change is ten minutes old, so it is the first suspect.
2. The old version is known to work.
3. To go back you do not have to understand anything.

### Code
A company in which going back is embarrassing has long failures. It should be as normal as pressing "undo".

## The way back is closed
medium | 5 | rollback, migration
kind: match
part: Back in one minute
labels: old code still works | old code fails

The new version is running, and its migration has been applied. Now you start the **old** version again. What happens after each migration?

```pairs
A new column `note` that may be empty => old code still works | It does not know the column and does not ask for it.
The column `price` was renamed to `limit_price` => old code fails | It asks for `price` and gets an error with the first query.
A new table `alerts` => old code still works | It never touches it.
A new column `venue`, `NOT NULL` without a default => old code fails | Reading works, but each `INSERT` of the old code leaves it empty and is refused.
A new index on `orders(symbol)` => old code still works | Queries get faster, the results are the same.
The unused column `fax` was dropped, and the old code has `SELECT fax` in one report => old code fails | "Unused" was only true for the new code.
```

### Question
Which statements does the old code send, and do they still fit?

### Logic
1. Added and optional: the old code does not notice it.
2. Renamed, removed or newly required: some statement does not fit any more.

### Code
So the last cleaning step comes days later, when nobody wants to go back any more.
