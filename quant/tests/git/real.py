"""Runs scripts with the git of this machine, inside a terminal, and prints what each step shows.

    python3 tests/git/real.py < scripts.json > answers.json

In:  [{"steps": [{"cmd": "git init", "edits": ["..."], "answers": ["y"]}, ...]}, ...]
Out: [[{"out": "...", "code": 0, "opened": [text of each editor as it was opened]}, ...], ...]

The page has its own git (js/git). This is how its answers are checked. Every git command moves a fixed clock by a minute, so hashes and dates
are the same on every run. A server at https://github.com/ is played by the folder /srv.
"""
import json, os, pty, re, select, shutil, subprocess, sys, tempfile, time
from concurrent.futures import ThreadPoolExecutor

START = 1772442000  # Mon 2 Mar 2026, 09:00 UTC
PEOPLE = {'you': 'You', 'mia': 'Mia Chen', 'ben': 'Ben Okoye', 'bot': 'Release Bot'}
GIT = r'''#!/bin/bash
n=$(<"$DESK_T/tick"); n=$((n+60)); echo $n > "$DESK_T/tick"
export GIT_AUTHOR_DATE="@$n +0000" GIT_COMMITTER_DATE="@$n +0000" GIT_TEST_DATE_NOW=$n
exec /usr/bin/git "$@"
'''
EDITOR = r'''#!/usr/bin/python3 -IS
import os, sys
t = os.environ['DESK_T']; step = open(t + '/step').read().strip(); k = 1
while os.path.exists(f'{t}/used.{step}.{k}'): k += 1
open(f'{t}/used.{step}.{k}', 'w').close(); f = f'{t}/edit.{step}.{k}'; path = sys.argv[-1]
if os.path.exists(path): open(f'{t}/open.{step}.{k}', 'w').write(open(path).read())
if os.path.exists(f):
    new = open(f).read()
    if path.endswith('git-rebase-todo'):  # lines without a hash name a commit by its subject
        old = [l.split(' ', 2) for l in open(path).read().split('\n') if l and l[0] != '#']; out = []
        for l in new.split('\n'):
            w = l.split(' ', 1); hit = [o for o in old if len(w) > 1 and len(o) > 2 and o[2] == w[1]]
            out.append(f'{w[0]} {hit[0][1]} {w[1]}' if hit else l)
        new = '\n'.join(out)
    open(path, 'w').write(new)
'''
SETUP = r'''
as() { eval "DESK_AT_$USER=\$PWD"; export USER=$1 HOME="$DESK_T/home/$1"; local v="DESK_AT_$1"; cd "${!v:-$HOME}"; }
at() { date -u -d "$*" +%s > "$DESK_T/tick"; }
server() { /usr/bin/git init -q --bare "$DESK_T/srv/$1.git"; /usr/bin/git -C "$DESK_T/srv/$1.git" config receive.denyDeleteCurrent refuse; }
protect() { sed "s/BRANCH/${2:-main}/g" "$DESK_T/protect" > "$DESK_T/srv/$1.git/hooks/update"; chmod +x "$DESK_T/srv/$1.git/hooks/update"; }
'''
# github.com, played by the folder srv: git asks a helper for https and the program ssh for git@github.com:...
HTTPS = r'''#!/bin/bash
u=$2; case "$u" in https://github.com/*|https://*@github.com/*) ;; *) h=${u#https://}; echo "fatal: unable to access '${u%/}/': Could not resolve host: ${h%%/*}" >&2; exit 128;; esac
p="$DESK_T/srv/${u#https://*github.com/}"; p=${p%/}; [ -d "$p" ] || p="$p.git"; [ -d "$p" ] || { printf "remote: Repository not found.\nfatal: repository '%s/' not found\n" "${u%/}" >&2; exit 128; }
while read -r line; do case "$line" in capabilities) printf 'connect\n\n';; 'connect '*) echo; unset GIT_DIR GIT_WORK_TREE GIT_PREFIX; exec /usr/bin/git "${line#connect git-}" "$p";; *) exit 0;; esac; done
'''
SSH = r'''#!/bin/bash
while [ $# -gt 0 ]; do case "$1" in -o|-p) shift 2;; -*) shift;; *) break;; esac; done
[ "$1" = git@github.com ] || { echo "ssh: Could not resolve hostname ${1#*@}: Name or service not known" >&2; exit 255; }
c=$2; s=${c%% *}; n=${c#* }; n=${n//\'/}; p="$DESK_T/srv/${n#/}"; [ -d "$p" ] || p="$p.git"; [ -d "$p" ] || { echo "ERROR: Repository not found." >&2; exit 1; }
unset GIT_DIR GIT_WORK_TREE GIT_PREFIX; exec /usr/bin/git "${s#git-}" "$p"
'''
def programs(where):
    real = subprocess.run(['/usr/bin/git', '--exec-path'], capture_output=True, text=True).stdout.strip()
    for n in os.listdir(real):
        if n != 'git-remote-https': os.symlink(f'{real}/{n}', f'{where}/{n}')
    open(f'{where}/git-remote-https', 'w').write(HTTPS); os.chmod(f'{where}/git-remote-https', 0o755)
# The hook behind "protect", as js/git/shell.js has it.
PROTECT = re.search(r'PROTECT = `([^`]*)`', open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../js/git/shell.js')).read())[1]
NOISE = re.compile(r'^(remote: )?(Enumerating objects|Counting objects|Compressing objects|Writing objects|Receiving objects|Resolving deltas|Unpacking objects|Total \d+|Delta compression|Checking object directories|Checking objects|Checking connectivity|Updating files|Rebasing \(|Everything is|Building|Expanding|Removing duplicate|Finding|Enumerating cruft|Traversing cruft|Renaming remote references|fatal: the remote end hung up unexpectedly$|hint: Waiting for your editor|color\.ui=never$)')

def clean(raw, root):
    t = raw.replace('\r\n', '\n'); t = re.sub(r'\x1b\[K', '\x7f', t); t = re.sub(r'\x1b\[[0-9;]*m', '', t); lines = []
    for l in t.split('\n'):
        parts = l.split('\r'); l = parts[-1] if parts[-1] else next((p for p in reversed(parts) if p), ''); l = l.replace('\x7f', '')
        if (NOISE.match(l) and not l.startswith('Everything is up')): continue
        lines.append(l)
    return re.sub(r'(?m)^/step\.\d+\.sh: line \d+: ', 'bash: ', '\n'.join(lines).replace(root, ''))

def opened(root, i):
    out = []
    while os.path.exists(f'{root}/used.{i}.{len(out) + 1}'): f = f'{root}/open.{i}.{len(out) + 1}'; out.append(open(f).read().replace(root, '') if os.path.exists(f) else '')
    return out

PROMPT = re.compile(r'(\[[a-zA-Z,/?]+\]\? |go to which hunk\? |search for regex\? )')
def echo(t, answers):
    left = list(answers or []); return PROMPT.sub(lambda m: m[1] + (left.pop(0) + '\n' if left else ''), t)

def run(script):
    root = tempfile.mkdtemp(prefix='desk', dir=os.environ.get('DESK_TMP') or None)
    try:
        for d in ('bin', 'srv', 'tpl/hooks', 'tpl/info'): os.makedirs(f'{root}/{d}')
        open(f'{root}/tpl/info/exclude', 'w').close(); open(f'{root}/tick', 'w').write(str(START))
        for p, name in PEOPLE.items():
            os.makedirs(f'{root}/home/{p}'); open(f'{root}/home/{p}/.gitconfig', 'w').write(f'[user]\n\tname = {name}\n\temail = {p}@desk.example\n[init]\n\tdefaultBranch = main\n')
        for n, text in [('git', GIT), ('ssh', SSH)] + [(e, EDITOR) for e in ('desk-editor', 'nano', 'vim', 'vi', 'edit', 'code')]:
            open(f'{root}/bin/{n}', 'w').write(text); os.chmod(f'{root}/bin/{n}', 0o755)
        open(f'{root}/protect', 'w').write(PROTECT); drive = [SETUP, f'cd "$HOME"']
        for i, s in enumerate(script['steps']):
            open(f'{root}/step.{i}.sh', 'w').write(s['cmd'] + '\n'); feed = ''
            for k, e in enumerate(s.get('edits') or []): open(f'{root}/edit.{i}.{k + 1}', 'w').write(e if not e or e.endswith('\n') else e + '\n')
            if s.get('answers'): open(f'{root}/answers.{i}', 'w').write('\n'.join(s['answers']) + '\n'); feed = f' < "$DESK_T/answers.{i}"'
            drive.append(f'echo {i} > "$DESK_T/step"; printf "\\001"; (exit $last); . "$DESK_T/step.{i}.sh"{feed}; last=$?; printf "\\002%d\\003" $last')
        open(f'{root}/drive.sh', 'w').write('\n'.join(drive) + '\n')
        env = {'PATH': f'{root}/bin:/usr/local/bin:/usr/bin:/bin', 'HOME': f'{root}/home/you', 'USER': 'you', 'DESK_T': root, 'LC_ALL': 'C.UTF-8', 'TERM': 'xterm', 'TZ': 'UTC', 'COLUMNS': '80', 'LINES': '24', 'GIT_PAGER': 'cat', 'GIT_EDITOR': f'{root}/bin/desk-editor', 'GIT_CONFIG_NOSYSTEM': '1', 'GIT_TEMPLATE_DIR': f'{root}/tpl', 'GIT_CEILING_DIRECTORIES': root, 'GIT_CONFIG_COUNT': '1', 'GIT_CONFIG_KEY_0': 'color.ui', 'GIT_CONFIG_VALUE_0': 'never', 'GIT_EXEC_PATH': LIB, 'last': '0'}
        master, slave = pty.openpty(); import fcntl, struct, termios
        fcntl.ioctl(slave, termios.TIOCSWINSZ, struct.pack('HHHH', 24, 80, 0, 0))
        p = subprocess.Popen(['/bin/bash', '--norc', '--noprofile', f'{root}/drive.sh'], stdin=slave, stdout=slave, stderr=slave, env=env, cwd=f'{root}/home/you', start_new_session=True); os.close(slave)
        raw, end = b'', time.time() + float(os.environ.get('DESK_LIMIT', 20))
        while time.time() < end:
            r, _, _ = select.select([master], [], [], 0.2)
            if r:
                try: b = os.read(master, 65536)
                except OSError: break
                if not b: break
                raw += b
            elif p.poll() is not None: break
        late = p.poll() is None and time.time() >= end
        if p.poll() is None: p.kill()
        p.wait(); os.close(master); text = raw.decode('utf8', 'replace'); out = []
        for part in re.findall(r'\x01(.*?)(?:\x02(\d+)\x03|$)', text, re.S): out.append({'out': echo(clean(part[0], root), script['steps'][len(out)].get('answers')), 'code': int(part[1]) if part[1] else -1, 'opened': opened(root, len(out))})
        if late and out: out[-1]['out'] += '\n(it waits for something)'
        return out
    finally: shutil.rmtree(root, ignore_errors=True)

if __name__ == '__main__':
    with tempfile.TemporaryDirectory(prefix='desklib', dir=os.environ.get('DESK_TMP') or None) as LIB:
        programs(LIB)
        with ThreadPoolExecutor(int(os.environ.get('DESK_JOBS', 6))) as pool: json.dump(list(pool.map(run, json.load(sys.stdin))), sys.stdout, ensure_ascii=False)
