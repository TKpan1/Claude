// 公式の公開問題のプログラムを実際に動かす。空欄のある問題は選択肢を1つずつ入れ、正解だけが期待どおりの結果になることを確かめる
const { run, show } = require('../site/pseudo.js'), KANA = 'アイウエオカキクケコ';
let n = 0, bad = 0;
const ng = m => { bad++; console.log('NG', m); };
const want = w => show(run('', w).value);
function test(src, [k, call, w], main) {
  if (k === 'end') { k = 'chk'; call = (main ? main + '; ' : '') + call; }
  const [c, mark, truth] = call.split(' @ '), r = run(src, c);
  if (k === 'loop') return [/終わりません/.test(r.error || ''), r.error || '終わった'];
  if (r.error) return [false, r.error];
  if (k === 'out') return [r.out === w.replace(/⏎/g, '\n'), r.out];
  if (k === 'first') return [r.out.split('\n')[0] === w, r.out];
  if (k === 'cnt') { const L = src.split('\n'), m = r.steps.filter(s => L[s.l]?.includes(mark) && (!truth || s.note.includes(truth))).length; return [m === +w, m]; }
  return [show(r.value, r.bits) === w || show(r.value, r.bits) === want(w), show(r.value, r.bits)];
}
for (const p of require('./past_checks.json')) {
  p.codes.forEach((src, i) => {
    const rs = p.chk.filter(c => c[0] !== 'bad').map(c => [c, ...test(src, c, p.call)]), ok = rs.every(r => r[1]); n += rs.length;
    if (i === p.r && !ok) for (const r of rs) if (!r[1]) ng(`${p.id} 正解なのに合わない: ${r[0].join(' ')} / 実際 ${r[2]}`);
    if (i !== p.r && ok) ng(`${p.id} ${KANA[i]}: 誤りの選択肢でも同じ結果になる`);
  });
  for (const [, c, w] of p.chk.filter(c => c[0] === 'bad')) { n++; const [ok, got] = test(p.codes[KANA.indexOf(c[0])], ['chk', c.slice(2), w], p.call); if (!ok) ng(`${p.id} 解説に書いた誤りの結果と違う: ${c} / 実際 ${got}`); }
  const r = run(p.codes[p.r], p.call); if (r.error || !r.steps.length) ng(`${p.id}: 画面で動かす呼出し ${r.error || '手順がない'}`);
}
console.log(`公式プログラムの検算 ${n}件、不一致 ${bad}件`);
process.exit(bad ? 1 : 0);
