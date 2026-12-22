---
title: pandas tables
about: Filter, group, join and reshape, and notice when a join invents rows
minutes: 45
---
pandas is where research happens. A `DataFrame` is a table with named columns and a label for each row, called the index. If you know SQL, you know most of the ideas already. If you do not, you are learning both at once.

## Make one and look at it

```py run
import pandas as pd

fills = pd.DataFrame({
    "symbol": ["AAPL", "MSFT", "AAPL", "XOM"],
    "side": ["B", "B", "S", "B"],
    "qty": [100, 50, 40, 200],
    "price": [190.0, 412.0, 191.0, 105.5],
})
print(fills.shape)
print(fills.dtypes)
print(fills.head(2))
```
```out
(4, 4)
symbol        str
side          str
qty         int64
price     float64
dtype: object
  symbol side  qty  price
0   AAPL    B  100  190.0
1   MSFT    B   50  412.0
```

Look at `shape`, `dtypes` and `head` every time you load something. A price column that says `str` or `object` means that some row did not parse.

## Pick rows and columns

```py run
import pandas as pd

fills = pd.DataFrame({
    "symbol": ["AAPL", "MSFT", "AAPL", "XOM"],
    "side": ["B", "B", "S", "B"],
    "qty": [100, 50, 40, 200],
    "price": [190.0, 412.0, 191.0, 105.5],
})
big = fills[(fills["qty"] >= 50) & (fills["side"] == "B")]
print(big)
print(fills.loc[0, "price"], fills.iloc[-1]["symbol"])
print(fills.loc[fills["symbol"] == "AAPL", ["side", "qty"]])
```
```out
  symbol side  qty  price
0   AAPL    B  100  190.0
1   MSFT    B   50  412.0
3    XOM    B  200  105.5
190.0 XOM
  side  qty
0    B  100
2    S   40
```

- `df["qty"]` is one column, a `Series`.
- `df[condition]` keeps rows where the condition is true.
- `loc` works with **labels**, `iloc` with **positions**. After filtering, labels keep their old values, so `big.loc[2]` fails while `big.iloc[2]` works.

## New columns

Work on whole columns and forget about rows. A loop with `iterrows` is hundreds of times slower.

```py run
import numpy as np
import pandas as pd

fills = pd.DataFrame({"side": ["B", "S"], "qty": [100, 40], "price": [190.0, 191.0]})
fills["signed"] = np.where(fills["side"] == "B", fills["qty"], -fills["qty"])
fills["cash"] = -fills["signed"] * fills["price"]
print(fills)
```
```out
  side  qty  price  signed     cash
0    B  100  190.0     100 -19000.0
1    S   40  191.0     -40   7640.0
```

## pandas matches labels, not positions

This is the biggest surprise for newcomers. When two columns are combined, pandas lines up equal **labels**, whatever their order.

```py run
import pandas as pd

qty = pd.Series({"AAPL": 100, "MSFT": 50, "XOM": 10})
price = pd.Series({"XOM": 105.5, "AAPL": 190.0, "NVDA": 180.0})
print(qty * price)
```
```out
AAPL    19000.0
MSFT        NaN
NVDA        NaN
XOM      1055.0
dtype: float64
```

XOM and AAPL met the right partner even though the order differs. MSFT has no price and NVDA no quantity, so both become `NaN`. Alignment saves you from many mistakes, and it creates missing values when labels do not match. Two tables with different row numbers quietly give a column full of `NaN`.

## Group, then summarise

```py run
import pandas as pd

fills = pd.DataFrame({
    "symbol": ["AAPL", "MSFT", "AAPL", "XOM"],
    "qty": [100, 50, 40, 200],
    "price": [190.0, 412.0, 191.0, 105.5],
})
fills["notional"] = fills["qty"] * fills["price"]

print(fills.groupby("symbol").agg(shares=("qty", "sum"), notional=("notional", "sum"), n=("qty", "size")))

fills["share_of_symbol"] = fills["qty"] / fills.groupby("symbol")["qty"].transform("sum")
print(fills[["symbol", "qty", "share_of_symbol"]])
```
```out
        shares  notional  n
symbol
AAPL       140   26640.0  2
MSFT        50   20600.0  1
XOM        200   21100.0  1
  symbol  qty  share_of_symbol
0   AAPL  100         0.714286
1   MSFT   50         1.000000
2   AAPL   40         0.285714
3    XOM  200         1.000000
```

`agg` gives one row per group. `transform` gives one value per **original** row, which is what you need for shares, ranks within a group and differences from the group mean.

## Joining two tables

```py run
import pandas as pd

positions = pd.DataFrame({"symbol": ["AAPL", "MSFT", "ZZZ"], "qty": [100, 50, 5]})
sectors = pd.DataFrame({"symbol": ["AAPL", "MSFT", "XOM"], "sector": ["Tech", "Tech", "Energy"]})

out = positions.merge(sectors, on="symbol", how="left", validate="many_to_one", indicator=True)
print(out)
```
```out
  symbol  qty sector     _merge
0   AAPL  100   Tech       both
1   MSFT   50   Tech       both
2    ZZZ    5    NaN  left_only
```

`how="left"` keeps every position. The default is `inner`, which would drop ZZZ without telling you. `indicator=True` adds a column that says where each row was found.

`validate="many_to_one"` checks that every symbol appears once in the right table. Without it, a duplicate on the right side duplicates your positions, and your risk doubles.

## Long and wide

Databases store long tables, one row per fact. Matrix maths wants wide ones, one column per asset.

```py run
import pandas as pd

long = pd.DataFrame({
    "day": ["Mon", "Mon", "Tue", "Tue"],
    "symbol": ["AAPL", "XOM", "AAPL", "XOM"],
    "close": [190.0, 105.0, 192.0, 104.0],
})
wide = long.pivot(index="day", columns="symbol", values="close")
print(wide)
print(wide.pct_change(fill_method=None).round(4))
print(wide.stack().rename("close").reset_index().equals(long))
```
```out
symbol   AAPL    XOM
day
Mon     190.0  105.0
Tue     192.0  104.0
symbol    AAPL     XOM
day
Mon        NaN     NaN
Tue     0.0105 -0.0095
True
```

`pivot` raises an error when a cell would hold two values. `pivot_table` takes their mean instead, which can hide duplicates.

## Missing values

`NaN` in a sum counts as nothing, in a mean it is left out, in `a + b` it spreads. Decide for each column: `dropna`, `fillna(0)` for quantities, `ffill()` for prices that stay valid until the next one. Never fill a price with 0 or with the mean of the whole column. The first makes a return of minus 100 percent, and the second uses prices from the future.

## Changing a table

```py run
import pandas as pd

df = pd.DataFrame({"symbol": ["AAPL", "XOM"], "qty": [100, 200]})
small = df[df["qty"] < 150]
small.loc[:, "qty"] = 0
print(df["qty"].tolist())

df.loc[df["symbol"] == "XOM", "qty"] = 0
print(df["qty"].tolist())
```
```out
[100, 200]
[100, 0]
```

Since pandas 3, a selection always behaves like a copy, so changing `small` never touches `df`. It follows that `df[df["qty"] > 0]["qty"] = 5` changes nothing at all. To edit a table, use one `loc` with rows and column together.

> In a take-home task, print the number of rows before and after every join and say why it changed. Reviewers look for that habit, because a join that adds or drops rows is the most common error in research code.

# Practice

## Money per symbol and side
easy | 7 | groupby

`fills` has the columns `symbol`, `side`, `qty` and `price`. Write `turnover(fills)` that returns a Series with the traded money (`qty * price`) per symbol, largest first.

```py starter
import pandas as pd

def turnover(fills):
    ...
```
```py tests
import pandas as pd
f = pd.DataFrame({"symbol": ["AAPL", "XOM", "AAPL"], "side": ["B", "S", "S"], "qty": [100, 200, 10], "price": [190.0, 105.0, 191.0]})
turnover(f) == pd.Series({"XOM": 21000.0, "AAPL": 20910.0})
list(f.columns) == ["symbol", "side", "qty", "price"]  # the caller's table is not changed
turnover(f.iloc[:0]).empty == True
```

### Question
A buy and a sell both count as traded money. For AAPL that is 100 × 190 + 10 × 191 = 20,910.

### Logic
1. Multiply quantity and price. That gives one number per fill.
2. Group these numbers by symbol and add them up. You can group a Series by another Series with the same rows.
3. Sort from large to small.

Working on a separate Series, without adding a column to `fills`, leaves the caller's table alone.

### Code
```py
import pandas as pd

def turnover(fills):
    money = fills["qty"] * fills["price"]
    return money.groupby(fills["symbol"]).sum().sort_values(ascending=False)
```
If you prefer a helper column, write `fills.assign(money=...)`. `assign` returns a new table.

## Labels, not positions
easy | 5 | alignment, reading code
kind: trace

Type exactly what this prints.

```py trace
import pandas as pd

a = pd.Series([1.0, 2.0, 3.0], index=["x", "y", "z"])
b = pd.Series([10.0, 20.0, 30.0], index=["z", "y", "w"])
c = a + b
print(list(c.index))
print(c["z"], c["y"])
print(c.isna().sum(), c.sum())
```
```out
['w', 'x', 'y', 'z']
13.0 22.0
2 35.0
```

### Question
Which labels exist on both sides? Which exist on only one? Positions play no role.

### Logic
The result has all labels from both sides in sorted order. A label with a partner gets the sum. A label without one gets `NaN`. `sum()` skips `NaN`.

### Code
- The labels are `['w', 'x', 'y', 'z']`.
- `z` is 3 + 10 = 13.0 and `y` is 2 + 20 = 22.0.
- `w` and `x` are missing, so there are 2 `NaN`, and the sum of the rest is 35.0.

When you really want position by position, use `a.to_numpy() + b.to_numpy()`.

## The join that doubled the risk
medium | 10 | merge, debugging
kind: bug

This report adds up exposure per sector. After somebody added a second row for AAPL to the sector file, exposure went up although nobody traded. Click the line that is to blame. Then fix the function so that a duplicate symbol in `sectors` raises an error (`pandas.errors.MergeError`), and a position without a sector is counted under `"Unknown"`.

```py buggy
import pandas as pd

def sector_exposure(positions, sectors):
    money = positions.assign(notional=(positions["qty"] * positions["price"]).abs())
    joined = money.merge(sectors, on="symbol")  #!bug
    return joined.groupby("sector")["notional"].sum()
```
```py tests
import pandas as pd
pos = pd.DataFrame({"symbol": ["AAPL", "XOM", "ZZZ"], "qty": [10, -5, 1], "price": [100.0, 50.0, 7.0]})
sec = pd.DataFrame({"symbol": ["AAPL", "XOM"], "sector": ["Tech", "Energy"]})
sector_exposure(pos.iloc[:2], sec) == pd.Series({"Energy": 250.0, "Tech": 1000.0})
sector_exposure(pos, sec) == pd.Series({"Energy": 250.0, "Tech": 1000.0, "Unknown": 7.0})  # nothing may vanish
twice = pd.concat([sec, sec.iloc[:1]])
raises(pd.errors.MergeError, lambda: sector_exposure(pos, twice))
```

### Question
One line can both invent money and lose it. Think about a symbol that appears twice in the other table, and about one that does not appear at all.

### Logic
A join returns one row per **pair** of matching rows. Two sector rows for AAPL give two rows for the one AAPL position, and its exposure counts twice. The default `inner` join also drops symbols without a match.

1. Use a left join, so that every position stays.
2. Ask pandas to check that symbols in the right table are unique.
3. Give positions without a sector a name, because `groupby` drops missing keys.

### Code
```py
import pandas as pd

def sector_exposure(positions, sectors):
    money = positions.assign(notional=(positions["qty"] * positions["price"]).abs())
    joined = money.merge(sectors, on="symbol", how="left", validate="many_to_one")
    return joined.groupby(joined["sector"].fillna("Unknown"))["notional"].sum()
```
`drop_duplicates` would silence the problem, but it would also pick one of two different sectors at random. An error makes somebody clean the file.

## Compare with the broker
medium | 11 | outer join, reconciliation

`ours` and `theirs` both have the columns `symbol` and `qty`. Write `breaks(ours, theirs)` that returns a table with `symbol`, `ours`, `theirs` and `diff` (ours minus theirs) for all symbols where the two differ. A missing symbol counts as 0. Sort by symbol, number the rows from 0, and return whole numbers.

```py starter
import pandas as pd

def breaks(ours, theirs):
    ...
```
```py tests
import pandas as pd
a = pd.DataFrame({"symbol": ["XOM", "AAPL", "MSFT"], "qty": [10, 100, 50]})
b = pd.DataFrame({"symbol": ["AAPL", "MSFT", "NVDA"], "qty": [100, 40, 5]})
breaks(a, b) == pd.DataFrame({"symbol": ["MSFT", "NVDA", "XOM"], "ours": [50, 0, 10], "theirs": [40, 5, 0], "diff": [10, -5, 10]})
[t.kind for t in breaks(a, b)[["ours", "theirs", "diff"]].dtypes] == ["i", "i", "i"]  # integers, not floats
len(breaks(a, a)) == 0
```

### Question
You did this with dictionaries before. In pandas it is a join that keeps rows from **both** sides.

### Logic
1. Join on symbol with `how="outer"`. The two `qty` columns need different names, so use `suffixes` or rename them first.
2. Symbols found on one side only have `NaN` on the other. Replace it with 0.
3. `NaN` has turned the columns into floats. Turn them back into integers.
4. Compute the difference and keep the rows where it is not 0.
5. Sort and renumber.

### Code
```py
import pandas as pd

def breaks(ours, theirs):
    a = ours.rename(columns={"qty": "ours"})
    b = theirs.rename(columns={"qty": "theirs"})
    both = a.merge(b, on="symbol", how="outer", validate="one_to_one").fillna({"ours": 0, "theirs": 0})
    both = both.astype({"ours": "int64", "theirs": "int64"})
    both["diff"] = both["ours"] - both["theirs"]
    return both[both["diff"] != 0].sort_values("symbol").reset_index(drop=True)
```
Whole numbers turning into floats after a join is a sign that something did not match. Treat it as a hint, not as a cosmetic problem.

## Weights that add up within a sector
medium | 10 | transform

`scores` has the columns `symbol`, `sector` and `score`. Write `sector_neutral(scores)` that adds a column `weight`: the score minus the mean score of its sector, divided by the sum of absolute values of that difference over **all** symbols. The weights then add up to 0 in every sector and to 1 in absolute terms. Return the full table with rows in the same order.

```py starter
import pandas as pd

def sector_neutral(scores):
    ...
```
```py tests
import pandas as pd
s = pd.DataFrame({"symbol": ["AAPL", "XOM", "MSFT", "CVX"], "sector": ["Tech", "Energy", "Tech", "Energy"], "score": [3.0, 1.0, 1.0, 2.0]})
w = sector_neutral(s)
w["weight"] == [1/3, -1/6, -1/3, 1/6]
w["symbol"] == ["AAPL", "XOM", "MSFT", "CVX"]  # same order as the input
near(float(w["weight"].abs().sum()), 1.0, 1e-12)
near(float(w.groupby("sector")["weight"].sum().abs().max()), 0.0, 1e-12)
("weight" in s.columns) == False
```

### Question
Tech has scores 3 and 1 with a mean of 2, so the differences are +1 and -1. Energy has 1 and 2 with a mean of 1.5, so -0.5 and +0.5. The absolute values add up to 3, and every difference is divided by that.

### Logic
1. You need the sector mean next to **each row**, not one row per sector. That is what `transform("mean")` returns.
2. Subtract it from the score.
3. Divide by the sum of absolute differences over the whole table.
4. Return a copy with the new column.

### Code
```py
import pandas as pd

def sector_neutral(scores):
    excess = scores["score"] - scores.groupby("sector")["score"].transform("mean")
    return scores.assign(weight=excess / excess.abs().sum())
```
This is the core of a long-short equity portfolio: long the better half of each sector, short the worse half, and no bet on the sector itself. If all scores are equal the sum is 0 and you get `NaN`, so production code needs a rule for that day.

## Average price from a list of fills
hard | 16 | groupby, positions
avoid: \bfor\b, \bwhile\b, iterrows, apply

`fills` has the columns `symbol`, `side` (`"B"` or `"S"`), `qty` and `price`. Write `summary(fills)` that returns one row per symbol, sorted by symbol, with the index named `symbol` and these columns:

- `position`: bought minus sold shares
- `avg_buy` and `avg_sell`: average price of buys and of sells, weighted by quantity, `NaN` if there are none
- `cash`: money from sells minus money for buys

Do not loop over rows or groups.

```py starter
import pandas as pd

def summary(fills):
    ...
```
```py tests
import numpy as np
import pandas as pd
f = pd.DataFrame({"symbol": ["XOM", "AAPL", "AAPL", "AAPL"], "side": ["B", "B", "B", "S"], "qty": [10, 100, 300, 200], "price": [105.0, 190.0, 192.0, 195.0]})
s = summary(f)
list(s.index) == ["AAPL", "XOM"]
s["position"] == [200, 10]
s["avg_buy"] == [191.5, 105.0]
s["avg_sell"] == [195.0, np.nan]  # XOM was never sold
s["cash"] == [39000.0 - 76600.0, -1050.0]
list(s.columns) == ["position", "avg_buy", "avg_sell", "cash"]
```

### Question
AAPL was bought 100 at 190 and 300 at 192. The average is (19,000 + 57,600) / 400 = 191.5, not 191. The plain mean ignores that the second fill was three times larger.

### Logic
1. Add the money of each fill as a column.
2. Sum `qty` and `money` per symbol **and** side. That gives one row per combination.
3. Move the side from the rows to the columns, so buys and sells stand next to each other for each symbol.
4. Average price is money divided by quantity. A symbol without sells has nothing there, and `NaN` divided by `NaN` stays `NaN`.
5. For position and cash, a missing side counts as 0.

### Code
```py
import pandas as pd

def summary(fills):
    money = fills.assign(money=fills["qty"] * fills["price"])
    sums = money.groupby(["symbol", "side"])[["qty", "money"]].sum().unstack("side")
    qty = sums["qty"].reindex(columns=["B", "S"])
    money = sums["money"].reindex(columns=["B", "S"])
    return pd.DataFrame({
        "position": (qty["B"].fillna(0) - qty["S"].fillna(0)).astype("int64"),
        "avg_buy": money["B"] / qty["B"],
        "avg_sell": money["S"] / qty["S"],
        "cash": money["S"].fillna(0) - money["B"].fillna(0),
    })
```
`reindex(columns=["B", "S"])` covers the day on which nobody sold anything. Without it, `sums["qty"]["S"]` raises `KeyError` on that day only, and that kind of failure always comes on a Friday evening.
