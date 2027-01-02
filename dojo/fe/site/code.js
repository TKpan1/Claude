// 擬似言語と SQL のコードを、種類ごとに色分けして行番号付きで表示する
import { esc } from './inline.js';

const KINDS = [
  ['blank', /(?:【 ?[　a-z] ?】)/],
  ['c', /\/\*.*?\*\/|\/\/.*/], // コメント
  ['s', /"[^"]*"/], // 文字列
  ['t', /(?:整数|実数|文字列|文字|論理)型(?:の(?:二次元)?配列(?:の配列)?)?/],
  [
    'q', // 制御の言葉
    /\b(?:if|elseif|else|endif|while|endwhile|do|for|endfor|return|SELECT|FROM|WHERE|GROUP|HAVING|ORDER|BY|AS|JOIN|INNER|LEFT|OUTER|ON|INSERT|INTO|VALUES|UPDATE|SET|DELETE|CREATE|TABLE|VIEW|DISTINCT|EXISTS|UNION)\b/,
  ],
  ['k', /\b(?:true|false|and|or|not|mod|AND|OR|NOT|IN|IS|NULL|LIKE|BETWEEN|ASC|DESC)\b/],
  ['f', /[A-Za-z_]\w*(?=\()/], // 関数名
  ['n', /(?<![\w.])\d+(?:\.\d+)?(?!\w)/],
];
const PARTS = new RegExp(KINDS.map(([name, re]) => `(?<${name}>${re.source})`).join('|'), 'g');

function paint(line) {
  let html = '';
  let at = 0;
  for (const m of line.matchAll(PARTS)) {
    const word = m[0];
    const [kind] = KINDS.find(([name]) => m.groups[name] != null);
    html += esc(line.slice(at, m.index));
    at = m.index + word.length;
    html +=
      kind === 'blank'
        ? `<mark>　${/　| /.test(word) ? '空欄' : word[1]}　</mark>`
        : `<span class="${kind}">${esc(word)}</span>`;
  }
  return html + esc(line.slice(at));
}

// now は、いま実行している行の番号
export function codeHtml(src, now) {
  const rows = src.split('\n').map((l, i) => `<li${i === now ? ' class="now"' : ''}>${paint(l) || ' '}</li>`);
  return `<div class="code"><ol>${rows.join('')}</ol></div>`;
}
