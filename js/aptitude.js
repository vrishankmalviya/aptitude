/* The Aptitude track: exam-style question types. */
(function (B) {
  const { ri, pick, until, gcd, Q, f } = B.tools;
  const lcm = (a, b) => a * b / gcd(a, b);
  const sup = (n) => String(n).replace(/\d/g, (d) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[d]);
  const sum = (l) => l.reduce((a, b) => a + b, 0);
  const nth = (n) => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
  const pairs = (lo, hi, step, ok) => { const o = []; for (let a = lo; a <= hi; a += step) for (let b = a + step; b <= hi; b += step) if (ok(a, b)) o.push([a, b]); return o; };
  // A question whose answer is the fraction n/m.
  const F = (q, n, m, steps) => {
    const g = gcd(n, m), text = `${n / g}/${m / g}`;
    return { q, a: n / m, text, frac: true, steps: [...steps, g > 1 ? `${n}/${m}, divide both by ${g}: ${text}` : `The answer is ${text}`] };
  };

  /* ---------- Number system ---------- */
  B.add(11, [
    ['hcf', 'HCF', 'Highest common factor', 12, 'Divide the bigger number by the smaller. Then divide the last divisor by the remainder, until nothing is left. The last divisor is the HCF.', 'HCF of 48 and 72', ['72 ÷ 48 leaves 24', '48 ÷ 24 leaves 0', 'The HCF is 24'],
      () => {
        const g = ri(4, 18), [x, y] = until(() => [ri(2, 8), ri(3, 9)], ([p, q]) => p < q && gcd(p, q) === 1);
        const steps = [];
        for (let a = g * y, b = g * x; b;) { steps.push(`${a} ÷ ${b} leaves ${a % b}`); [a, b] = [b, a % b]; }
        return Q(`HCF of ${g * x} and ${g * y}`, g, [...steps, `The last divisor is the HCF: ${g}`]);
      }],
    ['lcm', 'LCM', 'Lowest common multiple', 12, 'Divide one number by the HCF, then multiply by the other number.', 'LCM of 12 and 18', ['The HCF is 6', '12 ÷ 6 = 2', '2 × 18 = 36'],
      () => {
        const g = ri(2, 9), [x, y] = until(() => [ri(2, 6), ri(3, 8)], ([p, q]) => p < q && gcd(p, q) === 1);
        return Q(`LCM of ${g * x} and ${g * y}`, g * x * y, [`The HCF is ${g}`, `${g * x} ÷ ${g} = ${x}`, `${x} × ${g * y} = ${g * x * y}`]);
      }],
    ['unit', 'xⁿ', 'Last digit of a power', 12, 'Only the last digit matters. Last digits repeat every 4 powers, so divide the power by 4 and use the remainder. If the remainder is 0, use the fourth.', 'Last digit of 7²³', ['Last digits of powers of 7 repeat: 7, 9, 3, 1', '23 ÷ 4 leaves 3', 'The third is 3'],
      () => {
        const u = pick([2, 3, 7, 8]), n = ri(0, 4) * 10 + u, p = ri(9, 99), c = [1, 2, 3, 4].map((k) => u ** k % 10), r = p % 4;
        return Q(`Last digit of ${n}${sup(p)}`, c[(r + 3) % 4], [`Last digits repeat: ${c.join(', ')}`, `${p} ÷ 4 leaves ${r}`, `Use the ${['fourth', 'first', 'second', 'third'][r]}: ${c[(r + 3) % 4]}`]);
      }],
    ['rem', 'rem', 'Remainders', 14, 'Do not multiply first. Swap each number for its own remainder, multiply those, then take the remainder again.', '47 × 53 divided by 7', ['47 leaves 5, 53 leaves 4', '5 × 4 = 20', '20 ÷ 7 leaves 6'],
      () => {
        const m = pick([6, 7, 8, 9, 11, 12]), [a, b] = until(() => [ri(21, 99), ri(21, 99)], ([x, y]) => x * y % m && x % m > 1 && y % m > 1), x = a % m, y = b % m;
        return Q(`Remainder when ${a} × ${b} is divided by ${m}`, a * b % m, [`${a} leaves ${x}, and ${b} leaves ${y}`, `${x} × ${y} = ${x * y}`, `${x * y} ÷ ${m} leaves ${x * y % m}`]);
      }],
    ['miss', '4?2', 'Missing digit for divisibility', 9, 'A number divides by 9 when its digits add to a multiple of 9.', '47?2 divides by 9', ['4 + 7 + 2 = 13', 'The next multiple of 9 is 18', '18 − 13 = 5'],
      () => {
        const [a, b, c] = until(() => [ri(1, 9), ri(1, 9), ri(1, 9)], (l) => sum(l) % 9), s = a + b + c, t = Math.ceil(s / 9) * 9;
        return Q(`${a}${b}?${c} divides by 9. What is the missing digit?`, t - s, [`Add the digits: ${a} + ${b} + ${c} = ${s}`, `The next multiple of 9 is ${t}`, `${t} − ${s} = ${t - s}`]);
      }],
    ['fac', '#÷', 'Count the factors', 15, 'Write the number as prime powers. Add 1 to each power and multiply.', 'Factors of 72', ['72 is 2³ × 3²', 'Add 1 to each power: 4 and 3', '4 × 3 = 12'],
      () => {
        const e = until(() => [ri(0, 5), ri(0, 3), ri(0, 2), ri(0, 1)], (x) => { const n = 2 ** x[0] * 3 ** x[1] * 5 ** x[2] * 7 ** x[3]; return n >= 24 && n <= 500 && x.filter(Boolean).length > 1; });
        const p = [2, 3, 5, 7], n = p.reduce((s, x, i) => s * x ** e[i], 1), l = e.filter(Boolean).map((x) => x + 1);
        return Q(`How many factors does ${n} have?`, l.reduce((x, y) => x * y), [`${n} is ${p.map((x, i) => e[i] && x + (e[i] > 1 ? sup(e[i]) : '')).filter(Boolean).join(' × ')}`, `Add 1 to each power: ${l.join(', ')}`, `${l.join(' × ')} = ${l.reduce((x, y) => x * y)}`]);
      }],
    ['sumn', '1…n', 'Sum of a run of numbers', 9, 'For 1 to n, multiply n by the next number and halve it. For the first n odd numbers, square n.', 'Sum of 1 to 40', ['40 × 41 = 1,640', '1,640 ÷ 2 = 820'],
      () => {
        const n = ri(12, 60);
        return ri(0, 1) ? Q(`Sum of the numbers 1 to ${n}`, n * (n + 1) / 2, [`${n} × ${n + 1} = ${f(n * (n + 1))}`, `${f(n * (n + 1))} ÷ 2 = ${f(n * (n + 1) / 2)}`])
          : Q(`Sum of the first ${n} odd numbers`, n * n, ['The sum of the first n odd numbers is n²', `${n} × ${n} = ${f(n * n)}`]);
      }],
  ]);

  /* ---------- Ratio and average ---------- */
  B.add(12, [
    ['share', 'a:b', 'Share in a ratio', 10, 'Add the parts. Divide the total by that to get one part, then multiply.', 'Share 360 in 4 : 5, larger part', ['4 + 5 = 9', '360 ÷ 9 = 40', '40 × 5 = 200'],
      () => {
        const [a, b] = until(() => [ri(1, 9), ri(1, 9)], ([x, y]) => x !== y && gcd(x, y) === 1), k = ri(6, 40), big = ri(0, 1), w = big ? Math.max(a, b) : Math.min(a, b), s = a + b;
        return Q(`Share ${k * s} in the ratio ${a} : ${b}. What is the ${big ? 'larger' : 'smaller'} part?`, k * w, [`Parts: ${a} + ${b} = ${s}`, `One part: ${k * s} ÷ ${s} = ${k}`, `${k} × ${w} = ${k * w}`]);
      }],
    ['ratio3', 'a:b:c', 'Join two ratios', 18, 'Make B the same in both ratios by multiplying each ratio by the other’s B. Then read A : B : C.', 'A : B = 2 : 3, B : C = 4 : 5, A is 16', ['A : B : C = 8 : 12 : 15', '16 ÷ 8 = 2', '15 × 2 = 30'],
      () => {
        const [a, b, c, d] = until(() => [ri(2, 6), ri(2, 6), ri(2, 6), ri(2, 6)], ([x, y, z, w]) => gcd(x, y) === 1 && gcd(z, w) === 1 && y !== z), k = ri(2, 9), A = a * c, C = b * d;
        return Q(`A : B = ${a} : ${b} and B : C = ${c} : ${d}. If A is ${A * k}, what is C?`, C * k, [`A : B : C = ${A} : ${b * c} : ${C}`, `One part: ${A * k} ÷ ${A} = ${k}`, `C is ${C} × ${k} = ${C * k}`]);
      }],
    ['prop', 'x→y', 'Cost of one, cost of many', 10, 'Find the value of one, then multiply.', '6 pens cost 90. Cost of 11?', ['90 ÷ 6 = 15', '15 × 11 = 165'],
      () => {
        const a = ri(3, 12), b = until(() => ri(4, 19), (x) => x !== a), u = ri(6, 29);
        return Q(`${a} books cost ${a * u}. What do ${b} books cost?`, b * u, [`One book: ${a * u} ÷ ${a} = ${u}`, `${u} × ${b} = ${b * u}`]);
      }],
    ['partner', 'A+B', 'Partnership', 20, 'Multiply each person’s money by their months. Share the profit in that ratio.', 'A: 4,000 for 6 months. B: 3,000 for 12 months. Profit 1,000', ['4 × 6 = 24 and 3 × 12 = 36, so the ratio is 2 : 3', '1,000 ÷ 5 = 200', 'A gets 200 × 2 = 400'],
      () => {
        const [x, m, y, n] = [ri(2, 9), pick([3, 4, 6, 8, 9, 12]), ri(2, 9), pick([3, 4, 6, 8, 9, 12])], g = gcd(x * m, y * n), p = x * m / g, q = y * n / g;
        const k = ri(2, 15) * 10, P = (p + q) * k;
        return Q(`A invests ${f(x * 1000)} for ${m} months, B ${f(y * 1000)} for ${n} months. Profit is ${f(P)}. What is A’s share?`, p * k, [`A: ${x} × ${m} = ${x * m}`, `B: ${y} × ${n} = ${y * n}`, `The ratio is ${p} : ${q}, so ${p + q} parts`, `One part: ${f(P)} ÷ ${p + q} = ${k}`, `A gets ${k} × ${p} = ${f(p * k)}`]);
      }],
    ['mix', 'mix', 'Mixtures', 20, 'Cross-subtract. The amount of the cheap one goes with (dear − mean). The amount of the dear one goes with (mean − cheap).', '40 a kg and 60 a kg, mixed to 45. 5 kg of the dear one', ['Cheap part: 60 − 45 = 15', 'Dear part: 45 − 40 = 5', '5 ÷ 5 = 1, and 1 × 15 = 15 kg'],
      () => {
        const [c, m, d] = until(() => [ri(20, 60), ri(22, 80), ri(24, 99)], ([x, y, z]) => x < y && y < z && y - x < 16 && z - y < 16), k = ri(2, 5), D = (m - c) * k;
        return Q(`Tea at ${c} a kg is mixed with ${D} kg of tea at ${d} a kg. The mix is worth ${m} a kg. How many kg of the cheaper tea?`, (d - m) * k, [`Cheap part: ${d} − ${m} = ${d - m}`, `Dear part: ${m} − ${c} = ${m - c}`, `One part: ${D} ÷ ${m - c} = ${k} kg`, `Cheap tea: ${d - m} × ${k} = ${(d - m) * k} kg`]);
      }],
    'avg',
    ['avgnew', 'avg+', 'When one more joins', 14, 'The new one brings the new average, plus the rise for everybody already there.', '5 numbers average 20. A sixth makes it 22', ['Rise for the first five: 5 × 2 = 10', '22 + 10 = 32'],
      () => {
        const n = ri(4, 19), m = ri(15, 60), d = ri(1, 4);
        return Q(`${n} people have an average age of ${m}. One more joins and the average becomes ${m + d}. How old is the new person?`, m + d + n * d, [`Rise in the average: ${m + d} − ${m} = ${d}`, `Rise for the first ${n}: ${n} × ${d} = ${n * d}`, `New person: ${m + d} + ${n * d} = ${m + d + n * d}`]);
      }],
  ]);

  /* ---------- Profit, loss and interest ---------- */
  B.add(13, [
    ['profit', 'P%', 'Profit or loss percent', 10, 'Find the profit or loss. Always divide by the cost price.', 'Bought for 240, sold for 300', ['300 − 240 = 60', '60 ÷ 240 × 100 = 25%'],
      () => {
        const p = ri(1, 12) * 5, c = ri(3, 40) * 20, up = ri(0, 1), d = p * c / 100, s = up ? c + d : c - d;
        return Q(`Bought for ${c}, sold for ${s}. What is the ${up ? 'profit' : 'loss'} %?`, p, [up ? `Profit: ${s} − ${c} = ${d}` : `Loss: ${c} − ${s} = ${d}`, `Divide by the cost: ${d} ÷ ${c} × 100 = ${p}%`]);
      }],
    ['sp', 'SP', 'Find the selling price', 10, 'The cost is 100%. Add the profit % or take off the loss %, using 10% and 5% blocks.', 'Cost 240, profit 15%', ['15% of 240 is 36', '240 + 36 = 276'],
      () => {
        const p = ri(1, 9) * 5, c = ri(4, 45) * 20, up = ri(0, 1), d = p * c / 100, s = up ? c + d : c - d;
        return Q(`Cost price ${c}, ${up ? 'profit' : 'loss'} ${p}%. What is the selling price?`, s, [`${p}% of ${c} is ${d}`, `${c} ${up ? '+' : '−'} ${d} = ${f(s)}`]);
      }],
    ['cp', 'CP', 'Find the cost price', 13, 'The selling price is 100% plus the profit, or minus the loss. Find 1%, then multiply by 100.', 'Sold for 276 at 15% profit', ['276 is 115% of the cost', '276 ÷ 115 = 2.4', '2.4 × 100 = 240'],
      () => {
        const p = ri(1, 9) * 5, c = ri(4, 45) * 20, up = ri(0, 1), w = up ? 100 + p : 100 - p, s = c * w / 100;
        return Q(`Sold for ${s} at a ${p}% ${up ? 'profit' : 'loss'}. What was the cost price?`, c, [`${s} is ${w}% of the cost`, `1% is ${s} ÷ ${w} = ${c / 100}`, `Cost: ${c / 100} × 100 = ${c}`]);
      }],
    ['disc', '−%−%', 'Two discounts in a row', 13, 'Take the first discount off. Take the second off what is left. Never add the two together.', '800 with 20% off, then 10% off', ['800 − 160 = 640', '10% of 640 is 64', '640 − 64 = 576'],
      () => {
        const a = ri(1, 6) * 5, b = until(() => ri(1, 5) * 5, (x) => x !== a), M = ri(2, 25) * 200, x = M * a / 100, m = M - x, y = m * b / 100;
        return Q(`Marked price ${f(M)}, with ${a}% off and then ${b}% off. What is the price?`, m - y, [`${a}% of ${f(M)} is ${f(x)}`, `${f(M)} − ${f(x)} = ${f(m)}`, `${b}% of ${f(m)} is ${f(y)}`, `${f(m)} − ${f(y)} = ${f(m - y)}`]);
      }],
    ['mark', 'MP', 'Mark-up, then discount', 14, 'Let the cost be 100. Add the mark-up, then take the discount off the marked price. What is above 100 is the profit %.', 'Marked up 40%, then 10% off', ['100 + 40 = 140', '10% of 140 is 14', '140 − 14 = 126, so 26% profit'],
      () => {
        const [u, d] = until(() => [ri(3, 16) * 5, ri(1, 6) * 5], ([x, y]) => (100 + x) * (100 - y) > 10000), m = 100 + u, x = m * d / 100, s = m - x;
        return Q(`A shop marks goods up ${u}%, then gives ${d}% off. What is the profit %?`, s - 100, [`Marked price: 100 + ${u} = ${m}`, `${d}% of ${m} is ${x}`, `Selling price: ${m} − ${x} = ${f(s)}`, `Profit: ${f(s)} − 100 = ${f(s - 100)}%`]);
      }],
    ['si', 'SI', 'Simple interest', 10, 'Multiply the rate by the years first. Then find that percentage of the money.', '1,200 at 5% for 3 years', ['5 × 3 = 15%', '15% of 1,200 = 180'],
      () => {
        const r = ri(3, 12), t = ri(2, 6), P = ri(4, 60) * 100;
        return Q(`Simple interest on ${f(P)} at ${r}% a year for ${t} years`, P * r * t / 100, [`Rate times years: ${r} × ${t} = ${r * t}`, `1% of ${f(P)} is ${P / 100}`, `${P / 100} × ${r * t} = ${f(P * r * t / 100)}`]);
      }],
    'ci',
  ]);

  /* ---------- Time and work ---------- */
  const together = pairs(3, 60, 1, (a, b) => a * b % (a + b) === 0);
  const leaks = pairs(3, 40, 1, (a, b) => a * b % (b - a) === 0 && a * b / (b - a) <= 90);
  const units = (a, b) => { const L = lcm(a, b); return [L, L / a, L / b]; };
  B.add(14, [
    ['work2', 'A&B', 'Two people together', 15, 'Let the job be the LCM of the days. Find what each does in a day, add, and divide.', 'A takes 12 days, B takes 6', ['Job: 12 units', 'A does 1 a day, B does 2', '12 ÷ 3 = 4 days'],
      () => {
        const [a, b] = pick(together), [L, x, y] = units(a, b);
        return Q(`A finishes a job in ${a} days, B in ${b} days. How many days together?`, L / (x + y), [`Let the job be ${L} units, the LCM of ${a} and ${b}`, `A does ${x} a day, B does ${y} a day`, `${L} ÷ ${x + y} = ${L / (x + y)} days`]);
      }],
    ['alone', 'B?', 'Find one person’s time', 15, 'Let the job be the LCM of the two times. Take A’s daily work from the daily work of both.', 'Together 4 days, A alone 6', ['Job: 12 units', 'Both do 3 a day, A does 2', '12 ÷ 1 = 12 days'],
      () => {
        const [p, q] = pick(together), [a, b] = ri(0, 1) ? [p, q] : [q, p], t = a * b / (a + b), [L, x, y] = units(t, a);
        return Q(`A and B finish a job in ${t} days together. A alone takes ${a} days. How long does B take alone?`, b, [`Let the job be ${L} units`, `Both do ${x} a day, A does ${y} a day`, `B does ${x} − ${y} = ${x - y} a day`, `${L} ÷ ${x - y} = ${b} days`]);
      }],
    ['men', 'M×D', 'Men and days', 10, 'Men × days stays the same. Multiply the first pair, then divide.', '12 men take 15 days. 20 men?', ['12 × 15 = 180', '180 ÷ 20 = 9 days'],
      () => {
        const [m, d, n] = until(() => [ri(4, 30), ri(4, 30), ri(4, 40)], ([x, y, z]) => x !== z && y !== z && x * y % z === 0);
        return Q(`${m} men finish a job in ${d} days. How many days do ${n} men need?`, m * d / n, [`Total work: ${m} × ${d} = ${m * d} man-days`, `${m * d} ÷ ${n} = ${m * d / n} days`]);
      }],
    ['left', 'A→', 'One leaves early', 22, 'Use LCM units. Take away the work done together, then divide what is left by the person who stays.', 'A takes 12, B takes 18. Together 4 days, then A leaves', ['Job: 36 units. A does 3, B does 2', '4 × 5 = 20, so 16 are left', '16 ÷ 2 = 8 days'],
      () => {
        const [a, b, t] = until(() => [ri(5, 30), ri(5, 30), ri(2, 8)], ([p, q, r]) => { const [L, x, y] = units(p, q), z = L - r * (x + y); return p !== q && L <= 180 && z > 0 && z % y === 0; });
        const [L, x, y] = units(a, b), w = t * (x + y);
        return Q(`A takes ${a} days, B takes ${b}. They work together for ${t} days, then A leaves. How many more days does B need?`, (L - w) / y, [`Let the job be ${L} units. A does ${x} a day, B does ${y}`, `Done together: ${t} × ${x + y} = ${w}`, `Left: ${L} − ${w} = ${L - w}`, `${L - w} ÷ ${y} = ${(L - w) / y} days`]);
      }],
    ['eff', '2×', 'Twice as fast', 14, 'If A is k times as fast, A does k units while B does 1. Multiply the total units a day by the days.', 'A is twice as fast. Together 8 days. A alone?', ['Together 2 + 1 = 3 units a day', '3 × 8 = 24 units', '24 ÷ 2 = 12 days'],
      () => {
        const k = ri(2, 5), d = k * ri(1, 8), W = d * (k + 1), A = ri(0, 1);
        return Q(`A works ${k} times as fast as B. Together they take ${d} ${d === 1 ? 'day' : 'days'}. How long does ${A ? 'A' : 'B'} take alone?`, A ? W / k : W, [`Together they do ${k} + 1 = ${k + 1} units a day`, `The job is ${k + 1} × ${d} = ${W} units`, A ? `A alone: ${W} ÷ ${k} = ${W / k} days` : `B alone: ${W} ÷ 1 = ${W} days`]);
      }],
    ['part', 'part', 'Part of a job', 18, 'Use LCM units. Multiply the daily total by the days and put it over the whole job.', 'A takes 12, B takes 6. Done in 3 days?', ['Job: 12 units, 3 a day', '3 × 3 = 9', '9/12, divide both by 3: 3/4'],
      () => {
        const [a, b, t] = until(() => [ri(4, 24), ri(4, 24), ri(1, 6)], ([p, q, r]) => p !== q && r / p + r / q < 1 && lcm(p, q) <= 120), [L, x, y] = units(a, b);
        return F(`A takes ${a} days for a job, B takes ${b}. What fraction do they finish together in ${t} ${t === 1 ? 'day' : 'days'}?`, t * (x + y), L, [`Let the job be ${L} units. A does ${x} a day, B does ${y}`, `Done: ${t} × ${x + y} = ${t * (x + y)}`]);
      }],
    ['pipes', 'pipe', 'Pipes and leaks', 15, 'Treat it like work. A leak does negative work, so subtract it.', 'Fills in 6 hours, leak empties in 12', ['Tank: 12 units', 'In 2 an hour, out 1 an hour', '12 ÷ 1 = 12 hours'],
      () => {
        const [a, b] = pick(leaks), [L, x, y] = units(a, b);
        return Q(`A pipe fills a tank in ${a} hours. A leak empties it in ${b} hours. With both open, how many hours to fill it?`, L / (x - y), [`Let the tank be ${L} units`, `In ${x} an hour, out ${y} an hour`, `${x} − ${y} = ${x - y} an hour`, `${L} ÷ ${x - y} = ${L / (x - y)} hours`]);
      }],
  ]);

  /* ---------- Speed and distance ---------- */
  const trips = pairs(12, 120, 1, (a, b) => 2 * a * b % (a + b) === 0 && b < 3 * a);
  B.add(15, [
    ['dst', 'd/t', 'Speed from minutes', 10, 'See how many times the minutes fit into 60. Multiply the distance by that.', '18 km in 20 minutes', ['60 ÷ 20 = 3', '18 × 3 = 54 km/h'],
      () => {
        const m = pick([5, 6, 10, 12, 15, 20, 30, 40]), d = m === 40 ? ri(4, 30) * 2 : ri(4, Math.min(48, m * 2)), k = 60 / m;
        return Q(`${d} km in ${m} minutes. What is the speed in km/h?`, d * k, [`60 ÷ ${m} = ${k}`, `${d} × ${k} = ${d * k} km/h`]);
      }],
    ['avsp', '↔', 'Average speed there and back', 15, 'It is not the middle of the two speeds. Use 2 × a × b ÷ (a + b).', '40 km/h there, 60 km/h back', ['2 × 40 × 60 = 4,800', '40 + 60 = 100', '4,800 ÷ 100 = 48 km/h'],
      () => {
        const [a, b] = pick(trips), n = 2 * a * b;
        return Q(`Go at ${a} km/h and come back the same way at ${b} km/h. What is the average speed?`, n / (a + b), [`2 × ${a} × ${b} = ${f(n)}`, `${a} + ${b} = ${a + b}`, `${f(n)} ÷ ${a + b} = ${n / (a + b)} km/h`]);
      }],
    ['train', '▭|', 'Train passing a pole', 13, 'The train covers its own length. Change km/h to m/s with ÷18 then ×5, and divide.', '150 m train at 54 km/h', ['54 ÷ 18 × 5 = 15 m/s', '150 ÷ 15 = 10 s'],
      () => {
        const k = ri(2, 8), t = ri(4, 18), v = 5 * k;
        return Q(`A ${v * t} m train runs at ${18 * k} km/h. How many seconds to pass a pole?`, t, [`${18 * k} ÷ 18 × 5 = ${v} m/s`, `${v * t} ÷ ${v} = ${t} seconds`]);
      }],
    ['plat', '▭▬', 'Train passing a platform', 16, 'Add the length of the train and the platform. Then divide by the speed in m/s.', '150 m train, 120 m platform, 54 km/h', ['150 + 120 = 270 m', '54 ÷ 18 × 5 = 15 m/s', '270 ÷ 15 = 18 s'],
      () => {
        const [k, t] = until(() => [ri(2, 8), ri(12, 36)], ([x, y]) => x * y * 5 >= 200), v = 5 * k, D = v * t, L = ri(8, Math.floor(D / 10) - 8) * 10;
        return Q(`A ${L} m train at ${18 * k} km/h passes a ${D - L} m platform. How many seconds does it take?`, t, [`Distance: ${L} + ${D - L} = ${D} m`, `Speed: ${18 * k} ÷ 18 × 5 = ${v} m/s`, `${D} ÷ ${v} = ${t} seconds`]);
      }],
    ['boat', 'boat', 'Boats and streams', 9, 'The boat is half the sum of the two speeds. The stream is half the difference.', '15 km/h down, 9 km/h up', ['Boat: 24 ÷ 2 = 12', 'Stream: 6 ÷ 2 = 3'],
      () => {
        const s = ri(1, 6), b = ri(s + 3, 28), W = ri(0, 1), d = b + s, u = b - s;
        return Q(`A boat goes ${d} km/h downstream and ${u} km/h upstream. What is the speed of the ${W ? 'boat in still water' : 'stream'}?`, W ? b : s, W ? [`${d} + ${u} = ${2 * b}`, `${2 * b} ÷ 2 = ${b} km/h`] : [`${d} − ${u} = ${2 * s}`, `${2 * s} ÷ 2 = ${s} km/h`]);
      }],
    ['meet', '→←', 'Meeting and catching up', 12, 'Moving towards each other, add the speeds. Moving the same way, subtract them. Then divide the gap.', '240 km apart, 50 and 70 km/h towards each other', ['50 + 70 = 120', '240 ÷ 120 = 2 hours'],
      () => {
        const t = ri(2, 6), same = ri(0, 1), a = ri(6, 14) * 5, b = until(() => ri(6, 18) * 5, (x) => (same ? x > a : x !== a)), r = same ? b - a : a + b;
        return Q(same ? `A car at ${b} km/h chases one at ${a} km/h that is ${r * t} km ahead. How many hours to catch it?` : `Two cars ${r * t} km apart drive towards each other at ${a} and ${b} km/h. How many hours until they meet?`, t, [same ? `The gap closes at ${b} − ${a} = ${r} km/h` : `The gap closes at ${a} + ${b} = ${r} km/h`, `${r * t} ÷ ${r} = ${t} hours`]);
      }],
  ]);

  /* ---------- Algebra ---------- */
  B.add(16, [
    ['lin', 'x=?', 'Solve for x', 10, 'Move the x terms to one side and the numbers to the other. Then divide.', '7x + 5 = 3x + 25', ['7 − 3 = 4, so 4x', '25 − 5 = 20', '20 ÷ 4 = 5'],
      () => {
        const x = ri(2, 15), c = ri(0, 4), a = c + ri(2, 8), b = ri(2, 30), d = (a - c) * x + b, k = a - c;
        return Q(`${a}x + ${b} = ${c ? `${c === 1 ? '' : c}x + ` : ''}${d}. What is x?`, x, [...(c ? [`Collect the x terms: ${a} − ${c} = ${k}, so ${k}x`] : []), `Collect the numbers: ${d} − ${b} = ${k * x}`, `${k * x} ÷ ${k} = ${x}`]);
      }],
    ['sumdiff', 'x±y', 'Sum and difference', 8, 'The larger is half of (sum + difference). The smaller is half of (sum − difference).', 'Sum 50, difference 12, larger', ['50 + 12 = 62', '62 ÷ 2 = 31'],
      () => {
        const y = ri(6, 60), d = ri(3, 40), x = y + d, big = ri(0, 1), s = x + y;
        return Q(`Two numbers add to ${s} and differ by ${d}. What is the ${big ? 'larger' : 'smaller'} one?`, big ? x : y, big ? [`${s} + ${d} = ${s + d}`, `${s + d} ÷ 2 = ${x}`] : [`${s} − ${d} = ${s - d}`, `${s - d} ÷ 2 = ${y}`]);
      }],
    ['quad', 'x²', 'Quadratic equations', 14, 'Find two numbers that multiply to the last number and add to the middle one.', 'x² − 7x + 12 = 0, larger x', ['3 × 4 = 12', '3 + 4 = 7', 'x is 3 or 4, so the larger is 4'],
      () => {
        const p = ri(2, 11), q = ri(p + 1, 13);
        return Q(`x² − ${p + q}x + ${p * q} = 0. What is the larger x?`, q, [`Find two numbers: ${p} × ${q} = ${p * q}`, `They also fit the middle: ${p} + ${q} = ${p + q}`, `x is ${p} or ${q}, so the larger is ${q}`]);
      }],
    ['pow', 'aᵐaⁿ', 'Rules of powers', 9, 'Same base: add powers to multiply, subtract to divide, multiply for a power of a power.', '2³ × 2⁴ ÷ 2⁵', ['3 + 4 = 7', '7 − 5 = 2'],
      () => {
        const b = ri(2, 9), m = ri(3, 9), n = ri(2, 6);
        if (ri(0, 2) === 0) return Q(`(${b}${sup(m)})${sup(n)} = ${b}ⁿ. What is n?`, m * n, ['A power of a power: multiply', `${m} × ${n} = ${m * n}`]);
        const c = ri(2, m + n - 1);
        return Q(`${b}${sup(m)} × ${b}${sup(n)} ÷ ${b}${sup(c)} = ${b}ⁿ. What is n?`, m + n - c, [`Multiplying adds: ${m} + ${n} = ${m + n}`, `Dividing subtracts: ${m + n} − ${c} = ${m + n - c}`]);
      }],
    ['apn', 'aₙ', 'A term in a sequence', 10, 'From the first term to the nth there are n − 1 steps.', '10th term of 3, 7, 11, …', ['10 − 1 = 9 steps', '9 × 4 = 36', '3 + 36 = 39'],
      () => {
        const a = ri(2, 20), d = ri(3, 12), n = ri(8, 40);
        return Q(`What is the ${nth(n)} term of ${a}, ${a + d}, ${a + 2 * d}, …?`, a + (n - 1) * d, [`Steps: ${n} − 1 = ${n - 1}`, `${n - 1} × ${d} = ${(n - 1) * d}`, `${a} + ${(n - 1) * d} = ${a + (n - 1) * d}`]);
      }],
    ['aps', 'Sₙ', 'Sum of a sequence', 18, 'Find the last term. Add it to the first, multiply by how many there are, and halve.', 'First 10 terms of 3, 7, 11, …', ['Last term: 3 + 9 × 4 = 39', '3 + 39 = 42', '42 × 10 ÷ 2 = 210'],
      () => {
        const a = ri(1, 12), d = ri(2, 8), n = ri(6, 20), l = a + (n - 1) * d;
        return Q(`Sum of the first ${n} terms of ${a}, ${a + d}, ${a + 2 * d}, …`, n * (a + l) / 2, [`Last term: ${a} + ${n - 1} × ${d} = ${l}`, `First and last: ${a} + ${l} = ${a + l}`, `${a + l} × ${n} ÷ 2 = ${f(n * (a + l) / 2)}`]);
      }],
    ['ages', 'age', 'Ages', 20, 'Call the younger age x. Write the older age in x, add the years to both, then solve.', '4 times as old now, 2 times in 10 years', ['4x + 10 = 2(x + 10)', '4x − 2x is 2x, and 20 − 10 is 10', '10 ÷ 2 = 5'],
      () => {
        const [k, j, t] = until(() => [ri(3, 8), ri(2, 6), ri(2, 24)], ([a, b, c]) => b < a && c * (b - 1) % (a - b) === 0 && c * (b - 1) / (a - b) > 2 && a * c * (b - 1) / (a - b) < 85), x = t * (j - 1) / (k - j);
        return Q(`A mother is ${k} times as old as her son. In ${t} years she will be ${j} times as old. How old is he now?`, x, [`Call his age x: ${k}x + ${t} = ${j}(x + ${t})`, `x terms: ${k} − ${j} = ${k - j}, so ${k - j}x`, `Numbers: ${j} × ${t} − ${t} = ${t * (j - 1)}`, `${t * (j - 1)} ÷ ${k - j} = ${x}`]);
      }],
  ]);

  /* ---------- Counting and chance ---------- */
  const fact = (n) => (n > 1 ? n * fact(n - 1) : 1);
  const words = 'LEVEL APPLE BOOK COFFEE BANANA HAPPY GREEN PUPPY TOOTH RADAR TREE BALLOON PAPER KITTEN'.split(' ');
  const down = (n, r) => Array.from({ length: r }, (_, i) => n - i);
  const prod = (l) => l.reduce((a, b) => a * b, 1);
  B.add(17, [
    ['perm', 'nPr', 'Arrange in order', 10, 'Order matters. Start at n and multiply downwards, one number for each place.', '3 of 6 books in a row', ['Three places: 6, 5 and 4 choices', '6 × 5 × 4 = 120'],
      () => {
        const n = ri(4, 12), r = ri(2, n > 9 ? 2 : 3), l = down(n, r);
        return Q(`How many ways can ${r} of ${n} different books stand in a row?`, prod(l), [`${r} places, with ${l.join(', ')} choices`, `${l.join(' × ')} = ${prod(l)}`]);
      }],
    ['word', 'ABB', 'Arrange the letters of a word', 16, 'Take the factorial of all the letters. Divide by the factorial of each repeated letter.', 'LEVEL', ['5 letters: 5! is 120', 'L twice and E twice: 2 × 2 = 4', '120 ÷ 4 = 30'],
      () => {
        const w = pick(words), c = {}; for (const x of w) c[x] = (c[x] || 0) + 1;
        const r = Object.entries(c).filter((x) => x[1] > 1), d = prod(r.map((x) => fact(x[1]))), n = fact(w.length);
        return Q(`How many ways can you arrange the letters of ${w}?`, n / d, [`${w.length} letters: ${w.length}! is ${f(n)}`, `Repeats: ${r.map(([x, k]) => `${x} appears ${k} times, ${k}! is ${fact(k)}`).join('. ')}`, `${f(n)} ÷ ${d} = ${f(n / d)}`]);
      }],
    ['comb', 'nCr', 'Choose a group', 13, 'Order does not matter. Multiply down from n, then divide by r!.', 'Choose 3 from 8', ['8 × 7 × 6 = 336', '3! is 6', '336 ÷ 6 = 56'],
      () => {
        const n = ri(5, 12), r = ri(2, 3), l = down(n, r), p = prod(l);
        return Q(`How many ways can you choose ${r} people from ${n}?`, p / fact(r), [`${l.join(' × ')} = ${f(p)}`, `Order does not matter: ${r}! is ${fact(r)}`, `${f(p)} ÷ ${fact(r)} = ${p / fact(r)}`]);
      }],
    ['shakes', 'n·n', 'Handshakes and matches', 8, 'Each of n people meets n − 1 others. Halve it, because each handshake is counted twice.', '10 people', ['10 × 9 = 90', '90 ÷ 2 = 45'],
      () => {
        const n = ri(6, 30), h = ri(0, 1), p = n * (n - 1);
        return Q(h ? `${n} people all shake hands with each other once. How many handshakes?` : `${n} teams each play every other team once. How many matches?`, p / 2, [`${n} × ${n - 1} = ${p}`, `${p} ÷ 2 = ${p / 2}`]);
      }],
    ['ball', 'P(A)', 'Chance with a bag of balls', 14, 'Put what you want over everything there is. For two draws, multiply, with one ball fewer the second time.', '3 red, 5 blue, both of two are red', ['First: 3/8. Second: 2/7', '3 × 2 = 6 and 8 × 7 = 56', '6/56, divide both by 2: 3/28'],
      () => {
        const r = ri(2, 9), b = ri(2, 9), t = r + b;
        if (ri(0, 1)) return F(`A bag has ${r} red and ${b} blue balls. One is drawn. What is the chance it is red?`, r, t, [`All balls: ${r} + ${b} = ${t}`, `Red balls: ${r}`]);
        return F(`A bag has ${r} red and ${b} blue balls. Two are drawn together. What is the chance both are red?`, r * (r - 1), t * (t - 1), [`First ${r}/${t}, then ${r - 1}/${t - 1}`, `Top: ${r} × ${r - 1} = ${r * (r - 1)}`, `Bottom: ${t} × ${t - 1} = ${t * (t - 1)}`]);
      }],
    ['dice', 'dice', 'Chance with two dice', 12, 'There are 36 results. A total up to 7 has (total − 1) ways. Above 7 it has (13 − total) ways.', 'Total of 9', ['13 − 9 = 4 ways', '4/36, divide both by 4: 1/9'],
      () => {
        const s = ri(2, 12), w = s < 8 ? s - 1 : 13 - s;
        return F(`Two dice are thrown. What is the chance the total is ${s}?`, w, 36, ['All results: 6 × 6 = 36', s < 8 ? `Ways: ${s} − 1 = ${w}` : `Ways: 13 − ${s} = ${w}`]);
      }],
    ['both', 'A∩B', 'Groups that overlap', 13, 'Take away those in neither. Add the two groups. What goes over the total is in both.', '40 people, 25 play chess, 20 play cards, 5 play neither', ['40 − 5 = 35', '25 + 20 = 45', '45 − 35 = 10'],
      () => {
        const x = ri(3, 15), a = ri(4, 25), b = ri(4, 25), n = ri(2, 12), T = x + a + b + n;
        return Q(`Of ${T} people, ${x + a} like tea, ${x + b} like coffee and ${n} like neither. How many like both?`, x, [`Like at least one: ${T} − ${n} = ${T - n}`, `${x + a} + ${x + b} = ${2 * x + a + b}`, `${2 * x + a + b} − ${T - n} = ${x}`]);
      }],
  ]);

  /* ---------- Shapes ---------- */
  const triples = [[3, 4, 5], [5, 12, 13], [8, 15, 17], [7, 24, 25], [20, 21, 29], [9, 40, 41]];
  B.add(18, [
    ['rect', '▭', 'Rectangles', 9, 'Area is length × width. Perimeter is twice (length + width).', '14 by 9', ['Area: 14 × 9 = 126', 'Perimeter: 2 × 23 = 46'],
      () => {
        const a = ri(8, 35), b = ri(4, a - 1);
        return ri(0, 1) ? Q(`A rectangle is ${a} cm by ${b} cm. What is its area in cm²?`, a * b, [`Length × width: ${a} × ${b} = ${f(a * b)}`])
          : Q(`A rectangle is ${a} cm by ${b} cm. What is its perimeter in cm?`, 2 * (a + b), [`${a} + ${b} = ${a + b}`, `2 × ${a + b} = ${2 * (a + b)}`]);
      }],
    ['tri', '△', 'Area of a triangle', 8, 'Halve whichever of base or height is even, then multiply.', 'Base 14, height 9', ['Half of 14 is 7', '7 × 9 = 63'],
      () => {
        const a = ri(4, 24) * 2, b = ri(5, 25), [x, y] = ri(0, 1) ? [a, b] : [b, a];
        return Q(`A triangle has base ${x} cm and height ${y} cm. What is its area in cm²?`, a * b / 2, [`Half of ${a} is ${a / 2}`, `${a / 2} × ${b} = ${a * b / 2}`]);
      }],
    ['pyth', '◺', 'Right-angled triangles', 12, 'Learn the sets 3-4-5, 5-12-13, 8-15-17 and 7-24-25. Bigger triangles are multiples of these.', 'Short sides 9 and 12', ['Divide both by 3: 3 and 4', 'The set is 3-4-5', '5 × 3 = 15'],
      () => {
        const s = pick(triples), k = ri(1, s[2] > 20 ? 3 : 6), [a, b, c] = s.map((x) => x * k), h = ri(0, 1);
        return Q(h ? `The short sides of a right-angled triangle are ${a} and ${b}. How long is the longest side?` : `A right-angled triangle has longest side ${c} and one side ${a}. How long is the other side?`, h ? c : b, [k > 1 ? `Divide both by ${k}: ${h ? `${s[0]} and ${s[1]}` : `${s[2]} and ${s[0]}`}` : `Look for a known set with ${h ? `${a} and ${b}` : `${c} and ${a}`}`, `The set is ${s.join('-')}`, `${h ? s[2] : s[1]} × ${k} = ${h ? c : b}`]);
      }],
    ['circ', '○', 'Circles', 12, 'Divide the radius by 7 first. Circumference is 2 × 22/7 × r. Area is 22/7 × r × r.', 'Radius 14', ['14 ÷ 7 = 2', 'Circumference: 2 × 22 × 2 = 88', 'Area: 22 × 2 × 14 = 616'],
      () => {
        const k = ri(1, 9), r = 7 * k;
        return ri(0, 1) ? Q(`A circle has radius ${r} cm. What is its area in cm²? Use π = 22/7.`, 22 * k * r, [`${r} ÷ 7 = ${k}`, `22 × ${k} × ${r} = ${f(22 * k * r)}`])
          : Q(`A circle has radius ${r} cm. What is its circumference in cm? Use π = 22/7.`, 44 * k, [`${r} ÷ 7 = ${k}`, `2 × 22 × ${k} = ${44 * k}`]);
      }],
    ['poly', '⬡', 'Angles of a regular polygon', 10, 'Divide 360 by the number of sides to get the outside angle. Take it from 180.', '8 sides', ['360 ÷ 8 = 45', '180 − 45 = 135'],
      () => {
        const n = pick([3, 4, 5, 6, 8, 9, 10, 12, 15, 18, 20, 24, 30, 36]);
        return Q(`A regular polygon has ${n} sides. How many degrees is each inside angle?`, 180 - 360 / n, [`Outside angle: 360 ÷ ${n} = ${360 / n}`, `180 − ${360 / n} = ${180 - 360 / n}`]);
      }],
    ['box', 'box', 'Boxes', 14, 'Volume is length × width × height. For the surface, add the three different faces and double.', '5 by 4 by 3', ['Volume: 5 × 4 × 3 = 60', 'Surface: 20 + 12 + 15 = 47, doubled is 94'],
      () => {
        const a = ri(5, 15), b = ri(3, 12), c = ri(2, 10);
        return ri(0, 1) ? Q(`A box is ${a} by ${b} by ${c} cm. What is its volume in cm³?`, a * b * c, [`${a} × ${b} = ${a * b}`, `${a * b} × ${c} = ${f(a * b * c)}`])
          : Q(`A box is ${a} by ${b} by ${c} cm. What is its total surface area in cm²?`, 2 * (a * b + b * c + a * c), [`Faces: ${a} × ${b} + ${b} × ${c} + ${a} × ${c} = ${a * b + b * c + a * c}`, `${a * b + b * c + a * c} × 2 = ${f(2 * (a * b + b * c + a * c))}`]);
      }],
    ['cyl', 'cyl', 'Volume of a cylinder', 15, 'Find the area of the circle, then multiply by the height. Cancel the 7 first.', 'Radius 7, height 10', ['22 × 1 × 7 = 154', '154 × 10 = 1,540'],
      () => {
        const k = ri(1, 3), r = 7 * k, h = ri(3, 20), A = 22 * k * r;
        return Q(`A cylinder has radius ${r} cm and height ${h} cm. What is its volume in cm³? Use π = 22/7.`, A * h, [`Circle: 22 × ${k} × ${r} = ${f(A)}`, `${f(A)} × ${h} = ${f(A * h)}`]);
      }],
  ]);

  /* ---------- Number reasoning ---------- */
  const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const mdays = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  const codes = 'CAT DOG SUN BUS PEN MAP BOX JAR FISH BIRD LION TREE MILK GOLD'.split(' ');
  const pos = (c) => c.charCodeAt(0) - 64;
  B.add(19, [
    ['series', '2,6,?', 'What comes next', 14, 'Write the gaps between the numbers. If the gaps grow evenly, carry on. If they jump fast, try multiplying.', '2, 6, 12, 20, ?', ['Gaps are 4, 6, 8', 'The next gap is 10', '20 + 10 = 30'],
      () => {
        const kind = ri(0, 2), a = ri(1, 12);
        if (kind === 0) {
          const d = ri(2, 9), g = ri(1, 5), s = [a]; for (let i = 0; i < 5; i++) s.push(s[i] + d + i * g);
          return Q(`${s.slice(0, 5).join(', ')}, ?`, s[5], [`Gaps are ${[0, 1, 2, 3].map((i) => d + i * g).join(', ')}`, `They grow by ${g}, so the next gap is ${d + 4 * g}`, `${s[4]} + ${d + 4 * g} = ${s[5]}`]);
        }
        const k = ri(2, 3), c = kind === 1 ? 0 : ri(1, 5), s = [a]; for (let i = 0; i < 4; i++) s.push(s[i] * k + c);
        return Q(`${s.slice(0, 4).join(', ')}, ?`, s[4], [`Each number is ${k} times the one before${c ? `, plus ${c}` : ''}`, `${s[3]} × ${k}${c ? ` + ${c}` : ''} = ${f(s[4])}`]);
      }],
    ['clock', '3:20', 'Angle between clock hands', 15, 'The hour hand is at 30 × hours + half the minutes. The minute hand is at 6 × minutes. Subtract, and if it is over 180 take it from 360.', '3:20', ['Hour hand: 90 + 10 = 100', 'Minute hand: 6 × 20 = 120', '120 − 100 = 20'],
      () => {
        const [h, m] = until(() => [ri(1, 12), ri(0, 11) * 5], ([x, y]) => 30 * (x % 12) + y / 2 !== 6 * y), H = 30 * (h % 12) + m / 2, M = 6 * m, d = Math.abs(H - M);
        const steps = [`Hour hand: 30 × ${h % 12} + ${m / 2} = ${H}`, `Minute hand: 6 × ${m} = ${M}`, `${Math.max(H, M)} − ${Math.min(H, M)} = ${d}`];
        if (d > 180) steps.push(`Over 180, so 360 − ${d} = ${360 - d}`);
        return Q(`Smaller angle between the clock hands at ${h}:${String(m).padStart(2, '0')}, in degrees`, Math.min(d, 360 - d), steps);
      }],
    ['days', 'date', 'Days between dates', 16, 'Add the days left in the first month, the full months between, and the date in the last month.', '10 March to 5 May', ['Left in March: 31 − 10 = 21', 'April: 30', '21 + 30 + 5 = 56'],
      () => {
        const i = ri(0, 8), j = i + ri(1, 3), a = ri(2, 27), b = ri(2, 28), mid = mdays.slice(i + 1, j), l = [mdays[i] - a, ...mid, b];
        return Q(`How many days from ${a} ${months[i]} to ${b} ${months[j]}, in a year that is not a leap year?`, sum(l), [`Left in ${months[i]}: ${mdays[i]} − ${a} = ${l[0]}`, ...mid.map((x, k) => `All of ${months[i + 1 + k]}: ${x}`), `${l.join(' + ')} = ${sum(l)}`]);
      }],
    ['code', 'A=1', 'Letter codes', 13, 'Remember E is 5, J is 10, O is 15, T is 20 and Y is 25. Count from the nearest one.', 'CAB', ['C is 3, A is 1, B is 2', '3 + 1 + 2 = 6'],
      () => {
        const w = pick(codes), l = [...w].map(pos);
        return Q(`A = 1, B = 2, up to Z = 26. What do the letters of ${w} add up to?`, sum(l), [[...w].map((c) => `${c} is ${pos(c)}`).join(', '), `${l.join(' + ')} = ${sum(l)}`]);
      }],
    ['walk', 'N→E', 'Directions', 16, 'Cancel opposite directions first. The two that are left are the short sides of a right-angled triangle.', '10 km north, 4 km east, 7 km south', ['North: 10 − 7 = 3', 'Sides 3 and 4 give 5', '5 km'],
      () => {
        const [x, y, z] = pick(triples.slice(0, 4)), k = ri(1, 3), s = ri(2, 9), [a, b] = ri(0, 1) ? [x * k, y * k] : [y * k, x * k];
        return Q(`Walk ${a + s} km north, ${b} km east, then ${s} km south. How many km from the start are you?`, z * k, [`North left over: ${a + s} − ${s} = ${a}`, `Short sides are ${a} and ${b}`, `That is ${k > 1 ? `${k} times ` : ''}the set ${x}-${y}-${z}, so ${z * k} km`]);
      }],
    ['med', 'med', 'Median and range', 9, 'Put the numbers in order. The median is the middle one. The range is the largest minus the smallest.', '7, 3, 9, 4, 8', ['In order: 3, 4, 7, 8, 9', 'The median is 7', 'Range: 9 − 3 = 6'],
      () => {
        const n = pick([5, 7]), l = until(() => Array.from({ length: n }, () => ri(3, 60)), (x) => new Set(x).size === n), o = [...l].sort((a, b) => a - b), m = o[(n - 1) / 2];
        return ri(0, 1) ? Q(`Median of ${l.join(', ')}`, m, [`In order: ${o.join(', ')}`, `The middle one is ${m}`]) : Q(`Range of ${l.join(', ')}`, o[n - 1] - o[0], [`Largest is ${o[n - 1]}, smallest is ${o[0]}`, `${o[n - 1]} − ${o[0]} = ${o[n - 1] - o[0]}`]);
      }],
    ['data', 'data', 'Read a data table', 18, 'Read the question before the table. Pick out only the numbers you need.', 'Sales: Asha 40, Ravi 60. Ravi’s share?', ['40 + 60 = 100', '60 ÷ 100 × 100 = 60%'],
      () => {
        const names = ['Asha', 'Ravi', 'Meera', 'John'], i = ri(0, 3), j = until(() => ri(0, 3), (x) => x !== i), kind = ri(0, 2);
        const rows = names.map((x) => [x, ri(4, 30) * 5, ri(4, 30) * 5]), done = (q, a, steps) => Q(q, a, steps, { table: { head: ['Units sold', 'May', 'June'], rows } });
        const [me, may, jun] = rows[i];
        if (kind === 0) { const l = rows.map((r) => r[1]); return done('How many units did they all sell in May?', sum(l), [`May: ${l.join(' + ')} = ${sum(l)}`]); }
        if (kind === 1) {
          const p = ri(2, 12) * 10; rows[i][1] = ri(1, 5) * 20; const m = rows[i][1]; rows[i][2] = m + m * p / 100;
          return done(`By what % did ${me}’s sales rise from May to June?`, p, [`Rise: ${rows[i][2]} − ${m} = ${m * p / 100}`, `${m * p / 100} ÷ ${m} × 100 = ${p}%`]);
        }
        const a = may + jun, b = rows[j][1] + rows[j][2];
        if (a <= b) rows[i][2] += b - a + 5;
        const A = rows[i][1] + rows[i][2];
        return done(`Over both months, how many more units did ${me} sell than ${rows[j][0]}?`, A - b, [`${me}: ${rows[i][1]} + ${rows[i][2]} = ${A}`, `${rows[j][0]}: ${rows[j][1]} + ${rows[j][2]} = ${b}`, `${A} − ${b} = ${A - b}`]);
      }],
  ]);
})(typeof module !== 'undefined' ? require('./topics.js') : Bank);
