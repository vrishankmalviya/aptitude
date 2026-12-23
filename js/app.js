{
  const { topics, levels, tracks, tableTopic, tools, makeRound, readAnswer, isRight, answerText } = Bank;
  const ROUND = 10, MOCK = 20, PASS = 8, TABLES = 19, TRIES = 3, KEY = 'aptitude.v1';
  const app = document.getElementById('app');
  const $ = (id) => document.getElementById(id);
  const tables = Array.from({ length: TABLES }, (_, i) => tableTopic(i + 1));
  const byId = (id) => topics.find((t) => t.id === id) || tables.find((t) => t.id === id);
  const inTrack = (id) => topics.filter((t) => levels.find((l) => l.n === t.level).track === id);
  const tint = (l) => `--c:var(--l${l.n % 10})`;
  const secs = (n) => `${n.toFixed(1)} s`;

  /* Scores stay on this device. If storage is blocked, they last for the visit. */
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(KEY)) || {}; } catch {}
  const store = () => { try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch {} };
  const LINK = 'aptitude.sync';
  let link = null;
  try { link = JSON.parse(localStorage.getItem(LINK)); } catch {}
  // Draws the open page again when scores arrive from another device.
  let redraw = null, showSync = null;
  const cloud = Sync.create({
    getScores: () => saved,
    setScores: (next) => { saved = next; store(); redraw?.(); },
    store: { get: () => link, set: (next) => { link = next; try { if (next) localStorage.setItem(LINK, JSON.stringify(next)); else localStorage.removeItem(LINK); } catch {} } },
    onStatus: () => showSync?.(),
  });
  // Another tab changed the scores or the link.
  addEventListener('storage', (e) => {
    try {
      if (e.key === KEY) { saved = JSON.parse(e.newValue) || {}; redraw?.(); }
      if (e.key === LINK) { link = JSON.parse(e.newValue); showSync?.(); }
    } catch {}
  });
  const passed = (t) => (saved[t.id]?.best || 0) >= PASS;

  let game = null, ticker = 0, jump = 0;
  const stop = () => { clearInterval(ticker); clearTimeout(jump); game = null; redraw = showSync = null; closeTrick(); };

  /* ---------- Pages ---------- */
  const tabs = [['calc', 'Calculate', '#/calc'], ['aptitude', 'Aptitude', '#/aptitude'], ['tables', 'Tables', '#/tables'], ['learn', 'Learn', '#/learn'], ['finance', 'Finance', '#/finance'], ['code', 'Code', 'quant/']];
  // Where the current round goes when you leave it.
  let from = '#/calc';
  function page(tab, html) {
    app.innerHTML = `<nav class="tabs" aria-label="Sections"><a class="home" href="#/" aria-label="Home"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 11.5 12 4l9 7.5M6 9.5V20h12V9.5"/></svg></a>${tabs.map(([id, name, to]) => `<a href="${to}" ${id === tab ? 'aria-current="page"' : ''}>${name}</a>`).join('')}</nav><div class="page">${html}</div>`;
    from = location.hash;
  }
  const intro = {
    calc: ['Do the maths in your head', 'Ten questions a round. Type each answer. No calculator.'],
    aptitude: ['Turn word problems into quick sums', 'The question types that come up in aptitude exams, from HCF to data tables.'],
    finance: ['Read a company in numbers', 'Margins, EBITDA, ROE and valuation, worked out in your head.'],
  };

  /* The first screen: one door for each subject. Quant opens here when it is ready. */
  function homePage() {
    const own = topics.filter((t) => tracks.some((x) => inTrack(x.id).includes(t))), done = own.filter(passed).length;
    app.innerHTML = `<div class="doors"><header class="band"><div class="wrap"><h1>What do you want to learn?</h1></div></header>
      <nav aria-label="Subjects">
        <a class="door band math" href="#/calc"><span class="wrap"><b>Math</b><span>${done ? `${done} of ${own.length} topics passed` : 'Mental maths, aptitude and finance'}</span></span></a>
        <a class="door band english" href="english/"><span class="wrap"><b>English</b><span>5 new words a day, sentences and poems</span></span></a>
        <div class="door band quant"><span class="wrap"><b>Quant</b><span>Coming soon</span></span></div>
      </nav></div>`;
    redraw = homePage;
  }

  function trackPage(id) {
    const own = inTrack(id), next = own.find((t) => !passed(t)) || own[0], done = own.filter(passed).length;
    const at = tracks.findIndex((t) => t.id === id), before = tracks.slice(0, at).filter((t) => !inTrack(t.id).every(passed));
    const ready = before[0], rest = before.flatMap((t) => inTrack(t.id)).filter((t) => !passed(t)).length;
    const bead = (t) => `<a class="bead" href="#/topic/${t.id}" aria-label="${t.name}${passed(t) ? ', passed' : ''}" title="${t.name}">${t.bead}</a>`;
    const note = (t) => { const s = saved[t.id]; return s ? `${s.best}/${ROUND}, ${secs(s.time)}` : `aim ${t.secs} s`; };
    const mix = (key, label) => { const s = saved[`mix-${key}`]; return `<a class="alt" href="#/mix/${key}">${label}${s ? ` (best ${s.best}/${s.of || ROUND})` : ''}</a>`; };
    page(id, `
      <header class="hero band"><div class="wrap">
        <div>
          <h1>${intro[id][0]}</h1>
          <p class="lead">${intro[id][1]}</p>
          ${ready ? `<p class="gate">Best after ${before.map((t) => t.name).join(' and ')}. You have ${rest} topics left there. <a href="${ready.path}">Go to ${ready.name}</a></p>` : ''}
          <div class="acts">
            <a class="go" href="#/topic/${next.id}">${done ? 'Continue' : 'Start'}: ${next.name}</a>
            ${mix(id, `Mock test, ${MOCK} questions`)}
          </div>
          <p class="small">${done ? `${done} of ${own.length} topics passed.` : 'Each bead is a topic.'} Get ${PASS} of ${ROUND} right first time to slide a bead across.</p>
        </div>
        <nav class="abacus" aria-label="All topics"><div class="rods">
          ${levels.filter((l) => l.track === id).map((l) => { const row = own.filter((t) => t.level === l.n);
            return `<div class="rod" style="${tint(l)}">${row.filter(passed).map(bead).join('')}<span class="slack"></span>${row.filter((t) => !passed(t)).map(bead).join('')}</div>`; }).join('')}
        </div></nav>
      </div></header>
      ${levels.filter((l) => l.track === id).map((l) => `<section class="level band" style="${tint(l)}"><div class="wrap">
        <div><h2>${l.name}</h2><p>${l.about}</p><div class="acts">${mix(l.n, 'Mixed test')}<a class="link" href="#/learn/${l.n}">Read the guide</a></div></div>
        <ul class="topics">${own.filter((t) => t.level === l.n).map((t) =>
          `<li><a class="${passed(t) ? 'done' : ''}" href="#/topic/${t.id}"><i></i><b>${t.name}</b><span>${note(t)}</span></a></li>`).join('')}</ul>
      </div></section>`).join('')}
      <footer class="band"><div class="wrap"><p class="small">${link ? 'Your scores are the same on all your connected devices.' : 'Your scores are saved in this browser only.'} <a class="link" href="#/sync">${link ? 'Sync settings' : 'Use on all my devices'}</a></p>
        ${Object.keys(saved).length ? '<button class="link" id="reset">Clear my scores</button>' : ''}</div></footer>`);
    $('reset')?.addEventListener('click', () => {
      if (confirm(link ? 'Clear all your scores on all your devices?' : 'Clear all your scores?')) { saved = {}; store(); cloud.cleared(); trackPage(id); scrollTo(0, 0); }
    });
    redraw = () => trackPage(id);
  }

  function tablesPage(n) {
    page('tables', `
      <section class="hero band"><div class="wrap one">
        <h1>Table of ${n}</h1>
        <div class="nums" role="navigation" aria-label="Choose a table">${tables.map((t) => `<a href="#/tables/${t.table}" class="${passed(t) ? 'done' : ''}" ${t.table === n ? 'aria-current="page"' : ''} ${passed(t) ? `aria-label="${t.table}, passed"` : ''}>${t.table}</a>`).join('')}</div>
        <ol class="table" id="table">${Array.from({ length: 20 }, (_, i) => `<li><button type="button"><span>${n} × ${i + 1}</span><b>${n * (i + 1)}</b></button></li>`).join('')}</ol>
        <div class="acts">
          <button class="alt" id="cover" aria-pressed="false">Cover the answers</button>
          <a class="go" href="#/topic/table-${n}">Test me on ${n}</a>
          <a class="alt" href="#/mix/tables">Test all, 1 to ${TABLES}</a>
        </div>
        <p class="small">Read the table aloud, cover it, and press a row to check yourself. Tables you pass are filled in above.</p>
      </div></section>`);
    const list = $('table'), btn = $('cover');
    btn.addEventListener('click', () => {
      const on = list.classList.toggle('covered');
      list.querySelectorAll('.seen').forEach((x) => x.classList.remove('seen'));
      btn.setAttribute('aria-pressed', on);
      btn.textContent = on ? 'Show the answers' : 'Cover the answers';
    });
    list.addEventListener('click', (e) => e.target.closest('button')?.classList.toggle('seen'));
    // Never uncover the answers in the middle of a self-test.
    redraw = () => { if (!list.classList.contains('covered')) tablesPage(n); };
  }

  function syncPage(note = '') {
    const KEYS = 'https://github.com/settings/tokens/new?scopes=gist&description=Aptitude%20and%20Poetry%20Path';
    page('sync', `<article class="guide band"><div class="wrap one">
      <a class="link" href="#/calc">Back to practice</a>
      <h1>Use on all my devices</h1>
      <div id="state"></div>
      <div id="connect">
        <p class="idea">See the same passed topics and best scores on your phone, tablet and computer.</p>
        <ol class="steps">
          <li><a class="link" href="${KEYS}" target="_blank" rel="noreferrer">Make a key on GitHub</a>. Sign in with the same account on every device.</li>
          <li>For Expiration, choose “No expiration”. Leave only “gist” ticked. Press “Generate token”.</li>
          <li>Copy the key and paste it here.</li>
        </ol>
        <form id="key-form"><label for="key">GitHub key</label>
          <input id="key" class="field" type="password" required autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="ghp_…">
          <p id="key-error" class="bad" role="alert"></p>
          <button class="go" id="key-go">Connect this device</button></form>
        <p class="small">Your scores go into a secret Gist in your own GitHub account. It is not listed anywhere, but anyone who has its link can read it. The key stays in this browser. Do not share it.</p>
      </div></div></article>`);
    showSync = () => {
      const { busy, error } = cloud.status;
      $('connect').hidden = !!link && error?.code !== 'bad_key';
      const last = link?.last && new Date(link.last).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
      $('state').innerHTML = link ? `<p class="idea" role="status">${error ? `<span class="bad">${error.message}</span>` : `<b>Sync is on.</b> ${note} ${last ? `Last sync: ${last}.` : ''}`}</p>
        <p class="small">New scores reach your other open devices in about 20 seconds. Each topic keeps your best score from any device.</p>
        <div class="acts"><button class="go" id="sync-now" ${busy ? 'disabled' : ''}>${busy ? 'Syncing…' : 'Sync now'}</button><button class="alt" id="sync-stop">Stop on this device</button></div>` : '';
      $('sync-now')?.addEventListener('click', () => cloud.sync());
      $('sync-stop')?.addEventListener('click', () => { note = ''; cloud.disconnect(); });
    };
    showSync();
    $('key-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const go = $('key-go'), bad = $('key-error');
      go.disabled = true; go.textContent = 'Connecting…'; bad.textContent = '';
      try {
        const found = await cloud.connect($('key').value);
        note = found ? 'Your scores from your other devices are here.' : 'Now connect your other devices in the same way.';
        if (go.isConnected) { $('key').value = ''; showSync(); }
      } catch (err) { bad.textContent = typeof err.code === 'string' ? err.message : 'This did not work. Try again.'; }
      go.disabled = false; go.textContent = 'Connect this device';
    });
  }

  const heart = () => {
    const grid = (rows) => `<ul class="grid">${rows.map(([a, b]) => `<li>${a}<b>${b}</b></li>`).join('')}</ul>`;
    const run = (n, make) => Array.from({ length: n }, (_, i) => make(i + 1));
    return `<h2>Squares, 1 to 30</h2>${grid(run(30, (n) => [`${n}²`, n * n]))}
      <h2>Cubes, 1 to 15</h2>${grid(run(15, (n) => [`${n}³`, tools.f(n ** 3)]))}
      <h2>Fractions as percentages</h2>${grid([['1/2', '50%'], ['1/3', '33⅓%'], ['2/3', '66⅔%'], ['1/4', '25%'], ['3/4', '75%'], ['1/5', '20%'], ['1/6', '16⅔%'], ['1/7', '14.28%'], ['1/8', '12.5%'], ['3/8', '37.5%'], ['5/8', '62.5%'], ['7/8', '87.5%'], ['1/9', '11.11%'], ['1/10', '10%'], ['1/11', '9.09%'], ['1/12', '8.33%'], ['1/15', '6.67%'], ['1/16', '6.25%'], ['1/20', '5%'], ['1/25', '4%']])}`;
  };

  function learnPage(id) {
    const l = levels.find((x) => x.n === Number(id));
    if (id === 'heart') return page('learn', `<article class="guide band"><div class="wrap one"><a class="link" href="#/learn">All chapters</a><h1>Learn by heart</h1><p class="lead">These come up again and again. Knowing them saves more time than any trick.</p>${heart()}</div></article>`);
    if (!l) return page('learn', `
      <header class="hero band"><div class="wrap one"><h1>Learn how each sum works</h1><p class="lead">Read a chapter, then practise it. Each one has the idea, the formulas and worked examples.</p>
        <div class="acts"><a class="go" href="#/learn/heart">Squares, cubes and fractions to learn by heart</a></div></div></header>
      ${tracks.map((t) => `<section class="level band"><div class="wrap"><div><h2>${t.name}</h2></div>
        <ul class="topics">${levels.filter((x) => x.track === t.id).map((x) => `<li style="${tint(x)}"><a href="#/learn/${x.n}" class="done"><i></i><b>${x.name}<small>${x.about}</small></b></a></li>`).join('')}</ul></div></section>`).join('')}`);
    const c = Guide.chapters[l.n], own = topics.filter((t) => t.level === l.n), next = levels[levels.indexOf(l) + 1];
    page('learn', `<article class="guide band" style="${tint(l)}"><div class="wrap one">
      <a class="link" href="#/learn">All chapters</a>
      <h1>${l.name}</h1>
      ${c.idea.map((x) => `<p class="idea">${x}</p>`).join('')}
      <h2>Formulas</h2>
      <dl>${c.facts.map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('')}</dl>
      <h2>Quick methods</h2>
      ${own.map((t) => `<section class="method"><h3>${t.name}</h3><p>${t.trick[0]}</p>
        <div class="eg"><p>${t.trick[1]}</p><ol>${t.trick[2].map((s) => `<li>${s}</li>`).join('')}</ol></div>
        <a class="link" href="#/topic/${t.id}">Practise this</a></section>`).join('')}
      <div class="acts"><a class="go" href="#/mix/${l.n}">Take the mixed test</a>${next ? `<a class="alt" href="#/learn/${next.n}">Next chapter: ${next.name}</a>` : ''}</div>
    </div></article>`);
  }

  /* ---------- Practice ---------- */
  function start(title, list, topic, questions, key = '', count = ROUND) {
    stop();
    game = { title, list, topic, key, count, qs: questions || makeRound(list, count), at: 0, log: [], retry: !!questions };
    ask();
  }

  function ask() {
    const g = game, q = g.qs[g.at];
    clearTimeout(jump); clearInterval(ticker);
    Object.assign(g, { wrong: [], over: false, right: false, from: performance.now() });
    const size = q.q.length > 64 ? 'long story' : q.q.length > 24 ? 'long' : q.q.length > 9 ? 'mid' : '';
    const keys = ['7', '8', '9', '⌫', '4', '5', '6', q.frac ? '/' : 'C', '1', '2', '3', 'Check', '0', '.'];
    app.innerHTML = `<div class="play band"><div class="wrap">
      <div class="top">
        <a class="icon" href="${from}" aria-label="Leave this round"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg></a>
        <h1>${g.title}</h1>
        <button class="icon i" id="info" aria-label="Show the trick">i</button>
      </div>
      <div class="count" aria-hidden="true">${g.qs.map((_, k) => `<i class="${k === g.at ? 'now' : g.log[k] ? (g.log[k].tries === 1 ? 'hit' : 'late') : ''}"></i>`).join('')}</div>
      <div class="meta"><span>Question ${g.at + 1} of ${g.qs.length}</span><span><span id="clock">0</span> s, aim ${q.topic.secs} s</span></div>
      <form class="ask" id="form" autocomplete="off" novalidate>
        ${q.table ? sheet(turn(q.table)) : ''}<p class="q ${size}" id="q">${q.q}</p>
        <input id="answer" aria-labelledby="q" inputmode="${matchMedia('(pointer:coarse)').matches ? 'none' : 'decimal'}" maxlength="14" spellcheck="false" placeholder="${q.frac ? 'a/b' : ''}">
        <p class="said" id="said" role="status">${TRIES} tries</p>
      </form>
      <button class="go desk" form="form">Check</button>
      <div class="pad" id="pad">${keys.map((k) => k === 'Check'
        ? '<button class="go" form="form">Check</button>'
        : `<button type="button" data-k="${k}" ${k === '⌫' ? 'aria-label="Delete"' : k === 'C' ? 'aria-label="Clear"' : ''} ${k === '0' ? 'style="grid-column:span 2"' : ''}>${k}</button>`).join('')}</div>
    </div></div>`;
    scrollTo(0, 0);
    $('answer').focus({ preventScroll: true });
    $('form').addEventListener('submit', (e) => { e.preventDefault(); check(); });
    $('info').addEventListener('click', () => openTrick(q.topic));
    $('pad').addEventListener('click', (e) => {
      const k = e.target.dataset.k, box = $('answer');
      if (!k || g.over) return;
      if (k === '⌫') box.value = box.value.slice(0, -1);
      else if (k === 'C') box.value = '';
      else if (box.value.length < 14) box.value += k;
    });
    ticker = setInterval(() => { if ($('clock')) $('clock').textContent = Math.floor((performance.now() - g.from) / 1000); }, 250);
  }

  // Drawn with people across the top, so it stays short above the number pad.
  const turn = ({ head, rows }) => ({ head: [head[0], ...rows.map((r) => r[0])], rows: head.slice(1).map((h, i) => [h, ...rows.map((r) => r[i + 1])]) });
  const sheet = (t) => `<table class="data"><thead><tr>${t.head.map((x) => `<th scope="col">${x}</th>`).join('')}</tr></thead><tbody>${t.rows.map((r) => `<tr>${r.map((x, i) => (i ? `<td>${x}</td>` : `<th scope="row">${x}</th>`)).join('')}</tr>`).join('')}</tbody></table>`;

  function say(text, kind) {
    $('said').innerHTML = `<span class="${kind || ''}">${text}</span>`;
  }

  function check() {
    const g = game, q = g.qs[g.at], box = $('answer');
    if (g.over) { if (g.right) next(); return; }
    if (!box.value.trim()) return;
    const v = readAnswer(box.value, q.frac);
    // Typing slips and repeats don't use up a try.
    if (v === null) return say(q.frac ? 'Type a fraction like 3/4' : 'Type a number');
    if (g.wrong.some((w) => Math.abs(w - v) < 1e-9)) { box.value = ''; return say('You already tried that'); }

    if (isRight(v, q)) {
      finish(g.wrong.length + 1);
      g.right = true;
      box.readOnly = true;
      say('Right', 'y');
      jump = setTimeout(next, 900);
      return;
    }
    g.wrong.push(v);
    const left = TRIES - g.wrong.length;
    if (!left) { finish(0); return explain(q); }
    box.value = '';
    box.classList.remove('shake'); void box.offsetWidth; box.classList.add('shake');
    say(`Wrong. ${left} ${left === 1 ? 'try' : 'tries'} left`, 'n');
    box.focus({ preventScroll: true });
  }

  // tries: 1 to 3 when solved, 0 when not.
  function finish(tries) {
    const g = game;
    clearInterval(ticker);
    g.over = true;
    g.log.push({ q: g.qs[g.at], tries, time: (performance.now() - g.from) / 1000 });
  }

  function explain(q) {
    document.querySelector('.desk').remove();
    $('pad').remove();
    $('form').outerHTML = `<section class="how">
      <p class="no">Wrong. Here is the answer.</p>
      ${q.table ? sheet(turn(q.table)) : ''}<h2>${q.q}</h2><p class="ans">${/^[\d(√∛]/.test(q.q) && !/[?a-eg-np-z]/.test(q.q) ? '= ' : ''}${answerText(q)}</p>
      <h2>How to work it out quickly</h2>
      <ol>${q.steps.map((s) => `<li>${s}</li>`).join('')}</ol>
      <p class="rule">${q.topic.trick[0]}</p>
      <button class="go" id="next">${game.at + 1 < game.qs.length ? 'Next question' : 'See your score'}</button>
    </section>`;
    $('next').addEventListener('click', next);
    // Focus the panel, not the button, so a stray Enter can't skip the explanation.
    const how = document.querySelector('.how');
    how.tabIndex = -1; how.style.outline = '0'; how.focus({ preventScroll: true });
  }

  function next() {
    clearTimeout(jump);
    if (!game) return;
    if (++game.at < game.qs.length) ask(); else score();
  }

  /* ---------- Score ---------- */
  function score() {
    const g = game, n = g.log.length, first = g.log.filter((r) => r.tries === 1).length;
    const solved = g.log.filter((r) => r.tries).length, time = g.log.reduce((s, r) => s + r.time, 0) / n;
    const missed = g.log.filter((r) => r.tries !== 1).map((r) => r.q);
    const t = g.topic;
    const id = t ? t.id : `mix-${g.key}`;
    if (!g.retry) {
      const old = saved[id];
      if (!old || first > old.best || (first === old.best && time < old.time)) saved[id] = { best: first, time, of: n };
      store();
      cloud.changed();
    }
    const need = Math.ceil(n * PASS / ROUND), ok = first >= need, slow = t && time > t.secs;
    const line = g.retry ? (missed.length ? 'Go over those once more' : 'You fixed every one')
      : ok ? (t ? 'Topic passed' : 'Test passed') : `You need ${need} right first time to pass`;
    const after = t && (t.table ? tables[t.table] : topics[topics.indexOf(t) + 1]);
    clearInterval(ticker);
    app.innerHTML = `
      <header class="score band"><div class="wrap">
        <p>${g.title}</p>
        <p class="big">${first}<small> of ${n} first time</small></p>
        <h1>${line}</h1>
        <p>${solved} of ${n} solved in the end. ${secs(time)} a question${t ? `, aim ${t.secs} s` : ''}.${ok && slow && !g.retry ? ' Now work on speed.' : ''}</p>
        <div class="acts">
          ${ok && after && !g.retry ? `<a class="go" href="#/topic/${after.id}">Next: ${after.name}</a>` : ''}
          ${missed.length ? `<button class="${ok && after && !g.retry ? 'alt' : 'go'}" id="fix">Redo the ${missed.length} you missed</button>` : ''}
          <button class="alt" id="again">New round</button>
          <a class="alt" href="${from}">Finish</a>
        </div>
      </div></header>
      <section class="sheet band"><div class="wrap"><h2>Your answers</h2><ol>
        ${g.log.map((r) => `<li class="${r.tries === 1 ? '' : 'miss'}"><b>${r.q.q}</b><b>${answerText(r.q)}</b><span style="text-align:left">${secs(r.time)}</span><span>${['Not solved', 'First try', 'Second try', 'Third try'][r.tries]}</span></li>`).join('')}
      </ol></div></section>`;
    $('again').addEventListener('click', () => start(g.title, g.list, g.topic, null, g.key, g.count));
    $('fix')?.addEventListener('click', () => start(g.title, g.list, g.topic, missed, g.key, g.count));
    app.focus({ preventScroll: true });
    scrollTo(0, 0);
  }

  /* ---------- Trick ---------- */
  const trick = $('trick');
  function openTrick(t) {
    const [how, q, steps] = t.trick;
    $('trick-how').textContent = how;
    $('trick-q').textContent = q;
    $('trick-steps').innerHTML = steps.map((s) => `<li>${s}</li>`).join('');
    trick.hidden = false;
    trick.focus();
  }
  function closeTrick() {
    if (trick.hidden) return;
    trick.hidden = true;
    ($('answer') || app).focus({ preventScroll: true });
  }
  trick.addEventListener('click', closeTrick);
  trick.addEventListener('keydown', (e) => { e.preventDefault(); closeTrick(); });

  /* ---------- Routes ---------- */
  function route() {
    stop();
    const [, kind, id] = location.hash.split('/');
    const t = kind === 'topic' && byId(id), mix = kind === 'mix';
    const l = mix && levels.find((x) => x.n === Number(id)), tr = mix && tracks.find((x) => x.id === id);
    if (t) start(t.name, [t], t);
    else if (l) start(`${l.name}: mixed test`, topics.filter((x) => x.level === l.n), null, null, id);
    else if (tr) start(`${tr.name}: mock test`, inTrack(id), null, null, id, MOCK);
    else if (mix && id === 'tables') start('All tables', tables.slice(1), null, null, id);
    else if (kind === 'tables') tablesPage(Math.min(TABLES, Math.max(1, Math.floor(Number(id)) || 2)));
    else if (kind === 'learn') learnPage(id);
    else if (kind === 'sync') syncPage();
    else if (!kind) homePage();
    else trackPage(tracks.some((x) => x.id === kind) ? kind : 'calc');
    scrollTo(0, 0);
  }
  app.tabIndex = -1;
  addEventListener('hashchange', route);
  route();
  cloud.start();
  if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
}
