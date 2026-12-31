const { run, show } = require('../site/pseudo.js'); const assert = require('assert');
const t = (src, call, want, out) => { const r = run(src, call); assert.strictEqual(r.error, undefined, r.error); if (want !== undefined) assert.deepStrictEqual(r.value, want); if (out != null) assert.strictEqual(r.out, out); };
t(`○整数型: f(整数型: n)\n if (n ≦ 1)\n return 1\n endif\n return n × f(n － 1)`, 'f(5)', 120);
t(`○整数型: s(整数型の配列: a, 整数型: x)\n整数型: lo ← 1, hi ← aの要素数, m\nwhile (lo ≦ hi)\n m ← (lo ＋ hi) ÷ 2 の商\n if (a[m] ＝ x)\n return m\n elseif (a[m] ＜ x)\n lo ← m ＋ 1\n else\n hi ← m － 1\n endif\nendwhile\nreturn －1`, 's({1,3,5,7,9}, 7)', 4);
t(`大域: 整数型: g ← 0\n○add(整数型: x)\n g ← g ＋ x\n○整数型: go()\n整数型: i\nfor (i を 10 から 1 まで 3 ずつ減らす)\n add(i)\nendfor\nreturn g`, 'go()', 22);
t(`整数型の二次元配列: a ← {{1,2},{3,4}}\n整数型: i ← 0\ndo\n i ← i ＋ 1\n a[2,1] を出力する\nwhile (i ＜ 2)`, '', undefined, '3\n3');
t(`整数型の配列: a ← {}\naの末尾 に 5 を追加する\naの末尾に 7 mod 4 を追加する`, 'a', [5, 3]);
t('', '2 ＋ 3 × 4 － 10 ÷ 5', 12); t('', 'not (1 ＝ 2) and 3 ≧ 3', true); t('', '(12 ∧ 10) ＋ (1 << 3)', 16); t('', '－7 mod 3 ＋ 7', 6); t('', '1 ＝ 1 and 2 ＞ 3 or true', true);
t('', '2 × 7 ÷ 3 の商', 4); t('', '{1,2,3}の要素数 － 1', 2);
for (const [s, c, re] of [['○f()\nwhile (true)\nendwhile', 'f()', /終わりません/], ['整数型の配列: a ← {1}\na[2] ← 1', '', /2行目：要素番号 2/], ['if (1 ＝ 1)\n整数型: x', '', /endif/], ['x ← 1', '', /宣言されていません/], ['○整数型: f(整数型: n)\nreturn f(n)', 'f(1)', /深く/]]) { const r = (() => { try { return run(s, c) } catch (e) { return { error: e.message } } })(); assert.match(r.error || '', re); }
console.log('pseudo ok');
