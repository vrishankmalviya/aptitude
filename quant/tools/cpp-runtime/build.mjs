/* Rebuilds vendor/cpp: LLVM's C++ runtime with WebAssembly exceptions switched on, so throw / catch work in the page.
 *
 *   LLVM_LIB=/path/to/llvm-22/lib node tools/cpp-runtime/build.mjs
 *
 * LLVM_LIB must hold libcxx, libcxxabi and libunwind of LLVM 22.1 (the `lib` folder of the ziglang 0.17 wheel works).
 * The compiler is the one the page uses, @yowasp/clang. llvm-ar comes from the system (LLVM_AR to override). */
import { runClang } from '@yowasp/clang';
import { execFileSync, fork } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';

const here = path.dirname(new URL(import.meta.url).pathname), dest = path.join(here, '../../vendor/cpp');
const src = process.env.LLVM_LIB, ar = process.env.LLVM_AR || 'llvm-ar-18';
if (!src) throw new Error('Set LLVM_LIB to a folder with libcxx, libcxxabi and libunwind sources.');
const tree = (d) => Object.fromEntries(fs.readdirSync(d, { withFileTypes: true }).map((e) => [e.name, e.isDirectory() ? tree(path.join(d, e.name)) : new Uint8Array(fs.readFileSync(path.join(d, e.name)))]));
const text = new TextDecoder();
async function compile(args, files, want) {
  let err = '';
  try { return (await runClang(args, files, { stderr: (b) => { if (b) err += text.decode(b); }, stdout: null }))[want]; } catch (e) { throw new Error(err || String(e)); }
}

const cxx = 'algorithm any bind call_once chrono error_category exception expected filesystem/filesystem_clock filesystem/filesystem_error filesystem/path functional hash memory memory_resource new_handler new_helpers optional print random_shuffle ryu/d2fixed ryu/d2s ryu/f2s stdexcept string system_error typeinfo valarray variant vector verbose_abort atomic barrier condition_variable_destructor condition_variable future mutex_destructor mutex shared_mutex thread random fstream ios ios.instantiations iostream locale ostream regex strstream filesystem/directory_entry filesystem/directory_iterator filesystem/int128_builtins'.split(' ');
// These two need headers that are not shipped here. They never throw across their own frames, so the stock objects are reused.
const stock = ['charconv.cpp.obj', 'operations.cpp.obj'];
const abi = 'cxa_aux_runtime cxa_default_handlers cxa_demangle cxa_exception_storage cxa_guard cxa_handlers cxa_vector cxa_virtual stdlib_exception stdlib_stdexcept stdlib_typeinfo abort_message fallback_malloc private_typeinfo stdlib_new_delete cxa_exception cxa_personality'.split(' ');
const common = ['-c', '-O2', '-fwasm-exceptions', '-fvisibility=hidden', '-fvisibility-inlines-hidden', '-ffunction-sections', '-fdata-sections', '-w', '-DNDEBUG'];
const jobs = [
  ...cxx.map((n) => ['c++', `libcxx/src/${n}.cpp`, ['-std=c++23', '-DLIBCXX_BUILDING_LIBCXXABI', '-D_LIBCPP_BUILDING_LIBRARY', '-D_LIBCPP_HAS_NO_PRAGMA_SYSTEM_HEADER', '-D_LIBCPP_REMOVE_TRANSITIVE_INCLUDES', '-Ilibcxx/src', '-Ilibcxx/src/include', '-Ilibcxxabi/include']]),
  ...abi.map((n) => ['c++abi', `libcxxabi/src/${n}.cpp`, ['-std=c++23', '-D_LIBCXXABI_BUILDING_LIBRARY', '-DLIBCXX_BUILDING_LIBCXXABI', '-D_LIBCPP_BUILDING_LIBRARY', '-D_LIBCXXABI_DISABLE_VISIBILITY_ANNOTATIONS', '-Ilibcxxabi/include', '-Ilibcxxabi/src', '-Ilibcxx/src', '-Ilibunwind/include']]),
  ['c++abi', 'libunwind/src/Unwind-wasm.c', ['-std=c17', '-D_LIBUNWIND_HIDE_SYMBOLS', '-Ilibunwind/include', '-Ilibunwind/src']],
];
const tag = '#ifdef __wasm64__\n#define PTR i64\n#else\n#define PTR i32\n#endif\n.globl __cpp_exception\n.tagtype __cpp_exception PTR\n__cpp_exception:\n';

if (process.send) { // one worker: compile every Nth file
  const [work, part, parts] = [process.argv[2], Number(process.argv[3]), Number(process.argv[4])];
  const files = { libcxx: { src: tree(`${src}/libcxx/src`) }, libcxxabi: { src: tree(`${src}/libcxxabi/src`), include: tree(`${src}/libcxxabi/include`) }, libunwind: { src: tree(`${src}/libunwind/src`), include: tree(`${src}/libunwind/include`) } };
  for (const [lib, file, flags] of jobs.filter((_, i) => i % parts === part)) {
    const obj = path.basename(file).replace(/\.c(pp)?$/, '.o');
    fs.writeFileSync(path.join(work, lib, obj), await compile([file.endsWith('.c') ? 'clang' : 'clang++', ...common, ...flags, file, '-o', obj], files, obj));
  }
  process.exit(0);
}

const work = fs.mkdtempSync(path.join(os.tmpdir(), 'cxxrt-'));
for (const l of ['c++', 'c++abi', 'stock']) fs.mkdirSync(path.join(work, l));
const n = Math.min(4, os.cpus().length);
await Promise.all([...Array(n)].map((_, i) => new Promise((ok, no) => fork(new URL(import.meta.url).pathname, [work, i, n]).on('exit', (c) => (c ? no(new Error(`worker ${i} failed`)) : ok())))));
fs.writeFileSync(path.join(work, 'c++abi/tag.o'), await compile(['clang', '-c', '-fwasm-exceptions', 'tag.S', '-o', 'tag.o'], { 'tag.S': tag }, 'tag.o'));
const rt = await compile(['clang++', '-c', '-O2', '-std=c++23', '-fwasm-exceptions', 'rt.cpp', '-o', 'rt.o'], { 'rt.cpp': fs.readFileSync(path.join(here, 'rt.cpp'), 'utf8') }, 'rt.o');
if (process.env.STOCK_LIBCXX) execFileSync(ar, ['x', path.resolve(process.env.STOCK_LIBCXX), ...stock], { cwd: path.join(work, 'stock') });
else console.warn('STOCK_LIBCXX not set: std::to_chars for floats and std::filesystem will not link.');
const objs = (d) => fs.readdirSync(path.join(work, d)).sort().map((f) => path.join(work, d, f));
execFileSync(ar, ['rcsD', path.join(work, 'libc++.a'), ...objs('c++'), ...objs('stock')]);
execFileSync(ar, ['rcsD', path.join(work, 'libc++abi.a'), ...objs('c++abi')]);
fs.mkdirSync(dest, { recursive: true });
for (const f of ['libc++.a', 'libc++abi.a']) fs.writeFileSync(path.join(dest, `${f}.gz`), zlib.gzipSync(fs.readFileSync(path.join(work, f)), { level: 9 }));
fs.writeFileSync(path.join(dest, 'rt.o.gz'), zlib.gzipSync(rt, { level: 9 }));
fs.copyFileSync(path.join(src, 'libcxx/LICENSE.TXT'), path.join(dest, 'LICENSE-LLVM.txt'));
fs.rmSync(work, { recursive: true });
console.log(fs.readdirSync(dest).map((f) => `${f} ${fs.statSync(path.join(dest, f)).size}`).join('\n'));
