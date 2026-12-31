{
  const $ = (s, r = document) => r.querySelector(s), view = $('#view'), q = $('#q');
  const UNKNOWN = [['ふるさと納税のワンストップ特例の、申請書の締め切り日（全国共通かどうか）', 'pay-furusato'], ['所得税の確定申告がいらない副業の、住民税の申告', 'pay-kakutei'], ['親の健康保険に入っていた人が、就職したときの書類', 'join-kokuho'], ['敷金・礼金の月数の上限が、民法と借地借家法のほかにあるか', 'home-cost'], ['壁紙の張り替えの相場', 'home-exit']];

  /* 入力した数字は、この端末のブラウザにだけ残す */
  const KEY = 'kurashi.calc.v1'; let mem = {};
  try { mem = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { mem = {}; }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(mem)); } catch { /* 保存できない設定でも計算は続ける */ } };
  const num = s => { const n = parseFloat(String(s).normalize('NFKC').replace(/[,\s円]/g, '').replace(/[−ー–]/g, '-')); return Number.isFinite(n) ? n : 0; };
  const start = d => d === 'today' ? today() : d, signed = (F, n) => F.id === 'saving' && n === 'rate';
  function values(F) {
    const m = mem[F.id] || {}, o = {};
    for (const [n, , k, d] of F.f) {
      const raw = n in m ? m[n] : start(d);
      o[n] = k === 'yen' || k === 'num' ? (signed(F, n) ? num(raw) : Math.min(1e10, Math.max(0, num(raw)))) : raw;
      if (k === 'pref' && !(o[n] in RATES.health.pref)) o[n] = d;
    }
    return o;
  }

  /* 部品 */
  const text = s => E(s).replace(/未確認/g, '<strong class="un">未確認</strong>').replace(/^予定：/, '<strong>予定：</strong>');
  const amount = v => `<b${/^−/.test(v) ? ' class="neg"' : ''}>${text(v)}</b>`;
  const example = x => `<figure class="ex"><figcaption>${text(x.t)}</figcaption><ul>${x.r.map((r, i) => `<li${i === x.r.length - 1 && !x.flat ? ' class="sum"' : ''}><span>${text(r[0])}${r[2] ? `<small>${text(r[2])}</small>` : ''}</span>${amount(r[1])}</li>`).join('')}</ul>${x.n ? `<p>${text(x.n)}</p>` : ''}</figure>`;
  const bars = x => { const top = Math.max(...x.r.map(r => r[1])); return `<figure class="bars"><figcaption>${text(x.t)}</figcaption><ul>${x.r.map(r => `<li><span>${text(r[0])}</span><i><u style="width:${(r[1] / top * 100).toFixed(1)}%"></u></i><b>${text(r[2])}</b></li>`).join('')}</ul>${x.n ? `<p>${text(x.n)}</p>` : ''}</figure>`; };
  const pairs = (c, L) => `<dl class="${c}">${L.map(([a, b]) => `<div><dt>${text(a)}</dt><dd>${text(b)}</dd></div>`).join('')}</dl>`;
  const block = b => typeof b === 'string' ? `<p>${text(b)}</p>` : b.h ? `<h3>${E(b.h)}</h3>` : b.ul ? `<ul>${b.ul.map(x => `<li>${text(x)}</li>`).join('')}</ul>`
    : b.ol ? `<ol class="steps">${b.ol.map(x => `<li>${text(x)}</li>`).join('')}</ol>` : b.w ? pairs('words', b.w) : b.tl ? pairs('tl', b.tl) : b.ex ? example(b.ex()) : b.bars ? bars(b.bars()) : b.q ? `<figure class="letter"><figcaption>${text(b.t)}</figcaption>${b.q.map(x => `<p>${text(x)}</p>`).join('')}</figure>`
    : `<div class="scroll"><table><thead><tr>${b.t[0].map(c => `<th scope="col">${E(c)}</th>`).join('')}</tr></thead><tbody>${b.t.slice(1).map(r => `<tr>${r.map(c => `<td>${text(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  const src = (s, a, d) => `<details class="src"><summary>出典 ${s.length}件<span>${E(a)}（${E(d.replace(/-0?/g, '/'))}に確認）</span></summary><ul>${s.map(k => `<li>${E(SOURCES[k][0])}「<a href="${E(SOURCES[k][2])}" target="_blank" rel="noopener">${E(SOURCES[k][1])}</a>」</li>`).join('')}</ul></details>`;
  const form = id => FORMS.find(f => f.id === id), item = id => ITEMS.find(i => i.id === id);
  const row = (h, t, d) => `<li><a href="#${h}"><b>${E(t)}</b><span>${E(d)}</span></a></li>`;

  function slip() {
    const F = form('net'), v = values(F), r = CALC.takeHome(v), own = mem.net && Object.keys(mem.net).length;
    const m = v.base + v.commute - r.monthSocial - r.monthTax - r.monthResident;
    const L = (h, t, x, neg) => `<li><a href="#${h}"><span>${t}</span><b>${neg && Math.round(x) ? '−' : ''}${yen(x)}</b></a></li>`;
    return `<section class="slip" aria-label="給与明細"><header><h2>給与明細</h2><small>${own ? '計算欄に入れた数字' : `例：月給${yen(v.base / 1e4)}万円、${v.pref}、入社1年目`}</small></header>
      <h3>支給</h3><ul>${L('pay-slip', '基本給など', v.base)}${L('pay-commute', '通勤手当', v.commute)}</ul>
      <h3>控除</h3><ul>${L('pay-shaho', '健康保険料', r.month.health, 1)}${L('pay-shaho', '子ども・子育て支援金', r.month.support, 1)}${L('pay-shaho', '厚生年金保険料', r.month.pension, 1)}${L('pay-koyou', '雇用保険料', r.month.employment, 1)}${L('pay-tax', '所得税（1か月の平均）', r.monthTax, 1)}${L('pay-jumin', '住民税', r.monthResident, 1)}</ul>
      <p class="net"><span>手取り（めやす）</span><b>${yen(m)}円</b></p>
      <a class="go" href="#calc-net">自分の給料で計算する</a></section>`;
  }

  function home() {
    view.innerHTML = `<div class="hero"><div class="wrap"><div><h1>場面から探す</h1>
      <ul class="scenes">${SCENES.map(s => `<li><a href="#scene-${s.id}"><b>${E(s.t)}</b><span>${E(s.d)}</span></a></li>`).join('')}</ul></div>${slip()}</div></div>
      <section class="sec"><div class="wrap"><h2>計算欄</h2><p>入れた数字はこの端末にだけ残り、どこにも送りません。</p><ul class="rows">${FORMS.map(f => row('calc-' + f.id, f.t, f.d)).join('')}</ul></div></section>
      <section class="sec t"><div class="wrap about"><h2>未確認のこと</h2><p>公式ページで確かめられなかったので、本文に「未確認」と書いています。</p><ul>${UNKNOWN.map(([t, h]) => `<li><a href="#${h}">${E(t)}</a></li>`).join('')}</ul></div></section>`;
  }

  function scene(s) {
    const L = ITEMS.filter(i => i.sc === s.id);
    view.innerHTML = `<div class="wrap page"><a class="back" href="#home">場面の一覧へ</a><h1>${E(s.t)}</h1><div class="cols"><ul class="toc">${L.map(i => `<li><a href="#${i.id}">${E(i.t)}</a></li>`).join('')}</ul><div>${L.map(i => `<article class="it" id="${i.id}"><h2>${E(i.t)}</h2>
      <p class="lead">${text(i.c)}</p>${i.when || i.to ? `<dl>${i.when ? `<dt>いつ</dt><dd>${text(i.when)}</dd>` : ''}${i.to ? `<dt>どこへ</dt><dd>${text(i.to)}</dd>` : ''}</dl>` : ''}
      <div class="body">${i.b.map(block).join('')}${i.calc ? `<p><a class="btn s" href="#calc-${i.calc}">計算欄：${E(form(i.calc).t)}</a></p>` : ''}</div>${src(i.s, i.a, i.d)}</article>`).join('')}</div></div>
      <nav aria-label="ほかの場面"><h2 class="sub" style="margin-top:36px">ほかの場面</h2><div class="other">${SCENES.filter(x => x !== s).map(x => `<a href="#scene-${x.id}">${E(x.t)}</a>`).join('')}</div></nav></div>`;
    /* 読んでいる項目を、横の目次で示す */
    const links = [...view.querySelectorAll('.toc a')], heads = [...view.querySelectorAll('.it')];
    const mark = () => { let k = 0; heads.forEach((h, i) => { if (h.getBoundingClientRect().top < 160) k = i; }); links.forEach((a, i) => i === k ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current')); };
    onscroll = mark; mark();
  }

  function calcs() {
    view.innerHTML = `<div class="wrap page"><h1>計算欄</h1><p>入れた数字はこの端末にだけ残り、どこにも送りません。</p><ul class="rows">${FORMS.map(f => row('calc-' + f.id, f.t, f.d)).join('')}</ul></div>`;
  }

  /* 棒グラフ。rows: [横の値, 系列1, 系列2…] を下から積む */
  let pending = null;
  window.chart = c => { pending = c; return '<div class="chart"></div>'; };
  function draw(box, c) {
    const W = Math.max(240, box.clientWidth), H = 210, l = 68, b = 26, t = 8, max = Math.max(1, ...c.rows.map(r => r.slice(1).reduce((a, x) => a + x, 0)));
    const p = Math.pow(10, Math.floor(Math.log10(max))), top = [1, 1.5, 2, 3, 4, 5, 6, 8, 10].find(k => k * p >= max * .999) * p, y = v => t + (H - b - t) * (1 - v / top);
    const step = (W - l) / c.rows.length, w = Math.max(2, Math.min(24, step - 2)), man = v => v >= 1e4 ? (v / 1e4).toLocaleString('ja-JP') + '万円' : yen(v) + '円';
    const every = Math.ceil(c.rows.length / Math.max(3, Math.floor((W - l) / 70)));
    let s = [0, .5, 1].map(k => `<line x1="${l}" x2="${W}" y1="${y(top * k)}" y2="${y(top * k)}" stroke="var(--line)"/><text x="${l - 6}" y="${y(top * k) + 4}" text-anchor="end">${man(top * k)}</text>`).join('');
    c.rows.forEach((r, i) => {
      let base = 0; const x = l + step * i + (step - w) / 2;
      c.series.forEach(([, col], j) => { const v = r[j + 1]; if (v <= 0) return; const y1 = y(base + v), gap = r[j + 2] > 0 ? 2 : 0; s += `<rect x="${x}" y="${y1 + (j ? 0 : gap)}" width="${w}" height="${Math.max(1, y(base) - y1 - (j ? 0 : gap))}" fill="var(--${col})"/>`; base += v; });
      if (i % every === 0) s += `<text x="${x + w / 2}" y="${H - 6}" text-anchor="middle">${E(r[0])}</text>`;
    });
    box.innerHTML = `<p class="cap">${E(c.name)}<span style="font-weight:400">（横は${E(c.axis)}）</span></p>${c.series.length > 1 ? `<div class="leg">${c.series.map(([n, col]) => `<span><i style="background:var(--${col})"></i>${E(n)}</span>`).join('')}</div>` : ''}
      <div style="position:relative"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${E(c.name)}。数字は下の表にあります">${s}</svg><div class="tip" hidden></div></div>
      <details><summary>数字を表で見る</summary><div><table><tr><th></th>${c.series.map(x => `<th>${E(x[0])}</th>`).join('')}</tr>${c.rows.map(r => `<tr><td>${E(c.x(r[0]))}</td>${r.slice(1).map(v => `<td>${yen(v)}円</td>`).join('')}</tr>`).join('')}</table></div></details>`;
    const svg = $('svg', box), tip = $('.tip', box);
    svg.onpointermove = e => {
      const px = e.clientX - svg.getBoundingClientRect().left, r = c.rows[Math.floor((px - l) / step)]; if (!r || px < l) { tip.hidden = true; return; }
      tip.innerHTML = `${E(c.x(r[0]))}<br>${c.series.map(([n], j) => `<b>${yen(r[j + 1])}円</b> ${E(n)}`).join('<br>')}`; tip.hidden = false;
      tip.style.left = Math.min(W - tip.offsetWidth, Math.max(0, px - tip.offsetWidth / 2)) + 'px';
    };
    svg.onpointerleave = () => { tip.hidden = true; };
  }

  let redraw = null;
  function calc(F) {
    const v = values(F), m = mem[F.id] || {};
    const field = ([n, t, k, d, u, h, opt]) => {
      const id = `${F.id}-${n}`, hint = h ? `<span class="h">${E(h)}</span>` : '', cur = n in m ? m[n] : start(d);
      if (k === 'check') return `<label class="ck" for="${id}"><input type="checkbox" id="${id}" data-n="${n}"${cur ? ' checked' : ''}><span>${E(t)}</span>${hint}</label>`;
      const o = k === 'pref' ? Object.keys(RATES.health.pref).map(p => [p, p]) : opt && opt();
      const el = o ? `<select id="${id}" data-n="${n}">${o.map(([a, b]) => `<option value="${E(a)}"${String(v[n]) === a ? ' selected' : ''}>${E(b)}</option>`).join('')}</select>`
        : `<input id="${id}" data-n="${n}" type="${k === 'date' ? 'date' : 'text'}"${k === 'date' ? '' : ` inputmode="${signed(F, n) ? 'text' : 'decimal'}" autocomplete="off"`} value="${E(k === 'yen' && num(cur) ? yen(num(cur)) : cur)}">`;
      return `<div><label for="${id}">${E(t)}${hint}</label><div class="in">${el}${u ? `<span>${E(u)}</span>` : ''}</div></div>`;
    };
    view.innerHTML = `<div class="wrap page"><a class="back" href="#calc">計算欄の一覧へ</a><div class="phead"><h1>計算欄：${E(F.t)}</h1><p>${E(F.d)}</p></div>
      <div class="calc"><form class="f">${F.f.map(field).join('')}<div class="keep"><p>入れた数字はこの端末のブラウザにだけ残り、どこにも送りません。</p><button type="button" class="btn s" id="reset">入れた数字を消して例に戻す</button></div><a class="bar" href="#"></a></form><div><div class="out" aria-live="polite"></div></div></div>
      <section class="pre"><h2 class="sub">計算の前提（答えはめやす）</h2><ul>${F.pre.map(p => `<li>${text(p)}</li>`).join('')}</ul>${src(F.s, F.a, '2026-12-31')}
      <h2 class="sub" style="margin-top:24px">関係する項目</h2><div class="other">${F.it.map(i => `<a href="#${i}">${E(item(i).t)}</a>`).join('')}</div></section></div>`;
    const out = $('.out', view), fm = $('form.f', view), bar = $('.bar', view);
    bar.onclick = e => { e.preventDefault(); e.stopPropagation(); out.scrollIntoView({ block: 'start' }); };
    const go = () => { pending = null; redraw = null; out.innerHTML = F.run(values(F)); const a = $('.cap', out), g = $('.big', out); bar.innerHTML = `<span>${a ? a.innerHTML : '答え'}</span><b>${g ? g.innerHTML : ''}</b>`; const c = pending, box = $('.chart', out); if (c && box) { redraw = () => draw(box, c); redraw(); } };
    fm.onsubmit = e => e.preventDefault();
    fm.oninput = e => { const n = e.target.dataset.n; if (!n) return; (mem[F.id] = mem[F.id] || {})[n] = e.target.type === 'checkbox' ? e.target.checked : e.target.value; save(); go(); };
    fm.addEventListener('focusout', e => { const f = F.f.find(x => x[0] === e.target.dataset.n); if (f && f[2] === 'yen' && e.target.value.trim()) e.target.value = yen(Math.max(0, num(e.target.value))); });
    $('#reset', view).onclick = () => { delete mem[F.id]; save(); calc(F); $('#reset', view).focus(); };
    go();
  }
  let last = innerWidth;
  addEventListener('resize', () => { if (innerWidth !== last) { last = innerWidth; redraw && redraw(); } });

  /* 検索。ひらがな・カタカナ、全角・半角の違いはそろえる */
  const norm = s => s.normalize('NFKC').toLowerCase().replace(/[\u30a1-\u30f6]/g, c => String.fromCharCode(c.charCodeAt(0) - 96)).replace(/[,\u200b]/g, '');
  const flat = b => typeof b === 'string' ? b : b.h || b.q?.join(' ') || (b.ul || b.ol)?.join(' ') || (b.w || b.tl || b.t)?.flat().join(' ') || (f => f.t + ' ' + f.r.flat().join(' ') + ' ' + (f.n || ''))((b.ex || b.bars)());
  const INDEX = [...ITEMS.map(i => ({ h: i.id, t: i.t, d: i.c, f: [i.t, i.k, i.c + ' ' + (i.when || '') + ' ' + (i.to || ''), i.b.map(flat).join(' ')] })), ...FORMS.map(f => ({ h: 'calc-' + f.id, t: '計算欄：' + f.t, d: f.d, f: [f.t + ' 計算', f.k, f.d, ''] }))].map(x => ({ ...x, f: x.f.map(norm) }));
  function search(s) {
    const w = norm(s).split(/\s+/).filter(Boolean);
    const hit = INDEX.map(x => ({ x, p: w.reduce((a, k) => { const n = [12, 7, 3, 1].reduce((c, g, i) => c + (x.f[i].includes(k) ? g : 0), 0); return n && a >= 0 ? a + n : -1; }, 0) })).filter(r => r.p > 0).sort((a, b) => b.p - a.p);
    view.innerHTML = `<div class="wrap page"><h1>「${E(s)}」${hit.length ? hit.length + '件' : ''}</h1>${hit.length ? '' : '<p>この言葉をふくむ項目はありません。場面の一覧から探せます。</p>'}<ul class="rows">${(hit.length ? hit.map(r => row(r.x.h, r.x.t, r.x.d)) : SCENES.map(x => row('scene-' + x.id, x.t, x.d))).join('')}</ul></div>`;
  }

  let shown = '';
  function route() {
    const h = location.hash.slice(1) || 'home', i = item(h), s = SCENES.find(x => 'scene-' + x.id === h) || (i && SCENES.find(x => x.id === i.sc)), F = FORMS.find(f => 'calc-' + f.id === h);
    const key = s ? 'scene-' + s.id : F || h === 'calc' ? h : 'home';
    if (key !== shown) { redraw = null; onscroll = null; s ? scene(s) : F ? calc(F) : h === 'calc' ? calcs() : home(); shown = key; }
    document.title = (i ? i.t + ' - ' : s ? s.t + ' - ' : F ? F.t + ' - ' : h === 'calc' ? '計算欄 - ' : '') + '暮らしとお金';
    if (i) document.getElementById(h).scrollIntoView({ behavior: 'instant' }); else scrollTo({ top: 0, behavior: 'instant' });
  }
  /* 狭い画面では、検索欄を「探す」で開く */
  const opener = $('#open'), openFind = on => { $('.top').classList.toggle('finding', on); opener.setAttribute('aria-expanded', on); opener.textContent = on ? '閉じる' : '探す'; };
  opener.onclick = () => { const on = opener.getAttribute('aria-expanded') !== 'true'; openFind(on); if (on) q.focus(); else if (q.value) { q.value = ''; q.dispatchEvent(new Event('input')); } };
  addEventListener('hashchange', () => { q.value = ''; openFind(false); route(); });
  /* いま開いているのと同じリンクを押したときは hashchange が起きないので、ここで開き直す */
  document.addEventListener('click', e => { const a = e.target.closest('a[href^="#"]'); if (a && a.getAttribute('href') === (location.hash || '#home')) { e.preventDefault(); q.value = ''; Trail.set(); if (shown === 'search') shown = ''; route(); } });
  q.addEventListener('input', () => { const s = q.value.trim(); if (s) { shown = 'search'; redraw = null; onscroll = null; search(s); scrollTo(0, 0); Trail.set('戻る', () => { q.value = ''; Trail.set(); route(); }); } else if (shown === 'search') { Trail.set(); route(); } });
  /* 検索の結果から項目を開いたあと「戻る」を押すと、同じ言葉の結果に戻る */
  Trail.save = () => shown === 'search' ? q.value : ''; Trail.restore = s => { if (s) { openFind(true); q.value = s; q.dispatchEvent(new Event('input')); } };
  $('#find').addEventListener('submit', e => { e.preventDefault(); q.blur(); });
  route();
}
