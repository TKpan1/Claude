// 擬似言語を自由に試す画面
import { $, main, soon } from '../dom.js';
import { CH, store } from '../learn.js';
import { mountRunner } from '../runner.js';
import { esc } from '../inline.js';

export function lab() {
  const samples = CH.flatMap(c =>
    c.secs.flatMap(s =>
      [...s.b.matchAll(/```pseudo run=([^\n]*)\n([\s\S]*?)\n```/g)].map(m => ({
        t: `${c.id}　${s.h}`,
        call: m[1],
        src: m[2],
      })),
    ),
  );
  const cur = store.get('lab') || samples[0];
  main.innerHTML = `<div class="wrap"><h1>擬似言語を試す</h1><p class="lead">試験と同じ書き方のプログラムを、書き換えて動かせます。半角の <code>&lt;-</code> <code>&lt;=</code> <code>!=</code> <code>/</code> でも書けます。</p>
    <div class="stage lab"><div><label for="sample">例を読み込む</label><select id="sample"><option value="">選んでください</option>${samples.map((s, i) => `<option value="${i}">${esc(s.t)}</option>`).join('')}</select>
      <label for="src">プログラム</label><textarea class="mono" id="src" spellcheck="false" autocapitalize="off">${esc(cur.src)}</textarea>
      <div class="keys" aria-label="記号を入れる">${['←', '＝', '≠', '≦', '≧', '＜', '＞', '＋', '－', '×', '÷', ' の商', 'の要素数', '○', '整数型: '].map(k => `<button data-ins="${k}">${k.trim()}</button>`).join('')}</div>
      <label for="call">呼び出し方（関数を書いたとき）</label><input type="text" id="call" value="${esc(cur.call)}" spellcheck="false" autocapitalize="off" class="mono">
      <div class="acts"><button class="btn main" id="go">動かす</button></div></div>
      <div id="result"></div></div></div>`;
  const src = $('#src');
  const call = $('#call');
  const keep = () => store.put('lab', { src: src.value, call: call.value });
  const later = soon(keep);
  src.oninput = call.oninput = later;
  $('#sample').onchange = e => {
    const s = samples[e.target.value];
    if (s) {
      src.value = s.src;
      call.value = s.call;
      keep();
      start();
    }
  };
  main.querySelectorAll('[data-ins]').forEach(
    b =>
      (b.onclick = () => {
        src.setRangeText(b.dataset.ins, src.selectionStart, src.selectionEnd, 'end');
        src.focus();
      }),
  );
  const start = () => {
    const el = document.createElement('div');
    el.className = 'runner';
    $('#result').replaceChildren(el);
    mountRunner(el, { src: src.value, call: call.value }, { open: true, lab: true });
    return el;
  };
  $('#go').onclick = () => {
    keep();
    start().scrollIntoView({ block: 'nearest' });
  };
  start();
}
