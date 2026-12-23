---
title: A backtest from scratch
about: Positions, cash, costs and the checks that tell you whether to believe it
minutes: 50
---
A backtest answers one question: what would have happened if I had traded this rule, with only the information I had at the time, and paid the costs? Leave out any part of that sentence and the result is worthless.

## The four pieces

1. **Data** that was known at each moment.
2. **Signal**: a number per day and asset, made from past data only.
3. **Position**: how much you hold as a result, and from when.
4. **Accounting**: price moves times position, minus costs.

Bugs live between the pieces: the signal is ready after the close, and the position starts earning the next day.

## The short version

For daily data, whole columns are enough.

```py run
import numpy as np
import pandas as pd

rng = np.random.default_rng(8)
days = pd.bdate_range("2023-01-02", periods=750)
r = np.zeros(750)
for t in range(1, 750):
    r[t] = 0.12 * r[t - 1] + rng.normal(0.0002, 0.01)
close = pd.Series(100 * np.cumprod(1 + r), index=days)

ret = close.pct_change().fillna(0.0)
signal = np.sign(close / close.shift(5) - 1).fillna(0.0)      # known after today's close
position = signal.shift(1).fillna(0.0)                         # held during tomorrow
cost = position.diff().abs().fillna(0.0) * 0.0005              # 5 basis points per unit traded
net = position * ret - cost

equity = (1 + net).cumprod()
print("before costs", round((position * ret).mean() / (position * ret).std() * 252**0.5, 2))
print("after costs ", round(net.mean() / net.std() * 252**0.5, 2))
chart({"buy and hold": close / 100, "strategy after costs": equity}, title="Growth of 1 dollar")
```
```out
before costs 0.58
after costs  0.28
{"type":"chart","title":"Growth of 1 dollar","kind":"line","x":["2023-01-02","2023-01-04","2023-01-06","2023-01-10","2023-01-12","2023-01-16","2023-01-18","2023-01-20","2023-01-24","2023-01-26","2023-01-30","2023-02-01","2023-02-03","2023-02-07","2023-02-09","2023-02-13","2023-02-15","2023-02-17","2023-02-21","2023-02-23","2023-02-27","2023-03-01","2023-03-03","2023-03-07","2023-03-09","2023-03-13","2023-03-15","2023-03-17","2023-03-21","2023-03-23","2023-03-27","2023-03-29","2023-03-31","2023-04-04","2023-04-06","2023-04-10","2023-04-12","2023-04-14","2023-04-18","2023-04-20","2023-04-24","2023-04-26","2023-04-28","2023-05-02","2023-05-04","2023-05-08","2023-05-10","2023-05-12","2023-05-16","2023-05-18","2023-05-22","2023-05-24","2023-05-26","2023-05-30","2023-06-01","2023-06-05","2023-06-07","2023-06-09","2023-06-13","2023-06-15","2023-06-19","2023-06-21","2023-06-23","2023-06-27","2023-06-29","2023-07-03","2023-07-05","2023-07-07","2023-07-11","2023-07-13","2023-07-17","2023-07-19","2023-07-21","2023-07-25","2023-07-27","2023-07-31","2023-08-02","2023-08-04","2023-08-08","2023-08-10","2023-08-14","2023-08-16","2023-08-18","2023-08-22","2023-08-24","2023-08-28","2023-08-30","2023-09-01","2023-09-05","2023-09-07","2023-09-11","2023-09-13","2023-09-15","2023-09-19","2023-09-21","2023-09-25","2023-09-27","2023-09-29","2023-10-03","2023-10-05","2023-10-09","2023-10-11","2023-10-13","2023-10-17","2023-10-19","2023-10-23","2023-10-25","2023-10-27","2023-10-31","2023-11-02","2023-11-06","2023-11-08","2023-11-10","2023-11-14","2023-11-16","2023-11-20","2023-11-22","2023-11-24","2023-11-28","2023-11-30","2023-12-04","2023-12-06","2023-12-08","2023-12-12","2023-12-14","2023-12-18","2023-12-20","2023-12-22","2023-12-26","2023-12-28","2024-01-01","2024-01-03","2024-01-05","2024-01-09","2024-01-11","2024-01-15","2024-01-17","2024-01-19","2024-01-23","2024-01-25","2024-01-29","2024-01-31","2024-02-02","2024-02-06","2024-02-08","2024-02-12","2024-02-14","2024-02-16","2024-02-20","2024-02-22","2024-02-26","2024-02-28","2024-03-01","2024-03-05","2024-03-07","2024-03-11","2024-03-13","2024-03-15","2024-03-19","2024-03-21","2024-03-25","2024-03-27","2024-03-29","2024-04-02","2024-04-04","2024-04-08","2024-04-10","2024-04-12","2024-04-16","2024-04-18","2024-04-22","2024-04-24","2024-04-26","2024-04-30","2024-05-02","2024-05-06","2024-05-08","2024-05-10","2024-05-14","2024-05-16","2024-05-20","2024-05-22","2024-05-24","2024-05-28","2024-05-30","2024-06-03","2024-06-05","2024-06-07","2024-06-11","2024-06-13","2024-06-17","2024-06-19","2024-06-21","2024-06-25","2024-06-27","2024-07-01","2024-07-03","2024-07-05","2024-07-09","2024-07-11","2024-07-15","2024-07-17","2024-07-19","2024-07-23","2024-07-25","2024-07-29","2024-07-31","2024-08-02","2024-08-06","2024-08-08","2024-08-12","2024-08-14","2024-08-16","2024-08-20","2024-08-22","2024-08-26","2024-08-28","2024-08-30","2024-09-03","2024-09-05","2024-09-09","2024-09-11","2024-09-13","2024-09-17","2024-09-19","2024-09-23","2024-09-25","2024-09-27","2024-10-01","2024-10-03","2024-10-07","2024-10-09","2024-10-11","2024-10-15","2024-10-17","2024-10-21","2024-10-23","2024-10-25","2024-10-29","2024-10-31","2024-11-04","2024-11-06","2024-11-08","2024-11-12","2024-11-14","2024-11-18","2024-11-20","2024-11-22","2024-11-26","2024-11-28","2024-12-02","2024-12-04","2024-12-06","2024-12-10","2024-12-12","2024-12-16","2024-12-18","2024-12-20","2024-12-24","2024-12-26","2024-12-30","2025-01-01","2025-01-03","2025-01-07","2025-01-09","2025-01-13","2025-01-15","2025-01-17","2025-01-21","2025-01-23","2025-01-27","2025-01-29","2025-01-31","2025-02-04","2025-02-06","2025-02-10","2025-02-12","2025-02-14","2025-02-18","2025-02-20","2025-02-24","2025-02-26","2025-02-28","2025-03-04","2025-03-06","2025-03-10","2025-03-12","2025-03-14","2025-03-18","2025-03-20","2025-03-24","2025-03-26","2025-03-28","2025-04-01","2025-04-03","2025-04-07","2025-04-09","2025-04-11","2025-04-15","2025-04-17","2025-04-21","2025-04-23","2025-04-25","2025-04-29","2025-05-01","2025-05-05","2025-05-07","2025-05-09","2025-05-13","2025-05-15","2025-05-19","2025-05-21","2025-05-23","2025-05-27","2025-05-29","2025-06-02","2025-06-04","2025-06-06","2025-06-10","2025-06-12","2025-06-16","2025-06-18","2025-06-20","2025-06-24","2025-06-26","2025-06-30","2025-07-02","2025-07-04","2025-07-08","2025-07-10","2025-07-14","2025-07-16","2025-07-18","2025-07-22","2025-07-24","2025-07-28","2025-07-30","2025-08-01","2025-08-05","2025-08-07","2025-08-11","2025-08-13","2025-08-15","2025-08-19","2025-08-21","2025-08-25","2025-08-27","2025-08-29","2025-09-02","2025-09-04","2025-09-08","2025-09-10","2025-09-12","2025-09-16","2025-09-18","2025-09-22","2025-09-24","2025-09-26","2025-09-30","2025-10-02","2025-10-06","2025-10-08","2025-10-10","2025-10-14","2025-10-16","2025-10-20","2025-10-22","2025-10-24","2025-10-28","2025-10-30","2025-11-03","2025-11-05","2025-11-07","2025-11-11","2025-11-13","2025-11-14"],"series":[{"name":"buy and hold","values":[1,0.96785,0.9482,0.9217,0.91981,0.944,0.95397,0.97817,0.97952,0.99434,0.98442,0.99091,0.9771,0.97413,0.97468,0.97045,0.94167,0.95197,0.9634,0.97417,0.9352,0.93843,0.90977,0.90807,0.92637,0.91704,0.90617,0.88408,0.90425,0.93462,0.9455,0.93948,0.94737,0.96295,0.95538,0.96371,0.9739,0.99593,1.0016,1.0261,0.99928,1.0281,1.0391,1.0658,1.0583,1.0568,1.0369,1.031,1.0179,1.0227,1.0094,1.0039,0.9949,0.99563,1.0038,0.99525,0.98501,0.97889,0.97195,0.97026,0.98935,0.99905,0.99193,1.0052,1.0078,1.0035,1.0048,0.99061,0.99797,1.0043,1.0157,1.0143,0.9974,0.98547,0.96416,0.94885,0.95376,0.96653,0.98308,0.97893,0.96805,0.99428,1.0104,1.0057,0.99576,1.0232,1.0382,1.0467,1.0103,0.99293,0.99423,0.99517,1.0067,0.99507,0.99356,0.99703,1.0287,1.0692,1.0601,1.0609,1.071,1.0881,1.0959,1.0667,1.0412,1.0605,1.0459,1.0675,1.0683,1.0842,1.0461,1.0183,1.0309,1.026,1.0404,1.0268,1.0283,1.0247,1.017,1.004,1.0269,1.0489,1.0465,1.0566,1.0533,1.0623,1.0398,1.0463,1.0453,1.0381,1.031,1.0416,1.0349,1.0203,1.0256,1.0215,1.0152,1.0064,1.0127,1.028,1.0229,1.0239,1.01,1.0239,1.0487,1.0463,1.0597,1.0552,1.0636,1.0529,1.0538,1.0574,1.0248,1.025,1.0017,0.97731,0.95949,0.95542,0.93722,0.91726,0.88879,0.88004,0.90351,0.89347,0.88368,0.89352,0.8822,0.87308,0.8845,0.90551,0.91239,0.89261,0.89281,0.90821,0.91792,0.93312,0.94156,0.943,0.94865,0.93602,0.93364,0.92456,0.93077,0.9337,0.93576,0.91898,0.90125,0.90915,0.91997,0.92877,0.96051,0.96141,0.99432,0.99984,1.0131,1.0123,1.0022,0.98601,0.98901,0.99723,1.0036,0.99191,0.99286,0.96766,0.97446,0.98458,1.0175,1.0017,0.99337,1.0111,1.0095,1.0106,1.0161,1.0176,1.0373,1.0342,1.0485,1.0481,1.0712,1.0888,1.0817,1.0744,1.0641,1.0708,1.0912,1.0944,1.0921,1.1115,1.1048,1.0977,1.1166,1.1256,1.1223,1.1415,1.1284,1.1257,1.1419,1.1429,1.1546,1.1656,1.1756,1.196,1.2055,1.1926,1.1958,1.2114,1.208,1.2102,1.2118,1.1979,1.1831,1.1861,1.1908,1.1649,1.1706,1.1718,1.1773,1.1932,1.1947,1.2117,1.2134,1.2107,1.2078,1.1922,1.2046,1.2324,1.2394,1.2557,1.2911,1.2874,1.2866,1.2783,1.3044,1.3386,1.3779,1.3483,1.3644,1.348,1.3535,1.364,1.3504,1.3533,1.3584,1.3367,1.3043,1.3086,1.3141,1.2901,1.3068,1.3146,1.2988,1.264,1.2743,1.2501,1.2458,1.2455,1.2359,1.2401,1.2018,1.1715,1.1414,1.1314,1.1107,1.0974,1.0922,1.1215,1.1143,1.1162,1.1351,1.1139,1.1192,1.1481,1.1594,1.1398,1.1332,1.1216,1.1298,1.1494,1.1218,1.1084,1.1199,1.1338,1.1388,1.1591,1.1754,1.1903,1.1962,1.1798,1.2071,1.1927,1.1722,1.1832,1.1733,1.1552,1.1221,1.123,1.1338,1.1314,1.1716,1.1657,1.1684,1.1491,1.1781,1.2097,1.1785,1.1914,1.2185,1.2543,1.2264,1.2042,1.1929,1.2054,1.1897,1.1812,1.179,1.203,1.1661,1.1981,1.2145,1.1995,1.1893,1.1872,1.1818,1.1819,1.1687,1.139,1.1362,1.144,1.1326,1.1193,1.1267,1.101,1.1086,1.0838,1.0942,1.0938]},{"name":"strategy after costs","values":[1,1,1,1.004,1.0059,0.97979,0.98917,1.0143,1.0157,1.031,1.0207,1.0275,1.0083,1.0114,1.0108,1.0147,1.0451,1.0336,1.021,0.99572,0.98438,0.98085,1.0113,1.0132,0.99294,0.98196,0.97021,0.99416,0.97158,0.98933,1.0008,0.99448,1.0028,1.0193,1.0113,1.0201,0.99993,1.0225,1.0284,1.0535,1.026,1.0556,1.0669,1.0943,1.0866,1.085,1.1044,1.1107,1.1248,1.1195,1.1341,1.1072,1.1161,1.1152,1.1057,1.0952,1.1054,1.124,1.1318,1.1336,1.1137,1.1246,1.1166,1.1315,1.1344,1.1295,1.1311,1.1461,1.1376,1.1303,1.142,1.1404,1.1214,1.1337,1.1585,1.1768,1.1707,1.1503,1.17,1.165,1.1521,1.1833,1.2025,1.1969,1.1851,1.1745,1.1905,1.2003,1.1683,1.1883,1.1868,1.1856,1.1837,1.17,1.1662,1.162,1.1638,1.2097,1.1994,1.2002,1.1864,1.2041,1.2128,1.1805,1.2078,1.1854,1.2019,1.1891,1.1899,1.2077,1.1652,1.1947,1.1799,1.1853,1.2008,1.1851,1.145,1.1191,1.1022,1.115,1.0899,1.0999,1.0974,1.108,1.1045,1.0802,1.062,1.0544,1.0553,1.0436,1.0498,1.0389,1.0278,1.0279,1.0225,1.0264,1.0328,1.0417,1.0351,1.0497,1.0445,1.0456,1.0367,1.0131,1.0203,1.018,1.031,1.0116,1.0186,1.0084,1.0079,0.98902,1.0201,1.0197,1.0432,1.0688,1.0885,1.0931,1.1141,1.1381,1.174,1.1855,1.1536,1.1396,1.1271,1.1134,1.1275,1.1392,1.1242,1.1239,1.1324,1.1079,1.1064,1.0875,1.098,1.1162,1.1263,1.128,1.1348,1.1197,1.1208,1.1316,1.124,1.1039,1.1052,1.0926,1.1139,1.1041,1.0911,1.1004,1.138,1.1391,1.178,1.1846,1.2003,1.1993,1.1874,1.1967,1.193,1.183,1.1691,1.1438,1.1427,1.1717,1.1636,1.1514,1.1887,1.1703,1.1286,1.1086,1.1087,1.11,1.1161,1.1177,1.1393,1.1359,1.1516,1.1511,1.1766,1.1959,1.1881,1.1801,1.1903,1.1827,1.1527,1.1561,1.1536,1.1343,1.1275,1.1202,1.0993,1.107,1.1038,1.1227,1.1098,1.076,1.0606,1.0606,1.0714,1.0816,1.0909,1.1098,1.1187,1.1067,1.0884,1.0742,1.0702,1.0721,1.0607,1.0607,1.0781,1.075,1.0706,1.0591,1.0528,1.0517,1.0352,1.0491,1.0505,1.0654,1.0669,1.0645,1.0659,1.0797,1.0685,1.0921,1.0983,1.1127,1.1441,1.1408,1.1401,1.1129,1.1027,1.1316,1.1648,1.1398,1.1534,1.1661,1.1697,1.1644,1.1516,1.1396,1.1342,1.1524,1.1807,1.1767,1.1718,1.1492,1.1333,1.1389,1.1252,1.1545,1.1449,1.1667,1.1707,1.171,1.1416,1.1366,1.1722,1.2019,1.2332,1.244,1.267,1.2823,1.2882,1.2541,1.2448,1.2469,1.2151,1.1909,1.1954,1.1765,1.1869,1.1668,1.1435,1.1552,1.1467,1.1655,1.1375,1.15,1.138,1.1437,1.1488,1.1692,1.1856,1.2007,1.2067,1.1901,1.2177,1.2031,1.1972,1.1847,1.1945,1.213,1.2483,1.2471,1.2352,1.2388,1.2829,1.2764,1.2793,1.2582,1.241,1.2743,1.2415,1.255,1.2481,1.2836,1.255,1.2323,1.2426,1.2297,1.211,1.2185,1.2207,1.1883,1.1772,1.1449,1.1195,1.1057,1.0787,1.0805,1.0854,1.0844,1.0952,1.1233,1.126,1.1183,1.1006,1.0783,1.07,1.0948,1.0868,1.1114,1.1007,1.1011]}]}
```

The prices are simulated with a little momentum built in, so there is something to find. Costs still take a good part of it. That is the normal case.

## Turnover and break-even cost

Turnover is how much you trade per day, as a fraction of your capital. Going from +1 to -1 trades **2** units: you sell what you have and then sell short. Many backtests charge for 1.

The most useful number for a new idea is the cost at which the profit is gone: gross return divided by turnover. If it is 2 basis points and the spread is 5, you are done.

## The loop version

As soon as today's decision depends on what you hold or on your cash, whole columns do not work any more. Then you step through time.

```py run
def run(prices, decide, cash=10_000.0, fee=1.0):
    """decide sees past prices only and returns the number of shares it wants to hold."""
    shares, history = 0, []
    for day, price in enumerate(prices):
        target = decide(prices[:day], shares)
        trade = target - shares
        if trade:
            cash -= trade * price + fee
            shares = target
        history.append(cash + shares * price)
    return history

def dip_buyer(past, shares):
    if len(past) < 2:
        return 0
    return 50 if past[-1] < past[-2] else 0

print(run([100, 98, 99, 97, 101, 100], dip_buyer))
```
```out
[10000.0, 10000.0, 9999.0, 9898.0, 9897.0, 9846.0]
```

`decide` receives `prices[:day]`, which ends **before** today. It cannot look ahead, because it is never given the future. That is worth more than any amount of care.

The account value must be `cash + shares × price` every day. If a trade changes that value by more than its cost, the accounting has a bug.

## Checks before you show anyone

| Check | What it finds |
|---|---|
| Delay the signal by one more day | if the result collapses, you may be trading on information that arrives at the same moment |
| Feed random signals | the average result should be minus the costs, and nothing else |
| Double the costs | how fragile the profit is |
| Cut off the future | past signals must not change |
| Remove the best five days | whether it is a strategy or a lucky event |
| Profit by year and by asset | whether everything comes from one place |

```py run
import numpy as np

rng = np.random.default_rng(1)
ret = rng.normal(0.0, 0.01, 2000)

def backtest(signal, ret, cost=0.0005):
    position = np.concatenate(([0.0], signal[:-1]))
    traded = np.abs(np.diff(position, prepend=0.0))
    return position * ret - cost * traded

runs = [backtest(rng.choice([-1.0, 1.0], 2000), ret).mean() * 252 for _ in range(300)]
print("random signals earn on average", f"{np.mean(runs):.1%}", "a year")
print("expected from costs alone     ", f"{-0.0005 * 1.0 * 252:.1%}")
```
```out
random signals earn on average -13.0% a year
expected from costs alone      -12.6%
```

A random signal flips half of the time and trades 2 units when it does, so it trades 1 unit per day on average. The two numbers agree, so the machinery is honest.

> Expect "walk me through how you would backtest this". Go in the order of the four pieces, name the time at which each input is known, and finish with the checks. Mention costs without being asked.

# Practice

## Positions to profit
easy | 9 | shift, costs

Write `net_returns(signal, returns, cost)`. `signal[t]` is the position you **want** after the close of day `t`, and it is held during day `t + 1`. You start flat. Every unit of position you trade costs `cost`, charged on the day the new position is held. Return an array as long as the inputs.

```py starter
import numpy as np

def net_returns(signal, returns, cost):
    ...
```
```py tests
import numpy as np
net_returns([1, 1, 1], [0.01, 0.02, 0.03], 0.0) == np.array([0.0, 0.02, 0.03])
net_returns([1, 0, 0], [0.0, 0.0, 0.0], 0.001) == np.array([0.0, -0.001, -0.001])  # one to get in, one to get out
net_returns([1, -1, 0], [0.0, 0.01, 0.01], 0.001) == np.array([0.0, 0.009, -0.012])  # turning around trades 2 units
```

### Question
On day 0 you hold nothing. The signal of day 0 becomes the position of day 1. In the last example you are long on day 1 and short on day 2, so day 2 loses 1 percent plus the cost of trading two units.

### Logic
1. Position: the signal moved one day later, with a 0 in front and the last signal dropped.
2. Traded units: the absolute change of the position from the day before. The day before day 0 counts as flat.
3. Result: position times return, minus cost times traded units.

### Code
```py
import numpy as np

def net_returns(signal, returns, cost):
    signal, returns = np.asarray(signal, dtype=float), np.asarray(returns, dtype=float)
    position = np.concatenate(([0.0], signal[:-1]))
    traded = np.abs(np.diff(position, prepend=0.0))
    return position * returns - cost * traded
```
`prepend=0.0` makes sure the first position is paid for as well.

## Break-even cost
easy | 5 | costs, mental maths
kind: number
answer: 4
tolerance: 0.05
unit: basis points

A strategy earns 5 percent a year before costs. It switches between fully long and fully short 62.5 times a year. At what cost per unit traded, in basis points, is the profit gone?

### Question
Switching from +1 to -1 trades two units. How many units is that in a year?

### Logic
62.5 switches at 2 units each are 125 units. 5 percent is 500 basis points. Divide the profit by the units.

### Code
```py
switches = 62.5
units = switches * 2
print(500 / units)
```
At 4 basis points everything is gone. If you count only one unit per switch you get 8, and you would run the strategy at a real cost of 5 and lose money.

## The account that does not add up
medium | 10 | accounting, debugging
kind: bug

This keeps the account of a strategy that wants to hold `targets[t]` shares after trading at `prices[t]`. The final value is wrong as soon as a position is **reduced**. Click the line that is wrong, then fix it.

```py buggy
def account_values(prices, targets, cash, fee):
    shares, values = 0, []
    for price, target in zip(prices, targets):
        trade = target - shares
        if trade != 0:
            cash -= abs(trade) * price + fee  #!bug
            shares = target
        values.append(cash + shares * price)
    return values
```
```py tests
account_values([10.0, 10.0, 10.0], [5, 5, 0], 100.0, 1.0) == [99.0, 99.0, 98.0]  # only the fees are lost
account_values([10.0, 12.0], [5, 5], 100.0, 0.0) == [100.0, 110.0]
account_values([10.0, 8.0, 9.0], [-5, 0, 0], 100.0, 0.0) == [100.0, 110.0, 110.0]  # short, then covered
```

### Question
Prices do not move in the first check, so the account can lose nothing but the fees. Follow the cash on the day of the sale.

### Logic
Buying takes money out and selling brings money in. `abs(trade)` treats both as buying, so a sale **costs** money. The sign of the trade already carries the direction: a negative trade makes `trade * price` negative, and subtracting it adds cash. The absolute value belongs only in costs that grow with size.

### Code
```py
def account_values(prices, targets, cash, fee):
    shares, values = 0, []
    for price, target in zip(prices, targets):
        trade = target - shares
        if trade != 0:
            cash -= trade * price + fee
            shares = target
        values.append(cash + shares * price)
    return values
```
"Prices flat, account flat" is the cheapest test for any trading simulator. Write it first.

## Performance report
medium | 13 | metrics, drawdown

Write `report(net)` for an array of daily net returns. Return a dictionary with `total` (compounded return), `vol` (yearly, `ddof=1`), `sharpe` (yearly, no risk-free rate), `max_drawdown` (positive number, starting capital counts as the first peak) and `hit_rate` (share of winning days among days with a return other than zero). Round nothing.

```py starter
import numpy as np

def report(net):
    ...
```
```py tests
import numpy as np
x = report([0.10, -0.20, 0.0, 0.05])
near(x["total"], 1.1 * 0.8 * 1.05 - 1, 1e-12)
near(x["max_drawdown"], 0.20, 1e-12)
near(x["hit_rate"], 2 / 3, 1e-12)
near(x["vol"], np.std([0.10, -0.20, 0.0, 0.05], ddof=1) * np.sqrt(252), 1e-12)
near(x["sharpe"], np.mean([0.10, -0.20, 0.0, 0.05]) / np.std([0.10, -0.20, 0.0, 0.05], ddof=1) * np.sqrt(252), 1e-12)
near(report([-0.5, 0.1])["max_drawdown"], 0.5, 1e-12)  # a loss on the first day
```

### Question
Five numbers from one array. Each has a trap: compounding for the total, the starting peak for the drawdown, and flat days for the hit rate.

### Logic
1. The account value is the running product of `1 + net`. The last value minus 1 is the total.
2. The peak is the running maximum, but at least 1.
3. Drawdown is `1 - value / peak`. Take the largest.
4. For the hit rate, keep only days with a return other than zero and take the share of positive ones.

### Code
```py
import numpy as np

def report(net):
    net = np.asarray(net, dtype=float)
    value = np.cumprod(1 + net)
    peak = np.maximum(np.maximum.accumulate(value), 1.0)
    vol = net.std(ddof=1)
    active = net[net != 0]
    return {
        "total": value[-1] - 1,
        "vol": vol * np.sqrt(252),
        "sharpe": net.mean() / vol * np.sqrt(252),
        "max_drawdown": (1 - value / peak).max(),
        "hit_rate": (active > 0).mean(),
    }
```
A high hit rate says little by itself. Selling far out-of-the-money options wins on nearly every day, until one day.

## Volatility target
medium | 12 | position sizing, look-ahead

Write `vol_target(returns, n, target, cap)`. The position for day `t` is `target` divided by the yearly volatility of the `n` returns **before** day `t` (sample deviation times √252), but never more than `cap`. Before there are `n` returns, and when the volatility is zero, the position is 0. Return an array of positions.

```py starter
import numpy as np
import pandas as pd

def vol_target(returns, n, target, cap):
    ...
```
```py tests
import numpy as np
r = [0.01, -0.01, 0.02, -0.02, 0.0]
p = vol_target(r, 2, 0.10, 5.0)
len(p) == 5
p[0] == 0.0 and p[1] == 0.0
near(p[2], 0.10 / (np.std([0.01, -0.01], ddof=1) * np.sqrt(252)), 1e-12)
near(p[4], 0.10 / (np.std([0.02, -0.02], ddof=1) * np.sqrt(252)), 1e-12)  # the return of day 4 is not used
vol_target(r, 2, 0.10, 0.4)[2] == 0.4  # the cap
vol_target([0.0, 0.0, 0.0], 2, 0.10, 5.0) == np.array([0.0, 0.0, 0.0])
```

### Question
Calm markets get a larger position and wild markets a smaller one, so that the risk stays about the same. The size for a day has to be known before that day starts.

### Logic
1. Compute the rolling volatility of the returns, then move it down by one day.
2. Divide the target by it.
3. Limit the result to `cap`. Without a cap, a quiet week leads to a giant position.
4. A volatility of zero gives infinity and missing values give `NaN`. Both must become 0. Do this **before** applying the cap, because the minimum of infinity and the cap would be the cap.

### Code
```py
import numpy as np
import pandas as pd

def vol_target(returns, n, target, cap):
    vol = pd.Series(returns, dtype=float).rolling(n).std().shift(1) * np.sqrt(252)
    size = target / vol.where(vol > 1e-12)
    return size.clip(upper=cap).fillna(0.0).to_numpy()
```
`vol.where(vol > 1e-12)` turns zeros and rounding dust into `NaN` first, so no infinity ever appears.

## An event-driven backtester
hard | 20 | event loop, fills, interview

Write `backtest(bars, strategy, cash, fee)`. `bars` is a list of `(open, high, low, close)`. After each bar the engine calls `strategy(past_bars, shares)` with the list of all bars **up to and including** the one that just closed. The strategy returns `None` or an order: `("MKT", qty)` or `("LMT", qty, limit)`, where a negative quantity sells. The order is active during the **next** bar only:

- A market order fills at the open of the next bar.
- A buy limit fills if the low of the next bar is at or below the limit, at the lower of open and limit. A sell limit fills if the high is at or above the limit, at the higher of open and limit.

Each fill costs `fee`. An order after the last bar never fills. Return `(values, fills)`: the account value at each close, and a list of `(bar_index, qty, price)`.

```py starter
def backtest(bars, strategy, cash, fee):
    ...
```
```py tests
bars = [(10, 11, 9, 10), (12, 13, 11, 12), (12, 12, 8, 9), (9, 10, 9, 10)]
once = lambda order: (lambda past, shares: order if len(past) == 1 else None)
backtest(bars, once(("MKT", 10)), 1000.0, 1.0) == ([1000.0, 999.0, 969.0, 979.0], [(1, 10, 12)])  # filled at the next open
backtest(bars, once(("LMT", 10, 11.5)), 1000.0, 0.0)[1] == [(1, 10, 11.5)]
backtest(bars, once(("LMT", 10, 12.5)), 1000.0, 0.0)[1] == [(1, 10, 12)]  # the open was better than the limit
backtest(bars, once(("LMT", 10, 9.0)), 1000.0, 0.0)[1] == []  # valid for one bar only
backtest(bars, once(("LMT", -10, 12.5)), 1000.0, 0.0)[1] == [(1, -10, 12.5)]
seen = []
_ = backtest(bars, lambda past, shares: seen.append((len(past), shares)) or ("MKT", 1), 100.0, 0.0)
seen == [(1, 0), (2, 1), (3, 2), (4, 3)]
backtest([], once(("MKT", 1)), 50.0, 0.0) == ([], [])
```

### Question
The strategy decides after a bar has closed, so the earliest trade is at the next open. The engine must make it impossible to trade on a price the strategy has already seen.

### Logic
Inside the loop the order of events is everything. For bar `i`:

1. Take the order that is waiting from the bar before and see whether it fills in **this** bar. Then forget it.
2. Update cash and shares if it filled.
3. Record the account value at the close.
4. Only now call the strategy with the bars up to `i`, and keep its order for the next round.

For limits: a buy fills when the price came low enough. If the bar already opens below the limit, you get the open, because you never pay more than the market.

### Code
```py
def fill_price(order, bar):
    open_, high, low, _ = bar
    if order[0] == "MKT":
        return open_
    _, qty, limit = order
    if qty > 0:
        return min(open_, limit) if low <= limit else None
    return max(open_, limit) if high >= limit else None

def backtest(bars, strategy, cash, fee):
    shares, waiting, values, fills = 0, None, [], []
    for i, bar in enumerate(bars):
        if waiting is not None:
            price = fill_price(waiting, bar)
            if price is not None:
                qty = waiting[1]
                cash -= qty * price + fee
                shares += qty
                fills.append((i, qty, price))
        values.append(cash + shares * bar[3])
        waiting = strategy(bars[:i + 1], shares)
    return values, fills
```
It is still optimistic. A limit order at exactly the low of the bar fills here every time. In a real market you stand in a queue and are often the last one who does not get filled. A stricter engine asks for the low to go **below** the limit.
