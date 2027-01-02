// 時間を計って解く画面と、その答え合わせ
import { $, main, pad, shuffle } from '../dom.js';
import {
  PAST,
  Q,
  addDay,
  era,
  graded,
  nameOf,
  orderOf,
  partOf,
  qRec,
  rightInput,
  rightOf,
  setRec,
  store,
  yearQs,
} from '../learn.js';
import { ACT, everySecond, go, onKeys, stopTimer } from '../nav.js';
import { KEYS, choicesHtml, missRow, plainQ, sheet, source } from '../parts.js';
import { esc } from '../inline.js';
import { rich } from '../text.js';
import { Trail } from '../trail.js';
import { drill } from './drill.js';

export const examName = x => (x.y ? era(x.y) + ' ' : '') + partOf(x.kind);
function startExam(kind, y) {
  const seenLast = a => shuffle(a).sort((x, y) => (qRec(x)?.t || 0) - (qRec(y)?.t || 0));
  const pool = PAST().filter(q => (kind === 'B' ? q.k === 'B' : q.k !== 'B'));
  let ids;
  if (y) ids = yearQs(y, kind);
  else if (kind === 'AM') {
    // 章ごとの問題数の割合を保って選ぶ
    const a = pool;
    const by = Object.values(Object.groupBy(a, q => q.c)).map(seenLast);
    ids = by.flatMap(x => x.slice(0, Math.floor((x.length * 30) / a.length)));
    const rest = seenLast(a.filter(q => !ids.includes(q)));
    ids = ids.concat(rest.slice(0, 30 - ids.length));
  } else {
    const sec = pool.filter(q => q.c === '17');
    const alg = pool.filter(q => q.c !== '17');
    ids = seenLast(alg).slice(0, 8).concat(seenLast(sec).slice(0, 2));
  }
  const min = ids.length * { A: 1.5, AM: 1.5, B: 5, M: 1.875 }[kind];
  const now = Date.now();
  store.put('exam', {
    kind,
    y: y || 0,
    ids: ids.map(q => q.id),
    order: Object.fromEntries(ids.map(q => [q.id, q.ch ? orderOf(q) : 0])),
    ans: {},
    i: 0,
    start: now,
    end: now + min * 6e4,
  });
  result = null;
  go('exam');
}
export function exam() {
  const x = store.get('exam');
  if (!x) return result ? examResult() : drill();
  if (Date.now() >= x.end) return gradeExam(x);
  const q = Q[x.ids[x.i]];
  const st = { pick: x.ans[q.id], done: false };
  const save = o => {
    store.put('exam', { ...store.get('exam'), ...o });
  };
  main.innerHTML = `<div class="wrap quiz"><div class="qhead"><b>${examName(x)}の練習</b><span>${x.i + 1} / ${x.ids.length}問</span><span class="clock push" id="clock" role="timer"></span></div>
    ${q.y && !x.y ? `<p class="muted tight">${nameOf(q)}</p>` : ''}<div class="qtext">${rich(plainQ(q.q))}</div>${source(q)}${q.ch ? choicesHtml(q, x.order[q.id], st) : `<div class="typed"><input id="typed" autocomplete="off" aria-label="答え" value="${esc(x.ans[q.id] || '')}">${q.unit ? `<b>${esc(q.unit)}</b>` : ''}</div>`}
    <div class="acts stick"><button class="btn" id="prev" ${x.i ? '' : 'disabled'}>前へ</button><button class="btn main" id="next" ${x.i < x.ids.length - 1 ? '' : 'disabled'}>次へ</button><button class="btn push" id="end">終えて答え合わせ</button></div>
    <div id="sure" hidden class="why sure"></div>
    <div class="grid" aria-label="問題の一覧">${x.ids.map((id, i) => `<button class="${x.ans[id] != null && x.ans[id] !== '' ? 'done ' : ''}${i === x.i ? 'cur' : ''}" data-i="${i}" aria-label="${i + 1}問目${x.ans[id] != null ? '（解答済み）' : ''}">${i + 1}</button>`).join('')}</div></div>`;
  const clock = () => {
    const s = Math.max(0, Math.round((x.end - Date.now()) / 1000));
    $('#clock').textContent = `残り ${Math.floor(s / 60)}:${pad(s % 60)}`;
    if (!s) {
      stopTimer();
      gradeExam(store.get('exam'));
    }
  };
  everySecond(clock);
  const move = i => {
    save({ i });
    exam();
    scrollTo(0, 0);
  };
  if (x.i) Trail.set('前の問題', () => move(x.i - 1));
  else Trail.set();
  main.querySelectorAll('.ch').forEach(
    b =>
      (b.onclick = () => {
        save({ ans: { ...store.get('exam').ans, [q.id]: +b.dataset.k } });
        exam();
      }),
  );
  if ($('#typed'))
    $('#typed').onchange = e => {
      save({ ans: { ...store.get('exam').ans, [q.id]: e.target.value.trim() } });
    };
  $('#prev').onclick = () => move(x.i - 1);
  $('#next').onclick = () => move(x.i + 1);
  main.querySelectorAll('[data-i]').forEach(b => (b.onclick = () => move(+b.dataset.i)));
  $('#end').onclick = () => {
    const s = $('#sure');
    const now = Object.values(store.get('exam').ans).filter(v => v !== '').length;
    s.hidden = false;
    s.innerHTML = `<p>${now < x.ids.length ? `まだ解いていない問題が${x.ids.length - now}問あります。` : '全部解きました。'}答え合わせをしますか。</p><button class="btn main" id="yes">答え合わせをする</button>`;
    $('#yes').onclick = () => gradeExam(store.get('exam'));
    $('#yes').focus();
    s.scrollIntoView({ block: 'nearest' });
  };
  onKeys(e => {
    const b = q.ch && KEYS.includes(e.key) && main.querySelectorAll('.ch')[KEYS.indexOf(e.key)];
    if (b) b.click();
    else if (e.key === 'ArrowRight' && x.i < x.ids.length - 1) move(x.i + 1);
    else if (e.key === 'ArrowLeft' && x.i) move(x.i - 1);
  });
}
let result = null;
function gradeExam(x) {
  stopTimer();
  onKeys(null);
  Trail.set();
  const ok = id => {
    const q = Q[id];
    const a = x.ans[id];
    return a != null && a !== '' && (q.ch ? a === rightOf(q) : rightInput(q, a));
  };
  const answered = id => x.ans[id] != null && x.ans[id] !== '';
  const good = x.ids.filter(ok);
  const miss = x.ids.filter(id => !ok(id));
  const sec = Math.round((Math.min(Date.now(), x.end) - x.start) / 1000);
  // 答えていない問題は、間違いとして記録しない
  const did = x.ids.filter(answered);
  for (const id of did) setRec('q', Q[id].c, id, graded(qRec(Q[id]), ok(id) ? 3 : 1));
  addDay(did.length, good.length, sec);
  store.put('ex-' + x.start, { kind: x.kind, y: x.y || 0, n: x.ids.length, ok: good.length, sec });
  store.put('exam', null);
  result = {
    x,
    good,
    miss,
    sec,
    skip: x.ids.length - did.length,
    okOf: id => (answered(id) ? ok(id) : null),
  };
  examResult();
  scrollTo(0, 0);
}
function examResult() {
  const { x, good, miss, sec, skip, okOf } = result;
  main.innerHTML = `<div class="wrap quiz result"><p class="muted tight">${examName(x)}の練習</p><h1>答え合わせ</h1><p class="big">${good.length}<small> / ${x.ids.length}問 正解</small></p>${sheet(x.ids, okOf)}<p>かかった時間は${Math.floor(sec / 60)}分${sec % 60}秒です。本番の点数は問題ごとの難しさから計算されるので、この正解数から本番の点数は分かりません。${skip ? `答えなかった${skip}問は、学習の記録には入れていません。` : ''}</p>
    ${miss.length ? `<h2>${skip ? '間違えた問題と答えなかった問題' : '間違えた問題'}</h2>${miss.map(missRow).join('')}` : ''}<div class="acts"><a class="btn main" href="#home">ホームへ</a></div></div>`;
}

export const hasExam = () => !!(store.get('exam') || result);
export const resetExam = () => {
  result = null;
};
ACT.exam = () => startExam(...$('#ey').value.split(':'));
