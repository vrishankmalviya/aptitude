/* FastAPI inside Pyodide: the packages it needs, and a TestClient that works without threads. */
/* What Pyodide does not bring itself, pure Python, kept in vendor/py. */
const WHEELS = { multipart: 'python_multipart-0.0.37', jwt: 'pyjwt-2.15.1', pwdlib: 'pwdlib-0.4.2', settings: 'pydantic_settings-2.16.4', dotenv: 'python_dotenv-1.2.4', email: 'email_validator-2.4.0' };
const wheel = (n) => `${WHEELS[n]}-py3-none-any.whl`;
export const wheels = Object.keys(WHEELS).map(wheel);

/* anyio hands plain functions to a thread and runs the app of a TestClient in another one. A page has no threads, so here both run on the spot. */
const PATCH = String.raw`
import asyncio, concurrent.futures, contextlib
import anyio, anyio.from_thread, anyio.lowlevel, anyio.to_thread
from asyncio import events
async def _direct(func, *args, abandon_on_cancel=False, cancellable=None, limiter=None):
    await anyio.lowlevel.checkpoint()
    return func(*args)
anyio.to_thread.run_sync = _direct
class _Future:
    def __init__(self, portal, task): self.portal, self.task = portal, task
    def _wait(self):
        if not self.task.done(): self.portal._in(asyncio.wait([self.task]))
    def result(self, timeout=None):
        self._wait()
        try: return self.task.result()
        except asyncio.CancelledError: raise concurrent.futures.CancelledError() from None
    def exception(self, timeout=None): self._wait(); return self.task.exception()
    def cancel(self): return self.task.cancel()
    def done(self): return self.task.done()
class _Portal:
    def __init__(self): self.loop = DeskLoop()
    def _in(self, coro):
        outer = events._get_running_loop(); events._set_running_loop(None)
        try: return self.loop.run_until_complete(coro)
        finally: events._set_running_loop(outer)
    @staticmethod
    async def _go(func, args, more={}):
        r = func(*args, **more)
        return await r if hasattr(r, '__await__') else r
    def call(self, func, *args): return self._in(self._go(func, args))
    def start_task_soon(self, func, *args, name=None): return _Future(self, self.loop.create_task(self._go(func, args), name=name))
    def start_task(self, func, *args, name=None):
        ready = self.loop.create_future()
        class Status:
            def started(self, value=None):
                if not ready.done(): ready.set_result(value)
        async def go():
            try: return await func(*args, task_status=Status())
            except BaseException as e:
                if not ready.done(): ready.set_exception(e)
                raise
        async def wait(): return await ready
        f = _Future(self, self.loop.create_task(go(), name=name)); return f, self._in(wait())
    @contextlib.contextmanager
    def wrap_async_context_manager(self, cm):
        v = self._in(cm.__aenter__())
        try: yield v
        except BaseException as e:
            if not self._in(cm.__aexit__(type(e), e, e.__traceback__)): raise
        else: self._in(cm.__aexit__(None, None, None))
@contextlib.contextmanager
def _portal(backend='asyncio', backend_options=None, *, name=None):
    p = _Portal()
    try: yield p
    finally:
        for t in asyncio.all_tasks(p.loop): t.cancel()
        try: p._in(asyncio.sleep(0))
        finally: p.loop.close()
anyio.from_thread.start_blocking_portal = _portal
import fastapi, fastapi.testclient # the first import takes a second or more, so it happens here and not in a run with a time limit
`;

/* Which packages a program needs beyond what its imports say. Returns true when it is a web program. */
export function needs(src) {
  const has = (re) => re.test(src), web = has(/\b(fastapi|starlette)\b/), own = [], from = [];
  if (web) { from.push('fastapi', 'httpx'); own.push('multipart'); } if (has(/\bpwdlib\b/)) { from.push('argon2-cffi', 'bcrypt'); own.push('pwdlib'); }
  if (has(/^\s*(import|from) jwt\b/m)) { own.push('jwt'); if (has(/\b(RS|ES|PS)256\b|\bcryptography\b/)) from.push('cryptography'); } if (has(/\bpydantic_settings\b/)) { from.push('pydantic'); own.push('dotenv', 'settings'); } if (has(/\bEmailStr\b|\bemail_validator\b/)) { from.push('idna'); own.push('email'); }
  return { web, from, own };
}
/* Loads what is missing. base is where vendor/py lies, tell says what is being fetched. */
export async function prepare(py, src, base, quiet, tell = () => {}) {
  const { web, from, own } = needs(src), have = new Set(Object.keys(py.loadedPackages)), missing = from.filter((n) => !have.has(n)); (py.desk ||= { own: new Set(), web: false });
  if (missing.length) { tell(missing.includes('fastapi') ? 'Getting FastAPI, about 4 MB' : `Getting ${missing[0]}`); await py.loadPackage(missing, quiet); }
  for (const n of own) if (!py.desk.own.has(n)) { await py.loadPackage(`${base}${wheel(n)}`, quiet); py.desk.own.add(n); }
  /* jwt looks for cryptography once, at its first import. If an earlier program used jwt without it, jwt has to be imported again. */
  if (py.loadedPackages.cryptography && !py.desk.crypto) { py.runPython("import sys\nfor n in [n for n in sys.modules if n.split('.')[0] == 'jwt']: del sys.modules[n]"); py.desk.crypto = true; }
  if (web && !py.desk.web) { tell('Starting FastAPI'); py.runPython(PATCH); py.desk.web = true; }
}
