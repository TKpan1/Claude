// 明るさの切り替えを3つのアプリで確かめる：押すと切り替わる、開き直しても残る、表示している側の指定（data-theme と、html の style に直接入る color-scheme）に合わせる、その指定があっても押すと切り替わる
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert');
const R = path.join(__dirname, '../../'), T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png' };
const s = http.createServer((q, r) => { let f = R + decodeURI(q.url.split('?')[0]); if (f.endsWith('/')) f += 'index.html'; fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': T[path.extname(f)] || 'text/plain' }); r.end(d); }); }).listen(0, async () => {
  const U = `http://localhost:${s.address().port}/`, b = await chromium.launch(); let bad = 0;
  await Promise.all(['fe/site/', 'life/', 'cpp/site/'].flatMap(a => ['light', 'dark'].map(async sc => {
    const c = await b.newContext({ viewport: { width: 375, height: 700 }, colorScheme: sc }), p = await c.newPage(); await p.route(/fonts\.g/, r => r.abort()); p.on('pageerror', e => { bad++; console.log(a, sc, e.message); });
    const isDark = () => p.evaluate(() => { const v = getComputedStyle(document.body).backgroundColor.match(/\d+/g).map(Number)[0] < 60; if (v !== document.documentElement.hasAttribute('data-dark')) throw new Error('印と実際の明るさが違う'); return v; }), dev = sc === 'dark', host = v => p.evaluate(x => { const h = document.documentElement; x ? h.dataset.theme = x : delete h.dataset.theme; h.style.colorScheme = x; }, v);
    const say = () => p.getAttribute('#look', 'aria-label');
    try {
      await p.goto(U + a); await p.waitForTimeout(300); assert.strictEqual(await isDark(), dev, '端末に合う'); assert.strictEqual(await say(), dev ? '明るい画面にする' : '暗い画面にする');
      await p.click('#look'); assert.strictEqual(await isDark(), !dev, '押すと切り替わる'); await p.reload(); await p.waitForTimeout(200); assert.strictEqual(await isDark(), !dev, '開き直しても残る');
      await host(sc); await p.waitForTimeout(30); assert.strictEqual(await isDark(), !dev, '選んだほうが優先'); await host(''); await p.click('#look'); assert.strictEqual(await isDark(), dev);
      assert.strictEqual(await p.evaluate(() => Object.keys(localStorage).filter(k => /theme/.test(k)).length), 0, '元に戻すと端末に合わせる'); await host(dev ? 'light' : 'dark'); await p.waitForTimeout(30); assert.strictEqual(await isDark(), !dev, '表示している側の指定に合う'); await p.click('#look'); assert.strictEqual(await isDark(), dev, '表示している側の指定があっても切り替わる'); await p.click('#look'); assert.strictEqual(await isDark(), !dev, 'もう一度押すと戻る');
      const r = await p.$eval('#look', e => { const r = e.getBoundingClientRect(); return [r.width, r.height, r.right <= innerWidth, document.documentElement.scrollWidth <= innerWidth]; }); assert(r[0] >= 40 && r[1] >= 40 && r[2] && r[3], '大きさと位置 ' + r);
    } catch (e) { bad++; console.log('NG', a, sc, e.message.split('\n')[0]); }
    await c.close();
  })));
  await b.close(); s.close(); console.log('明るさの切り替え', bad ? bad + '件の問題' : '問題なし'); process.exit(bad ? 1 : 0);
});
