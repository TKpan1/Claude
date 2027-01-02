// 問題文と解説にある擬似言語を実際に動かし、書いてある答えと一致するかを確かめる
const fs = require('fs'), path = require('path');
const { run, show } = require('../site/pseudo.js');
const load = f => JSON.parse(fs.readFileSync(path.join(__dirname, f), 'utf8'));
const qs = Object.fromEntries(load('../site/questions.json').map(q => [q.id, q])), chs = load('../site/chapters.json');
let bad = 0, n = 0;
const ng = m => { bad++; console.log('NG', m); };
const codeOf = t => t.match(/```pseudo[^\n]*\n([\s\S]*?)\n```/)?.[1];
const fillIn = (src, choice) => src.replace(/^( *)【 a 】$/m, (_, sp) => choice.split('；').map(c => sp + c.replace(/`/g, '')).join('\n')).replace('【 a 】', () => choice.replace(/`/g, ''));
const value = w => show(run('', w).value);
for (const c of load('checks.json')) {
  const q = qs[c.q], src = codeOf(q.q); n++;
  if (c.k === 'fill') {
    c.want = value(c.want);
    q.ch.forEach(([t], i) => { const r = run(fillIn(src, t), c.call), ok = !r.error && show(r.value) === c.want; (q._r ||= {})[i] = (q._r[i] ?? true) && ok; });
  } else if (c.k === 'chk') { const r = run(src, c.call); if (r.error || show(r.value) !== value(c.want)) ng(`${c.q}: ${r.error || show(r.value)}`); if (q.ans && !q.ans.includes(c.want)) ng(`${c.q}: 解答欄と違う`); if (q.ch && value(q.ch[0][0]) !== value(c.want)) ng(`${c.q}: 正解の選択肢と違う`); }
  else if (c.k === 'val') { const r = run(src, c.call); if (r.error || show(r.value) !== value(c.want)) ng(`${c.q}: ${c.call} は ${r.error || show(r.value)}`); }
  else if (c.k === 'out') { const r = run(src, c.call), o = r.out.split('\n').join(' '); if (r.error || o !== c.want) ng(`${c.q}: 出力 ${o} ${r.error || ''}`); if (q.ch && q.ch[0][0].split('、').join(' ') !== c.want) ng(`${c.q}: 正解の選択肢と違う`); }
  else if (c.k === 'cnt') { const [call, part] = c.call.split(' | '), r = run(src, call), L = src.split('\n'), k = r.steps.filter(s => L[s.l].includes(part)).length; if (r.error || String(k) !== c.want || !q.ans.includes(c.want)) ng(`${c.q}: 回数 ${k} ${r.error || ''}`); }
}
for (const q of Object.values(qs)) if (q._r) q.ch.forEach(([t], i) => { if (q._r[i] !== (i === 0)) ng(`${q.id}: 選択肢「${t}」の正誤が想定と違う`); });
// 「1行ずつ動かす」が付くコードは、すべてエラーなく終わること
for (const [id, t] of [...chs.flatMap(c => c.secs.map(s => [c.id + ' ' + s.h, s.b])), ...Object.values(qs).map(q => [q.id, q.q])])
  for (const m of t.matchAll(/```pseudo run=([^\n]*)\n([\s\S]*?)\n```/g)) { n++; const r = run(m[2], m[1]); if (r.error || !r.steps.length) ng(`${id}: ${r.error}`); }
console.log(`擬似言語の検算 ${n}件、不一致 ${bad}件`);
process.exit(bad ? 1 : 0);
