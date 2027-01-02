// 問題の選び方
import { $, main } from '../dom.js';
import {
  CH,
  UNIQ,
  YEARS,
  chQs,
  dueQs,
  dueTerms,
  era,
  isAm,
  nextCh,
  qRec,
  solved,
  store,
  weakQs,
  yearQs,
} from '../learn.js';
import { ACT } from '../nav.js';
import { yearList } from '../parts.js';
import { esc } from '../inline.js';

const MINUTES = { A: 1.5, B: 5 };
export function drill() {
  const due = dueQs().length;
  const weak = weakQs().length;
  const mk = UNIQ().filter(q => qRec(q)?.b).length;
  const seen = UNIQ().filter(q => qRec(q)?.t).length;
  const dt = dueTerms().length;
  const run = store.get('run');
  const ex = store.get('exam');
  const b = (act, label, n, main) =>
    `<button class="btn wide count${main ? ' main' : ''}" data-do="${act}" ${n ? '' : 'disabled'}><span>${label}</span><span>${n}問</span></button>`;
  main.innerHTML = `<div class="wrap"><h1>問題</h1>${run ? `<p class="lead">「${esc(run.title)}」が途中です。<button class="btn s main" data-do="resume">続きから</button></p>` : ''}
    <h2 class="sec">過去問を年度で選ぶ</h2>${yearList()}
    <div class="modes"><section><h3>くり返す</h3>${b('review', '今日の復習', Math.min(30, due), true)}${b('weak', '間違えたことのある問題', Math.min(20, weak))}${b('marked', '印を付けた問題', mk)}${b('random', '解いた問題からまぜこぜ', Math.min(10, seen))}</section>
    <section><h3>章で選ぶ</h3><label for="pick">章（解いた過去問の数）</label><select id="pick">${CH.map(c => `<option value="${c.id}">${c.id}　${esc(c.t)}（${solved(c.id)}/${chQs(c.id).length}）</option>`).join('')}</select><button class="btn wide" id="pickq">この章の過去問を解く</button><button class="btn wide" id="picko">自作の確認問題を解く</button></section>
    <section><h3>用語カード</h3><button class="btn wide" data-do="terms">${dt ? `復習 ${dt}語` : '新しい用語 10語'}</button></section>
    <section><h3>時間を計って解く</h3><p>1問あたりの時間は本番と同じです。答え合わせは最後に行います。</p>${
      ex
        ? '<a class="btn main wide" href="#exam">途中の練習を続ける</a>'
        : `<label for="ey">解く問題</label><select id="ey"><optgroup label="年度をまぜる"><option value="AM:">科目Aと午前から30問（45分）</option><option value="B:">科目Bから10問（50分）</option></optgroup><optgroup label="科目A・科目B">${YEARS()
            .filter(y => !isAm(y))
            .flatMap(y =>
              ['A', 'B']
                .map(k => [k, yearQs(y, k).length])
                .filter(([, n]) => n)
                .map(([k, n]) => `<option value="${k}:${y}">${era(y)} 科目${k}（${n}問・${n * MINUTES[k]}分）</option>`),
            )
            .join('')}</optgroup><optgroup label="午前">${YEARS()
            .filter(isAm)
            .map(y => `<option value="M:${y}">${era(y)} 午前（80問・150分）</option>`)
            .join(
              '',
            )}</optgroup></select><button class="btn wide" data-do="exam">始める</button><p class="muted">本番は、科目Aが60問90分、科目Bが20問100分です。公式サンプル（2022年12月）を選ぶと、本番と同じ問題数と時間になります。</p>`
    }</section></div></div>`;
  const nx = nextCh();
  if (nx) $('#pick').value = nx.id;
  for (const [id, a] of [
    ['#pickq', 'chq'],
    ['#picko', 'own'],
  ])
    $(id).onclick = () => ACT[a]({ dataset: { c: $('#pick').value } });
}
