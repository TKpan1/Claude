// 1問ずつ解く画面
import { $, DAY, flush, main, shuffle, soon } from '../dom.js';
import {
  C,
  CH,
  Q,
  QS,
  addDay,
  chQs,
  dueQs,
  era,
  graded,
  nameOf,
  orderOf,
  ownQs,
  partOf,
  qRec,
  recall,
  rightInput,
  rightOf,
  secOf,
  setRec,
  store,
  weakQs,
  yearQs,
} from '../learn.js';
import { ACT, go, onKeys, route } from '../nav.js';
import { KEYS, LETTER, choicesHtml, missRow, mountAll, plainQ, sheet, sign, source } from '../parts.js';
import { esc, inline } from '../inline.js';
import { rich } from '../text.js';
import { Trail } from '../trail.js';

// V は表示中の問題の状態。order は表示する順（中身は元の番号）。VS は問題の位置ごとの状態、P は見返している位置。
// 答えた内容は run.hist に位置ごとに残し、前の問題に戻ったときに同じ形で見せる
let V = null;
let VS = {};
let P = null;
let ended = null;
let UP = null;
export function startQuiz(title, ids, from) {
  if (!ids.length) return;
  UP = route().p === 'quiz' && !store.get('run') ? UP || ended : null;
  ended = null;
  store.put('run', { title, ids, ...(from && { from }), i: 0, res: {}, again: [], hist: {} });
  VS = {};
  P = null;
  go('quiz');
}
function backToResult() {
  const r = UP;
  UP = null;
  if (r) {
    store.put('run', null);
    finish(r);
    scrollTo(0, 0);
  }
}
const filledCode = q => {
  const src = q.q.match(/```pseudo[^\n]*\n([\s\S]*?)\n```/)[1];
  const v = q.ch[0][0];
  return src
    .replace(/^( *)【 a 】$/m, (_, sp) =>
      v
        .split('；')
        .map(x => sp + x.replace(/`/g, ''))
        .join('\n'),
    )
    .replace('【 a 】', () => v.replace(/`/g, ''));
};
export function quiz() {
  const run = store.get('run');
  if (!run) {
    main.innerHTML =
      store.mode === 'wait'
        ? '<p class="wait">記録を読み込んでいます…</p>'
        : '<div class="wrap"><h1>途中の問題はありません</h1><p class="lead"><a class="btn" href="#drill">問題を選ぶ</a></p></div>';
    return;
  }
  const list = run.ids.concat(run.again);
  const at = P != null && P < run.i ? P : run.i;
  const id = list[at];
  const q = Q[id];
  if (at >= list.length || !q) return finish(run);
  if (VS[at]?.id !== id)
    VS[at] = {
      id,
      i: at,
      order: q.ch ? orderOf(q) : null,
      pick: null,
      done: false,
      text: '',
      unsure: false,
      at: Date.now(),
      ...(run.hist?.[at] && { ...run.hist[at], done: true, shownAt: 0 }),
    };
  V = VS[at];
  if (run.hist?.[at - 1])
    Trail.set('前の問題', () => {
      flush();
      P = at - 1;
      quiz();
      scrollTo(0, 0);
    });
  else if (UP && !at) Trail.set('結果に戻る', backToResult);
  else Trail.set();
  const redo = at >= run.ids.length;
  const r = V.done ? V.undo.rec : qRec(q);
  const ch = C[q.c];
  const runs = [];
  main.innerHTML = `<div class="wrap quiz"><div class="qhead"><b>${esc(run.title)}</b><span>${at + 1} / ${list.length}問${redo ? '（もう一度）' : ''}</span><div class="prog"><i style="width:${(at / list.length) * 100}%"></i></div><button class="btn s" id="quit">中断する</button></div>
    <p class="muted tight">${[q.y ? nameOf(q) : run.title.startsWith('第') ? '' : `第${q.c}章 ${esc(ch.t)}`, r?.t ? `前に${r.n}回解いて${r.w}回間違い` : ''].filter(Boolean).join('・') || '初めての問題'}</p>
    <div class="qtext">${rich(plainQ(q.q))}</div>${source(q)}${V.done ? verdict(q, redo) : ''}
    ${q.ch ? choicesHtml(q, V.order, V) : `<div class="typed${V.done && !V.give ? (V.ok ? ' right' : ' wrong') : ''}"><input id="typed" data-key inputmode="${/^[\d.\-]+$/.test(q.ans[0]) ? 'decimal' : 'text'}" autocomplete="off" autocapitalize="off" aria-label="答え" value="${esc(V.text)}" ${V.done ? 'disabled' : ''}>${q.unit ? `<b>${esc(q.unit)}</b>` : ''}</div>`}
    ${V.done ? '' : `<div class="acts stick"><button class="btn main" id="answer">解答する</button><label class="chk"><input type="checkbox" id="unsure" ${V.unsure ? 'checked' : ''}>自信がない</label><button class="btn push" id="giveup">分からない</button></div>`}
    ${V.done ? after(q, run, runs) : ''}</div>`;
  $('#quit').onclick = () => go('home');
  if (V.done) {
    mountAll(main, runs);
    bindAfter(q, run);
  } else {
    const input = $('#typed');
    const ready = () => {
      $('#answer').disabled = q.ch ? V.pick == null : !V.text.trim();
    };
    ready();
    if (input) {
      input.oninput = () => {
        V.text = input.value;
        ready();
      };
      if (matchMedia('(hover:hover)').matches) input.focus({ preventScroll: true });
    }
    $('#unsure').onchange = e => {
      V.unsure = e.target.checked;
    };
    const pick = k => {
      V.pick = k;
      main.querySelectorAll('.ch').forEach(b => {
        const on = +b.dataset.k === k;
        b.classList.toggle('pick', on);
        b.setAttribute('aria-pressed', on);
      });
      ready();
    };
    main.querySelectorAll('.ch').forEach(b => (b.onclick = () => pick(+b.dataset.k)));
    const answer = give => {
      if (V.done || (!give && $('#answer').disabled)) return;
      judge(q, run, redo, give);
    };
    $('#answer').onclick = () => answer(false);
    $('#giveup').onclick = () => answer(true);
    onKeys(e => {
      const n = KEYS.indexOf(e.key);
      if (q.ch && n >= 0 && n < q.ch.length) pick(V.order[n]);
      else if (e.key === 'Enter' && !e.target.closest('button:not(.ch)')) {
        e.preventDefault();
        answer(false);
      }
    });
  }
}
function judge(q, run, redo, give) {
  const ok = !give && (q.ch ? V.pick === rightOf(q) : rightInput(q, V.text));
  const g = !ok ? 1 : V.unsure ? 2 : 3;
  const sec = Math.min(300, Math.round((Date.now() - V.at) / 1000));
  if (give) V.pick = null;
  V.undo = {
    rec: qRec(q) && structuredClone(qRec(q)),
    n: redo ? 0 : 1,
    ok: ok && !redo ? 1 : 0,
    sec,
    redo,
    pushed: false,
  };
  Object.assign(V, { done: true, ok, give, shownAt: Date.now() });
  if (!redo) setRec('q', q.c, q.id, graded(qRec(q), g));
  const nx = structuredClone(run);
  if (!redo) nx.res[q.id] = ok ? 1 : 0;
  if (!ok && !(redo && run.again.slice(run.i - run.ids.length + 1).includes(q.id))) {
    nx.again.push(q.id);
    V.undo.pushed = true;
  }
  (nx.hist ||= {})[V.i] = { order: V.order, pick: V.pick, text: V.text, ok, give, undo: V.undo };
  store.put('run', nx);
  addDay(V.undo.n, V.undo.ok, sec);
  P = null;
  quiz();
  showVerdict();
  $('#next').focus({ preventScroll: true });
}
// 判定は選択肢の上に出す。選択肢まで1画面に収まらないときは、判定が画面の上に来るところまで動かす
function showVerdict() {
  const v = $('#verdict');
  const bar = main.querySelector('.acts.stick').getBoundingClientRect().height;
  const end = (main.querySelector('.choices') || main.querySelector('.typed')).getBoundingClientRect().bottom;
  if (v.getBoundingClientRect().top < $('.top').offsetHeight || end > innerHeight - bar)
    v.scrollIntoView({ block: 'start' });
}
function verdict(q, redo) {
  const r = qRec(q);
  const days = r ? Math.max(0, (r.t + r.S * DAY - Date.now()) / DAY) : 0;
  const answer = `正解は${q.ch ? LETTER[V.order.indexOf(rightOf(q))] : esc(q.ans[0] + (q.unit || ''))}`;
  const again = 'この回の最後にもう一度出します';
  const note = V.ok
    ? redo
      ? '覚え直せました'
      : `次は${days < 1 ? '今日か明日' : `約${Math.round(days)}日後`}に出します`
    : V.give
      ? again
      : `${answer}。${again}`;
  return `<p class="verdict ${V.ok ? 'ok' : V.give ? '' : 'no'}" id="verdict" role="status">${V.give ? '' : sign(V.ok)}<b>${V.ok ? '正解' : V.give ? answer : '不正解'}</b> <small>${note}</small></p>`;
}
function after(q, run, runs) {
  const r = qRec(q);
  const sec = secOf(q);
  const code = q.run
    ? '```pseudo run=' + q.run.call + '\n' + q.run.src + '\n```'
    : q.call != null
      ? '```pseudo run=' + q.call + '\n' + filledCode(q) + '\n```'
      : /```pseudo run=/.test(q.q)
        ? q.q.match(/```pseudo run=[\s\S]*?\n```/)[0]
        : '';
  return `${q.x ? `<div class="why">${q.now ? `<div class="changed"><b>出題のあとで変わったこと</b>${inline(q.now)}</div>` : ''}${q.ans ? `<p><b>答え：${esc(q.ans[0])}${esc(q.unit || '')}</b></p>` : ''}${rich(q.x)}</div>` : ''}
    ${code ? `<details class="more" open><summary>${q.run && /```pseudo[^`]*【/.test(q.q) ? '空欄に正解を入れて動かす' : 'プログラムを動かして確かめる'}</summary>${rich(code, runs)}</details>` : ''}
    ${sec ? `<details class="more"><summary>解説を読み直す：${esc(sec.h)}</summary>${rich(sec.b, runs, true)}<p><a href="#ch-${q.c}-${q.s + 1}">第${q.c}章を開く</a></p></details>` : ''}
    <details class="more" ${r?.m ? 'open' : ''}><summary>自分用のメモ</summary><textarea id="memo" placeholder="覚え方、間違えた理由など" aria-label="自分用のメモ">${esc(r?.m || '')}</textarea></details>
    <div class="acts stick"><button class="btn main" id="next">次へ</button><button class="btn" id="mark" aria-pressed="${!!r?.b}">${r?.b ? '印を外す' : '印を付ける'}</button>${run.hist?.[V.i + 1] ? '' : '<button class="btn push" id="undo" aria-label="この解答を取り消して解き直す">解き直す</button>'}</div>`;
}
function bindAfter(q, run) {
  const next = () => {
    if (Date.now() - V.shownAt < 350) return;
    flush();
    const r = structuredClone(store.get('run') || run);
    if (V.i < r.i) P = V.i + 1;
    else {
      r.i++;
      P = null;
      store.put('run', r);
    }
    quiz();
    scrollTo(0, 0);
  };
  const memo = $('#memo');
  $('#next').onclick = next;
  // 最後に答えた問題だけを、答える前の状態に戻す。メモと印は残す
  if ($('#undo'))
    $('#undo').onclick = () => {
      flush();
      const u = V.undo;
      const r = structuredClone(store.get('run') || run);
      const { m, b } = qRec(q) || {};
      const rec = { ...u.rec, ...(m && { m }), ...(b && { b }) };
      setRec('q', q.c, q.id, Object.keys(rec).length ? rec : null);
      addDay(-u.n, -u.ok, -u.sec);
      if (!u.redo) delete r.res[q.id];
      if (u.pushed) r.again.pop();
      delete r.hist[V.i];
      r.i = V.i;
      store.put('run', r);
      delete VS[V.i];
      P = null;
      quiz();
      scrollTo(0, 0);
    };
  $('#mark').onclick = e => {
    const r = structuredClone(qRec(q) || {});
    r.b = r.b ? 0 : 1;
    setRec('q', q.c, q.id, r);
    e.target.textContent = r.b ? '印を外す' : '印を付ける';
    e.target.setAttribute('aria-pressed', !!r.b);
  };
  $('#memo').oninput = soon(() => setRec('q', q.c, q.id, { ...qRec(q), m: memo.value.trim() }));
  onKeys(e => {
    if (e.key === 'Enter' && (e.target.id === 'next' || !e.target.closest('button,a,summary'))) {
      e.preventDefault();
      next();
    }
  });
}
function finish(run) {
  const ids = [...new Set(run.ids)].filter(id => id in run.res);
  const one = ids.length === 1 && Q[ids[0]];
  const miss = ids.filter(id => !run.res[id]);
  const due = dueQs().length;
  const c = !run.from && /^第(\d\d)章/.exec(run.title)?.[1];
  const nx = c && CH[CH.indexOf(C[c]) + 1];
  store.put('run', null);
  V = null;
  VS = {};
  P = null;
  ended = run;
  if (UP) Trail.set('結果に戻る', backToResult);
  else
    Trail.set('前の問題', () => {
      store.put('run', { ...run, i: run.ids.length + run.again.length - 1 });
      quiz();
      scrollTo(0, 0);
    });
  main.innerHTML = `<div class="wrap quiz result"><p class="muted tight">${esc(run.title)}</p><h1>終わりました</h1><p class="big">${ids.length - miss.length}<small> / ${ids.length}問 正解</small></p>${one ? '' : sheet(ids, id => !!run.res[id])}
    ${miss.length ? `<h2>間違えた問題</h2>${miss.map(missRow).join('')}` : '<p>全問正解です。</p>'}
    <div class="acts">${UP ? '<button class="btn main" data-do="up">結果に戻る</button>' : ''}<a class="btn${UP ? '' : ' main'}" href="#home">ホームへ</a>${one ? `<a class="btn" href="#ch-${one.c}-${one.s + 1}">第${one.c}章の解説へ</a>` : ''}${run.from && !one ? `<a class="btn" href="#${run.from}">解説に戻る</a>` : ''}${nx && !one ? `<a class="btn" href="#ch-${nx.id}">第${nx.id}章を読む</a>` : ''}${due ? `<button class="btn" data-do="review">復習 ${due}問</button>` : ''}</div></div>`;
  main.focus({ preventScroll: true });
}

// 学習の記録を消したときに、途中の状態も捨てる
export function resetQuiz() {
  V = ended = UP = null;
  VS = {};
}

// ---- 問題の選び方ごとの始め方 ----
// まだ解いていない問題があればそれだけを、なければ全部を、max 問まで出す
export const LOT = 20;
const startLeft = (title, all, max = all.length, from = undefined) => {
  const left = all.filter(q => !qRec(q)?.t);
  startQuiz(
    title,
    (left.length ? left : [...all].sort((a, b) => recall(qRec(a)) - recall(qRec(b)))).slice(0, max).map(q => q.id),
    from,
  );
};
Object.assign(ACT, {
  review: () =>
    startQuiz(
      '復習',
      dueQs()
        .slice(0, 30)
        .map(q => q.id),
    ),
  chq: b => startLeft(`第${b.dataset.c}章の過去問`, chQs(b.dataset.c), LOT),
  // 1つの節の過去問。data-s が -1 なら、どの節にも当てはまらない問題
  secq: ({ dataset: { c, s } }) =>
    startLeft(
      `第${c}章 ${C[c].secs[s]?.h || 'ほかの過去問'}`,
      chQs(c).filter(q => q.s === +s),
      LOT,
      s < 0 ? `ch-${c}` : `ch-${c}-${+s + 1}`,
    ),
  own: b => startLeft(`第${b.dataset.c}章の確認問題`, ownQs(b.dataset.c)),
  year: b => startLeft(`${era(b.dataset.y)} ${partOf(b.dataset.k)}`, yearQs(b.dataset.y, b.dataset.k)),
  weak: () =>
    startQuiz(
      '苦手な問題',
      weakQs()
        .slice(0, 20)
        .map(q => q.id),
    ),
  marked: () =>
    startQuiz(
      '印を付けた問題',
      QS.filter(q => qRec(q)?.b).map(q => q.id),
    ),
  random: () =>
    startQuiz(
      'まぜこぜ10問',
      shuffle(QS.filter(q => qRec(q)?.t))
        .slice(0, 10)
        .map(q => q.id),
    ),
  one: b => startQuiz('1問だけ', [b.dataset.q]),
  resume: () => {
    P = null;
    go('quiz');
  },
  up: () => backToResult(),
});
