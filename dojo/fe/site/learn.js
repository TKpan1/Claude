// 問題・解説・用語と、学習の記録
import { DAY, dayKey, shuffle } from './dom.js';
import { Store } from './store.js';

// CH 章、QS 問題、TERMS 用語の一覧。C・Q・T は番号から引くための表
export let CH = [];
export let QS = [];
export let TERMS = [];
export let SUMS = [];
export let C = {};
export let Q = {};
export let T = {};
const byId = list => Object.fromEntries(list.map(x => [x.id, x]));
const load = f =>
  fetch(f).then(r => {
    if (!r.ok) throw new Error(f);
    return r.json();
  });
const hash = s => {
  let h = 5381;
  for (const c of s) h = ((h * 33) ^ c.codePointAt(0)) >>> 0;
  return 't' + h.toString(36);
};
export async function loadAll() {
  [CH, QS, SUMS] = await Promise.all([load('chapters.json'), load('questions.json'), load('sums.json')]);
  TERMS = CH.flatMap(c => c.terms.map(([w, d]) => ({ id: hash(w), c: c.id, w, d })));
  C = byId(CH);
  Q = byId(QS);
  T = byId(TERMS);
}
export const store = new Store('fed-');

// ---- 記憶の見積もり。S は「9割の確率で思い出せる日数」、D は覚えにくさ（1〜10） ----
export const recall = r => (r?.t ? 0.9 ** ((Date.now() - r.t) / DAY / r.S) : null);
export function graded(r, g) {
  const now = Date.now();
  if (!r?.t)
    return {
      ...r,
      S: { 1: 0.3, 2: 1, 3: 2.5, 4: 4 }[g],
      D: { 1: 7, 2: 5.5, 3: 4.5, 4: 3.5 }[g],
      t: now,
      n: 1,
      w: g === 1 ? 1 : 0,
      g,
    };
  const p = recall(r);
  const S =
    g === 1
      ? Math.max(0.15, r.S * 0.25 * Math.exp(0.6 * (1 - p)))
      : Math.min(
          365,
          r.S *
            (1 +
              Math.exp(0.9) *
                (11 - r.D) *
                r.S ** -0.15 *
                (Math.exp(1.1 * (1 - p)) - 1 + 0.05) *
                (g === 2 ? 0.5 : g === 4 ? 1.3 : 1)),
        );
  return {
    ...r,
    S: +S.toFixed(3),
    D: +Math.min(10, Math.max(1, r.D + { 1: 1, 2: 0.3, 3: -0.3, 4: -0.6 }[g])).toFixed(2),
    t: now,
    n: r.n + 1,
    w: r.w + (g === 1),
    g,
  };
}
const recOf = (k, c, id) => store.get('m-' + c)?.[k]?.[id];
// 前に出た問題がそのまま使われているとき（q.same）は、元の問題の記録を一緒に使う
const mainId = q => q.same || q.id;
export const qRec = q => recOf('q', q.c, mainId(q));
export const setQ = (q, v) => setRec('q', q.c, mainId(q), v);
export const tRec = t => recOf('t', t.c, t.id);
export function setRec(k, c, id, v) {
  const d = structuredClone(store.get('m-' + c) || {});
  d[k] ||= {};
  if (v) d[k][id] = v;
  else delete d[k][id];
  store.put('m-' + c, d);
}
export const isDue = r => {
  const p = recall(r);
  return p != null && p < 0.9;
};
export const level = r => {
  const p = recall(r);
  return p == null ? '' : p < 0.6 ? 'l0' : p < 0.8 ? 'l1' : p < 0.92 ? 'l2' : 'l3';
};
export const dueQs = () =>
  UNIQ()
    .filter(q => isDue(qRec(q)))
    .sort((a, b) => recall(qRec(a)) - recall(qRec(b)));
export const dueTerms = () => TERMS.filter(t => isDue(tRec(t))).sort((a, b) => recall(tRec(a)) - recall(tRec(b)));
export const weakQs = () =>
  UNIQ()
    .filter(q => qRec(q)?.w)
    .sort((a, b) => {
      const x = qRec(a);
      const y = qRec(b);
      return (y.g === 1) - (x.g === 1) || y.w / y.n - x.w / x.n;
    });
export const prefs = () => store.get('prefs') || {};
export function addDay(n, ok, sec) {
  const k = 'day-' + dayKey();
  const d = store.get(k) || { n: 0, ok: 0, sec: 0 };
  store.put(k, { n: Math.max(0, d.n + n), ok: Math.max(0, d.ok + ok), sec: Math.max(0, d.sec + sec) });
}

// ---- 問題の名前と選び方 ----
// 過去問は q.y（年度。午前問題は「2019a」のように、春期 h・秋期 a を付けた文字。公式サンプルは SAMPLE の名前）を持ち、選択肢は公式の並びのまま出す。自作の問題は先頭が正解で、並べ替えて出す
// 同じ問題は1度だけ数える。年度を選んで解くときだけは、全部を出す
export const UNIQ = () => QS.filter(q => !q.same);
export const PAST = () => UNIQ().filter(q => q.y);
export const YEARS = () => [...new Set(QS.filter(q => q.y).map(q => q.y))];
const SAMPLE = {
  '2022s': ['公式サンプル（2022年12月）', 'サンプル12月'],
  '2022t': ['公式サンプル（2022年4月）', 'サンプル4月'],
};
export const isSample = y => y in SAMPLE;
export const rightOf = q => q.r ?? 0;
export const orderOf = q => (q.y ? q.ch.map((_, i) => i) : shuffle(q.ch.map((_, i) => i)));
export const isAm = y => /[ha]$/.test(y);
export const partOf = k => ({ M: '午前', AM: '科目Aと午前' })[k] || `科目${k}`;
export const era = y => {
  if (isSample(y)) return SAMPLE[y][0];
  const n = parseInt(y);
  return (
    (n > 2019 ? `令和${n - 2018}年度` : y === '2019a' ? '令和元年度' : `平成${n - 1988}年度`) +
    (isAm(y) ? (y.endsWith('h') ? ' 春期' : ' 秋期') : '')
  );
};
export const nameOf = q => `${era(q.y)} ${partOf(q.k)} 問${q.n}`;
export const shortOf = q =>
  nameOf(q)
    .replace(...(SAMPLE[q.y] || ['', '']))
    .replace('令和', '令')
    .replace('平成', '平')
    .replace(/年度 (?=[春秋])/, '')
    .replace('年度', '')
    .replace(/([春秋])期 午前/, '$1')
    .replace('科目', '');
export const yearQs = (y, k) => QS.filter(q => q.y && String(q.y) === String(y) && (!k || q.k === k));
export const chQs = c => PAST().filter(q => q.c === c);
export const ownQs = c => QS.filter(q => !q.y && q.c === c);
export const count = qs => qs.filter(q => qRec(q)?.t).length;
export const solved = c => count(chQs(c));
// 次に読む章。今の形式（科目A・B）の過去問が残っている章を先にする
export const nextCh = () =>
  CH.find(c => chQs(c.id).some(q => q.k !== 'M' && !qRec(q)?.t)) || CH.find(c => solved(c.id) < chQs(c.id).length);
// 午前問題には、章はあるが、当てはまる解説の節がないものがある（q.s が -1）
export const secOf = q => C[q.c].secs[q.s];

// ---- 入力式の答え合わせ ----
const norm = s =>
  s
    .normalize('NFKC')
    .replace(/[,\s、，]/g, '')
    .replace(/[−ー―–]/g, '-')
    .toLowerCase();
export const rightInput = (q, v) =>
  q.ans.some(a => {
    const x = norm(a);
    const y = norm(v).replace(q.unit ? norm(q.unit) : '\0', '');
    return x === y || (y !== '' && !/^0\d/.test(x) && Number(x) === Number(y));
  });
