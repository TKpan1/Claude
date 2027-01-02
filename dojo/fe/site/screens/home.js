// ホーム：今日の復習、年度と章ごとの進み具合
import { DAY, dayKey, main } from '../dom.js';
import { CH, PAST, QS, chQs, count, dueQs, dueTerms, nextCh, prefs, qRec, recall, solved, store } from '../learn.js';
import { LEGEND, dots, groups, yearList } from '../parts.js';
import { esc } from '../inline.js';

function chapRow(c) {
  const qs = chQs(c.id);
  const n = solved(c.id);
  return `<div class="chap"><a href="#ch-${c.id}">${c.id}　${esc(c.t)}</a><button class="btn s" data-do="chq" data-c="${c.id}" aria-label="第${c.id}章の過去問を解く">過去問 ${n}/${qs.length}</button><div class="dots${qs.length > 26 ? ' many' : ''}" aria-hidden="true">${dots(qs)}</div></div>`;
}
// 試験の予定。IPA のページで確かめた日と出典を添え、新しい制度が始まったら出さない
const NEW_SYSTEM = '2027-04-01';
const IPA = 'https://www.ipa.go.jp/shiken/';
const plan = () =>
  dayKey() >= NEW_SYSTEM
    ? ''
    : `<details class="more plan"><summary>試験の予定：今の制度で受けられるのは2027年3月まで</summary>
    <ul><li>試験は2026年12月28日から休止中です。申込みは2027年1月15日、試験は1月19日に始まる予定です。</li>
    <li>2027年4月からは、新しい制度で出題されます。今の過去問と同じ制度で受けるなら、3月までに受けます。</li>
    <li>4月からも、問題数と時間は同じです（科目Aが60問90分、科目Bが20問100分）。問われる知識の範囲も変わらないとされていますが、出題範囲の用語には AI やデータの言葉が増えます。その分は第18章と第19章、各章の終わりの節に入れてあります。</li></ul>
    <p class="muted">2027年1月2日に IPA のサイトで確かめました。出典：<a href="${IPA}2026/cbt-202701-yotei.html" target="_blank" rel="noopener">2027年1月以降の実施予定</a>、<a href="${IPA}syllabus/henkou/2026/20261222.html" target="_blank" rel="noopener">新しい制度のシラバス</a></p></details>`;

export function home() {
  const due = dueQs();
  const dt = dueTerms();
  const run = store.get('run');
  const ex = store.get('exam');
  const next = nextCh();
  const today = store.get('day-' + dayKey());
  const past = PAST();
  const done = count(past);
  const firm = past.filter(q => recall(qRec(q)) >= 0.8).length;
  const left = prefs().date
    ? Math.ceil((new Date(prefs().date + 'T00:00') - new Date(dayKey() + 'T00:00')) / DAY)
    : null;
  const begin = !count(QS);
  const first = next || CH[0];
  main.innerHTML = `<section class="band"><div class="wrap"><div class="today"><div><h1>${begin ? '第01章を読むところから始めます' : due.length ? `今日の復習は${due.length}問です` : '今日の復習はありません'}</h1>
    <p class="muted tight">${begin ? '解説を読み、その内容の過去問を解きます。下の年度から選んで、いきなり解くこともできます。解いた問題は、忘れた頃にここへ出てきます。' : due.length ? '忘れかけているものから順に出します。' : next ? `次は第${next.id}章「${esc(next.t)}」です。` : '過去問をすべて解き終えています。'}${left != null && left >= 0 ? ` 試験日まであと${left}日。` : ''}</p>
    <div class="nums"><div><b>${done}<small> / ${past.length}</small></b><span>解いた過去問</span></div><div><b>${firm}</b><span>覚えている過去問</span></div><div><b>${today?.n || 0}</b><span>今日解いた数</span></div></div></div>
    <div class="row">${run ? `<button class="btn main" data-do="resume">「${esc(run.title)}」の続き</button>` : ex ? '<a class="btn main" href="#exam">時間を計る練習の続き</a>' : due.length ? '<button class="btn main" data-do="review">復習を始める</button>' : `<a class="btn main" href="#ch-${first.id}">第${first.id}章を読む</a>`}</div></div></div></section>
    <div class="wrap">${plan()}<div class="row"><h2>年度で選ぶ</h2>${due.length && run ? `<button class="btn s push" data-do="review">復習 ${due.length}問</button>` : ''}${dt.length ? `<button class="btn s ${due.length && run ? '' : 'push'}" data-do="terms">用語の復習 ${dt.length}語</button>` : ''}</div><p class="muted tight">IPA が公開した基本情報技術者試験の問題です。</p>${LEGEND}
    ${yearList()}<h2 class="sec">章で選ぶ</h2>
    <div class="map">${groups()
      .map(([g, cs]) => `<section><h3>${esc(g)}</h3>${cs.map(chapRow).join('')}</section>`)
      .join('')}</div></div>`;
}
