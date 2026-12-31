// ページを実際に開いて操作し、エラー・横はみ出し・保存を確かめる。使い方: node check/page.js <solve|exam|lab|local|look> <画像の保存先>
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert');
const [, , part = 'solve', out = '/tmp'] = process.argv, root = path.join(__dirname, '../site'), TYPE = { html: 'text/html;charset=utf-8', js: 'text/javascript;charset=utf-8', css: 'text/css;charset=utf-8', json: 'application/json', png: 'image/png' };
const srv = http.createServer((q, r) => { const f = path.join(root, q.url === '/' ? 'index.html' : q.url.split('?')[0]); if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': TYPE[f.split('.').pop()] }); r.end(fs.readFileSync(f)); }).listen(0);
const QS = JSON.parse(fs.readFileSync(root + '/questions.json')), CH = JSON.parse(fs.readFileSync(root + '/chapters.json'));
// 公開先の保存機能のまね。中身は __db に残る
const fakeDb = () => { const db = window.__db = JSON.parse(sessionStorage.db || '{}'), L = []; const snap = () => ({ metadata: { fromCache: false }, docs: Object.entries(db).map(([id, v]) => ({ id, data: () => v })) }); const fire = () => { sessionStorage.db = JSON.stringify(db); L.forEach(f => f(snap())); };
  window.claude = { use: async n => n === 'user' ? { id: async () => 'u1' } : { collection: p => { window.__col = p; return { doc: id => ({ set: async v => { await new Promise(r => setTimeout(r, 20)); db[id] = v; fire(); }, delete: async () => { delete db[id]; fire(); } }), onSnapshot: f => { L.push(f); setTimeout(() => f(snap()), 50); } }; } } }; };
(async () => {
  const url = `http://localhost:${srv.address().port}/`, b = await chromium.launch(), bad = [];
  const page = async (o, db) => { const c = await b.newContext(o); await c.route(/fonts\.g/, r => r.abort()); const p = await c.newPage(); p.setDefaultTimeout(8000); p.on('pageerror', e => bad.push('エラー ' + e.message)); p.on('console', m => m.type() === 'error' && !/ERR_FAILED/.test(m.text()) && bad.push('console ' + m.text())); if (db) await p.addInitScript(fakeDb); await p.goto(url); await p.waitForSelector('.map'); return p; };
  const over = async (p, n) => { const w = await p.evaluate(() => [document.documentElement.scrollWidth, innerWidth]); if (w[0] > w[1]) bad.push(`${n}: 横に${w[0] - w[1]}pxはみ出す`); };
  if (['solve', 'exam', 'lab', 'local'].includes(part)) {
    const p = await page({ viewport: { width: 1280, height: 850 } }, true);
    const pickRight = async ok => { const t = await p.textContent('.qhead'); const run = await p.evaluate(() => window.__db.run); const id = run.ids.concat(run.again)[run.i], q = QS.find(x => x.id === id); await p.waitForTimeout(30);
      if (q.ch) await p.click(`.ch[data-k="${ok ? q.r ?? 0 : (q.r ?? 0) ? 0 : 1}"]`); else await p.fill('#typed', ok ? q.ans[0] : '99999'); await p.click('#answer'); await p.waitForSelector('#verdict'); const v = await p.textContent('#verdict'); assert(v.startsWith(ok ? '正解' : '不正解'), `${id} ${v} ${t}`); await p.waitForTimeout(400); return id; };
    if (part === 'solve') { // 1章を解き、誤答・取り消し・メモ・印・中断と再開・用語カードを試す
    await p.click('[data-do="chq"][data-c="01"]'); await p.waitForSelector('.qtext');
    const first = await pickRight(false); await p.click('#undo'); await p.waitForSelector('#answer'); await p.waitForTimeout(150); assert(!(await p.evaluate(i => window.__db['m-01']?.q?.[i], first)));
    await pickRight(false); await p.click('#mark'); await p.click('summary:has-text("メモ")'); await p.fill('#memo', '覚え方のメモ'); await p.click('#next'); await p.waitForTimeout(100);
    await p.reload(); await p.waitForSelector('.qtext'); await p.click('a.brand'); await p.click('[data-do="resume"]'); await p.waitForSelector('.qtext'); assert(/^第01章の過去問/.test((await p.textContent('.qhead b')))); 
    const n1 = QS.filter(q => q.y && q.c === '01').length; for (let i = 1; i < n1; i++) { await pickRight(true); await p.keyboard.press('Enter'); await p.waitForTimeout(40); }
    assert(/もう一度/.test(await p.textContent('.qhead'))); await pickRight(true); await p.click('#next'); await p.waitForSelector('.big'); assert.strictEqual((await p.textContent('.big')).replace(/\s/g, ''), `${n1 - 1}/${n1}問正解`);
    let db = await p.evaluate(() => window.__db); const r = db['m-01'].q[first]; assert(r.w === 1 && r.b === 1 && r.m === '覚え方のメモ' && r.S === 0.3, JSON.stringify(r)); assert(!db.run && await p.evaluate(() => window.__col) === 'data/users/u1');
    assert.strictEqual(db[Object.keys(db).find(k => k.startsWith('day-'))].n, n1);
    // 日数がたつと復習に出る
    await p.evaluate(() => { const d = window.__db; for (const k in d) if (k.startsWith('m-')) for (const i in d[k].q) d[k].q[i].t -= 5 * 864e5; sessionStorage.db = JSON.stringify(d); }); await p.goto(url + '#home'); await p.reload(); await p.waitForSelector('[data-do="review"]'); assert(new RegExp(`復習は${n1}問`).test(await p.textContent('h1'))); await p.screenshot({ path: out + '/home-used.png' });
    // 用語カード
    await p.goto(url + '#ch-01'); await p.click('[data-do="terms"]'); await p.click('#open'); await p.waitForTimeout(300); await p.keyboard.press('3'); await p.waitForTimeout(80); assert.strictEqual(Object.keys((await p.evaluate(() => window.__db['m-01'])).t).length, 1);
    }
    if (part === 'exam') {
    for (const [k, n, y] of [['A', 20, '2026'], ['B', 6, '2024'], ['A', 30, '0'], ['B', 10, '0']]) { await p.goto(url + '#drill'); await p.selectOption('#ey', y); await p.click(`[data-do="exam${k}"]`); await p.waitForSelector('#clock'); const ids = (await p.evaluate(() => window.__db.exam)) || await p.waitForFunction(() => window.__db.exam).then(h => h.jsonValue()); assert.strictEqual(new Set(ids.ids).size, n); assert(ids.ids.every(i => { const q = QS.find(x => x.id === i); return q.k === k && (y === '0' || q.y === +y); })); assert.strictEqual(ids.end - ids.start, n * (k === 'A' ? 1.5 : 5) * 6e4);
      const q0 = QS.find(x => x.id === ids.ids[0]); await p.click(`.ch[data-k="${q0.r}"]`); await p.click('#next'); await p.click('#end'); await p.click('#yes'); await p.waitForSelector('.big'); assert.strictEqual((await p.textContent('.big')).replace(/\s/g, ''), `1/${n}問正解`); await p.waitForFunction(() => !window.__db.exam); }
    await p.goto(url + '#log'); await p.waitForSelector('.heat'); await p.screenshot({ path: out + '/log.png', fullPage: true });
    await p.click('#wipe'); await p.click('#yes'); await p.waitForTimeout(200); assert.deepStrictEqual(Object.keys(await p.evaluate(() => window.__db)).filter(k => /^(m-|day|ex)/.test(k)), []);
    }
    if (part === 'lab') { // 間違いのある行を示す
    await p.goto(url + '#lab'); await p.fill('#src', '整数型: x ← 1\nx ← y'); await p.fill('#call', ''); await p.click('#go'); while (await p.$('[data-r=next]:not([disabled])')) await p.click('[data-r=next]'); assert(/2行目：変数 y/.test(await p.textContent('.bad')));
    await p.selectOption('#sample', '3'); await p.click('#go'); assert(await p.$('.stage .now'));
    }
    if (part === 'local') { // 保存先が無いとき、この端末に残る
    const p2 = await page({ viewport: { width: 390, height: 800 }, hasTouch: true }); await p2.click('[data-do="year"][data-y="2025"][data-k="B"]'); await p2.waitForSelector('.qtext'); await p2.click('.ch[data-k="0"]'); await p2.click('#answer'); await p2.waitForSelector('.runner'); await p2.click('[data-r=start]'); for (let i = 0; i < 9; i++) await p2.click('[data-r=next]'); await over(p2, '実行中'); await p2.screenshot({ path: out + '/run-m.png', fullPage: true }); await p2.reload(); await p2.waitForSelector('.qtext'); assert(await p2.evaluate(() => localStorage['fed-m-15'])); }
  } else {
    // すべての章と問題を、幅と配色を変えて開く
    const w = +process.argv[4] || 390, dark = process.argv[5] === 'dark', p = await page({ viewport: { width: w, height: 850 }, colorScheme: dark ? 'dark' : 'light' }); const tag = `${w}${dark ? 'd' : ''}`;
    for (const h of ['home', 'book', 'drill', 'lab', 'log', ...CH.map(c => 'ch-' + c.id)]) { await p.evaluate(x => { location.hash = x; }, h); await p.waitForTimeout(40); await over(p, h); if (/home|drill|ch-05|ch-16|lab|log/.test(h)) await p.screenshot({ path: `${out}/${h}-${tag}.png`, fullPage: !/ch-/.test(h) }); }
    for (const q of QS) { await p.evaluate(id => { localStorage.setItem('fed-run', '1'); const b = document.createElement('button'); b.dataset.do = 'one'; b.dataset.q = id; document.querySelector('#main').append(b); b.click(); }, q.id); await p.waitForSelector('#answer'); await p.waitForFunction(() => [...document.images].every(i => i.complete)); await over(p, q.id + ' 前'); await p.click('#giveup'); await p.waitForSelector('#verdict'); await over(p, q.id + ' 後'); const broken = await p.evaluate(() => [...document.images].filter(i => !i.complete || !i.naturalWidth).length); if (broken) bad.push(q.id + ': 開けない画像'); if (/^(05-2|2026A6|2026B4|2026B6|2025B5|2024B5|2024A1|2023B5|2025B6)$/.test(q.id)) await p.screenshot({ path: `${out}/q${q.id}-${tag}.png`, fullPage: true }); }
  }
  console.log(part, process.argv.slice(4).join(' '), bad.length ? [...new Set(bad)].slice(0, 20).join('\n') : '問題なし'); await b.close(); srv.close(); process.exit(bad.length ? 1 : 0);
})().catch(e => { console.log('NG', e.message.slice(0, 900), e.stack.match(/page\.js:\d+:\d+/)?.[0]); process.exit(1); });
