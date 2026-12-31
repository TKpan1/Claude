/* 公式ページの計算例と、計算欄の答えを比べる。使い方: node check/calc.test.js */
const C = require('../calc.js'), R = require('../rates.js');
let ok = 0, ng = 0;
const eq = (name, got, want, tol = 0) => { if (Math.abs(got - want) <= tol) ok++; else { ng++; console.log('違う:', name, '計算', got, '公式', want); } };
const same = (name, got, want) => { if (got === want) ok++; else { ng++; console.log('違う:', name, got, want); } };

eq('所得税 課税700万円', C.taxOn(7000000), 974000);
eq('復興特別所得税', Math.floor(C.taxOn(7000000) * .021), 20454);
eq('年末調整の設例 給与所得', C.salaryIncome(8970000), 7020000);
eq('年末調整の設例 基礎控除', C.basicDeduction(7020000), 620000);
eq('年末調整の設例 算出税額', C.taxOn(2146000), 117100);
eq('年末調整の設例 年税額', C.yearTax(2146000, 76500), 41400);
eq('給与所得 2,200,000', C.salaryIncome(2200000), 1460000);
eq('給与所得 2,384,000', C.salaryIncome(2384000), 1588800);
eq('給与所得 2,500,000', C.salaryIncome(2500000), 1670000);
eq('178万円ちょうどは所得税0', C.yearTax(Math.max(0, C.salaryIncome(1780000) - C.basicDeduction(1040000))), 0);

const tokyo = { 200000: [9850, 11470, 230, 18300], 220000: [10835, 12617, 253, 20130], 240000: [11820, 13764, 276, 21960], 300000: [14775, 17205, 345, 27450], 410000: [20192.5, 23513.5, 471.5, 37515], 650000: [32012.5, 37277.5, 747.5, 59475] };
for (const [m, w] of Object.entries(tokyo)) {
  const a = C.social(+m, '東京', false), b = C.social(+m, '東京', true);
  eq('健保 ' + m, a.health, w[0], .001); eq('健保+介護 ' + m, b.health, w[1], .001); eq('支援金 ' + m, a.support, w[2], .001); eq('厚年 ' + m, a.pension, w[3], .001);
}
for (const [g, low] of R.health.grades) { eq('等級の下限 ' + g, C.standard(low), g); }
eq('50銭は切り捨て', C.half(20192.5), 20192); eq('51銭は切り上げ', C.half(20192.51), 20193);

eq('残業 1,000円→1,250円', C.overtime({ base: 160000, hours: 160, over: 1 }).total, 1250);
eq('月給の時給換算 1,080円', 180000 / C.monthHours(250, 8), 1080);
eq('高額療養費 100万円', C.medicalCap(1000000, 'u').cap, 92940);
eq('傷病手当金 平均17万円', C.sickPay(170000, 10).daily, 3780);
eq('クロス 20㎡ 4年', C.restore(20, 1200, 4).share, 8000);
eq('クロス 40㎡ 4年', C.restore(40, 1200, 4).share, 16000);
eq('クロス 15㎡ 4年', C.restore(15, 1200, 4).share, 6000);
eq('クロス 6年は1円', C.restore(20, 1200, 6).share, 1);
eq('つみたて 3万・3%・20年', Math.round(C.saving(30000, .03, 20).value / 1e4), 981);
eq('つみたて 5万・5%・20年', Math.round(C.saving(50000, .05, 20).value / 1e4), 2029);
eq('つみたて 1万・4%・30年', Math.round(C.saving(10000, .04, 30).value / 1e4), 685);
eq('仲介手数料 4万円', C.moveIn({ rent: 40000, kanri: 0, shiki: 0, rei: 0, chukai: 1.1, mae: 0, hosho: 0, hoken: 0, kagi: 0, hikkoshi: 0, kagu: 0 }).total, 44000);
eq('退職所得控除 10年2か月', C.retireDeduction(10 + 2 / 12), 4400000);
eq('退職所得控除 30年', C.retireDeduction(30), 15000000);
same('有休 4/1入社の1回目', C.leave('2026-04-01')[0].date, '2026-10-01');
same('有休 8/31入社の1回目', C.leave('2026-08-31')[0].date, '2027-02-28');
same('有休 週3日の6.5年', String(C.leave('2026-04-01', 3)[6].days), '11');
same('8日の数え方', C.coolingOff('2026-12-28', 8), '2027-01-04');

const r = C.repay(100000, .15, 5000); let b = 100000, f = 0, n = 0; while (b > 0) { const i = Math.floor(b * .0125); f += i; b -= Math.min(b, 5000 - i); n++; }
eq('リボの検算 回数', r.months, n); eq('リボの検算 手数料', r.fee, f);
same('払っても終わらない', String(!!C.repay(500000, .15, 6000).never), 'true');

const t = C.takeHome({ base: 220000, commute: 10000, bonus: 0, pref: '東京', first: true });
eq('手取りの足し算', t.netYear, t.gross + t.commuteYear - t.socialYear - t.tax);
console.log(`一致 ${ok} / 不一致 ${ng}`); console.log(t);
process.exit(ng ? 1 : 0);
