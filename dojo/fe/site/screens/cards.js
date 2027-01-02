// 用語カード
import { $, main, shuffle } from '../dom.js';
import { C, T, TERMS, dueTerms, graded, prefs, setRec, store, tRec } from '../learn.js';
import { ACT, go, onKeys } from '../nav.js';
import { esc } from '../inline.js';
import { Trail } from '../trail.js';
import { drill } from './drill.js';

let K = null;
function startCards(c) {
  const fresh = c ? TERMS.filter(t => t.c === c) : dueTerms().slice(0, 30);
  K = {
    list: (fresh.length ? fresh : TERMS.filter(t => !tRec(t)).slice(0, 10)).map(t => t.id),
    i: 0,
    open: false,
    again: new Set(),
    hist: [],
    title: c ? `第${c}章の用語` : fresh.length ? '用語の復習' : '新しい用語',
  };
  if (!K.list.length)
    K.list = shuffle(TERMS)
      .slice(0, 10)
      .map(t => t.id);
  go('cards');
}
export function cards() {
  if (!K) return drill();
  const t = T[K.list[K.i]];
  if (K.hist.length)
    Trail.set('前の用語', () => {
      // 前の用語の評価を取り消して、選び直せるようにする
      const h = K.hist.pop();
      const p = T[K.list[--K.i]];
      if (h.pushed) {
        K.again.delete(K.list.length - 1);
        K.list.pop();
      }
      if (h.set) setRec('t', p.c, p.id, h.rec);
      K.open = true;
      K.at = 0;
      cards();
    });
  else Trail.set();
  if (!t) {
    main.innerHTML = `<div class="wrap quiz"><h1>終わりました</h1><p class="lead">${K.list.length - K.again.size}語を確かめました。</p><div class="acts"><a class="btn main" href="#home">ホームへ</a><a class="btn" href="#drill">問題を選ぶ</a></div></div>`;
    onKeys(null);
    return;
  }
  const flip = prefs().flip;
  const G = [
    [1, '忘れていた', 'もう一度'],
    [2, 'あいまい', ''],
    [3, '思い出せた', ''],
    [4, 'かんたん', ''],
  ];
  const ivl = g => {
    const s = graded(tRec(t), g).S;
    return s < 1 ? '今日か明日' : `約${Math.round(s)}日後`;
  };
  main.innerHTML = `<div class="wrap quiz"><div class="qhead"><b>${esc(K.title)}</b><span>${K.i + 1} / ${K.list.length}語</span><div class="prog"><i style="width:${(K.i / K.list.length) * 100}%"></i></div><label class="chk"><input type="checkbox" id="flip" ${flip ? 'checked' : ''}>意味から用語を答える</label></div>
    ${flip ? `<p class="def">${esc(t.d)}</p>` : `<div class="term">${esc(t.w)}</div>`}
    ${K.open ? `${flip ? `<div class="term">${esc(t.w)}</div>` : `<p class="def">${esc(t.d)}</p>`}<p><a href="#ch-${t.c}">第${t.c}章 ${esc(C[t.c].t)}</a></p><div class="grades">${G.map(([g, l, n]) => `<button class="btn" data-g="${g}">${l}<small>${n || ivl(g)}</small></button>`).join('')}</div>` : `<div class="acts"><button class="btn main" id="open">${flip ? '用語' : '意味'}を見る</button></div>`}</div>`;
  $('#flip').onchange = e => {
    store.put('prefs', { ...prefs(), flip: e.target.checked });
    K.open = false;
    cards();
  };
  const open = () => {
    K.open = true;
    K.at = Date.now();
    cards();
    main.querySelector('[data-g="3"]').focus({ preventScroll: true });
  };
  const grade = g => {
    if (Date.now() - K.at < 250) return;
    const set = !K.again.has(K.i);
    K.hist.push({ set, rec: tRec(t) && structuredClone(tRec(t)), pushed: g === 1 });
    if (set) setRec('t', t.c, t.id, graded(tRec(t), g));
    if (g === 1) {
      K.list.push(t.id);
      K.again.add(K.list.length - 1);
    }
    K.i++;
    K.open = false;
    cards();
    $('#open')?.focus({ preventScroll: true });
  };
  if ($('#open')) $('#open').onclick = open;
  main.querySelectorAll('[data-g]').forEach(b => (b.onclick = () => grade(+b.dataset.g)));
  onKeys(e => {
    if (!K.open && (e.key === 'Enter' || e.key === ' ') && !e.target.closest('input')) {
      e.preventDefault();
      open();
    } else if (K.open && /^[1-4]$/.test(e.key)) grade(+e.key);
  });
}

export const hasCards = () => !!T[K?.list[K.i]];
export const resetCards = () => {
  K = null;
};
ACT.terms = b => startCards(b.dataset.c);
