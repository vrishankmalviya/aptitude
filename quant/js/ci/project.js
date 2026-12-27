/* The project behind the workflows of the lessons, and the short notation in which a question changes it. */
export const PROJECT = {
  'README.md': '# The service of the trading desk\n', 'app/main.py': 'from fastapi import FastAPI\n\napp = FastAPI()\n', 'app/fees.py': 'def fee(quantity, price):\n    return max(1.0, quantity * price * 0.0005)\n', 'tests/test_fees.py': 'from app.fees import fee\n\n\ndef test_fee():\n    assert fee(100, 10) == 1.0\n', 'tests/test_main.py': 'def test_health():\n    assert True\n',
  'requirements.txt': 'fastapi\npytest\nruff\nmypy\nbuild\n', 'pyproject.toml': '[project]\nname = "desk"\nversion = "1.0"\n', Dockerfile: 'FROM python:3.13-slim\nCOPY . /srv\nRUN pip install -r /srv/requirements.txt\nCMD ["uvicorn", "app.main:app"]\n',
  'scripts/deploy.sh': '# deploy.sh <place> <version>: puts a version on staging or production\n', 'scripts/smoke.sh': '# smoke.sh <place>: asks the running version whether it is well\n', 'scripts/rollback.sh': '# rollback.sh <place>: puts the version before back\n', 'docs/guide.md': '# Guide\n',
};
export const SECRETS = { DEPLOY_KEY: 'dk-7731-prod', DATA_KEY: 'data-4410', SLACK_URL: 'https://hooks.chat.example/T01/B77/x9' };
const quoted = (s) => /^"(.*)"$/.exec(s)?.[1];
/* What a command does today: "pytest fails on 3.13", "smoke.sh production fails twice", "pytest takes 300 s", "backtest.py prints "sharpe 0.4"", "deploy.sh needs DEPLOY_KEY". */
export function fact(s) {
  let m; if (/^(the )?new version is broken$/.test(s)) return { does: 'broken', words: ['-'] };
  if ((m = /^(.+?) needs the service (\w+)$/.exec(s))) return { does: 'needs', words: m[1].split(' '), service: m[2] }; if ((m = /^(.+?) needs ([A-Z][A-Z0-9_]+)$/.exec(s))) return { does: 'needs', words: m[1].split(' '), name: m[2] };
  if ((m = /^(.+?) takes (\d+) (s|min)$/.exec(s))) return { does: 'takes', words: m[1].split(' '), seconds: m[2] * (m[3] === 'min' ? 60 : 1) }; if ((m = /^(.+?) prints (".*")$/.exec(s))) return { does: 'prints', words: m[1].split(' '), text: quoted(m[2]).replaceAll('\\n', '\n') };
  if ((m = /^(.+?) (fails|hangs)(?: on (\S+))?(?: (once|twice|(\d+) times))?(?: with (".*"))?$/.exec(s))) return { does: m[2], words: m[1].split(' '), on: m[3], times: m[4] && (m[4] === 'once' ? 1 : m[4] === 'twice' ? 2 : Number(m[5])), text: m[6] && quoted(m[6]) }; return null;
}
/* The project of a question: the usual one, changed line by line. */
export function project(text = '') {
  const p = { files: { ...PROJECT }, secrets: Object.fromEntries(Object.entries(SECRETS).map(([k, v]) => [k, { value: v }])), vars: {}, facts: [], places: {} }, L = text.split('\n'); let m;
  for (let i = 0; i < L.length; i++) {
    const l = L[i].trim(); if (!l || l[0] === '#') continue; const f = fact(l); if (f) { p.facts.push(f); continue; }
    if ((m = /^no (\S+)$/.exec(l))) { for (const k of Object.keys(p.files)) if (k === m[1] || k.startsWith(`${m[1].replace(/\/$/, '')}/`)) delete p.files[k]; } else if ((m = /^secret ([A-Z0-9_]+)(?: only in (\w+))?$/.exec(l))) p.secrets[m[1]] = { value: SECRETS[m[1]] || `value-of-${m[1].toLowerCase()}`, place: m[2] }; else if ((m = /^variable ([A-Z0-9_]+) = (.*)$/.exec(l))) p.vars[m[1]] = m[2];
    else if ((m = /^(\w+) needs an approval$/.exec(l))) (p.places[m[1]] ||= {}).approval = true; else if ((m = /^(\w+) only from (\S+)$/.exec(l))) (p.places[m[1]] ||= {}).from = m[2];
    else if ((m = /^([\w./-]+):(?: (.*))?$/.exec(l))) { if (m[2] !== undefined) p.files[m[1]] = `${m[2]}\n`; else { const own = []; while (i + 1 < L.length && (/^ {2}/.test(L[i + 1]) || !L[i + 1].trim())) own.push(L[++i].slice(2)); p.files[m[1]] = `${own.join('\n').trimEnd()}\n`; } } else if (/^[\w./-]+$/.test(l)) p.files[l] = p.files[l] || `# ${l}\n`; else throw new Error(`The project does not understand this line: ${l}`);
  } return p;
}
