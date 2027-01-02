// いくつかの画面で使う表示の部品
import {
  C,
  CH,
  Q,
  QS,
  YEARS,
  count,
  era,
  isAm,
  isSample,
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

const origin = q =>
  isSample(q.y)
    ? `基本情報技術者試験（${partOf(q.k)}試験）サンプル問題${q.y === '2022s' ? 'セット' : ''} 問${q.n}、IPA、${q.y === '2022s' ? '2022年12月26日' : '2022年4月25日'}公開`
    : `${era(q.y)} 基本情報技術者試験 ${partOf(q.k)}${q.k === 'M' ? '' : ' 公開問題'} 問${q.n}`;
export const source = q =>
  `<p class="src">${q.y ? `出典：${origin(q)}（図の配置と改行は、画面に合わせて変えています）` : 'このアプリで作った確認問題です。過去問ではありません。'}${q.same ? ` ${nameOf(Q[q.same])}と同じ内容の問題です。` : ''}</p>`;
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
const yearName = y => era(y).replace(/（.+）/, '<span>$&</span>');
const yearRow = y => {
  const kinds = ['A', 'B'].map(k => [k, yearQs(y, k)]).filter(([, qs]) => qs.length);
  return `<div class="year"><b>${yearName(y)}</b><div class="dots${kinds[0][1].length > 26 ? ' many' : ''}" aria-hidden="true">${kinds.map(([, qs]) => dots(qs)).join('<i class="gap"></i>')}</div>${kinds.map(([k, qs]) => `<button class="btn s" data-do="year" data-y="${y}" data-k="${k}" aria-label="${era(y)} 科目${k}を解く">科目${k} ${count(qs)}/${qs.length}</button>`).join('')}</div>`;
};
const amRow = y =>
  `<div class="year am"><b>${era(y)}</b><div class="dots many" aria-hidden="true">${dots(yearQs(y))}</div><button class="btn s" data-do="year" data-y="${y}" data-k="M" aria-label="${era(y)} 午前を解く">午前 ${count(yearQs(y))}/${yearQs(y).length}</button></div>`;
export const yearList = () =>
  `<div class="years"><h3>科目A・科目B</h3>${YEARS()
    .filter(y => !isAm(y))
    .map(yearRow)
    .join(
      '',
    )}<p class="muted">2022年12月の公式サンプルは、科目A 60問・科目B 20問で、本番と同じ問題数です。科目Aのうち${QS.filter(q => q.same).length}問は、下の午前問題と同じ内容です。</p><h3>午前</h3><p class="muted">令和元年度までの試験です。IPA は、今の科目Aの出題範囲を「午前試験に準じる」としています。</p>${YEARS().filter(isAm).map(amRow).join('')}</div>`;
export const groups = () => [...new Set(CH.map(c => c.g))].map(g => [g, CH.filter(c => c.g === g)]);

// ---- 正誤の印 ----
// true は○、false は×、ほかは答えなかったことを示す横線。色だけに頼らず、形でも見分けられるようにする
const SHAPE = { true: '<circle cx="12" cy="12" r="8.5"/>', false: '<path d="M5 5l14 14M19 5L5 19"/>' };
export const sign = ok =>
  `<svg class="sign ${{ true: 'ok', false: 'no' }[ok] || ''}" viewBox="0 0 24 24" aria-hidden="true">${SHAPE[ok] || '<path d="M6 12h12"/>'}</svg>`;
// どの問題が合っていたかの一覧。1つの年度だけなら公式の問題番号、まざっていれば出た順の番号を付ける
export const sheet = (ids, okOf) => {
  const oneYear = Q[ids[0]].y && new Set(ids.map(id => Q[id].y + Q[id].k)).size === 1;
  return `<ol class="sheet">${ids
    .map((id, i) => {
      const ok = okOf(id);
      return `<li><span>${oneYear ? Q[id].n : i + 1}</span>${sign(ok)}<span class="sr">${{ true: '正解', false: '不正解' }[ok] || '答えなし'}</span></li>`;
    })
    .join('')}</ol>`;
};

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
      const mine = st.pick === k;
      const ok = k === right;
      const cls = st.done ? (ok ? ' right' : mine ? ' wrong' : ' rest') : mine ? ' pick' : '';
      const label = ok ? '<b>正解</b>' : mine ? '<b>あなたの答え</b>' : '';
      return `<button class="ch${cls}" data-k="${k}" ${st.done ? 'disabled' : `aria-pressed="${mine}"`}><i>${LETTER[i]}</i>${choiceBody(q, t)}${st.done && label ? sign(ok) : ''}${st.done && (w || label) ? `<em>${label}${inline(w)}</em>` : ''}</button>`;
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
