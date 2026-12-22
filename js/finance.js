/* The Finance track, for after Calculate and Aptitude. */
(function (B) {
  const { ri, pick, until, Q, f } = B.tools;
  // A whole-number percentage of a base that divides cleanly.
  const pct = (lo, hi, base) => { const p = ri(lo, hi), b = base * ri(2, 18); return [p, b, p * b / 100]; };

  B.add(21, [
    ['gm', 'GM', 'Gross margin', 12, 'Gross profit is sales minus the cost of goods. Divide by sales.', 'Sales 500, cost of goods 300', ['500 − 300 = 200', '200 ÷ 500 × 100 = 40%'],
      () => { const [p, s, g] = pct(12, 70, 100); return Q(`Sales are ${f(s)} and cost of goods is ${f(s - g)}. What is the gross margin %?`, p, [`Gross profit: ${f(s)} − ${f(s - g)} = ${f(g)}`, `${f(g)} ÷ ${f(s)} × 100 = ${p}%`]); }],
    ['ebit', 'EBIT', 'Operating profit (EBIT)', 14, 'Take every running cost from sales, including depreciation. Leave out interest and tax. Group the costs first.', 'Sales 500, goods 280, other costs 90, depreciation 30', ['280 + 90 + 30 = 400', '500 − 400 = 100'],
      () => { const c = ri(20, 60) * 10, o = ri(5, 20) * 10, d = ri(2, 9) * 5, e = ri(4, 30) * 5, t = c + o + d; return Q(`Sales ${f(t + e)}, cost of goods ${c}, operating costs ${o}, depreciation ${d}. What is EBIT?`, e, [`Costs: ${c} + ${o} + ${d} = ${f(t)}`, `${f(t + e)} − ${f(t)} = ${e}`]); }],
    ['ebitda', '+D&amp;A', 'EBITDA', 14, 'Start at net profit and add back tax, interest, depreciation and amortisation.', 'Net profit 60, tax 20, interest 15, depreciation 20, amortisation 5', ['60 + 20 + 15 = 95, which is EBIT', '95 + 20 + 5 = 120'],
      () => { const [n, t, i, d, a] = [ri(8, 60) * 5, ri(2, 20) * 5, ri(2, 12) * 5, ri(2, 15) * 5, ri(1, 6) * 5], e = n + t + i; return Q(`Net profit ${n}, tax ${t}, interest ${i}, depreciation ${d}, amortisation ${a}. What is EBITDA?`, e + d + a, [`EBIT: ${n} + ${t} + ${i} = ${e}`, `Add back the rest: ${e} + ${d} + ${a} = ${e + d + a}`]); }],
    ['ebm', 'EB%', 'EBITDA margin', 13, 'Add depreciation and amortisation to EBIT, then divide by sales.', 'EBIT 70, D&A 20, sales 450', ['70 + 20 = 90', '90 ÷ 450 × 100 = 20%'],
      () => { const [p, s, e] = pct(10, 45, 100), d = ri(1, Math.floor(e / 3)); return Q(`EBIT is ${e - d}, depreciation and amortisation ${d}, sales ${f(s)}. What is the EBITDA margin %?`, p, [`EBITDA: ${e - d} + ${d} = ${e}`, `${e} ÷ ${f(s)} × 100 = ${p}%`]); }],
    ['nm', 'NM', 'Net profit margin', 16, 'Take tax off the profit first. Then divide what is left by sales.', 'Profit before tax 200, tax 25%, sales 1,000', ['25% of 200 is 50', '200 − 50 = 150', '150 ÷ 1,000 × 100 = 15%'],
      () => { const t = pick([20, 25, 30, 40]), k = ri(2, 9), s = ri(4, 30) * 100, b = k * 5 * s / 100, x = b * t / 100, n = b - x; return Q(`Profit before tax is ${f(b)}, the tax rate is ${t}% and sales are ${f(s)}. What is the net margin %?`, n / s * 100, [`Tax: ${t}% of ${f(b)} is ${f(x)}`, `Net profit: ${f(b)} − ${f(x)} = ${f(n)}`, `${f(n)} ÷ ${f(s)} × 100 = ${f(n / s * 100)}%`]); }],
    ['eps', 'EPS', 'Earnings per share', 12, 'Take preference dividends off net profit, then divide by the number of ordinary shares.', 'Net profit 480, preference dividend 30, 90 shares', ['480 − 30 = 450', '450 ÷ 90 = 5'],
      () => { const e = ri(3, 25), s = ri(4, 30) * 5, d = ri(2, 12) * 5; return Q(`Net profit ${f(e * s + d)}, preference dividend ${d}, ${s} ordinary shares. What is EPS?`, e, [`For ordinary shares: ${f(e * s + d)} − ${d} = ${f(e * s)}`, `${f(e * s)} ÷ ${s} = ${e}`]); }],
    ['bep', 'BEP', 'Break-even point', 13, 'Each unit pays price minus variable cost towards the fixed costs. Divide the fixed costs by that.', 'Fixed 12,000, price 50, variable 30', ['50 − 30 = 20', '12,000 ÷ 20 = 600 units'],
      () => { const m = ri(4, 30), v = ri(10, 60), n = ri(4, 40) * 25; return Q(`Fixed costs are ${f(m * n)}. A unit sells for ${m + v} and costs ${v} to make. How many units to break even?`, n, [`Each unit gives ${m + v} − ${v} = ${m}`, `${f(m * n)} ÷ ${m} = ${f(n)} units`]); }],
  ]);

  B.add(22, [
    ['roe', 'ROE', 'Return on equity', 10, 'Net profit over shareholders’ equity. Find 10% of equity and see how many fit.', 'Net profit 60, equity 400', ['60 ÷ 400 × 100 = 15%'],
      () => { const [p, e, n] = pct(6, 40, 100); return Q(`Net profit is ${n} and equity is ${f(e)}. What is ROE in %?`, p, [`1% of equity is ${e / 100}`, `${n} ÷ ${e / 100} = ${p}%`]); }],
    ['roa', 'ROA', 'Return on assets', 12, 'Assets are debt plus equity here. Divide net profit by all the assets.', 'Net profit 45, liabilities 500, equity 400', ['500 + 400 = 900', '45 ÷ 900 × 100 = 5%'],
      () => { const [p, a, n] = pct(3, 25, 100), l = ri(1, a / 50 - 1) * 50; return Q(`Net profit ${n}, liabilities ${f(l)}, equity ${f(a - l)}. What is return on assets in %?`, p, [`Assets: ${f(l)} + ${f(a - l)} = ${f(a)}`, `${n} ÷ ${f(a)} × 100 = ${p}%`]); }],
    ['roce', 'ROCE', 'Return on capital employed', 14, 'Capital employed is total assets minus current liabilities. Divide EBIT by it.', 'EBIT 90, assets 800, current liabilities 200', ['800 − 200 = 600', '90 ÷ 600 × 100 = 15%'],
      () => { const [p, c, e] = pct(6, 35, 100), l = ri(2, 12) * 25; return Q(`EBIT ${e}, total assets ${f(c + l)}, current liabilities ${l}. What is ROCE in %?`, p, [`Capital employed: ${f(c + l)} − ${l} = ${f(c)}`, `${e} ÷ ${f(c)} × 100 = ${p}%`]); }],
    ['de', 'D/E', 'Debt to equity', 11, 'Add long and short borrowings, then divide by equity.', 'Loans 250 and 50, equity 200', ['250 + 50 = 300', '300 ÷ 200 = 1.5'],
      () => { const e = ri(2, 18) * 50, d = e * ri(2, 25) / 10, s = 5 * ri(1, Math.floor(d / 10)); return Q(`Long-term debt ${f(d - s)}, short-term debt ${s}, equity ${e}. What is the debt to equity ratio?`, d / e, [`Debt: ${f(d - s)} + ${s} = ${f(d)}`, `${f(d)} ÷ ${e} = ${f(d / e)}`]); }],
    ['quick', 'quick', 'Quick ratio', 12, 'Take stock out of current assets, then divide by current liabilities. Leave stock in and you get the current ratio.', 'Current assets 300, stock 120, current liabilities 150', ['300 − 120 = 180', '180 ÷ 150 = 1.2'],
      () => { const l = ri(2, 16) * 50, q = l * ri(5, 24) / 10, s = ri(4, 40) * 5; return Q(`Current assets ${f(q + s)}, stock ${s}, current liabilities ${l}. What is the quick ratio?`, q / l, [`Without stock: ${f(q + s)} − ${s} = ${f(q)}`, `${f(q)} ÷ ${l} = ${f(q / l)}`]); }],
    ['cover', 'cover', 'Interest cover', 12, 'Work out the interest from the debt and the rate. Divide EBIT by it.', 'EBIT 160, debt 400 at 10%', ['10% of 400 is 40', '160 ÷ 40 = 4 times'],
      () => { const r = pick([5, 8, 10, 12]), d = ri(2, 15) * 100, i = r * d / 100, k = ri(2, 12); return Q(`EBIT is ${f(k * i)}. Debt is ${f(d)} at ${r}% interest. How many times is interest covered?`, k, [`Interest: ${r}% of ${f(d)} is ${i}`, `${f(k * i)} ÷ ${i} = ${k}`]); }],
    ['dupont', '3×', 'ROE in three parts', 12, 'ROE is net margin × asset turnover × equity multiplier. Multiply the easy pair first.', 'Margin 8%, turnover 1.5, multiplier 2', ['1.5 × 2 = 3', '8 × 3 = 24%'],
      () => { const m = ri(3, 15), t = pick([0.5, 0.8, 1.2, 1.5, 2, 2.5]), l = pick([1.5, 2, 2.5, 3]); return Q(`Net margin ${m}%, asset turnover ${t}, equity multiplier ${l}. What is ROE in %?`, m * t * l, [`${t} × ${l} = ${f(t * l)}`, `${m} × ${f(t * l)} = ${f(m * t * l)}%`]); }],
  ]);

  B.add(23, [
    ['pe', 'P/E', 'Price to earnings', 12, 'Find earnings per share, then divide the price by it.', 'Price 90, net profit 300, 50 shares', ['300 ÷ 50 = 6', '90 ÷ 6 = 15'],
      () => { const e = ri(3, 16), s = ri(4, 30) * 5, k = ri(6, 30); return Q(`Share price ${e * k}, net profit ${f(e * s)}, ${s} shares. What is the P/E ratio?`, k, [`EPS: ${f(e * s)} ÷ ${s} = ${e}`, `${e * k} ÷ ${e} = ${k}`]); }],
    ['ev', 'EV', 'Enterprise value', 14, 'Market value of the shares, plus debt, minus cash.', '50 shares at 20, debt 300, cash 100', ['50 × 20 = 1,000', '1,000 + 300 − 100 = 1,200'],
      () => { const s = ri(3, 20) * 10, p = ri(5, 40), d = ri(2, 20) * 50, c = ri(1, 9) * 20, m = s * p; return Q(`${s} shares at ${p} each, debt ${f(d)}, cash ${c}. What is enterprise value?`, m + d - c, [`Market value: ${s} × ${p} = ${f(m)}`, `${f(m)} + ${f(d)} − ${c} = ${f(m + d - c)}`]); }],
    ['evx', 'EV/E', 'EV to EBITDA', 14, 'Build enterprise value first, then divide by EBITDA.', 'Market value 900, debt 400, cash 100, EBITDA 150', ['900 + 400 − 100 = 1,200', '1,200 ÷ 150 = 8'],
      () => { const e = ri(4, 30) * 10, k = ri(5, 16), d = ri(2, 9) * 20, c = ri(1, 9) * 10, m = e * k - d + c; return Q(`Market value ${f(m)}, debt ${d}, cash ${c}, EBITDA ${e}. What is EV ÷ EBITDA?`, k, [`EV: ${f(m)} + ${d} − ${c} = ${f(e * k)}`, `${f(e * k)} ÷ ${e} = ${k}`]); }],
    ['val', '×EB', 'Value a company with a multiple', 17, 'EBITDA × multiple gives enterprise value. Take off debt and add cash to get what the shares are worth.', 'EBITDA 80, multiple 9, debt 200, cash 50', ['80 × 9 = 720', '720 − 200 + 50 = 570'],
      () => { const e = ri(4, 30) * 10, k = ri(5, 14), d = ri(1, 9) * 20, c = ri(1, 9) * 10; return Q(`EBITDA is ${e} and similar firms sell for ${k} times EBITDA. Debt is ${d}, cash ${c}. What are the shares worth in total?`, e * k - d + c, [`Enterprise value: ${e} × ${k} = ${f(e * k)}`, `${f(e * k)} − ${d} + ${c} = ${f(e * k - d + c)}`]); }],
    ['yield', 'yield', 'Dividend yield', 13, 'Dividend per share is EPS × payout. Divide by the share price.', 'EPS 10, payout 40%, price 80', ['40% of 10 is 4', '4 ÷ 80 × 100 = 5%'],
      () => { const [y, e, o] = until(() => [ri(1, 9), ri(2, 40), ri(2, 9) * 10], ([a, b, c]) => b * c / a % 5 === 0 && b * c / a >= 20), P = e * o / y; return Q(`EPS is ${e}, the payout is ${o}% and the share price is ${P}. What is the dividend yield %?`, y, [`Dividend: ${o}% of ${e} is ${f(e * o / 100)}`, `${f(e * o / 100)} ÷ ${P} × 100 = ${y}%`]); }],
    ['pv', 'PV', 'Present value', 16, 'Divide by (1 + rate) once for each year.', '1,210 in 2 years at 10%', ['1,210 ÷ 1.1 = 1,100', '1,100 ÷ 1.1 = 1,000'],
      () => { const r = pick([10, 20, 25]), P = ri(2, 24) * 400, a = P * (100 + r) / 100, b = a * (100 + r) / 100, m = (100 + r) / 100; return Q(`You will get ${f(b)} in 2 years. What is it worth today at ${r}% a year?`, P, [`Back one year: ${f(b)} ÷ ${m} = ${f(a)}`, `Back two years: ${f(a)} ÷ ${m} = ${f(P)}`]); }],
    ['perp', 'DCF', 'Growing cash flow for ever', 14, 'Value is next year’s cash flow divided by (discount rate − growth rate).', 'Cash flow 50, growth 3%, rate 8%', ['8 − 3 = 5%', '50 ÷ 5 × 100 = 1,000'],
      () => { const g = ri(1, 6), k = pick([4, 5, 8, 10]), c = ri(3, 40) * 2 * k / (k % 2 ? 1 : 2); return Q(`Next year’s cash flow is ${c}, growing ${g}% a year for ever. The discount rate is ${g + k}%. What is it worth today?`, c / k * 100, [`Rate minus growth: ${g + k} − ${g} = ${k}, so ${k}%`, `${c} ÷ ${k} × 100 = ${f(c / k * 100)}`]); }],
  ]);
})(typeof module !== 'undefined' ? require('./topics.js') : Bank);
