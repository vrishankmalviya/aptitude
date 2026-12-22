/* Question bank. Each topic makes random questions together with the exact
   steps for that question. Works in the browser and in Node (for the tests). */
(function (root) {
  const ri = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
  const pick = (list) => list[ri(0, list.length - 1)];
  const gcd = (a, b) => (b ? gcd(b, a % b) : a);
  // Trim floating point noise, then group thousands.
  const clean = (n) => Number(n.toFixed(6));
  const f = (n) => clean(n).toLocaleString('en-US', { maximumFractionDigits: 6 });
  // Draw until the condition holds.
  const until = (make, ok) => { let v; do v = make(); while (!ok(v)); return v; };
  const Q = (q, a, steps, more) => ({ q, a: clean(a), steps, ...more });

  const topics = [
    /* ---------- Level 1 ---------- */
    { id: 'add', level: 1, bead: '+', name: 'Add two-digit numbers', secs: 6,
      trick: ['Add from the left. Tens first, then units.', '46 + 37', ['46 + 30 = 76', '76 + 7 = 83']],
      make() {
        const a = ri(13, 89), b = until(() => ri(13, 89), (x) => x % 10);
        const t = b - b % 10;
        return Q(`${a} + ${b}`, a + b, [`Add the tens: ${a} + ${t} = ${a + t}`, `Add the units: ${a + t} + ${b % 10} = ${a + b}`]);
      } },
    { id: 'sub', level: 1, bead: '−', name: 'Subtract two-digit numbers', secs: 6,
      trick: ['Take away the tens first, then the units. You never need to borrow.', '82 − 47', ['82 − 40 = 42', '42 − 7 = 35']],
      make() {
        const b = until(() => ri(13, 78), (x) => x % 10), a = ri(b + 11, 99);
        const t = b - b % 10;
        return Q(`${a} − ${b}`, a - b, [`Take away the tens: ${a} − ${t} = ${a - t}`, `Take away the units: ${a - t} − ${b % 10} = ${a - b}`]);
      } },
    { id: 'tables', level: 1, bead: '×', name: 'Times tables up to 19', secs: 5,
      trick: ['Build from ten. Above 10, split off the ten. Below 10, multiply by ten and take the extra away.', '14 × 6', ['10 × 6 = 60', '4 × 6 = 24', '60 + 24 = 84']],
      make() {
        const a = until(() => ri(6, 19), (x) => x !== 10), b = ri(3, 9);
        const steps = a > 10
          ? [`10 × ${b} = ${10 * b}`, `${a - 10} × ${b} = ${(a - 10) * b}`, `${10 * b} + ${(a - 10) * b} = ${a * b}`]
          : [`${a} × 10 = ${a * 10}`, `That is ${10 - b} too many ${a}s: ${a} × ${10 - b} = ${a * (10 - b)}`, `${a * 10} − ${a * (10 - b)} = ${a * b}`];
        return Q(`${a} × ${b}`, a * b, steps);
      } },
    { id: 'div', level: 1, bead: '÷', name: 'Divide with tables', secs: 6,
      trick: ['Take out ten groups first, then see what is left.', '91 ÷ 7', ['Ten 7s are 70', '91 − 70 = 21, which is three 7s', '10 + 3 = 13']],
      make() {
        const b = ri(3, 9), k = ri(11, 19), n = b * k;
        return Q(`${n} ÷ ${b}`, k, [`Ten ${b}s are ${10 * b}`, `${n} − ${10 * b} = ${n - 10 * b}, and ${n - 10 * b} ÷ ${b} = ${k - 10}`, `10 + ${k - 10} = ${k}`]);
      } },
    { id: 'near', level: 1, bead: '±99', name: 'Add and subtract near hundreds', secs: 7,
      trick: ['Use the round hundred, then correct the small difference.', '356 + 198', ['356 + 200 = 556', 'That is 2 too many: 556 − 2 = 554']],
      make() {
        const d = ri(1, 4), h = pick([100, 200, 300]), b = h - d;
        if (ri(0, 1)) {
          const a = ri(124, 689);
          return Q(`${a} + ${b}`, a + b, [`${b} is ${h} − ${d}`, `${a} + ${h} = ${f(a + h)}`, `Added ${d} too many: ${f(a + h)} − ${d} = ${f(a + b)}`]);
        }
        const a = ri(h + 24, 989);
        return Q(`${a} − ${b}`, a - b, [`${b} is ${h} − ${d}`, `${a} − ${h} = ${a - h}`, `Took away ${d} too many, so add it back: ${a - h} + ${d} = ${a - b}`]);
      } },
    { id: 'double', level: 1, bead: '×4', name: 'Multiply by 4 and 8', secs: 7,
      trick: ['Keep doubling. Twice for ×4, three times for ×8.', '23 × 8', ['Double 23 = 46', 'Double 46 = 92', 'Double 92 = 184']],
      make() {
        const m = pick([4, 8]), n = until(() => ri(13, m === 4 ? 89 : 65), (x) => x % 10);
        const steps = [`Double ${n} = ${2 * n}`, `Double ${2 * n} = ${4 * n}`];
        if (m === 8) steps.push(`Double ${4 * n} = ${8 * n}`);
        return Q(`${n} × ${m}`, n * m, steps);
      } },
    { id: 'chain', level: 1, bead: 'Σ', name: 'Add a run of four numbers', secs: 12,
      trick: ['Add all the tens, then all the units. Look for units that make 10.', '23 + 45 + 37 + 15', ['Tens: 20 + 40 + 30 + 10 = 100', 'Units: 3 + 7 and 5 + 5 = 20', '100 + 20 = 120']],
      make() {
        const v = [0, 0, 0, 0].map(() => until(() => ri(12, 69), (x) => x % 10));
        const t = v.map((x) => x - x % 10), u = v.map((x) => x % 10), sum = (l) => l.reduce((x, y) => x + y, 0);
        return Q(v.join(' + '), sum(v), [`Tens: ${t.join(' + ')} = ${sum(t)}`, `Units: ${u.join(' + ')} = ${sum(u)}`, `${sum(t)} + ${sum(u)} = ${sum(v)}`]);
      } },

    /* ---------- Level 2 ---------- */
    { id: 'x5', level: 2, bead: '×25', name: 'Multiply by 5, 25 and 50', secs: 8,
      trick: ['Use 10 or 100 and divide. ×5 is ×10 then half. ×50 is ×100 then half. ×25 is ×100 then a quarter.', '36 × 25', ['36 × 100 = 3,600', 'A quarter of 3,600 = 900']],
      make() {
        const m = pick([5, 25, 50]), n = until(() => ri(13, 88), (x) => x % 10);
        const big = m === 5 ? 10 : 100, d = big / m;
        return Q(`${n} × ${m}`, n * m, [`${m} is ${big} ÷ ${d}`, `${n} × ${big} = ${f(n * big)}`, `${f(n * big)} ÷ ${d} = ${f(n * m)}`]);
      } },
    { id: 'x9', level: 2, bead: '×99', name: 'Multiply by 9 and 99', secs: 8,
      trick: ['Multiply by 10 or 100, then take the number away once.', '47 × 99', ['47 × 100 = 4,700', '4,700 − 47 = 4,653']],
      make() {
        const m = pick([9, 99]), n = until(() => ri(13, 98), (x) => x % 10);
        return Q(`${n} × ${m}`, n * m, [`${m} is ${m + 1} − 1`, `${n} × ${m + 1} = ${f(n * (m + 1))}`, `${f(n * (m + 1))} − ${n} = ${f(n * m)}`]);
      } },
    { id: 'x11', level: 2, bead: '×11', name: 'Multiply by 11', secs: 6,
      trick: ['Put the sum of the two digits between them. If the sum is 10 or more, carry 1 to the left.', '63 × 11', ['6 + 3 = 9', 'Put 9 between 6 and 3: 693']],
      make() {
        const n = until(() => ri(12, 98), (x) => x % 10), t = Math.floor(n / 10), u = n % 10, s = t + u;
        return Q(`${n} × 11`, n * 11, [`Add the digits: ${t} + ${u} = ${s}`, s < 10
          ? `Put ${s} between ${t} and ${u}: ${n * 11}`
          : `Put ${s - 10} in the middle and carry 1 to the ${t}: ${f(n * 11)}`]);
      } },
    { id: 'x1', level: 2, bead: '×n', name: 'Multiply by one digit', secs: 9,
      trick: ['Work from the left. Multiply the biggest part first and keep a running total.', '67 × 8', ['60 × 8 = 480', '7 × 8 = 56', '480 + 56 = 536']],
      make() {
        const b = ri(3, 9), a = until(() => (ri(0, 2) ? ri(23, 98) : ri(112, 489)), (x) => x % 10 && Math.floor(x / 10) % 10);
        const parts = [Math.floor(a / 100) * 100, a % 100 - a % 10, a % 10].filter(Boolean);
        return Q(`${a} × ${b}`, a * b, [...parts.map((p) => `${p} × ${b} = ${f(p * b)}`), `${parts.map((p) => f(p * b)).join(' + ')} = ${f(a * b)}`]);
      } },
    { id: 'd5', level: 2, bead: '÷25', name: 'Divide by 5, 25 and 50', secs: 8,
      trick: ['Multiply up, then drop zeros. ÷5 is ×2 then ÷10. ÷25 is ×4 then ÷100. ÷50 is ×2 then ÷100.', '650 ÷ 25', ['650 × 4 = 2,600', '2,600 ÷ 100 = 26']],
      make() {
        const m = pick([5, 25, 50]), k = until(() => ri(13, 98), (x) => x % 10), n = m * k;
        const big = m === 5 ? 10 : 100, d = big / m;
        return Q(`${f(n)} ÷ ${m}`, k, [`${m} is ${big} ÷ ${d}`, `${f(n)} × ${d} = ${f(n * d)}`, `${f(n * d)} ÷ ${big} = ${k}`]);
      } },
    { id: 'thou', level: 2, bead: '1000', name: 'Subtract from 1,000', secs: 6,
      trick: ['Take every digit from 9 and the last digit from 10.', '1,000 − 647', ['9 − 6 = 3', '9 − 4 = 5', '10 − 7 = 3', 'Read across: 353']],
      make() {
        const n = until(() => ri(112, 889), (x) => x % 10), [x, y, z] = String(n).split('').map(Number);
        return Q(`1,000 − ${n}`, 1000 - n, [`First digit from 9: 9 − ${x} = ${9 - x}`, `Second digit from 9: 9 − ${y} = ${9 - y}`, `Last digit from 10: 10 − ${z} = ${10 - z}`, `Read across: ${1000 - n}`]);
      } },
    { id: 'sub3', level: 2, bead: '−−', name: 'Subtract three-digit numbers', secs: 9,
      trick: ['Count up from the small number to the next hundred, then on to the big one.', '523 − 278', ['278 up to 300 is 22', '300 up to 523 is 223', '22 + 223 = 245']],
      make() {
        const b = until(() => ri(123, 689), (x) => x % 10 && x % 100 > 30), h = Math.ceil(b / 100) * 100, a = ri(h + 11, 989);
        return Q(`${a} − ${b}`, a - b, [`${b} up to ${h} is ${h - b}`, `${h} up to ${a} is ${a - h}`, `${h - b} + ${a - h} = ${a - b}`]);
      } },

    /* ---------- Level 3 ---------- */
    { id: 'sq5', level: 3, bead: '5²', name: 'Square numbers ending in 5', secs: 6,
      trick: ['Multiply the front part by the next number up, then write 25 after it.', '65²', ['6 × 7 = 42', 'Write 25 after it: 4,225']],
      make() {
        const t = ri(1, 12), n = t * 10 + 5;
        return Q(`${n}²`, n * n, [`Front part times the next number: ${t} × ${t + 1} = ${t * (t + 1)}`, `Write 25 after it: ${f(n * n)}`]);
      } },
    { id: 'teens', level: 3, bead: '1×1', name: 'Multiply two teens', secs: 8,
      trick: ['Add the units of one number to the other and put a zero on it. Then add the product of the units.', '13 × 16', ['13 + 6 = 19, so 190', '3 × 6 = 18', '190 + 18 = 208']],
      make() {
        const a = ri(12, 19), b = ri(12, 19), x = a % 10, y = b % 10, s = (a + y) * 10;
        return Q(`${a} × ${b}`, a * b, [`${a} + ${y} = ${a + y}, so ${s}`, `Units: ${x} × ${y} = ${x * y}`, `${s} + ${x * y} = ${a * b}`]);
      } },
    { id: 'n100', level: 3, bead: '≈100', name: 'Multiply numbers near 100', secs: 9,
      trick: ['Find how far each number is from 100. Cross-add or cross-subtract for the hundreds, then add the product of the gaps.', '96 × 93', ['Gaps are 4 and 7', '96 − 7 = 89, so 8,900', '4 × 7 = 28', '8,900 + 28 = 8,928']],
      make() {
        const x = ri(2, 12), y = ri(2, 12), up = ri(0, 1), a = up ? 100 + x : 100 - x, b = up ? 100 + y : 100 - y;
        const c = up ? a + y : a - y;
        return Q(`${a} × ${b}`, a * b, [`Gaps from 100 are ${x} and ${y}`, `${a} ${up ? '+' : '−'} ${y} = ${c}, so ${f(c * 100)}`, `${x} × ${y} = ${x * y}`, `${f(c * 100)} + ${x * y} = ${f(a * b)}`]);
      } },
    { id: 'sum10', level: 3, bead: 'u10', name: 'Same tens, units that make 10', secs: 7,
      trick: ['Multiply the tens digit by the next number up for the hundreds. Then add the product of the units.', '43 × 47', ['4 × 5 = 20, so 2,000', '3 × 7 = 21', '2,000 + 21 = 2,021']],
      make() {
        const t = ri(2, 9), u = pick([1, 2, 3, 4, 6, 7, 8, 9]), a = t * 10 + u, b = t * 10 + 10 - u, h = t * (t + 1);
        return Q(`${a} × ${b}`, a * b, [`${t} × ${t + 1} = ${h}, so ${f(h * 100)}`, `Units: ${u} × ${10 - u} = ${u * (10 - u)}`, `${f(h * 100)} + ${u * (10 - u)} = ${f(a * b)}`]);
      } },
    { id: 'diff', level: 3, bead: 'a²−b²', name: 'Numbers either side of a ten', secs: 8,
      trick: ['Square the number in the middle, then take away the square of the gap.', '38 × 42', ['The middle is 40 and the gap is 2', '40² = 1,600', '1,600 − 4 = 1,596']],
      make() {
        const m = ri(2, 9) * 10, d = ri(1, 6);
        const [a, b] = ri(0, 1) ? [m - d, m + d] : [m + d, m - d];
        return Q(`${a} × ${b}`, a * b, [`The middle is ${m} and the gap is ${d}`, `${m}² = ${f(m * m)} and ${d}² = ${d * d}`, `${f(m * m)} − ${d * d} = ${f(a * b)}`]);
      } },
    { id: 'sq', level: 3, bead: 'n²', name: 'Square any two-digit number', secs: 11,
      trick: ['Move to the nearest ten and move the other side by the same amount. Multiply, then add the square of the move.', '47²', ['Move by 3: 50 × 44 = 2,200', '3² = 9', '2,200 + 9 = 2,209']],
      make() {
        const n = until(() => ri(21, 98), (x) => x % 5), r = Math.round(n / 10) * 10, d = Math.abs(n - r), o = 2 * n - r;
        return Q(`${n}²`, n * n, [`Nearest ten is ${r}, a move of ${d}. The other side moves to ${o}`, `${r} × ${o} = ${f(r * o)}`, `Add ${d}² = ${d * d}: ${f(r * o)} + ${d * d} = ${f(n * n)}`]);
      } },
    { id: 'x2', level: 3, bead: '××', name: 'Multiply any two-digit numbers', secs: 18,
      trick: ['Work crosswise. Tens × tens, then the two cross products added together, then units × units.', '34 × 52', ['3 × 5 = 15, so 1,500', '3 × 2 + 4 × 5 = 26, so 260', '4 × 2 = 8', '1,500 + 260 + 8 = 1,768']],
      make() {
        const n = () => until(() => ri(21, 98), (x) => x % 10), v = n(), w = n();
        const a = Math.floor(v / 10), b = v % 10, c = Math.floor(w / 10), d = w % 10, m = a * d + b * c;
        return Q(`${v} × ${w}`, v * w, [`Tens: ${a} × ${c} = ${a * c}, so ${f(a * c * 100)}`, `Cross: ${a} × ${d} + ${b} × ${c} = ${m}, so ${f(m * 10)}`, `Units: ${b} × ${d} = ${b * d}`, `${f(a * c * 100)} + ${f(m * 10)} + ${b * d} = ${f(v * w)}`]);
      } },

    /* ---------- Level 4 ---------- */
    { id: 'pct', level: 5, bead: '%', name: 'Percentages in fives and tens', secs: 9,
      trick: ['Find 10% by dividing by 10. Every other percentage is built from 10% and 5%.', '35% of 240', ['10% is 24', '30% is 72', '5% is 12', '72 + 12 = 84']],
      make() {
        const p = until(() => ri(3, 18) * 5, (x) => x !== 50), n = until(() => ri(4, 45) * 20, (x) => x !== 100);
        const ten = n / 10, t = Math.floor(p / 10), a = p * n / 100, steps = [`10% of ${n} is ${ten}`];
        if (t > 1) steps.push(`${t * 10}% is ${t} × ${ten} = ${t * ten}`);
        if (p % 10) steps.push(`5% is half of ${ten} = ${ten / 2}`, `${t * ten} + ${ten / 2} = ${a}`);
        return Q(`${p}% of ${n}`, a, steps);
      } },
    { id: 'pctf', level: 5, bead: '⅛%', name: 'Percentages that are fractions', secs: 9,
      trick: ['Learn these pairs: 12.5% is 1/8, 25% is 1/4, 37.5% is 3/8, 62.5% is 5/8, 75% is 3/4, 87.5% is 7/8, 33⅓% is 1/3, 66⅔% is 2/3.', '37.5% of 160', ['37.5% is 3/8', '160 ÷ 8 = 20', '20 × 3 = 60']],
      make() {
        const [p, a, b] = pick([['12.5', 1, 8], ['25', 1, 4], ['37.5', 3, 8], ['62.5', 5, 8], ['75', 3, 4], ['87.5', 7, 8], ['33⅓', 1, 3], ['66⅔', 2, 3]]);
        const k = ri(6, 40), n = b * k, steps = [`${p}% is ${a}/${b}`, `${n} ÷ ${b} = ${k}`];
        if (a > 1) steps.push(`${k} × ${a} = ${k * a}`);
        return Q(`${p}% of ${n}`, k * a, steps);
      } },
    { id: 'swap', level: 5, bead: '⇄%', name: 'Awkward percentages', secs: 7,
      trick: ['A% of B is the same as B% of A. Swap them when it makes the sum easier.', '16% of 25', ['Swap to 25% of 16', 'A quarter of 16 = 4']],
      make() {
        const n = pick([25, 50, 75]), p = until(() => ri(3, 24) * 4, (x) => x % 10 && x !== n), a = p * n / 100;
        const steps = [`Swap to ${n}% of ${p}`];
        if (n === 25) steps.push(`A quarter of ${p}: ${p} ÷ 4 = ${a}`);
        if (n === 50) steps.push(`Half of ${p} = ${a}`);
        if (n === 75) steps.push(`A quarter of ${p} is ${p / 4}`, `Three quarters: ${p / 4} × 3 = ${a}`);
        return Q(`${p}% of ${n}`, a, steps);
      } },
    { id: 'frac', level: 4, bead: 'a/b', name: 'Fractions of a number', secs: 8,
      trick: ['Divide by the bottom first so the numbers stay small. Then multiply by the top.', '5/7 of 84', ['84 ÷ 7 = 12', '12 × 5 = 60']],
      make() {
        const b = ri(3, 12), a = until(() => ri(2, b - 1), (x) => gcd(x, b) === 1), k = ri(6, 25), n = b * k;
        return Q(`${a}/${b} of ${n}`, a * k, [`Divide by the bottom: ${n} ÷ ${b} = ${k}`, `Multiply by the top: ${k} × ${a} = ${a * k}`]);
      } },
    { id: 'fadd', level: 4, bead: '½+⅓', name: 'Add and subtract fractions', secs: 15,
      trick: ['Cross-multiply for the top and multiply the bottoms. Then simplify if you can.', '2/3 + 1/5', ['2 × 5 + 1 × 3 = 13', '3 × 5 = 15', 'The answer is 13/15']],
      make() {
        const b = ri(2, 9), d = until(() => ri(2, 9), (x) => x !== b);
        const top = (y) => until(() => ri(1, y - 1), (x) => gcd(x, y) === 1);
        let x = [top(b), b], y = [top(d), d];
        const minus = ri(0, 1);
        if (minus && x[0] / x[1] < y[0] / y[1]) [x, y] = [y, x];
        const s = minus ? '−' : '+', l = x[0] * y[1], r = y[0] * x[1], n = minus ? l - r : l + r, m = x[1] * y[1], g = gcd(n, m);
        // Different denominators in lowest terms never cancel to zero.
        const text = n / g === m / g ? '1' : `${n / g}/${m / g}`;
        const steps = [`Top: ${x[0]} × ${y[1]} ${s} ${y[0]} × ${x[1]} = ${n}`, `Bottom: ${x[1]} × ${y[1]} = ${m}`];
        steps.push(g > 1 ? `${n}/${m}, divide both by ${g}: ${text}` : `The answer is ${text}`);
        return { q: `${x.join('/')} ${s} ${y.join('/')}`, a: n / m, text, steps, frac: true };
      } },
    { id: 'dec', level: 4, bead: '0.0', name: 'Multiply decimals', secs: 9,
      trick: ['Ignore the points and multiply. Then put back as many decimal places as you started with in total.', '1.2 × 0.7', ['12 × 7 = 84', 'Two decimal places in total', '0.84']],
      make() {
        const a = until(() => ri(11, 49), (x) => x % 10), b = ri(3, 9), hund = ri(0, 1);
        const x = a / 10, y = hund ? b / 100 : b / 10, pl = hund ? 3 : 2;
        return Q(`${x} × ${y}`, a * b / 10 ** pl, [`Without the points: ${a} × ${b} = ${a * b}`, `There are ${pl} decimal places in total`, `Put them back: ${f(a * b / 10 ** pl)}`]);
      } },
    { id: 'succ', level: 6, bead: '%%', name: 'Two rises in a row', secs: 10,
      trick: ['Add the two percentages, then add their product divided by 100.', '20% rise, then 10% rise', ['20 + 10 = 30', '20 × 10 ÷ 100 = 2', 'Total rise is 32%']],
      make() {
        const a = ri(1, 10) * 5, b = until(() => ri(1, 8) * 5, (x) => x !== a), c = a * b / 100;
        return Q(`A price rises ${a}%, then rises ${b}%. What is the total rise in %?`, a + b + c, [`${a} + ${b} = ${a + b}`, `${a} × ${b} ÷ 100 = ${c}`, `Total rise: ${a + b} + ${c} = ${f(a + b + c)}%`]);
      } },

    /* ---------- Level 5 ---------- */
    { id: 'sqrt', level: 4, bead: '√', name: 'Square roots', secs: 10,
      trick: ['The last digit gives two choices for the units. The number without its last two digits gives the tens. To choose, multiply the tens digit by the next number up. If the front part is smaller than that, take the smaller unit. If not, take the larger.', '√2304', ['Ends in 4, so the units are 2 or 8', '23 is between 4² and 5², so the tens are 4', '4 × 5 = 20 and 23 is bigger, so take the larger unit: 48']],
      make() {
        const n = until(() => ri(21, 99), (x) => x % 10), N = n * n, t = Math.floor(n / 10), u = n % 10, h = Math.floor(N / 100);
        const steps = [`Drop the last two digits to get ${h}. ${t}² = ${t * t} is the largest square that fits, so the tens digit is ${t}`];
        if (u === 5) steps.push(`It ends in 5, so the units digit is 5: ${n}`);
        else {
          const lo = Math.min(u, 10 - u), hi = 10 - lo, k = t * (t + 1);
          steps.unshift(`It ends in ${N % 10}, so the units digit is ${lo} or ${hi}`);
          // h can equal k only for the larger root, since (10t+5)² = 100k + 25.
          steps.push(`${t} × ${t + 1} = ${k}, and ${h} is ${u > 5 ? (h === k ? 'not smaller' : 'bigger') : 'smaller'}, so take ${u}: ${n}`);
        }
        return Q(`√${N}`, n, steps);
      } },
    { id: 'cbrt', level: 4, bead: '∛', name: 'Cube roots', secs: 10,
      trick: ['The last digit fixes the units: 2 and 8 swap, 3 and 7 swap, the rest stay the same. The part before the last three digits gives the tens.', '∛17576', ['Ends in 6, so the units digit is 6', '17 is between 2³ = 8 and 3³ = 27, so the tens digit is 2', '26']],
      make() {
        const n = until(() => ri(12, 99), (x) => x % 10), N = n ** 3, t = Math.floor(n / 10), u = n % 10, h = Math.floor(N / 1000);
        return Q(`∛${N}`, n, [`It ends in ${N % 10}, and ${u}³ = ${u ** 3} ends in ${N % 10}, so the units digit is ${u}`, `Drop the last three digits to get ${h}. ${t}³ = ${t ** 3} is the largest cube that fits, so the tens digit is ${t}`, `The cube root is ${n}`]);
      } },
    { id: 'cube', level: 4, bead: 'n³', name: 'Cube numbers up to 29', secs: 20,
      trick: ['Split into tens (a) and units (b). Add a³, 3a²b, 3ab² and b³.', '12³', ['10³ = 1,000', '3 × 100 × 2 = 600', '3 × 10 × 4 = 120', '2³ = 8', 'Total 1,728']],
      make() {
        const n = until(() => ri(11, 29), (x) => x % 10), b = n % 10, a = n - b, p = [a ** 3, 3 * a * a * b, 3 * a * b * b, b ** 3];
        return Q(`${n}³`, n ** 3, [`Split ${n} into ${a} and ${b}`, `${a}³ = ${f(p[0])}`, `3 × ${a}² × ${b} = ${f(p[1])}`, `3 × ${a} × ${b}² = ${f(p[2])}`, `${b}³ = ${p[3]}`, `${p.map(f).join(' + ')} = ${f(n ** 3)}`]);
      } },
    { id: 'order', level: 4, bead: '( )', name: 'Mixed operations', secs: 14,
      trick: ['Do brackets first, then × and ÷, then + and −. Finish each block before you join them.', '18 + 6 × 7 − 40 ÷ 5', ['6 × 7 = 42', '40 ÷ 5 = 8', '18 + 42 − 8 = 52']],
      make() {
        const a = ri(12, 60), b = ri(4, 15), c = ri(3, 9), e = ri(3, 9), k = ri(3, 12), d = e * k;
        if (ri(0, 1)) return Q(`${a} + ${b} × ${c} − ${d} ÷ ${e}`, a + b * c - k, [`${b} × ${c} = ${b * c}`, `${d} ÷ ${e} = ${k}`, `${a} + ${b * c} − ${k} = ${a + b * c - k}`]);
        return Q(`(${a} + ${b}) × ${c} − ${d} ÷ ${e}`, (a + b) * c - k, [`Brackets: ${a} + ${b} = ${a + b}`, `${a + b} × ${c} = ${(a + b) * c}`, `${d} ÷ ${e} = ${k}`, `${(a + b) * c} − ${k} = ${(a + b) * c - k}`]);
      } },
    { id: 'avg', level: 12, bead: 'avg', name: 'Averages', secs: 14,
      trick: ['Pick a round number close to them all. Average only the differences, then add that back.', '48, 53, 51, 56', ['Use 50. Differences are −2, 3, 1 and 6', 'They add to 8, and 8 ÷ 4 = 2', '50 + 2 = 52']],
      make() {
        const base = ri(3, 19) * 10;
        const d = until(() => [0, 0, 0, 0, 0].map(() => ri(-9, 12)), (l) => l.reduce((x, y) => x + y) % 5 === 0 && new Set(l).size === 5);
        const s = d.reduce((x, y) => x + y), sg = (x) => String(x).replace('-', '−'), a = base + s / 5;
        return Q(`Average of ${d.map((x) => base + x).join(', ')}`, a, [`Use ${base}. The differences are ${d.map(sg).join(', ')}`, `They add to ${sg(s)}, and ${sg(s)} ÷ 5 = ${sg(s / 5)}`, `${base} ${s < 0 ? '−' : '+'} ${Math.abs(s / 5)} = ${a}`]);
      } },
    { id: 'ci', level: 13, bead: 'CI', name: 'Compound interest for two years', secs: 18,
      trick: ['Find one year of interest and double it. Then add the interest earned on the first year’s interest.', '2,000 at 10%', ['One year: 200', 'Two years: 400', '10% of 200 = 20', '400 + 20 = 420']],
      make() {
        const r = pick([5, 10, 20]), P = ri(2, 20) * 400, i = P * r / 100, x = i * r / 100;
        return Q(`Compound interest on ${f(P)} at ${r}% a year for 2 years`, 2 * i + x, [`One year of interest: ${r}% of ${f(P)} = ${f(i)}`, `Two years: ${f(i)} × 2 = ${f(2 * i)}`, `Interest on the first year’s interest: ${r}% of ${f(i)} = ${f(x)}`, `${f(2 * i)} + ${f(x)} = ${f(2 * i + x)}`]);
      } },
    { id: 'speed', level: 15, bead: 'km/h', name: 'Convert speeds', secs: 9,
      trick: ['km/h to m/s: divide by 18, then multiply by 5. For m/s to km/h: divide by 5, then multiply by 18.', '54 km/h in m/s', ['54 ÷ 18 = 3', '3 × 5 = 15 m/s']],
      make() {
        const k = ri(2, 12), kmh = 18 * k, ms = 5 * k;
        return ri(0, 1)
          ? Q(`${kmh} km/h in m/s`, ms, [`${kmh} ÷ 18 = ${k}`, `${k} × 5 = ${ms} m/s`])
          : Q(`${ms} m/s in km/h`, kmh, [`${ms} ÷ 5 = ${k}`, `${k} × 18 = ${kmh} km/h`]);
      } },
  ];

  /* Three tracks, meant to be taken in this order. */
  const tracks = [
    { id: 'calc', name: 'Calculate', path: '#/' },
    { id: 'aptitude', name: 'Aptitude', path: '#/aptitude' },
    { id: 'finance', name: 'Finance', path: '#/finance' },
  ];
  const level = (track, n, name, about) => ({ track, n, name, about });
  const levels = [
    level('calc', 1, 'Basics', 'Adding, subtracting, tables'),
    level('calc', 2, 'Shortcuts', 'Special numbers and round numbers'),
    level('calc', 3, 'Big multiplication', 'Two-digit products and squares'),
    level('calc', 4, 'Fractions, powers and roots', 'Decimals, cubes, order of operations'),
    level('calc', 5, 'Finding percentages', 'Any percentage of any number'),
    level('calc', 6, 'Percentage changes', 'Rises, falls and working backwards'),
    level('aptitude', 11, 'Number system', 'HCF, LCM, remainders, factors'),
    level('aptitude', 12, 'Ratio and average', 'Sharing, mixtures, partnership'),
    level('aptitude', 13, 'Profit, loss and interest', 'Discounts, mark-ups, SI and CI'),
    level('aptitude', 14, 'Time and work', 'Working together, men and days, pipes'),
    level('aptitude', 15, 'Speed and distance', 'Trains, boats, average speed'),
    level('aptitude', 16, 'Algebra', 'Equations, powers, progressions, ages'),
    level('aptitude', 17, 'Counting and chance', 'Arrangements, selections, probability'),
    level('aptitude', 18, 'Shapes', 'Area, volume, angles, right triangles'),
    level('aptitude', 19, 'Number reasoning', 'Series, clocks, codes, data tables'),
    level('finance', 21, 'Profit lines', 'Gross margin, EBITDA, EPS, break-even'),
    level('finance', 22, 'Returns and safety', 'ROE, ROCE, debt and cover'),
    level('finance', 23, 'Valuation', 'P/E, enterprise value, discounting'),
  ];

  /* Other files add their topics to a level with this, one row per topic.
     A row that is only an id moves a topic that already exists to that place. */
  function add(n, rows) {
    for (const row of rows) {
      if (typeof row === 'string') { topics.push(...topics.splice(topics.findIndex((t) => t.id === row), 1)); continue; }
      const [id, bead, name, secs, how, egQ, egSteps, make] = row;
      topics.push({ id, level: n, bead, name, secs, trick: [how, egQ, egSteps], make });
    }
    topics.sort((a, b) => a.level - b.level);
  }

  /* One times table as a topic, for the Tables tab. */
  function tableTopic(n) {
    const how = n > 10 ? `Split ${n} into 10 and ${n - 10}. Multiply each part and add.` : 'Split the other number into 5 and the rest. Multiply each part and add.';
    const split = (b) => (n > 10
      ? [`10 × ${b} = ${10 * b}`, `${n - 10} × ${b} = ${(n - 10) * b}`, `${10 * b} + ${(n - 10) * b} = ${n * b}`]
      : b > 5 ? [`${n} × 5 = ${n * 5}`, `${n} × ${b - 5} = ${n * (b - 5)}`, `${n * 5} + ${n * (b - 5)} = ${n * b}`]
        : [`Count up in ${n}s, ${b} times: ${Array.from({ length: b }, (_, k) => n * (k + 1)).join(', ')}`]);
    return { id: `table-${n}`, table: n, name: `Table of ${n}`, secs: n > 10 ? 5 : 3, trick: [how, `${n} × 7`, split(7)],
      make() { const b = ri(2, 20); return Q(`${n} × ${b}`, n * b, split(b)); } };
  }

  /* A round of different questions drawn from the given topics. */
  function makeRound(list, count) {
    const out = [], seen = new Set();
    const order = list.map((t) => [Math.random(), t]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
    for (let tries = 0; out.length < count; tries++) {
      const t = order[out.length % order.length], q = t.make();
      const key = q.q + JSON.stringify(q.table || '');
      if (seen.has(key) && tries < 500) continue;
      seen.add(key);
      out.push({ ...q, topic: t });
    }
    return out;
  }

  /* Read a typed answer. Returns a number, or null if it is not one.
     "a/b" counts only for fraction questions, so "91/7" can't stand in for 13. */
  function readAnswer(text, frac) {
    const s = text.replace(/[\s,%]/g, '').replace(/[−–]/g, '-');
    if (/^[+-]?(\d+\.?\d*|\.\d+)$/.test(s)) return Number(s);
    const m = frac && s.match(/^([+-]?\d+)\/(\d+)$/);
    return m && Number(m[2]) ? m[1] / m[2] : null;
  }
  const isRight = (value, q) => Math.abs(value - q.a) < 1e-9;
  const answerText = (q) => q.text || f(q.a);

  const api = { topics, levels, tracks, add, tableTopic, tools: { ri, pick, until, gcd, Q, f }, makeRound, readAnswer, isRight, answerText };
  if (typeof module !== 'undefined') module.exports = api;
  else root.Bank = api;
})(this);
