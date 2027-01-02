// 画面の切り替え。画面は PAGES に、ボタンの動作は ACT に登録する（ボタンには data-do="名前" を付ける）
import { flush, main } from './dom.js';
import { Trail } from './trail.js';

export const PAGES = {};
export const ACT = {};
const TAB = { ch: 'book', sums: 'book', quiz: 'drill', cards: 'drill', exam: 'drill' };

// 行き先の名前。#ch-03-2 は第03章の2番目の節
export function route() {
  const h = location.hash.slice(1) || 'home';
  const m = h.match(/^ch-(\d\d)(?:-(\d+))?$/);
  return m ? { p: 'ch', c: m[1], s: +m[2] || 0 } : { p: h };
}
export const go = h => {
  Trail.link();
  if (location.hash === '#' + h) render();
  else location.hash = h;
};

// 画面ごとのキー操作と、1秒ごとの処理。画面が変わると外れる
let keyHandler = null;
let timer = null;
export const onKeys = f => {
  keyHandler = f;
};
export const stopTimer = () => clearInterval(timer);
export const everySecond = f => {
  stopTimer();
  timer = setInterval(f, 1000);
  f();
};

export function render() {
  flush();
  const r = route();
  const tab = TAB[r.p] || (PAGES[r.p] ? r.p : 'home');
  onKeys(null);
  stopTimer();
  Trail.set();
  for (const a of document.querySelectorAll('#nav a'))
    a.hash === '#' + tab ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current');
  (PAGES[r.p] || PAGES.home)(r);
}

addEventListener('hashchange', () => {
  render();
  if (!route().s) scrollTo(0, 0);
});
addEventListener('keydown', e => {
  if (e.isComposing || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
  if (e.target.closest('textarea,select,.runner,input:not([data-key]):not([type=checkbox])')) return;
  keyHandler?.(e);
});
main.addEventListener('click', e => {
  const b = e.target.closest('[data-do]');
  if (b && !b.disabled) ACT[b.dataset.do]?.(b);
});
