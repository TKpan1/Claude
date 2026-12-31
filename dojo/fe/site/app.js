// 画面の切り替えと、問題・用語・記録の画面
const $ = (s, el = document) => el.querySelector(s), main = $('#main');
const DAY = 864e5, load = f => fetch(f).then(r => { if (!r.ok) throw new Error(f); return r.json(); });
const pad = n => String(n).padStart(2, '0'), dayKey = (t = Date.now()) => { const d = new Date(t); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const hash = s => { let h = 5381; for (const c of s) h = (h * 33 ^ c.codePointAt(0)) >>> 0; return 't' + h.toString(36); };
const LETTER = 'アイウエオカキクケコ', KEYS = '1234567890';
// 入力が止まってから保存する。画面を離れるときは、待たずに保存する
let pending = null;
const flush = () => { const f = pending; pending = null; f?.(); };
const soon = f => { let t; return () => { clearTimeout(t); pending = f; t = setTimeout(() => { if (pending === f) flush(); }, 600); }; };
addEventListener('pagehide', flush);

let CH = [], QS = [], Q = {}, C = {}, TERMS = [], T = {};
const store = new Store('fed-', first => { if (CH.length && (first || !['quiz', 'cards', 'exam', 'lab'].includes(route().p))) render(); }, m => { $('#status').textContent = m; });

// ---- 記憶の見積もり。S は「9割の確率で思い出せる日数」、D は覚えにくさ（1〜10） ----
const recall = r => r?.t ? 0.9 ** ((Date.now() - r.t) / DAY / r.S) : null;
function graded(r, g) {
  const now = Date.now();
  if (!r?.t) return { ...r, S: { 1: 0.3, 2: 1, 3: 2.5, 4: 4 }[g], D: { 1: 7, 2: 5.5, 3: 4.5, 4: 3.5 }[g], t: now, n: 1, w: g === 1 ? 1 : 0, g };
  const p = recall(r), S = g === 1 ? Math.max(0.15, r.S * 0.25 * Math.exp(0.6 * (1 - p)))
    : Math.min(365, r.S * (1 + Math.exp(0.9) * (11 - r.D) * r.S ** -0.15 * (Math.exp(1.1 * (1 - p)) - 1 + 0.05) * (g === 2 ? 0.5 : g === 4 ? 1.3 : 1)));
  return { ...r, S: +S.toFixed(3), D: +Math.min(10, Math.max(1, r.D + { 1: 1, 2: 0.3, 3: -0.3, 4: -0.6 }[g])).toFixed(2), t: now, n: r.n + 1, w: r.w + (g === 1), g };
}
const recOf = (k, c, id) => store.get('m-' + c)?.[k]?.[id];
const qRec = q => recOf('q', q.c, q.id), tRec = t => recOf('t', t.c, t.id);
function setRec(k, c, id, v) { const d = structuredClone(store.get('m-' + c) || {}); (d[k] ||= {}); if (v) d[k][id] = v; else delete d[k][id]; store.put('m-' + c, d); }
const isDue = r => { const p = recall(r); return p != null && p < 0.9; };
const level = r => { const p = recall(r); return p == null ? '' : p < 0.6 ? 'l0' : p < 0.8 ? 'l1' : p < 0.92 ? 'l2' : 'l3'; };
const dueQs = () => QS.filter(q => isDue(qRec(q))).sort((a, b) => recall(qRec(a)) - recall(qRec(b)));
const dueTerms = () => TERMS.filter(t => isDue(tRec(t))).sort((a, b) => recall(tRec(a)) - recall(tRec(b)));
// 過去問は q.y（年度。午前問題は「2019a」のように、春期 h・秋期 a を付けた文字）を持ち、選択肢は公式の並びのまま出す。自作の問題は先頭が正解で、並べ替えて出す
const PAST = () => QS.filter(q => q.y), YEARS = () => [...new Set(PAST().map(q => q.y))], rightOf = q => q.r ?? 0, orderOf = q => q.y ? q.ch.map((_, i) => i) : shuffle(q.ch.map((_, i) => i));
const isAm = y => /[ha]$/.test(y), partOf = k => ({ M: '午前', AM: '科目Aと午前' })[k] || `科目${k}`;
const era = y => { const n = parseInt(y); return (n > 2019 ? `令和${n - 2018}年度` : y === '2019a' ? '令和元年度' : `平成${n - 1988}年度`) + (isAm(y) ? y.endsWith('h') ? ' 春期' : ' 秋期' : ''); };
const nameOf = q => `${era(q.y)} ${partOf(q.k)} 問${q.n}`, shortOf = q => nameOf(q).replace('令和', '令').replace('平成', '平').replace(/年度 (?=[春秋])/, '').replace('年度', '').replace(/([春秋])期 午前/, '$1').replace('科目', '');
const source = q => `<p class="src">${q.y ? `出典：${era(q.y)} 基本情報技術者試験 ${partOf(q.k)}${q.k === 'M' ? '' : ' 公開問題'} 問${q.n}（図の配置と改行は、画面に合わせて変えています）` : 'このアプリで作った確認問題です。過去問ではありません。'}</p>`;
const yearQs = (y, k) => QS.filter(q => q.y && String(q.y) === String(y) && (!k || q.k === k)), count = qs => qs.filter(q => qRec(q)?.t).length;
const chQs = c => QS.filter(q => q.y && q.c === c), ownQs = c => QS.filter(q => !q.y && q.c === c), solved = c => count(chQs(c));
// 次に読む章。今の形式（科目A・B）の過去問が残っている章を先にする
const nextCh = () => CH.find(c => chQs(c.id).some(q => q.k !== 'M' && !qRec(q)?.t)) || CH.find(c => solved(c.id) < chQs(c.id).length);
const prefs = () => store.get('prefs') || {};
function addDay(n, ok, sec) { const k = 'day-' + dayKey(), d = store.get(k) || { n: 0, ok: 0, sec: 0 }; store.put(k, { n: Math.max(0, d.n + n), ok: Math.max(0, d.ok + ok), sec: Math.max(0, d.sec + sec) }); }

// ---- 画面の切り替え ----
function route() { const h = location.hash.slice(1) || 'home', m = h.match(/^ch-(\d\d)(?:-(\d+))?$/); return m ? { p: 'ch', c: m[1], s: +m[2] || 0 } : { p: h }; }
const go = h => { Trail.link(); if (location.hash === '#' + h) render(); else location.hash = h; };
const PAGES = { home, book, ch: chapter, drill, quiz, cards, exam, lab, log };
let keyHandler = null, tick = null;
function render() {
  flush();
  const r = route(), fn = PAGES[r.p] || home;
  keyHandler = null; clearInterval(tick); Trail.set();
  const tab = { ch: 'book', quiz: 'drill', cards: 'drill', exam: 'drill' }[r.p] || (PAGES[r.p] ? r.p : 'home');
  document.querySelectorAll('#nav a').forEach(a => a.hash === '#' + tab ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  fn(r);
}
Trail.can = h => h === '#quiz' ? !!store.get('run') : h === '#cards' ? !!T[K?.list[K.i]] : h === '#exam' ? !!(store.get('exam') || result) : true;
addEventListener('hashchange', () => { render(); if (!route().s) scrollTo(0, 0); });
addEventListener('keydown', e => { if (e.isComposing || e.ctrlKey || e.metaKey || e.altKey || e.repeat || e.target.closest('textarea,select,.runner,input:not([data-key]):not([type=checkbox])')) return; keyHandler?.(e); });
main.addEventListener('click', e => { const b = e.target.closest('[data-do]'); if (b && !b.disabled) ACT[b.dataset.do]?.(b); });
const ACT = {
  review: () => startQuiz('復習', dueQs().slice(0, 30).map(q => q.id)),
  chq: b => startLeft(`第${b.dataset.c}章の過去問`, chQs(b.dataset.c), LOT), own: b => startLeft(`第${b.dataset.c}章の確認問題`, ownQs(b.dataset.c)),
  year: b => startLeft(`${era(b.dataset.y)} ${partOf(b.dataset.k)}`, yearQs(b.dataset.y, b.dataset.k)),
  weak: () => startQuiz('苦手な問題', weakQs().slice(0, 20).map(q => q.id)),
  marked: () => startQuiz('印を付けた問題', QS.filter(q => qRec(q)?.b).map(q => q.id)),
  random: () => startQuiz('まぜこぜ10問', shuffle(QS.filter(q => qRec(q)?.t)).slice(0, 10).map(q => q.id)),
  resume: () => { P = null; go('quiz'); }, up: () => backToResult(), one: b => startQuiz('1問だけ', [b.dataset.q]),
  terms: b => startCards(b.dataset.c),
  exam: () => startExam(...$('#ey').value.split(':')),
};
// まだ解いていない問題があればそれだけを、なければ全部を、max 問まで出す
const LOT = 20;
const startLeft = (title, all, max = all.length) => { const left = all.filter(q => !qRec(q)?.t); startQuiz(title, (left.length ? left : [...all].sort((a, b) => recall(qRec(a)) - recall(qRec(b)))).slice(0, max).map(q => q.id)); };
const weakQs = () => QS.filter(q => qRec(q)?.w).sort((a, b) => { const x = qRec(a), y = qRec(b); return (y.g === 1) - (x.g === 1) || y.w / y.n - x.w / x.n; });

// 解説や問題の中の擬似言語を、動かせる部品に置き換える
const toLab = (src, call) => { store.put('lab', { src, call }); go('lab'); };
const mountAll = (el, runs) => el.querySelectorAll('.runner').forEach(x => mountRunner(x, runs[+x.dataset.run], { toLab }));

// ---- ホーム ----
const LEGEND = '<p class="legend"><span><i></i>まだ</span><span><i class="l0"></i>忘れかけ</span><span><i class="l1"></i>あやしい</span><span><i class="l2"></i>だいたい</span><span><i class="l3"></i>覚えている</span></p>';
function chapRow(c) {
  const qs = chQs(c.id), n = solved(c.id);
  return `<div class="chap"><a href="#ch-${c.id}">${c.id}　${esc(c.t)}</a><button class="btn s" data-do="chq" data-c="${c.id}" aria-label="第${c.id}章の過去問を解く">過去問 ${n}/${qs.length}</button><div class="dots${qs.length > 26 ? ' many' : ''}" aria-hidden="true">${dots(qs)}</div></div>`;
}
const dots = qs => qs.map(q => `<i class="${level(qRec(q))}"></i>`).join('');
const yearRow = y => `<div class="year"><b>${era(y)}</b><div class="dots" aria-hidden="true">${dots(yearQs(y, 'A'))}<i class="gap"></i>${dots(yearQs(y, 'B'))}</div>${['A', 'B'].map(k => `<button class="btn s" data-do="year" data-y="${y}" data-k="${k}" aria-label="${era(y)} 科目${k}を解く">科目${k} ${count(yearQs(y, k))}/${yearQs(y, k).length}</button>`).join('')}</div>`;
const amRow = y => `<div class="year am"><b>${era(y)}</b><div class="dots many" aria-hidden="true">${dots(yearQs(y))}</div><button class="btn s" data-do="year" data-y="${y}" data-k="M" aria-label="${era(y)} 午前を解く">午前 ${count(yearQs(y))}/${yearQs(y).length}</button></div>`;
const yearList = () => `<div class="years"><h3>科目A・科目B</h3>${YEARS().filter(y => !isAm(y)).map(yearRow).join('')}<h3>午前</h3><p class="muted">令和元年度までの試験です。IPA は、今の科目Aの出題範囲を「午前試験に準じる」としています。</p>${YEARS().filter(isAm).map(amRow).join('')}</div>`;
const groups = () => [...new Set(CH.map(c => c.g))].map(g => [g, CH.filter(c => c.g === g)]);
function home() {
  const due = dueQs(), dt = dueTerms(), run = store.get('run'), ex = store.get('exam'), next = nextCh(), today = store.get('day-' + dayKey());
  const past = PAST(), done = count(past), firm = past.filter(q => recall(qRec(q)) >= 0.8).length;
  const left = prefs().date ? Math.ceil((new Date(prefs().date + 'T00:00') - new Date(dayKey() + 'T00:00')) / DAY) : null;
  const begin = !count(QS), first = next || CH[0];
  main.innerHTML = `<section class="band"><div class="wrap"><div class="today"><div><h1>${begin ? '第01章を読むところから始めます' : due.length ? `今日の復習は${due.length}問です` : '今日の復習はありません'}</h1>
    <p class="muted" style="margin:6px 0 0">${begin ? '解説を読み、その内容の過去問を解きます。下の年度から選んで、いきなり解くこともできます。解いた問題は、忘れた頃にここへ出てきます。' : due.length ? '忘れかけているものから順に出します。' : next ? `次は第${next.id}章「${esc(next.t)}」です。` : '過去問をすべて解き終えています。'}${left != null && left >= 0 ? ` 試験日まであと${left}日。` : ''}</p>
    <div class="nums"><div><b>${done}<small style="font-size:18px"> / ${past.length}</small></b><span>解いた過去問</span></div><div><b>${firm}</b><span>覚えている過去問</span></div><div><b>${today?.n || 0}</b><span>今日解いた数</span></div></div></div>
    <div class="row">${run ? `<button class="btn main" data-do="resume">「${esc(run.title)}」の続き</button>` : ex ? '<a class="btn main" href="#exam">時間を計る練習の続き</a>' : due.length ? '<button class="btn main" data-do="review">復習を始める</button>' : `<a class="btn main" href="#ch-${first.id}">第${first.id}章を読む</a>`}</div></div></div></section>
    <div class="wrap"><div class="row"><h2>年度で選ぶ</h2>${due.length && run ? `<button class="btn s push" data-do="review">復習 ${due.length}問</button>` : ''}${dt.length ? `<button class="btn s ${due.length && run ? '' : 'push'}" data-do="terms">用語の復習 ${dt.length}語</button>` : ''}</div><p class="muted" style="margin:6px 0 0">IPA が公開した基本情報技術者試験の問題です。</p>${LEGEND}
    ${yearList()}<h2 class="sec">章で選ぶ</h2>
    <div class="map">${groups().map(([g, cs]) => `<section><h3>${esc(g)}</h3>${cs.map(chapRow).join('')}</section>`).join('')}</div></div>`;
}

// ---- 解説 ----
function book() {
  main.innerHTML = `<div class="wrap"><h1>解説</h1>
    <div class="map" style="margin-top:26px">${groups().map(([g, cs]) => `<section><h3>${esc(g)}</h3>${cs.map(c => `<div class="chap"><a href="#ch-${c.id}">${c.id}　${esc(c.t)}</a><span></span><span class="muted" style="grid-column:1/-1;line-height:1.5">${esc(c.aim)}</span></div>`).join('')}</section>`).join('')}</div>
    <section class="sec"><h2>用語をさがす</h2><p style="margin-top:10px"><input type="search" id="find" placeholder="例：正規化、TCP" aria-label="用語をさがす"></p><dl class="terms" id="found"></dl></section></div>`;
  const show = () => {
    const w = $('#find').value.trim().toLowerCase(), hit = w ? TERMS.filter(t => (t.w + t.d).toLowerCase().includes(w)) : [];
    $('#found').innerHTML = !w ? `<p class="muted">全${TERMS.length}語から探せます。</p>` : hit.length ? hit.map(t => `<div><dt>${esc(t.w)}</dt><dd>${esc(t.d)} <a href="#ch-${t.c}">第${t.c}章</a></dd></div>`).join('') : '<p class="muted">見つかりませんでした。別の言葉でも試してください。</p>';
  };
  $('#find').addEventListener('input', show); show();
}
function chapter({ c, s }) {
  const ch = C[c]; if (!ch) return book();
  const i = CH.indexOf(ch), runs = [], n = solved(c), all = chQs(c).length, own = ownQs(c), nx = CH[i + 1];
  const one = q => `<button class="btn s" data-do="one" data-q="${q.id}" aria-label="${nameOf(q)}を解く"><i class="${level(qRec(q))}"></i>${shortOf(q)}</button>`;
  const pasts = (k, label = 'この内容の過去問') => { const qs = chQs(c).filter(q => q.s === k); return qs.length ? `<div class="pasts">${label}${qs.slice(0, qs.length > 8 ? 6 : 8).map(one).join('')}${qs.length > 8 ? `<details><summary>ほかの${qs.length - 6}問を見る</summary><div>${qs.slice(6).map(one).join('')}</div></details>` : ''}</div>` : ''; };
  main.innerHTML = `<section class="band"><div class="wrap"><p class="muted" style="margin:0">第${c}章・${esc(ch.g)}</p><h1>${esc(ch.t)}</h1><p class="aim">${esc(ch.aim)}</p></div></section>
    <div class="wrap read"><article>${ch.secs.map((x, k) => `<h2 id="s${k + 1}" tabindex="-1">${esc(x.h)}</h2>${rich(x.b, runs)}${pasts(k)}`).join('')}${pasts(-1, 'この章のほかの過去問').replace('class="pasts"', 'class="pasts" style="margin-top:34px"')}
      <h2 id="terms">用語のまとめ</h2><dl class="terms">${ch.terms.map(([w, d]) => `<div><dt>${esc(w)}</dt><dd>${esc(d)}</dd></div>`).join('')}</dl>
      <div class="acts" style="margin-top:26px"><button class="btn main" data-do="chq" data-c="${c}">${all - n > LOT ? `過去問を${LOT}問解く（残り${all - n}問）` : n && n < all ? `過去問の残り${all - n}問を解く` : `この章の過去問${Math.min(all, LOT)}問を解く`}</button><button class="btn" data-do="own" data-c="${c}">自作の確認問題 ${count(own)}/${own.length}</button><button class="btn" data-do="terms" data-c="${c}">用語カード ${ch.terms.length}語</button>${nx ? `<a class="btn" href="#ch-${nx.id}">第${nx.id}章へ</a>` : ''}</div></article>
    <aside class="side"><b>この章の内容</b><ol>${ch.secs.map((x, k) => `<li><a href="#ch-${c}-${k + 1}">${esc(x.h)}</a></li>`).join('')}</ol></aside></div>`;
  mountAll(main, runs);
  if (s) requestAnimationFrame(() => { const h = $('#s' + s); h?.scrollIntoView(); h?.focus({ preventScroll: true }); });
}

// ---- 問題の選び方 ----
function drill() {
  const due = dueQs().length, weak = weakQs().length, mk = QS.filter(q => qRec(q)?.b).length, seen = QS.filter(q => qRec(q)?.t).length, dt = dueTerms().length, run = store.get('run'), ex = store.get('exam');
  const b = (act, label, n, main) => `<button class="btn${main ? ' main' : ''}" data-do="${act}" ${n ? '' : 'disabled'} style="width:100%;justify-content:space-between;margin-bottom:8px"><span>${label}</span><span>${n}問</span></button>`;
  main.innerHTML = `<div class="wrap"><h1>問題</h1>${run ? `<p class="aim">「${esc(run.title)}」が途中です。<button class="btn s main" data-do="resume">続きから</button></p>` : ''}
    <h2 class="sec">過去問を年度で選ぶ</h2>${yearList()}
    <div class="modes"><section><h3>くり返す</h3>${b('review', '今日の復習', Math.min(30, due), true)}${b('weak', '間違えたことのある問題', Math.min(20, weak))}${b('marked', '印を付けた問題', mk)}${b('random', '解いた問題からまぜこぜ', Math.min(10, seen))}</section>
    <section><h3>章で選ぶ</h3><label for="pick">章（解いた過去問の数）</label><select id="pick">${CH.map(c => `<option value="${c.id}">${c.id}　${esc(c.t)}（${solved(c.id)}/${chQs(c.id).length}）</option>`).join('')}</select><button class="btn" id="pickq" style="width:100%">この章の過去問を解く</button><button class="btn" id="picko" style="width:100%;margin-top:8px">自作の確認問題を解く</button></section>
    <section><h3>用語カード</h3><button class="btn" data-do="terms" style="width:100%">${dt ? `復習 ${dt}語` : '新しい用語 10語'}</button></section>
    <section><h3>時間を計って解く</h3><p>1問あたりの時間は本番と同じです。答え合わせは最後に行います。</p>${ex ? '<a class="btn main" href="#exam" style="width:100%">途中の練習を続ける</a>' : `<label for="ey">解く問題</label><select id="ey"><optgroup label="年度をまぜる"><option value="AM:">科目Aと午前から30問（45分）</option><option value="B:">科目Bから10問（50分）</option></optgroup><optgroup label="科目A・科目B">${YEARS().filter(y => !isAm(y)).flatMap(y => ['A', 'B'].map(k => `<option value="${k}:${y}">${era(y)} 科目${k}（${yearQs(y, k).length}問・30分）</option>`)).join('')}</optgroup><optgroup label="午前">${YEARS().filter(isAm).map(y => `<option value="M:${y}">${era(y)} 午前（80問・150分）</option>`).join('')}</optgroup></select><button class="btn" data-do="exam" style="width:100%">始める</button><p class="muted" style="margin-top:10px">今の本番は、科目Aが60問90分、科目Bが20問100分です。</p>`}</section></div></div>`;
  const nx = nextCh(); if (nx) $('#pick').value = nx.id;
  for (const [id, a] of [['#pickq', 'chq'], ['#picko', 'own']]) $(id).onclick = () => ACT[a]({ dataset: { c: $('#pick').value } });
}

// ---- 1問ずつ解く ----
// V は表示中の問題の状態。order は表示する順（中身は元の番号）。VS は問題の位置ごとの状態、P は見返している位置。
// 答えた内容は run.hist に位置ごとに残し、前の問題に戻ったときに同じ形で見せる
let V = null, VS = {}, P = null, ended = null, UP = null;
function startQuiz(title, ids) {
  if (!ids.length) return;
  UP = route().p === 'quiz' && !store.get('run') ? UP || ended : null; ended = null;
  store.put('run', { title, ids, i: 0, res: {}, again: [], hist: {} }); VS = {}; P = null; go('quiz');
}
function backToResult() { const r = UP; UP = null; if (r) { store.put('run', null); finish(r); scrollTo(0, 0); } }
const norm = s => s.normalize('NFKC').replace(/[,\s、，]/g, '').replace(/[−ー―–]/g, '-').toLowerCase();
const rightInput = (q, v) => q.ans.some(a => { const x = norm(a), y = norm(v).replace(q.unit ? norm(q.unit) : '\0', ''); return x === y || (y !== '' && !/^0\d/.test(x) && Number(x) === Number(y)); });
const plainQ = t => t.replace(/```pseudo run=[^\n]*/g, '```pseudo');
const filledCode = q => { const src = q.q.match(/```pseudo[^\n]*\n([\s\S]*?)\n```/)[1], v = q.ch[0][0]; return src.replace(/^( *)【 a 】$/m, (_, sp) => v.split('；').map(x => sp + x.replace(/`/g, '')).join('\n')).replace('【 a 】', () => v.replace(/`/g, '')); };
const choiceBody = (q, t) => { const m = t.match(IMG), v = t.split(' ¦ '); return m ? picture(m) : q.cols && v.length > 1 ? `<span class="pair">${v.map((x, i) => `<span><small>${esc(q.cols[i])}</small>${inline(x)}</span>`).join('')}</span>` : `<span>${inline(t)}</span>`; };
function choicesHtml(q, order, st) {
  const right = rightOf(q);
  return `<div class="choices" role="group" aria-label="選択肢">${order.map((k, i) => { const [t, w] = q.ch[k]; const cls = st.done ? k === right ? ' right' : st.pick === k ? ' wrong' : '' : st.pick === k ? ' pick' : '';
    return `<button class="ch${cls}" data-k="${k}" ${st.done ? 'disabled' : `aria-pressed="${st.pick === k}"`}><i>${LETTER[i]}</i>${choiceBody(q, t)}${st.done && (w || k === right || st.pick === k) ? `<em>${k === right ? '正解。' : st.pick === k ? 'あなたの答え。' : ''}${inline(w)}</em>` : ''}</button>`; }).join('')}</div>`;
}
function quiz() {
  const run = store.get('run');
  if (!run) { main.innerHTML = store.mode === 'wait' ? '<p class="wait">記録を読み込んでいます…</p>' : '<div class="wrap"><h1>途中の問題はありません</h1><p class="aim"><a class="btn" href="#drill">問題を選ぶ</a></p></div>'; return; }
  const list = run.ids.concat(run.again), at = P != null && P < run.i ? P : run.i, id = list[at], q = Q[id];
  if (at >= list.length || !q) return finish(run);
  if (VS[at]?.id !== id) VS[at] = { id, i: at, order: q.ch ? orderOf(q) : null, pick: null, done: false, text: '', unsure: false, at: Date.now(), ...(run.hist?.[at] && { ...run.hist[at], done: true, shownAt: 0 }) };
  V = VS[at];
  if (run.hist?.[at - 1]) Trail.set('前の問題', () => { flush(); P = at - 1; quiz(); scrollTo(0, 0); }); else if (UP && !at) Trail.set('結果に戻る', backToResult); else Trail.set();
  const redo = at >= run.ids.length, r = V.done ? V.undo.rec : qRec(q), ch = C[q.c], runs = [];
  main.innerHTML = `<div class="wrap quiz"><div class="qhead"><b>${esc(run.title)}</b><span>${at + 1} / ${list.length}問${redo ? '（もう一度）' : ''}</span><div class="prog"><i style="width:${at / list.length * 100}%"></i></div><button class="btn s" id="quit">中断する</button></div>
    <p class="muted" style="margin:0 0 4px">${[q.y ? nameOf(q) : run.title.startsWith('第') ? '' : `第${q.c}章 ${esc(ch.t)}`, r?.t ? `前に${r.n}回解いて${r.w}回間違い` : ''].filter(Boolean).join('・') || '初めての問題'}</p>
    <div class="qtext">${rich(plainQ(q.q))}</div>${source(q)}
    ${q.ch ? choicesHtml(q, V.order, V) : `<div class="typed"><input id="typed" data-key inputmode="${/^[\d.\-]+$/.test(q.ans[0]) ? 'decimal' : 'text'}" autocomplete="off" autocapitalize="off" aria-label="答え" value="${esc(V.text)}" ${V.done ? 'disabled' : ''}>${q.unit ? `<b>${esc(q.unit)}</b>` : ''}</div>`}
    ${V.done ? '' : `<div class="acts stick"><button class="btn main" id="answer">解答する</button><label class="chk"><input type="checkbox" id="unsure" ${V.unsure ? 'checked' : ''}>自信がない</label><button class="btn push" id="giveup">分からない</button></div>`}
    ${V.done ? after(q, run, redo, runs) : ''}</div>`;
  $('#quit').onclick = () => go('home');
  if (V.done) { mountAll(main, runs); bindAfter(q, run); }
  else {
    const input = $('#typed'), ready = () => { $('#answer').disabled = q.ch ? V.pick == null : !V.text.trim(); }; ready();
    if (input) { input.oninput = () => { V.text = input.value; ready(); }; if (matchMedia('(hover:hover)').matches) input.focus({ preventScroll: true }); }
    $('#unsure').onchange = e => { V.unsure = e.target.checked; };
    const pick = k => { V.pick = k; main.querySelectorAll('.ch').forEach(b => { const on = +b.dataset.k === k; b.classList.toggle('pick', on); b.setAttribute('aria-pressed', on); }); ready(); };
    main.querySelectorAll('.ch').forEach(b => b.onclick = () => pick(+b.dataset.k));
    const answer = give => { if (V.done || (!give && $('#answer').disabled)) return; judge(q, run, redo, give); };
    $('#answer').onclick = () => answer(false); $('#giveup').onclick = () => answer(true);
    keyHandler = e => {
      const n = KEYS.indexOf(e.key);
      if (q.ch && n >= 0 && n < q.ch.length) pick(V.order[n]);
      else if (e.key === 'Enter' && !e.target.closest('button:not(.ch)')) { e.preventDefault(); answer(false); }
    };
  }
}
function judge(q, run, redo, give) {
  const ok = !give && (q.ch ? V.pick === rightOf(q) : rightInput(q, V.text)), g = !ok ? 1 : V.unsure ? 2 : 3, sec = Math.min(300, Math.round((Date.now() - V.at) / 1000));
  if (give) V.pick = null;
  V.undo = { rec: qRec(q) && structuredClone(qRec(q)), n: redo ? 0 : 1, ok: ok && !redo ? 1 : 0, sec, redo, pushed: false };
  Object.assign(V, { done: true, ok, give, shownAt: Date.now() });
  if (!redo) setRec('q', q.c, q.id, graded(qRec(q), g));
  const nx = structuredClone(run); if (!redo) nx.res[q.id] = ok ? 1 : 0; if (!ok && !(redo && run.again.slice(run.i - run.ids.length + 1).includes(q.id))) { nx.again.push(q.id); V.undo.pushed = true; }
  (nx.hist ||= {})[V.i] = { order: V.order, pick: V.pick, text: V.text, ok, give, undo: V.undo };
  store.put('run', nx); addDay(V.undo.n, V.undo.ok, sec);
  P = null; quiz(); $('#verdict').scrollIntoView({ block: 'nearest' }); $('#next').focus({ preventScroll: true });
}
function after(q, run, redo, runs) {
  const r = qRec(q), sec = secOf(q), days = r ? Math.max(0, (r.t + r.S * DAY - Date.now()) / DAY) : 0;
  const code = q.run ? '```pseudo run=' + q.run.call + '\n' + q.run.src + '\n```' : q.call != null ? '```pseudo run=' + q.call + '\n' + filledCode(q) + '\n```' : /```pseudo run=/.test(q.q) ? q.q.match(/```pseudo run=[\s\S]*?\n```/)[0] : '';
  return `<p class="verdict ${V.ok ? 'yes' : 'no'}" id="verdict" role="status">${V.ok ? '正解' : V.give ? q.ch ? `正解は${LETTER[V.order.indexOf(rightOf(q))]}` : `正解は${esc(q.ans[0])}` : '不正解'}<small>${V.ok ? redo ? '覚え直せました' : `次は${days < 1 ? '今日か明日' : `約${Math.round(days)}日後`}に出します` : 'この回の最後にもう一度出します'}</small></p>
    ${q.x ? `<div class="why">${q.now ? `<div class="now"><b>出題のあとで変わったこと</b>${inline(q.now)}</div>` : ''}${q.ans ? `<p><b>答え：${esc(q.ans[0])}${esc(q.unit || '')}</b></p>` : ''}${rich(q.x)}</div>` : ''}
    ${code ? `<details class="more" open><summary>${q.run && /```pseudo[^`]*【/.test(q.q) ? '空欄に正解を入れて動かす' : 'プログラムを動かして確かめる'}</summary>${rich(code, runs)}</details>` : ''}
    ${sec ? `<details class="more"><summary>解説を読み直す：${esc(sec.h)}</summary>${rich(sec.b, runs)}<p><a href="#ch-${q.c}-${q.s + 1}">第${q.c}章を開く</a></p></details>` : ''}
    <details class="more" ${r?.m ? 'open' : ''}><summary>自分用のメモ</summary><textarea id="memo" placeholder="覚え方、間違えた理由など" aria-label="自分用のメモ">${esc(r?.m || '')}</textarea></details>
    <div class="acts stick"><button class="btn main" id="next">次へ</button><button class="btn" id="mark" aria-pressed="${!!r?.b}">${r?.b ? '印を外す' : '印を付ける'}</button>${run.hist?.[V.i + 1] ? '' : '<button class="btn push" id="undo" aria-label="この解答を取り消して解き直す">解き直す</button>'}</div>`;
}
function bindAfter(q, run) {
  const next = () => { if (Date.now() - V.shownAt < 350) return; flush(); const r = structuredClone(store.get('run') || run); if (V.i < r.i) P = V.i + 1; else { r.i++; P = null; store.put('run', r); } quiz(); scrollTo(0, 0); };
  const memo = $('#memo'); $('#next').onclick = next;
  // 最後に答えた問題だけを、答える前の状態に戻す。メモと印は残す
  if ($('#undo')) $('#undo').onclick = () => {
    flush(); const u = V.undo, r = structuredClone(store.get('run') || run), { m, b } = qRec(q) || {}, rec = { ...u.rec, ...(m && { m }), ...(b && { b }) };
    setRec('q', q.c, q.id, Object.keys(rec).length ? rec : null); addDay(-u.n, -u.ok, -u.sec);
    if (!u.redo) delete r.res[q.id]; if (u.pushed) r.again.pop(); delete r.hist[V.i]; r.i = V.i; store.put('run', r); delete VS[V.i]; P = null; quiz(); scrollTo(0, 0);
  };
  $('#mark').onclick = e => { const r = structuredClone(qRec(q) || {}); r.b = r.b ? 0 : 1; setRec('q', q.c, q.id, r); e.target.textContent = r.b ? '印を外す' : '印を付ける'; e.target.setAttribute('aria-pressed', !!r.b); };
  $('#memo').oninput = soon(() => setRec('q', q.c, q.id, { ...qRec(q), m: memo.value.trim() }));
  keyHandler = e => { if (e.key === 'Enter' && (e.target.id === 'next' || !e.target.closest('button,a,summary'))) { e.preventDefault(); next(); } };
}
function finish(run) {
  const ids = [...new Set(run.ids)].filter(id => id in run.res), one = ids.length === 1 && Q[ids[0]], miss = ids.filter(id => !run.res[id]), due = dueQs().length, c = /^第(\d\d)章/.exec(run.title)?.[1], nx = c && CH[CH.indexOf(C[c]) + 1];
  store.put('run', null); V = null; VS = {}; P = null; ended = run;
  if (UP) Trail.set('結果に戻る', backToResult); else Trail.set('前の問題', () => { store.put('run', { ...run, i: run.ids.length + run.again.length - 1 }); quiz(); scrollTo(0, 0); });
  main.innerHTML = `<div class="wrap quiz"><p class="muted" style="margin:0">${esc(run.title)}</p><h1>終わりました</h1><p class="big">${ids.length - miss.length}<small style="font-size:.5em"> / ${ids.length}問 正解</small></p>
    ${miss.length ? `<h2 style="margin:22px 0 8px">間違えた問題</h2>${miss.map(missRow).join('')}` : '<p>全問正解です。</p>'}
    <div class="acts" style="margin-top:24px">${UP ? '<button class="btn main" data-do="up">結果に戻る</button>' : ''}<a class="btn${UP ? '' : ' main'}" href="#home">ホームへ</a>${one ? `<a class="btn" href="#ch-${one.c}-${one.s + 1}">第${one.c}章の解説へ</a>` : ''}${nx && !one ? `<a class="btn" href="#ch-${nx.id}">第${nx.id}章を読む</a>` : ''}${due ? `<button class="btn" data-do="review">復習 ${due}問</button>` : ''}</div></div>`;
  main.focus({ preventScroll: true });
}
const headline = q => { const t = (q.y ? nameOf(q) + '　' : '') + q.q.replace(/```[\s\S]*?```/g, '').replace(/^(\||!\[|:::).*$/gm, '').replace(/^次の(プログラム|記述)中の.*$/m, '').replace(/~/g, '').replace(/\{\w\w:|\}/g, '').replace(/\/\//g, '/').replace(/[`*]/g, '').replace(/\s+/g, ' ').trim(); return t.length > 60 ? t.slice(0, 60) + '…' : t; };
// 午前問題には、章はあるが、当てはまる解説の節がないものがある（q.s が -1）
const secOf = q => C[q.c].secs[q.s];
const missRow = id => { const q = Q[id]; return `<div class="chap"><a href="#ch-${q.c}-${q.s + 1}">${esc(secOf(q)?.h || C[q.c].t)}</a><button class="btn s" data-do="one" data-q="${id}">もう一度</button><span class="muted" style="grid-column:1/-1">${esc(headline(q))}</span></div>`; };

// ---- 用語カード ----
let K = null;
function startCards(c) {
  const fresh = c ? TERMS.filter(t => t.c === c) : dueTerms().slice(0, 30);
  K = { list: (fresh.length ? fresh : TERMS.filter(t => !tRec(t)).slice(0, 10)).map(t => t.id), i: 0, open: false, again: new Set(), hist: [], title: c ? `第${c}章の用語` : fresh.length ? '用語の復習' : '新しい用語' };
  if (!K.list.length) K.list = shuffle(TERMS).slice(0, 10).map(t => t.id);
  go('cards');
}
function cards() {
  if (!K) return drill();
  const t = T[K.list[K.i]];
  if (K.hist.length) Trail.set('前の用語', () => { // 前の用語の評価を取り消して、選び直せるようにする
    const h = K.hist.pop(), p = T[K.list[--K.i]]; if (h.pushed) { K.again.delete(K.list.length - 1); K.list.pop(); }
    if (h.set) setRec('t', p.c, p.id, h.rec); K.open = true; K.at = 0; cards();
  }); else Trail.set();
  if (!t) { main.innerHTML = `<div class="wrap quiz"><h1>終わりました</h1><p class="aim">${K.list.length - K.again.size}語を確かめました。</p><div class="acts"><a class="btn main" href="#home">ホームへ</a><a class="btn" href="#drill">問題を選ぶ</a></div></div>`; keyHandler = null; return; }
  const flip = prefs().flip, G = [[1, '忘れていた', 'もう一度'], [2, 'あいまい', ''], [3, '思い出せた', ''], [4, 'かんたん', '']], ivl = g => { const s = graded(tRec(t), g).S; return s < 1 ? '今日か明日' : `約${Math.round(s)}日後`; };
  main.innerHTML = `<div class="wrap quiz"><div class="qhead"><b>${esc(K.title)}</b><span>${K.i + 1} / ${K.list.length}語</span><div class="prog"><i style="width:${K.i / K.list.length * 100}%"></i></div><label class="chk" style="font-size:14px"><input type="checkbox" id="flip" ${flip ? 'checked' : ''}>意味から用語を答える</label></div>
    ${flip ? `<p class="def">${esc(t.d)}</p>` : `<div class="term">${esc(t.w)}</div>`}
    ${K.open ? `${flip ? `<div class="term">${esc(t.w)}</div>` : `<p class="def">${esc(t.d)}</p>`}<p><a href="#ch-${t.c}">第${t.c}章 ${esc(C[t.c].t)}</a></p><div class="grades">${G.map(([g, l, n]) => `<button class="btn" data-g="${g}">${l}<small>${n || ivl(g)}</small></button>`).join('')}</div>` : `<div class="acts"><button class="btn main" id="open">${flip ? '用語' : '意味'}を見る</button></div>`}</div>`;
  $('#flip').onchange = e => { store.put('prefs', { ...prefs(), flip: e.target.checked }); K.open = false; cards(); };
  const open = () => { K.open = true; K.at = Date.now(); cards(); main.querySelector('[data-g="3"]').focus({ preventScroll: true }); };
  const grade = g => { if (Date.now() - K.at < 250) return; const set = !K.again.has(K.i); K.hist.push({ set, rec: tRec(t) && structuredClone(tRec(t)), pushed: g === 1 }); if (set) setRec('t', t.c, t.id, graded(tRec(t), g)); if (g === 1) { K.list.push(t.id); K.again.add(K.list.length - 1); } K.i++; K.open = false; cards(); $('#open')?.focus({ preventScroll: true }); };
  if ($('#open')) $('#open').onclick = open;
  main.querySelectorAll('[data-g]').forEach(b => b.onclick = () => grade(+b.dataset.g));
  keyHandler = e => { if (!K.open && (e.key === 'Enter' || e.key === ' ') && !e.target.closest('input')) { e.preventDefault(); open(); } else if (K.open && /^[1-4]$/.test(e.key)) grade(+e.key); };
}

// ---- 時間を計って解く ----
const examName = x => (x.y ? era(x.y) + ' ' : '') + partOf(x.kind);
function startExam(kind, y) {
  const seenLast = a => shuffle(a).sort((x, y) => (qRec(x)?.t || 0) - (qRec(y)?.t || 0));
  const pool = PAST().filter(q => kind === 'B' ? q.k === 'B' : q.k !== 'B'); let ids;
  if (y) ids = yearQs(y, kind);
  else if (kind === 'AM') { // 章ごとの問題数の割合を保って選ぶ
    const a = pool, by = Object.values(Object.groupBy(a, q => q.c)).map(seenLast); ids = by.flatMap(x => x.slice(0, Math.floor(x.length * 30 / a.length)));
    const rest = seenLast(a.filter(q => !ids.includes(q))); ids = ids.concat(rest.slice(0, 30 - ids.length));
  } else { const sec = pool.filter(q => q.c === '17'), alg = pool.filter(q => q.c !== '17'); ids = seenLast(alg).slice(0, 8).concat(seenLast(sec).slice(0, 2)); }
  const min = ids.length * { A: 1.5, AM: 1.5, B: 5, M: 1.875 }[kind], now = Date.now();
  store.put('exam', { kind, y: y || 0, ids: ids.map(q => q.id), order: Object.fromEntries(ids.map(q => [q.id, q.ch ? orderOf(q) : 0])), ans: {}, i: 0, start: now, end: now + min * 6e4 }); result = null;
  go('exam');
}
function exam() {
  const x = store.get('exam');
  if (!x) return result ? examResult() : drill();
  if (Date.now() >= x.end) return gradeExam(x);
  const q = Q[x.ids[x.i]], st = { pick: x.ans[q.id], done: false }, n = x.ids.filter(id => x.ans[id] != null && x.ans[id] !== '').length;
  const save = o => { store.put('exam', { ...store.get('exam'), ...o }); };
  main.innerHTML = `<div class="wrap quiz"><div class="qhead"><b>${examName(x)}の練習</b><span>${x.i + 1} / ${x.ids.length}問</span><span class="clock push" id="clock" role="timer"></span></div>
    ${q.y && !x.y ? `<p class="muted" style="margin:0 0 4px">${nameOf(q)}</p>` : ''}<div class="qtext">${rich(plainQ(q.q))}</div>${source(q)}${q.ch ? choicesHtml(q, x.order[q.id], st) : `<div class="typed"><input id="typed" autocomplete="off" aria-label="答え" value="${esc(x.ans[q.id] || '')}">${q.unit ? `<b>${esc(q.unit)}</b>` : ''}</div>`}
    <div class="acts stick"><button class="btn" id="prev" ${x.i ? '' : 'disabled'}>前へ</button><button class="btn main" id="next" ${x.i < x.ids.length - 1 ? '' : 'disabled'}>次へ</button><button class="btn push" id="end">終えて答え合わせ</button></div>
    <div id="sure" hidden class="why" style="margin-top:12px"></div>
    <div class="grid" aria-label="問題の一覧">${x.ids.map((id, i) => `<button class="${x.ans[id] != null && x.ans[id] !== '' ? 'done ' : ''}${i === x.i ? 'cur' : ''}" data-i="${i}" aria-label="${i + 1}問目${x.ans[id] != null ? '（解答済み）' : ''}">${i + 1}</button>`).join('')}</div></div>`;
  const clock = () => { const s = Math.max(0, Math.round((x.end - Date.now()) / 1000)); $('#clock').textContent = `残り ${Math.floor(s / 60)}:${pad(s % 60)}`; if (!s) { clearInterval(tick); gradeExam(store.get('exam')); } }; clearInterval(tick); tick = setInterval(clock, 1000); clock();
  const move = i => { save({ i }); exam(); scrollTo(0, 0); };
  if (x.i) Trail.set('前の問題', () => move(x.i - 1)); else Trail.set();
  main.querySelectorAll('.ch').forEach(b => b.onclick = () => { save({ ans: { ...store.get('exam').ans, [q.id]: +b.dataset.k } }); exam(); });
  if ($('#typed')) $('#typed').onchange = e => { save({ ans: { ...store.get('exam').ans, [q.id]: e.target.value.trim() } }); };
  $('#prev').onclick = () => move(x.i - 1); $('#next').onclick = () => move(x.i + 1);
  main.querySelectorAll('[data-i]').forEach(b => b.onclick = () => move(+b.dataset.i));
  $('#end').onclick = () => { const s = $('#sure'), now = Object.values(store.get('exam').ans).filter(v => v !== '').length; s.hidden = false; s.innerHTML = `<p>${now < x.ids.length ? `まだ解いていない問題が${x.ids.length - now}問あります。` : '全部解きました。'}答え合わせをしますか。</p><button class="btn main" id="yes">答え合わせをする</button>`; $('#yes').onclick = () => gradeExam(store.get('exam')); $('#yes').focus(); s.scrollIntoView({ block: 'nearest' }); };
  keyHandler = e => { const b = q.ch && KEYS.includes(e.key) && main.querySelectorAll('.ch')[KEYS.indexOf(e.key)]; if (b) b.click(); else if (e.key === 'ArrowRight' && x.i < x.ids.length - 1) move(x.i + 1); else if (e.key === 'ArrowLeft' && x.i) move(x.i - 1); };
}
let result = null;
function gradeExam(x) {
  clearInterval(tick); keyHandler = null; Trail.set();
  const ok = id => { const q = Q[id], a = x.ans[id]; return a != null && a !== '' && (q.ch ? a === rightOf(q) : rightInput(q, a)); }, good = x.ids.filter(ok), miss = x.ids.filter(id => !ok(id)), sec = Math.round((Math.min(Date.now(), x.end) - x.start) / 1000);
  // 答えていない問題は、間違いとして記録しない
  const did = x.ids.filter(id => x.ans[id] != null && x.ans[id] !== '');
  for (const id of did) setRec('q', Q[id].c, id, graded(qRec(Q[id]), ok(id) ? 3 : 1));
  addDay(did.length, good.length, sec); store.put('ex-' + x.start, { kind: x.kind, y: x.y || 0, n: x.ids.length, ok: good.length, sec }); store.put('exam', null);
  result = { x, good, miss, sec, skip: x.ids.length - did.length }; examResult(); scrollTo(0, 0);
}
function examResult() {
  const { x, good, miss, sec, skip } = result;
  main.innerHTML = `<div class="wrap quiz"><p class="muted" style="margin:0">${examName(x)}の練習</p><h1>答え合わせ</h1><p class="big">${good.length}<small style="font-size:.5em"> / ${x.ids.length}問 正解</small></p><p>かかった時間は${Math.floor(sec / 60)}分${sec % 60}秒です。本番の点数は問題ごとの難しさから計算されるので、この正解数から本番の点数は分かりません。${skip ? `答えなかった${skip}問は、学習の記録には入れていません。` : ''}</p>
    ${miss.length ? `<h2 style="margin:22px 0 8px">${skip ? '間違えた問題と答えなかった問題' : '間違えた問題'}</h2>${miss.map(missRow).join('')}` : ''}<div class="acts" style="margin-top:24px"><a class="btn main" href="#home">ホームへ</a></div></div>`;
}

// ---- 擬似言語を自由に試す ----
function lab() {
  const samples = CH.flatMap(c => c.secs.flatMap(s => [...s.b.matchAll(/```pseudo run=([^\n]*)\n([\s\S]*?)\n```/g)].map(m => ({ t: `${c.id}　${s.h}`, call: m[1], src: m[2] }))));
  const cur = store.get('lab') || samples[0];
  main.innerHTML = `<div class="wrap"><h1>擬似言語を試す</h1><p class="aim">試験と同じ書き方のプログラムを、書き換えて動かせます。半角の <code>&lt;-</code> <code>&lt;=</code> <code>!=</code> <code>/</code> でも書けます。</p>
    <div class="stage" style="margin-top:20px;gap:24px"><div><label for="sample">例を読み込む</label><select id="sample"><option value="">選んでください</option>${samples.map((s, i) => `<option value="${i}">${esc(s.t)}</option>`).join('')}</select>
      <label for="src">プログラム</label><textarea class="src" id="src" spellcheck="false" autocapitalize="off">${esc(cur.src)}</textarea>
      <div class="keys" aria-label="記号を入れる">${['←', '＝', '≠', '≦', '≧', '＜', '＞', '＋', '－', '×', '÷', ' の商', 'の要素数', '○', '整数型: '].map(k => `<button data-ins="${k}">${k.trim()}</button>`).join('')}</div>
      <label for="call">呼び出し方（関数を書いたとき）</label><input type="text" id="call" value="${esc(cur.call)}" spellcheck="false" autocapitalize="off" style="width:100%;min-height:44px;border:1.5px solid var(--line);border-radius:8px;background:var(--bg);padding:4px 10px;font:16px ui-monospace,Consolas,monospace">
      <div class="acts"><button class="btn main" id="go">動かす</button></div></div>
      <div id="result"></div></div></div>`;
  const src = $('#src'), call = $('#call'), keep = () => store.put('lab', { src: src.value, call: call.value });
  const later = soon(keep); src.oninput = call.oninput = later;
  $('#sample').onchange = e => { const s = samples[e.target.value]; if (s) { src.value = s.src; call.value = s.call; keep(); start(); } };
  main.querySelectorAll('[data-ins]').forEach(b => b.onclick = () => { src.setRangeText(b.dataset.ins, src.selectionStart, src.selectionEnd, 'end'); src.focus(); });
  const start = () => { const el = document.createElement('div'); el.className = 'runner'; $('#result').replaceChildren(el); mountRunner(el, { src: src.value, call: call.value }, { open: true, lab: true }); return el; };
  $('#go').onclick = () => { keep(); start().scrollIntoView({ block: 'nearest' }); };
  start();
}

// ---- 記録と設定 ----
function log() {
  const days = store.ids('day-').map(k => ({ d: k.slice(4), ...store.get(k) })), tot = days.reduce((a, d) => ({ n: a.n + d.n, ok: a.ok + d.ok, sec: a.sec + d.sec }), { n: 0, ok: 0, sec: 0 }), exs = store.ids('ex-').sort().reverse().slice(0, 10).map(k => ({ at: +k.slice(3), ...store.get(k) }));
  const t0 = new Date(); t0.setHours(12, 0, 0, 0); const cells = []; const weeks = 18; const from = new Date(t0); from.setDate(from.getDate() - from.getDay() - (weeks - 1) * 7);
  for (const d = new Date(from); d <= t0; d.setDate(d.getDate() + 1)) { const v = store.get('day-' + dayKey(d.getTime()))?.n || 0; cells.push(`<i class="${v ? v < 5 ? 'l2' : 'l3' : ''}" title="${d.getMonth() + 1}/${d.getDate()} ${v}問"></i>`); }
  const rows = CH.map(c => { const rs = QS.filter(q => q.c === c.id).map(qRec).filter(r => r?.t), n = rs.reduce((a, r) => a + r.n, 0), w = rs.reduce((a, r) => a + r.w, 0); return { c, n, p: n ? (n - w) / n : null, r: rs.length ? rs.reduce((a, r) => a + recall(r), 0) / rs.length : null }; }).filter(x => x.n).sort((a, b) => a.p - b.p);
  const p = prefs();
  main.innerHTML = `<div class="wrap"><h1>記録</h1><div class="nums"><div><b>${tot.n}</b><span>解いた回数</span></div><div><b>${tot.n ? Math.round(tot.ok / tot.n * 100) + '%' : '—'}</b><span>正解の割合</span></div><div><b>${days.filter(d => d.n).length}</b><span>学習した日数</span></div><div><b>${Math.floor(tot.sec / 3600)}<small style="font-size:18px">時間</small>${Math.floor(tot.sec % 3600 / 60)}<small style="font-size:18px">分</small></b><span>解いた時間</span></div></div>
    <section class="sec"><h2>学習した日</h2><div class="heat" style="margin-top:12px" role="img" aria-label="この${weeks}週間に学習した日の図">${cells.join('')}</div></section>
    <section class="sec"><h2>章ごとの様子</h2>${rows.length ? `<p class="muted">正解の割合が低い順です。「今の記憶」は、今思い出せる見込みの平均です。</p><div class="scroll"><table><thead><tr><th>章</th><th class="n">解いた回数</th><th class="n">正解</th><th class="n">今の記憶</th></tr></thead><tbody>${rows.map(x => `<tr><td><a href="#ch-${x.c.id}">${x.c.id} ${esc(x.c.t)}</a></td><td class="n">${x.n}</td><td class="n">${Math.round(x.p * 100)}%</td><td class="n">${Math.round(x.r * 100)}%</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted" style="margin-top:8px">問題を解くと、ここに章ごとの正解の割合が出ます。</p>'}</section>
    ${exs.length ? `<section class="sec"><h2>時間を計った練習</h2><div class="scroll"><table><tbody>${exs.map(e => `<tr><td>${dayKey(e.at).replaceAll('-', '/')}</td><td>${examName(e)}</td><td class="n">${e.ok} / ${e.n}問</td><td class="n">${Math.floor(e.sec / 60)}分</td></tr>`).join('')}</tbody></table></div></section>` : ''}
    <section class="sec"><h2>試験について</h2><div class="scroll" style="margin-top:8px"><table><thead><tr><th></th><th>科目A</th><th>科目B</th></tr></thead><tbody><tr><td>時間と問題数</td><td>90分・60問</td><td>100分・20問</td></tr><tr><td>形式</td><td>四肢択一</td><td>多肢選択。アルゴリズムとプログラミング16問、情報セキュリティ4問</td></tr><tr><td>合格</td><td colspan="2">科目A・Bの両方で、1,000点満点中600点以上</td></tr></tbody></table></div>
      <p>2027年4月から試験の制度が変わります。基本情報技術者試験は続き、試験時間と問題数は同じです。科目Aは出題範囲の分け方、科目Bは表記などが変わりますが、問われる知識や技能の範囲そのものは変わらないとされています。</p>
      <p class="muted">2026年12月に IPA（情報処理推進機構）の公式サイトで確認しました。申し込みの前に<a href="https://www.ipa.go.jp/shiken/kubun/fe.html" target="_blank" rel="noopener">公式の案内</a>を確かめてください。</p></section>
    <section class="sec"><h2>問題について</h2><p style="margin-top:8px">過去問は全${PAST().length}問で、どれも IPA が公開しているものです。出典は問題ごとに書いています。</p><ul><li>令和5〜8年度の「公開問題」：各年度の科目A 20問、科目B 6問。<a href="https://www.ipa.go.jp/shiken/mondai-kaiotu/sg_fe/koukai/index.html" target="_blank" rel="noopener">元の冊子（IPA）</a></li><li>平成29年度〜令和元年度の午前問題：春期と秋期の6回、各80問。<a href="https://www.ipa.go.jp/shiken/mondai-kaiotu/index.html" target="_blank" rel="noopener">元の冊子（IPA）</a></li></ul><p>令和2〜4年度は会場のコンピューターで受ける試験になり、問題は公開されていません。</p><p>解説と選択肢ごとの理由は、IPA のものではなく、このアプリで書いたものです。章ごとの「自作の確認問題」は、過去問を補うために作った問題で、試験には出ていません。</p></section>
    <section class="sec" style="max-width:420px"><h2 style="margin-bottom:10px">設定</h2><label for="date">試験日</label><input type="date" id="date" value="${esc(p.date || '')}"><label for="theme">画面の明るさ</label><select id="theme"><option value="">端末に合わせる</option><option value="light">明るい</option><option value="dark">暗い</option></select>
      <div class="acts"><button class="btn s" id="wipe">学習の記録を消す</button></div><div id="sure" hidden class="why" style="margin-top:10px"></div></section></div>`;
  $('#date').onchange = e => store.put('prefs', { ...prefs(), date: e.target.value });
  const th = $('#theme'); th.value = Look.get(); th.onchange = () => Look.set(th.value);
  $('#wipe').onclick = () => { const s = $('#sure'); s.hidden = false; s.innerHTML = '<p>解いた記録、メモ、印がすべて消えます。元に戻せません。</p><button class="btn" id="yes">すべて消す</button>'; $('#yes').onclick = () => { for (const k of store.ids('')) if (k !== 'prefs' && k !== 'lab') store.put(k, null); V = K = ended = UP = result = null; VS = {}; log(); }; };
}

try {
  [CH, QS] = await Promise.all([load('chapters.json'), load('questions.json')]);
  C = Object.fromEntries(CH.map(c => [c.id, c])); Q = Object.fromEntries(QS.map(q => [q.id, q]));
  TERMS = CH.flatMap(c => c.terms.map(([w, d]) => ({ id: hash(w), c: c.id, w, d }))); T = Object.fromEntries(TERMS.map(t => [t.id, t]));
  render();
} catch { main.innerHTML = '<p class="wait">問題を読み込めませんでした。通信を確認して、ページを開き直してください。</p>'; }
