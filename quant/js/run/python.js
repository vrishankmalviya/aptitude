/* Runs Python and its checks inside Pyodide. */
import { rules } from './compare.js';
import { needs, prepare } from './web.js';

export const HARNESS = String.raw`
import ast, asyncio, builtins, gc, io, json, linecache, math, os, sys, time, tokenize, traceback, warnings
from asyncio import base_events, events, runners

class _Selector:
    def __init__(self, loop): self.loop = loop
    def select(self, timeout=None):
        if timeout is None: raise RuntimeError('Every task is waiting for something that never comes (a deadlock).')
        if timeout > 0: self.loop._now += timeout
        return []
    def close(self): pass

class DeskLoop(base_events.BaseEventLoop):
    """An event loop on a pretend clock: asyncio.sleep(5) takes no real time, and runs are repeatable."""
    def __init__(self): super().__init__(); self._now = 0.0; self._selector = _Selector(self)
    def time(self): return self._now
    def _process_events(self, event_list): pass
    def _write_to_self(self): pass

def _run(main, *, debug=None, loop_factory=None):
    outer = events._get_running_loop(); events._set_running_loop(None)
    try:
        with runners.Runner(debug=debug, loop_factory=DeskLoop) as r: return r.run(main)
    finally: events._set_running_loop(outer)
asyncio.run = _run

class Verdict:
    def __init__(self, ok, got, want): self.ok, self.got, self.want = ok, got, want
def raises(kind, fn, *args):
    try: r = fn(*args)
    except kind as e: return Verdict(True, type(e).__name__, kind.__name__)
    except Exception as e: return Verdict(False, f'{type(e).__name__}: {e}', f'{kind.__name__}')
    return Verdict(False, f'no error, it returned {show(r)}', f'{kind.__name__}')
def near(got, want, tol=1e-9): return Verdict(got is not None and abs(got - want) <= tol, show(got), f'{show(want)} give or take {tol}')
def within(seconds, fn):
    t = time.perf_counter(); fn(); d = time.perf_counter() - t
    return Verdict(d <= seconds, f'{d:.2f} s', f'under {seconds} s')

def same(a, b, tol=1e-6):
    if a is b: return True
    pd, np = sys.modules.get('pandas'), sys.modules.get('numpy')
    if pd is not None:
        if isinstance(b, pd.DataFrame): return isinstance(a, pd.DataFrame) and list(a.columns) == list(b.columns) and len(a) == len(b) and same(list(a.index), list(b.index)) and all(same(a[c].tolist(), b[c].tolist()) for c in b.columns)
        if isinstance(b, pd.Series): return isinstance(a, pd.Series) and len(a) == len(b) and same(list(a.index), list(b.index)) and same(a.tolist(), b.tolist())
        if isinstance(a, (pd.Series, pd.Index)): return same(a.tolist(), b)
        if (a is pd.NaT or a is pd.NA) or (b is pd.NaT or b is pd.NA): return bool(pd.isna(a)) and bool(pd.isna(b))
    if np is not None and (isinstance(a, np.ndarray) or isinstance(b, np.ndarray)):
        try: x, y = np.asarray(a), np.asarray(b)
        except Exception: return False
        if x.shape != y.shape: return False
        if x.dtype.kind in 'fiub' and y.dtype.kind in 'fiub': return bool(np.allclose(x.astype(float), y.astype(float), rtol=tol, atol=1e-9, equal_nan=True))
        return same(x.tolist(), y.tolist())
    if isinstance(b, (list, tuple)): return isinstance(a, (list, tuple)) and len(a) == len(b) and all(same(x, y) for x, y in zip(a, b))
    if isinstance(b, dict): return isinstance(a, dict) and a.keys() == b.keys() and all(same(a[k], b[k]) for k in b)
    try:
        if isinstance(a, float) or isinstance(b, float) or (np is not None and (isinstance(a, np.floating) or isinstance(b, np.floating))):
            x, y = float(a), float(b)
            return (math.isnan(x) and math.isnan(y)) or x == y or math.isclose(x, y, rel_tol=tol, abs_tol=1e-9)
    except (TypeError, ValueError): return False
    try: return bool(a == b)
    except Exception: return False

def show(v, limit=600):
    pd, np = sys.modules.get('pandas'), sys.modules.get('numpy')
    try:
        if pd is not None and isinstance(v, (pd.DataFrame, pd.Series)): s = v.to_string(max_rows=20)
        elif np is not None and isinstance(v, np.generic): s = repr(v.item())
        elif isinstance(v, float): s = repr(round(v, 10))
        else: s = repr(v)
    except Exception as e: s = f'<{type(v).__name__}: repr failed with {e}>'
    return s if len(s) <= limit else s[:limit] + ' …'

def chart(data, title='', kind='line', x=None):
    """chart({'name': values, ...}) draws a small chart under the code."""
    pd = sys.modules.get('pandas')
    if pd is not None and isinstance(data, pd.Series): data = data.to_frame(data.name or 'value')
    if pd is not None and isinstance(data, pd.DataFrame): x = list(data.index) if x is None else x; data = {str(c): data[c].tolist() for c in data.columns}
    if pd is not None and x is None: x = next((list(v.index) for v in data.values() if isinstance(v, pd.Series)), None)
    clean = lambda v: None if v is None or (isinstance(v, float) and not math.isfinite(v)) else float(f'{float(v):.5g}')
    label = lambda v: v.strftime('%Y-%m-%d') if hasattr(v, 'strftime') else v if isinstance(v, (int, float, str)) else str(v)
    n = max((len(v) for v in data.values()), default=0); step = -(-n // 400) # no more than 400 points: a line cannot show more
    if step > 1 and kind == 'line': keep = sorted({*range(0, n, step), n - 1}); data = {k: [list(v)[i] for i in keep] for k, v in data.items()}; x = [list(x)[i] for i in keep] if x is not None else keep; n = len(keep)
    _emit(json.dumps({'type': 'chart', 'title': title, 'kind': kind, 'x': [label(v) for v in (x if x is not None else range(n))], 'series': [{'name': k, 'values': [clean(y) for y in v]} for k, v in data.items()]}))

class _Out(io.TextIOBase):
    def __init__(self, kind): self.kind, self.buf, self.all, self.count, self.keep = kind, '', [], 0, None
    def writable(self): return True
    def write(self, s):
        self.count += len(s)
        if self.count > 200000: raise RuntimeError('Stopped: more than 200,000 characters printed.')
        self.all.append(s)
        if self.keep is not None: self.keep.append(s); return len(s)
        self.buf += s
        if '\n' in self.buf: done, self.buf = self.buf.rsplit('\n', 1); _emit(json.dumps({'type': self.kind, 'text': done + '\n'}))
        return len(s)
    def flush(self):
        if self.buf and self.keep is None: _emit(json.dumps({'type': self.kind, 'text': self.buf})); self.buf = ''

MINE = {'your code', 'given code', 'checks'}
def _problem(e):
    t = traceback.TracebackException.from_exception(e); frames = [f for f in t.stack if f.filename in MINE]; line = None
    if isinstance(e, SyntaxError) and e.filename in MINE: line = e.lineno if e.filename == 'your code' else None
    else:
        for f in t.stack:
            if f.filename == 'your code': line = f.lineno
    t.stack = traceback.StackSummary.from_list(frames[-6:]); short = ''.join(t.format_exception_only()).strip()
    p = {'type': 'error', 'message': short.splitlines()[-1], 'text': ''.join(t.format(chain=False)).strip(), 'line': line}
    if frames and all(f.filename == 'checks' for f in frames): p['text'] = short # it never got into the learner's code: the way there only repeats the check
    if type(e) is NameError and e.name and frames and frames[-1].filename == 'checks': p.update(missing=e.name, message=f'The checks use {e.name}, but your code has nothing with that name. Compare it with the question.'); p['text'] = p['message']
    if isinstance(e, _Missing): p['message'] = p['text'] = f'The code that comes after yours uses {e.name}, but your code has nothing with that name. Compare it with the question.'
    return p

class _Missing(NameError): pass
def _needs(src, ns):
    '''The later code may need a name only when a page is opened. Say at once that it is missing.'''
    t = list(ast.walk(ast.parse(src))); own = {n.id for n in t if isinstance(n, ast.Name) and isinstance(n.ctx, ast.Store)} | {n.arg for n in t if isinstance(n, ast.arg)} | {n.name for n in t if isinstance(n, (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef))} | {(a.asname or a.name).split('.')[0] for n in t if isinstance(n, (ast.Import, ast.ImportFrom)) for a in n.names}
    for n in t:
        if isinstance(n, ast.Name) and n.id not in own and n.id not in ns and not hasattr(builtins, n.id): raise _Missing(n.id, name=n.id)

def _exec(src, name, ns, show_last):
    linecache.cache[name] = (len(src), None, src.splitlines(True), name)
    tree = ast.parse(src, name); last = tree.body[-1] if tree.body and isinstance(tree.body[-1], ast.Expr) and show_last else None
    if last is not None: tree.body.pop()
    exec(compile(tree, name, 'exec'), ns)
    if last is not None:
        v = eval(compile(ast.Expression(last.value), name, 'eval'), ns)
        if v is not None:
            pd = sys.modules.get('pandas'); print(v.to_string() if pd is not None and isinstance(v, (pd.DataFrame, pd.Series)) else repr(v))

def _comments(src):
    out = {}
    try:
        for t in tokenize.generate_tokens(io.StringIO(src).readline):
            if t.type == tokenize.COMMENT: out[t.start[0]] = t.string.lstrip('# ').strip()
    except Exception: pass
    return out

def _checks(tests, ns, out):
    linecache.cache['checks'] = (len(tests), None, tests.splitlines(True), 'checks'); notes = _comments(tests); res = []
    for node in ast.parse(tests, 'checks').body:
        if not isinstance(node, ast.Expr) or (isinstance(node.value, ast.Call) and isinstance(node.value.func, ast.Attribute)): # set-up: anything that is not an expression, and calls such as p.fill(1, 2)
            out.keep = []
            try: exec(compile(ast.Module([node], []), 'checks', 'exec'), ns)
            except Exception as e: p = _problem(e); res.append({'label': ast.get_source_segment(tests, node), 'note': '', 'ok': False, 'error': p['message'], 'line': p['line'], 'trace': p['text'], 'missing': p.get('missing')}); out.keep = None; return res
            out.keep = None; continue
        v, src = node.value, ast.get_source_segment(tests, node); ev = lambda n: eval(compile(ast.Expression(n), 'checks', 'eval'), ns)
        r = {'label': src, 'note': notes.get(node.end_lineno, '')}; out.keep = []
        try:
            if isinstance(v, ast.Compare) and len(v.ops) == 1 and isinstance(v.ops[0], ast.Eq):
                r['label'] = ast.get_source_segment(tests, v.left); want = ev(v.comparators[0]); got = ev(v.left); r.update(ok=same(got, want), got=show(got), want=show(want))
            else:
                got = ev(v)
                if isinstance(got, Verdict): r.update(ok=bool(got.ok), got=str(got.got), want=str(got.want))
                else: r.update(ok=bool(got), got=show(got), want='True')
        except Exception as e:
            p = _problem(e); r.update(ok=False, error=p['message'], line=p['line'], trace=p['text'], missing=p.get('missing'))
        printed = ''.join(out.keep)[:1500]; out.keep = None
        if printed: r['printed'] = printed
        res.append(r)
    return res

_limit, _filters = sys.getrecursionlimit(), warnings.filters[:]
def _clean(): # one Python serves every run of the page: put back what a program may have changed for good
    m = sys.modules; sys.settrace(None); sys.setprofile(None); sys.setrecursionlimit(_limit); gc.enable(); warnings.filters[:] = _filters
    if 'tracemalloc' in m: m['tracemalloc'].stop()
    if 'logging' in m:
        g = m['logging']; g.disable(0); g.setLogRecordFactory(g.LogRecord); g.root.setLevel(g.WARNING)
        for x in [g.root, *(x for x in g.root.manager.loggerDict.values() if isinstance(x, g.Logger))]:
            x.handlers[:] = [h for h in x.handlers if isinstance(h, g.NullHandler)]; x.filters.clear(); x.disabled = False
            if x is not g.root: x.setLevel(0); x.propagate = True
    if 'decimal' in m: m['decimal'].setcontext(m['decimal'].DefaultContext.copy())
    if 'numpy' in m: m['numpy'].seterr(divide='warn', over='warn', under='ignore', invalid='warn')

def desk_run(given, code, tests, emit, after=None):
    global _emit; _emit = emit; out, err = _Out('text'), _Out('err'); old = sys.stdout, sys.stderr; sys.stdout, sys.stderr = out, err; res = {'checks': []}
    ns = {'__name__': '__main__', '__builtins__': builtins, 'chart': chart, 'raises': raises, 'near': near, 'within': within, 'output': lambda: ''.join(out.all)}; import random; random.seed(7)
    if 'numpy' in sys.modules: sys.modules['numpy'].random.seed(7)
    env = dict(os.environ) # a variable that one example sets must not reach the next one
    try:
        if given: _exec(given, 'given code', ns, False)
        _exec(code, 'your code', ns, tests is None); out.flush()
        if after: _needs(after, ns); _exec(after, 'given code', ns, False)
        if tests is not None:
            res['checks'] = _checks(tests, ns, out); gone = {c.pop('missing', None) for c in res['checks']}
            if len(gone) == 1 and None not in gone: c = res['checks'][0]; res = {'checks': [], 'error': {'type': 'error', 'text': c['error'], 'message': c['error'], 'line': None}} # every check fails for the same reason: say it once
    except SystemExit:
        if tests is not None: res['error'] = {'type': 'error', 'text': 'Your program called exit(), so the checks could not run. Leave it out here.', 'message': 'The program called exit().', 'line': None}
    except BaseException as e: res['error'] = _problem(e)
    finally:
        if dict(os.environ) != env: os.environ.clear(); os.environ.update(env)
        _clean(); out.keep = None; out.flush(); err.flush(); sys.stdout, sys.stderr = old
    return json.dumps(res)
`;

export class PythonRunner {
  /* wheels: where vendor/py lies */
  constructor(py, wheels) { this.py = py; this.wheels = wheels; py.runPython(HARNESS); this.fn = py.globals.get('desk_run'); }
  /* Fetches the packages a program imports. It happens before the clock of a run starts, because a slow connection is no endless loop. */
  async prepare({ code, q = {}, lang = 'py' }, tell = () => {}) {
    const all = [q.given?.[lang], code, q.after?.[lang], q.tests?.[lang]].filter(Boolean).join('\n'), quiet = { messageCallback() {}, errorCallback: (m) => { this.trouble = String(m); } }; this.trouble = ''; if (/^\s*(import|from) (pandas|numpy)\b/m.test(all) && !this.py.loadedPackages.pandas) tell(/\bpandas\b/.test(all) ? 'Getting pandas, about 10 MB' : 'Getting numpy, about 3 MB');
    try { const { from, own } = needs(all); if (from.length || own.length) await prepare(this.py, all, this.wheels, quiet, tell); await this.py.loadPackagesFromImports(all, quiet); if (/\bzoneinfo\b|\btz_|\btz=/.test(all)) await this.py.loadPackage('tzdata', quiet); } catch (e) { this.trouble = String(e); }
  }
  go(q, lang, code, tests, emit) {
    let r; try { r = JSON.parse(this.fn(q.given?.[lang] || undefined, code, tests ?? undefined, (s) => emit(JSON.parse(s)), q.after?.[lang] || undefined)); } catch (e) {
      if (!/call stack|recursion/i.test(e)) throw e; // a property or a __repr__ that calls itself uses up the browser's own stack before Python counts to its limit, and this Python cannot go on
      return { checks: [], broken: true, error: { type: 'error', message: 'RecursionError: maximum recursion depth exceeded', text: 'RecursionError: maximum recursion depth exceeded\nA function, a method or a property calls itself again and again, and never stops.', line: null } };
    }
    if (this.trouble && /^ModuleNotFoundError/.test(r.error?.message)) r.error = { type: 'error', message: r.error.message, text: `${r.error.message}\nThis package has to be downloaded once. Check your internet connection and run it again.`, line: r.error.line }; return r;
  }
  async run({ code, q = {}, lang = 'py' }, emit = () => {}) { await this.prepare({ code, q, lang }); const out = []; const r = await this.go(q, lang, code, null, (x) => { out.push(x); emit(x); }); if (r.error) out.push(r.error); return { out, broken: r.broken }; }
  async check({ code, q, lang = 'py' }, emit = () => {}) {
    await this.prepare({ code, q, lang }); const out = []; const r = await this.go(q, lang, code, q.tests[lang], (x) => { out.push(x); emit(x); }); if (r.error) { out.push(r.error); return { out, checks: [], error: r.error, broken: r.broken }; }
    const broken = rules(q, code, 'py'); if (broken && r.checks.every((c) => c.ok)) r.checks.push({ label: 'How it is written', ok: false, why: broken }); return { out, checks: r.checks };
  }
}
