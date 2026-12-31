/* 画面の検査。使い方: node check/page.test.js [画像を書き出すフォルダ]
   全部の場面と計算欄を3つの幅、明暗2通りで開き、エラー、横はみ出し、小さすぎる押す場所、保存、検索を調べる。 */
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), shots = process.argv[2];
const { SCENES, ITEMS } = require('../items.js'), CALC = require('../calc.js');
const type = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const server = http.createServer((q, r) => { const f = path.join(root, q.url === '/' ? 'index.html' : q.url.split('?')[0]); if (!f.startsWith(root) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': type[path.extname(f)] || 'text/plain' }); fs.createReadStream(f).pipe(r); });
(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${server.address().port}/`, b = await chromium.launch(); let bad = 0, n = 0;
  const say = (...a) => { bad++; console.log('×', ...a); }, ok = (name, c) => { n++; if (!c) say(name); };
  const open = async (o) => { const c = await b.newContext({ locale: 'ja-JP', timezoneId: 'Asia/Tokyo', ...o }); await c.route(u => !u.href.startsWith(url), r => r.abort()); const p = await c.newPage(); p.on('pageerror', e => say('エラー', e.message)); p.on('console', m => m.type() === 'error' && !/ERR_FAILED/.test(m.text()) && say('console', m.text())); return p; };
  const pages = ['home', ...SCENES.map(s => 'scene-' + s.id), ...['net', 'overtime', 'med', 'sickpay', 'movein', 'restore', 'repay', 'saving', 'leave', 'cooling'].map(x => 'calc-' + x)];
  for (const w of [360, 390, 700, 1280]) for (const s of ['light', 'dark']) {
    const p = await open({ viewport: { width: w, height: 900 }, colorScheme: s });
    for (const h of pages) {
      await p.goto(url + '#' + h); await p.waitForFunction(() => document.querySelector('#view').children.length);
      const r = await p.evaluate(() => ({ over: document.documentElement.scrollWidth - innerWidth, wide: [...document.querySelectorAll('body *')].filter(e => !e.closest('.scroll') && !e.closest('.sr') && !e.closest('svg') && e.getBoundingClientRect().right > innerWidth + 1).slice(0, 3).map(e => e.tagName + '.' + e.className), small: [...document.querySelectorAll('button,input:not([type=checkbox]),select,summary,.top a,.scenes a,.rows a,.btn,.toc a')].filter(e => e.getClientRects().length && e.getBoundingClientRect().height < 42).map(e => e.outerHTML.slice(0, 80)).slice(0, 3), fs: [...document.querySelectorAll('body *')].filter(e => e.childNodes.length && [...e.childNodes].some(c => c.nodeType === 3 && c.data.trim()) && parseFloat(getComputedStyle(e).fontSize) < 13).length, bad: /undefined|NaN|\[object/.test(document.querySelector('#view').innerText) }));
      ok(`${w}${s} ${h} 横はみ出し ${r.over} ${r.wide}`, r.over <= 0 && !r.wide.length); ok(`${w}${s} ${h} 小さい ${r.small}`, !r.small.length); ok(`${h} 13px未満 ${r.fs}`, !r.fs); ok(`${h} 壊れた文字`, !r.bad);
      if (shots && w !== 360) await p.screenshot({ path: path.join(shots, `${h}-${w}-${s}.png`), fullPage: /home|calc/.test(h) });
    }
    await p.context().close();
  }
  const p = await open({ viewport: { width: 700, height: 900 } });
  await p.goto(url); const big = async () => (await p.innerText('.out .big')).replace(/\s/g, '');
  await p.goto(url + '#calc-med'); ok('医療費 92,940円', await big() === '92,940円');
  await p.selectOption('#med-kind', 'paid'); await p.fill('#med-cost', '３００，０００'); ok('全角の数字で同じ答え', await big() === '92,940円');
  await p.goto(url + '#calc-restore'); ok('壁紙 8,000円', await big() === '8,000円');
  await p.goto(url + '#calc-sickpay'); await p.fill('#sickpay-avg', '170000'); ok('傷病手当金 3,780円', (await p.innerText('.out')).includes('3,780円'));
  await p.goto(url + '#calc-saving'); ok('積立 981万円', await big() === '981万円'); await p.fill('#saving-rate', '-2'); ok('減る場合', (await p.innerText('.out')).includes('減った分'));
  await p.goto(url + '#calc-overtime'); await p.fill('#overtime-base', '180000'); ok('時給換算 1,080円', (await p.innerText('.out')).includes('1,080円'));
  await p.goto(url + '#calc-leave'); await p.fill('#leave-start', '2026-04-01'); ok('有休の最初の日', (await p.innerText('.out')).includes('2026年10月1日（木）'));
  await p.goto(url + '#calc-cooling'); await p.fill('#cooling-got', '2026-12-28'); ok('8日目', (await p.innerText('.out .big')).includes('2027年1月4日（月）'));
  await p.goto(url + '#calc-repay'); await p.fill('#repay-pay', '3000'); ok('返し終わらない', (await p.innerText('.out')).includes('返し終わりません'));
  await p.goto(url + '#calc-net'); await p.fill('#net-base', '300000'); const v = await big(); await p.reload(); ok('読み直しても数字が残る', await p.inputValue('#net-base') === '300,000' && await big() === v);
  const r = CALC.takeHome({ base: 300000, commute: 10000, first: true }); ok('手取りの式', v === Math.round(310000 - r.monthSocial - r.monthTax).toLocaleString() + '円');
  await p.goto(url + '#home'); ok('明細に反映', (await p.innerText('.slip')).includes('300,000')); await p.goto(url + '#calc-net'); await p.click('#reset'); ok('例に戻す', await p.inputValue('#net-base') === '220,000' && !(await p.evaluate(() => JSON.parse(localStorage['kurashi.calc.v1']).net)));
  for (const [w, id] of [['178万円', 'pay-tax'], ['しきききん', ''], ['シキキン', ''], ['敷金', 'home-exit'], ['くーりんぐ', 'buy-cooling'], ['にーさ', 'grow-nisa'], ['有休', 'work-yukyu'], ['労災', 'sick-rousai'], ['保険証', 'join-myna'], ['<b>x', '']]) {
    await p.fill('#q', w); const t = await p.$$eval('.rows a', a => a.slice(0, 5).map(x => x.getAttribute('href').slice(1))); ok(`検索 ${w} → ${t}`, id ? t.includes(id) : t.length > 0);
  }
  await p.fill('#q', '敷金'); await p.click('.rows a[href="#home-exit"]'); await p.waitForSelector('article#home-exit'); ok('検索から項目へ', await p.evaluate(() => Math.abs(document.getElementById('home-exit').getBoundingClientRect().top - 84) < 30));
  // 戻るボタン：検索の結果、同じページの中の項目、最初の画面
  const back = async () => { await p.click('#back'); await p.waitForTimeout(150); }, y = () => p.evaluate(() => scrollY), hash = () => p.evaluate(() => location.hash);
  await back(); ok('戻ると検索の結果に戻る', await p.inputValue('#q') === '敷金' && await p.isVisible('.rows a[href="#home-exit"]')); await back(); ok('検索の結果から前の画面に戻る', await p.inputValue('#q') === '' && !(await p.$('.rows a[href="#home-exit"] b mark')));
  await p.goto('about:blank'); await p.goto(url); await p.waitForSelector('.slip'); ok('最初の画面では戻るを押せない', await p.isDisabled('#back')); await p.evaluate(() => scrollTo(0, 300)); await p.waitForTimeout(60); await p.evaluate(() => document.querySelector('.slip a[href="#pay-shaho"]').click()); await p.waitForSelector('#pay-shaho'); await p.waitForTimeout(80); const y1 = await y();
  const inner = await p.evaluate(() => { const a = [...document.querySelectorAll('main a[href^="#pay-"]')].find(a => a.getAttribute('href') !== '#pay-shaho' && document.getElementById(a.getAttribute('href').slice(1))); if (a) a.click(); return !!a; }); await p.waitForTimeout(100);
  if (inner) { ok('同じページの別の項目へ', await y() !== y1); await back(); ok(`同じページの元の位置に戻る ${await y()}/${y1}`, await hash() === '#pay-shaho' && Math.abs(await y() - y1) < 5); }
  await back(); ok(`読んでいた位置に戻る ${await y()}`, await hash() === '#home' && Math.abs(await y() - 300) < 5 && await p.isDisabled('#back'));
  await p.goto('about:blank'); await p.goto(url + '#calc-net'); await p.waitForSelector('#net-base'); await back(); ok('直接開いた画面からは最初の画面へ戻る', await p.isVisible('.slip'));
  await p.goto(url + '#home-exit'); await p.click('.brand'); await p.waitForSelector('.slip'); ok('最初の画面へ戻る', await p.isVisible('.slip'));
  for (const i of ITEMS) { await p.goto(url + '#' + i.id); await p.waitForSelector('article#' + i.id); ok('項目 ' + i.id, await p.evaluate(h => { const t = document.getElementById(h).getBoundingClientRect().top; return t >= 60 && t < innerHeight; }, i.id)); }
  const q = await open({ viewport: { width: 390, height: 800 } }); await q.addInitScript(() => Object.defineProperty(window, 'localStorage', { get() { throw new Error('x'); } })); await q.goto(url + '#calc-net'); await q.fill('#net-base', '250000'); ok('保存できなくても動く', (await q.innerText('.out')).includes('260,000'));
  // 狭い画面の検索、計算欄の一覧、出典の開け閉め、読んでいる項目の印
  const m = await open({ viewport: { width: 360, height: 740 } }); await m.goto(url); await m.waitForSelector('.slip'); ok('狭い画面では検索欄を閉じておく', !(await m.isVisible('#q')));
  await m.click('#open'); ok('「探す」で検索欄が開く', await m.isVisible('#q') && await m.evaluate(() => document.activeElement.id === 'q')); await m.fill('#q', '敷金'); await m.click('.rows a[href="#home-exit"]'); await m.waitForSelector('article#home-exit'); ok('項目を開くと検索欄が閉じる', !(await m.isVisible('#q')));
  await m.click('#back'); await m.waitForTimeout(200); ok('戻ると、検索欄と結果が出る', await m.isVisible('#q') && await m.inputValue('#q') === '敷金');
  await m.click('.top .nav'); await m.waitForTimeout(100); ok('計算欄の一覧', (await m.$$('.rows a')).length === 10);
  await p.setViewportSize({ width: 1280, height: 900 }); await p.goto(url + '#work-wari'); await p.waitForSelector('article#work-wari'); await p.waitForTimeout(100); ok('目次に今の項目の印', await p.getAttribute('.toc a[aria-current]', 'href') === '#work-wari');
  ok('出典は閉じておく', !(await p.isVisible('#work-wari .src li'))); await p.click('#work-wari .src summary'); ok('出典が開く', await p.isVisible('#work-wari .src li'));
  for (const i of ITEMS) for (const [k, sel] of [['ex', '.ex'], ['bars', '.bars'], ['tl', '.tl'], ['ol', '.steps']]) { const c = i.b.filter(b => b[k]).length; if (c) { await p.goto(url + '#' + i.id); ok(`${i.id} の ${k}`, (await p.$$(`#${i.id} ${sel}`)).length === c); } }
  await b.close(); server.close(); console.log(`検査 ${n} 件 / 問題 ${bad} 件`); process.exit(bad ? 1 : 0);
})().catch(e => { console.log(e); process.exit(1); });
