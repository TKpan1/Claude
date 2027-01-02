// 1行の文の記法を HTML にする：**用語**、`コード`、~下付き~、【空欄】、数式、画像
export const esc = v =>
  String(v ?? '').replace(
    /[&<>"']/g,
    c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );

// 数式：{fr:分子//分母} {sp:上付き} {sb:下付き} {ov:上線} {sq:ルート} {un:下線} {da:破線の下線}
// 内側から順に置き換えるので、入れ子にできる
const MATH = /\{(ov|un|da|sq|sp|sb|fr):([^{}]*)\}/g;
const fraction = v => {
  const [top, bottom] = v.split('//');
  return `<span class="fr"><span>${top}</span><i>/</i><span>${bottom}</span></span>`;
};
const FORM = {
  fr: fraction,
  sp: v => `<sup>${v}</sup>`,
  sb: v => `<sub>${v}</sub>`,
  ov: v => `<span class="ov">${v}</span>`,
  sq: v => `√<span class="sq">${v}</span>`,
  un: v => `<u>${v}</u>`,
  da: v => `<u class="da">${v}</u>`,
};
function math(t) {
  let was;
  do {
    was = t;
    t = t.replace(MATH, (_, kind, v) => FORM[kind](v));
  } while (t !== was);
  return t;
}

export const inline = t =>
  math(esc(t))
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
    .replace(/~([^~\s]{1,4})~/g, '<sub>$1</sub>')
    .replace(/【([　a-z]\d?)】/g, (_, n) => `<span class="blank">${n === '　' ? '空欄' : n}</span>`)
    .replace(/，“/g, '，<wbr>“') // 引用符の前では、ブラウザーが改行しないため
    .replace(/⏎/g, '<br>');

// 画像は細かく切り抜いてあるので、小さくして表示する。午前問題（スキャン）は元の画素が粗いぶん、縮め方を弱くして字の大きさをそろえる
export const IMG = /^!\[(.*)\]\((\S+) (\d+)x(\d+)\)$/;
export function picture([, alt, name, w, h]) {
  const k = /^\d{4}[ha]M/.test(name) ? 0.62 : 0.5;
  return `<span class="fig"><img src="fig/${name}.png" alt="${esc(alt)}" width="${Math.round(w * k)}" height="${Math.round(h * k)}"></span>`;
}
