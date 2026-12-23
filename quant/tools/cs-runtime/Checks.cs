/* What the checks of a question call. Everything public here can also be used by the checks themselves. */
using System.Collections;
using System.Diagnostics;
using System.Globalization;
using System.Runtime.CompilerServices;
using System.Text;

namespace Desk;

public readonly record struct Verdict(bool Ok, string Got = "", string Want = "");

public static class Checks
{
    public static void Begin(int id) { Console.Out.Flush(); Host.Mark(id, 0, "", "", ""); }
    static void End(int id, bool ok, string got, string want, string error = "") { Console.Out.Flush(); Host.Mark(id, ok ? 1 : 2, Cut(got), Cut(want), Cut(error)); }
    static string Cut(string s) => s.Length > 700 ? s[..700] + "..." : s;

    public static void Threw(int id, Exception e) => End(id, false, "", "", $"threw {Host.Name(e)}: {e.Message}");
    public static void Truth(int id, Verdict v) => End(id, v.Ok, v.Got, v.Want);
    public static void Truth(int id, bool v) => End(id, v, v ? "true" : "false", "true");
    public static void Truth(int id, bool? v) => End(id, v == true, Show(v), "true");
    public static void Compare(int id, object? got, object? want) => End(id, Same(got, want), Show(got), Show(want));
    /* For a list in square brackets on the right: it takes its type from the left side. */
    public static void Items<T>(int id, IEnumerable<T>? got, IEnumerable<T> want) => Compare(id, got, want);

    static bool Whole(object o) => o is int or long or short or byte or uint or ulong or ushort or sbyte or nint or nuint or System.Numerics.BigInteger;
    static bool Broken(object o) => o is double or float or Half;
    static double D(object o) => o is System.Numerics.BigInteger b ? (double)b : o is Half h ? (double)h : o is nint n ? n : o is nuint u ? u : Convert.ToDouble(o, CultureInfo.InvariantCulture);

    public static bool Same(object? a, object? b)
    {
        if (a is null || b is null) return a is null && b is null;
        if (Broken(a) && (Broken(b) || Whole(b)) || Broken(b) && Whole(a))
        {
            double x = D(a), y = D(b);
            return x.Equals(y) || Math.Abs(x - y) <= 1e-9 + 1e-6 * Math.Abs(y);
        }
        if (Whole(a) && Whole(b)) return a.GetType() == b.GetType() ? a.Equals(b) : System.Numerics.BigInteger.Parse(Text(a), CultureInfo.InvariantCulture) == System.Numerics.BigInteger.Parse(Text(b), CultureInfo.InvariantCulture);
        if (a is decimal && Whole(b) || b is decimal && Whole(a)) return Convert.ToDecimal(a, CultureInfo.InvariantCulture) == Convert.ToDecimal(b, CultureInfo.InvariantCulture);
        if (a is string || b is string) return a.Equals(b);
        if (a is ITuple t && b is ITuple u && a.GetType().Name.StartsWith("ValueTuple") && b.GetType().Name.StartsWith("ValueTuple"))
        {
            if (t.Length != u.Length) return false;
            for (int i = 0; i < t.Length; i++) if (!Same(t[i], u[i])) return false;
            return true;
        }
        if (a is IDictionary p && b is IDictionary q)
        {
            if (p.Count != q.Count) return false;
            foreach (DictionaryEntry e in p) if (!q.Contains(e.Key) || !Same(e.Value, q[e.Key])) return false;
            return true;
        }
        if (a is IEnumerable m && b is IEnumerable n)
        {
            var l = m.Cast<object?>().ToList(); var r = n.Cast<object?>().ToList();
            if (l.Count != r.Count) return false;
            if (Unordered(a) || Unordered(b) || a is IDictionary || b is IDictionary) { foreach (var x in l) { int i = r.FindIndex(y => Same(x, y)); if (i < 0) return false; r.RemoveAt(i); } return true; }
            return l.Zip(r).All(x => Same(x.First, x.Second));
        }
        return a.Equals(b);
    }
    static bool Unordered(object o) => o.GetType() is { IsGenericType: true } t && t.GetGenericTypeDefinition().Name is "HashSet`1" or "FrozenSet`1" or "ImmutableHashSet`1" or "ReadOnlySet`1";
    static string Text(object o) => o is IFormattable f ? f.ToString(null, CultureInfo.InvariantCulture) : o.ToString() ?? "";

    public static string Show(object? v)
    {
        switch (v)
        {
            case null: return "null";
            case string s: return '"' + s.Replace("\\", "\\\\").Replace("\"", "\\\"").Replace("\n", "\\n") + '"';
            case char c: return $"'{c}'";
            case bool b: return b ? "true" : "false";
            case double d: return d.ToString(d == Math.Floor(d) && Math.Abs(d) < 1e15 ? "F1" : "R", CultureInfo.InvariantCulture);
            case float f: return f.ToString("R", CultureInfo.InvariantCulture) + "f";
            case decimal m: return m.ToString(CultureInfo.InvariantCulture) + "m";
            case DateTime t: return t.ToString(t.TimeOfDay == default ? "yyyy-MM-dd" : "yyyy-MM-dd HH:mm:ss.FFFFFFF", CultureInfo.InvariantCulture);
            case DateTimeOffset o: return o.ToString("yyyy-MM-dd HH:mm:ss.FFFFFFFzzz", CultureInfo.InvariantCulture);
            case DateOnly d: return d.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
            case TimeOnly t: return t.ToString("HH:mm:ss.FFFFFFF", CultureInfo.InvariantCulture);
            case Exception e: return $"{Host.Name(e)}: {e.Message}";
            case Type t: return t.Name;
            case IDictionary d: return "{" + string.Join(", ", d.Cast<object>().Take(40).Select(x => x is DictionaryEntry e ? $"{Show(e.Key)}: {Show(e.Value)}" : Show(x))) + (d.Count > 40 ? ", ..." : "") + "}";
            case ITuple t when v.GetType().Name.StartsWith("ValueTuple"): return "(" + string.Join(", ", Enumerable.Range(0, t.Length).Select(i => Show(t[i]))) + ")";
            case IEnumerable e:
                var list = new StringBuilder("["); int n = 0;
                foreach (var x in e) { if (n == 40) { list.Append(", ..."); break; } if (n++ > 0) list.Append(", "); list.Append(Show(x)); }
                return list.Append(']').ToString();
        }
        if (v.GetType() is { IsGenericType: true } g && g.GetGenericTypeDefinition() == typeof(KeyValuePair<,>)) return $"{Show(g.GetProperty("Key")!.GetValue(v))}: {Show(g.GetProperty("Value")!.GetValue(v))}";
        return Text(v);
    }
}

public static class Testing
{
    static Verdict Wrong(Exception e, Type want) => new(false, $"{Host.Name(e)}: {e.Message}", want.Name);
    public static Verdict Throws<E>(Action f) where E : Exception
    {
        try { f(); } catch (E) { return new(true); } catch (Exception e) { return Wrong(e, typeof(E)); }
        return new(false, "no exception", typeof(E).Name);
    }
    public static Verdict Throws<E>(Func<object?> f) where E : Exception => Throws<E>((Action)(() => f()));
    public static async Task<Verdict> ThrowsAsync<E>(Func<Task> f) where E : Exception
    {
        try { await f(); } catch (E) { return new(true); } catch (Exception e) { return Wrong(e, typeof(E)); }
        return new(false, "no exception", typeof(E).Name);
    }
    public static Verdict Near(double got, double want, double tolerance = 1e-9) => new(Math.Abs(got - want) <= tolerance, Checks.Show(got), $"{Checks.Show(want)} give or take {tolerance.ToString("G", CultureInfo.InvariantCulture)}");
    public static Verdict Within(double ms, Action f)
    {
        var w = Stopwatch.StartNew(); f(); double d = w.Elapsed.TotalMilliseconds;
        return new(d <= ms, string.Create(CultureInfo.InvariantCulture, $"{d:F1} ms"), string.Create(CultureInfo.InvariantCulture, $"under {ms} ms"));
    }
    /* Bytes that one call takes from the heap. The first call may have to prepare things, so the second one counts. */
    public static long AllocatedBy(Action f) { f(); long a = GC.GetAllocatedBytesForCurrentThread(); f(); return GC.GetAllocatedBytesForCurrentThread() - a; }
    /* What a piece of code prints. */
    public static string Printed(Action f)
    {
        var old = Console.Out; using var w = new StringWriter { NewLine = "\n" }; Console.SetOut(w);
        try { f(); } finally { Console.SetOut(old); }
        return w.ToString().TrimEnd('\n');
    }
}
