// 記録と設定
import { $, dayKey, main } from '../dom.js';
import { CH, PAST, UNIQ, prefs, qRec, recall, store } from '../learn.js';
import { esc } from '../inline.js';
import { resetCards } from './cards.js';
import { examName, resetExam } from './exam.js';
import { resetQuiz } from './quiz.js';

export function log() {
  const days = store.ids('day-').map(k => ({ d: k.slice(4), ...store.get(k) }));
  const tot = days.reduce((a, d) => ({ n: a.n + d.n, ok: a.ok + d.ok, sec: a.sec + d.sec }), { n: 0, ok: 0, sec: 0 });
  const exs = store
    .ids('ex-')
    .sort()
    .reverse()
    .slice(0, 10)
    .map(k => ({ at: +k.slice(3), ...store.get(k) }));
  const t0 = new Date();
  t0.setHours(12, 0, 0, 0);
  const cells = [];
  const weeks = 18;
  const from = new Date(t0);
  from.setDate(from.getDate() - from.getDay() - (weeks - 1) * 7);
  for (const d = new Date(from); d <= t0; d.setDate(d.getDate() + 1)) {
    const v = store.get('day-' + dayKey(d.getTime()))?.n || 0;
    cells.push(`<i class="${v ? (v < 5 ? 'l2' : 'l3') : ''}" title="${d.getMonth() + 1}/${d.getDate()} ${v}問"></i>`);
  }
  const rows = CH.map(c => {
    const rs = UNIQ()
      .filter(q => q.c === c.id)
      .map(qRec)
      .filter(r => r?.t);
    const n = rs.reduce((a, r) => a + r.n, 0);
    const w = rs.reduce((a, r) => a + r.w, 0);
    return { c, n, p: n ? (n - w) / n : null, r: rs.length ? rs.reduce((a, r) => a + recall(r), 0) / rs.length : null };
  })
    .filter(x => x.n)
    .sort((a, b) => a.p - b.p);
  const p = prefs();
  main.innerHTML = `<div class="wrap"><h1>記録</h1><div class="nums"><div><b>${tot.n}</b><span>解いた回数</span></div><div><b>${tot.n ? Math.round((tot.ok / tot.n) * 100) + '%' : '—'}</b><span>正解の割合</span></div><div><b>${days.filter(d => d.n).length}</b><span>学習した日数</span></div><div><b>${Math.floor(tot.sec / 3600)}<small>時間</small>${Math.floor((tot.sec % 3600) / 60)}<small>分</small></b><span>解いた時間</span></div></div>
    <section class="sec"><h2>学習した日</h2><div class="heat" role="img" aria-label="この${weeks}週間に学習した日の図">${cells.join('')}</div></section>
    <section class="sec"><h2>章ごとの様子</h2>${rows.length ? `<p class="muted">正解の割合が低い順です。「今の記憶」は、今思い出せる見込みの平均です。</p><div class="scroll"><table><thead><tr><th>章</th><th class="n">解いた回数</th><th class="n">正解</th><th class="n">今の記憶</th></tr></thead><tbody>${rows.map(x => `<tr><td><a href="#ch-${x.c.id}">${x.c.id} ${esc(x.c.t)}</a></td><td class="n">${x.n}</td><td class="n">${Math.round(x.p * 100)}%</td><td class="n">${Math.round(x.r * 100)}%</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">問題を解くと、ここに章ごとの正解の割合が出ます。</p>'}</section>
    ${exs.length ? `<section class="sec"><h2>時間を計った練習</h2><div class="scroll"><table><tbody>${exs.map(e => `<tr><td>${dayKey(e.at).replaceAll('-', '/')}</td><td>${examName(e)}</td><td class="n">${e.ok} / ${e.n}問</td><td class="n">${Math.floor(e.sec / 60)}分</td></tr>`).join('')}</tbody></table></div></section>` : ''}
    <section class="sec"><h2>試験について</h2><div class="scroll"><table><thead><tr><th></th><th>科目A</th><th>科目B</th></tr></thead><tbody><tr><td>時間と問題数</td><td>90分・60問</td><td>100分・20問</td></tr><tr><td>形式</td><td>四肢択一</td><td>多肢選択。アルゴリズムとプログラミング16問、情報セキュリティ4問</td></tr><tr><td>合格</td><td colspan="2">科目A・Bの両方で、1,000点満点中600点以上</td></tr></tbody></table></div>
      <p>2027年4月から試験の制度が変わります。基本情報技術者試験は続き、試験時間と問題数は同じです。科目Aは出題範囲の分け方、科目Bは表記などが変わりますが、問われる知識や技能の範囲そのものは変わらないとされています。</p>
      <p class="muted">2027年1月に IPA（情報処理推進機構）の公式サイトで確認しました。申し込みの前に<a href="https://www.ipa.go.jp/shiken/kubun/fe.html" target="_blank" rel="noopener">公式の案内</a>を確かめてください。</p></section>
    <section class="sec"><h2>問題について</h2><p>過去問は全${PAST().length}問（サンプル問題を含み、同じ内容の問題は1問と数えています）で、どれも IPA が公開しているものです。出典は問題ごとに書いています。</p><ul><li>令和5〜8年度の「公開問題」：各年度の科目A 20問、科目B 6問。<a href="https://www.ipa.go.jp/shiken/mondai-kaiotu/sg_fe/koukai/index.html" target="_blank" rel="noopener">元の冊子（IPA）</a></li><li>公式サンプル：今の形式が始まる前に公開された見本。2022年12月の科目A 60問と科目B 20問、2022年4月の科目B 6問。<a href="https://www.ipa.go.jp/shiken/syllabus/henkou/2022/20220425.html" target="_blank" rel="noopener">元の冊子（IPA）</a></li><li>平成29年度〜令和元年度の午前問題：春期と秋期の6回、各80問。<a href="https://www.ipa.go.jp/shiken/mondai-kaiotu/index.html" target="_blank" rel="noopener">元の冊子（IPA）</a></li></ul><p>令和2〜4年度は会場のコンピューターで受ける試験になり、問題は公開されていません。</p><p>解説と選択肢ごとの理由は、IPA のものではなく、このアプリで書いたものです。章ごとの「自作の確認問題」は、過去問を補うために作った問題で、試験には出ていません。</p></section>
    <section class="sec settings"><h2>設定</h2><label for="date">試験日</label><input type="date" id="date" value="${esc(p.date || '')}"><label for="theme">画面の明るさ</label><select id="theme"><option value="">端末に合わせる</option><option value="light">明るい</option><option value="dark">暗い</option></select>
      <div class="acts"><button class="btn s" id="wipe">学習の記録を消す</button></div><div id="sure" hidden class="why sure"></div></section></div>`;
  $('#date').onchange = e => store.put('prefs', { ...prefs(), date: e.target.value });
  const th = $('#theme');
  th.value = Look.get();
  th.onchange = () => Look.set(th.value);
  $('#wipe').onclick = () => {
    const s = $('#sure');
    s.hidden = false;
    s.innerHTML =
      '<p>解いた記録、メモ、印がすべて消えます。元に戻せません。</p><button class="btn" id="yes">すべて消す</button>';
    $('#yes').onclick = () => {
      for (const k of store.ids('')) if (k !== 'prefs' && k !== 'lab') store.put(k, null);
      resetQuiz();
      resetCards();
      resetExam();
      log();
    };
  };
}
