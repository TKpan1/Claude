// 計算の式の一覧。式を隠して、思い出せるかを確かめられる
import { $, main } from '../dom.js';
import { SUMS } from '../learn.js';
import { esc, inline } from '../inline.js';

const row = ([at, name, form, ex]) =>
  `<details open><summary>${esc(name)}</summary><p class="formula">${inline(form)}</p><p>例：${inline(ex)}</p><p><a href="#ch-${at}">${at} の解説</a></p></details>`;

export function sums() {
  main.innerHTML = `<div class="wrap sums"><h1>計算の式</h1>
    <p class="lead">過去問で使う式を1つの画面に集めました。式を隠すと、名前だけを見て思い出せるかを確かめられます。</p>
    <label class="chk"><input type="checkbox" id="hide">式を隠す</label>
    ${SUMS.map(g => `<section class="sec"><h2>${esc(g.g)}</h2>${g.list.map(row).join('')}</section>`).join('')}</div>`;
  $('#hide').onchange = e => {
    for (const d of main.querySelectorAll('details')) d.open = !e.target.checked;
  };
}
