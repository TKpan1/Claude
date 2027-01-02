// いくつかの画面で使う表示の部品
import {
  C,
  CH,
  Q,
  YEARS,
  count,
  era,
  isAm,
  level,
  nameOf,
  partOf,
  qRec,
  rightOf,
  secOf,
  store,
  yearQs,
} from './learn.js';
import { go } from './nav.js';
import { mountRunner } from './runner.js';
import { IMG, esc, inline, picture } from './inline.js';

export const source = q =>
  `<p class="src">${q.y ? `出典：${era(q.y)} 基本情報技術者試験 ${partOf(q.k)}${q.k === 'M' ? '' : ' 公開問題'} 問${q.n}（図の配置と改行は、画面に合わせて変えています）` : 'このアプリで作った確認問題です。過去問ではありません。'}</p>`;
// 解説や問題の中の擬似言語を、動かせる部品に置き換える
const toLab = (src, call) => {
  store.put('lab', { src, call });
  go('lab');
};
export const mountAll = (el, runs) =>
  el.querySelectorAll('.runner').forEach(x => mountRunner(x, runs[+x.dataset.run], { toLab }));

// ---- 解いた様子 ----
export const LEGEND =
  '<p class="legend"><span><i></i>まだ</span><span><i class="l0"></i>忘れかけ</span><span><i class="l1"></i>あやしい</span><span><i class="l2"></i>だいたい</span><span><i class="l3"></i>覚えている</span></p>';
export const dots = qs => qs.map(q => `<i class="${level(qRec(q))}"></i>`).join('');
const yearRow = y =>
  `<div class="year"><b>${era(y)}</b><div class="dots" aria-hidden="true">${dots(yearQs(y, 'A'))}<i class="gap"></i>${dots(yearQs(y, 'B'))}</div>${['A', 'B'].map(k => `<button class="btn s" data-do="year" data-y="${y}" data-k="${k}" aria-label="${era(y)} 科目${k}を解く">科目${k} ${count(yearQs(y, k))}/${yearQs(y, k).length}</button>`).join('')}</div>`;
const amRow = y =>
  `<div class="year am"><b>${era(y)}</b><div class="dots many" aria-hidden="true">${dots(yearQs(y))}</div><button class="btn s" data-do="year" data-y="${y}" data-k="M" aria-label="${era(y)} 午前を解く">午前 ${count(yearQs(y))}/${yearQs(y).length}</button></div>`;
export const yearList = () =>
  `<div class="years"><h3>科目A・科目B</h3>${YEARS()
    .filter(y => !isAm(y))
    .map(yearRow)
    .join(
      '',
    )}<h3>午前</h3><p class="muted">令和元年度までの試験です。IPA は、今の科目Aの出題範囲を「午前試験に準じる」としています。</p>${YEARS().filter(isAm).map(amRow).join('')}</div>`;
export const groups = () => [...new Set(CH.map(c => c.g))].map(g => [g, CH.filter(c => c.g === g)]);

// ---- 選択肢 ----
export const LETTER = 'アイウエオカキクケコ';
export const KEYS = '1234567890';
// 空欄のあるプログラムは、答えるまで動かせない形で出す
export const plainQ = t => t.replace(/```pseudo run=[^\n]*/g, '```pseudo');
const choiceBody = (q, t) => {
  const m = t.match(IMG);
  const v = t.split(' ¦ ');
  return m
    ? picture(m)
    : q.cols && v.length > 1
      ? `<span class="pair">${v.map((x, i) => `<span><small>${esc(q.cols[i])}</small>${inline(x)}</span>`).join('')}</span>`
      : `<span>${inline(t)}</span>`;
};
export function choicesHtml(q, order, st) {
  const right = rightOf(q);
  return `<div class="choices" role="group" aria-label="選択肢">${order
    .map((k, i) => {
      const [t, w] = q.ch[k];
      const cls = st.done ? (k === right ? ' right' : st.pick === k ? ' wrong' : '') : st.pick === k ? ' pick' : '';
      return `<button class="ch${cls}" data-k="${k}" ${st.done ? 'disabled' : `aria-pressed="${st.pick === k}"`}><i>${LETTER[i]}</i>${choiceBody(q, t)}${st.done && (w || k === right || st.pick === k) ? `<em>${k === right ? '正解。' : st.pick === k ? 'あなたの答え。' : ''}${inline(w)}</em>` : ''}</button>`;
    })
    .join('')}</div>`;
}

// ---- 間違えた問題の一覧 ----
const headline = q => {
  const t =
    (q.y ? nameOf(q) + '　' : '') +
    q.q
      .replace(/```[\s\S]*?```/g, '')
      .replace(/^(\||!\[|:::).*$/gm, '')
      .replace(/^次の(プログラム|記述)中の.*$/m, '')
      .replace(/~/g, '')
      .replace(/\{\w\w:|\}/g, '')
      .replace(/\/\//g, '/')
      .replace(/[`*]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  return t.length > 60 ? t.slice(0, 60) + '…' : t;
};
export const missRow = id => {
  const q = Q[id];
  return `<div class="chap"><a href="#ch-${q.c}-${q.s + 1}">${esc(secOf(q)?.h || C[q.c].t)}</a><button class="btn s" data-do="one" data-q="${id}">もう一度</button><span class="muted">${esc(headline(q))}</span></div>`;
};
