/* What the Tab key offers: commands, branches, files and the options the lessons use. */
import { ABOUT, commands } from './git.js';
import { TOOLS } from './shell.js';

const OPTIONS = {
  add: '--all --patch --update --intent-to-add', branch: '--all --contains --copy --delete --force --format= --list --merged --move --no-merged --set-upstream-to= --show-current --sort= --unset-upstream', checkout: '--detach --ours --theirs --track', 'cherry-pick': '--abort --continue --edit --no-commit --skip',
  clean: '--dry-run --force', clone: '--bare --branch --depth', commit: '--all --allow-empty --amend --fixup= --message --no-edit --no-verify --patch --signoff --verbose', diff: '--cached --check --name-only --name-status --staged --stat --word-diff', fetch: '--all --prune --tags', log: '--all --author= --decorate --first-parent --follow --format= --graph --grep= --max-count= --merges --no-merges --oneline --patch --reverse --since= --stat --until=',
  merge: '--abort --continue --ff-only --no-commit --no-ff --squash', pull: '--ff-only --no-rebase --rebase', push: '--all --delete --dry-run --follow-tags --force --force-with-lease --set-upstream --tags', rebase: '--abort --autosquash --autostash --continue --edit-todo --exec --interactive --onto --root --skip', reset: '--hard --keep --mixed --soft', restore: '--ours --patch --source= --staged --theirs --worktree', revert: '--abort --continue --mainline --no-commit --no-edit --skip',
  rm: '--cached --force', show: '--format= --name-only --stat', stash: '', status: '--branch --ignored --short', switch: '--create --detach --discard-changes --force-create --orphan --track', tag: '--annotate --contains --delete --list --message --points-at --sort=', worktree: '',
};
const PARTS = { stash: 'apply branch clear drop list pop push show', worktree: 'add list lock move prune remove', bisect: 'bad good log replay reset run skip start', remote: 'add get-url prune remove rename set-url show -v', reflog: 'show expire', config: '--get --global --list --unset' };
const HELPERS = new Set(['as', 'at', 'server', 'protect', 'return', 'break', 'continue', 'set', 'wait', 'source', 'unset', '[', '.', ':']), NAMES = new Set('switch checkout merge rebase branch log diff show reset revert cherry-pick push pull fetch tag restore worktree bisect describe rev-parse merge-base cat-file blame'.split(' '));
const refs = (s) => { const r = s.world.find(s.shell.cwd)?.repo; return r ? ['HEAD', ...r.names().filter((n) => !/^refs\/(stash|bisect)/.test(n)).map((n) => n.replace(/^refs\/(heads|tags|remotes)\//, ''))] : []; };
function files(s, word) { const cut = word.lastIndexOf('/') + 1, dir = word.slice(0, cut), at = s.shell.path(dir.replace(/^~(?=\/|$)/, s.shell.home) || '.'), { fs } = s.world; if (!fs.isDir(at)) return []; const tail = word.slice(cut); return fs.list(at).filter((n) => n.startsWith('.') === tail.startsWith('.') && n !== '.git').map((n) => `${dir}${n.replace(/ /g, '\\ ')}${fs.isDir(`${at === '/' ? '' : at}/${n}`) ? '/' : ''}`); }
/* text: the line up to the cursor. Gives { word, list }: the word that is being typed, and everything it could become. */
export function complete(s, text) {
  const part = /(?:^|[|;&(]|&&|\|\|)\s*([^|;&(]*)$/.exec(text)[1], words = part.split(/\s+/), word = words.pop(), only = (l) => [...new Set(l)].filter((x) => x.startsWith(word) && (x !== word || x.endsWith('/'))).sort(); if (!words.length) return { word, list: only(['git', ...Object.keys(TOOLS).filter((t) => !HELPERS.has(t))]) };
  if (words[0] !== 'git') return { word, list: only(files(s, word)) }; const args = words.slice(1).filter((w, i, a) => !(w.startsWith('-') && !a.slice(0, i).some((x) => !x.startsWith('-')))), cmd = args[0]; if (!cmd) return { word, list: only(Object.keys(ABOUT).filter((c) => commands.includes(c))) };
  if (word.startsWith('--')) return { word, list: only((OPTIONS[cmd] || '').split(' ')) }; if (PARTS[cmd] && args.length === 1) return { word, list: only(PARTS[cmd].split(' ')) }; const remote = ['push', 'pull', 'fetch'].includes(cmd) && args.length === 1 ? s.world.find(s.shell.cwd)?.repo.remotes() || [] : [];
  const names = NAMES.has(cmd) && !words.includes('--') ? refs(s) : [], range = /^(.*\.\.)(.*)$/.exec(word); if (range) return { word: range[2], list: refs(s).filter((n) => n.startsWith(range[2]) && n !== range[2]).sort() }; return { word, list: only([...remote, ...names, ...files(s, word)]) };
}
/* How far all of them are the same. */
export const common = (list) => list.reduce((a, b) => { let i = 0; while (i < a.length && a[i] === b[i]) i++; return a.slice(0, i); });
