// 原稿の簡単な記法を HTML にする：段落、**太字**、`コード`、~下付き~、【空欄】、数式（下の MATH）、表（行頭 |）、箇条書き、番号付き、``` コード、図（>flow >bars >cells >tree）、画像、::: で囲んだ資料
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
// 数式：{fr:分子//分母} {sp:上付き} {sb:下付き} {ov:上線} {sq:ルート} {un:下線} {da:破線の下線}。内側から順に置き換えるので、入れ子にできる
const MATH = /\{(ov|un|da|sq|sp|sb|fr):([^{}]*)\}/g;
const TAG = { ov: 'span class="ov"', un: 'u', da: 'u class="da"', sq: 'span class="sq"', sp: 'sup', sb: 'sub' };
const math = t => { for (let was; was !== t;) { was = t; t = t.replace(MATH, (_, k, v) => k === 'fr' ? `<span class="fr"><span>${v.split('//')[0]}</span><i>/</i><span>${v.split('//')[1]}</span></span>` : `${k === 'sq' ? '√' : ''}<${TAG[k]}>${v}</${TAG[k].split(' ')[0]}>`); } return t; };
const inline = t => math(esc(t)).replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/~([^~\s]{1,4})~/g, '<sub>$1</sub>').replace(/【([　a-z]\d?)】/g, (_, n) => `<span class="blank">${n === '　' ? '空欄' : n}</span>`).replace(/⏎/g, '<br>');
// 画像は細かく切り抜いてあるので、小さくして表示する。午前問題（スキャン）は元の画素が粗いぶん、縮め方を弱くして字の大きさをそろえる
const IMG = /^!\[(.*)\]\((\S+) (\d+)x(\d+)\)$/;
const picture = m => { const k = /^\d{4}[ha]M/.test(m[2]) ? 0.62 : 0.5; return `<span class="fig"><img src="fig/${m[2]}.png" alt="${esc(m[1])}" width="${Math.round(m[3] * k)}" height="${Math.round(m[4] * k)}"></span>`; };

function figure(kind, arg) {
  if (kind === 'flow') return `<div class="flow">${arg.split('→').map(x => `<span>${inline(x.trim())}</span>`).join('<i aria-label="次に">→</i>')}</div>`;
  if (kind === 'bars') {
    const rows = arg.split('|').map(x => { const i = x.lastIndexOf(':'); return [x.slice(0, i).trim(), +x.slice(i + 1)]; }), max = Math.max(...rows.map(r => r[1]));
    return `<div class="bars">${rows.map(([l, v]) => `<div><span>${esc(l)}</span><div><i style="width:${v / max * 100}%"></i></div><b>${v.toLocaleString()}</b></div>`).join('')}</div>`;
  }
  if (kind === 'cells') return `<div class="cells">${arg.split(' ').map(x => { const [l, v] = x.split(':'); return `<div${v && v !== '0' ? ' class="on"' : ''}><small>${esc(l)}</small><b>${esc(v) || '&nbsp;'}</b></div>`; }).join('')}</div>`;
  if (kind === 'tree') return treeSvg(arg);
  return '';
}
// 50(30(20,40),70(60,)) の形の2分木を描く
function treeSvg(src) {
  let p = 0; const nodes = [], lines = []; let order = 0;
  const node = depth => {
    let v = ''; while (p < src.length && !'(),'.includes(src[p])) v += src[p++];
    if (!v) return null;
    let l = null, r = null;
    const me = { v, d: depth };
    if (src[p] === '(') { p++; l = node(depth + 1); if (l) lines.push([me, l]); me.x = order++; if (src[p] === ',') { p++; r = node(depth + 1); if (r) lines.push([me, r]); } p++; } else me.x = order++;
    nodes.push(me); return me;
  };
  node(0);
  const W = order * 52, X = n => n.x * 52 + 26, Y = n => n.d * 58 + 24, H = Math.max(...nodes.map(n => n.d)) * 58 + 48;
  return `<svg class="tree" viewBox="0 0 ${W} ${H}" style="max-width:${W}px" role="img" aria-label="木の図 ${esc(src)}">${lines.map(([a, b]) => `<line x1="${X(a)}" y1="${Y(a)}" x2="${X(b)}" y2="${Y(b)}"/>`).join('')}${nodes.map(n => `<circle cx="${X(n)}" cy="${Y(n)}" r="19"/><text x="${X(n)}" y="${Y(n) + 5}">${esc(n.v)}</text>`).join('')}</svg>`;
}

// runs に渡した配列へ、動かせる擬似言語（コードと呼出し）を集める。場所は data-run の番号で示す
function rich(text, runs) {
  const out = [], L = String(text || '').split('\n'); let i = 0;
  while (i < L.length) {
    const l = L[i];
    if (l.startsWith('```')) {
      const [, lang, call] = l.match(/^```(\w*)(?: run=(.*))?$/) || [], code = [];
      while (++i < L.length && !L[i].startsWith('```')) code.push(L[i]);
      i++;
      const src = code.join('\n');
      if (lang === 'pseudo' && call != null && runs) { out.push(`<div class="runner" data-run="${runs.length}">${codeHtml(src)}</div>`); runs.push({ src, call }); }
      else out.push(codeHtml(src));
      continue;
    }
    if (l.startsWith('|')) {
      const rows = []; while (i < L.length && L[i].startsWith('|')) rows.push(L[i++]);
      const cells = r => r.replace(/^\||\|$/g, '').split('|').map(c => inline(c.trim())), head = /^\|[\s:|-]+\|?$/.test(rows[1] || '');
      out.push(`<div class="scroll"><table>${head ? `<thead><tr>${cells(rows[0]).map(c => `<th>${c}</th>`).join('')}</tr></thead>` : ''}<tbody>${rows.slice(head ? 2 : 0).map(r => `<tr>${cells(r).map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`);
      continue;
    }
    if (l === ':::') {
      const box = []; while (++i < L.length && L[i] !== ':::') box.push(L[i]);
      i++; out.push(`<div class="box">${rich(box.join('\n'))}</div>`); continue;
    }
    const pic = l.match(IMG);
    if (pic) { out.push(picture(pic)); i++; continue; }
    const list = l.match(/^(- |・|\d+\. )/);
    if (list) {
      const re = list[1] === '- ' ? /^- / : list[1] === '・' ? /^・/ : /^\d+\. /, items = [], from = parseInt(l) || 1;
      while (i < L.length && re.test(L[i])) items.push(`<li>${inline(L[i++].replace(re, ''))}</li>`);
      out.push(list[1] === '- ' || list[1] === '・' ? `<ul>${items.join('')}</ul>` : `<ol start="${from}">${items.join('')}</ol>`); continue;
    }
    const f = l.match(/^>(\w+) (.+)$/);
    if (f) out.push(figure(f[1], f[2])); else if (l.trim()) out.push(`<p${/^[図表]\d*　/.test(l) ? ' class="cap"' : ''}>${inline(l)}</p>`);
    i++;
  }
  return out.join('');
}
// コードの言葉を種類ごとに分ける：空欄、コメント、文字列、型、制御の言葉（SQL を含む）、真偽と演算の言葉、関数名、数
const PARTS = /(【 ?[　a-z] ?】)|(\/\*.*?\*\/|\/\/.*)|("[^"]*")|((?:整数|実数|文字列|文字|論理)型(?:の(?:二次元)?配列(?:の配列)?)?)|\b(if|elseif|else|endif|while|endwhile|do|for|endfor|return|SELECT|FROM|WHERE|GROUP|HAVING|ORDER|BY|AS|JOIN|INNER|LEFT|OUTER|ON|INSERT|INTO|VALUES|UPDATE|SET|DELETE|CREATE|TABLE|VIEW|DISTINCT|EXISTS|UNION)\b|\b(true|false|and|or|not|mod|AND|OR|NOT|IN|IS|NULL|LIKE|BETWEEN|ASC|DESC)\b|([A-Za-z_]\w*)(?=\()|(?<![\w.])(\d+(?:\.\d+)?)(?!\w)/g;
const KIND = [, 'blank', 'c', 's', 't', 'q', 'k', 'f', 'n'];
function paint(l) {
  return esc(l) === '' ? '' : l.split(PARTS).length === 1 ? esc(l) : [...function* () {
    let at = 0;
    for (const m of l.matchAll(PARTS)) {
      const i = m.findIndex((x, j) => j && x != null), w = m[0]; yield esc(l.slice(at, m.index)); at = m.index + w.length;
      yield i === 1 ? `<mark>　${/　| /.test(w) ? '空欄' : w[1]}　</mark>` : `<span class="${KIND[i]}">${esc(w)}</span>`;
    }
    yield esc(l.slice(at));
  }()].join('');
}
// 行番号付きのコード。空欄を目立たせる
function codeHtml(src, at) {
  return `<div class="code"><ol>${src.split('\n').map((l, i) => `<li${i === at ? ' class="now"' : ''}>${paint(l) || ' '}</li>`).join('')}</ol></div>`;
}
