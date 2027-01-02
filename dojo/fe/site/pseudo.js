'use strict';
// 基本情報技術者試験の擬似言語（IPA「試験で使用する情報技術に関する用語・プログラム言語など」別紙2）を動かす。
// run(src, call) は、文を1つ実行するたびの変数の様子を steps に記録して返す。ブラウザと Node の両方で使う。
{
const TYPES = '(?:整数型|実数型|文字型|文字列型|論理型|8ビット型|[A-Z]\\w*)(?:配列の配列)?(?:の二次元配列|の配列)*';
const HALF = { '＋': '+', '－': '-', '−': '-', '×': '*', '÷': '/', '＝': '=', '≠': '!=', '≦': '<=', '≧': '>=', '＜': '<', '＞': '>', '（': '(', '）': ')', '，': ',', '：': ':', '｛': '{', '｝': '}', '［': '[', '］': ']' };
const LIMIT = 4000;
let bits = false; // 8ビット型を使うプログラムでは、8けたの数を2進数として読み書きする

// 試験の問題に出てくる日本語の言い回しを、式の形に直す。# で始まる名前は、下の WORDS の処理を呼ぶ
const OP = '(?:[A-Za-z_]\\w*(?:\\[[^\\]]*\\])*|\\d+|\\([^()]*\\))';
const CMP = { と等しい: '=', と等しくない: '!=', でない: '!=', 以下: '<=', 以上: '>=', より大きい: '>', より小さい: '<', 未満: '<' };
function natural(s) {
  if (!/[ぁ-ん一-龠∞]/.test(s)) return s;
  s = s.replace(/\(([^()]*が[^()]*)\)/g, (_, x) => `(${natural(x)})`).replace(/\s*の(戻り値|結果)/g, '').replace(/(\w+)の1文字だけから成る文字列/g, '$1')
    .replace(/－∞/g, '(－#inf())')
    .replace(/\{\s*(\w+)行\s*(\w+)列の\s*(.+?)\s*\}/g, '#grid($1, $2, $3)').replace(/\{\s*(.+?)\s*個の\s*(.+?)\s*\}/g, '#fill($1, $2)')
    .replace(/(\w+)に含まれる文字列を\s*重複なく辞書順に格納した配列/g, '#uniq($1)').replace(/(\w+)の複製から値が(\w+)である\s*要素を除いた配列/g, '#without($1, $2)')
    .replace(/^(\w+)\s*のいずれかの要素の値が(.+?)の値と等しい$/, '#in($1, $2)').replace(/^(\w+)\s*の要素のいずれ(にも|かに)\s*(.+?)の値\s*が格納されて(いない|いる)$/, (_, a, k, x) => `${k === 'にも' ? 'not ' : ''}#in(${a}, ${x})`)
    .replace(/(\w+)の行番号(\w+)の要素の和/g, '#row($1, $2)').replace(/(\w+)の列番号(\w+)の要素の和/g, '#col($1, $2)').replace(/(\w+)の要素の和/g, '#sum($1)').replace(/(\w+)の行数/g, '#rows($1)').replace(/(\w+)の列数/g, '#cols($1)')
    .replace(new RegExp(`(${OP})の正の平方根の整数部分`, 'g'), '#isqrt($1)').replace(new RegExp(`(${OP})の正の平方根`, 'g'), '#sqrt($1)').replace(new RegExp(`(${OP})の2乗`, 'g'), '#sq($1)').replace(/(\w+)\s*の\s*(\([^()]*\)|\w+)\s*乗/g, 'pow($1, $2)')
    .replace(/(\((?:[^()]|\([^()]*\))*\))\s*の小数点以下を切り(上げ|捨て)た値/g, (_, x, k) => `#${k === '上げ' ? 'ceil' : 'floor'}(${x})`)
    .replace(/([A-Za-z_]\w*)\s*の\s*(\([^()]*\)|\w+)\s*文字目の文字/g, '#char($1, $2)').replace(/(未定義)?の値/g, (m, u) => u ? m : '');
  const c = s.match(/^\s*(.+?)\s*が\s*(.+?)\s*(と等しくない|と等しい|でない|以下|以上|より大きい|より小さい|未満)\s*$/), d = s.match(/^\s*(.+?)\s*が\s*([\dと]+)\s*で割り切れる\s*$/), u = s.match(/^\s*(.+?)\s*が\s*未定義\s*$/);
  if (d) return d[2].split('と').map(n => `(${d[1]}) mod ${n} = 0`).join(' and ');
  return c ? `(${c[1]}) ${CMP[c[3]]} (${c[2]})` : u ? `(${u[1]}) = 未定義` : s;
}
const deep = a => a.flat(9), WORDS = {
  '#inf': () => Infinity, '#in': (a, x) => a.includes(x), '#fill': (n, v) => Array.from({ length: n }, () => copy(v)), '#grid': (r, c, v) => Array.from({ length: r }, () => Array(c).fill(v)),
  '#uniq': a => [...new Set(deep(a))].sort(), '#without': (a, x) => a.filter(v => v !== x), '#row': (d, r) => d[r - 1].reduce((a, b) => a + b, 0), '#col': (d, c) => d.reduce((a, r) => a + r[c - 1], 0),
  '#sum': d => deep(d).reduce((a, b) => a + b, 0), '#rows': d => d.length, '#cols': d => d[0].length, '#sqrt': x => Math.sqrt(x), '#isqrt': x => Math.floor(Math.sqrt(x)), '#sq': x => x * x, '#char': (s, n) => s[n - 1],
  '#join': (a, sep) => a.map(v => show(v)).join(sep), '#comma': (a, b) => [a, b].map(v => typeof v === 'string' ? v : show(v)).join(', '), int: s => Number(s),
  '#ceil': Math.ceil, '#floor': Math.floor, pow: (a, b) => a ** b,
  // 単方向リストを作る。問題文に「あらかじめ格納されている」とあるリストを用意するために使う
  list: (...a) => a.reduceRight((next, v) => Object.assign(new ListElement(v), { next }), null),
};

// 試験の問題に出てくるクラス。text() は画面に出す形
class ListElement {
  constructor(v = null) { this.val = v; this.next = null; }
  text() { const out = []; for (let e = this; e && out.length < 12; e = e.next) out.push(typeof e.val === 'string' ? e.val : show(e.val)); return out.join('→'); }
}
class PrioQueue {
  rows = [];
  enqueue(s, prio) { const at = this.rows.findIndex(r => r[1] > prio); this.rows.splice(at < 0 ? this.rows.length : at, 0, [s, prio]); }
  dequeue() { return this.rows.length ? this.rows.shift()[0] : null; }
  size() { return this.rows.length; }
  text() { return `[${this.rows.map(([s, p]) => `${s}:${p}`).join(' ')}]`; }
}
class Words {
  constructor(...a) { this.all = a; }
  freq(s) { let n = 0; for (const w of this.all) for (let i = 0; i + s.length <= w.length; i++) n += w.startsWith(s, i); return n; }
  freqE(s) { return this.all.filter(w => w.endsWith(s)).length; }
  text() { return this.all.join(' '); }
}
const CLASSES = { ListElement, PrioQueue, Words }, FIELDS = ['val', 'next'], METHODS = ['enqueue', 'dequeue', 'size', 'freq', 'freqE'];

class PseudoError extends Error {
  constructor(msg, line) { super(line == null ? msg : `${line + 1}行目：${msg}`); this.line = line; }
}

function tokenize(s, line) {
  const out = [];
  const re = /\s*(?:(\d+(?:\.\d+)?)|"([^"]*)"|([A-Za-z_#]\w*)|(の要素数|の文字数|の商|の余り|未定義の値|未定義)|(<<|>>|!=|<=|>=|[-+*/=<>()\[\]{},.∧∨⊕▽]))/gy;
  s = s.replace(/"[^"]*"|[＋－−×÷＝≠≦≧＜＞（），：｛｝［］]/g, m => m[0] === '"' ? m : HALF[m]);
  while (re.lastIndex < s.length) {
    if (!s.slice(re.lastIndex).trim()) break;
    const at = re.lastIndex, m = re.exec(s);
    if (!m) throw new PseudoError(`「${s.slice(at).trim().slice(0, 12)}」を読み取れません`, line);
    if (m[1] != null) out.push({ k: 'num', v: bits && /^[01]{8}$/.test(m[1]) ? parseInt(m[1], 2) : +m[1] });
    else if (m[2] != null) out.push({ k: 'str', v: m[2] });
    else if (m[3] != null) out.push({ k: /^(and|or|not|mod|true|false)$/.test(m[3]) ? m[3] : 'id', v: m[3] });
    else out.push({ k: m[4] || m[5] });
  }
  return out;
}

// 演算子の優先順位は規定の表に合わせる：単項 → 乗除・mod → 加減 → 関係 → and → or
const LEVELS = [['or'], ['and'], ['=', '!=', '<=', '>=', '<', '>'], ['<<', '>>', '∧', '∨', '⊕', '▽'], ['+', '-'], ['*', '/', 'mod']];
function parseExpr(text, line) {
  const t = tokenize(natural(text), line); let i = 0;
  const is = k => t[i]?.k === k, need = k => { if (!is(k)) throw new PseudoError(`「${k}」が必要です`, line); i++; };
  const list = end => { const a = []; if (!is(end)) do a.push(level(0)); while (is(',') && ++i); need(end); return a; };
  function level(n) {
    if (n === LEVELS.length) return unary();
    let a = level(n + 1);
    for (;;) {
      if (n >= 4 && (is('の商') || is('の余り')) && a.op === '/') { a = { op: is('の商') ? 'quo' : 'mod', a: a.a, b: a.b }; i++; continue; }
      if (!LEVELS[n].includes(t[i]?.k)) return a;
      const op = t[i++].k; a = { op, a, b: level(n + 1) };
    }
  }
  function unary() {
    if (is('not')) { i++; return { op: 'not', a: unary() }; }
    if (is('-')) { i++; return { op: 'neg', a: unary() }; }
    if (is('+')) { i++; return unary(); }
    return postfix();
  }
  function postfix() {
    let e; const tk = t[i++];
    if (!tk) throw new PseudoError('式が途中で終わっています', line);
    if (tk.k === 'num' || tk.k === 'str') e = { lit: tk.v };
    else if (tk.k === 'true' || tk.k === 'false') e = { lit: tk.k === 'true' };
    else if (tk.k === '未定義' || tk.k === '未定義の値') e = { lit: null };
    else if (tk.k === '(') { e = level(0); need(')'); e = { par: e }; }
    else if (tk.k === '{') e = { arr: list('}') };
    else if (tk.k === 'id') e = is('(') ? (i++, { call: tk.v, args: list(')') }) : { id: tk.v };
    else throw new PseudoError(`「${tk.v ?? tk.k}」の位置が正しくありません`, line);
    for (;;) {
      if (is('[')) { i++; for (const x of list(']')) e = { at: e, i: x }; }
      else if (is('の要素数') || is('の文字数')) { i++; e = { len: e }; }
      else if (is('.')) { i++; const name = t[i]?.v; need('id'); e = is('(') ? (i++, { of: e, method: name, args: list(')') }) : { of: e, field: name }; }
      else return e.par && !e.at ? e.par.op ? { ...e.par, wrapped: 1 } : e.par : e;
    }
  }
  const e = level(0);
  if (i < t.length) throw new PseudoError(`「${t[i].v ?? t[i].k}」の前後が正しくありません`, line);
  return e;
}

// 「整数型: i, j ← 0」のような宣言を、名前と初期値に分ける（{} や () の中のコンマでは分けない）
function splitTop(s) {
  const out = []; let d = 0, q = false, cur = '';
  for (const c of s) {
    if (c === '"') q = !q;
    if (!q && '({[（｛［'.includes(c)) d++;
    if (!q && ')}]）｝］'.includes(c)) d--;
    if (!q && !d && ',，'.includes(c)) { out.push(cur); cur = ''; } else cur += c;
  }
  return cur.trim() ? [...out, cur] : out;
}

function parse(src) {
  const lines = src.replace(/<-/g, '←').replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, '')).split('\n').map(l => l.replace(/\/\/.*$/, '').trim());
  // かっこが閉じていない行と、語の途中で折り返した行は、次の行とつなぐ
  const depth = l => { let d = 0; for (const c of l.replace(/"[^"]*"/g, '')) d += '({[（｛［'.includes(c) ? 1 : ')}]）｝］'.includes(c) ? -1 : 0; return d; };
  for (let i = 0; i < lines.length; i++) for (let l = lines[i], k = 1; k < 4 && i + k < lines.length && (depth(l) > 0 || /(×|文字列を|である)$/.test(l)); k++) {
    l += ' ' + lines[i + k]; if (depth(l) === 0 && !/(×|文字列を|である)$/.test(l)) { lines[i] = l; for (let j = 1; j <= k; j++) lines[i + j] = ''; }
  }
  const funcs = {}, top = []; let p = 0;
  const inner = (l, kw) => { const m = l.match(new RegExp(`^${kw}\\s*[（(](.*)[）)]$`)); return m && m[1]; };
  function block(ends) {
    const body = [];
    while (p < lines.length) {
      const l = lines[p], n = p;
      if (!l) { p++; continue; }
      if (ends?.some(e => e instanceof RegExp ? e.test(l) : l === e)) return body;
      if (/^[○〇]/.test(l) && ends) { if (ends.func) return body; throw new PseudoError(`「${ends.find(e => typeof e === 'string') || 'end'}」が足りません`, n); }
      body.push(stmt(l, n));
    }
    if (ends && !ends.func) throw new PseudoError(`「${ends.filter(e => typeof e === 'string').pop()}」が足りません`, lines.length - 1);
    return body;
  }
  function stmt(l, n) {
    let m;
    if (/^[○〇]/.test(l)) {
      m = l.match(new RegExp(`^[○〇]\\s*(?:${TYPES}\\s*[:：])?\\s*([A-Za-z_]\\w*)\\s*[（(](.*)[）)]$`));
      if (!m) throw new PseudoError('関数の宣言を読み取れません', n);
      p++;
      const params = splitTop(m[2]).map(x => x.split(/[:：]/).pop().trim());
      const ends = [/^[○〇]/]; ends.func = true;
      funcs[m[1]] = { name: m[1], params, line: n, body: block(ends) };
      return { k: 'nop' };
    }
    if ((m = inner(l, 'if')) != null) {
      const arms = [{ c: parseExpr(m, n), l: n }]; p++;
      const stop = [/^elseif/, 'else', 'endif'];
      arms[0].b = block(stop);
      for (;;) {
        const x = lines[p], at = p;
        if (x === 'endif') { p++; return { k: 'if', arms, l: n }; }
        p++;
        if (x === 'else') arms.push({ c: null, l: at, b: block(['endif']) });
        else { const c = inner(x, 'elseif'); if (c == null) throw new PseudoError('elseif の条件が読み取れません', at); arms.push({ c: parseExpr(c, at), l: at, b: block(stop) }); }
      }
    }
    if ((m = inner(l, 'while')) != null) { p++; const b = block(['endwhile']); p++; return { k: 'while', c: parseExpr(m, n), b, l: n }; }
    if (l === 'do') {
      p++; const b = block([/^while\s*[（(]/]), at = p, c = inner(lines[p], 'while'); p++;
      return { k: 'do', c: parseExpr(c, at), b, l: at };
    }
    if ((m = inner(l, 'for')) != null) {
      p++; const b = block(['endfor']); p++;
      let r = m.match(/^\s*([A-Za-z_]\w*)\s*を\s*(.+?)\s*から\s*(.+?)\s*まで\s*(.+?)\s*ずつ\s*(増やす|減らす)\s*$/);
      if (r) return { k: 'for', v: r[1], from: parseExpr(r[2], n), to: parseExpr(r[3], n), by: parseExpr(r[4], n), down: r[5] === '減らす', b, l: n };
      r = m.match(/^\s*([A-Za-z_]\w*)\s*を\s*(.+?)\s*から始めて\s*(.+?)\s*を超えない範囲で\s*(.+?)\s*ずつ\s*増やす\s*$/);
      if (r) return { k: 'for', v: r[1], from: parseExpr(r[2], n), to: parseExpr(r[3], n), by: parseExpr(r[4], n), b, l: n };
      r = m.match(/^\s*([A-Za-z_]\w*)\s*に\s*(.+?)\s*の要素を順に代入する\s*$/);
      if (r) return { k: 'each', v: r[1], of: parseExpr(r[2], n), b, l: n };
      throw new PseudoError('for は「i を 1 から n まで 1 ずつ増やす」の形で書いてください', n);
    }
    p++;
    if ((m = l.match(/^return(?:\s+(.+)|\s*([（(].*))?$/))) return { k: 'ret', e: m[1] || m[2] ? parseExpr(m[1] || m[2], n) : null, l: n };
    if (/繰返し(処理)?を終了する$/.test(l)) return { k: 'brk', l: n };
    if ((m = l.match(/^(.+?)の値を\s*(\d+)\s*増やす$/))) return { k: 'set', to: parseExpr(m[1], n), e: { op: '+', a: parseExpr(m[1], n), b: { lit: +m[2] } }, l: n };
    if ((m = l.match(/^(.+?)と(.+?)の値を入れ替える$/))) return { k: 'swap', a: parseExpr(m[1], n), b: parseExpr(m[2], n), l: n };
    if ((m = l.match(/^(\w+)の全要素の値を要素番号の順に空白区切りで出力する$/))) return { k: 'out', e: { call: '#join', args: [{ id: m[1] }, { lit: ' ' }] }, l: n };
    if ((m = l.match(/^(\w+)の値\s*と\s*(\w+)の値\s*をこの順にコンマ区切りで出力する$/))) return { k: 'out', e: { call: '#comma', args: [{ id: m[1] }, { id: m[2] }] }, l: n };
    if ((m = l.match(/^(.+?)\s*を\s*出力(?:する)?$/))) return { k: 'out', e: parseExpr(m[1], n), l: n };
    if ((m = l.match(/^(.+?)\s*の末尾\s*に\s*(.+?)\s*を\s*追加する$/))) return { k: 'push', a: parseExpr(m[1], n), e: parseExpr(m[2], n), l: n };
    if ((m = l.match(new RegExp(`^(大域\\s*[:：])?\\s*${TYPES}\\s*[:：]\\s*(.+)$`))))
      return { k: 'decl', g: !!m[1], l: n, items: splitTop(m[2]).map(x => { const [a, ...b] = x.split('←'); return { v: a.trim(), e: b.length ? parseExpr(b.join('←'), n) : null }; }) };
    if (l.includes('←')) {
      const [a, ...b] = l.split('←'), to = parseExpr(a, n);
      if (!to.id && !to.at && !to.field) throw new PseudoError('← の左には変数か配列の要素を書いてください', n);
      return { k: 'set', to, e: parseExpr(b.join('←'), n), l: n };
    }
    const e = parseExpr(l, n);
    if (!e.call && !e.method) throw new PseudoError(`「${l.slice(0, 16)}」を読み取れません`, n);
    return { k: 'expr', e, l: n };
  }
  while (p < lines.length) { if (!lines[p]) { p++; continue; } top.push(stmt(lines[p], p)); }
  return { funcs, top: top.filter(s => s.k !== 'nop') };
}

const show = (v, b = bits) => v === null || v === undefined ? '未定義' : v.shown ?? (v.text ? v.text() : Array.isArray(v) ? `{${v.map(x => show(x, b)).join(', ')}}` : typeof v === 'string' ? `"${v}"` : typeof v === 'number' && b ? v.toString(2).padStart(8, '0') : Math.abs(v) === Infinity ? (v < 0 ? '－∞' : '∞') : typeof v === 'number' && !Number.isInteger(v) ? String(+v.toFixed(6)) : String(v));
const copy = v => Array.isArray(v) ? v.map(copy) : v;
// その時点の様子を残す。クラスのインスタンスは後で中身が変わるので、文字にしておく
const snap = v => Array.isArray(v) ? v.map(snap) : v?.text ? { shown: v.text() } : v;

function run(src, call) {
  bits = src.includes('8ビット型');
  // 8ビット型を使うプログラムでも、整数型の変数は10進数のまま見せる
  const whole = new Set(bits ? [...src.matchAll(/整数型\s*[:：]\s*([A-Za-z_]\w*(?:\s*[,，]\s*[A-Za-z_]\w*)*)/g)].flatMap(m => m[1].split(/\s*[,，]\s*/)) : []);
  // 整数型を返す関数の戻り値も同じ
  const tens = new Set([...src.matchAll(/[○〇]\s*整数型\s*[:：]\s*([A-Za-z_]\w*)/g)].map(m => m[1]));
  const asBits = name => bits && !tens.has(name);
  let ast;
  try { ast = parse(src); } catch (e) { if (!(e instanceof PseudoError)) throw e; return { steps: [], out: '', error: e.message, line: e.line }; }
  const { funcs, top } = ast, steps = [], globals = {}, frames = []; let out = '', line = 0;
  const err = m => { throw new PseudoError(m, line); };
  const rec = (l, note) => {
    if (steps.length >= LIMIT) err(`${LIMIT}回を超えても終わりません。繰返しの条件を確かめてください`);
    steps.push({ l, note, out, fr: [{ name: null, vars: copyVars(globals) }, ...frames.map(f => ({ name: f.name, vars: copyVars(f.vars) }))].filter((f, i) => i || Object.keys(f.vars).length) });
  };
  const copyVars = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, snap(v)]));
  const scope = n => { const f = frames.at(-1); return f && n in f.vars ? f.vars : n in globals ? globals : null; };
  const num = v => { if (typeof v !== 'number') err(`${show(v)} は数ではないので計算できません`); return v; };
  const idx = (a, i) => { if (!Array.isArray(a)) err('配列ではないものに [ ] を付けています'); if (!Number.isInteger(i) || i < 1 || i > a.length) err(`要素番号 ${show(i)} は範囲の外です（1〜${a.length}）`); return i - 1; };
  function ev(e) {
    if ('lit' in e) return e.lit;
    if (e.id) { const s = scope(e.id); if (!s) err(`変数 ${e.id} は宣言されていません`); return s[e.id]; }
    if (e.arr) return e.arr.map(ev);
    if (e.at) { const a = ev(e.at); return a[idx(a, ev(e.i))]; }
    if (e.len) { const a = ev(e.len); if (a == null || a.length == null) err('要素数を調べられません'); return a.length; }
    if (e.call) return invoke(e.call, e.args.map(ev));
    if (e.of) {
      const o = ev(e.of), name = e.method || e.field;
      if (o == null) err(`未定義の変数に .${name} を付けています`);
      if (e.field) { if (!FIELDS.includes(name) || !(name in o)) err(`メンバ変数 ${name} はありません`); return o[name]; }
      if (!METHODS.includes(name) || !o[name]) err(`メソッド ${name} はありません`);
      return o[name](...e.args.map(ev));
    }
    if (e.op === 'and') return ev(e.a) && ev(e.b);
    if (e.op === 'or') return ev(e.a) || ev(e.b);
    if (e.op === 'not') return !ev(e.a);
    const a = ev(e.a); if (e.op === 'neg') return -num(a);
    const b = ev(e.b);
    switch (e.op) {
      case '=': return a === b; case '!=': return a !== b;
      case '+': return typeof a === 'string' && typeof b === 'string' ? a + b : bits ? num(a) + num(b) & 255 : num(a) + num(b);
      case '<': return typeof a === 'string' ? a < b : num(a) < num(b); case '>': return typeof a === 'string' ? a > b : num(a) > num(b);
      case '<=': return num(a) <= num(b); case '>=': return num(a) >= num(b);
      case '-': return bits ? num(a) - num(b) & 255 : num(a) - num(b); case '*': return num(a) * num(b);
      case '/': if (num(b) === 0) err('0で割っています'); return num(a) / b;
      case 'quo': if (num(b) === 0) err('0で割っています'); return Math.trunc(num(a) / b);
      case 'mod': if (num(b) === 0) err('0で割っています'); return num(a) % b;
      case '∧': return num(a) & num(b); case '∨': return num(a) | num(b); case '⊕': case '▽': return num(a) ^ num(b);
      case '<<': return bits ? num(a) << num(b) & 255 : num(a) << num(b); case '>>': return num(a) >>> num(b);
    }
  }
  function assign(to, v) {
    if (to.id) { const s = scope(to.id); if (!s) err(`変数 ${to.id} は宣言されていません`); s[to.id] = v; return; }
    if (to.field) { const o = ev(to.of); if (o == null) err(`未定義の変数に .${to.field} を付けています`); if (!FIELDS.includes(to.field)) err(`メンバ変数 ${to.field} はありません`); o[to.field] = v; return; }
    const a = ev(to.at); a[idx(a, ev(to.i))] = v;
  }
  function invoke(name, args) {
    const f = funcs[name]; if (!f && WORDS[name]) return WORDS[name](...args); if (!f && CLASSES[name]) return new CLASSES[name](...args); if (!f) err(`関数 ${name} はありません`);
    if (f.params.length !== args.length) err(`${name} の引数は${f.params.length}個です`);
    if (frames.length > 200) err('関数の呼出しが深くなりすぎました。終わりの条件を確かめてください');
    const back = line; frames.push({ name, vars: Object.fromEntries(f.params.map((p, i) => [p, args[i]])) });
    line = f.line; rec(f.line, `${name}(${args.map(v => show(v)).join(', ')}) を呼び出した`);
    const r = exec(f.body); frames.pop(); line = back;
    return r && r !== BRK ? r.v : undefined;
  }
  const BRK = {}, truth = v => v ? '条件は真' : '条件は偽';
  function exec(body) {
    for (const s of body) { const r = one(s); if (r) return r; }
  }
  function one(s) {
    line = s.l;
    switch (s.k) {
      case 'decl': for (const x of s.items) { const v = x.e ? ev(x.e) : null; line = s.l; (s.g || !frames.length ? globals : frames.at(-1).vars)[x.v] = v; } rec(s.l); return;
      case 'set': { const v = ev(s.e); line = s.l; assign(s.to, v); rec(s.l); return; }
      case 'push': { const v = ev(s.e), a = ev(s.a); line = s.l; if (!Array.isArray(a)) err('追加できるのは配列だけです'); a.push(v); rec(s.l); return; }
      case 'brk': rec(s.l, '繰返しを途中で終える'); return BRK;
      case 'swap': { const x = ev(s.a), y = ev(s.b); assign(s.a, y); assign(s.b, x); line = s.l; rec(s.l); return; }
      case 'out': { const v = ev(s.e); line = s.l; out += (out ? '\n' : '') + (typeof v === 'string' ? v : show(v)); rec(s.l); return; }
      case 'expr': ev(s.e); line = s.l; rec(s.l); return;
      case 'ret': { const v = s.e ? ev(s.e) : undefined; line = s.l; rec(s.l, s.e ? `${show(v, asBits(frames.at(-1)?.name))} を返す` : '呼出し元に戻る'); return { v }; }
      case 'if': for (const a of s.arms) { line = a.l; if (!a.c) { rec(a.l); return exec(a.b); } const c = ev(a.c); line = a.l; rec(a.l, truth(c)); if (c) return exec(a.b); } return;
      case 'while': for (;;) { line = s.l; const c = ev(s.c); rec(s.l, truth(c)); if (!c) return; const r = exec(s.b); if (r === BRK) return; if (r) return r; }
      case 'do': for (;;) { const r = exec(s.b); if (r === BRK) return; if (r) return r; line = s.l; const c = ev(s.c); rec(s.l, truth(c)); if (!c) return; }
      case 'for': {
        const from = ev(s.from), to = ev(s.to), by = ev(s.by) * (s.down ? -1 : 1), set = v => { const o = scope(s.v) || (frames.length ? frames.at(-1).vars : globals); o[s.v] = v; };
        if (!by) err('増やす量が0です');
        for (let v = from; ; v += by) { line = s.l; set(v); const go = by > 0 ? v <= to : v >= to; rec(s.l, go ? `${s.v} は ${show(v, bits && !whole.has(s.v))}` : '繰返しを終える'); if (!go) return; const r = exec(s.b); if (r === BRK) return; if (r) return r; }
      }
      case 'each': for (const v of ev(s.of)) { line = s.l; (scope(s.v) || (frames.length ? frames.at(-1).vars : globals))[s.v] = v; rec(s.l, `${s.v} は ${show(v)}`); const r = exec(s.b); if (r === BRK) return; if (r) return r; } return;
    }
  }
  let value;
  try {
    exec(top);
    for (const c of (call || '').split(';')) if (c.trim()) {
      line = null;
      const [a, b] = c.split('←');
      if (b) { globals[a.trim()] = null; assign(parseExpr(a, null), ev(parseExpr(b, null))); value = undefined; } else value = ev(parseExpr(c, null));
    }
  } catch (e) { if (!(e instanceof PseudoError)) throw e; return { steps, out, bits, whole, error: e.message, line: e.line }; }
  return { steps, out, value, bits, whole, valueBits: asBits(call.match(/([A-Za-z_]\w*)\s*[（(][^;；]*$/)?.[1]) };
}
if (typeof module !== 'undefined') module.exports = { run, parse, show };
else globalThis.Pseudo = { run, show };
}
