---
title: Leaks in features
about: How the answer slips into the training data, and how to find out before the market does
minutes: 45
---
A **leak** is information in the training data that the model will not have when it counts. The model does not cheat on purpose. It uses whatever predicts best, and nothing predicts better than the answer itself. So a leak always shows up as good news.

## Scaling with the whole history

Many models want their inputs scaled: subtract the mean, divide by the standard deviation. Both numbers are computed from data. From **which** data?

```py run
import numpy as np

rng = np.random.default_rng(4)
size = np.r_[np.full(500, 0.01), np.full(500, 0.04)]                 # two quiet years, then two wild ones
returns = rng.normal(0, size)

all_years = (returns - returns.mean()) / returns.std()
first_part = (returns - returns[:500].mean()) / returns[:500].std()
print("largest move in the quiet years, scaled with all years:     ", np.abs(all_years[:500]).max().round(2))
print("largest move in the quiet years, scaled with those years:   ", np.abs(first_part[:500]).max().round(2))
```
```out
largest move in the quiet years, scaled with all years:      1.04
largest move in the quiet years, scaled with those years:    3.13
```

Scaled with all years, the first two look strangely calm. The model can read from this that something wild is still to come.

The rule covers everything you **compute from data**: means, deviations, limits for outliers, lists of categories, values to fill gaps. Compute them on the training part only, then apply them to the test part.

## Labels that overlap

Say the label of a day is the return of the next 5 days. Train on the days before day 20, test from day 20 on. Which training labels already contain the test time?

```py run
horizon, first_test = 5, 20
test_label = set(range(first_test + 1, first_test + horizon + 1))
for day in (14, 15, 16, 19):
    label = range(day + 1, day + horizon + 1)
    print(f"day {day}: label uses days {label[0]} to {label[-1]}, {len(test_label & set(label))} of them also in the first test label")
```
```out
day 14: label uses days 15 to 19, 0 of them also in the first test label
day 15: label uses days 16 to 20, 0 of them also in the first test label
day 16: label uses days 17 to 21, 1 of them also in the first test label
day 19: label uses days 20 to 24, 4 of them also in the first test label
```

Day 19 shares four of its five days with day 20. The model has practically seen the answer. So throw away the last training days whose label reaches into the test time. This is called **purging**.

If you also train on data that comes **after** the test time, leave a gap there too, because features look backwards. This gap is called an **embargo**.

## Never shuffle time

The usual advice for machine learning is to shuffle the rows and cut off a fifth for testing. With time series this is the biggest leak of all. Here both the label and the features are pure chance, so nothing can be predicted:

```py run
import numpy as np

def experiment(seed, n=2000, horizon=20):
    rng = np.random.default_rng(seed)
    steps = rng.normal(size=n + horizon)
    label = np.array([steps[i + 1:i + 1 + horizon].sum() for i in range(n)])      # return of the next 20 days
    feature = np.cumsum(rng.normal(size=(n, 3)), axis=0)                          # slow, and useless

    def score(train, test):                                                       # copy the label of the most similar day
        nearest = [train[np.argmin(((feature[train] - feature[i]) ** 2).sum(axis=1))] for i in test]
        return np.corrcoef(label[nearest], label[test])[0, 1]

    mixed = rng.permutation(n)
    return score(mixed[:1600], mixed[1600:]), score(np.arange(1600), np.arange(1600, n))

shuffled, in_order = np.mean([experiment(seed) for seed in range(6)], axis=0)
print("rows shuffled:   ", round(shuffled, 2))
print("train, then test:", round(in_order, 2))
```
```out
rows shuffled:    0.69
train, then test: -0.04
```

A correlation of about 0.7 from nothing. The slow features do not say anything about the return. They say **which day it is**, and the neighbour of that day sits in the training set with almost the same label.

## Filled from behind

```py run
import pandas as pd

rating = pd.Series([None, None, "A", None, "C"], index=pd.bdate_range("2026-01-05", periods=5))
print(pd.DataFrame({"raw": rating, "bfill": rating.bfill(), "ffill": rating.ffill()}))
```
```out
            raw bfill ffill
2026-01-05  NaN     A   NaN
2026-01-06  NaN     A   NaN
2026-01-07    A     A     A
2026-01-08  NaN     C     A
2026-01-09    C     C     C
```

`bfill` puts Wednesday's rating on Monday. Only `ffill` is honest: it repeats what was known, and leaves the first days empty. The same trap hides in centred windows (`center=True`), in smooth curves through all points, and in `interpolate`, which uses the next value to fill a gap.

## The answer inside the question

Some columns contain the outcome in disguise:

- The average result per symbol, computed over **all** rows. The row you want to predict is part of its own average.
- A column that is only filled in afterwards, such as the reason for a delisting, or the final status of an order.
- The sum of the day, used for a decision in the morning.
- A running number or an id. It tells the model the date, and with it everything about that year.

Go through your columns and ask for each one: at the moment of the decision, who writes this value, and is it already there?

## Choosing is training too

Two thousand columns of noise, and a label of noise. Pick the ten columns that fit best, then test:

```py run
import numpy as np

def experiment(seed):
    rng = np.random.default_rng(seed)
    X, y = rng.normal(size=(200, 2000)), rng.normal(size=200)
    test = np.arange(150, 200)
    scores = []
    for rows in (np.arange(200), np.arange(150)):                # choose with all rows, or with the training rows
        fit = X[rows].T @ y[rows] / len(rows)
        best = np.argsort(-np.abs(fit))[:10]
        guess = X[:, best] @ np.sign(fit[best])
        scores.append(np.corrcoef(guess[test], y[test])[0, 1])
    return scores

with_all, with_training = np.mean([experiment(seed) for seed in range(6)], axis=0)
print("columns chosen on all rows:     ", round(with_all, 2))
print("columns chosen on training rows:", round(with_training, 2))
```
```out
columns chosen on all rows:      0.61
columns chosen on training rows: -0.02
```

No model was trained here at all, and still the first test looks wonderful. **Every** choice that looks at the label belongs inside the training part: which columns, which threshold, which model.

## Tests that find a leak

| Do this | What a leak does |
|---|---|
| shuffle the labels, then run everything again | the score stays good. It should drop to chance |
| delay all features by one more step | the score collapses. A real signal only gets a little weaker |
| look at the most important column | one column far ahead of the others is a suspect |
| leave a larger gap between training and test | the score drops much more than expected |
| compare with what is possible | for daily returns, explaining 1 percent of the variation is already a lot |

> Many interviewers give you a result that is too good, for example "65 percent hit rate on daily returns", and ask what you do next. The answer they want is not "trade it". It is a list of places where the future could have come in, in the order in which you would check them.

# Practice

## Scaled with tomorrow
easy | 6 | scaling, train and test, debugging
kind: bug

The function scales the training data and the test data so that a model can use them. Click the line that lets the future into the training data, then fix it.

```py buggy
import numpy as np

def scale(train, test):
    both = np.concatenate([train, test])  #!bug
    mean, deviation = both.mean(axis=0), both.std(axis=0)
    return (train - mean) / deviation, (test - mean) / deviation
```
```py tests
import numpy as np
train = np.array([[1.0, 10.0], [3.0, 30.0]]);
test = np.array([[5.0, 20.0], [2.0, 60.0]]);
scale(train, test)[0].tolist() == [[-1, -1], [1, 1]]
scale(train, test)[1].tolist() == [[3, 0], [0, 4]]  # measured with the numbers of the training part
scale(train, test)[0].tolist() == scale(train, test * 100)[0].tolist()  # another future must not change the past
```

### Question
If the test data were different, would the scaled training data change? Should they?

### Logic
The mean and the deviation are computed from both parts together. So the training rows carry information about what comes later: for example whether prices will be much higher.

Compute both numbers from the training part. Then use the **same** numbers for the test part. The scaled test data will not have a mean of exactly 0, and that is right. It tells the model that something has changed.

### Code
```py
import numpy as np

def scale(train, test):
    mean, deviation = train.mean(axis=0), train.std(axis=0)
    return (train - mean) / deviation, (test - mean) / deviation
```
The second common mistake is to scale the test part with its own mean and deviation. In live trading you have one new row, and one row has no deviation.

## Cut the time into folds
medium | 10 | walk-forward, purging

Write `folds(n, train, test, gap)` for `n` rows in time order. Each fold trains on `train` rows, leaves out `gap` rows, and tests on the next `test` rows. The next fold starts `test` rows later. Return the folds as `(train_start, train_end, test_start, test_end)`, where the ends are not included. A fold whose test part does not fit completely is left out.

```py starter
def folds(n, train, test, gap):
    return [(0, train, train, n)]
```
```py tests
folds(10, 4, 2, 1) == [(0, 4, 5, 7), (2, 6, 7, 9)]
folds(10, 4, 3, 0) == [(0, 4, 4, 7), (3, 7, 7, 10)]
folds(6, 4, 2, 1) == []
folds(1000, 500, 100, 20)[-1] == (300, 800, 820, 920)
folds(7, 4, 2, 1) == [(0, 4, 5, 7)]  # fits exactly
```
```cpp given
#include <array>
#include <vector>

using Folds = std::vector<std::array<int, 4>>;      // train start, train end, test start, test end
```
```cpp starter
Folds folds(int n, int train, int test, int gap) {
    return {{0, train, train, n}};
}
```
```cpp tests
folds(10, 4, 2, 1) == Folds({{0, 4, 5, 7}, {2, 6, 7, 9}})
folds(10, 4, 3, 0) == Folds({{0, 4, 4, 7}, {3, 7, 7, 10}})
folds(6, 4, 2, 1).empty()
folds(1000, 500, 100, 20).back() == std::array<int, 4>{300, 800, 820, 920}
folds(7, 4, 2, 1) == Folds({{0, 4, 5, 7}})  // fits exactly
```

### Question
Ten rows, train on 4, gap of 1, test on 2. The first fold trains on 0 to 3, skips 4, and tests on 5 and 6. The second one is two rows later. The third would test on 9 and 10, but row 10 does not exist.

### Logic
1. Start with the first training row at 0.
2. From this row you can compute everything else: the end of the training part, the start of the test part (plus the gap), and its end.
3. If the end of the test part is beyond `n`, stop.
4. Otherwise store the fold and move the start by `test` rows. So the test parts follow each other without holes and without overlap.

### Code
```py
def folds(n, train, test, gap):
    out, start = [], 0
    while start + train + gap + test <= n:
        first = start + train + gap
        out.append((start, start + train, first, first + test))
        start += test
    return out
```
```cpp
Folds folds(int n, int train, int test, int gap) {
    Folds out;
    for (int start = 0; start + train + gap + test <= n; start += test) {
        const int first = start + train + gap;
        out.push_back({start, start + train, first, first + test});
    }
    return out;
}
```
The gap must be at least as long as the label looks ahead, minus one. For a label over 5 days, use at least 4.

## Learn, then look
medium | 9 | walk-forward, scaling
kind: order

These lines run a model through time and return one score per fold. `scaler(rows)` learns the scaling and returns a function that applies it. `fit(rows, labels)` returns a function that predicts. Tap the lines in the right order. Two of them do not belong, because they leak.

```py extra
        scale = scaler(X)
        model = fit(scale(X), y)
```
```py tests
import numpy as np
X = np.arange(12.0).reshape(-1, 1); y = 2 * X[:, 0] + 1;
seen = [];
def scaler(rows):
    seen.append(("scale", len(rows), float(rows.max())))
    m, s = rows.mean(axis=0), rows.std(axis=0)
    return lambda r: (r - m) / s
def fit(rows, labels):
    seen.append(("fit", len(rows)))
    k, c = np.polyfit(rows[:, 0], labels, 1)
    return lambda r: k * r[:, 0] + c
F = [(slice(0, 6), slice(6, 8)), (slice(2, 8), slice(8, 10))];
[round(s, 9) for s in walk_forward(X, y, F, scaler, fit)] == [0, 0]  # a straight line, so no error
seen == [("scale", 6, 5.0), ("fit", 6), ("scale", 6, 7.0), ("fit", 6)]  # only training rows were used to learn
```

### Question
In each fold, there are two things to learn: the scaling and the model. Which rows may they see? And in which order do you need the results?

### Logic
1. Prepare an empty list, then go through the folds.
2. Learn the scaling from the training rows.
3. Train the model on the scaled training rows and their labels.
4. Scale the test rows with the scaling **you already have**, and predict.
5. Compare the prediction with the truth, and store the error.
6. After the loop return all errors.

The two wrong lines learn from all of `X`, the test rows included.

### Code
```py
def walk_forward(X, y, folds, scaler, fit):
    errors = []
    for train, test in folds:
        scale = scaler(X[train])
        model = fit(scale(X[train]), y[train])
        guess = model(scale(X[test]))
        errors.append(abs(guess - y[test]).mean())
    return errors
```
In scikit-learn, put the scaler and the model into one `Pipeline`, and use `TimeSeriesSplit` with its `gap`. Then the library keeps this order for you.

## The high that has not happened yet
medium | 9 | window functions, look-ahead, debugging
kind: bug
lang: tsql
tables: prices

For each bar this query should say how far the close is below the highest high **so far**, in percent. The numbers are used as a feature. Click the line that looks into the future, then fix the query.

```tsql buggy
WITH bars AS (
    SELECT symbol, trade_date, close_px,
           MAX(high_px) OVER (PARTITION BY symbol) AS top_px  --!bug
    FROM dbo.prices
)
SELECT symbol, trade_date, close_px,
       CAST(100.0 * (close_px / top_px - 1) AS DECIMAL(6,2)) AS below_top
FROM bars
ORDER BY symbol, trade_date;
```

### Question
Look at the first bar of a symbol. Its highest high so far is its own high. Is that what the query uses?

### Logic
Without `ORDER BY`, the window is the whole partition: all days of the symbol, the later ones included. So on the first day the query already knows the top of the whole period. A model learns quickly that "far below the top" means "will rise".

Add `ORDER BY trade_date` and a frame that ends at the current row.

### Code
```tsql
WITH bars AS (
    SELECT symbol, trade_date, close_px,
           MAX(high_px) OVER (PARTITION BY symbol ORDER BY trade_date
                              ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS top_px
    FROM dbo.prices
)
SELECT symbol, trade_date, close_px,
       CAST(100.0 * (close_px / top_px - 1) AS DECIMAL(6,2)) AS below_top
FROM bars
ORDER BY symbol, trade_date;
```
Search your feature queries for `OVER (PARTITION BY ...)` without an `ORDER BY`. For a table of features each of them is a suspect.

## Which rows may you learn from
hard | 16 | purging, embargo, intervals

Each row has a label that uses the days `start` to `end`, both included. The rows are sorted by `start`. Some rows are test rows, in one or in several blocks. Write `clean_rows(starts, ends, test, embargo)`, which returns the row numbers you may train on: rows that are not test rows and whose label shares no day with the time from the start of a test label to its end **plus** `embargo` days.

```py starter
def clean_rows(starts, ends, test, embargo):
    test = set(test)
    return [i for i in range(len(starts)) if i not in test]
```
```py tests
s = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]; e = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
clean_rows(s, e, [4, 5], 0) == [0, 1, 8, 9]  # the test labels cover the days 4 to 7
clean_rows(s, e, [4, 5], 1) == [0, 1, 9]
clean_rows(s, e, [0, 9], 0) == [3, 4, 5, 6]  # two blocks
clean_rows(s, e, [], 5) == [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]
clean_rows([0, 1, 2], [0, 9, 2], [2], 0) == [0]  # a long label in front of the test row
big = 20000
within(1.5, lambda: clean_rows(list(range(big)), [x + 5 for x in range(big)], list(range(0, big, 40)), 3))
```
```cpp starter
#include <vector>

std::vector<int> clean_rows(const std::vector<int>& starts, const std::vector<int>& ends, const std::vector<int>& test, int embargo) {
    std::vector<int> out;
    for (int i = 0; i < static_cast<int>(starts.size()); ++i) out.push_back(i);
    return out;
}
```
```cpp tests
const std::vector<int> s{0, 1, 2, 3, 4, 5, 6, 7, 8, 9}, e{2, 3, 4, 5, 6, 7, 8, 9, 10, 11};
clean_rows(s, e, {4, 5}, 0) == {0, 1, 8, 9}  // the test labels cover the days 4 to 7
clean_rows(s, e, {4, 5}, 1) == {0, 1, 9}
clean_rows(s, e, {0, 9}, 0) == {3, 4, 5, 6}  // two blocks
clean_rows(s, e, {}, 5).size() == 10
clean_rows({0, 1, 2}, {0, 9, 2}, {2}, 0) == {0}  // a long label in front of the test row
std::vector<int> bs, be, bt;
for (int i = 0; i < 100000; ++i) { bs.push_back(i); be.push_back(i + 5); if (i % 40 == 0) bt.push_back(i); }
within(400, [&] { clean_rows(bs, be, bt, 3); })
```

### Question
Rows 4 and 5 are the test. Their labels use the days 4 to 7. Row 2 uses the days 2 to 4 and shares day 4, so it must go. Row 1 ends on day 3 and may stay. Row 8 starts on day 8 and may stay, unless there is an embargo of one day.

### Logic
1. Every test label is an interval. Add the embargo to its end.
2. Merge these intervals where they touch or overlap. Now you have a short sorted list of forbidden times.
3. A training row is allowed if its own interval meets none of them.
4. Only one candidate has to be checked: the last forbidden interval that starts at or before the **end** of the row. If that one ends before the row starts, the row is clean, because all earlier ones end even sooner.
5. Find this candidate with a binary search.

### Code
```py
from bisect import bisect_right

def clean_rows(starts, ends, test, embargo):
    blocks = []
    for start, end in sorted((starts[i], ends[i] + embargo) for i in test):
        if blocks and start <= blocks[-1][1]:
            blocks[-1][1] = max(blocks[-1][1], end)
        else:
            blocks.append([start, end])
    begins, taken, out = [b[0] for b in blocks], set(test), []
    for i, (start, end) in enumerate(zip(starts, ends)):
        k = bisect_right(begins, end) - 1
        if i not in taken and (k < 0 or blocks[k][1] < start):
            out.append(i)
    return out
```
```cpp
#include <algorithm>
#include <utility>
#include <vector>

std::vector<int> clean_rows(const std::vector<int>& starts, const std::vector<int>& ends, const std::vector<int>& test, int embargo) {
    std::vector<std::pair<int, int>> raw, blocks;
    std::vector<bool> is_test(starts.size(), false);
    for (int i : test) {
        raw.emplace_back(starts[i], ends[i] + embargo);
        is_test[i] = true;
    }
    std::sort(raw.begin(), raw.end());
    for (const auto& r : raw) {
        if (!blocks.empty() && r.first <= blocks.back().second) blocks.back().second = std::max(blocks.back().second, r.second);
        else blocks.push_back(r);
    }
    std::vector<int> out;
    for (std::size_t i = 0; i < starts.size(); ++i) {
        const auto after = std::upper_bound(blocks.begin(), blocks.end(), ends[i], [](int day, const auto& b) { return day < b.first; });
        const bool clean = after == blocks.begin() || std::prev(after)->second < starts[i];
        if (clean && !is_test[i]) out.push_back(static_cast<int>(i));
    }
    return out;
}
```
Comparing every row with every test row is also right, and for a few thousand rows it is fast enough. Write that version first, and use it to check the fast one with random inputs.
