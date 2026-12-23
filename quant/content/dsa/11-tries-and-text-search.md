---
title: Tries and text search
about: Complete a symbol while you type, find the longest rule that fits, search a long log once
minutes: 25
---
You type "MS" and the terminal shows MS, MSCI and MSFT. A router gets an instrument code and takes the most exact rule that fits. A tool looks for a pattern in a log of ten gigabytes. All three are questions about the **beginnings** of texts, and this module shows the two structures behind them: the trie, and the table that remembers how far you had come.

| Word | In plain words |
|---|---|
| prefix | The beginning of a text: "MS" is a prefix of "MSFT" |
| suffix | The end of a text |
| trie | A tree with one letter per step. Say it like "try" |

## A tree of letters

```py run
trie = {}
for word in ["MS", "MSFT", "MSCI", "META", "F"]:
    node = trie
    for letter in word:
        node = node.setdefault(letter, {})
    node["end"] = True

def show(node, level=0):
    for letter, child in node.items():
        if letter != "end":
            print("  " * level + letter + (" *" if "end" in child else ""))
            show(child, level + 1)

show(trie)
```
```out
M
  S *
    F
      T *
    C
      I *
  E
    T
      A *
F *
```

- Each word is a path from the top. Words with the same beginning share the first part of the path.
- The star marks the end of a word. It is needed: MS is a word, although the path goes on to MSFT. And "ME" is a path, but not a word.
- Searching a word takes as many steps as it has letters. It does not matter whether there are ten words or ten million.

A hash table finds a whole word just as quickly. The trie is better at everything that has to do with beginnings: "all words that start with ...", "the longest beginning of this text that is a word", "stop as soon as no word fits any more".

If you only need "all words with this prefix", a sorted array does it as well: binary search for the prefix, then read on as long as it fits. This needs far less memory.

## The longest rule that fits

Fees and routes are often set by the beginning of a code. The most exact rule wins:

```py run
rules = {"": "default desk", "ES": "index desk", "ESZ": "december desk", "ESZ6": "expiry desk"}

trie = {}
for prefix, desk in rules.items():
    node = trie
    for letter in prefix:
        node = node.setdefault(letter, {})
    node["desk"] = desk

def route(code):
    node, best = trie, None
    for letter in code:
        best = node.get("desk", best)
        if letter not in node:
            return best
        node = node[letter]
    return node.get("desk", best)

for code in ["ESH7", "ESZ7", "ESZ6", "ESZ6C5000", "NQZ6"]:
    print(code, "->", route(code))
```
```out
ESH7 -> index desk
ESZ7 -> december desk
ESZ6 -> expiry desk
ESZ6C5000 -> expiry desk
NQZ6 -> default desk
```

Go down as far as the code allows, and remember the last rule you passed. The routers of the internet choose the way for each packet like this, bit by bit.

## Do not go back

Now the search for one pattern in a long text. The simple way tries each place and starts the pattern again from its beginning. With a text like `UUUUUUUU` and the pattern `UUUD` it reads the same letters over and over: O(n * m).

The idea of Knuth, Morris and Pratt: if you have already matched some letters and the next one does not fit, you **know** what you have just read. So calculate in advance: for each beginning of the pattern, how long is the longest proper prefix that is also its suffix?

```py run
def borders(pattern):
    table, k = [0], 0
    for i in range(1, len(pattern)):
        while k and pattern[i] != pattern[k]:
            k = table[k - 1]
        if pattern[i] == pattern[k]:
            k += 1
        table.append(k)
    return table

for p in ["UDUDUU", "UUUD", "ABCAB"]:
    print(p, borders(p))
```
```out
UDUDUU [0, 0, 1, 2, 3, 1]
UUUD [0, 1, 2, 0]
ABCAB [0, 0, 0, 1, 2]
```

Read the 3 in the first row: after matching `UDUDU`, the last three letters `UDU` are also the beginning of the pattern. If the next letter does not fit, go on as if you had matched three. You never go back in the text, so the search is O(n + m) and works on a stream.

## Compare texts as numbers

Another idea is the **rolling hash**: turn each window of m letters into a number. When the window moves on, take out the first letter and add the new one, O(1):

```py run
BASE, MOD = 257, 1_000_000_007

def windows(text, m):
    top = pow(BASE, m - 1, MOD)
    h = 0
    for i, ch in enumerate(text):
        if i >= m:
            h = (h - ord(text[i - m]) * top) % MOD    # the first letter leaves
        h = (h * BASE + ord(ch)) % MOD                # the new one comes in
        if i >= m - 1:
            yield i - m + 1, h

print([(i, h % 1000) for i, h in windows("BUYSELLBUY", 3)])
```
```out
[(0, 168), (1, 121), (2, 761), (3, 876), (4, 989), (5, 322), (6, 771), (7, 168)]
```

The windows at 0 and 7 have the same number, because both are "BUY". Two different texts can have the same hash by accident, so compare the letters before you say "found". The strength of this method: it finds **any** repeated piece, or many patterns of the same length at once. Tools that detect copied text and tools that find what changed in a large file work this way.

> In daily work, use what is there: `in` and `find` in Python, `std::string::find`, `IndexOf` in C#. They are fast in practice. You need this module for streams, for many patterns, and for the interview.

# Practice

## Which structure
easy | 4 | tries, choosing a structure
kind: match
part: A tree of letters
labels: hash table | trie | sorted array

There are 50,000 symbols. What fits best?

```pairs
Is "MSFT" a valid symbol? => hash table | One exact text, one step.
While the user types, stop as soon as no symbol can follow any more => trie | Each letter is one step down. No path, no symbol.
A list that never changes, all symbols with a given beginning, with as little memory as possible => sorted array | Binary search for the beginning, then read on.
The longest beginning of a code for which there is a rule => trie | One way down, remember the last rule.
```

### Question
Do you ask for a whole text or for beginnings? Does the list change?

### Logic
1. Whole texts: hash table.
2. Beginnings, step by step: trie.
3. Beginnings in fixed data: a sorted array is smaller.

### Code
A trie with a dictionary in each node needs a lot of memory, often 50 times more than the letters themselves. Ask for the number of words before you choose it.

## Complete the symbol
medium | 11 | tries
part: A tree of letters

Write a class with `add(symbol, volume)` and `suggest(prefix)`: the symbol with the largest volume among all that start with `prefix`, or an empty text. All symbols and all volumes are different, and each symbol is added once. `suggest` may take only as many steps as the prefix has letters.

```py starter
class Suggest:
    def add(self, symbol, volume):
        pass

    def suggest(self, prefix):
        return ""
```
```py tests
s = Suggest()
for symbol, volume in [("MS", 30), ("MSFT", 90), ("MSCI", 10), ("META", 95), ("F", 50)]: s.add(symbol, volume)
[s.suggest(p) for p in ("M", "MS", "MSC", "F", "X", "MSFTX")] == ["META", "MSFT", "MSCI", "F", "", ""]
s.suggest("") == "META"
s.add("MSC", 99)
[s.suggest(p) for p in ("M", "MSC", "MSCI", "MSF")] == ["MSC", "MSC", "MSCI", "MSFT"]
```
```cpp starter
#include <string>

class Suggest {
public:
    void add(const std::string& symbol, int volume) {}
    std::string suggest(const std::string& prefix) const { return ""; }
};
```
```cpp tests
Suggest s;
s.add("MS", 30); s.add("MSFT", 90); s.add("MSCI", 10); s.add("META", 95); s.add("F", 50);
s.suggest("M") == "META"
s.suggest("MS") == "MSFT"
s.suggest("MSC") == "MSCI"
s.suggest("F") == "F"
s.suggest("X") == ""
s.suggest("MSFTX") == ""
s.suggest("") == "META"
s.add("MSC", 99);
s.suggest("M") == "MSC"
s.suggest("MSCI") == "MSCI"
s.suggest("MSF") == "MSFT"
```
```cs starter
public class Suggest
{
    public void Add(string symbol, int volume) { }
    public string Best(string prefix) => "";    // this is suggest
}
```
```cs tests
var s = new Suggest();
s.Add("MS", 30); s.Add("MSFT", 90); s.Add("MSCI", 10); s.Add("META", 95); s.Add("F", 50);
s.Best("M") == "META"
s.Best("MS") == "MSFT"
s.Best("MSC") == "MSCI"
s.Best("F") == "F"
s.Best("X") == ""
s.Best("MSFTX") == ""
s.Best("") == "META"
s.Add("MSC", 99);
s.Best("M") == "MSC"
s.Best("MSCI") == "MSCI"
s.Best("MSF") == "MSFT"
```

### Question
What could each node remember, so that you do not have to look at everything below it?

### Logic
1. Each node stores the best (volume, symbol) of all words that pass through it, also the root.
2. `add`: walk down along the letters, create missing nodes, and update the best one at each node on the way.
3. `suggest`: walk down along the prefix. If a letter is missing, return an empty text. Otherwise return the symbol stored at the last node.

### Code
```py
class Suggest:
    def __init__(self):
        self.root = {"best": (0, "")}

    def add(self, symbol, volume):
        node = self.root
        node["best"] = max(node["best"], (volume, symbol))
        for letter in symbol:
            node = node.setdefault(letter, {"best": (0, "")})
            node["best"] = max(node["best"], (volume, symbol))

    def suggest(self, prefix):
        node = self.root
        for letter in prefix:
            if letter not in node:
                return ""
            node = node[letter]
        return node["best"][1]
```
```cpp
#include <map>
#include <memory>
#include <string>

class Suggest {
    struct Node {
        std::map<char, std::unique_ptr<Node>> next;
        int volume = 0;
        std::string symbol;
        void offer(const std::string& s, int v) {
            if (v > volume) {
                volume = v;
                symbol = s;
            }
        }
    };
    Node root;

public:
    void add(const std::string& symbol, int volume) {
        Node* node = &root;
        node->offer(symbol, volume);
        for (char letter : symbol) {
            auto& next = node->next[letter];
            if (!next) next = std::make_unique<Node>();
            node = next.get();
            node->offer(symbol, volume);
        }
    }
    std::string suggest(const std::string& prefix) const {
        const Node* node = &root;
        for (char letter : prefix) {
            auto it = node->next.find(letter);
            if (it == node->next.end()) return "";
            node = it->second.get();
        }
        return node->symbol;
    }
};
```
```cs
public class Suggest
{
    private class Node
    {
        public readonly Dictionary<char, Node> Next = [];
        public (int volume, string symbol) Top = (0, "");
    }

    private readonly Node root = new();

    public void Add(string symbol, int volume)
    {
        Node node = root;
        if (volume > node.Top.volume) node.Top = (volume, symbol);
        foreach (char letter in symbol)
        {
            if (!node.Next.TryGetValue(letter, out Node? next)) node.Next[letter] = next = new Node();
            node = next;
            if (volume > node.Top.volume) node.Top = (volume, symbol);
        }
    }

    public string Best(string prefix)
    {
        Node node = root;
        foreach (char letter in prefix)
        {
            if (!node.Next.TryGetValue(letter, out Node? next)) return "";
            node = next;
        }
        return node.Top.symbol;
    }
}
```
Storing an answer at each node costs memory and makes each query cheap. For the best five suggestions, store a short list instead of one symbol.

## Which fee
medium | 8 | tries, longest prefix
part: The longest rule that fits

`rules` is a table from a prefix to a fee. Write `fee(rules, code)`: the fee of the longest prefix of `code` that has a rule, or -1. There can be many rules, but a code has at most 12 letters. You do not need a trie for this, but do not go through all the rules.

```py starter
def fee(rules, code):
    best = max((p for p in rules if code.startswith(p)), key=len, default=None)
    return -1 if best is None else rules[best]
```
```py tests
rules = {"ES": 5, "ESZ": 4, "ESZ6": 3, "N": 9}
[fee(rules, c) for c in ("ESZ6", "ESZ6C", "ESZ7", "ESH7", "NQ", "CL", "E")] == [3, 3, 4, 5, 9, -1, -1]
fee({"": 1}, "CL") == 1
fee({"": 1, "CL": 2}, "CL") == 2
fee({}, "CL") == -1
many = {f"{i:05}": i for i in range(20000)}
within(0.1, lambda: [fee(many, f"{i:05}XYZ") for i in range(400)])
```
```cpp starter
#include <string>
#include <unordered_map>

int fee(const std::unordered_map<std::string, int>& rules, const std::string& code) {
    return -1;
}
```
```cpp tests
std::unordered_map<std::string, int> rules{{"ES", 5}, {"ESZ", 4}, {"ESZ6", 3}, {"N", 9}};
fee(rules, "ESZ6") == 3
fee(rules, "ESZ6C") == 3
fee(rules, "ESZ7") == 4
fee(rules, "ESH7") == 5
fee(rules, "NQ") == 9
fee(rules, "CL") == -1
fee(rules, "E") == -1
fee({{"", 1}}, "CL") == 1
fee({{"", 1}, {"CL", 2}}, "CL") == 2
fee({}, "CL") == -1
```
```cs starter
int Fee(Dictionary<string, int> rules, string code)
{
    return -1;
}
```
```cs tests
var rules = new Dictionary<string, int> { ["ES"] = 5, ["ESZ"] = 4, ["ESZ6"] = 3, ["N"] = 9 };
Fee(rules, "ESZ6") == 3
Fee(rules, "ESZ6C") == 3
Fee(rules, "ESZ7") == 4
Fee(rules, "ESH7") == 5
Fee(rules, "NQ") == 9
Fee(rules, "CL") == -1
Fee(rules, "E") == -1
Fee(new() { [""] = 1 }, "CL") == 1
Fee(new() { [""] = 1, ["CL"] = 2 }, "CL") == 2
Fee([], "CL") == -1
```

### Question
How many prefixes does a code with 12 letters have? Which one do you ask for first?

### Logic
1. A code with 12 letters has 13 prefixes, with the empty one and the code itself.
2. Ask the table for each of them, from the longest to the shortest. The first hit is the answer.
3. No hit: -1.

### Code
```py
def fee(rules, code):
    for length in range(len(code), -1, -1):
        if code[:length] in rules:
            return rules[code[:length]]
    return -1
```
```cpp
#include <string>
#include <unordered_map>

int fee(const std::unordered_map<std::string, int>& rules, const std::string& code) {
    for (std::string prefix = code;; prefix.pop_back()) {
        if (auto it = rules.find(prefix); it != rules.end()) return it->second;
        if (prefix.empty()) return -1;
    }
}
```
```cs
int Fee(Dictionary<string, int> rules, string code)
{
    for (int length = code.Length; length >= 0; length--)
        if (rules.TryGetValue(code[..length], out int fee)) return fee;
    return -1;
}
```
With short texts, 13 look-ups in a hash table beat the trie. The trie wins when the texts are long, or when making the short copies costs too much.

## Follow the rules
easy | 4 | tries, longest prefix
kind: trace
part: The longest rule that fits

What does this print?

```py trace
rules = {"A": 1, "ABC": 2, "ABCD": 3}
for code in ["ABX", "ABCX", "B"]:
    hits = [rules[code[:n]] for n in range(len(code) + 1) if code[:n] in rules]
    print(hits[-1] if hits else "none")
```
```out
1
2
none
```

### Question
For "ABX": which of its beginnings "", "A", "AB", "ABX" have a rule?

### Logic
1. ABX: only "A" has one.
2. ABCX: "A" and "ABC". The last hit is the longest.
3. B: none.

### Code
There is no rule for "AB", and still the search must go on after it. Stopping at the first gap is a typical mistake.

## How often does the pattern appear
hard | 15 | text search, kmp
part: Do not go back

Each tick is up (`U`) or down (`D`). Write a class `Pattern(p)` with `next(tick)`: it gets one tick of a stream and returns true if the last ticks, this one included, are exactly the pattern. Occurrences can overlap. You may not store the stream, only the pattern, its table and one number. In C++ and C# the method is called `feed` and `Feed`.

```py starter
class Pattern:
    def __init__(self, p):
        self.p = p

    def next(self, tick):
        return False
```
```py tests
def hits(p, stream): m = Pattern(p); return [i for i, t in enumerate(stream) if m.next(t)]
hits("UDU", "UDUDUUDU") == [2, 4, 7]
hits("UU", "UUUU") == [1, 2, 3]
hits("UDUDUU", "UDUDUDUU") == [7]
hits("U", "UDU") == [0, 2]
hits("UUD", "UUUUDUUD") == [4, 7]
hits("UDD", "UUUU") == []
import itertools
all(hits(p, s) == [i for i in range(len(s)) if s[: i + 1].endswith(p)] for p in ("UDUU", "UUDUU", "UDUDU") for s in map("".join, itertools.product("UD", repeat=9)))
```
```cpp starter
#include <string>

class Pattern {
public:
    explicit Pattern(const std::string& p) {}
    bool feed(char tick) { return false; }
};
```
```cpp tests
auto hits = [](const std::string& p, const std::string& s) { Pattern m(p); std::vector<int> r; for (int i = 0; i < static_cast<int>(s.size()); ++i) if (m.feed(s[i])) r.push_back(i); return r; };
hits("UDU", "UDUDUUDU") == {2, 4, 7}
hits("UU", "UUUU") == {1, 2, 3}
hits("UDUDUU", "UDUDUDUU") == {7}
hits("U", "UDU") == {0, 2}
hits("UUD", "UUUUDUUD") == {4, 7}
hits("UDD", "UUUU").empty()
hits("UUDUU", "UUDUUDUUUDUU") == {4, 7, 11}
```
```cs starter
public class Pattern(string p)
{
    public bool Feed(char tick) => false;
}
```
```cs tests
List<int> Hits(string p, string s) { var m = new Pattern(p); var r = new List<int>(); for (int i = 0; i < s.Length; i++) if (m.Feed(s[i])) r.Add(i); return r; }
Hits("UDU", "UDUDUUDU") == [2, 4, 7]
Hits("UU", "UUUU") == [1, 2, 3]
Hits("UDUDUU", "UDUDUDUU") == [7]
Hits("U", "UDU") == [0, 2]
Hits("UUD", "UUUUDUUD") == [4, 7]
Hits("UDD", "UUUU") == []
Hits("UUDUU", "UUDUUDUUUDUU") == [4, 7, 11]
```

### Question
The number you keep is "how many letters of the pattern fit right now". What happens to it when the next letter does not fit? And after a full hit?

### Logic
1. Build the table of the lesson in the constructor. `k` is the number of letters that fit now, at first 0.
2. A new tick: while `k > 0` and the tick is not `p[k]`, set `k = table[k - 1]`.
3. If the tick is `p[k]`, raise `k`.
4. If `k` is the whole length, it is a hit. Set `k = table[k - 1]`, so that overlapping hits are found, and return true.

### Code
```py
class Pattern:
    def __init__(self, p):
        self.p, self.k, self.table = p, 0, [0]
        k = 0
        for i in range(1, len(p)):
            while k and p[i] != p[k]:
                k = self.table[k - 1]
            if p[i] == p[k]:
                k += 1
            self.table.append(k)

    def next(self, tick):
        while self.k and tick != self.p[self.k]:
            self.k = self.table[self.k - 1]
        if tick == self.p[self.k]:
            self.k += 1
        if self.k < len(self.p):
            return False
        self.k = self.table[self.k - 1]
        return True
```
```cpp
#include <string>
#include <vector>

class Pattern {
    std::string p;
    std::vector<size_t> table;
    size_t k = 0;

    size_t step(size_t k, char c) const {
        while (k > 0 && c != p[k]) k = table[k - 1];
        return c == p[k] ? k + 1 : 0;
    }

public:
    explicit Pattern(const std::string& pattern) : p(pattern), table(1, 0) {
        for (size_t i = 1; i < p.size(); ++i) table.push_back(step(table.back(), p[i]));
    }
    bool feed(char tick) {
        k = step(k, tick);
        if (k < p.size()) return false;
        k = table[k - 1];
        return true;
    }
};
```
```cs
public class Pattern
{
    private readonly string p;
    private readonly List<int> table = [0];
    private int k;

    public Pattern(string pattern)
    {
        p = pattern;
        for (int i = 1; i < p.Length; i++) table.Add(Step(table[^1], p[i]));
    }

    private int Step(int k, char c)
    {
        while (k > 0 && c != p[k]) k = table[k - 1];
        return c == p[k] ? k + 1 : 0;
    }

    public bool Feed(char tick)
    {
        k = Step(k, tick);
        if (k < p.Length) return false;
        k = table[k - 1];
        return true;
    }
}
```
The C++ and C# versions show something nice: building the table and searching are the same step. The pattern is searched in itself.

## Read the table
easy | 4 | text search, kmp
kind: number
part: Do not go back
answer: 2
unit: letters

You search for `ABCABD`. The first five letters `ABCAB` fit, but the sixth letter in the text is a `C`. How many letters of the pattern can you count as matched, before you look at this `C` again?

### Question
Which beginning of the pattern is at the same time the end of `ABCAB`?

### Logic
1. The ends of ABCAB: B, AB, CAB, BCAB.
2. Beginnings of the pattern: A, AB, ABC, ABCA.
3. Only AB is in both.

### Code
```py
text = "ABCAB"
print(max(n for n in range(len(text)) if text[:n] == text[len(text) - n:]))
```
Then the `C` is compared with the third letter of the pattern. It fits, so now three letters are matched, and nothing was read twice.

## The piece that comes twice
hard | 13 | rolling hash
part: Compare texts as numbers

A log was partly written twice. Write `repeated(text, m)`: the first place in the text where a piece of `m` letters begins that was already there earlier, or -1. The two pieces may overlap. The text can have 100,000 letters and `m` can be 10,000, so do not compare all pieces letter by letter.

```py starter
def repeated(text, m):
    return -1
```
```py tests
repeated("BUYSELLBUY", 3) == 7
repeated("BUYSELLBUY", 4) == -1
repeated("AAAA", 2) == 1
repeated("ABCABCABC", 3) == 3
repeated("ABC", 5) == -1
repeated("", 1) == -1
import random
random.seed(5)
long = "".join(random.choice("UD") for _ in range(30000))
repeated(long, 4000) == -1
within(1.5, lambda: repeated(long + "-" + long[100:4100], 4000))
repeated(long + "-" + long[100:4100], 4000) == 30001
```
```cpp starter
#include <string>

int repeated(const std::string& text, int m) {
    return -1;
}
```
```cpp tests
repeated("BUYSELLBUY", 3) == 7
repeated("BUYSELLBUY", 4) == -1
repeated("AAAA", 2) == 1
repeated("ABCABCABC", 3) == 3
repeated("ABC", 5) == -1
repeated("", 1) == -1
std::string text;
unsigned x = 5;
for (int i = 0; i < 30000; ++i) { x = x * 1103515245u + 12345u; text += (x >> 16) % 2 ? 'U' : 'D'; }
repeated(text, 4000) == -1
text += "-" + text.substr(100, 4000);
within(150, [&] { repeated(text, 4000); })
repeated(text, 4000) == 30001
```
```cs starter
int Repeated(string text, int m)
{
    return -1;
}
```
```cs tests
Repeated("BUYSELLBUY", 3) == 7
Repeated("BUYSELLBUY", 4) == -1
Repeated("AAAA", 2) == 1
Repeated("ABCABCABC", 3) == 3
Repeated("ABC", 5) == -1
Repeated("", 1) == -1
var random = new Random(5);
string text = string.Concat(Enumerable.Range(0, 30_000).Select(_ => random.Next(2) == 0 ? 'U' : 'D'));
Repeated(text, 4000) == -1
text += "-" + text.Substring(100, 4000);
Within(600, () => Repeated(text, 4000))
Repeated(text, 4000) == 30_001
```

### Question
How can you recognise a piece that you saw earlier without storing the piece itself?

### Logic
1. Go through all windows with a rolling hash as in the lesson.
2. Keep a table: hash to the place where this window began.
3. If a hash is there already, compare the two pieces really. If they are equal, return the new place.
4. If they are different, the hash was an accident. Go on. It is enough to keep the first place for each hash here, because with a large modulus such accidents are very rare.

### Code
```py
def repeated(text, m):
    base, mod = 257, (1 << 61) - 1
    top = pow(base, m - 1, mod)
    seen, h = {}, 0
    for i, ch in enumerate(text):
        if i >= m:
            h = (h - ord(text[i - m]) * top) % mod
        h = (h * base + ord(ch)) % mod
        start = i - m + 1
        if start >= 0:
            first = seen.setdefault(h, start)
            if first != start and text[first:first + m] == text[start:start + m]:
                return start
    return -1
```
```cpp
#include <string>
#include <string_view>
#include <unordered_map>

int repeated(const std::string& text, int m) {
    const unsigned long long base = 257, mod = 1'000'000'007;
    unsigned long long top = 1, h = 0;
    for (int i = 1; i < m; ++i) top = top * base % mod;
    std::unordered_multimap<unsigned long long, int> seen;
    std::string_view view(text);
    for (int i = 0; i < static_cast<int>(text.size()); ++i) {
        if (i >= m) h = (h + mod - static_cast<unsigned char>(text[i - m]) * top % mod) % mod;
        h = (h * base + static_cast<unsigned char>(text[i])) % mod;
        int start = i - m + 1;
        if (start < 0) continue;
        auto [from, to] = seen.equal_range(h);
        for (auto it = from; it != to; ++it)
            if (view.substr(it->second, m) == view.substr(start, m)) return start;
        seen.emplace(h, start);
    }
    return -1;
}
```
```cs
int Repeated(string text, int m)
{
    const ulong b = 257, mod = 1_000_000_007;
    ulong top = 1, h = 0;
    for (int i = 1; i < m; i++) top = top * b % mod;
    var seen = new Dictionary<ulong, List<int>>();
    for (int i = 0; i < text.Length; i++)
    {
        if (i >= m) h = (h + mod - text[i - m] * top % mod) % mod;
        h = (h * b + text[i]) % mod;
        int start = i - m + 1;
        if (start < 0) continue;
        if (!seen.TryGetValue(h, out var places)) seen[h] = places = [];
        foreach (int first in places)
            if (text.AsSpan(first, m).SequenceEqual(text.AsSpan(start, m))) return start;
        places.Add(start);
    }
    return -1;
}
```
Python uses a modulus of 61 bits, where an accident practically never happens. With 30 bits and 30,000 windows it happens in about every third text, so C++ and C# keep all places with the same hash.

## Found by accident
easy | 3 | rolling hash
kind: choice
part: Compare texts as numbers

A tool searches for a pattern with a rolling hash and reports a hit whenever the two hashes are equal. Once a week it reports a place where the pattern is not. What is missing?

```choices
- A larger alphabet | The letters are not the problem, two texts have the same number.
+ A comparison of the letters after an equal hash | Equal texts have equal hashes, but not the other way round.
- A sorted text | Sorting would destroy the text.
- A second pass from the end to the start | The same accident would happen again.
```

### Question
Does an equal hash prove that the texts are equal?

### Logic
1. There are far more texts than hash values, so some must share one.
2. A different hash proves "different". An equal hash only says "look closer".

### Code
The comparison costs m steps, but it only happens on hits. So the search stays O(n + m) in practice.
