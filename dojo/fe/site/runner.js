// 擬似言語を1行ずつ動かす部品。el の中に、コード・変数の様子・操作ボタンを作る
import { esc } from './inline.js';
import { codeHtml } from './code.js';

export function mountRunner(el, { src, call }, opt = {}) {
  let steps = [];
  let at = 0;
  let res = null;
  let timer = null;
  let open = !!opt.open;
  // 配列の下に「どの変数がここを指しているか」を出すため、要素番号に使われる変数を拾う
  const pointers = new Set([...src.matchAll(/\[\s*([A-Za-z_]\w*)/g)].map(m => m[1]).concat(['lo', 'hi']));
  const stop = () => {
    clearInterval(timer);
    timer = null;
  };
  const start = () => {
    stop();
    res = Pseudo.run(src, call);
    steps = res.steps;
    at = 0;
    open = true;
    draw();
  };
  const changed = (f, i, k) => {
    const p = steps[at - 1]?.fr[i];
    return at > 0 && (!p || p.name !== f.name || JSON.stringify(p.vars[k]) !== JSON.stringify(f.vars[k]));
  };
  function varHtml(f, i, k, cur) {
    const v = f.vars[k];
    const hot = changed(f, i, k);
    const bits = res.bits && !res.whole.has(k);
    if (!Array.isArray(v))
      return `<div class="var"><span>${esc(k)}</span><b class="${hot ? 'new' : ''}">${esc(Pseudo.show(v, bits))}</b></div>`;
    const before = steps[at - 1]?.fr[i]?.vars[k];
    return `<div class="var"><span>${esc(k)}</span><div class="arr">${
      v
        .map((x, n) => {
          const who = Object.keys(cur.vars).filter(a => cur.vars[a] === n + 1 && pointers.has(a));
          return `<div class="${hot && JSON.stringify(before?.[n]) !== JSON.stringify(x) ? 'new' : ''}"><small>${n + 1}</small><b>${esc(Pseudo.show(x, bits))}</b><small class="p">${who.map(esc).join(' ') || '&nbsp;'}</small></div>`;
        })
        .join('') || '<b>{ }</b>'
    }</div></div>`;
  }
  function draw() {
    if (!open) {
      el.innerHTML =
        codeHtml(src) +
        `<div class="runbar"><button class="btn s" data-r="start">1行ずつ動かす</button><span class="muted">${call ? `<code>${esc(call)}</code> を呼び出します` : ''}</span></div>`;
      return;
    }
    const s = steps[at];
    const last = at >= steps.length - 1;
    const cur = s?.fr.at(-1);
    const end = res.error
      ? `<p class="bad">${esc(res.error)}</p>`
      : last && steps.length
        ? `<p class="note">終わり${res.value !== undefined ? `：返された値は ${esc(Pseudo.show(res.value, res.valueBits))}` : ''}</p>`
        : '';
    el.innerHTML = `<div class="stage">${codeHtml(src, last && res.error && res.line != null ? res.line : s?.l)}<div class="state" aria-live="polite">
      <p class="note">${esc(s?.note || '')}</p>
      ${
        s
          ? s.fr
              .map(
                (f, i) =>
                  `<div class="frame${f === cur ? ' cur' : ''}">${f.name ? `<h4>${esc(f.name)}</h4>` : s.fr.length > 1 ? '<h4>大域変数</h4>' : ''}${
                    Object.keys(f.vars)
                      .map(k => varHtml(f, i, k, cur))
                      .join('') || '<span class="muted">変数はまだありません</span>'
                  }</div>`,
              )
              .reverse()
              .join('')
          : ''
      }
      ${s?.out ? `<p class="muted out-label">出力</p><pre class="out">${esc(s.out)}</pre>` : ''}${last || !steps.length ? end : ''}</div></div>
      <div class="runbar"><button class="btn s" data-r="prev" ${at ? '' : 'disabled'}>戻る</button><button class="btn s main" data-r="next" ${last ? 'disabled' : ''}>1つ進む</button><button class="btn s" data-r="play" ${last ? 'disabled' : ''}>${timer ? '止める' : '自動で進む'}</button><input type="range" min="0" max="${Math.max(steps.length - 1, 0)}" value="${at}" aria-label="実行の位置"><span class="muted">${steps.length ? at + 1 : 0} / ${steps.length}</span></div>
      ${opt.lab ? '' : `<div class="runbar"><input type="text" value="${esc(call)}" aria-label="呼び出し方" autocapitalize="off" spellcheck="false"><button class="btn s" data-r="again">この値で動かす</button><button class="btn s" data-r="lab">書き換えて試す</button></div>`}`;
    const now = el.querySelector('.now');
    const box = el.querySelector('.code');
    if (now) box.scrollTop = Math.max(0, now.offsetTop - box.clientHeight / 2);
  }
  const go = n => {
    at = Math.max(0, Math.min(steps.length - 1, n));
    if (at >= steps.length - 1) stop();
  };
  const redraw = key => {
    draw();
    (el.querySelector(`[data-r="${key}"]:not(:disabled)`) || el.querySelector('[data-r="prev"]'))?.focus({
      preventScroll: true,
    });
  };
  el.addEventListener('click', e => {
    const b = e.target.closest('[data-r]');
    if (!b) return;
    const k = b.dataset.r;
    if (k === 'start') {
      start();
      redraw('next');
    } else if (k === 'next' || k === 'prev') {
      stop();
      go(at + (k === 'next' ? 1 : -1));
      redraw(k);
    } else if (k === 'play') {
      if (timer) stop();
      else
        timer = setInterval(() => {
          if (!el.isConnected) return stop();
          go(at + 1);
          draw();
        }, 900);
      redraw('play');
    } else if (k === 'again') {
      call = el.querySelector('input[type=text]').value;
      start();
    } else if (k === 'lab') opt.toLab?.(src, call);
  });
  el.addEventListener('input', e => {
    if (e.target.type === 'range') {
      stop();
      go(+e.target.value);
      draw();
      el.querySelector('input[type=range]').focus({ preventScroll: true });
    }
  });
  el.addEventListener('keydown', e => {
    if (e.key === 'Enter' && e.target.type === 'text') {
      e.stopPropagation();
      call = e.target.value;
      start();
    }
  });
  open ? start() : draw();
}
