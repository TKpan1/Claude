// 実際に表示して確かめる。node tools/check.cjs [画像の保存先]
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const SITE = path.join(__dirname, '../site'), SHOT = process.argv[2]; if (SHOT) fs.mkdirSync(SHOT, { recursive: true });
const TYPE = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json' };
const srv = http.createServer((q, r) => { const f = path.join(SITE, q.url.split('?')[0] === '/' ? 'index.html' : q.url.split('?')[0]); if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': TYPE[path.extname(f)] }); r.end(fs.readFileSync(f)); });
const bad = [], good = [], ok = (c, m) => (c ? good : bad).push(m);
const D = JSON.parse(fs.readFileSync(SITE + '/data.json')), T = Object.fromEntries(JSON.parse(fs.readFileSync(SITE + '/traces.json')).map(t => [t.id, t.s]));
const PAGES = ['home', ...D.map(c => c.id), 'words', 'try', 'find'];

// claude.use の代わり。クラウドに当たる物を外側（Node）に置き、複数の端末から同じ物を見る
async function cloud(ctx, box, mode = 'ok') {
  await ctx.exposeFunction('__set', (p, v) => { if (box.fail) throw new Error('no'); box.docs[p] = v; box.log.push(p); });
  await ctx.exposeFunction('__all', () => box.docs);
  await ctx.addInitScript(mode => {
    const user = { id: async () => 'u1' };
    const db = { collection: base => ({
      doc: id => ({ set: v => mode === 'deny' ? Promise.reject(new Error('x')) : window.__set(base + '/' + id, v) }),
      onSnapshot(ok, ng) { if (mode === 'deny') return setTimeout(() => ng(new Error('x')), 50);
        const f = async () => { const a = await window.__all(); ok({ metadata: { fromCache: false }, docs: Object.entries(a).filter(([p]) => p.startsWith(base + '/')).map(([p, v]) => ({ id: p.slice(base.length + 1), exists: true, data: () => v })) }); };
        f(); setInterval(f, 400); } }) };
    window.claude = { use: async n => mode === 'none' ? null : { db, user }[n] };
  }, mode);
}
const watch = (p, tag) => { p.on('pageerror', e => bad.push(tag + ' エラー ' + e.message)); p.on('console', m => m.type() === 'error' && !/fonts\.g|ERR_/.test(m.text() + m.location().url) && bad.push(tag + ' console ' + m.text())); };

(async () => {
  await new Promise(r => srv.listen(0, r)); const U = `http://localhost:${srv.address().port}/`;
  const px = process.env.HTTPS_PROXY, br = await chromium.launch(px ? { proxy: { server: px, bypass: 'localhost' } } : {});
  const ready = p => p.waitForSelector('.rows,.body h1');
  const jobs = [];
  // 1) 全ページを3つの幅と2つの配色で開き、はみ出し・小さすぎる部品・文字の濃さを見る
  for (const [w, h] of [[360, 780], [700, 900], [1280, 900]]) for (const theme of ['light', 'dark']) jobs.push(async () => {
    const ctx = await br.newContext({ viewport: { width: w, height: h }, colorScheme: theme }), p = await ctx.newPage(), tag = `${w}/${theme}`; watch(p, tag);
    await p.goto(U); await ready(p); let n = 0;
    for (const pg of PAGES) {
      await p.evaluate(x => location.hash = x, pg); await p.waitForTimeout(120);
      const r = await p.evaluate(() => {
        const W = document.documentElement.clientWidth, o = [], lum = c => { const v = c.match(/[\d.]+/g).slice(0, 3).map(x => (x /= 255) <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4); return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]; };
        if (document.documentElement.scrollWidth > W) o.push('横にはみ出し ' + document.documentElement.scrollWidth);
        document.querySelectorAll('details').forEach(d => d.open = true);
        if (document.documentElement.scrollWidth > W) o.push('開いた後に横にはみ出し');
        for (const e of document.querySelectorAll('main *, header *')) {
          if (e.closest('svg')) continue; const b = e.getBoundingClientRect(); if (!b.width) continue;
          if (e.matches('button,.btn,summary,.top a,.rows a,input,textarea') && b.height < 32) o.push('小さい部品 ' + e.textContent.slice(0, 20) + b.height);
          if (b.right > W + 1 && !e.closest('pre,.scroll,.src')) o.push('右に出ている ' + e.className + e.textContent.slice(0, 20));
          const own = [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()); if (!own || e.disabled || e.closest('button:disabled')) continue;
          const s = getComputedStyle(e); if (parseFloat(s.fontSize) < 12.9) o.push('小さい字 ' + s.fontSize + e.textContent.slice(0, 20));
          let g = e, bg; while (g && /, 0\)$|transparent/.test(bg = getComputedStyle(g).backgroundColor)) g = g.parentElement;
          const a = lum(s.color), c = lum(bg), k = (Math.max(a, c) + .05) / (Math.min(a, c) + .05); if (k < 4.5) o.push(`薄い字 ${k.toFixed(2)} ${e.tagName}.${e.className} ${e.textContent.trim().slice(0, 16)}`);
        }
        return [...new Set(o)].slice(0, 6);
      });
      n++; r.forEach(x => bad.push(`${tag} #${pg} ${x}`));
    }
    good.push(`${tag} ${n}ページ表示`);
    if (SHOT) { for (const [pg, y] of [['home', 0], ['c07-s3', 0], ['c08', 0], ['c04-task', 0]]) { await p.evaluate(x => location.hash = x, pg); await p.waitForTimeout(250);
      if (pg === 'c08') { await p.evaluate(() => { const s = document.querySelector('.step'); s.scrollIntoView(); scrollBy(0, -70); for (let i = 0; i < 4; i++) s.querySelector('[data-a="1"]').click(); }); await p.waitForTimeout(400); }
      await p.screenshot({ path: `${SHOT}/${w}-${theme}-${pg}.png` }); } }
    await ctx.close();
  });
  // 2) 17件すべての「1行ずつ」を最後まで進めて戻す
  for (const w of [390, 1280]) jobs.push(async () => {
    const seen = () => { const el = document.querySelector('.step'), s = el.querySelector('.src').getBoundingClientRect(), n = el.querySelector('.now').getBoundingClientRect(); return n.top >= s.top - 1 && n.bottom <= s.bottom + 1; };
    const ctx = await br.newContext({ viewport: { width: w, height: 900 } }), p = await ctx.newPage(), tag = `実行${w}`; watch(p, tag); await p.goto(U); await ready(p); let steps = 0, arrows = 0;
    for (const c of D) for (const b of c.s.flatMap(s => s.b).filter(b => b.k === 'trace')) {
      await p.evaluate(x => location.hash = x, c.id); await p.waitForTimeout(80);
      const r = await p.evaluate(([title, want]) => {
        const el = [...document.querySelectorAll('.step')].find(e => e.getAttribute('aria-label').endsWith(title)), o = [], next = el.querySelector('[data-a="1"]'); let n = 1, ar = 0;
        for (;;) {
          const st = want[n - 1], now = el.querySelector('.now');
          if ((now ? +now.dataset.l : 0) !== st.l) o.push(n + '手目の行が違う'); if (el.querySelector('.so pre').textContent.trimEnd() !== st.o.trimEnd()) o.push(n + '手目の出力が違う');
          if (el.querySelectorAll('.fr').length !== st.s.length || el.querySelectorAll('.hp').length !== st.h.length) o.push(n + '手目の枠の数が違う');
          const to = el.querySelectorAll('[data-to]').length, pt = el.querySelectorAll('.mem svg path[marker-end]').length; if (to !== pt) o.push(`${n}手目の矢印 ${pt}/${to}`); ar += pt;
          if (/undefined|NaN|\[object/.test(el.textContent)) o.push(n + '手目に変な文字'); if (el.querySelector('.mem').scrollWidth > el.querySelector('.mem').clientWidth + 1) o.push(n + '手目がはみ出し');
          for (const x of el.querySelectorAll('.x')) { const a = x.getBoundingClientRect(), f = x.closest('.fr,.hp').getBoundingClientRect(); if (a.right > f.right + 1 || a.height > 34) o.push(`${n}手目の値がつぶれている ${x.textContent} ${a.height | 0}`); }
          const y = el.querySelector('.ctl').offsetTop; if (n > 1 && y !== el.ctlY) o.push(n + '手目でボタンが動いた'); el.ctlY = y;
          if (next.disabled) break; next.click(); n++;
        }
        const first = el.querySelector('[data-a="0"]'); first.click(); if (!first.disabled) o.push('最初へ戻れない');
        const rg = el.querySelector('input'); rg.value = 2; rg.dispatchEvent(new Event('input')); if (!el.querySelector('small').textContent.startsWith('3 /')) o.push('つまみが効かない');
        if (n !== want.length) o.push(`手数 ${n}/${want.length}`); return { o, n, ar };
      }, [b.t, T[b.id]]);
      steps += r.n; arrows += r.ar; r.o.forEach(x => bad.push(`${tag} ${b.id} ${x}`));
    }
    for (const h of ['home', 'c07', 'c10']) { await p.evaluate(x => location.hash = x, h); await p.waitForTimeout(700); ok(await p.evaluate(seen), `${tag} ${h} 開いた時に実行する行が見える`); await p.locator('.step .ctl button.main').first().click(); await p.waitForTimeout(600); ok(await p.evaluate(seen), `${tag} ${h} 次の行が見える`); }
    await p.evaluate(() => location.hash = 'c04'); await p.waitForTimeout(150);
    await p.locator('.step .ctl button.main').first().focus(); await p.keyboard.press('ArrowRight'); await p.keyboard.press('ArrowRight'); await p.keyboard.press('ArrowLeft');
    ok((await p.locator('.step .ttl small').first().textContent()).startsWith('2 /'), `${tag} 矢印キー`);
    good.push(`${tag} ${steps}手を確認、矢印${arrows}本`); await ctx.close();
  });
  // 戻るボタン：章の中の見出し、章、探す画面
  jobs.push(async () => {
    const ctx = await br.newContext({ viewport: { width: 1280, height: 800 } }), p = await ctx.newPage(); watch(p, '戻る'); await p.goto(U); await ready(p);
    const back = async () => { await p.click('#back'); await p.waitForTimeout(150); }, y = () => p.evaluate(() => scrollY), hash = () => p.evaluate(() => location.hash), click = async h => { await p.evaluate(x => document.querySelector(`main a[href="${x}"]`).click(), h); await p.waitForTimeout(150); };
    ok(await p.isDisabled('#back'), '最初の画面では戻るを押せない'); await p.evaluate(() => scrollTo(0, 400)); await p.waitForTimeout(60); await click('#c05'); await p.evaluate(() => scrollTo(0, 250)); await p.waitForTimeout(60); await click('#c05-s4'); ok(await y() > 400, '見出しへ移る');
    await back(); ok(await hash() === '#c05' && Math.abs(await y() - 250) < 5, `章の元の位置に戻る ${await y()}`); await back(); ok(await hash() !== '#c05' && Math.abs(await y() - 400) < 5, `最初の画面の元の位置に戻る ${await y()}`);
    await p.evaluate(() => document.querySelector('.top nav a[href="#find"]').click()); await p.waitForTimeout(100); await p.fill('#q', 'nullptr'); await p.click('.hits a'); await p.waitForTimeout(150); await back(); ok(await p.inputValue('#q') === 'nullptr' && await p.locator('.hits a').count() > 0, '探した結果に戻る');
    await p.goto('about:blank'); await p.goto(U + '#c07'); await p.waitForSelector('article'); await back(); ok(await p.isDisabled('#back') && await p.$('.hero'), '直接開いた章からは最初の画面へ戻る'); good.push('戻るボタン'); await ctx.close();
  });
  // 3) 下書きと読んだ印
  jobs.push(async () => {
    const box = { docs: {}, log: [] }, mk = async mode => { const c = await br.newContext({ viewport: { width: 390, height: 800 } }); await cloud(c, box, mode); const p = await c.newPage(); watch(p, '保存'); return [c, p]; };
    const [c1, a] = await mk('ok'); await a.goto(U + '#c01'); await a.waitForSelector('#ta-c01-1');
    await a.click('[data-start="c01-1"]'); await a.keyboard.type('std::cout << "a<b>&";'); await a.keyboard.press('Enter'); await a.keyboard.type('// 次');
    const v = await a.inputValue('#ta-c01-1'); ok(v.includes('    std::cout << "a<b>&";\n    // 次'), '字下げを引き継ぐ');
    await a.waitForTimeout(1100); ok(box.docs['data/users/u1/draft-c01-1']?.t === v, '下書きが自分専用の場所に入る'); ok(await a.textContent('[data-note="c01-1"]') === '保存しました', '「保存しました」と出る');
    await a.reload(); await a.waitForSelector('#ta-c01-1'); ok(await a.inputValue('#ta-c01-1') === v, '開き直しても下書きが残る');
    await a.click('[data-read]'); await a.waitForTimeout(900); ok(box.docs['data/users/u1/read-c01']?.on === true, '読んだ印が入る');
    const [c2, b] = await mk('ok'); await b.goto(U + '#c01'); await b.waitForSelector('#ta-c01-1'); await b.waitForTimeout(700);
    ok(await b.inputValue('#ta-c01-1') === v, '別の端末でも下書きが出る'); await b.evaluate(() => location.hash = 'home'); await b.waitForTimeout(200); ok(await b.textContent('[data-tag="c01"]') === '読んだ・下書きあり', '一覧に印が出る');
    ok((await b.textContent('.hero .btn')).includes('2章'), '続きの章が次へ進む');
    await b.evaluate(() => location.hash = 'c01'); await b.waitForSelector('#ta-c01-1'); await b.fill('#ta-c01-1', '別の端末で書き直した'); await b.waitForTimeout(1700); ok(await a.inputValue('#ta-c01-1') === '別の端末で書き直した', '別の端末の書き直しが届く');
    box.fail = true; await a.fill('#ta-c01-1', '送れないときの文'); await a.waitForTimeout(1000); ok(await a.textContent('[data-note="c01-1"]') === 'この端末に保存しました', '送れないときは端末に保存と出る');
    box.fail = false; await a.reload(); await a.waitForSelector('#ta-c01-1'); await a.waitForTimeout(900); ok(await a.inputValue('#ta-c01-1') === '送れないときの文' && box.docs['data/users/u1/draft-c01-1'].t === '送れないときの文', '次に開いたとき、送れなかった分を送る');
    ok(box.log.filter(x => x.includes('draft')).length < 8, '書込みの回数が増えすぎない');
    for (const mode of ['none', 'deny']) { const [c, p] = await mk(mode); await p.goto(U + '#c02'); await p.waitForSelector('#ta-c02-1'); await p.fill('#ta-c02-1', 'x'); await p.waitForTimeout(900); ok(await p.textContent('[data-note="c02-1"]') === 'この端末に保存しました', mode + ' でも書ける'); await p.reload(); await p.waitForSelector('#ta-c02-1'); await p.waitForTimeout(200); ok(await p.inputValue('#ta-c02-1') === 'x', mode + ' でも残る'); await c.close(); }
    await a.evaluate(() => location.hash = 'c03'); await a.waitForSelector('#ta-c03-1'); await a.focus('#ta-c03-1'); await a.keyboard.press('Tab'); ok(await a.inputValue('#ta-c03-1') === '    ', 'Tab で字下げ'); await a.keyboard.press('Escape'); await a.keyboard.press('Tab'); ok(await a.evaluate(() => document.activeElement.id !== 'ta-c03-1'), 'Esc の後の Tab で次へ移る');
    await a.evaluate(() => location.hash = 'find'); await a.fill('#q', 'nullptr'); ok(await a.locator('.hits a').count() > 3, '探す'); await a.fill('#q', '<img src=x onerror=1>'); ok(await a.locator('.hits img').count() === 0, '入力が文字のまま扱われる'); await a.fill('#q', 'ムーブ'); await a.click('.hits a'); await a.waitForTimeout(200); ok(/^#c\d\d/.test(await a.evaluate(() => location.hash)), '結果から移れる');
    await c1.close(); await c2.close();
  });
  let i = 0; await Promise.all([0, 1, 2, 3].map(async () => { while (i < jobs.length) { const j = jobs[i++]; try { await j(); } catch (e) { bad.push('途中で止まった ' + e.message.slice(0, 300)); } } }));
  await br.close(); srv.close();
  console.log(good.map(x => '○ ' + x).join('\n')); console.log(bad.length ? `\n× ${bad.length}件\n` + [...new Set(bad)].slice(0, 60).join('\n') : '\n問題なし'); process.exit(bad.length ? 1 : 0);
})();
