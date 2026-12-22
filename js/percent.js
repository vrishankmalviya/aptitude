/* More percentage topics for the Calculate track. */
(function (B) {
  const { ri, pick, until, gcd, Q, f } = B.tools;

  B.add(5, [
    ['pany', '17%', 'Any percentage of a number', 12, 'Find 10% and 1%. Build the tens part and the units part, then add.', '23% of 300', ['10% is 30, so 20% is 60', '1% is 3, so 3% is 9', '60 + 9 = 69'],
      () => {
        const p = until(() => ri(11, 98), (x) => x % 5), n = ri(3, 18) * 50, u = p % 10, t = p - u;
        return Q(`${p}% of ${n}`, p * n / 100, [`10% is ${n / 10}, so ${t}% is ${t * n / 100}`, `1% is ${n / 100}, so ${u}% is ${u * n / 100}`, `${t * n / 100} + ${u * n / 100} = ${p * n / 100}`]);
      }],
    ['pof', 'x/y%', 'One number as a % of another', 10, 'Find 10% of the second number. See how many of those fit in the first number, then multiply by 10.', '42 as a % of 120', ['10% of 120 is 12', '42 ÷ 12 = 3.5', '3.5 × 10 = 35%'],
      () => {
        const p = ri(1, 19) * 5, b = until(() => ri(2, 30) * 20, (x) => x !== 100), a = p * b / 100, t = b / 10;
        return Q(`${a} is what % of ${b}?`, p, [`10% of ${b} is ${t}`, `${a} ÷ ${t} = ${p / 10}`, `${p / 10} × 10 = ${p}%`]);
      }],
    ['fpc', 'a/b%', 'Turn a fraction into a %', 7, 'Divide 100 by the bottom, then multiply by the top.', '7/20', ['100 ÷ 20 = 5', '5 × 7 = 35%'],
      () => {
        const b = pick([4, 5, 8, 10, 16, 20, 25, 40, 50]), a = until(() => ri(1, b - 1), (x) => gcd(x, b) === 1);
        return Q(`Write ${a}/${b} as a %`, 100 * a / b, [`100 ÷ ${b} = ${100 / b}`, `${100 / b} × ${a} = ${100 * a / b}%`]);
      }],
    ['pupd', 'n±%', 'Raise or cut by a percentage', 10, 'Find the percentage first, then add it on or take it off.', 'Raise 240 by 15%', ['10% is 24 and 5% is 12, so 15% is 36', '240 + 36 = 276'],
      () => {
        const p = ri(1, 9) * 5, n = until(() => ri(4, 45) * 20, (x) => x !== 100), x = p * n / 100, up = ri(0, 1);
        return Q(`${up ? 'Raise' : 'Cut'} ${n} by ${p}%`, up ? n + x : n - x, [`10% of ${n} is ${n / 10}, so ${p}% is ${x}`, `${n} ${up ? '+' : '−'} ${x} = ${f(up ? n + x : n - x)}`]);
      }],
  ]);

  B.add(6, [
    ['pchg', 'Δ%', 'Find the percentage change', 10, 'Find the change. Divide it by the old value, never the new one. Multiply by 100.', '80 becomes 92', ['92 − 80 = 12', '12 ÷ 80 × 100 = 15%'],
      () => {
        const p = ri(1, 16) * 5, a = ri(2, 30) * 20, up = ri(0, 1), d = p * a / 100, b = up ? a + d : a - d;
        return Q(`${a} becomes ${b}. What is the % ${up ? 'rise' : 'fall'}?`, p, [up ? `Change: ${b} − ${a} = ${d}` : `Change: ${a} − ${b} = ${d}`, `Divide by the old value: ${d} ÷ ${a} × 100 = ${p}%`]);
      }],
    'succ',
    ['updown', '↑↓%', 'A rise, then a fall', 12, 'Start from 100. Add the first percentage. The second percentage is taken from the new value, not from 100.', '100 rises 20%, then falls 10%', ['100 + 20 = 120', '10% of 120 = 12', '120 − 12 = 108'],
      () => {
        const a = ri(1, 12) * 5, b = ri(1, 8) * 5, m = 100 + a, x = b * m / 100;
        return Q(`100 rises ${a}%, then falls ${b}%. What is it now?`, m - x, [`After the rise: 100 + ${a} = ${m}`, `${b}% of ${m} is ${x}`, `${m} − ${x} = ${f(m - x)}`]);
      }],
    ['prev', '←%', 'Find the value before the change', 12, 'The old value is 100%. See what % the new value is, find 1%, then multiply by 100.', '276 after a 15% rise', ['276 is 115% of the old value', '276 ÷ 115 = 2.4', '2.4 × 100 = 240'],
      () => {
        const p = until(() => ri(1, 10) * 5, (x) => x), a = until(() => ri(2, 30) * 20, (x) => x !== 100), up = ri(0, 1), w = up ? 100 + p : 100 - p, b = a * w / 100;
        return Q(`After a ${p}% ${up ? 'rise' : 'fall'} the price is ${b}. What was it before?`, a, [`${b} is ${w}% of the old price`, `1% is ${b} ÷ ${w} = ${a / 100}`, `100% is ${a / 100} × 100 = ${f(a)}`]);
      }],
    ['pmore', 'A>B', 'More than and less than', 12, 'Let the number after “than” be 100. Work out the other one. Then compare the other way round, dividing by the new number.', 'A is 25% more than B', ['B = 100, A = 125', 'B is less by 25', '25 ÷ 125 × 100 = 20%'],
      () => {
        const up = ri(0, 1), p = pick(up ? [25, 60, 100, 150, 300, 400, 900] : [20, 37.5, 50, 60, 75, 80, 90]), a = up ? 100 + p : 100 - p;
        return Q(`A is ${p}% ${up ? 'more' : 'less'} than B. B is what % ${up ? 'less' : 'more'} than A?`, 100 * p / a, [`Let B be 100, so A is ${a}`, `The gap is ${p}, compared with A this time`, `${p} ÷ ${a} × 100 = ${f(100 * p / a)}%`]);
      }],
    ['ppass', 'pass', 'Pass marks', 15, 'Add the marks scored and the marks short. That total is the pass mark, so find 1% and multiply by 100.', 'Pass is 40%. Scored 130, failed by 30', ['130 + 30 = 160', '160 ÷ 40 = 4', '4 × 100 = 400'],
      () => {
        const p = pick([30, 35, 40, 45, 50, 60]), T = ri(4, 18) * 50, m = p * T / 100, s = ri(5, Math.floor(m / 3));
        if (m % 1) return B.topics.find((t) => t.id === 'ppass').make();
        return Q(`The pass mark is ${p}%. Someone scores ${m - s} and fails by ${s}. What is the full mark?`, T, [`Pass mark: ${m - s} + ${s} = ${m}`, `1% is ${m} ÷ ${p} = ${T / 100}`, `Full mark: ${T / 100} × 100 = ${T}`]);
      }],
    ['ppart', '100−', 'Find the whole from the rest', 12, 'Take the given % from 100 to get the % that matches the number. Find 1%, then multiply by 100.', '35% are girls, 78 are boys', ['100 − 35 = 65, so 65% is 78', '78 ÷ 65 = 1.2', '1.2 × 100 = 120'],
      () => {
        const p = until(() => ri(2, 17) * 5, (x) => x !== 50), T = ri(2, 30) * 20, r = 100 - p, b = r * T / 100;
        return Q(`${p}% of a school are girls. There are ${b} boys. How many children are there?`, T, [`Boys are 100 − ${p} = ${r}%`, `1% is ${b} ÷ ${r} = ${T / 100}`, `100% is ${T / 100} × 100 = ${T}`]);
      }],
  ]);
})(typeof module !== 'undefined' ? require('./topics.js') : Bank);
