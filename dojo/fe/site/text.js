// 原稿の簡単な記法を HTML にする：段落、式（行頭 $）、表（行頭 |）、箇条書き、番号付き、小見出し（行頭 ###）、``` コード、図、画像、::: で囲んだ資料。
// 1行の中の記法は inline.js、図は figure.js、コードの色分けは code.js が受け持つ
import { codeHtml } from './code.js';
import { figureBlock, figureLine } from './figure.js';
import { IMG, esc, inline, picture } from './inline.js';

const LISTS = [
  { re: /^- /, tag: 'ul' },
  { re: /^・/, tag: 'ul' },
  { re: /^\d+\. /, tag: 'ol' },
];
const rowCells = r =>
  r
    .replace(/^\||\|$/g, '')
    .split('|')
    .map(c => c.trim());
// 列が多く文の長い表は、スマートフォンでは1行ずつ縦に並べる
const isWordy = (head, body) => head.length >= 3 && body.some(r => r.slice(1).some(c => c.length > 11));
// 左の列でいちばん長い語の幅。全角の字数で返す
const firstWidth = body => {
  const em = t => [...t.replace(/[*`]/g, '')].reduce((w, c) => w + (c.charCodeAt(0) > 0xff ? 1 : 0.62), 0);
  return Math.ceil(Math.max(...body.map(r => em(r[0]))) * 10) / 10;
};

function table(rows, study) {
  const head = /^\|[\s:|-]+\|?$/.test(rows[1] || '') ? rowCells(rows[0]) : null;
  const body = rows.slice(head ? 2 : 0).map(rowCells);
  const first = study && head?.length === 2 && firstWidth(body);
  const stack = study && head && (first > 8 || isWordy(head, body));
  const cls = [stack && 'stack', first && 'fit'].filter(Boolean).join(' ');
  const td = (c, i) => `<td${stack && !first && i ? ` data-l="${esc(head[i])}"` : ''}>${inline(c)}</td>`;
  return `<div class="scroll"><table${cls ? ` class="${cls}"` : ''}${first ? ` style="--first:${first}em"` : ''}>${head ? `<thead><tr>${head.map(c => `<th>${inline(c)}</th>`).join('')}</tr></thead>` : ''}<tbody>${body.map(r => `<tr>${r.map(td).join('')}</tr>`).join('')}</tbody></table></div>`;
}

function paragraph(l, study) {
  if (l.startsWith('$ ')) return `<p class="formula">${inline(l.slice(2))}</p>`;
  if (study && l.startsWith('例：')) return `<p class="example"><span>例</span>${inline(l.slice(2))}</p>`;
  return `<p${/^[図表]\d*　/.test(l) ? ' class="cap"' : ''}>${inline(l)}</p>`;
}

// runs に渡した配列へ、動かせる擬似言語（コードと呼出し）を集める。場所は data-run の番号で示す。
// study は解説の本文のとき true。問題文は、冊子の形を保つため false のままにする
export function rich(text, runs, study = false) {
  const L = String(text || '').split('\n');
  const out = [];
  let i = 0;
  const takeWhile = test => {
    const rows = [];
    while (i < L.length && test(L[i])) rows.push(L[i++]);
    return rows;
  };
  const takeUntil = end => {
    i++;
    const rows = takeWhile(l => !l.startsWith(end));
    i++;
    return rows;
  };
  while (i < L.length) {
    const l = L[i];
    const list = LISTS.find(x => x.re.test(l));
    let m;
    if ((m = l.match(/^```fig (.+)$/))) out.push(figureBlock(m[1], takeUntil('```')));
    else if ((m = l.match(/^```(\w*)(?: run=(.*))?$/))) {
      const src = takeUntil('```').join('\n');
      const canRun = m[1] === 'pseudo' && m[2] != null && runs;
      out.push(canRun ? `<div class="runner" data-run="${runs.length}">${codeHtml(src)}</div>` : codeHtml(src));
      if (canRun) runs.push({ src, call: m[2] });
    } else if (l.startsWith('|'))
      out.push(
        table(
          takeWhile(x => x.startsWith('|')),
          study,
        ),
      );
    else if (l === ':::') out.push(`<div class="box">${rich(takeUntil(':::').join('\n'))}</div>`);
    else if (list) {
      const from = parseInt(l) || 1;
      const items = takeWhile(x => list.re.test(x)).map(x => `<li>${inline(x.replace(list.re, ''))}</li>`);
      out.push(`<${list.tag}${list.tag === 'ol' ? ` start="${from}"` : ''}>${items.join('')}</${list.tag}>`);
    } else {
      if ((m = l.match(/^### (.+)$/))) out.push(`<h3>${inline(m[1])}</h3>`);
      else if ((m = l.match(IMG))) out.push(picture(m));
      else if ((m = l.match(/^>(\w+) (.+)$/))) out.push(figureLine(m[1], m[2]));
      else if (l.trim()) out.push(paragraph(l, study));
      i++;
    }
  }
  return out.join('');
}
