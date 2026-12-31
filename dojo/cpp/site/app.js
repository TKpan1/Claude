{
const main = document.getElementById('main'), START = '#include <iostream>\n\nint main() {\n    \n}\n';
let CH = [], TR = {}, live = [];
const LABEL = { run: 'コード', error: 'コンパイルエラーになる', warn: 'コンパイルは通るが、警告が出る', ub: '未定義動作（結果は決まっていない）', text: 'ターミナル' },
  SAID = { error: 'g++ の表示', warn: 'g++ の表示', ub: '検査を付けて動かしたときの表示' };

function code(b) {
  const bad = ['error', 'warn', 'ub'].includes(b.k);
  return `<div class="code${bad ? ' no' : ''}"><div class="bar"><span>${b.k === 'file' ? esc(b.t) : LABEL[b.k]}</span><button data-copy>コピー</button></div>${b.n ? noted(b) : `<pre tabindex="0"${b.ln ? ' class="num"' : ''}><code>${b.k === 'text' ? esc(b.c) : b.ln ? b.c.split('\n').map(l => `<span>${paint(l)}</span>`).join('\n') : paint(b.c)}</code></pre>`}${b.i ? `<div class="out"><b>入力</b><pre>${esc(b.i)}</pre></div>` : ''}${b.o ? `<div class="out"><b>出力</b><pre>${esc(b.o)}</pre></div>` : ''}${b.m ? `<div class="out"><b>${SAID[b.k]}</b><pre${b.ln ? '' : ' class="wrapt"'}>${esc(b.m)}</pre>${b.j ? `<p class="mean"><b>意味</b>${rich(b.j)}</p>` : ''}</div>` : ''}</div>`;
}
// 行ごとの説明が付いたコード。1行を「コード」と「説明」の組にして並べる
function noted(b) {
  return `<div class="noted" role="group" aria-label="説明付きのコード">${b.c.split('\n').map((l, i) => `<div class="ln${b.n[i + 1] ? ' has' : ''}"><code style="--in:${l.search(/\S|$/)}">${paint(l) || ' '}</code>${b.n[i + 1] ? `<span>${rich(b.n[i + 1])}</span>` : ''}</div>`).join('')}</div>`;
}
function blocks(list) {
  return (list || []).map(b => {
    if (b.k === 'p') return `<p>${rich(b.t)}</p>`;
    if (b.k === 'ul') return `<ul>${b.r.map(x => `<li>${rich(x)}</li>`).join('')}</ul>`;
    if (b.k === 'table') return `<div class="scroll"><table><thead><tr>${b.r[0].map(c => `<th>${rich(c)}</th>`).join('')}</tr></thead><tbody>${b.r.slice(1).map(r => `<tr>${r.map(c => `<td>${rich(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
    if (b.k === 'flow') return `<p class="flow">${b.r.map(esc).join(' → ')}</p>`;
    if (b.k === 'trace') return `<div data-trace="${b.id}"></div>`;
    return code(b);
  }).join('');
}
const num = c => +c.id.slice(1), isRead = c => !!Store.get('read-' + c.id)?.on, hasDraft = c => c.tasks.some(t => Store.get('draft-' + t.id)?.t?.trim());
const findTrace = id => CH.flatMap(c => c.s.flatMap(s => s.b)).find(b => b.id === id);

function home() {
  const last = CH.find(c => c.id === Store.get('last')?.c), next = last && !isRead(last) ? last : CH.find(c => !isRead(c)) || CH[0];
  const groups = [...new Set(CH.map(c => c.g))];
  main.innerHTML = `<section class="hero"><div class="wrap"><h1>C++道場</h1><p>コードを1行ずつ動かして、変数とメモリの変化を目で見ながら学ぶ全12章です。</p>
    <a class="btn" href="#${next.id}">${last ? '続きから読む' : '読み始める'}：${num(next)}章 ${esc(next.t)}</a><div data-trace="copymove" data-at="3"></div></div></section>
    <section class="list"><div class="wrap">${groups.map(g => `<h2>${esc(g)}</h2><ol class="rows">${CH.filter(c => c.g === g).map(c => `<li><a href="#${c.id}"><span class="n">${num(c)}</span><b>${esc(c.t)}</b><span class="tag" data-tag="${c.id}"></span><small>${esc(c.aim)}</small></a></li>`).join('')}</ol>`).join('')}</div></section>`;
  const tags = () => CH.forEach(c => { main.querySelector(`[data-tag="${c.id}"]`).textContent = [isRead(c) && '読んだ', hasDraft(c) && '下書きあり'].filter(Boolean).join('・'); });
  tags(); live.push(tags);
}

function chapter(c) {
  const n = num(c), prev = CH[n - 2], next = CH[n];
  main.innerHTML = `<div class="book two"><aside class="side"><nav aria-label="この章の見出し">${c.s.map((s, i) => `<a href="#${c.id}-s${i + 1}">${esc(s.h)}</a>`).join('')}${c.sum ? `<a href="#${c.id}-sum">この章の要点</a>` : ''}<a href="#${c.id}-lang">ほかの言語では</a><a href="#${c.id}-task">書いてみる</a><a href="#${c.id}-words">この章の用語</a></nav></aside>
    <article class="body"><p class="chap">${n}章</p><h1>${esc(c.t)}</h1>${c.why ? `<div class="why">${blocks(c.why)}</div>` : `<p class="note">${esc(c.aim)}</p>`}
    ${c.s.map((s, i) => `<h2 id="${c.id}-s${i + 1}">${esc(s.h)}</h2>${s.x ? '<p class="note skip">最初は飛ばしてよい所です。</p>' : ''}${blocks(s.b)}`).join('')}
    ${c.sum ? `<h2 id="${c.id}-sum">この章の要点</h2>${blocks(c.sum)}` : ''}
    <h2 id="${c.id}-lang">ほかの言語では</h2>${blocks(c.lang)}
    <h2 id="${c.id}-task">書いてみる</h2><p>このページではC++を動かせません。書いたコードは<a href="#try">試し方</a>の環境で動かし、出力を解答例と比べてください。書き方は解答例と違ってもかまいません。</p>
    ${c.tasks.map(t => `<section class="task"><h3>${esc(t.t)}</h3>${blocks(t.q)}
      <label class="note" for="ta-${t.id}">自分のコード（書いた内容は自動で残ります）</label><textarea id="ta-${t.id}" data-draft="${t.id}" spellcheck="false" autocapitalize="off" autocomplete="off" autocorrect="off" placeholder="ここに書く"></textarea>
      <div class="row"><button data-start="${t.id}">書き始めの形を入れる</button><button data-copyta="${t.id}">コピー</button><span class="note" role="status" data-note="${t.id}"></span></div>
      <details><summary>ヒント</summary>${blocks(t.hint)}</details><details><summary>解答例</summary>${blocks(t.answer)}</details><details><summary>間違いの例</summary>${blocks(t.trap)}</details></section>`).join('')}
    <h2 id="${c.id}-words">この章の用語</h2><dl>${c.terms.map(([a, b]) => `<div><dt>${esc(a)}</dt><dd>${esc(b)}</dd></div>`).join('')}</dl>
    <div class="end"><div><button data-read></button></div><div class="row next">${prev ? `<a class="btn" href="#${prev.id}">前：${esc(prev.t)}</a>` : '<span></span>'}${next ? `<a class="btn main" href="#${next.id}">次：${esc(next.t)}</a>` : '<a class="btn main" href="#home">一覧へ</a>'}</div></div></article></div>`;
  if (Store.get('last')?.c !== c.id) Store.set('last', { c: c.id });
  const btn = main.querySelector('[data-read]');
  btn.onclick = () => Store.set('read-' + c.id, { on: !isRead(c) });
  const draw = () => {
    btn.textContent = isRead(c) ? '読んだ印を外す' : 'この章を読んだ'; btn.className = isRead(c) ? '' : 'main';
    c.tasks.forEach(t => {
      const ta = main.querySelector(`[data-draft="${t.id}"]`), v = Store.get('draft-' + t.id)?.t ?? '';
      if (ta.value !== v) { const p = ta.selectionStart, on = document.activeElement === ta; ta.value = v; if (on) ta.setSelectionRange(p, p); }
      main.querySelector(`[data-start="${t.id}"]`).hidden = !!v.trim();
      main.querySelector(`[data-note="${t.id}"]`).textContent = Store.note('draft-' + t.id);
    });
  };
  draw(); live.push(draw); follow(c);
}
// 読んでいる見出しを、横の目次で示す
let watch = null;
function follow(c) {
  watch?.disconnect(); const links = [...main.querySelectorAll('.side a')], heads = links.map(a => document.getElementById(a.hash.slice(1)));
  const mark = () => { let k = -1; heads.forEach((h, i) => { if (h.getBoundingClientRect().top < 140) k = i; }); links.forEach((a, i) => i === k ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current')); };
  watch = new IntersectionObserver(mark, { rootMargin: '-130px 0px -40% 0px', threshold: [0, 1] }); heads.forEach(h => watch.observe(h)); mark();
}

function words() {
  const all = CH.flatMap(c => c.terms.map(([a, b]) => ({ a, b, c }))).sort((x, y) => x.a.replace(/^std::/, '').localeCompare(y.a.replace(/^std::/, ''), 'ja'));
  main.innerHTML = `<div class="book"><article class="body"><h1>用語</h1><p>全12章に出てくる${all.length}語です。</p><dl>${all.map(({ a, b, c }) => `<div><dt>${esc(a)}</dt><dd>${esc(b)} <a href="#${c.id}">${num(c)}章</a></dd></div>`).join('')}</dl></article></div>`;
}
function tryit() {
  main.innerHTML = `<div class="book"><article class="body"><h1>試し方</h1><p>このページではC++を動かせません。オンラインの環境か、手元のパソコンで動かします。</p>
    <h2>オンラインの環境</h2><ul><li><a href="https://wandbox.org/">Wandbox</a>：コードを貼り、コンパイラを選んで実行すると、出力が表示されます。</li><li><a href="https://godbolt.org/">Compiler Explorer</a>：変換後の機械語も見られます。コードを動かすときは、「Output...」の「Execute the code」に印を付けます。</li></ul>
    <p>どちらも外部のサービスです。個人情報や、人に見せられないコードは貼らないでください。</p>
    <h2>手元のパソコン</h2><div class="scroll"><table><thead><tr><th>使っているもの</th><th>入れるもの</th></tr></thead><tbody><tr><td>Windows</td><td>Visual Studio の「C++ によるデスクトップ開発」</td></tr><tr><td>Mac</td><td>ターミナルで <code>xcode-select --install</code>（Clangが入ります）</td></tr><tr><td>Linux（Ubuntu など）</td><td><code>sudo apt install g++</code></td></tr></tbody></table></div>
    <p>Windowsでは、「コンソール アプリ」のプロジェクトを作ります。何も変えないとC++14で動くので、プロジェクトのプロパティの「構成プロパティ」→「全般」→「C++ 言語標準」で、ISO C++20 を選びます。</p><p>MacとLinuxでは、保存した <code>main.cpp</code> を次のように動かします。Macでは <code>g++</code> と打っても、Clangが動きます。</p>${code({ k: 'text', c: 'g++ -std=c++20 -Wall -Wextra -g -fsanitize=address,undefined main.cpp -o app\n./app' })}
    <p>エラーがたくさん出たら、<b>いちばん上</b>から直します。1つの間違いのせいで、続けて何件も出ることがあるからです。</p>
    <h2>確認に使った環境</h2><p>出力を載せたコードは、Linux の g++ 13.3 と Clang 18（どちらも C++20 の指定）で動かし、同じ出力になることを確かめました。エラーと警告の表示は g++ 13.3 のものです。1行ずつの図は、g++ で作ったプログラムを動かした記録から作っています。</p><p>Visual Studio のコンパイラでは確かめていません（未確認）。</p></article></div>`;
}
function find() {
  main.innerHTML = `<div class="book"><article class="body"><h1>探す</h1><p><label for="q">言葉を入れると、解説と用語の中から探します。</label></p><input type="search" id="q" placeholder="例：nullptr、写し、vector" autocomplete="off"><div class="hits" role="region" aria-live="polite" aria-label="結果"></div></article></div>`;
  const q = document.getElementById('q'), box = main.querySelector('.hits');
  const idx = CH.flatMap(c => [...c.s.map((s, i) => ({ to: `${c.id}-s${i + 1}`, h: s.h, w: `${num(c)}章 ${c.t}`, t: s.b.map(b => (b.k === 'p' ? b.t : '') || (b.r ? b.r.flat().join(' ') : '') || [b.c, ...Object.values(b.n || {}), b.j].filter(Boolean).join(' ')).join(' ') })), ...c.terms.map(([a, b]) => ({ to: c.id + '-words', h: a, w: `用語・${num(c)}章`, t: b }))]);
  const run = () => {
    const k = q.value.trim().toLowerCase(); try { sessionStorage.setItem('cpp-q', q.value); } catch {}
    if (!k) { box.innerHTML = ''; return; }
    const hit = idx.filter(x => (x.h + ' ' + x.t).toLowerCase().includes(k)).sort((a, b) => b.h.toLowerCase().includes(k) - a.h.toLowerCase().includes(k));
    box.innerHTML = `<p class="note">${hit.length}件</p>` + hit.slice(0, 40).map(x => {
      const t = x.t.replace(/[`*]/g, ''), i = Math.max(0, t.toLowerCase().indexOf(k)), a = Math.max(0, i - 24), cut = t.slice(a, a + 90), j = cut.toLowerCase().indexOf(k);
      return `<a href="#${x.to}"><b>${esc(x.h)}</b><small>${esc(x.w)}　${a ? '…' : ''}${j < 0 ? esc(cut) : esc(cut.slice(0, j)) + '<mark>' + esc(cut.slice(j, j + k.length)) + '</mark>' + esc(cut.slice(j + k.length))}</small></a>`;
    }).join('');
  };
  try { q.value = sessionStorage.getItem('cpp-q') || ''; } catch {}
  q.oninput = run; run(); q.focus({ preventScroll: true });
}

let shown = '';
function route() {
  const h = location.hash.slice(1), id = h.split('-')[0], c = CH.find(x => x.id === id), page = c ? c.id : ['words', 'try', 'find'].includes(h) ? h : 'home';
  if (page !== shown) {
    live = []; shown = page; c ? chapter(c) : { words, try: tryit, find, home }[page]();
    main.querySelectorAll('[data-trace]').forEach(x => { const b = findTrace(x.dataset.trace); if (b && TR[b.id]) x.replaceWith(stepper(b, TR[b.id], +x.dataset.at || 0)); });
    document.querySelectorAll('.top nav a').forEach(a => a.hash === '#' + page ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
    if (page !== 'find') main.focus({ preventScroll: true });
  }
  const to = c && h !== c.id && document.getElementById(h); to ? to.scrollIntoView() : scrollTo(0, 0);
}
async function copy(btn, text) {
  const was = btn.textContent; try { await navigator.clipboard.writeText(text); btn.textContent = 'コピーしました'; } catch { btn.textContent = 'コピーできません'; }
  setTimeout(() => btn.textContent = was, 1600);
}
main.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if ('copy' in b.dataset) copy(b, [...b.closest('.code').querySelectorAll('.noted code, .bar + pre')].map(x => x.textContent.trimEnd()).join('\n'));
  if (b.dataset.copyta) copy(b, document.getElementById('ta-' + b.dataset.copyta).value);
  if (b.dataset.start) { const ta = document.getElementById('ta-' + b.dataset.start); Store.set('draft-' + b.dataset.start, { t: START }); ta.focus(); ta.setSelectionRange(38, 38); }
});
main.addEventListener('input', e => { const id = e.target.dataset?.draft; if (id) Store.set('draft-' + id, { t: e.target.value }); });
// 改行したときに字下げを引き継ぐ。Tab は空白4つ。Esc を押した後の Tab は、次の部品へ移る
let esced = false;
main.addEventListener('keydown', e => {
  const ta = e.target; if (!ta.dataset?.draft || e.isComposing) return;
  if (e.key === 'Escape') { esced = true; return; }
  let add = '';
  if (e.key === 'Tab' && !e.shiftKey && !esced) add = '    ';
  else if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey) { const l = ta.value.slice(0, ta.selectionStart).split('\n').pop(); add = '\n' + l.match(/^ */)[0] + (/\{\s*$/.test(l) ? '    ' : ''); }
  if (e.key !== 'Shift') esced = false;
  if (!add) return;
  e.preventDefault(); ta.setRangeText(add, ta.selectionStart, ta.selectionEnd, 'end'); ta.dispatchEvent(new Event('input', { bubbles: true }));
});
Store.on(() => live.forEach(f => f()));
addEventListener('hashchange', route);
(async () => {
  try {
    const get = async f => { const r = await fetch(f); if (!r.ok) throw new Error(f); return r.json(); };
    const [d, t] = await Promise.all([get('data.json'), get('traces.json')]);
    CH = d; t.forEach(x => TR[x.id] = x.s); route(); Store.connect();
  } catch { main.innerHTML = '<div class="book"><article class="body"><h1>C++道場</h1><p>内容を読み込めませんでした。通信を確かめてから、ページを開き直してください。</p></article></div>'; }
})();
}
