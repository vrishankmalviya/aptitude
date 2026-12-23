/* The C# engine under Node: what it prints, how it reports mistakes, and that no broken program looks like a success. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { toText } from '../js/run/text.js';
import { cs } from '../tools/engines.mjs';
import { cppTests } from '../js/run/check.hpp.js';

let engine = await cs();
const run = async (code, given = '') => { const r = await engine.run({ code, q: { given: { cs: given } } }); if (r.broken) engine = await cs(); return toText(r.out, 'cs'); };
const check = async (code, tests, given = '', more = {}) => { const r = await engine.check({ code, q: { given: { cs: given }, tests: { cs: tests }, ...more } }); if (r.broken) engine = await cs(); return r; };
const passed = (r) => !r.error && r.checks.length > 0 && r.checks.every((c) => c.ok);

test('runs statements, a Main method and async code', async () => {
  assert.equal(await run('Console.Write("a");\nConsole.WriteLine($"{1234.5m:N2} {0.1 + 0.2}");'), 'a1,234.50 0.30000000000000004');
  assert.equal(await run('class P { static async Task<int> Main(string[] a) { await Task.Delay(1); Console.WriteLine(a.Length); return 3; } }'), '0');
  assert.equal(await run('using System.Threading.Channels;\nvar c = Channel.CreateBounded<int>(1);\nvar p = Task.Run(async () => { for (int i = 0; i < 3; i++) await c.Writer.WriteAsync(i); c.Writer.Complete(); });\nawait foreach (var x in c.Reader.ReadAllAsync()) Console.Write(x);\nawait p;'), '012');
  assert.equal(await run('using System.Threading.Channels;\nvar c = Channel.CreateUnbounded<int>(); c.Writer.TryWrite(4); Console.Write(await c.Reader.ReadAsync());\nParallel.For(0, 3, i => Console.Write(i)); System.Linq.Expressions.Expression<Func<int, int>> e = x => x + 1; Console.Write(e.Compile()(1)); dynamic d = 5; Console.Write(d + 1);\nConsole.Write(System.Text.Json.JsonSerializer.Serialize(new { a = 1 })); Console.Write(Convert.ToHexString(System.Security.Cryptography.SHA256.HashData("a"u8))[..4]);'), '401226{"a":1}CA97');
  assert.equal(await run('Console.WriteLine(new T(1, "x"));', 'record T(int A, string B);'), 'T { A = 1, B = x }');
  assert.match(await run('int Twice(int x) => 2 * x;'), /Nothing calls your code yet/); assert.match(await run('namespace A;\npublic class B { }'), /Nothing calls your code yet/);
  assert.equal(await run('Console.WriteLine(TimeZoneInfo.FindSystemTimeZoneById("America/New_York").GetUtcOffset(new DateTime(2026, 7, 1)));'), '-04:00:00');
});
test('names the line of a mistake', async () => {
  assert.equal(await run('int x = "a";\nConsole.WriteLine(y);'), "line 1: Cannot implicitly convert type 'string' to 'int'. (CS0029)\nline 2: The name 'y' does not exist in the current context. (CS0103)");
  assert.equal(await run('Console.WriteLine(1)\n'), 'line 1: ; expected. (CS1002)'); assert.match(await run('class A { }\nConsole.WriteLine(1);'), /^line 2: Top-level statements must precede/);
  assert.equal(await run('int At(int[] a, int i)\n{\n    return a[i];\n}\nConsole.WriteLine("go");\nConsole.WriteLine(At([1, 2], 2));'), 'go\nUnhandled exception. IndexOutOfRangeException: Index was outside the bounds of the array.\n   at line 3\n   at line 6');
  assert.match(await run('string? s = null;\nConsole.WriteLine(s.Length);'), /^line 2: warning: Dereference of a possibly null reference\. \(CS8602\)\nUnhandled exception\. NullReferenceException: .*\n   at line 2$/);
});
test('explains what a page cannot do', async () => {
  assert.match(await run('new Thread(() => { }).Start();'), /cannot start threads of its own/); assert.match(await run('var t = Task.Delay(20);\nt.Wait();'), /blocks the only thread/);
});
test('survives a stack overflow and endless printing', async () => {
  assert.match(await run('int F(int n)\n{\n    return n + F(n + 1);\n}\nConsole.WriteLine(F(1));'), /Stack overflow: the recursion never stops\.$/); assert.equal(await run('Console.WriteLine("back");'), 'back');
  assert.match(await run('while (true) Console.WriteLine("0123456789012345678901234567890123456789012345678901234567890123456789");'), /it printed more than 400,000 characters\.$/); assert.equal(await run('Console.WriteLine("back");'), 'back');
});
const BOOK = 'record Trade(string Symbol, int Quantity, decimal Price);', GOOD = `decimal Total(List<Trade> t)
{
    ArgumentNullException.ThrowIfNull(t);
    return t.Sum(x => x.Price * x.Quantity);
}
IEnumerable<string> Names(List<Trade> t) => t.Select(x => x.Symbol);
Dictionary<string, int> Counts(List<Trade> t) => t.ToDictionary(x => x.Symbol, x => x.Quantity);
async Task<int> Later(int n) { Console.WriteLine("later"); await Task.Yield(); return n; }
(int, string) Pair() => (1, "a");`, TESTS = `var book = new List<Trade> { new("AAPL", 2, 10.5m), new("MSFT", 1, 5m) };
Total(book) == 26m   // price times quantity
Names(book) == ["AAPL", "MSFT"]
Counts(book) == new Dictionary<string, int> { ["MSFT"] = 1, ["AAPL"] = 2 }
Total([]) == 0
Throws<ArgumentNullException>(() => Total(null!))
await Later(3) == 3
Near(0.1 + 0.2, 0.3)
Printed(() => Console.WriteLine("hi")) == "hi"
Within(500, () => Total(book))
AllocatedBy(() => { var a = new int[1000]; }) >= 4000
book[0] with { Quantity = 3 } == new Trade("AAPL", 3, 10.5m)
Pair() == (1, "a")`;
test('checks an answer', async () => {
  const good = await check(GOOD, TESTS, BOOK); assert.deepEqual(good.checks.filter((c) => !c.ok), []); assert.equal(good.checks.length, 12); assert.equal(good.checks[0].note, 'price times quantity');
  const bad = await check(GOOD.replace('x.Price * x.Quantity', 'x.Price').replace('return n;', 'throw new Exception("no");').replace('ArgumentNullException.ThrowIfNull(t);', ''), TESTS, BOOK), no = bad.checks.filter((c) => !c.ok);
  assert.deepEqual(no.map((c) => [c.label, c.got, c.want, c.error]), [['Total(book)', '15.5m', '26m', undefined], ['await Later(3)', '', '', 'threw Exception: no']]); assert.equal(bad.checks[5].printed, 'later\n');
  assert.ok(passed(await check('namespace Desk.Orders;\npublic class Book\n{\n    public int Count { get; private set; }\n    public void Add() => Count++;\n    public static int Twice(int x) => 2 * x;\n}', 'var b = new Book();\nb.Add();\nb.Count == 1\nTwice(4) == 8')));
});
test('nothing that ends early counts as solved', async () => {
  for (const [code, why] of [['int F(int n) => 3;\nreturn;', /ended before it reached/], ['int F(int n) => n + F(n + 1);', /Stack overflow/], ['int F(int n) => throw new Exception("x");', /threw Exception: x/], ['int F(int n) { Environment.Exit(0); return 3; }', /Environment\.Exit/]]) { const r = await check(code, 'F(1) == 3\nF(2) == 3'); assert.ok(!passed(r), code); assert.match(r.checks.at(-1)?.error || r.checks[0].error, why, code); }
  const early = await check('int F(int n) => 3;\nthrow new Exception("early");', 'F(1) == 3'); assert.match(early.error.text, /early\n   at line 2/); assert.equal(early.error.line, 2);
  const open = await check('int F(int n)\n{\n    return 3;\n', 'F(1) == 3'); assert.equal(open.error.text, 'line 3: } expected. (CS1513)'); const name = await check('int G(int n) => 3;', 'F(1) == 3'); assert.match(name.error.text, /^The checks could not call your code/);
  const rule = await check('int F(int n) { foreach (var x in new[] { 1 }) return 3; return 0; } // while', 'F(1) == 3', '', { uses: 'while' }); assert.ok(!passed(rule)); assert.equal(rule.checks.at(-1).label, 'How it is written');
});
test('reads every check, whatever its texts contain', () => {
  const read = (s) => cppTests(s).map((p) => (p.stmt ? `do ${p.stmt}` : `${p.left} | ${p.right} | ${p.note}`));
  assert.deepEqual(read('F("""{"a":"b"}""") == 1\nF("""{"a":"b""") == 2  // cut "off" == here\nvar u = "https://x"; // why\nF(\'"\') == "}"\n\nF(1,\n  "// no") != 3\nG(1\'000, "\\"(") == (1, 2)\nR"x(")")x" == 4'), ['F("""{"a":"b"}""") | 1 | ', 'F("""{"a":"b""") | 2 | cut "off" == here', 'do var u = "https://x";', 'F(\'"\') | "}" | ', 'F(1,\n  "// no") != 3 | undefined | ', 'G(1\'000, "\\"(") | (1, 2) | ', 'R"x(")")x" | 4 | ']);
  assert.equal(cppTests('F(1) == 1\nF((2) == 2\nF(3) == 3').length, 2); // the broken rest stays visible
});
