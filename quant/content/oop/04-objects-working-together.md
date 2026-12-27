---
title: Objects that work together
about: Build larger things out of smaller ones, and decide who owns whom and who only knows whom
minutes: 30
---
One class is easy. Real programs have dozens, and the interesting question is how they are connected. A portfolio **has** positions. An order **knows** its client. A desk **uses** a price feed. This lesson shows these connections, and how to get from a written task to classes.

## An object made of objects

A field may be an object of another class. The larger object then hands work on to the smaller ones:

```cpp run
#include <iostream>
#include <string>
#include <vector>

class Position {
    std::string symbol_;
    int quantity_;
    double price_;
public:
    Position(std::string s, int q, double p) : symbol_(s), quantity_(q), price_(p) {}
    double value() const { return quantity_ * price_; }
};

class Portfolio {
    std::vector<Position> positions_;
public:
    void add(const Position& p) { positions_.push_back(p); }
    double value() const {
        double sum = 0;
        for (const Position& p : positions_) sum += p.value();
        return sum;
    }
};

int main() {
    Portfolio mine;
    mine.add(Position("AAPL", 10, 200));
    mine.add(Position("MSFT", 5, 400));
    std::cout << mine.value() << "\n";
}
```
```out
4000
```
```cs run same
var mine = new Portfolio();
mine.Add(new Position("AAPL", 10, 200));
mine.Add(new Position("MSFT", 5, 400));
Console.WriteLine(mine.Value);

class Position(string symbol, int quantity, decimal price)
{
    public string Symbol => symbol;
    public decimal Value => quantity * price;
}

class Portfolio
{
    readonly List<Position> positions = [];
    public void Add(Position p) => positions.Add(p);
    public decimal Value
    {
        get
        {
            decimal sum = 0;
            foreach (var p in positions) sum += p.Value;
            return sum;
        }
    }
}
```
```out
4000
```
```py run same
class Position:
    def __init__(self, symbol, quantity, price):
        self.symbol = symbol
        self._quantity = quantity
        self._price = price

    @property
    def value(self):
        return self._quantity * self._price

class Portfolio:
    def __init__(self):
        self._positions = []

    def add(self, position):
        self._positions.append(position)

    @property
    def value(self):
        return sum(p.value for p in self._positions)

mine = Portfolio()
mine.add(Position("AAPL", 10, 200))
mine.add(Position("MSFT", 5, 400))
print(mine.value)
```
```out
4000
```

The portfolio does not know how a position works out its value. It only asks. If a position later has a currency as well, only `Position` changes. Building larger objects from smaller ones is called **composition**, and it is the most important tool in OOP. More important than inheritance, which comes next and gets more attention than it deserves.

## Own it or only know it

Two kinds of "has" look alike and are very different:

| | It owns it | It only knows it |
|---|---|---|
| Example | A portfolio and its positions | An order and its client |
| If the larger one goes | the parts go with it | the other one lives on |
| Shared with others | no | yes, one client has many orders |
| In C++ | a field of that type, a `vector` of them, `unique_ptr` | a reference or a plain pointer |
| In C# and Python | a private field nobody else gets | a field with a reference that others have too |

In C++ you write down the difference, and it matters: if you store a client **by value** in each order, each order has its own copy, and a change of the address reaches none of them.

```cpp run
#include <iostream>
#include <string>

struct Client { std::string city; };

class Order {
    const Client& client_;
public:
    explicit Order(const Client& c) : client_(c) {}
    std::string ship_to() const { return client_.city; }
};

int main() {
    Client mia{"Rome"};
    Order a(mia), b(mia);
    mia.city = "Oslo";
    std::cout << a.ship_to() << " " << b.ship_to() << "\n";
}
```
```out
Oslo Oslo
```
```cs run same
var mia = new Client { City = "Rome" };
var a = new Order(mia);
var b = new Order(mia);
mia.City = "Oslo";
Console.WriteLine($"{a.ShipTo} {b.ShipTo}");

class Client
{
    public string City = "";
}

class Order(Client client)
{
    public string ShipTo => client.City;
}
```
```out
Oslo Oslo
```
```py run same
class Client:
    def __init__(self, city):
        self.city = city

class Order:
    def __init__(self, client):
        self._client = client

    @property
    def ship_to(self):
        return self._client.city

mia = Client("Rome")
a, b = Order(mia), Order(mia)
mia.city = "Oslo"
print(a.ship_to, b.ship_to)
```
```out
Oslo Oslo
```

The price in C++: you must make sure that the client lives longer than the orders. A reference to a client that is gone is one of the worst mistakes there is. In C# and Python the client is kept alive as long as an order knows it.

## From a text to classes

You get a task in words. This is how you find the classes:

1. **Underline the nouns.** They are candidates for classes or fields. A noun with data and behaviour of its own becomes a class. A noun with one simple value becomes a field.
2. **Underline the verbs.** They become methods. Put each into the class that has the data for it.
3. **Write the sentence that is always true** for each class.
4. **Draw the arrows**: who has whom, who knows whom. Avoid arrows in both directions.

"A client places orders. Each order has a symbol, a quantity and a price. A client may not have more than 10,000 dollars in open orders."

- Classes: `Client`, `Order`. Fields: symbol, quantity, price.
- Verb: place. It belongs to `Client`, because the client has the list and the limit.
- Always true: the sum of the open orders of a client is at most 10,000.

## Ask, do not reach through

Compare the two lines:

```
client.orders()[3].price().cents()      reaches through three objects
client.price_of(3)                      asks the one you know
```

The first line knows how a client stores its orders, how an order stores its price, and how a price is built. If any of the three changes, this line breaks, and there may be a hundred of them. So **talk to your neighbours only**, not to the neighbours of your neighbours. The rule has the name "Law of Demeter".

## In Python: copies of nested objects

In Python every variable, every field and every place in a list holds only an arrow to an object. So "own" and "know" look the same in the code, and you have to take care yourself. It gets interesting when you copy something that contains other objects:

```py run
import copy

class Book:
    def __init__(self):
        self.rows = [[100, 5], [101, 7]]

a = Book()
flat = copy.copy(a)
deep = copy.deepcopy(a)
a.rows[0][1] = 99
a.rows.append([102, 1])
print(flat.rows)
print(deep.rows)
```
```out
[[100, 99], [101, 7], [102, 1]]
[[100, 5], [101, 7]]
```

- `copy.copy` makes a new outer object, but its fields point to the **same** inner objects. Both books share one list. This is a shallow copy.
- `copy.deepcopy` copies everything, as deep as it goes. Safe, and slow for large objects.
- `list(x)` and `x[:]` are shallow too: a new list with the same objects in it.

The same trap once more, without any copy: `grid = [[0] * 3] * 2` gives you two arrows to one single row. Write `[[0] * 3 for _ in range(2)]`.

# Practice

## Own or know
easy | 4 | composition, ownership
kind: match
part: Own it or only know it
labels: owns | knows

Does the first one own the second one, or does it only know it?

```pairs
An order book and the price levels in it => owns | Without the book the levels make no sense
A trade and the trader who made it => knows | The trader exists without the trade, and has many more
A car and its engine in a workshop program => owns | It belongs to this one car
A strategy and the market data feed that all strategies use => knows | One feed for many, and it lives on when a strategy ends
A report and the lines of text in it => owns | They are made for this report
A child window and the main window it was opened from => knows | The main window was there before
```

### Question
If the first one disappears, does the second one have to go as well?

### Logic
1. If it goes too, and nobody else uses it: owns.
2. If it lives on, or is shared: knows.

### Code
UML drawings use a filled diamond for "owns" and an empty one or a plain arrow for "knows". In an interview, a sentence is enough.

## Copy of a client
medium | 5 | composition, copies
kind: trace
part: Own it or only know it

What does this C++ program print?

```cpp trace
#include <iostream>

struct Limit { int max; };

class A {
    Limit limit_;
public:
    explicit A(Limit l) : limit_(l) {}
    int max() const { return limit_.max; }
};

class B {
    const Limit& limit_;
public:
    explicit B(const Limit& l) : limit_(l) {}
    int max() const { return limit_.max; }
};

int main() {
    Limit l{100};
    A a(l);
    B b(l);
    l.max = 50;
    std::cout << a.max() << " " << b.max() << "\n";
}
```
```out
100 50
```

### Question
Which of the two classes has a Limit of its own?

### Logic
1. A has a field of the type Limit. It was filled with a copy.
2. B has only a reference to the one in main.
3. The change to 50 is seen by B only.

### Code
Neither is wrong. Ask whether later changes should arrive. A risk limit that is lowered during the day must arrive at once.

## A team and its members
easy | 7 | composition, loops
part: An object made of objects

`Trader` is given. Write a class `Team` that holds traders. `add(trader)` adds one, `total()` gives the sum of all results, and `best()` gives the name of the trader with the highest result, or an empty text when there is nobody. With equal results, the first one added wins. In C#: `Add`, `Total`, `Best`.

```cpp given
#include <string>
#include <vector>

class Trader {
    std::string name_;
    int result_;
public:
    Trader(std::string name, int result) : name_(name), result_(result) {}
    const std::string& name() const { return name_; }
    int result() const { return result_; }
};
```
```cpp head
class Team {
public:
    void add(const Trader& t);
    int total() const;
    std::string best() const;
};
```
```cpp tests
Team d;
d.best() == ""
d.total() == 0
d.add(Trader("Mia", 50));
d.add(Trader("Ben", 80));
d.add(Trader("Asha", 80));
d.total() == 210
d.best() == "Ben"
Team e;
e.add(Trader("Noor", -10));
e.best() == "Noor"
```
```cs given
public class Trader(string name, int result)
{
    public string Name => name;
    public int Result => result;
}
```
```cs head
public class Team
{
    public void Add(Trader t) { ... }
    public int Total => ...;
    public string Best => ...;
}
```
```cs tests
var d = new Team();
d.Best == ""
d.Total == 0
d.Add(new Trader("Mia", 50));
d.Add(new Trader("Ben", 80));
d.Add(new Trader("Asha", 80));
d.Total == 210
d.Best == "Ben"
var e = new Team();
e.Add(new Trader("Noor", -10));
e.Best == "Noor"
```

```py given
class Trader:
    def __init__(self, name, result):
        self._name = name
        self._result = result

    def name(self):
        return self._name

    def result(self):
        return self._result
```

```py head
class Team:
    def add(self, trader): ...
    def total(self): ...
    def best(self): ...
```

```py tests
d = Team()
d.best() == ""
d.total() == 0
d.add(Trader("Mia", 50))
d.add(Trader("Ben", 80))
d.add(Trader("Asha", 80))
d.total() == 210
d.best() == "Ben"
e = Team()
e.add(Trader("Noor", -10))
e.best() == "Noor"
```

### Question
Which two of the five loops do you need? What is the start value for the best one, if all results are negative?

### Logic
1. Keep a private list of traders.
2. `total` is a sum over all results.
3. `best` starts with the first trader, not with 0, and replaces it only for a **higher** result.

### Code
```cpp
class Team {
    std::vector<Trader> traders_;

public:
    void add(const Trader& t) { traders_.push_back(t); }

    int total() const {
        int sum = 0;
        for (const Trader& t : traders_) sum += t.result();
        return sum;
    }

    std::string best() const {
        if (traders_.empty()) return "";
        const Trader* best = &traders_[0];
        for (const Trader& t : traders_) {
            if (t.result() > best->result()) best = &t;
        }
        return best->name();
    }
};
```
```cs
public class Team
{
    readonly List<Trader> traders = [];

    public void Add(Trader t) => traders.Add(t);

    public int Total
    {
        get
        {
            int sum = 0;
            foreach (var t in traders) sum += t.Result;
            return sum;
        }
    }

    public string Best
    {
        get
        {
            Trader? best = null;
            foreach (var t in traders)
            {
                if (best == null || t.Result > best.Result) best = t;
            }
            return best?.Name ?? "";
        }
    }
}
```
```py
class Team:
    def __init__(self):
        self._traders = []

    def add(self, trader):
        self._traders.append(trader)

    def total(self):
        return sum(t.result() for t in self._traders)

    def best(self):
        best = None
        for t in self._traders:
            if best is None or t.result() > best.result():
                best = t
        return best.name() if best else ""
```
The team never touches the inside of a trader. It asks for the result and for the name, and that is all it knows.

## Money moves between accounts
medium | 9 | composition, references
part: An object made of objects

`Account` is given. Write a class `Bank` that owns accounts and finds them by number. `open(number, balance)` makes an account. `transfer(from, to, amount)` moves money and gives `true`. If one of the two does not exist, or there is not enough money, nothing changes and it gives `false`. `balance(number)` gives the balance, or -1 when there is no such account. In C#: `Open`, `Transfer`, `Balance`.

```cpp given
#include <unordered_map>

class Account {
    int balance_;
public:
    explicit Account(int balance = 0) : balance_(balance) {}
    int balance() const { return balance_; }
    void deposit(int amount) { balance_ += amount; }
    bool withdraw(int amount) {
        if (amount <= 0 || amount > balance_) return false;
        balance_ -= amount;
        return true;
    }
};
```
```cpp head
class Bank {
public:
    void open(int number, int balance);
    bool transfer(int from, int to, int amount);
    int balance(int number) const;
};
```
```cpp tests
Bank b;
b.open(1, 100);
b.open(2, 0);
b.transfer(1, 2, 60) == true
b.balance(1) == 40
b.balance(2) == 60
b.transfer(1, 2, 41) == false
b.balance(1) == 40
b.transfer(1, 9, 10) == false
b.balance(1) == 40
b.balance(9) == -1
b.transfer(9, 1, 10) == false
```
```cs given
public class Account(int balance)
{
    public int Balance { get; private set; } = balance;
    public void Deposit(int amount) => Balance += amount;
    public bool Withdraw(int amount)
    {
        if (amount <= 0 || amount > Balance) return false;
        Balance -= amount;
        return true;
    }
}
```
```cs head
public class Bank
{
    public void Open(int number, int balance) { ... }
    public bool Transfer(int from, int to, int amount) { ... }
    public int Balance(int number) { ... }
}
```
```cs tests
var b = new Bank();
b.Open(1, 100);
b.Open(2, 0);
b.Transfer(1, 2, 60) == true
b.Balance(1) == 40
b.Balance(2) == 60
b.Transfer(1, 2, 41) == false
b.Balance(1) == 40
b.Transfer(1, 9, 10) == false
b.Balance(1) == 40
b.Balance(9) == -1
b.Transfer(9, 1, 10) == false
```

```py given
class Account:
    def __init__(self, balance=0):
        self._balance = balance

    def balance(self):
        return self._balance

    def deposit(self, amount):
        self._balance += amount

    def withdraw(self, amount):
        if amount <= 0 or amount > self._balance:
            return False
        self._balance -= amount
        return True
```

```py head
class Bank:
    def open(self, number, balance): ...
    def transfer(self, source, target, amount): ...
    def balance(self, number): ...
```

```py tests
b = Bank()
b.open(1, 100)
b.open(2, 0)
b.transfer(1, 2, 60) == True
b.balance(1) == 40
b.balance(2) == 60
b.transfer(1, 2, 41) == False
b.balance(1) == 40
b.transfer(1, 9, 10) == False
b.balance(1) == 40
b.balance(9) == -1
b.transfer(9, 1, 10) == False
```

### Question
Which structure finds an account by its number at once? What must be checked before the first cent moves?

### Logic
1. A dictionary from the number to the account.
2. Find both accounts first. If one is missing, return false.
3. `withdraw` checks the money by itself. Only if it says true, deposit on the other side.

### Code
```cpp
class Bank {
    std::unordered_map<int, Account> accounts_;

public:
    void open(int number, int balance) { accounts_[number] = Account(balance); }

    bool transfer(int from, int to, int amount) {
        auto a = accounts_.find(from), b = accounts_.find(to);
        if (a == accounts_.end() || b == accounts_.end()) return false;
        if (!a->second.withdraw(amount)) return false;
        b->second.deposit(amount);
        return true;
    }

    int balance(int number) const {
        auto a = accounts_.find(number);
        return a == accounts_.end() ? -1 : a->second.balance();
    }
};
```
```cs
public class Bank
{
    readonly Dictionary<int, Account> accounts = [];

    public void Open(int number, int balance) => accounts[number] = new Account(balance);

    public bool Transfer(int from, int to, int amount)
    {
        if (!accounts.TryGetValue(from, out var a) || !accounts.TryGetValue(to, out var b)) return false;
        if (!a.Withdraw(amount)) return false;
        b.Deposit(amount);
        return true;
    }

    public int Balance(int number) => accounts.TryGetValue(number, out var a) ? a.Balance : -1;
}
```
```py
class Bank:
    def __init__(self):
        self._accounts = {}

    def open(self, number, balance):
        self._accounts[number] = Account(balance)

    def transfer(self, source, target, amount):
        a, b = self._accounts.get(source), self._accounts.get(target)
        if a is None or b is None:
            return False
        if not a.withdraw(amount):
            return False
        b.deposit(amount)
        return True

    def balance(self, number):
        a = self._accounts.get(number)
        return -1 if a is None else a.balance()
```
If you withdraw first and look for the receiver afterwards, money disappears when the receiver does not exist. The eighth and ninth check find that.

## Which nouns become classes
easy | 5 | design
kind: match
part: From a text to classes
labels: class | field | method

"A library lends books. Each book has a title. A member can borrow a book and give it back. A member may have three books at most." What does each word become?

```pairs
book => class | It has data and a state: lent or not
title => field | One simple text of a book
member => class | It has a list of books and a limit
borrow => method | A verb
three at most => field | A number that belongs to the member, checked in borrow
give back => method | A verb
library => class | It has the books and the members
```

### Question
Does the word have data and behaviour of its own, is it one simple value, or does it do something?

### Logic
1. Verbs are methods.
2. Nouns with several pieces of data, or a rule, are classes.
3. Nouns with one simple value are fields.

### Code
Beginners often make too many classes. A class `Title` with one text in it brings nothing, unless titles have rules of their own.

## Members and books
medium | 11 | design, composition
part: From a text to classes

Build the library from the last question in a small form. `Book` has a title and knows whether it is lent. `Member` can `borrow(book)` and `give_back(book)`. Borrowing works only if the book is free and the member has fewer than three books, giving back only if this member has the book. Both give `true` or `false`. `Member::count()` gives the number of borrowed books, `Book::lent()` says whether the book is lent. In C#: `Borrow`, `GiveBack`, `Count`, `Lent`.

```cpp given
#include <algorithm>
#include <string>
#include <vector>
```
```cpp head
class Book {
public:
    explicit Book(std::string title);
    bool lent() const;
};
class Member {
public:
    bool borrow(Book& b);
    bool give_back(Book& b);
    int count() const;
};
```
```cpp tests
Book a("A"), b("B"), c("C"), d("D");
Member mia, ben;
mia.borrow(a) == true
a.lent() == true
ben.borrow(a) == false
ben.give_back(a) == false
a.lent() == true
mia.borrow(b) == true
mia.borrow(c) == true
mia.borrow(d) == false
d.lent() == false
mia.count() == 3
mia.give_back(a) == true
a.lent() == false
ben.borrow(a) == true
mia.count() == 2
```
```cs head
public class Book
{
    public Book(string title) { ... }
    public bool Lent { get; }
}
public class Member
{
    public bool Borrow(Book b) { ... }
    public bool GiveBack(Book b) { ... }
    public int Count => ...;
}
```
```cs tests
Book a = new("A"), b = new("B"), c = new("C"), d = new("D");
Member mia = new(), ben = new();
mia.Borrow(a) == true
a.Lent == true
ben.Borrow(a) == false
ben.GiveBack(a) == false
a.Lent == true
mia.Borrow(b) == true
mia.Borrow(c) == true
mia.Borrow(d) == false
d.Lent == false
mia.Count == 3
mia.GiveBack(a) == true
a.Lent == false
ben.Borrow(a) == true
mia.Count == 2
```

```py head
class Book:
    def __init__(self, title): ...
    def lent(self): ...

class Member:
    def borrow(self, book): ...
    def give_back(self, book): ...
    def count(self): ...
```

```py tests
a, b, c, d = Book("A"), Book("B"), Book("C"), Book("D")
mia, ben = Member(), Member()
mia.borrow(a) == True
a.lent() == True
ben.borrow(a) == False
ben.give_back(a) == False
a.lent() == True
mia.borrow(b) == True
mia.borrow(c) == True
mia.borrow(d) == False
d.lent() == False
mia.count() == 3
mia.give_back(a) == True
a.lent() == False
ben.borrow(a) == True
mia.count() == 2
```

### Question
Who owns the books, the member or somebody else? What does a member have to store to know which books it has?

### Logic
1. The member only **knows** the books. In C++ that is a list of pointers, in C# and Python a list of references.
2. The book has two small methods of its own, such as `take()` and `put_back()`, that change its state.
3. `borrow`: check the number, then ask the book. `give_back`: look for the book in the own list first.

### Code
```cpp
class Book {
    std::string title_;
    bool lent_ = false;

public:
    explicit Book(std::string title) : title_(title) {}
    bool lent() const { return lent_; }

    bool take() {
        if (lent_) return false;
        lent_ = true;
        return true;
    }
    void put_back() { lent_ = false; }
};

class Member {
    std::vector<Book*> books_;

public:
    bool borrow(Book& b) {
        if (count() >= 3 || !b.take()) return false;
        books_.push_back(&b);
        return true;
    }

    bool give_back(Book& b) {
        auto it = std::find(books_.begin(), books_.end(), &b);
        if (it == books_.end()) return false;
        books_.erase(it);
        b.put_back();
        return true;
    }

    int count() const { return books_.size(); }
};
```
```cs
public class Book(string title)
{
    public string Title => title;
    public bool Lent { get; private set; }

    public bool Take()
    {
        if (Lent) return false;
        Lent = true;
        return true;
    }

    public void PutBack() => Lent = false;
}

public class Member
{
    readonly List<Book> books = [];
    public int Count => books.Count;

    public bool Borrow(Book b)
    {
        if (books.Count >= 3 || !b.Take()) return false;
        books.Add(b);
        return true;
    }

    public bool GiveBack(Book b)
    {
        if (!books.Remove(b)) return false;
        b.PutBack();
        return true;
    }
}
```
```py
class Book:
    def __init__(self, title):
        self.title = title
        self._lent = False

    def lent(self):
        return self._lent

    def take(self):
        if self._lent:
            return False
        self._lent = True
        return True

    def put_back(self):
        self._lent = False


class Member:
    def __init__(self):
        self._books = []

    def borrow(self, book):
        if len(self._books) >= 3 or not book.take():
            return False
        self._books.append(book)
        return True

    def give_back(self, book):
        if book not in self._books:
            return False
        self._books.remove(book)
        book.put_back()
        return True

    def count(self):
        return len(self._books)
```
Look at the order in `borrow`: the number is checked before the book is taken. The other way round, a full member would mark the book as lent and then refuse it. This task, a little larger, is a real design question in interviews.

## The long arm
easy | 4 | design
kind: choice
part: Ask, do not reach through

A line in your report says `desk.traders()[0].account().balance()`. What is the best improvement?

```choices
+ A method on the desk, such as desk.balance_of_first_trader() | The report only knows the desk. How the desk finds the answer is its own business
- Make balance a public field to save the last brackets | The line still knows the inside of three classes, and the balance is now unprotected
- Store the trader in a variable first and go on from there | It is shorter to read, but it depends on the same three classes
- Copy the balance into the desk every evening | Then there are two balances, and one of them is old
```

### Question
How many classes does the line have to know? How many would be enough?

### Logic
1. It knows how a desk stores traders, how a trader stores the account, and how an account gives its balance.
2. Only the desk is its neighbour.
3. So the desk should answer the question.

### Code
Count the dots. `list.sort().take(3)` is fine, because each step gives the same kind of thing. It gets bad when each dot leads into another class.

## Reach through, or ask
medium | 7 | design, encapsulation
part: Ask, do not reach through

The function `can_trade` reaches deep into a client. Give `Client` a method `can_pay(amount)`, which says whether balance plus credit covers the amount and the client is not blocked. Then write `can_trade(client, amount)` with only one call. Write both, the class and the function. The constructor takes the balance, the credit and whether the client is blocked. In C#: `CanPay` and `CanTrade`.

```cpp head
class Client {
public:
    Client(int balance, int credit, bool blocked);
    bool can_pay(int amount) const;
};
bool can_trade(const Client& c, int amount);
```
```cpp tests
Client c(100, 50, false);
can_trade(c, 150) == true
can_trade(c, 151) == false
c.can_pay(100) == true
can_trade(Client(1000, 0, true), 1) == false
can_trade(Client(0, 0, false), 0) == true
```
```cs head
bool CanTrade(Client c, int amount)

public class Client
{
    public Client(int balance, int credit, bool blocked) { ... }
    public bool CanPay(int amount) { ... }
}
```
```cs tests
var c = new Client(100, 50, false);
CanTrade(c, 150) == true
CanTrade(c, 151) == false
c.CanPay(100) == true
CanTrade(new Client(1000, 0, true), 1) == false
CanTrade(new Client(0, 0, false), 0) == true
```

```py head
class Client:
    def __init__(self, balance, credit, blocked): ...
    def can_pay(self, amount): ...

def can_trade(client, amount): ...
```

```py tests
c = Client(100, 50, False)
can_trade(c, 150) == True
can_trade(c, 151) == False
c.can_pay(100) == True
can_trade(Client(1000, 0, True), 1) == False
can_trade(Client(0, 0, False), 0) == True
```

### Question
Which of the three values does the function need to see? And which does the client keep to itself?

### Logic
1. The client has all three values, so the whole question belongs there.
2. The function only passes the question on.
3. No getter for balance, credit or blocked is needed at all.

### Code
```cpp
class Client {
    int balance_, credit_;
    bool blocked_;

public:
    Client(int balance, int credit, bool blocked) : balance_(balance), credit_(credit), blocked_(blocked) {}
    bool can_pay(int amount) const { return !blocked_ && balance_ + credit_ >= amount; }
};

bool can_trade(const Client& c, int amount) {
    return c.can_pay(amount);
}
```
```cs
bool CanTrade(Client c, int amount) => c.CanPay(amount);

public class Client(int balance, int credit, bool blocked)
{
    public bool CanPay(int amount) => !blocked && balance + credit >= amount;
}
```
```py
class Client:
    def __init__(self, balance, credit, blocked):
        self._balance = balance
        self._credit = credit
        self._blocked = blocked

    def can_pay(self, amount):
        return not self._blocked and self._balance + self._credit >= amount


def can_trade(client, amount):
    return client.can_pay(amount)
```
Next month there may be a new rule, for example a limit per day. It goes into `can_pay`, and every caller has it at once.

## Two rows or one
easy | 4 | copies, python
kind: trace
part: In Python: copies of nested objects

What does this print?

```py trace
class Level:
    def __init__(self, size):
        self.size = size

a = [Level(1), Level(2)]
b = list(a)
b[0].size = 10
b[1] = Level(20)
b.append(Level(30))
print(len(a), a[0].size, a[1].size)
```
```out
2 10 2
```

### Question
Draw list a, list b and the objects. Which of the three lines changes an object, and which ones only change list b?

### Logic
1. b is a list of its own with arrows to the same two objects.
2. `b[0].size = 10` goes along the arrow and changes the object. a sees it.
3. `b[1] = ...` and `append` change only list b.

### Code
Ask of each line: do I follow an arrow and change what is there, or do I put a new arrow somewhere? Only the first one is seen by others.

## A picture of the book
medium | 7 | copies, python
part: In Python: copies of nested objects

Write a class `Holdings`. `set(symbol, quantity, price)` stores a position, `quantity(symbol)` gives its quantity, or 0. `snapshot()` gives a dictionary such as `{"AAPL": [10, 200]}` which stays as it is, whatever happens to the holdings later, and whatever the caller does with it must not change the holdings either.

```py head
class Holdings:
    def set(self, symbol, quantity, price): ...
    def quantity(self, symbol): ...
    def snapshot(self): ...
```
```py tests
h = Holdings()
h.quantity("AAPL") == 0
h.set("AAPL", 10, 200)
h.set("MSFT", 5, 400)
s = h.snapshot()
s == {"AAPL": [10, 200], "MSFT": [5, 400]}
s["AAPL"][0] = 999
s.clear()
h.quantity("AAPL") == 10
later = h.snapshot()
h.set("AAPL", 11, 201)
later["AAPL"] == [10, 200]
h.snapshot()["AAPL"] == [11, 201]
```

### Question
How many layers does the result have? Which of them does `dict(...)` copy?

### Logic
1. The outer layer is a dictionary, the inner ones are lists.
2. `dict(x)` copies only the outer layer.
3. Copy each list as well, or use `copy.deepcopy`.

### Code
```py
class Holdings:
    def __init__(self):
        self._rows = {}

    def set(self, symbol, quantity, price):
        self._rows[symbol] = [quantity, price]

    def quantity(self, symbol):
        return self._rows[symbol][0] if symbol in self._rows else 0

    def snapshot(self):
        return {symbol: list(row) for symbol, row in self._rows.items()}
```
If the inner values were tuples, `dict(self._rows)` would be enough, because nobody can change a tuple. That is one more reason to like objects that never change.
