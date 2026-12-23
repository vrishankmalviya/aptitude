/* The few system calls a compiled C++ program needs: print, read stdin, clock, random, exit. */
class Exit { constructor(code) { this.code = code; } }
export async function start(wasm, { stdin = '', write, limit = 400000 }) {
  let mem, ended = null; const view = () => new DataView(mem.buffer), input = new TextEncoder().encode(stdin); let at = 0, printed = 0; const OK = 0, BADF = 8, NOSYS = 52;
  const u32 = (p, v) => view().setUint32(p, v, true), now = () => BigInt(Math.round((performance.timeOrigin + performance.now()) * 1e6)), mono = () => BigInt(Math.round(performance.now() * 1e6));
  const sys = {
    args_sizes_get: (a, b) => (u32(a, 0), u32(b, 0), OK), args_get: () => OK, environ_sizes_get: (a, b) => (u32(a, 0), u32(b, 0), OK), environ_get: () => OK,
    clock_time_get: (id, _, p) => (view().setBigUint64(p, id === 0 ? now() : mono(), true), OK), clock_res_get: (_, p) => (view().setBigUint64(p, 1000n, true), OK),
    fd_write: (fd, iov, n, out) => { let total = 0; for (let i = 0; i < n; i++) { const p = view().getUint32(iov + 8 * i, true), len = view().getUint32(iov + 8 * i + 4, true); if (len) write(fd, new Uint8Array(mem.buffer, p, len).slice()); total += len; } printed += total; if (printed > limit) throw new Exit(-2); u32(out, total); return OK; },
    fd_read: (fd, iov, n, out) => { if (fd !== 0) return BADF; let total = 0; for (let i = 0; i < n; i++) { const p = view().getUint32(iov + 8 * i, true), len = view().getUint32(iov + 8 * i + 4, true), part = input.subarray(at, at + len); new Uint8Array(mem.buffer, p, len).set(part); at += part.length; total += part.length; if (part.length < len) break; } u32(out, total); return OK; },
    fd_fdstat_get: (fd, p) => { if (fd > 2) return BADF; const v = view(); v.setUint8(p, 2); v.setUint16(p + 2, 0, true); v.setBigUint64(p + 8, 0xffffffffn, true); v.setBigUint64(p + 16, 0n, true); return OK; },
    fd_close: () => OK, fd_seek: () => 70, fd_prestat_get: () => BADF, fd_prestat_dir_name: () => BADF, sched_yield: () => OK,
    random_get: (p, n) => { const b = new Uint8Array(n); for (let i = 0; i < n; i += 65536) crypto.getRandomValues(b.subarray(i, i + 65536)); new Uint8Array(mem.buffer, p, n).set(b); return OK; },
    poll_oneoff: (inp, out, n, got) => { const wait = Number(view().getBigUint64(inp + 24, true)) / 1e6, end = performance.now() + Math.min(wait, 2000); while (performance.now() < end); const v = view(); v.setBigUint64(out, v.getBigUint64(inp, true), true); v.setUint16(out + 8, 0, true); v.setUint8(out + 10, 0); u32(got, n ? 1 : 0); return OK; },
    proc_exit: (code) => { ended = code; }, // returning makes the program trap, and unlike an exception C++ code cannot catch that
  };
  const wasi = new Proxy(sys, { get: (t, k) => t[k] || (() => NOSYS) });
  const mod = await WebAssembly.compile(wasm), imports = {}; for (const { module, name } of WebAssembly.Module.imports(mod)) (imports[module] ||= {})[name] = wasi[name];
  const inst = await WebAssembly.instantiate(mod, imports); mem = inst.exports.memory;
  try { inst.exports._start(); return { code: 0 }; } catch (e) { if (ended !== null) return { code: ended }; if (e instanceof Exit) return { code: e.code }; return { code: 139, trap: String(e.message || e) }; }
}
