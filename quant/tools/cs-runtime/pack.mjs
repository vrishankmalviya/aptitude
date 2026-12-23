/* Rebuilds vendor/cs: the .NET runtime, the C# compiler and Host.cs, without the parts of .NET that no lesson uses.
 *   node tools/cs-runtime/pack.mjs          needs the .NET 10 SDK, and nuget.org for the first build
 * net.gz holds Microsoft's files and only changes with the version of .NET. desk.gz holds Host.cs and Checks.cs. */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';

const here = path.dirname(fileURLToPath(import.meta.url)), dest = path.join(here, '../../vendor/cs'), work = process.env.CS_BUILD || path.join(os.tmpdir(), 'quant-desk-cs');
const KEEP = `System.Private.CoreLib System.Runtime System.Runtime.InteropServices.JavaScript System.Runtime.InteropServices System.Runtime.Loader System.Runtime.Numerics System.Numerics.Vectors
  System.Console System.Collections System.Collections.Concurrent System.Collections.Immutable System.Collections.NonGeneric System.ObjectModel System.Memory System.Linq System.Linq.AsyncEnumerable System.Linq.Expressions System.Linq.Queryable
  System.Threading System.Threading.Channels System.Threading.Tasks.Parallel System.Text.Json System.Text.Encodings.Web System.Text.Encoding.Extensions System.Text.RegularExpressions System.IO.Pipelines
  System.Reflection.Metadata System.Reflection.Primitives System.Reflection.Emit.ILGeneration System.Reflection.Emit.Lightweight System.ComponentModel.Primitives System.Private.Uri System.Security.Cryptography Microsoft.CSharp System.Diagnostics.DiagnosticSource System.Diagnostics.StackTrace
  System.Runtime.Intrinsics System.Runtime.Serialization.Primitives System.Reflection.Emit System.Threading.ThreadPool System.Threading.Thread System.Diagnostics.Tracing System.ComponentModel System.IO.Compression System.IO.MemoryMappedFiles System.Formats.Asn1 System.Net.Primitives
  Microsoft.CodeAnalysis Microsoft.CodeAnalysis.CSharp`.split(/\s+/);

const env = { ...process.env, DOTNET_CLI_TELEMETRY_OPTOUT: '1', DOTNET_NOLOGO: '1' };
const build = (project, to, ...more) => execFileSync('dotnet', ['build', project, '-c', 'Release', '--artifacts-path', to, ...more], { cwd: here, stdio: 'inherit', env });
build('desk.csproj', work); const STUBS = ['System.Xml.XDocument', 'System.Xml.ReaderWriter'].map((n) => { build('stub/stub.csproj', path.join(work, n), `-p:AssemblyName=${n}`); return `${n}.dll`; });
const from = path.join(work, 'bin/desk/release/wwwroot/_framework'), read = (n) => fs.readFileSync(STUBS.includes(n) ? path.join(work, n.replace('.dll', ''), 'bin/stub/release', n) : path.join(from, n));
/* One file: the length of the list, the list as JSON, then the files one after the other. */
const box = (names) => {
  const files = names.map((n) => [n, read(n)]), list = Buffer.from(JSON.stringify(files.map(([n, b]) => [n, b.length]))), size = Buffer.alloc(4); size.writeUInt32LE(list.length);
  return zlib.gzipSync(Buffer.concat([size, list, ...files.map(([, b]) => b)]), { level: 9 });
};
fs.mkdirSync(dest, { recursive: true }); const save = (n, b) => { const at = path.join(dest, n); if (!fs.existsSync(at) || !fs.readFileSync(at).equals(Buffer.from(b))) fs.writeFileSync(at, b); console.log(n, b.length); };
save('net.gz', box(['dotnet.native.wasm', ...KEEP.map((n) => `${n}.wasm`), ...STUBS])); save('desk.gz', box(['desk.wasm']));
for (const n of ['dotnet.runtime.js', 'dotnet.native.js']) save(n, read(n));
/* The list of files is written into dotnet.js. Checksums go: the files come out of the boxes above. */
const loader = read('dotnet.js').toString(), start = '/*json-start*/', end = '/*json-end*/', a = loader.indexOf(start) + start.length, b = loader.indexOf(end), config = JSON.parse(loader.slice(a, b)), res = config.resources;
delete res.hash; for (const k of ['wasmNative', 'coreAssembly', 'assembly']) { res[k] = res[k].filter((x) => x.name === 'dotnet.native.wasm' || x.name === 'desk.wasm' || KEEP.includes(x.name.replace(/\.wasm$/, ''))); for (const x of res[k]) delete x.hash; }
const got = new Set([...res.coreAssembly, ...res.assembly].map((x) => x.name.replace(/\.wasm$/, ''))), lost = KEEP.filter((n) => !got.has(n)); if (lost.length) throw new Error(`not in this build: ${lost}`);
for (const name of STUBS) res.assembly.push({ virtualPath: name, name }); save('dotnet.js', `${loader.slice(0, a)}${JSON.stringify(config)}${loader.slice(b)}`);
