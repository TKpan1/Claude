// 解説の図を描く。原稿では、1行の図は「>種類 内容」、何行かの図は ```fig 種類 … ``` で書く。
// 図の中の文字は、* で始めると強調、~ で始めると破線になる。「cap: 」の行は図の下に付ける説明
import { esc, inline } from './inline.js';

// ---- 共通の道具 ----
const FONT = 13;
const LINE = 17;
const textWidth = t =>
  [...t].reduce((w, c) => w + (c.charCodeAt(0) > 0xff ? 1 : /[A-Z0-9%@mw]/.test(c) ? 0.64 : 0.54), 0) * FONT;
const lines = t => t.split('⏎');
const r1 = n => Math.round(n * 10) / 10;
const cells = t => t.split(' | ').map(x => x.trim());

// 先頭の印を読み取る
function marked(text) {
  const m = text.match(/^([*~"']*)(.*)$/s);
  return {
    text: m[2],
    key: m[1].includes('*'),
    dash: m[1].includes('~'),
    plain: m[1].includes('"'),
    label: m[1].includes("'"),
  };
}
const flag = o => (o.key ? ' key' : '') + (o.dash ? ' dash' : '');

// スマートフォンの幅（約360）に収まる大きさで描き、広い画面では少し大きくする
const svg = (w, h, body, label) =>
  `<svg viewBox="0 0 ${w} ${h}" style="max-width:${Math.round(w * 1.2)}px" role="img" aria-label="${esc(label)}">${body}</svg>`;

function svgText(x, y, text, { anchor = 'middle', cls = '' } = {}) {
  const rows = lines(text);
  const top = y - ((rows.length - 1) * LINE) / 2 + FONT * 0.36;
  return rows
    .map(
      (t, i) =>
        `<text x="${r1(x)}" y="${r1(top + i * LINE)}" text-anchor="${anchor}"${cls && ` class="${cls.trim()}"`}>${esc(t)}</text>`,
    )
    .join('');
}

function arrowHead([x, y], angle, cls) {
  const p = d => `${r1(x + Math.cos(angle + d) * -9)},${r1(y + Math.sin(angle + d) * -9)}`;
  return `<path class="head${cls}" d="M${r1(x)},${r1(y)}L${p(0.42)}L${p(-0.42)}Z"/>`;
}

// ---- 箱と矢印の図 ----
// 箱：  名前 x,y 文字        （x,y は中心。「名前 x,y 幅x高さ 文字」で大きさも決められる。文字を (…) で囲むと丸）
//       流れ図の形は、<…> がひし形、[…] が端の丸い箱、/…\ と \…/ がくり返しの始めと終わり
// 枠：  [] x,y 幅x高さ 題    （x,y は左上）
// 矢印：a -> b 文字          （=> 強調、--> 破線、==> 強調の破線、-- 線だけ、== 強調の線、.. 破線の線、<-> 両向き。^20 で曲げ、@x,y で文字をずらす。|30 は横へ出て x=30 を通り、相手の横に入る）
const NODE = /^(\w+) (\d+),(\d+)(?: (\d+)x(\d+))? (.+)$/;
const GROUP = /^\[\] (\d+),(\d+) (\d+)x(\d+)(?: (.+))?$/;
const EDGE = /^(\w+) (->|=>|==>|-->|--|==|\.\.|<->) (\w+)(?: \|(\d+))?(?: \^(-?\d+))?(?: @(-?\d+),(-?\d+))?(?: (.+))?$/;

const SHAPES = { '(': 'round', '<': 'judge', '[': 'end', '/': 'loop', '\\': 'loopEnd' };
function makeNode([, id, x, y, w, h, raw]) {
  const m = marked(raw);
  const wrap = /^(?:\((.+)\)|<(.+)>|\[(.+)\]|\/(.+)\\|\\(.+)\/)$/s.exec(m.text);
  const shape = wrap ? SHAPES[m.text[0]] : '';
  const round = shape === 'round';
  const text = wrap ? wrap.slice(1).find(Boolean) : m.text;
  const rows = lines(text);
  const autoW = Math.max(...rows.map(textWidth)) + (m.plain ? 6 : shape === 'judge' ? 48 : shape && !round ? 30 : 20);
  const autoH = rows.length * LINE + (m.plain ? 2 : shape === 'judge' ? 31 : 15);
  const size = round ? Math.max(autoW, autoH, 34) : 0;
  return { ...m, id, text, x: +x, y: +y, round, shape, w: +w || size || autoW, h: +h || size || autoH };
}

// 箱の中心から (dx,dy) の向きに進み、箱の縁に出る点
function edgePoint(n, dx, dy, gap) {
  const len = Math.hypot(dx, dy) || 1;
  const t = n.round ? n.w / 2 / len : Math.min(n.w / 2 / Math.abs(dx || 1e-9), n.h / 2 / Math.abs(dy || 1e-9));
  const k = t + gap / len;
  return [n.x + dx * k, n.y + dy * k];
}

// 流れ図の箱の形
function flowShape(n, cls) {
  const [l, r, t, b] = [n.x - n.w / 2, n.x + n.w / 2, n.y - n.h / 2, n.y + n.h / 2].map(r1);
  const cut = 9;
  const d = {
    judge: `M${n.x},${t}L${r},${n.y}L${n.x},${b}L${l},${n.y}Z`,
    loop: `M${l + cut},${t}H${r - cut}L${r},${t + cut}V${b}H${l}V${t + cut}Z`,
    loopEnd: `M${l},${t}H${r}V${b - cut}L${r - cut},${b}H${l + cut}L${l},${b - cut}Z`,
  }[n.shape];
  return d
    ? `<path class="${cls}" d="${d}"/>`
    : `<rect class="${cls}" x="${l}" y="${t}" width="${r1(n.w)}" height="${r1(n.h)}" rx="${r1(n.h / 2)}"/>`;
}

function drawNode(n) {
  const cls = `box${flag(n)}`;
  const shape = n.plain
    ? ''
    : n.shape && !n.round
      ? flowShape(n, cls)
      : n.round
        ? `<circle class="${cls}" cx="${n.x}" cy="${n.y}" r="${r1(n.w / 2)}"/>`
        : `<rect class="${cls}" x="${r1(n.x - n.w / 2)}" y="${r1(n.y - n.h / 2)}" width="${r1(n.w)}" height="${r1(n.h)}" rx="5"/>`;
  return shape + svgText(n.x, n.y, n.text, { cls: n.key ? 'key' : '' });
}

function drawLoop(n, cls, label) {
  const top = n.y - n.h / 2;
  return (
    `<path class="wire${cls}" d="M${n.x - 9},${r1(top + 1)}C${n.x - 30},${r1(top - 36)} ${n.x + 30},${r1(top - 36)} ${n.x + 9},${r1(top - 1)}"/>` +
    arrowHead([n.x + 9, top], 1.9, cls) +
    svgText(n.x, top - 37, label, { cls })
  );
}

// 横へ出て、x = via の縦の線を通り、相手の横に入る矢印
function drawElbow(a, b, cls, via, [ox, oy], label = '') {
  const out = Math.sign(via - a.x);
  const into = Math.sign(via - b.x);
  const from = a.x + out * (a.w / 2 + 1);
  const to = b.x + into * (b.w / 2 + 3);
  return (
    `<path class="wire${cls}" d="M${r1(from)},${a.y}H${via}V${b.y}H${r1(to)}"/>` +
    arrowHead([to, b.y], into > 0 ? Math.PI : 0, cls) +
    (label ? svgText((from + via) / 2 + ox, a.y - 11 + oy, label, { cls: 'note' + cls }) : '')
  );
}

function drawEdge(a, b, kind, via, bow, [ox, oy], label = '') {
  const cls = (/^[=]/.test(kind) ? ' key' : '') + (/^(-->|==>|\.\.)$/.test(kind) ? ' dash' : '');
  if (a === b) return drawLoop(a, cls, label);
  if (via) return drawElbow(a, b, cls, via, [ox, oy], label);
  const ahead = kind.endsWith('>');
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy);
  // 文字を置く側（横の線では上、縦の線では右）
  let nx = dy / len;
  let ny = -dx / len;
  if (Math.abs(ny) > 0.3 ? ny > 0 : nx < 0) [nx, ny] = [-nx, -ny];
  const c = [(a.x + b.x) / 2 + nx * bow * 2, (a.y + b.y) / 2 + ny * bow * 2];
  const p = edgePoint(a, c[0] - a.x, c[1] - a.y, kind === '<->' ? 3 : 1);
  const q = edgePoint(b, c[0] - b.x, c[1] - b.y, ahead ? 3 : 1);
  const side = bow < 0 ? -1 : 1;
  const rows = lines(label);
  const off = Math.abs(nx) > 0.6 ? 7 : 8 + (rows.length * LINE) / 2 - 4;
  const mid = bow
    ? [(p[0] + 2 * c[0] + q[0]) / 4, (p[1] + 2 * c[1] + q[1]) / 4]
    : [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
  const at = [mid[0] + nx * off * side + ox, mid[1] + ny * off * side + oy];
  const anchor = Math.abs(nx) > 0.6 ? (nx * side > 0 ? 'start' : 'end') : 'middle';
  const path = bow ? `Q${r1(c[0])},${r1(c[1])} ${r1(q[0])},${r1(q[1])}` : `L${r1(q[0])},${r1(q[1])}`;
  return (
    `<path class="wire${cls}" d="M${r1(p[0])},${r1(p[1])}${path}"/>` +
    (ahead ? arrowHead(q, Math.atan2(q[1] - (bow ? c[1] : p[1]), q[0] - (bow ? c[0] : p[0])), cls) : '') +
    (kind === '<->' ? arrowHead(p, Math.atan2(p[1] - q[1], p[0] - q[0]), cls) : '') +
    (label ? svgText(at[0], at[1], label, { anchor, cls: 'note' + cls.replace(' dash', '') }) : '')
  );
}

function net(rows, size, label) {
  const [w, h] = size.split('x').map(Number);
  const nodes = {};
  const groups = [];
  const edges = [];
  for (const row of rows) {
    let m;
    if ((m = EDGE.exec(row))) edges.push(m);
    else if ((m = GROUP.exec(row))) groups.push(m);
    else if ((m = NODE.exec(row))) nodes[m[1]] = makeNode(m);
    else throw new Error(`図の書き方が違う：${row}`);
  }
  const body =
    groups
      .map(([, x, y, gw, gh, raw = '']) => {
        const t = marked(raw);
        return (
          `<rect class="group${flag(t)}" x="${x}" y="${y}" width="${gw}" height="${gh}" rx="8"/>` +
          (t.text ? svgText(+x + 9, +y + 13, t.text, { anchor: 'start', cls: 'note' + (t.key ? ' key' : '') }) : '')
        );
      })
      .join('') +
    edges
      .map(([row, a, kind, b, via = 0, bow = 0, ox = 0, oy = 0, t]) => {
        if (!nodes[a] || !nodes[b]) throw new Error(`図にない箱を指している：${row}`);
        return drawEdge(nodes[a], nodes[b], kind, +via, +bow, [+ox, +oy], t);
      })
      .join('') +
    Object.values(nodes).map(drawNode).join('');
  return svg(w, h, body, label);
}

// ---- やり取りの図 ----
// 1行目に登場するもの（A | B）。2行目から「1>2 文字」は矢印、「2: 文字」はその場でする仕事。--- は区切り
function seq([head, ...rows], size, label) {
  if (size && !+size) throw new Error(`図の大きさが数でない：${size}`);
  const W = +size || 350;
  const names = cells(head);
  const edge = Math.max(...names.map(textWidth)) / 2 + 12;
  const X = names.map((_, i) => edge + ((W - edge * 2) * i) / (names.length - 1));
  let y = 46;
  let body = '';
  for (const row of rows) {
    const m = /^(\d)(?:>(\d))?(:)? (.+)$/.exec(row);
    if (row === '---') {
      y += 10;
      body += `<path class="wire dash" d="M4,${y}H${W - 4}"/>`;
      y += 8;
      continue;
    }
    if (!m) throw new Error(`図の書き方が違う：${row}`);
    const t = marked(m[4]);
    const n = lines(t.text).length;
    const a = X[m[1] - 1];
    if (m[2]) {
      const b = X[m[2] - 1];
      const dir = Math.sign(b - a);
      y += n * LINE + 12;
      body +=
        `<path class="wire${flag(t)}" d="M${r1(a + dir)},${y}H${r1(b - dir * 3)}"/>` +
        arrowHead([b - dir * 2, y], dir > 0 ? 0 : Math.PI, flag(t));
      body += svgText((a + b) / 2, y - 7 - (n * LINE) / 2, t.text, { cls: 'note' + (t.key ? ' key' : '') });
    } else {
      const w = Math.max(...lines(t.text).map(textWidth)) + 14;
      const h = n * LINE + 9;
      const x = Math.min(Math.max(a - w / 2, 2), W - w - 2);
      y += 10;
      body +=
        `<rect class="box${flag(t)}" x="${r1(x)}" y="${y}" width="${r1(w)}" height="${h}" rx="4"/>` +
        svgText(x + w / 2, y + h / 2, t.text, { cls: t.key ? 'key' : '' });
      y += h;
    }
  }
  const H = y + 16;
  const life = X.map(x => `<path class="life" d="M${r1(x)},34V${H - 2}"/>`).join('');
  const tops = names.map((t, i) => drawNode(makeNode([0, 'n', X[i], 18, 0, 0, t]))).join('');
  return svg(W, H, life + body + tops, label);
}

// ---- 折れ線・曲線のグラフ ----
// 大きさの指定：x の範囲 y の範囲 右の余白（例：0,10 0,100 60）
function chart(rows, size, label) {
  const [xr, yr, right = '12', height = '200'] = size.split(' ');
  const [x0, x1] = xr.split(',').map(Number);
  const [y0, y1] = yr.split(',').map(Number);
  const W = 350;
  const H = +height;
  const L = 34;
  // 目盛りや棒の名前があるときは、横軸の名前をその下の段に書く
  const named = rows.some(r => /^(xt|bar) /.test(r));
  const titled = rows.some(r => r.startsWith('x '));
  const B = H - (named && titled ? 44 : 28);
  const X = x => L + ((x - x0) / (x1 - x0)) * (W - L - right);
  const Y = y => B - ((y - y0) / (y1 - y0)) * (B - 24);
  const pts = t =>
    t
      .trim()
      .split(' ')
      .map(p => p.split(',').map(Number));
  const point = t => pts(t)[0];
  const shift = t => (t ? t.slice(1).split(',').map(Number) : [0, 0]);
  const word = (x, y, t, o) => svgText(x, y, t, { anchor: 'start', ...o });
  const axisAt = y0 < 0 ? Y(0) : B;
  let body = `<path class="axis" d="M${L},16V${B}M${L},${r1(axisAt)}H${W - 6}"/>`;
  const DRAW = {
    x: t => svgText(W - 6, B + (named ? 31 : 14), t, { anchor: 'end', cls: 'note' }),
    y: t => word(2, 8, t, { cls: 'note' }),
    xt: t =>
      cells(t)
        .map(v => {
          const i = v.indexOf(' ');
          return svgText(X(+v.slice(0, i)), B + 11, v.slice(i + 1), { cls: 'note' });
        })
        .join(''),
    yt: t =>
      cells(t)
        .map(v => {
          const i = v.indexOf(' ');
          return svgText(L - 5, Y(+v.slice(0, i)), v.slice(i + 1), { anchor: 'end', cls: 'note' });
        })
        .join(''),
    line: t => plot(t, false),
    curve: t => plot(t, true),
    dots: t =>
      pts(t)
        .map(([x, y]) => `<circle class="dot" cx="${r1(X(x))}" cy="${r1(Y(y))}" r="3.2"/>`)
        .join(''),
    stem: t =>
      pts(t)
        .map(
          ([x, y]) =>
            `<path class="wire key" d="M${r1(X(x))},${r1(axisAt)}V${r1(Y(y))}"/><circle class="dot key" cx="${r1(X(x))}" cy="${r1(Y(y))}" r="3.4"/>`,
        )
        .join(''),
    guide: t =>
      pts(t)
        .map(([x, y]) => `<path class="wire dash" d="M${L},${r1(Y(y))}H${r1(X(x))}V${B}"/>`)
        .join(''),
    bar: t =>
      cells(t)
        .map(v => {
          const [p, w, ...name] = v.split(' ');
          const [x, y] = point(p);
          const m = marked(name.join(' '));
          return `<rect class="bar${flag(m)}" x="${r1(X(x - w / 2))}" y="${r1(Y(y))}" width="${r1(X(+w) - X(0))}" height="${r1(axisAt - Y(y))}"/>${m.text && svgText(X(x), B + 11, m.text, { cls: 'note' })}`;
        })
        .join(''),
    gap: t => {
      const [, x, a, b, o, name] = /^(\S+) (\S+) (\S+)(?: (@\S+))? (.+)$/.exec(t);
      const [ox, oy] = shift(o);
      const m = marked(name);
      const [p, q] = [Y(+a), Y(+b)].sort((i, j) => i - j);
      return `<path class="wire${flag(m)}" d="M${r1(X(+x))},${r1(p + 2)}V${r1(q - 2)}"/>${arrowHead([X(+x), p + 1], -Math.PI / 2, flag(m))}${arrowHead([X(+x), q - 1], Math.PI / 2, flag(m))}${word(X(+x) + 7 + ox, (p + q) / 2 + oy, m.text, { cls: 'note' + (m.key ? ' key' : '') })}`;
    },
    point: t => {
      const [, p, o, name] = /^(\S+)(?: (@\S+))?(?: (.+))?$/.exec(t);
      const [x, y] = point(p);
      const [ox, oy] = shift(o);
      return `<circle class="dot key" cx="${r1(X(x))}" cy="${r1(Y(y))}" r="4.5"/>${name ? word(X(x) + 9 + ox, Y(y) + oy, name, { cls: 'note key' }) : ''}`;
    },
    text: t => {
      const [, p, name] = /^(\S+) (.+)$/.exec(t);
      const [x, y] = point(p);
      const m = marked(name);
      return svgText(X(x), Y(y), m.text, { cls: 'note' + (m.key ? ' key' : '') });
    },
  };
  // 名前は、線の終わりの右に書く
  function plot(t, smooth) {
    const [, name, o, data] = /^(.*?)(?: (@\S+))? : (.+)$/.exec(t);
    const m = marked(name);
    const [ox, oy] = shift(o);
    const P = pts(data).map(([x, y]) => [X(x), Y(y)]);
    let d = `M${r1(P[0][0])},${r1(P[0][1])}`;
    for (let i = 1; i < P.length; i++) {
      if (!smooth) {
        d += `L${r1(P[i][0])},${r1(P[i][1])}`;
        continue;
      }
      const [a, b, c, e] = [P[i - 2] || P[i - 1], P[i - 1], P[i], P[i + 1] || P[i]];
      d += `C${[b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6, c[0] - (e[0] - b[0]) / 6, c[1] - (e[1] - b[1]) / 6, ...c].map(r1).join(' ')}`;
    }
    const end = P.at(-1);
    return `<path class="plot${flag(m)}" d="${d}"/>${m.text === '-' ? '' : word(end[0] + 5 + ox, end[1] + oy, m.text, { cls: 'note' + (m.key ? ' key' : '') })}`;
  }
  for (const row of rows) {
    const i = row.indexOf(' ');
    const draw = DRAW[row.slice(0, i)];
    if (!draw) throw new Error(`図の書き方が違う：${row}`);
    body += draw(row.slice(i + 1));
  }
  return svg(W, H, body, label);
}

// ---- 論理演算の図 ----
// 左の丸が A、右の丸が B。塗った所が 1 になる
const VENN = (() => {
  const A = '<circle cx="38" cy="33" r="22"/>';
  const B = '<circle cx="62" cy="33" r="22"/>';
  const both = '<path d="M50,14.6A22,22 0 0 1 50,51.4A22,22 0 0 1 50,14.6Z"/>';
  const all = '<rect x="4" y="4" width="92" height="58" rx="4"/>';
  const on = s => `<g class="on">${s}</g>`;
  const off = s => `<g class="off">${s}</g>`;
  return {
    AND: on(both),
    OR: on(A + B),
    XOR: on(A + B) + off(both),
    NAND: on(all) + off(both),
    NOR: on(all) + off(A + B),
    'NOT A': on(all) + off(A),
    line: `<g class="line">${all}${A}${B}</g>`,
  };
})();
const venn = (rows, names) =>
  `<div class="small-figs">${cells(names)
    .map(
      n =>
        `<div><svg viewBox="0 0 100 66" role="img" aria-label="${n}の範囲">${VENN[n]}${VENN.line}<text x="26" y="38">A</text><text x="74" y="38">B</text></svg><b>${n}</b></div>`,
    )
    .join('')}</div>`;

// ---- 散布図の見本 ----
const CLOUD = {
  正の相関: [
    [8, 50],
    [16, 44],
    [22, 47],
    [30, 38],
    [37, 40],
    [44, 31],
    [52, 33],
    [58, 24],
    [66, 26],
    [73, 17],
    [82, 19],
    [90, 10],
  ],
  負の相関: [
    [8, 12],
    [15, 9],
    [23, 19],
    [31, 17],
    [38, 26],
    [46, 24],
    [53, 34],
    [61, 31],
    [68, 41],
    [76, 38],
    [84, 48],
    [91, 46],
  ],
  相関がほとんどない: [
    [10, 20],
    [18, 45],
    [24, 12],
    [33, 34],
    [41, 50],
    [45, 18],
    [54, 40],
    [60, 10],
    [67, 29],
    [74, 48],
    [83, 16],
    [90, 36],
  ],
};
const scatter = () =>
  `<div class="small-figs">${Object.entries(CLOUD)
    .map(
      ([n, p]) =>
        `<div><svg viewBox="0 0 100 62" role="img" aria-label="${n}の散布図"><path class="axis" d="M3,2V58H98"/>${p.map(([x, y]) => `<circle class="dot" cx="${x}" cy="${y}" r="2.4"/>`).join('')}</svg><b>${n}</b></div>`,
    )
    .join('')}</div>`;

// ---- 時間の図 ----
// 大きさの指定は、横のます目の数。行は「名前 : 1-3 文字 | 5 文字」、縦の線は「mark 4 文字」（4番目のますの前）
function time(rows, size) {
  const n = +size;
  const marks = rows.filter(r => r.startsWith('mark '));
  const body = rows.filter(r => !marks.includes(r));
  const top = marks.length ? 1 : 0;
  const line = marks
    .map(r => {
      const [, at, t] = /^mark (\d+) (.+)$/.exec(r);
      const last = +at > n;
      return `<i style="grid-area:1/${last ? n + 1 : +at + 1}/-1/auto"${last ? ' class="end"' : ''}><span>${inline(t)}</span></i>`;
    })
    .join('');
  const html = body
    .map((r, i) => {
      const [name, rest] = r.split(' : ');
      if (rest == null) throw new Error(`図の書き方が違う：${r}`);
      const bars = cells(rest).map(x => {
        const [, a, b = a, t = ''] = /^(\d+)(?:-(\d+))?(?: (.+))?$/.exec(x);
        const m = marked(t);
        return `<span class="bar${flag(m)}" style="grid-area:${i + 1 + top}/${+a + 1}/auto/${+b + 2}">${inline(m.text)}</span>`;
      });
      return `<b style="grid-area:${i + 1 + top}/1">${inline(name)}</b>${bars.join('')}`;
    })
    .join('');
  return `<div class="time" style="--n:${n};--rows:${body.length}${top ? ';--top:1.9em' : ''}">${line}${html}</div>`;
}

// ---- 長さを比べる帯 ----
// 行は「名前 : 文字 幅 | 文字 幅」。- で始まる部分は空き
const strip = rows =>
  `<div class="strip">${rows
    .map(r => {
      const i = r.indexOf(' : ');
      if (i < 0) throw new Error(`図の書き方が違う：${r}`);
      const parts = cells(r.slice(i + 3)).map(x => {
        const [, t, w] = /^(.*) ([\d.]+)$/.exec(x);
        const m = marked(t);
        return m.text === '-'
          ? `<i style="flex:${w}"></i>`
          : `<span class="bar${flag(m)}" style="flex:${w}">${inline(m.text)}</span>`;
      });
      return `<div><b>${inline(r.slice(0, i))}</b><div>${parts.join('')}</div></div>`;
    })
    .join('')}</div>`;

// ---- ます目 ----
// 「== 題」で区切ると横に並ぶ。「# 」で始まる行は見出し。「.」は空き、「'」で始まると枠なしの文字
function grid(rows) {
  const panels = [];
  for (const r of rows) {
    if (r.startsWith('== ')) panels.push({ title: r.slice(3), rows: [] });
    else {
      if (!panels.length) panels.push({ title: '', rows: [] });
      panels.at(-1).rows.push(r);
    }
  }
  const cell = (t, head) => {
    if (t === '.') return '<span></span>';
    const m = marked(t);
    return `<span class="${head || m.label ? 'name' : 'cell'}${flag(m)}">${inline(m.text)}</span>`;
  };
  return `<div class="grids">${panels
    .map(p => {
      const n = Math.max(...p.rows.map(r => cells(r.replace(/^# /, '')).length));
      return `<div>${p.title ? `<b>${inline(p.title)}</b>` : ''}<div class="cells-of" style="--n:${n}">${p.rows
        .map(r =>
          cells(r.replace(/^# /, ''))
            .map(t => cell(t, r.startsWith('# ')))
            .join(''),
        )
        .join('')}</div></div>`;
    })
    .join('')}</div>`;
}

// ---- 縦と横で4つに分ける図 ----
// 1行目は横の見出し（左 | 右）、2行目は縦の見出し（上 | 下）、3・4行目が中身
function quad([x, y, ...rows]) {
  const Y = cells(y);
  const box = t => {
    const m = marked(t);
    const [name, ...rest] = lines(m.text);
    return `<div class="${flag(m).trim()}"><b>${inline(name)}</b>${rest.map(v => `<span>${inline(v)}</span>`).join('')}</div>`;
  };
  return `<div class="quad"><i></i>${cells(x)
    .map(t => `<small>${inline(t)}</small>`)
    .join('')}${rows.map((r, i) => `<small>${inline(Y[i])}</small>${cells(r).map(box).join('')}`).join('')}</div>`;
}

// ---- 上が狭く下が広い段 ----
// 1行目は上の端と下の端の言葉（上 | 下）、2行目から段の名前
function steps([ends, ...rows]) {
  const [top, bottom] = cells(ends);
  return `<div class="steps"><small>${inline(top)}</small>${rows.map((t, i) => `<span style="width:${40 + (60 * i) / (rows.length - 1)}%">${inline(t)}</span>`).join('')}<small>${inline(bottom)}</small></div>`;
}

// ---- 2分木 ----
// 50(30(20,40),70(60,)) の形で書く
function tree(src) {
  const nodes = [];
  const links = [];
  let p = 0;
  let order = 0;
  const read = depth => {
    let v = '';
    while (p < src.length && !'(),'.includes(src[p])) v += src[p++];
    if (!v) return null;
    const me = { v, d: depth };
    const child = () => {
      const n = read(depth + 1);
      if (n) links.push([me, n]);
    };
    if (src[p] === '(') {
      p++;
      child();
      me.x = order++;
      if (src[p] === ',') {
        p++;
        child();
      }
      p++;
    } else me.x = order++;
    nodes.push(me);
    return me;
  };
  read(0);
  const X = n => n.x * 46 + 24;
  const Y = n => n.d * 54 + 22;
  const W = order * 46 + 2;
  const H = Math.max(...nodes.map(n => n.d)) * 54 + 44;
  const body =
    links.map(([a, b]) => `<path class="wire" d="M${X(a)},${Y(a)}L${X(b)},${Y(b)}"/>`).join('') +
    nodes.map(n => `<circle class="box" cx="${X(n)}" cy="${Y(n)}" r="17"/>${svgText(X(n), Y(n), n.v)}`).join('');
  return svg(W, H, body, `木の図 ${src}`);
}

// ---- 1行で書く図 ----
function bars(arg) {
  const rows = arg.split('|').map(x => {
    const i = x.lastIndexOf(':');
    return [x.slice(0, i).trim(), +x.slice(i + 1)];
  });
  const max = Math.max(...rows.map(r => r[1]));
  return `<div class="bars">${rows.map(([l, v]) => `<div><span>${esc(l)}</span><div><i style="width:${(v / max) * 100}%"></i></div><b>${v.toLocaleString()}</b></div>`).join('')}</div>`;
}
const flow = arg =>
  `<div class="flow">${arg
    .split('→')
    .map(x => `<span>${inline(x.trim())}</span>`)
    .join('<i aria-label="次に">→</i>')}</div>`;
const bits = arg =>
  `<div class="bits">${arg
    .split(' ')
    .map(x => {
      const [l, v] = x.split(':');
      return `<div${v && v !== '0' ? ' class="on"' : ''}><small>${esc(l)}</small><b>${esc(v) || '&nbsp;'}</b></div>`;
    })
    .join('')}</div>`;

const ONE_LINE = { flow, bars, cells: bits, tree };
const BLOCK = { net, seq, chart, venn, scatter, time, strip, grid, quad, steps };

const wrap = (html, cap) =>
  `<figure class="draw">${html}${cap ? `<figcaption>${inline(cap)}</figcaption>` : ''}</figure>`;

export function figureLine(kind, arg) {
  if (!ONE_LINE[kind]) throw new Error(`図の種類がない：${kind}`);
  return wrap(ONE_LINE[kind](arg));
}
// head は「種類 大きさの指定」
export function figureBlock(head, rows) {
  const [, kind, size] = /^(\w+) ?(.*)$/.exec(head);
  if (!BLOCK[kind]) throw new Error(`図の種類がない：${kind}`);
  const cap = rows.find(r => r.startsWith('cap: '))?.slice(5) || '';
  const body = rows.filter(r => r && !r.startsWith('cap: '));
  return wrap(BLOCK[kind](body, size, cap.replace(/\*\*/g, '') || '図'), cap);
}
