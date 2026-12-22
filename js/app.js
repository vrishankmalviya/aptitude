{
  const { topics, levels, makeRound, readAnswer, isRight, answerText } = Bank;
  const ROUND = 10, PASS = 8, TRIES = 3, KEY = 'aptitude.v1';
  const app = document.getElementById('app');
  const $ = (id) => document.getElementById(id);
  const byId = (id) => topics.find((t) => t.id === id);
  const secs = (n) => `${n.toFixed(1)} s`;

  /* Scores stay on this device. If storage is blocked, they last for the visit. */
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(KEY)) || {}; } catch {}
  const store = () => { try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch {} };
  const passed = (t) => (saved[t.id]?.best || 0) >= PASS;

  let game = null, ticker = 0, jump = 0;
  const stop = () => { clearInterval(ticker); clearTimeout(jump); game = null; closeTrick(); };

  /* ---------- Home ---------- */
  function home() {
    const next = topics.find((t) => !passed(t));
    const done = topics.filter(passed).length;
    const bead = (t) => `<a class="bead" href="#/topic/${t.id}" aria-label="${t.name}${passed(t) ? ', passed' : ''}" title="${t.name}">${t.bead}</a>`;
    const note = (t) => { const s = saved[t.id]; return s ? `${s.best}/${ROUND}, ${secs(s.time)}` : `aim ${t.secs} s`; };
    app.innerHTML = `
      <header class="hero band"><div class="wrap">
        <div>
          <h1>Do the maths in your head</h1>
          <p class="lead">Ten questions a round. Type each answer. No calculator.</p>
          <a class="go" href="#/topic/${(next || topics[0]).id}">${done ? 'Continue' : 'Start'}: ${(next || topics[0]).name}</a>
          <p class="small">${done ? `${done} of ${topics.length} topics passed.` : 'Each bead is a topic.'} Get ${PASS} of ${ROUND} right first time to slide a bead across.</p>
        </div>
        <nav class="abacus" aria-label="All topics"><div class="rods">
          ${levels.map((l) => { const own = topics.filter((t) => t.level === l.n);
            return `<div class="rod" style="--c:var(--l${l.n})">${own.filter(passed).map(bead).join('')}<span class="slack"></span>${own.filter((t) => !passed(t)).map(bead).join('')}</div>`; }).join('')}
        </div></nav>
      </div></header>
      ${levels.map((l) => `<section class="level band" style="--c:var(--l${l.n})"><div class="wrap">
        <div><h2>${l.name}</h2><p>${l.about}</p><a class="alt" href="#/mix/${l.n}">Mixed test</a></div>
        <ul class="topics">${topics.filter((t) => t.level === l.n).map((t) =>
          `<li><a class="${passed(t) ? 'done' : ''}" href="#/topic/${t.id}"><i></i><b>${t.name}</b><span>${note(t)}</span></a></li>`).join('')}</ul>
      </div></section>`).join('')}
      <footer class="band"><div class="wrap"><p class="small">Your scores are saved in this browser only.</p>
        ${Object.keys(saved).length ? '<button class="link" id="reset">Clear my scores</button>' : ''}</div></footer>`;
    $('reset')?.addEventListener('click', () => {
      if (confirm('Clear all your scores?')) { saved = {}; store(); home(); scrollTo(0, 0); }
    });
  }

  /* ---------- Practice ---------- */
  function start(title, list, topic, questions) {
    stop();
    game = { title, list, topic, qs: questions || makeRound(list, ROUND), at: 0, log: [], retry: !!questions };
    ask();
  }

  function ask() {
    const g = game, q = g.qs[g.at];
    clearTimeout(jump); clearInterval(ticker);
    Object.assign(g, { wrong: [], over: false, right: false, from: performance.now() });
    const size = q.q.length > 24 ? 'long' : q.q.length > 9 ? 'mid' : '';
    const keys = ['7', '8', '9', '⌫', '4', '5', '6', q.frac ? '/' : 'C', '1', '2', '3', 'Check', '0', '.'];
    app.innerHTML = `<div class="play band"><div class="wrap">
      <div class="top">
        <a class="icon" href="#/" aria-label="Leave this round"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg></a>
        <h1>${g.title}</h1>
        <button class="icon i" id="info" aria-label="Show the trick">i</button>
      </div>
      <div class="count" aria-hidden="true">${g.qs.map((_, k) => `<i class="${k === g.at ? 'now' : g.log[k] ? (g.log[k].tries === 1 ? 'hit' : 'late') : ''}"></i>`).join('')}</div>
      <div class="meta"><span>Question ${g.at + 1} of ${g.qs.length}</span><span><span id="clock">0</span> s, aim ${q.topic.secs} s</span></div>
      <form class="ask" id="form" autocomplete="off" novalidate>
        <p class="q ${size}" id="q">${q.q}</p>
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
      <h2>${q.q}</h2><p class="ans">${/%|√|∛|of|[+×÷−²³]/.test(q.q) && q.q.length < 20 ? '= ' : ''}${answerText(q)}</p>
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
    if (t && !g.retry) {
      const old = saved[t.id];
      if (!old || first > old.best || (first === old.best && time < old.time)) saved[t.id] = { best: first, time };
      store();
    }
    const ok = first >= PASS, slow = t && time > t.secs;
    const line = g.retry ? (missed.length ? 'Go over those once more' : 'You fixed every one')
      : ok ? (t ? 'Topic passed' : 'Test passed') : `You need ${PASS} right first time to pass`;
    const after = t && topics[topics.indexOf(t) + 1];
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
          <a class="alt" href="#/">All topics</a>
        </div>
      </div></header>
      <section class="sheet band"><div class="wrap"><h2>Your answers</h2><ol>
        ${g.log.map((r) => `<li class="${r.tries === 1 ? '' : 'miss'}"><b>${r.q.q}</b><b>${answerText(r.q)}</b><span style="text-align:left">${secs(r.time)}</span><span>${['Not solved', 'First try', 'Second try', 'Third try'][r.tries]}</span></li>`).join('')}
      </ol></div></section>`;
    $('again').addEventListener('click', () => start(g.title, g.list, g.topic));
    $('fix')?.addEventListener('click', () => start(g.title, g.list, g.topic, missed));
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
    const t = kind === 'topic' && byId(id), l = kind === 'mix' && levels.find((x) => x.n === Number(id));
    if (t) start(t.name, [t], t);
    else if (l) start(`${l.name}: mixed test`, topics.filter((x) => x.level === l.n), null);
    else home();
    scrollTo(0, 0);
  }
  app.tabIndex = -1;
  addEventListener('hashchange', route);
  route();
}
