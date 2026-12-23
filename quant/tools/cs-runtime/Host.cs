/* The C# engine: puts the learner's code, the given code and the checks into one program, compiles it with Roslyn and runs it. */
using System.Reflection;
using System.Reflection.Metadata;
using System.Runtime.CompilerServices;
using System.Runtime.InteropServices.JavaScript;
using System.Text;
using System.Text.Json;
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp;
using Microsoft.CodeAnalysis.CSharp.Syntax;
using Microsoft.CodeAnalysis.Emit;

namespace Desk;

public static partial class Host
{
    [JSImport("write", "desk")] internal static partial void Write(string text);
    [JSImport("mark", "desk")] internal static partial void Mark(int id, int state, string got, string want, string error);

    /* What a program may use. The first group belongs to every console project with ImplicitUsings. */
    const string Usings = "global using System; global using System.Collections.Generic; global using System.IO; global using System.Linq; global using System.Threading; global using System.Threading.Tasks;";
    static readonly string[] Libraries = ["System.Private.CoreLib", "System.Runtime", "System.Console", "System.Linq", "System.Linq.AsyncEnumerable", "System.Collections", "System.Collections.Concurrent", "System.Collections.Immutable", "System.Threading", "System.Threading.Channels", "System.Threading.Tasks.Parallel", "System.Text.Json", "System.Text.RegularExpressions", "System.Memory", "System.ObjectModel", "System.Runtime.Numerics", "System.Runtime.InteropServices", "System.Private.Uri", "System.ComponentModel.Primitives", "System.Linq.Expressions", "System.Linq.Queryable", "System.Security.Cryptography", "Microsoft.CSharp", "desk"];
    static readonly CSharpParseOptions Parse = new(LanguageVersion.CSharp14);
    static List<MetadataReference>? references; static readonly SyntaxTree common = CSharpSyntaxTree.ParseText(Usings, Parse); static int count;

    static unsafe List<MetadataReference> References()
    {
        var list = new List<MetadataReference>();
        foreach (var name in Libraries)
        {
            var a = Assembly.Load(name);
            if (a.TryGetRawMetadata(out byte* at, out int size)) list.Add(AssemblyMetadata.Create(ModuleMetadata.CreateFromMetadata((IntPtr)at, size)).GetReference(display: name));
        }
        return list;
    }

    internal static string Name(Exception e) { var t = e.GetType(); return t.IsGenericType ? t.Name[..t.Name.IndexOf('`')] : t.Name; }

    /* One file in three layers: usings, statements and types. Each layer is the whole text with the rest blanked out, so every line and column stays where it was. */
    sealed class Parts(string text, string name)
    {
        readonly CompilationUnitSyntax unit = CSharpSyntaxTree.ParseText(text, Parse, name).GetCompilationUnitRoot();
        /* A bracket that is never closed would run on into the checks, so mistakes of this kind are reported first. */
        public IEnumerable<Diagnostic> Typos => unit.SyntaxTree.GetDiagnostics().Where(d => d.Severity == DiagnosticSeverity.Error);
        public bool Idle => !Statements.Any(s => s.Statement is not LocalFunctionStatementSyntax) && !unit.DescendantNodes().OfType<MethodDeclarationSyntax>().Any(m => m.Identifier.Text == "Main" && m.Modifiers.Any(SyntaxKind.StaticKeyword));
        public IEnumerable<GlobalStatementSyntax> Statements => unit.Members.OfType<GlobalStatementSyntax>();
        public IEnumerable<MemberDeclarationSyntax> Types => unit.Members.Where(m => m is not GlobalStatementSyntax);
        string Layer(IEnumerable<SyntaxNode> keep)
        {
            var spans = keep.Select(n => n.FullSpan).ToList(); if (spans.Count == 0) return "";
            var s = new StringBuilder($"#line 1 \"{name}\"\n"); int i = 0;
            foreach (var span in spans) { Blank(span.Start); s.Append(text, span.Start, span.Length); i = span.End; }
            return s.Append('\n').ToString();
            void Blank(int to) { for (; i < to; i++) s.Append(text[i] is '\n' or '\r' or '\t' ? text[i] : ' '); }
        }
        public string Uses => Layer(unit.Usings);
        public string Steps => Layer(Statements);
        /* "namespace X;" may stand only once and only at the top, so it becomes "namespace X { }". */
        public string Kinds { get { string s = Layer(Types); if (unit.Members.OfType<FileScopedNamespaceDeclarationSyntax>().FirstOrDefault() is { } n) { int at = s.Length - 1 - text.Length + n.SemicolonToken.SpanStart; s = $"{s[..at]}{{{s[(at + 1)..]}}}\n"; } return s; } }
        /* What stands outside of these layers, such as an #if or an attribute for the assembly, needs the file as it is. */
        public bool Plain => unit.Externs.Count == 0 && unit.AttributeLists.Count == 0 && !unit.ContainsDirectives;
        public string Whole => $"#line 1 \"{name}\"\n{text}\n";
        public IEnumerable<string> Spaces => unit.Members.OfType<BaseNamespaceDeclarationSyntax>().Select(n => $"using {n.Name};");
        /* Lets the checks call a public static method by its name alone, also when it was put into a class. */
        public IEnumerable<string> Open => unit.Members.Concat(unit.Members.OfType<BaseNamespaceDeclarationSyntax>().SelectMany(n => n.Members)).OfType<ClassDeclarationSyntax>().Where(c => c.TypeParameterList is null && c.Members.OfType<MethodDeclarationSyntax>().Any(m => m.Modifiers.Any(SyntaxKind.StaticKeyword) && m.Modifiers.Any(SyntaxKind.PublicKeyword))).Select(c => $"using static {(c.Parent is BaseNamespaceDeclarationSyntax n ? $"{n.Name}." : "")}{c.Identifier.Text};");
    }

    /* tests: C# statements made from the checks, or empty to run the program. Answers with JSON: { problems, error, entry }. */
    [JSExport]
    internal static async Task<string> Go(string given, string code, string tests)
    {
        references ??= References(); Parts a = new(given, "given.cs"), b = new(code, "code.cs");
        if (a.Typos.Concat(b.Typos).Select(Problem).ToList() is { Count: > 0 } typos) return Answer(typos, null);
        bool idle = tests == "" && a.Idle && b.Idle;
        bool steps = a.Statements.Any() || b.Statements.Any(), wait = tests.Contains("await "); string body = $"#line 1 \"tests.cs\"\n{tests}\n#line default\n";
        var s = new StringBuilder();
        if (tests != "") { foreach (var u in b.Spaces.Concat(a.Spaces).Concat(b.Open).Concat(a.Open).Distinct()) s.Append(u); s.Append("using static Desk.Testing;\n"); }
        s.Append(a.Uses).Append(b.Uses).Append(a.Steps).Append(b.Steps);
        // A local function may use names again that the learner's code has already taken.
        if (tests != "" && steps) s.Append(wait ? $"#line hidden\nawait DeskChecks(); async Task DeskChecks() {{\n{body}}}\n" : $"#line hidden\nDeskChecks(); void DeskChecks() {{\n{body}}}\n");
        s.Append(a.Kinds).Append(b.Kinds);
        if (tests != "" && !steps) s.Append($"#line hidden\nstatic class DeskMain {{ public static {(wait ? "async Task" : "void")} Run() {{\n{body}}} }}\n");
        string source = s.ToString();
        if (!b.Plain && tests == "" && given == "") source = b.Whole;
        // Without a path Roslyn takes no checksum of the text. It would do that in a task and wait for it, which a page cannot do.
        var tree = CSharpSyntaxTree.ParseText(source, Parse, "", Encoding.UTF8);
        var options = new CSharpCompilationOptions((steps || tests == "") && !(idle && !steps) ? OutputKind.ConsoleApplication : OutputKind.DynamicallyLinkedLibrary, optimizationLevel: OptimizationLevel.Release, concurrentBuild: false, allowUnsafe: true, nullableContextOptions: NullableContextOptions.Enable);
        // What csc does for /optimize+ /debug+: the optimised program, but every statement keeps its line. It has no public name.
        if (typeof(CSharpCompilationOptions).GetMethod("WithDebugPlusMode", BindingFlags.Instance | BindingFlags.NonPublic) is { } plus) options = (CSharpCompilationOptions)plus.Invoke(options, [true])!;
        var c = CSharpCompilation.Create($"Run{++count}", [common, tree], references, options);
        using var pe = new MemoryStream(); using var pdb = new MemoryStream();
        var r = c.Emit(pe, pdb, options: new EmitOptions(debugInformationFormat: DebugInformationFormat.PortablePdb));
        var problems = r.Diagnostics.Where(d => d.Severity is DiagnosticSeverity.Error or DiagnosticSeverity.Warning && d.Id is not ("CS8321" or "CS1701" or "CS1702")).Select(Problem).ToList();
        if (!r.Success || idle) return Answer(problems, null, idle: r.Success);
        var program = Assembly.Load(pe.ToArray(), pdb.ToArray()); Exception? bad = null; var old = Console.Out; var pen = new Pen();
        Console.SetOut(pen); Console.SetError(pen); Console.SetIn(new StringReader(""));
        try
        {
            object? done; if (tests != "" && !steps) done = Call(program.GetType("DeskMain")!.GetMethod("Run")!);
            else { var main = program.EntryPoint!; /* The compiler wraps an async Main into one that blocks. Here nothing may block, so the inner one is awaited. */ if (main.Name == "<Main>") main = main.DeclaringType!.GetMethods(BindingFlags.Static | BindingFlags.Public | BindingFlags.NonPublic).First(m => m.Name is "Main" or "<Main>$" && m != main); done = Call(main); }
            if (done is Task t) await t;
        }
        catch (Exception e) { bad = e; }
        finally { pen.Flush(); Console.SetOut(old); }
        return Answer(problems, bad, program, pdb.ToArray());
    }
    static object? Call(MethodInfo m) => m.Invoke(null, BindingFlags.DoNotWrapExceptions, null, m.GetParameters().Length == 0 ? null : [Array.Empty<string>()], null);

    static Dictionary<string, object> Problem(Diagnostic d)
    {
        var at = d.Location.GetMappedLineSpan();
        return new() { ["file"] = at.Path is "code.cs" or "given.cs" or "tests.cs" ? at.Path : "", ["line"] = at.StartLinePosition.Line + 1, ["kind"] = d.Severity == DiagnosticSeverity.Error ? "error" : "warning", ["id"] = d.Id, ["text"] = d.GetMessage(System.Globalization.CultureInfo.InvariantCulture) };
    }

    static string Answer(List<Dictionary<string, object>> problems, Exception? e, Assembly? program = null, byte[]? pdb = null, bool idle = false)
    {
        var o = new Dictionary<string, object?> { ["problems"] = problems, ["idle"] = idle };
        if (e is not null)
        {
            o["error"] = new Dictionary<string, object?> { ["name"] = Name(e), ["text"] = e.Message, ["at"] = Lines(e, program!, pdb!), ["inner"] = e.InnerException is { } i ? $"{Name(i)}: {i.Message}" : null };
        }
        return JsonSerializer.Serialize(o);
    }

    /* This runtime knows the method and the place in its byte code, but no line numbers. The debug information of the program has them. */
    static List<string> Lines(Exception e, Assembly program, byte[] pdb)
    {
        var list = new List<string>();
        try
        {
            using var from = MetadataReaderProvider.FromPortablePdbImage([.. pdb]); var reader = from.GetMetadataReader();
            foreach (var f in new System.Diagnostics.StackTrace(e, false).GetFrames())
            {
                if (list.Count == 6) break; if (f.GetMethod() is not { } m || m.Module.Assembly != program) continue;
                SequencePoint? hit = null; foreach (var p in reader.GetMethodDebugInformation(((MethodDefinitionHandle)System.Reflection.Metadata.Ecma335.MetadataTokens.EntityHandle(m.MetadataToken)).ToDebugInformationHandle()).GetSequencePoints()) if (!p.IsHidden && p.Offset <= f.GetILOffset()) hit = p;
                if (hit is { } h) list.Add($"{reader.GetString(reader.GetDocument(h.Document).Name)}:{h.StartLine}");
            }
        }
        catch (Exception) { /* an error without a line is still an error message */ }
        return list;
    }

    /* Sends whole lines on at once, and the rest when the program ends. */
    sealed class Pen : TextWriter
    {
        readonly StringBuilder line = new(); long total;
        public Pen() { CoreNewLine = ['\n']; }
        public override Encoding Encoding => Encoding.UTF8;
        public override void Write(char c) { line.Append(c); if (c == '\n' || line.Length > 4000) Flush(); }
        public override void Write(string? s) { if (s is null) return; line.Append(s); if (line.Length > 4000 || s.Contains('\n')) Flush(); }
        public override void Write(char[] b, int at, int n) => Write(new string(b, at, n));
        public override void Write(ReadOnlySpan<char> b) => Write(new string(b));
        public override void WriteLine(string? s) { line.Append(s).Append('\n'); Flush(); }
        public override void Flush() { if (line.Length == 0) return; total += line.Length; string s = line.ToString(); line.Clear(); Host.Write(s); if (total > 400_000) throw new TooMuchOutput(); }
    }
    static void Main() { }
}
sealed class TooMuchOutput() : Exception("Stopped: it printed more than 400,000 characters.");
