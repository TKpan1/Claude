// 解説：章の一覧と、章の本文
import { $, main } from '../dom.js';
import { C, CH, TERMS, chQs, count, level, nameOf, ownQs, qRec, shortOf, solved } from '../learn.js';
import { groups, mountAll } from '../parts.js';
import { esc } from '../inline.js';
import { rich } from '../text.js';
import { mark } from './marks.js';
import { LOT } from './quiz.js';

// ---- 章の一覧 ----
const entry = c => {
  const all = chQs(c.id).length;
  const n = solved(c.id);
  return `<a class="entry" href="#ch-${c.id}">${mark(c.id)}<b><small>${c.id}</small>${esc(c.t)}</b>
    <span>${esc(c.aim)}<em>過去問 ${all}問${n ? `のうち${n}問を解いた` : ''}</em></span></a>`;
};

// 言葉の出てくる節。見出し、本文の小見出しと太字、そのほかの本文の順に並べる
const MAX_PLACES = 8;
function placesOf(word) {
  const has = t => t.toLowerCase().includes(word);
  const rank = s => (has(s.h) ? 0 : (s.b.match(/\*\*.+?\*\*|^### .+$/gm) || []).some(has) ? 1 : has(s.b) ? 2 : 3);
  return CH.flatMap(c => c.secs.map((s, k) => ({ c, s, k, rank: rank(s) })))
    .filter(x => x.rank < 3)
    .sort((x, y) => x.rank - y.rank)
    .slice(0, MAX_PLACES);
}

function foundHtml(word) {
  if (!word) return '';
  const terms = TERMS.filter(t => (t.w + t.d).toLowerCase().includes(word))
    .map(t => `<div><dt>${esc(t.w)}</dt><dd>${esc(t.d)} <a href="#ch-${t.c}">第${t.c}章</a></dd></div>`)
    .join('');
  const places = placesOf(word)
    .map(({ c, s, k }) => `<li><a href="#ch-${c.id}-${k + 1}">第${c.id}章 ${esc(s.h)}</a></li>`)
    .join('');
  if (!terms && !places) return '<p class="muted">見つかりませんでした。別の言葉でも試してください。</p>';
  return `${places ? `<h2>解説</h2><ul>${places}</ul>` : ''}${terms ? `<h2>用語</h2><dl class="terms">${terms}</dl>` : ''}`;
}

export function book() {
  main.innerHTML = `<div class="wrap"><h1>解説</h1>
    <p class="find"><input type="search" id="find" placeholder="言葉でさがす（例：正規化）" aria-label="解説と用語を言葉でさがす"></p>
    <div class="found" id="found" aria-live="polite"></div>
    <p><a class="btn" href="#sums">計算の式をまとめて見る</a></p>
    <div class="index">${groups()
      .map(([g, list]) => `<section><h2>${esc(g)}</h2>${list.map(entry).join('')}</section>`)
      .join('')}</div></div>`;
  $('#find').oninput = e => {
    $('#found').innerHTML = foundHtml(e.target.value.trim().toLowerCase());
  };
}

// ---- 章の本文 ----
const oneButton = q =>
  `<button data-do="one" data-q="${q.id}" aria-label="${nameOf(q)}を解く"><i class="${level(qRec(q))}"></i>${shortOf(q)}</button>`;

// 節の終わりに置く過去問。k は節の番号で、-1 はどの節にも当てはまらない問題
function pasts(c, k) {
  const qs = chQs(c).filter(q => q.s === k);
  if (!qs.length) return '';
  const label = k < 0 ? 'この章のほかの過去問' : 'この内容の過去問';
  return `<div class="pasts"><button class="btn s" data-do="secq" data-c="${c}" data-s="${k}">${label}を解く<span class="muted">${count(qs)}/${qs.length}</span></button>
    ${qs.length > 1 ? `<details><summary>1問ずつ選ぶ</summary><div class="list">${qs.map(oneButton).join('')}</div></details>` : ''}</div>`;
}

function chapterActs(c) {
  const all = chQs(c).length;
  const left = all - solved(c);
  const own = ownQs(c);
  const next = CH[CH.indexOf(C[c]) + 1];
  const label =
    left > LOT
      ? `過去問を${LOT}問解く（残り${left}問）`
      : left && left < all
        ? `過去問の残り${left}問を解く`
        : `この章の過去問${Math.min(all, LOT)}問を解く`;
  return `<div class="acts"><button class="btn main" data-do="chq" data-c="${c}">${label}</button>
    <button class="btn" data-do="own" data-c="${c}">自作の確認問題 ${count(own)}/${own.length}</button>
    <button class="btn" data-do="terms" data-c="${c}">用語カード ${C[c].terms.length}語</button>
    ${next ? `<a class="btn" href="#ch-${next.id}">第${next.id}章へ</a>` : ''}</div>`;
}

// 目次で、今読んでいる節を示す
let watcher = null;
function followReading() {
  watcher?.disconnect();
  const links = [...main.querySelectorAll('.secs a')];
  const here = $('.jump small');
  const heads = [...main.querySelectorAll('article > h2')];
  const update = () => {
    const now = heads.findLast(h => h.getBoundingClientRect().top < innerHeight * 0.3) || heads[0];
    for (const a of links)
      a.dataset.to === now.id ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current');
    here.textContent = now.querySelector('small')?.textContent ?? '用語';
  };
  // 画面の上側は広く取り、一度に大きく動いたときも、通り過ぎた見出しを数える
  watcher = new IntersectionObserver(update, { rootMargin: '100000px 0px -70% 0px' });
  heads.forEach(h => watcher.observe(h));
}

export function chapter({ c, s }) {
  const ch = C[c];
  if (!ch) return book();
  const runs = [];
  const wide = matchMedia('(min-width: 961px)').matches;
  const sections = ch.secs
    .map(
      (x, k) =>
        `<h2 id="s${k + 1}" tabindex="-1"><small>${c}-${k + 1}</small>${esc(x.h)}</h2>${rich(x.b, runs, true)}${pasts(c, k)}`,
    )
    .join('');
  // 数は、その節で扱う過去問の数。よく出る所の目安になる
  const links = ch.secs
    .map((x, k) => {
      const n = chQs(c).filter(q => q.s === k).length;
      return `<li><a href="#ch-${c}-${k + 1}" data-to="s${k + 1}"><small>${c}-${k + 1}</small><span>${esc(x.h)}</span><small>${n ? n + '問' : ''}</small></a></li>`;
    })
    .join('');
  const contents = `<ol class="secs">${links}</ol>`;
  const terms = ch.terms.map(([w, d]) => `<div><dt>${esc(w)}</dt><dd>${esc(d)}</dd></div>`).join('');
  main.innerHTML = `<section class="band"><div class="wrap"><p class="muted tight">第${c}章・${esc(ch.g)}</p><h1>${esc(ch.t)}</h1><p class="lead">${esc(ch.aim)}</p></div></section>
    <div class="wrap read"><details class="toc"${wide ? ' open' : ''}><summary>この章の内容</summary><p class="muted">右の数は、その内容の過去問の数です。</p>${contents}</details>
    <article>${sections}${pasts(c, -1)}<h2 id="terms">用語のまとめ</h2><dl class="terms">${terms}</dl>${chapterActs(c)}</article></div>
    <button class="btn s jump" popovertarget="secs">目次<small></small></button><div class="sheet-toc" id="secs" popover>${contents}</div>`;
  $('#secs').onclick = e => e.target.closest('a') && $('#secs').hidePopover();
  mountAll(main, runs);
  followReading();
  if (s)
    requestAnimationFrame(() => {
      const h = $('#s' + s);
      h?.scrollIntoView();
      h?.focus({ preventScroll: true });
    });
}
