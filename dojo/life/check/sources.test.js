/* 出典のURLが開けるかを確かめる。使い方: node check/sources.test.js（curl を使う） */
const S = require('../sources.js'), { execFile } = require('child_process');
const get = u => new Promise(r => execFile('curl', ['-sL', '-m', '40', '-A', 'Mozilla/5.0', '-o', '/dev/null', '-w', '%{http_code} %{url_effective}', u], (e, o) => r(o || String(e))));
(async () => {
  const all = Object.entries(S); let bad = 0;
  for (let i = 0; i < all.length; i += 8) await Promise.all(all.slice(i, i + 8).map(async ([k, v]) => { const o = await get(v[2]); if (!o.startsWith('200')) { bad++; console.log(k, o, v[2]); } }));
  console.log(`出典 ${all.length} 件 / 開けない ${bad} 件`);
})();
