// 実行の記録を1手ずつ見せる部品
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// コードの言葉を種類ごとに分ける：コメント、#include など、文字列、流れを決める言葉、そのほかの決まった言葉、標準の部品と自分で作った型、関数名、数
const FLOW = 'break|case|catch|continue|default|delete|do|else|for|if|new|return|switch|throw|try|while';
const WORD = 'alignas|auto|bool|char|class|concept|const|constexpr|double|enum|explicit|false|final|float|friend|inline|int|long|mutable|namespace|noexcept|nullptr|operator|override|private|protected|public|requires|short|signed|sizeof|static|static_cast|struct|template|this|true|typename|unsigned|using|virtual|void';
const TOK = new RegExp([String.raw`(//[^\n]*)`, String.raw`(#\w+)`, String.raw`("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|(?<=#include )<\w+>)`, String.raw`\b(${FLOW})\b`, String.raw`\b(${WORD})\b`,
  String.raw`(\bstd::\w+\b(?!\()|\b[A-Z]\w*\b(?!\())`, String.raw`((?:\bstd::)?\b[A-Za-z_]\w*(?=\())`, String.raw`\b(\d[\d.]*)\b`].join('|'), 'g');
const KIND = ['', 'c', 'q', 's', 'q', 'k', 't', 'f', 'n'];
function paint(code) {
  let out = '', at = 0;
  for (const m of code.matchAll(TOK)) {
    out += esc(code.slice(at, m.index)) + `<span class="${KIND[m.findIndex((x, i) => i && x != null)]}">${esc(m[0])}</span>`;
    at = m.index + m[0].length;
  }
  return out + esc(code.slice(at));
}

const Mem = {
  // 値を文字だけで表す。前の手と比べて、変わった所を見つけるために使う
  text(n) { return n.lb ? n.lb + (n.n ?? '') + (n.c ?? '') : n.f ? '' : n.e ? '' : n.v ?? ''; },
  flat(st) {
    const m = {};
    const go = (k, n) => {
      m[k] = this.text(n);
      (n.f || []).forEach(([a, b]) => go(k + '.' + a, b)); (n.e || []).forEach((b, i) => go(k + '[' + i, b));
    };
    st.s.forEach((f, i) => f.v.forEach(([a, , n]) => go(i + f.f + '/' + a, n)));
    st.h.forEach(h => h.v ? go(h.m, h.v) : h.e.forEach((n, i) => go(h.m + '[' + i, n)));
    return m;
  },
  node(n, key, old) {
    const ch = old && key in old && old[key] !== this.text(n) ? ' ch' : '', id = n.i ? ` data-i="${n.i}"` : '';
    if (n.lb) {
      const none = n.lb === 'nullptr' || n.lb === '空' || n.lb.startsWith('もう無い');
      const word = n.lb === 'nullptr' ? 'nullptr' : n.lb === '空' ? '中身なし' : '→ ' + n.lb;
      const more = n.k === 'vec' && n.lb !== '空' ? `${n.n}個（${n.c}個まで入る）` : n.k === 'sptr' && n.lb !== 'nullptr' ? `持ち主${n.n}人` : n.k === 'ref' ? 'もう1つの名前' : n.lb === 'nullptr' ? '指す先なし' : '';
      return `<span${id}><span class="x p${none ? ' z' : ''}${ch}"${n.to ? ` data-to="${n.to}"` : ''}>${esc(word)}</span>${more ? `<span class="more">${more}</span>` : ''}</span>` + (n.f ? this.fields(n, key, old) : '');
    }
    if (n.f) return `<span${id}>${this.fields(n, key, old)}</span>`;
    if (n.e) return `<span class="cells"${id}>${this.cells(n.e, key, old)}</span>`;
    return `<span class="x${ch}"${id}>${esc(n.v ?? '')}</span>`;
  },
  fields(n, key, old) { return n.f.length ? `<span class="sub">${n.f.map(([a, b]) => `<div><span>${esc(a)}</span>${this.node(b, key + '.' + a, old)}</div>`).join('')}</span>` : '<span class="more">値は持たない</span>'; },
  cells(e, key, old) {
    return e.map((n, i) => {
      const k = key + '[' + i, ch = old && (!(k in old) || old[k] !== this.text(n));
      return `<span${ch ? ' class="ch"' : ''}${n.i ? ` data-i="${n.i}"` : ''}${n.to ? ` data-to="${n.to}"` : ''}>${n.lb ? esc((n.lb === 'nullptr' ? '' : '→') + n.lb) : n.f ? this.fields(n, k, old) : esc(n.v ?? '')}</span>`;
    }).join('');
  },
  html(st, old, before) {
    const top = st.s.length - 1, gone = (before?.h || []).filter(h => !st.h.some(x => x.m === h.m)).map(h => h.m);
    const stack = st.s.map((f, i) => `<div class="fr${i === top ? ' on' : ''}"><b>${esc(f.f)}${i === top ? ' <small>実行中</small>' : ''}</b>${f.v.map(([a, t, n]) =>
      `<div class="v"><span class="nm">${esc(a)}<small>${esc(t)}</small></span><span>${this.node(n, i + f.f + '/' + a, old)}</span></div>`).join('') || '<div class="v"><span class="none">変数はありません</span></div>'}</div>`).join('');
    const heap = st.h.map(h => `<div class="hp"${h.i ? ` data-i="${h.i}"` : ''}><b>${h.m} ${esc(h.t)}</b>${h.v ? `<div class="one">${this.node(h.v, h.m, old)}</div>` :
      `<div class="cells">${this.cells(h.e, h.m, old)}${'<span class="free">空き</span>'.repeat(h.free || 0)}</div>`}</div>`).join('');
    return { stack: stack || '<p class="none">動いている関数はありません</p>', heap: (gone.length ? `<p class="gone">${gone.join('と')}を返しました</p>` : '') + (heap || (gone.length ? '' : '<p class="none">何もありません</p>')) };
  },
  arrows(box) {
    const svg = box.querySelector('svg'), o = box.getBoundingClientRect(); let d = '', n = 0;
    box.querySelectorAll('[data-to]').forEach(a => {
      const b = box.querySelector(`[data-i="${a.dataset.to}"]`); if (!b) return;
      const A = a.getBoundingClientRect(), B = b.getBoundingClientRect();
      const x1 = A.right - o.left + 1, y1 = A.top + A.height / 2 - o.top;
      const y2 = B.top + Math.min(B.height / 2, 15) - o.top;
      if (B.left > A.right + 14) {
        const x2 = B.left - o.left - 3, c = Math.max(18, (x2 - x1) / 2);
        d += `<path d="M${x1} ${y1}C${x1 + c} ${y1} ${x2 - c} ${y2} ${x2} ${y2}" marker-end="url(#ah)"/>`;
      } else {
        const col = a.closest('.col').getBoundingClientRect(), x2 = B.right - o.left + 3, out = Math.max(x1, x2, col.right - o.left) + 14 + 5 * (n++ % 3);
        d += `<path d="M${x1} ${y1}C${out} ${y1} ${out} ${y2} ${x2} ${y2}" marker-end="url(#ah)"/>`;
      }
    });
    svg.innerHTML = `<defs><marker id="ah" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L8 4L0 8z" fill="var(--ptr)" stroke="none"/></marker></defs><g fill="none" stroke="var(--ptr)" stroke-width="2">${d}</g>`;
  }
};

function stepper(block, steps, start = 0) {
  const el = document.createElement('section'), L = block.c.split('\n'), last = steps.length - 1, heapUsed = steps.some(s => s.h.length);
  el.className = 'step'; el.setAttribute('aria-label', '1行ずつ動かす: ' + block.t);
  const lines = [];
  L.forEach((l, i) => lines.push(`<div data-l="${i + 1}" style="--in:${l.search(/\S|$/)}"><i>${i + 1}</i>${paint(l) || ' '}</div>`));
  el.innerHTML = `<div class="ttl"><span>${esc(block.t)}</span><small></small></div><div class="grid"><div class="src" tabindex="0" aria-label="コード">${lines.join('')}</div>
    <div><div class="say" aria-live="polite"><small></small><p></p></div>
    <div class="ctl"><button data-a="0">最初</button><button data-a="-1">戻る</button><button class="main" data-a="1">次へ</button><input type="range" min="0" max="${last}" value="0" aria-label="何手目を見るか"></div>
    <div class="mem${heapUsed ? '' : ' solo'}"><svg aria-hidden="true"></svg><div class="col"><h4>スタック（関数の中の変数）</h4><div data-m="s"></div></div>${heapUsed ? '<div class="col"><h4>ヒープ</h4><div data-m="h"></div></div>' : ''}</div>
    <div class="so"><b>ここまでの出力</b><pre></pre></div></div></div>`;
  const $ = q => el.querySelector(q), src = $('.src'), mem = $('.mem'), range = $('input'), say = $('.say p'), cap = $('.say small'); let at = -1;
  const note = st => rich(st.l ? block.n[st.l] || 'この `{ }` が終わります。中で作った変数は、ここで消えます。' : st.h.length ? `プログラムが終わりました。${st.h.map(h => h.m).join('と')}は、\`delete\` されないままでした。` : 'プログラムが終わりました。スタックもヒープも空です。');
  function go(n) {
    n = Math.max(0, Math.min(last, n)); if (n === at) return; at = n;
    const st = steps[n], prev = steps[n - 1], old = prev && Mem.flat(prev), m = Mem.html(st, old, prev);
    src.querySelectorAll('.now,.call').forEach(x => x.className = '');
    st.s.slice(0, -1).forEach(f => src.querySelector(`[data-l="${f.l}"]`)?.classList.add('call'));
    const now = src.querySelector(`[data-l="${st.l}"]`);
    if (now) now.className = 'now';
    follow();
    cap.textContent = st.l ? `これから ${st.l} 行目を実行します` : '終わり';
    say.innerHTML = note(st);
    $('.ttl small').textContent = `${n + 1} / ${steps.length}`; range.value = n;
    $('[data-m=s]').innerHTML = m.stack; if (heapUsed) $('[data-m=h]').innerHTML = m.heap;
    const p = prev && st.o.startsWith(prev.o) ? prev.o : ''; $('.so pre').innerHTML = esc(p) + (st.o.length > p.length ? `<mark>${esc(st.o.slice(p.length))}</mark>` : '') || ' ';
    $('[data-a="0"]').disabled = $('[data-a="-1"]').disabled = n === 0; $('[data-a="1"]').disabled = n === last;
    fit();
  }
  // いちばん長い説明の高さをとっておき、押すたびにボタンが動かないようにする
  function room() { const box = $('.say'), now = say.innerHTML; box.style.minHeight = ''; let h = 0; new Set(steps.map(note)).forEach(t => { say.innerHTML = t; h = Math.max(h, box.offsetHeight); }); say.innerHTML = now; box.style.minHeight = h + 'px'; }
  function follow() { const now = src.querySelector('.now'); if (now && src.scrollHeight > src.clientHeight + 2) src.scrollTop = now.offsetTop - src.clientHeight / 2 + 12; }
  function fit() { if (!mem.clientWidth) return; mem.style.minHeight = Math.max(parseFloat(mem.style.minHeight) || 0, mem.scrollHeight) + 'px'; Mem.arrows(mem); }
  el.addEventListener('click', e => { const a = e.target.closest('[data-a]'); if (a) go(a.dataset.a === '0' ? 0 : at + +a.dataset.a); });
  range.addEventListener('input', () => go(+range.value));
  el.addEventListener('keydown', e => { if (e.target === range || e.target === src && src.scrollWidth > src.clientWidth + 2) return; if (e.key === 'ArrowRight') { go(at + 1); e.preventDefault(); } if (e.key === 'ArrowLeft') { go(at - 1); e.preventDefault(); } });
  let w = 0; const ro = new ResizeObserver(() => { if (mem.clientWidth !== w) { w = mem.clientWidth; mem.style.minHeight = ''; room(); follow(); } fit(); }); ro.observe(mem);
  go(start); return el;
}
// コンパイラの指定や、エラーの英文は色分けしない
const PLAIN = /^-[-\w]|\b(expected|declared|member of|matching function|reference to|constraints|main\.cpp|Segmentation)\b/;
const rich = s => esc(s).replace(/`([^`]+)`/g, (_, c) => `<code${c.length < 17 ? ' class="nw"' : ''}>${(PLAIN.test(c) ? esc : paint)(c.replace(/&(amp|lt|gt|quot|#39);/g, (_, k) => ({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" }[k])))}</code>`).replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>');
