/* The "break it by hand" questions: a tiny two-thread machine the learner steps through.
   shared x = 0 / thread A / step code | what it says / [guard] step / broken when expr / goal text */
export function parseThreads(src) {
  const m = { shared: [], threads: [], broken: 'false', goal: '' }; let t = null;
  for (const raw of src.split('\n')) {
    const l = raw.trim(); if (!l) continue; let x;
    if ((x = /^shared (\w+) = (.*)$/.exec(l))) m.shared.push([x[1], x[2]]); else if ((x = /^thread (.+)$/.exec(l))) m.threads.push(t = { name: x[1], steps: [] });
    else if ((x = /^broken when (.*)$/.exec(l))) m.broken = x[1]; else if ((x = /^goal (.*)$/.exec(l))) m.goal = x[1];
    else { x = /^(?:\[(.*?)\]\s*)?(.*?)(?:\s+\|\s+(.*))?$/.exec(l); t.steps.push({ guard: x[1] || '', code: x[2], says: x[3] || x[2] }); }
  }
  return m;
}
const evaluate = (code, s) => new Function('s', `with (s) { return (${code}); }`)(s), exec = (code, s) => { new Function('s', `with (s) { ${code} }`)(s); };
export class Machine {
  constructor(m) { this.m = m; this.reset(); }
  reset() { this.s = {}; for (const [k, v] of this.m.shared) this.s[k] = evaluate(v, {}); this.at = this.m.threads.map(() => 0); this.log = []; }
  can(i) { const st = this.m.threads[i].steps[this.at[i]]; return !!st && (!st.guard || !!evaluate(st.guard, this.s)); }
  step(i) { if (!this.can(i)) return false; exec(this.m.threads[i].steps[this.at[i]].code, this.s); this.log.push([i, this.at[i]]); this.at[i]++; return true; }
  get finished() { return this.at.every((a, i) => a >= this.m.threads[i].steps.length); }
  get deadlock() { return !this.finished && !this.m.threads.some((_, i) => this.can(i)); }
  get over() { return this.finished || this.deadlock; }
  get broken() { return this.over && !!evaluate(this.m.broken, { ...this.s, deadlock: this.deadlock }); }
}
/* Every possible order: how many break the rule, and one that does. */
export function explore(src) {
  const m = parseThreads(src); let total = 0, bad = 0, sample = null;
  const go = (path) => { const x = new Machine(m); path.forEach((i) => x.step(i)); if (x.over) { total++; if (x.broken) { bad++; sample ||= path; } return; } m.threads.forEach((_, i) => { if (x.can(i)) go([...path, i]); }); };
  go([]); return { total, bad, sample };
}
