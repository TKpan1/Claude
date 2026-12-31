/* 計算だけを行う関数。画面の部品には触らない。check/calc.test.js で公式の計算例と比べる。 */
const CALC = (() => {
  const R = typeof module !== 'undefined' ? require('./rates.js') : RATES;
  const band = (t, v) => t.find(r => v <= r[0]);
  /* 給与から引くときの端数: 50銭以下は切り捨て、50銭を超えたら切り上げ */
  const half = v => { const f = Math.floor(v + 1e-7), d = v - f; return d > .5 + 1e-7 ? f + 1 : f; };

  function salaryIncome(x) {
    if (x < 741000) return 0;
    if (x < 2191000) return x - 740000;
    if (x < 2193000) return 1451000;
    if (x < 2196000) return 1453000;
    if (x < 2200000) return 1456000;
    const a = Math.floor(x / 4000) * 4000;
    if (x < 3600000) return Math.round(a * .7) - 80000;
    if (x < 6600000) return Math.round(a * .8) - 440000;
    if (x < 8500000) return Math.floor(x * .9 + 1e-6) - 1100000;
    return x - 1950000;
  }
  const basicDeduction = i => band(R.incomeTax.basic, i)[1];
  const floorTo = (v, n) => Math.max(0, Math.floor(v / n) * n);
  function taxOn(k) {
    const r = R.incomeTax.table.find(r => k < r[0]);
    return Math.floor(k * r[1] - r[2] + 1e-6);
  }
  /* 年末調整と同じ順序。credit は住宅ローン控除など税額から引く額 */
  function yearTax(k, credit = 0) {
    return floorTo(Math.max(0, taxOn(k) - credit) * (1 + R.incomeTax.surtax) + 1e-6, 100);
  }
  function residentTax(income, social, deps = 0, spouse = false) {
    const T = R.residentTax, sp = spouse ? band(T.spouse, income)[1] : 0;
    const k = floorTo(income - social - band(T.basic, income)[1] - T.dependent * deps - sp, 1000);
    const gap = 50000 + 50000 * deps + (spouse ? band(T.spouseGap, income)[1] : 0);
    const adj = k <= 2000000 ? Math.min(gap, k) * .05 : Math.max(gap - (k - 2000000), 50000) * .05;
    if (k <= 0) return { taxable: 0, total: 0 };
    return { taxable: k, total: floorTo(k * T.rate - adj, 100) + T.perCapita };
  }

  const standard = m => R.health.grades.reduce((g, r) => m >= r[1] ? r[0] : g, 58000);
  const standardPension = m => Math.min(R.pension.max, Math.max(R.pension.min, standard(m)));
  const share = (base, pct) => base * Math.round(pct * 1000) / 1000 / 100 / 2;
  function social(m, pref, care) {
    const s = standard(m), h = R.health;
    return { standard: s, health: share(s, h.pref[pref] + (care ? h.care : 0)), support: share(s, h.support), pension: share(standardPension(m), R.pension.rate) };
  }
  function takeHome({ base, commute = 0, bonus = 0, times = 2, pref = '東京', care = false, deps = 0, spouse = false, first = false, special = false }) {
    const pay = base + commute, s = social(pay, pref, care), er = (special ? R.employment.special : R.employment.general) / 1000;
    const m = { health: half(s.health), support: half(s.support), pension: half(s.pension), employment: half(pay * er) };
    const mSocial = m.health + m.support + m.pension + m.employment;
    let left = R.health.bonusYearMax, bSocial = 0; const bs = Math.floor(bonus / 1000) * 1000;
    if (bonus > 0) for (let i = 0; i < times; i++) {
      const hb = Math.min(bs, left); left -= hb;
      bSocial += half(share(hb, R.health.pref[pref] + (care ? R.health.care : 0))) + half(share(hb, R.health.support))
        + half(share(Math.min(bs, R.pension.bonusMax), R.pension.rate)) + half(bonus * er);
    }
    const gross = base * 12 + bonus * times, taxCommute = Math.max(0, commute - 150000) * 12;
    const socialYear = mSocial * 12 + bSocial, income = salaryIncome(gross + taxCommute);
    const sp = spouse ? band(R.incomeTax.spouse, income)[1] : 0;
    const taxable = floorTo(income - socialYear - basicDeduction(income) - R.incomeTax.dependent * deps - sp, 1000);
    const tax = yearTax(taxable), res = residentTax(income, socialYear, deps, spouse).total;
    const resNow = first ? 0 : res;
    return { standard: s.standard, month: m, monthSocial: mSocial, gross, commuteYear: commute * 12, socialYear, income, taxable, tax, resident: res, residentNow: resNow,
      netYear: gross + commute * 12 - socialYear - tax - resNow,
      monthTax: Math.round(tax * (base * 12) / (gross || 1) / 12), monthResident: Math.round(resNow / 12) };
  }

  function overtime({ base, hours, over = 0, night = 0, holiday = 0 }) {
    const w = base / hours, a = Math.min(over, 60), b = Math.max(over - 60, 0);
    const p = { over: w * 1.25 * a, over60: w * 1.5 * b, night: w * .25 * night, holiday: w * 1.35 * holiday };
    return { hourly: w, ...p, total: Math.round(p.over + p.over60 + p.night + p.holiday) };
  }
  const monthHours = (days, h) => days * h / 12;

  function medicalCap(total, bandId, many = false) {
    const b = R.kougaku.bands.find(x => x.id === bandId), paid = Math.round(total * .3);
    const cap = many ? b.many : b.base + (b.over ? Math.max(0, total - b.over) * .01 : 0);
    const c = Math.round(cap);
    return { paid, cap: c, pay: Math.min(paid, c), back: Math.max(0, paid - c), band: b };
  }
  function sickPay(avg, days) {
    const d = Math.round(Math.round(avg / 30 / 10) * 10 * 2 / 3);
    return { daily: d, days: Math.max(0, days - 3), total: d * Math.max(0, days - 3) };
  }

  /* mode 'total' は手数料込みで毎月同じ額、'principal' は元本を毎月同じ額＋手数料 */
  function repay(balance, rate, pay, mode = 'total') {
    let b = balance, fee = 0, n = 0; const rows = [[0, b]];
    const first = Math.floor(b * rate / 12);
    if (pay <= 0 || (mode === 'total' && pay <= first)) return { never: true, first };
    while (b > 0 && n < 1200) {
      const f = Math.floor(b * rate / 12), p = Math.min(b, mode === 'total' ? pay - f : pay);
      b -= p; fee += f; n++; rows.push([n, b]);
    }
    return { months: n, fee, total: balance + fee, rows, first };
  }
  /* 金融庁のつみたてシミュレーターと同じ式。月の利率は (1+年率)^(1/12)−1、月末に積み立て */
  function saving(monthly, rate, years) {
    const i = Math.pow(1 + rate, 1 / 12) - 1, rows = [];
    for (let y = 0; y <= years; y++) {
      const n = y * 12, v = Math.abs(i) < 1e-12 ? monthly * n : monthly * (Math.pow(1 + i, n) - 1) / i;
      rows.push([y, monthly * n, v]);
    }
    const [, paid, value] = rows[rows.length - 1];
    return { paid, value, gain: value - paid, rows };
  }

  function moveIn(v) {
    const L = [['敷金', v.rent * v.shiki], ['礼金', v.rent * v.rei], ['仲介手数料（税込み）', v.rent * v.chukai], ['前払いの家賃・管理費', (v.rent + v.kanri) * v.mae],
      ['保証会社の費用', v.hosho], ['火災保険', v.hoken], ['鍵の交換など', v.kagi], ['引っ越し代', v.hikkoshi], ['家具・家電', v.kagu]].map(([k, x]) => [k, Math.round(x)]);
    return { lines: L, total: L.reduce((s, r) => s + r[1], 0), feeOver: v.chukai > 1.1 + 1e-9, feeConsent: v.chukai > .55 + 1e-9 };
  }
  function restore(area, price, years, life = 6) {
    const cost = area * price, r = Math.max(0, 1 - years / life);
    return { cost, ratio: r, share: r === 0 ? Math.min(1, cost) : Math.round(cost * r) };
  }

  const D = s => { const [y, m, d] = s.split('-').map(Number); return { y, m, d }; };
  const last = (y, m) => new Date(y, m, 0).getDate();
  const iso = (y, m, d) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  function addMonths(s, n) {
    const { y, m, d } = D(s), t = y * 12 + m - 1 + n, Y = Math.floor(t / 12), M = t % 12 + 1;
    return iso(Y, M, Math.min(d, last(Y, M)));
  }
  function addDays(s, n) {
    const { y, m, d } = D(s), t = new Date(y, m - 1, d + n);
    return iso(t.getFullYear(), t.getMonth() + 1, t.getDate());
  }
  function leave(start, week = 5) {
    const t = week >= 5 ? R.leave.full : R.leave.part[week];
    return t.map((n, i) => ({ date: addMonths(start, 6 + 12 * i), days: n, label: i ? `${i}年6か月` : '6か月' }));
  }
  const coolingOff = (received, days) => addDays(received, days - 1);
  function retireDeduction(years) {
    const n = Math.ceil(years - 1e-9);
    return n <= 20 ? Math.max(800000, 400000 * n) : 8000000 + 700000 * (n - 20);
  }

  return { half, salaryIncome, basicDeduction, taxOn, yearTax, residentTax, standard, standardPension, social, takeHome, overtime, monthHours, medicalCap, sickPay, repay, saving, moveIn, restore, addMonths, addDays, leave, coolingOff, retireDeduction };
})();
if (typeof module !== 'undefined') module.exports = CALC;
