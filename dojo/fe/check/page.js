// ページを実際に開いて操作し、エラー・横はみ出し・保存を確かめる。使い方: node check/page.js <solve|back|exam|am|lab|local|judge|figs|look> <画像の保存先>
// look は、続けて <幅> <light|dark> <何番目/いくつに分けるか（例 1/3）>
const { chromium } = require('playwright'),
  http = require('http'),
  fs = require('fs'),
  path = require('path'),
  assert = require('assert');
const [, , part = 'solve', out = '/tmp'] = process.argv,
  root = path.join(__dirname, '../site'),
  TYPE = {
    html: 'text/html;charset=utf-8',
    js: 'text/javascript;charset=utf-8',
    css: 'text/css;charset=utf-8',
    json: 'application/json',
    png: 'image/png',
  };
const srv = http
  .createServer((q, r) => {
    const f = path.join(root, q.url === '/' ? 'index.html' : q.url.split('?')[0]);
    if (!fs.existsSync(f)) {
      r.writeHead(404);
      return r.end();
    }
    r.writeHead(200, { 'content-type': TYPE[f.split('.').pop()] });
    r.end(fs.readFileSync(f));
  })
  .listen(0);
const QS = JSON.parse(fs.readFileSync(root + '/questions.json')),
  CH = JSON.parse(fs.readFileSync(root + '/chapters.json'));
// 公開先の保存機能のまね。中身は __db に残る
const fakeDb = () => {
  const db = (window.__db = JSON.parse(sessionStorage.db || '{}')),
    L = [];
  const snap = () => ({
    metadata: { fromCache: false },
    docs: Object.entries(db).map(([id, v]) => ({ id, data: () => v })),
  });
  const fire = () => {
    sessionStorage.db = JSON.stringify(db);
    L.forEach(f => f(snap()));
  };
  window.claude = {
    use: async n =>
      n === 'user'
        ? { id: async () => 'u1' }
        : {
            collection: p => {
              window.__col = p;
              return {
                doc: id => ({
                  set: async v => {
                    await new Promise(r => setTimeout(r, 20));
                    db[id] = v;
                    fire();
                  },
                  delete: async () => {
                    delete db[id];
                    fire();
                  },
                }),
                onSnapshot: f => {
                  L.push(f);
                  setTimeout(() => f(snap()), 50);
                },
              };
            },
          },
  };
};
(async () => {
  const url = `http://localhost:${srv.address().port}/`,
    b = await chromium.launch(),
    bad = [];
  const page = async (o, db) => {
    const c = await b.newContext(o);
    await c.route(/fonts\.g/, r => r.abort());
    const p = await c.newPage();
    p.setDefaultTimeout(8000);
    p.on('pageerror', e => bad.push('エラー ' + e.message));
    p.on('console', m => m.type() === 'error' && !/ERR_FAILED/.test(m.text()) && bad.push('console ' + m.text()));
    if (db) await p.addInitScript(fakeDb);
    await p.goto(url);
    await p.waitForSelector('.map');
    return p;
  };
  const over = async (p, n) => {
    const w = await p.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
    if (w[0] > w[1]) bad.push(`${n}: 横に${w[0] - w[1]}pxはみ出す`);
  };
  if (['solve', 'back', 'exam', 'am', 'lab', 'local'].includes(part)) {
    const p = await page({ viewport: { width: 1280, height: 850 } }, true);
    const pickRight = async ok => {
      await p.waitForFunction(() => window.__db.run);
      await p.waitForTimeout(80);
      const t = await p.textContent('.qhead');
      const run = await p.evaluate(() => window.__db.run);
      const id = run.ids.concat(run.again)[run.i],
        q = QS.find(x => x.id === id);
      await p.waitForTimeout(30);
      if (q.ch) await p.click(`.ch[data-k="${ok ? (q.r ?? 0) : (q.r ?? 0) ? 0 : 1}"]`);
      else await p.fill('#typed', ok ? q.ans[0] : '99999');
      await p.click('#answer');
      await p.waitForSelector('#verdict');
      const v = await p.textContent('#verdict');
      assert(v.startsWith(ok ? '正解' : '不正解'), `${id} ${v} ${t}`);
      await p.waitForTimeout(400);
      return id;
    };
    // 結果の画面に付いた○と×の数
    const marks = () => p.evaluate(() => ['ok', 'no'].map(c => document.querySelectorAll('.sheet .' + c).length));
    if (part === 'solve') {
      // 1章を解き、誤答・取り消し・メモ・印・中断と再開・用語カードを試す
      await p.click('[data-do="chq"][data-c="01"]');
      await p.waitForSelector('.qtext');
      const first = await pickRight(false);
      await p.click('#undo');
      await p.waitForSelector('#answer');
      await p.waitForTimeout(150);
      assert(!(await p.evaluate(i => window.__db['m-01']?.q?.[i], first)));
      await pickRight(false);
      await p.click('#mark');
      await p.click('summary:has-text("メモ")');
      await p.fill('#memo', '覚え方のメモ');
      await p.click('#next');
      await p.waitForTimeout(100);
      await p.reload();
      await p.waitForSelector('.qtext');
      await p.click('a.brand');
      await p.click('[data-do="resume"]');
      await p.waitForSelector('.qtext');
      assert(/^第01章の過去問/.test(await p.textContent('.qhead b')));
      const n1 = Math.min(20, QS.filter(q => q.y && q.c === '01').length);
      for (let i = 1; i < n1; i++) {
        await pickRight(true);
        await p.keyboard.press('Enter');
        await p.waitForTimeout(40);
      }
      assert(/もう一度/.test(await p.textContent('.qhead')));
      await pickRight(true);
      await p.click('#next');
      await p.waitForSelector('.big');
      assert.strictEqual((await p.textContent('.big')).replace(/\s/g, ''), `${n1 - 1}/${n1}問正解`);
      assert.deepStrictEqual(await marks(), [n1 - 1, 1]);
      let db = await p.evaluate(() => window.__db);
      const r = db['m-01'].q[first];
      assert(r.w === 1 && r.b === 1 && r.m === '覚え方のメモ' && r.S === 0.3, JSON.stringify(r));
      assert(!db.run && (await p.evaluate(() => window.__col)) === 'data/users/u1');
      assert.strictEqual(db[Object.keys(db).find(k => k.startsWith('day-'))].n, n1);
      // 日数がたつと復習に出る
      await p.evaluate(() => {
        const d = window.__db;
        for (const k in d) if (k.startsWith('m-')) for (const i in d[k].q) d[k].q[i].t -= 5 * 864e5;
        sessionStorage.db = JSON.stringify(d);
      });
      await p.goto(url + '#home');
      await p.reload();
      await p.waitForSelector('[data-do="review"]');
      assert(new RegExp(`復習は${n1}問`).test(await p.textContent('h1')));
      await p.screenshot({ path: out + '/home-used.png' });
      // 用語カード
      await p.goto(url + '#ch-01');
      await p.click('[data-do="terms"]');
      await p.click('#open');
      await p.waitForTimeout(300);
      await p.keyboard.press('3');
      await p.waitForTimeout(80);
      assert.strictEqual(Object.keys((await p.evaluate(() => window.__db['m-01'])).t).length, 1);
      // 一覧で言葉をさがし、見つけた節を開く
      await p.goto(url + '#book');
      await p.fill('#find', '正規化');
      assert.strictEqual(await p.textContent('.found li a'), '第07章 正規化');
      await p.fill('#find', CH[0].terms[0][0]);
      assert(await p.$('.found dt'));
      await p.fill('#find', 'ありえない言葉');
      assert(/見つかりません/.test(await p.textContent('.found')));
      await p.fill('#find', '正規化');
      await p.click('.found li a');
      await p.waitForSelector('article');
      assert.strictEqual(await p.textContent('.toc [aria-current] span'), '正規化');
      // 狭い画面では、読んでいる途中から目次を開いて別の節へ移れる
      await p.setViewportSize({ width: 390, height: 800 });
      await p.click('.jump');
      await p.click('#secs a[data-to="s1"]');
      await p.waitForTimeout(300);
      assert(!(await p.isVisible('#secs')));
      assert.strictEqual(await p.textContent('.jump small'), '07-1');
      // 式の一覧は、式を隠して1つずつ開ける
      await p.goto(url + '#sums');
      await p.check('#hide');
      assert.strictEqual(await p.$$eval('.sums details[open]', x => x.length), 0);
      await p.click('.sums summary');
      assert(await p.isVisible('.sums .formula'));
      await p.click('.sums details[open] a');
      await p.waitForSelector('article');
    }
    if (part === 'back') {
      // 前の画面、前の問題、前の用語、結果の画面に戻れる
      const label = () => p.textContent('#back span'),
        back = async () => {
          await p.click('#back');
          await p.waitForTimeout(120);
        },
        head = async () =>
          (await p.textContent('.qhead'))
            .match(/(\d+) \/ (\d+)/)
            .slice(1)
            .map(Number),
        db = () => p.evaluate(() => window.__db);
      assert(await p.isDisabled('#back'));
      await p.click('a[href="#ch-05"]');
      await p.waitForSelector('article');
      await p.evaluate(() => scrollTo(0, 700));
      await p.waitForTimeout(50);
      await p.evaluate(() => document.querySelector('.pasts [data-do="one"]').click());
      await p.waitForSelector('.qtext');
      assert.strictEqual(await label(), '戻る');
      await back();
      assert.strictEqual(await p.evaluate(() => location.hash), '#ch-05');
      assert(Math.abs((await p.evaluate(() => scrollY)) - 700) < 5, '読んでいた位置に戻らない');
      await back();
      assert(await p.$('.map'));
      assert(await p.isDisabled('#back'));
      await p.click('[data-do="year"][data-y="2026"][data-k="A"]');
      await p.waitForSelector('.qtext');
      await pickRight(true);
      await p.click('#next');
      const id2 = await pickRight(false);
      await p.click('#next');
      await p.waitForTimeout(60);
      assert.deepStrictEqual(await head(), [3, 21]);
      assert.strictEqual(await label(), '前の問題');
      await p.click('.ch[data-k="1"]');
      await p.waitForTimeout(400);
      await p.evaluate(() => scrollTo(0, 0));
      await p.waitForTimeout(700);
      await p.reload();
      await p.waitForSelector('.qtext');
      await back();
      assert.deepStrictEqual(await head(), [2, 21]);
      assert(/^不正解/.test(await p.textContent('#verdict')));
      assert(await p.$('.ch.wrong'));
      assert(await p.$('#undo'));
      await back();
      assert.deepStrictEqual(await head(), [1, 21]);
      assert(/^正解/.test(await p.textContent('#verdict')));
      assert(!(await p.$('#undo')));
      assert((await p.isDisabled('#back')) === false);
      await p.waitForTimeout(400);
      await p.click('#next');
      await p.waitForTimeout(400);
      await p.click('#next');
      assert.deepStrictEqual(await head(), [3, 21]);
      assert(await p.$('#answer'));
      await back();
      await p.click('#undo');
      await p.waitForTimeout(60);
      assert.deepStrictEqual(await head(), [2, 20]);
      let d = await db();
      assert(!d['m-06']?.q?.[id2]);
      assert.strictEqual(d[Object.keys(d).find(k => k.startsWith('day-'))].n, 1);
      await pickRight(true);
      await p.click('#next');
      d = await db();
      assert.deepStrictEqual(d.run.again, []);
      assert.strictEqual(d.run.res[id2], 1);
      assert.deepStrictEqual(await head(), [3, 20]);
      // 1問だけの回を終え、最後の問題と、結果の画面に戻る
      await p.goto(url + '#ch-04');
      await p.waitForSelector('.pasts');
      await p.evaluate(() => document.querySelector('.pasts [data-do="one"]').click());
      await p.waitForSelector('.qtext');
      await pickRight(false);
      await p.click('#next');
      await p.waitForTimeout(60);
      await pickRight(true);
      await p.click('#next');
      await p.waitForSelector('.big');
      assert.strictEqual(await label(), '前の問題');
      await back();
      assert(await p.$('#verdict'));
      await p.waitForTimeout(400);
      await p.click('#next');
      await p.waitForSelector('.big');
      await p.click('[data-do="one"]');
      await p.waitForSelector('#answer');
      assert.strictEqual(await label(), '結果に戻る');
      await back();
      assert(await p.$('.big'));
      await p.click('[data-do="one"]');
      await pickRight(true);
      await p.click('#next');
      await p.click('[data-do="up"]');
      assert(await p.$('.big'));
      assert(!(await db()).run);
      // 用語カード
      await p.goto(url + '#ch-01');
      await p.click('[data-do="terms"]');
      const cn = async () =>
          (await p.textContent('.qhead'))
            .match(/(\d+) \/ (\d+)/)
            .slice(1)
            .map(Number),
        [, n0] = await cn();
      await p.click('#open');
      await p.waitForTimeout(300);
      await p.click('[data-g="1"]');
      assert.deepStrictEqual(await cn(), [2, n0 + 1]);
      assert.strictEqual(await label(), '前の用語');
      await back();
      assert.deepStrictEqual(await cn(), [1, n0]);
      assert(!Object.keys((await db())['m-01']?.t || {}).length);
      assert(await p.$('[data-g="3"]'));
      // 時間を計る練習の結果から1問開いて、結果に戻る
      await p.goto(url + '#drill');
      await p.selectOption('#ey', 'B:');
      await p.click('[data-do="exam"]');
      await p.waitForSelector('#clock');
      await p.click('#next');
      assert.strictEqual(await label(), '前の問題');
      await back();
      assert(await p.isDisabled('#prev'));
      await p.click('#end');
      await p.click('#yes');
      await p.waitForSelector('.big');
      await p.click('[data-do="one"]');
      await p.waitForSelector('#answer');
      await back();
      assert(/答え合わせ/.test(await p.textContent('h1')));
    }
    if (part === 'exam') {
      for (const [k, n, y] of [
        ['A', 20, '2026'],
        ['B', 6, '2024'],
        ['AM', 30, ''],
        ['B', 10, ''],
        ['M', 80, '2018h'],
      ]) {
        await p.goto(url + '#drill');
        await p.selectOption('#ey', `${k}:${y}`);
        await p.click('[data-do="exam"]');
        await p.waitForSelector('#clock');
        const ids =
          (await p.evaluate(() => window.__db.exam)) ||
          (await p.waitForFunction(() => window.__db.exam).then(h => h.jsonValue()));
        assert.strictEqual(new Set(ids.ids).size, n);
        assert(
          ids.ids.every(i => {
            const q = QS.find(x => x.id === i);
            return k.includes(q.k) && (!y || String(q.y) === y);
          }),
        );
        assert.strictEqual(ids.end - ids.start, n * { A: 1.5, AM: 1.5, B: 5, M: 1.875 }[k] * 6e4);
        const q0 = QS.find(x => x.id === ids.ids[0]);
        await p.click(`.ch[data-k="${q0.r}"]`);
        await p.click('#next');
        await p.click('#end');
        await p.click('#yes');
        await p.waitForSelector('.big');
        assert.strictEqual((await p.textContent('.big')).replace(/\s/g, ''), `1/${n}問正解`);
        await p.waitForFunction(() => !window.__db.exam);
      }
      await p.goto(url + '#log');
      await p.waitForSelector('.heat');
      await p.screenshot({ path: out + '/log.png', fullPage: true });
      await p.click('#wipe');
      await p.click('#yes');
      await p.waitForTimeout(200);
      assert.deepStrictEqual(
        Object.keys(await p.evaluate(() => window.__db)).filter(k => /^(m-|day|ex)/.test(k)),
        [],
      );
    }
    if (part === 'am') {
      // 午前問題：回を選んで解き、名前と出典が合い、答えなかった問題は記録に残らない
      await p.click('[data-do="year"][data-y="2019a"]');
      await p.waitForSelector('.qtext');
      assert.strictEqual(await p.textContent('.qhead b'), '令和元年度 秋期 午前');
      assert(/出典：令和元年度 秋期 基本情報技術者試験 午前 問1（/.test(await p.textContent('.src')));
      await pickRight(true);
      await p.click('#next');
      await p.click('a.brand');
      await p.waitForTimeout(80);
      assert.strictEqual(await p.textContent('[data-y="2019a"]'), '午前 1/80');
      assert.strictEqual(await p.locator('.year.am').count(), 6);
      assert.strictEqual(
        await p.$$eval('.year.am .dots', a => a.map(x => x.children.length).join()),
        '80,80,80,80,80,80',
      );
      await p.goto(url + '#drill');
      await p.selectOption('#ey', 'M:2017h');
      await p.click('[data-do="exam"]');
      await p.waitForSelector('#clock');
      assert.strictEqual(await p.textContent('.qhead b'), '平成29年度 春期 午前の練習');
      await p.click(`.ch[data-k="${QS.find(q => q.id === '2017hM1').r}"]`);
      await p.click('#end');
      await p.click('#yes');
      await p.waitForSelector('.big');
      assert(/答えなかった79問/.test(await p.textContent('main')));
      assert.strictEqual((await p.textContent('.big')).replace(/\s/g, ''), '1/80問正解');
      assert.deepStrictEqual(await marks(), [1, 0]);
      assert.strictEqual(await p.locator('.sheet li').count(), 80);
      const d = await p.evaluate(() => window.__db),
        seen = Object.entries(d)
          .filter(([k]) => k.startsWith('m-'))
          .flatMap(([, v]) => Object.keys(v.q || {}));
      assert.deepStrictEqual(seen.sort(), ['2017hM1', '2019aM1']);
      assert.strictEqual(d[Object.keys(d).find(k => k.startsWith('day-'))].n, 2);
    }
    if (part === 'lab') {
      // 間違いのある行を示す
      await p.goto(url + '#lab');
      await p.fill('#src', '整数型: x ← 1\nx ← y');
      await p.fill('#call', '');
      await p.click('#go');
      while (await p.$('[data-r=next]:not([disabled])')) await p.click('[data-r=next]');
      assert(/2行目：変数 y/.test(await p.textContent('.bad')));
      await p.selectOption('#sample', '3');
      await p.click('#go');
      assert(await p.$('.stage .now'));
    }
    if (part === 'local') {
      // 保存先が無いとき、この端末に残る
      const p2 = await page({ viewport: { width: 390, height: 800 }, hasTouch: true });
      await p2.click('[data-do="year"][data-y="2025"][data-k="B"]');
      await p2.waitForSelector('.qtext');
      await p2.click('.ch[data-k="0"]');
      await p2.click('#answer');
      await p2.waitForSelector('.runner');
      await p2.click('[data-r=start]');
      for (let i = 0; i < 9; i++) await p2.click('[data-r=next]');
      await over(p2, '実行中');
      await p2.screenshot({ path: out + '/run-m.png', fullPage: true });
      await p2.reload();
      await p2.waitForSelector('.qtext');
      assert(await p2.evaluate(() => localStorage['fed-m-15']));
    }
  } else if (part === 'judge') {
    // 答えた直後に、判定が上の帯と下のボタンに隠れず画面に見えるか。正解と選んだ答えに、それぞれの印が付くか
    const list = QS.filter((q, i) => i % 23 === 0 || q.cols || q.ch?.[0][0].includes('![')).map(q => q.id);
    const view = async (w, h, colorScheme) => {
      const p = await page({ viewport: { width: w, height: h }, colorScheme });
      for (const [n, id] of list.entries()) {
        const q = QS.find(x => x.id === id);
        const how = ['ng', 'ok', 'give'][n % 3];
        const r = q.r ?? 0;
        await p.evaluate(x => {
          const e = document.createElement('button');
          Object.assign(e.dataset, { do: 'one', q: x });
          document.querySelector('#main').append(e);
          e.click();
        }, id);
        await p.waitForSelector('#answer');
        if (how === 'give') await p.click('#giveup');
        else {
          if (q.ch) await p.click(`.ch[data-k="${how === 'ok' ? r : r ? 0 : 1}"]`);
          else await p.fill('#typed', how === 'ok' ? q.ans[0] : '99999');
          await p.click('#answer');
        }
        await p.waitForSelector('#verdict');
        const s = await p.evaluate(() => {
          const box = e => document.querySelector(e).getBoundingClientRect();
          const v = box('#verdict');
          const count = e => document.querySelectorAll(e).length;
          const bar =
            getComputedStyle(document.querySelector('.acts.stick')).position === 'sticky'
              ? box('.acts.stick').top
              : innerHeight;
          return {
            seen: v.top >= box('.top').bottom - 1 && v.bottom <= bar + 1,
            at: [v.top, v.bottom, bar].map(Math.round).join(),
            marks: [
              count('.verdict .ok'),
              count('.verdict .no'),
              count('.ch.right .ok'),
              count('.ch.wrong .no'),
            ].join(),
          };
        });
        const want = [how === 'ok', how === 'ng', !!q.ch, !!q.ch && how === 'ng'].map(Number).join();
        if (!s.seen) bad.push(`${w} ${id} ${how}: 判定が隠れている ${s.at}`);
        if (s.marks !== want) bad.push(`${w} ${id} ${how}: 印が違う ${s.marks}（正しくは ${want}）`);
        await over(p, `${w} ${id}`);
        await p.evaluate(() => (location.hash = 'home'));
        await p.waitForSelector('.map');
      }
      console.log(w, colorScheme, list.length + '問');
    };
    await Promise.all([view(360, 640, 'dark'), view(390, 800, 'light'), view(1280, 850, 'light')]);
  } else if (part === 'figs') {
    // 解説の図の文字が、図からはみ出したり、ほかの文字や枠に重なったりしていないか
    for (const w of [360, 390, 768, 1280]) {
      const p = await page({ viewport: { width: w, height: 850 } });
      let n = 0;
      for (const c of CH) {
        await p.evaluate(x => {
          location.hash = x;
        }, 'ch-' + c.id);
        await p.waitForSelector('article');
        await p.waitForTimeout(60);
        await over(p, 'ch-' + c.id);
        const r = await p.evaluate(() => {
          const out = [];
          const figs = [...document.querySelectorAll('article .draw')];
          const box = e => e.getBoundingClientRect();
          const cut = (a, b, m) =>
            Math.min(a.right, b.right) - Math.max(a.left, b.left) > m &&
            Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > m;
          for (const f of figs) {
            let h = f;
            while (h && h.tagName !== 'H2') h = h.previousElementSibling;
            const name = h?.textContent + '「';
            const F = box(f);
            for (const s of f.querySelectorAll('svg')) {
              const S = box(s),
                T = [...s.querySelectorAll('text')].filter(t => t.textContent.trim()),
                R = [...s.querySelectorAll('rect.box, circle.box, rect.group')];
              for (const r of R) {
                const q = box(r);
                if (q.left < S.left - 1 || q.right > S.right + 1 || q.top < S.top - 1 || q.bottom > S.bottom + 1)
                  out.push(name + '枠」が図の外');
              }
              T.forEach((t, i) => {
                const b = box(t);
                if (
                  b.left < Math.max(0, F.left - 2) ||
                  b.right > innerWidth ||
                  b.right > Math.max(S.right, F.right) + 0.5 ||
                  b.top < S.top - 2 ||
                  b.bottom > S.bottom + 2
                )
                  out.push(name + t.textContent + '」が図の外');
                for (const u of T.slice(i + 1))
                  if (cut(b, box(u), 2)) out.push(name + t.textContent + '」と「' + u.textContent + '」が重なる');
                for (const r of R) {
                  const q = box(r),
                    inside =
                      b.left >= q.left - 1 && b.right <= q.right + 1 && b.top >= q.top - 3 && b.bottom <= q.bottom + 3;
                  if (!inside && cut(b, q, 2.5)) out.push(name + t.textContent + '」が枠に重なる');
                }
              });
            }
            for (const e of f.querySelectorAll('.bar, .cell, .name, .time b, .strip b, .quad div'))
              if (e.scrollWidth > e.clientWidth + 1 || box(e).right > F.right + 1)
                out.push(name + e.textContent + '」が入らない');
            for (const e of f.querySelectorAll('.time i span'))
              if (box(e).right > innerWidth - 4) out.push(name + e.textContent + '」が画面の外');
          }
          return { n: figs.length, out };
        });
        n += r.n;
        r.out.forEach(x => bad.push(`${w} ${c.id} ${x}`));
      }
      console.log(w, '図', n, '枚');
    }
  } else {
    // すべての章と問題を、幅と配色を変えて開く
    const w = +process.argv[4] || 390,
      dark = process.argv[5] === 'dark',
      p = await page({ viewport: { width: w, height: 850 }, colorScheme: dark ? 'dark' : 'light' });
    const tag = `${w}${dark ? 'd' : ''}`;
    for (const h of ['home', 'book', 'drill', 'lab', 'log', ...CH.map(c => 'ch-' + c.id)]) {
      await p.evaluate(x => {
        location.hash = x;
      }, h);
      await p.waitForTimeout(40);
      await over(p, h);
      if (/home|drill|ch-05|ch-16|lab|log/.test(h))
        await p.screenshot({ path: `${out}/${h}-${tag}.png`, fullPage: !/ch-/.test(h) });
    }
    const [nth, of] = (process.argv[6] || '1/1').split('/').map(Number);
    for (const q of QS.filter((_, i) => i % of === nth - 1)) {
      await p.evaluate(id => {
        localStorage.setItem('fed-run', '1');
        const b = document.createElement('button');
        b.dataset.do = 'one';
        b.dataset.q = id;
        document.querySelector('#main').append(b);
        b.click();
      }, q.id);
      await p.waitForSelector('#answer');
      await p.waitForFunction(() => [...document.images].every(i => i.complete));
      await over(p, q.id + ' 前');
      await p.click('#giveup');
      await p.waitForSelector('#verdict');
      await over(p, q.id + ' 後');
      const broken = await p.evaluate(() => [...document.images].filter(i => !i.complete || !i.naturalWidth).length);
      if (broken) bad.push(q.id + ': 開けない画像');
      const raw = (await p.innerText('.quiz')).match(/\{\w\w:|!\[|\|---|(?<![*/])\*\*(?!\*)|¦|;;|⏎/);
      if (raw) bad.push(`${q.id}: 記号がそのまま出ている ${raw[0]}`);
      if (/^(05-2|2026A6|2026B4|2026B6|2025B5|2024B5|2024A1|2023B5|2025B6)$/.test(q.id))
        await p.screenshot({ path: `${out}/q${q.id}-${tag}.png`, fullPage: true });
    }
  }
  console.log(
    part,
    process.argv.slice(4).join(' '),
    bad.length ? [...new Set(bad)].slice(0, 60).join('\n') : '問題なし',
  );
  await b.close();
  srv.close();
  process.exit(bad.length ? 1 : 0);
})().catch(e => {
  console.log('NG', e.message.slice(0, 900), e.stack.match(/page\.js:\d+:\d+/)?.[0]);
  process.exit(1);
});
