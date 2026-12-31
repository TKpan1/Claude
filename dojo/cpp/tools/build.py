"""src/*.md を読み、載せているコードをすべて確かめてから、site/data.json と site/traces.json を作る。

コードの印（``` の後ろに書く）
  cpp run     最後までそのまま動く。警告0件。次の ```out と出力が一致すること
  cpp trace   1行ずつの記録を gdb で取る。行末の //@ はその行の説明
  cpp error   コンパイルエラーになること     cpp warn  警告が出ること
  cpp ub      検査付きで動かすと、間違いが報告されること
  cpp file=名前  続けて並べたファイルを一緒にコンパイルして動かす。出力は最後のファイルの後の ```out
  付け足し: in=3,20 入力する文字（, は改行、_ は空白）  full エラーの表示を全部載せ、行の番号も付ける
行頭の印: //?? 期待する表示（正規表現）  //= その表示の日本語の意味  //~ main の中に足す隠し行  //^ main の外に足す隠し行
行末の //@ は、trace 以外のコードでも使える。画面では、その行の横（狭い画面では下）に説明が並ぶ
見出し: ## 見出し  ## +見出し（最初は飛ばしてよい所）
章の印: @why 導入（章の初めに出る）  @sum 要点（本文の後に出る）  @lang @terms @task @hint @answer @trap
"""
import concurrent.futures as cf, glob, hashlib, json, os, re, subprocess, sys
HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WORK = os.environ.get('WORK', '/tmp/dojo-cpp'); os.makedirs(WORK, exist_ok=True)
HEAD = ''.join(f'#include <{h}>\n' for h in ['algorithm', 'iostream', 'map', 'memory', 'string', 'utility', 'vector'])
STD = ['-std=c++20', '-Wall', '-Wextra']
jobs, errors = [], []
LEFT = ('leak', 'cycle')   # 返し忘れが起きることを見せる図

def sh(cmd, env=None, t=60, stdin=None, cwd=None):
    r = subprocess.run(cmd, capture_output=True, text=True, timeout=t, input=stdin or '', cwd=cwd, env={**os.environ, **(env or {})}, errors='replace')
    return r.returncode, r.stdout, r.stderr

def split_code(raw):
    show, hid_in, hid_top, want, mean, notes = [], [], [], None, None, {}
    for l in raw:
        if l.startswith('//??'): want = l[4:].strip()
        elif l.startswith('//='): mean = l[3:].strip()
        elif l.startswith('//~'): hid_in.append(l[3:].strip())
        elif l.startswith('//^'): hid_top.append(l[3:].strip())
        else:
            m = re.match(r'(.*?)\s*//@\s*(.*)$', l)
            if m: notes[len(show) + 1] = m[2]; l = m[1]
            show.append(l)
    return '\n'.join(show), hid_in, hid_top, want, mean, notes

def full(kind, code, hid_in, hid_top):
    if 'int main' in code: return code + '\n'
    if 'top' in kind: return HEAD + '\n'.join(hid_top) + '\n' + code + '\nint main() {}\n'
    return HEAD + '\n'.join(hid_top) + '\nint main() {\n' + '\n'.join(hid_in) + '\n' + code + '\n}\n'

def shown(text, want):
    """コンパイラや検査の表示から、本文に載せる1行を取り出す（場所と番地は環境で変わるので除く）"""
    l = next(l for l in text.split('\n') if re.search(want, l))
    l = re.sub(r'^\S+?:\d+:\d+: ', '', l.strip()); l = re.sub(r'^=+\d+=+\s*', '', l)
    return re.sub(r'( on address| on) 0x.*$| \(.*?/work/.*$', '', l)

def verify(where, kind, src, want, out, tid, block=None):
    block = {} if block is None else block
    k = kind[0]; base = f'{WORK}/{hashlib.sha1((" ".join(kind) + str(src)).encode()).hexdigest()[:12]}'
    if k.startswith('file='): return files(where, src, out, base)
    cpp = base + '.cpp'; open(cpp, 'w').write(src)
    def bad(msg): errors.append(f'{where} [{k}] {msg}')
    if k == 'error':
        rc, _, e = sh(['g++', *STD, '-fsyntax-only', cpp])
        if rc == 0: bad('コンパイルが通ってしまう')
        elif not re.search(want or '$^', e): bad(f'別の理由のエラー: {e[:400]}')
        elif 'full' in kind: block['m'] = '\n'.join(l.rstrip() for l in e.replace(cpp, 'main.cpp').rstrip().split('\n')); block['ln'] = 1
        else: block['m'] = shown(e, want)
    elif k == 'warn':
        rc, _, e = sh(['g++', *STD, '-O1', '-c', cpp, '-o', base + '.o'])
        if rc: bad(f'コンパイルできない: {e[:300]}')
        elif not re.search(want or '$^', e): bad(f'期待した警告が出ない: {e[:400]}')
        else: block['m'] = shown(e, want)
    elif k == 'ub':
        rc, _, e = sh(['g++', *STD, '-g', '-fsanitize=address,undefined', cpp, '-o', base + '.san'])
        if rc: return bad(f'コンパイルできない: {e[:300]}')
        _, _, e = sh([base + '.san'])
        if not re.search(want or '$^', e): bad(f'期待した報告が出ない: {e[:400]}')
        else: block['m'] = shown(e, want)
    else:
        for cc in ['g++', 'clang++']:
            exe = base + '.' + cc
            rc, _, e = sh([cc, *STD, cpp, '-o', exe])
            if rc or e: bad(f'{cc}: エラーか警告: {e[:500]}'); continue
            rc, o, e = sh([exe], stdin=block.get('i'))
            if rc or e: bad(f'{cc}: 実行に失敗 {rc} {e[:200]}')
            if out is not None and o != out: bad(f'{cc}: 出力が違う\n--- 本文\n{out}--- 実際\n{o}')
        sh(['g++', *STD, '-g', '-fsanitize=address,undefined', cpp, '-o', base + '.san'])
        rc, _, e = sh([base + '.san'], stdin=block.get('i'))
        leaks = tid in LEFT
        if leaks and 'LeakSanitizer' not in e: bad('返し忘れが検出されない')
        if not leaks and (rc or 'runtime error' in e or 'ERROR' in e): bad(f'検査で間違いが見つかった: {e[:300]}')
    if k == 'trace': return trace(where, tid, src, cpp, base)

def files(where, src, out, base):
    os.makedirs(base, exist_ok=True)
    for n, c in src: open(f'{base}/{n}', 'w').write(c + '\n')
    for cc in ['g++', 'clang++']:
        rc, _, e = sh([cc, *STD, *[n for n, _ in src if n.endswith('.cpp')], '-o', cc + '.app'], cwd=base)
        if rc or e: errors.append(f'{where} [file] {cc}: {e[:400]}'); continue
        rc, o, e = sh([f'{base}/{cc}.app'])
        if rc or e or o != out: errors.append(f'{where} [file] {cc}: 出力が違う {o}{e}')

def trace(where, tid, src, cpp, base):
    rc, _, e = sh(['g++', '-std=c++20', '-g', '-O0', cpp, f'{WORK}/probe.o', '-o', base + '.tr'])
    env = {'TR_SRC': cpp, 'TR_OUT': base + '.trout', 'TR_JSON': base + '.json'}
    rc, o, e = sh(['gdb', '-q', '-batch', '-x', f'{HERE}/tools/gdb_trace.py', base + '.tr'], env)
    try: d = json.load(open(base + '.json'))
    except Exception: errors.append(f'{where} [trace {tid}] 記録が取れない: {e[-500:]}'); return
    _, real, _ = sh([base + '.g++'])
    if not d['ended'] or d['end'] != real: errors.append(f'{where} [trace {tid}] 記録の出力が、普通に動かした出力と違う')
    return d

# ---- 記録を、図にしやすい形へ整える
MARU = '①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳'
def short(t):
    t = re.sub(r'\bconst ', '', t); t = re.sub(r'std::', '', t); return re.sub(r' \*', '*', re.sub(r' &', '&', t))
def fname(f): return 'ラムダ' if 'lambda' in f or f.startswith('operator()') else re.sub(r'\(.*$', '', f)

def useful(steps, code, notes):
    """見せても学びにならない場面（関数の入口、自動で作られた関数、片付けの後に同じ行へ戻ったとき）を除く"""
    L = code.split('\n'); out, after, seen = [], False, []
    for st in steps:
        l = L[st['l'] - 1].strip(); top = st['s'][-1] if st['s'] else {'f': '', 'v': []}
        if st['l'] not in notes and (l.endswith('{') and not re.match(r'(for|while|if|\})', l) or re.match(r'(class|struct) ', l) or '= default' in l): 
            after = after or '~' in top['f']; continue
        state = (top['f'], st['l'], json.dumps([[n, {k: w for k, w in v.items() if k in 'kvn'}] for n, v, _ in top['v']], sort_keys=True))
        if '~' in top['f']: after = True
        elif after and (state in seen or l == '}' and any(s[:2] == state[:2] for s in seen[-6:])): continue
        else: after = False
        seen.append(state); out.append(st)
    return out

def tidy(d, tid, code, notes):
    freed, steps = {}, []
    for st in useful(d['steps'], code, notes):
        where = {}  # 番地 -> [(名前, 種類, 節)]
        def reg(n, name):
            if n.get('a') and n['k'] != 'ref': where.setdefault(n['a'], []).append((name, n['k'], n))
            for fn, c in n.get('f', []): reg(c, f'{name}.{fn}')
            for i, c in enumerate(n.get('e', [])): reg(c, f'{name}[{i}]')
        for fr in st['s']:
            for name, n, t in fr['v']:
                if name != 'this': reg(n, name)
        for h in st['h']:
            freed[h['a']] = h['no']; mark = MARU[h['no'] - 1]
            where.setdefault(h['a'], []).append((mark, 'heap', h))
            if 'v' in h:
                for fn, c in h['v'].get('f', []): reg(c, f'{mark}.{fn}')
            for i, c in enumerate(h.get('e', [])): reg(c, f'{mark}[{i}]')
        ids = {}
        def link(n, t):
            p = n['p']
            if not p: n['to'] = None; n['lb'] = 'nullptr' if n['k'] in ('ptr', 'uptr', 'sptr') else '空' ; return
            c = where.get(p, [])
            pick = next((x for x in c if x[1] == 'heap' and 'e' in x[2] and n['k'] == 'vec'), None)
            if not pick and re.search(r'^(const )?(int|double)\b', t): pick = next((x for x in reversed(c) if x[1] == 'val'), None)
            pick = pick or (c[0] if c else None)
            if pick:
                n['to'] = ids.setdefault(id(pick[2]), len(ids) + 1); pick[2]['i'] = n['to']; n['lb'] = pick[0]
            else: n['to'] = None; n['lb'] = f'もう無い{MARU[freed[p] - 1]}' if p in freed else '作っている途中' if n.get('self') else '投げられた例外' if 'exception' in t else 'もう無い場所'
        def walk(n, t):
            for _, c in n.get('made', {}).get('f', []): walk(c, '')
            if n['k'] in ('ptr', 'ref', 'uptr', 'sptr', 'wptr', 'vec'): link(n, t)
            for _, c in n.get('f', []): walk(c, '')
            for c in n.get('e', []): walk(c, '')
        for fr in st['s']:
            for name, n, t in fr['v']:
                if name == 'this': n['self'] = 1
                walk(n, t)
        for h in st['h']:
            if 'v' in h: walk(h['v'], '')
            for c in h.get('e', []): walk(c, '')
        def clean(n):
            o = {k: n[k] for k in ('k', 'v', 'n', 'c', 'lb', 'to', 'i') if n.get(k) is not None}
            if 'f' in n: o['f'] = [[a, clean(b)] for a, b in n['f']]
            if 'e' in n: o['e'] = [clean(c) for c in n['e']]
            if n.get('lb') == '作っている途中' and 'made' in n and n['made'].get('f'): o['f'] = [[a, clean(b)] for a, b in n['made']['f']]
            return o
        steps.append({'l': st['l'], 'o': st['o'],
            's': [{'f': fname(fr['f']), 'l': fr['l'], 'v': [[name, short(t), clean(n)] for name, n, t in fr['v']]} for fr in st['s']],
            'h': [{'m': MARU[h['no'] - 1], 't': short(h['t']), **({'i': h['i']} if 'i' in h else {}), **({'v': clean(h['v'])} if 'v' in h else {'e': [clean(c) for c in h['e']], 'free': h['free']})} for h in st['h']]})
    # 終わった後の場面。返し忘れの例だけは、残った物をそのまま見せる
    steps.append({'l': 0, 'o': d['end'], 's': [], 'h': steps[-1]['h'] if tid in LEFT else []})
    return steps

# ---- 原稿を読む
def blocks(lines, where, traces):
    out, i = [], 0
    while i < len(lines):
        l = lines[i]
        if l.startswith('```'):
            kind = l[3:].split(); j = i + 1
            while lines[j] != '```': j += 1
            raw = lines[i + 1:j]; i = j + 1
            if kind[0] == 'text': out.append({'k': 'text', 'c': '\n'.join(raw)}); continue
            if kind[0] == 'out': errors.append(f'{where} 出力だけが余っている'); continue
            code, hi, ht, want, mean, notes = split_code(raw); exp = None; kind = kind[1:]
            if i < len(lines) and lines[i] == '```out':
                j = i + 1
                while lines[j] != '```': j += 1
                exp = '\n'.join(lines[i + 1:j]) + '\n'; i = j + 1
            opt = dict(x.split('=', 1) for x in kind if '=' in x)
            if 'file' in opt:
                out.append({'k': 'file', 't': opt['file'], 'c': code, **({'n': notes} if notes else {}), **({'o': exp} if exp else {})})
                if exp:
                    k = len(out)
                    while k and out[k - 1]['k'] == 'file': k -= 1
                    jobs.append((where, kind, [(b['t'], b['c']) for b in out[k:]], None, exp, None, None))
                elif i >= len(lines) or not lines[i].startswith('```cpp file='): errors.append(f'{where} ファイルの例に出力がない')
                continue
            if kind[0] == 'run' and exp is None: errors.append(f'{where} 出力が書かれていない')
            if kind[0] == 'trace':
                codes[opt['id']] = (code, notes)
                out.append({'k': 'trace', 'id': opt['id'], 't': ' '.join(kind).split('title=')[1], 'c': code, 'n': notes})
            else: out.append({'k': kind[0], 'c': code, **({'n': notes} if notes else {}), **({'o': exp} if exp else {}), **({'j': mean} if mean else {}), **({'i': opt['in'].replace(',', '\n').replace('_', ' ') + '\n'} if 'in' in opt else {})})
            jobs.append((where, kind, full(kind, code, hi, ht), want, exp, opt.get('id'), out[-1]))
            continue
        if l.startswith('|'):
            t = []
            while i < len(lines) and lines[i].startswith('|'):
                if not re.match(r'^\|[-:| ]+\|$', lines[i]): t.append([c.strip() for c in re.split(r'(?<!\|)\|(?!\|)', lines[i])[1:-1]])
                i += 1
            if len({len(r) for r in t}) != 1: errors.append(f'{where} 表の列数がそろっていない: {t[0]}')
            out.append({'k': 'table', 'r': t}); continue
        if l.startswith('- '):
            u = []
            while i < len(lines) and lines[i].startswith('- '): u.append(lines[i][2:]); i += 1
            out.append({'k': 'ul', 'r': u}); continue
        if l.startswith('>flow '): out.append({'k': 'flow', 'r': [x.strip() for x in l[6:].split('→')]})
        elif l.strip(): out.append({'k': 'p', 't': l})
        i += 1
    return out

chapters, codes = [], {}
for n, path in enumerate(sorted(glob.glob(f'{HERE}/src/*.md')), 1):
    L = open(path, encoding='utf-8').read().rstrip('\n').split('\n')
    title, group = [x.strip() for x in L[0][2:].split('|')]
    ch = {'id': f'c{n:02d}', 't': title, 'g': group, 'aim': L[1][5:], 's': [], 'terms': [], 'tasks': []}
    parts, fence = [], False   # 見出しごとに分ける（コードの中の # や @ は数えない）
    for l in L[2:]:
        if l.startswith('```'): fence = not fence if l == '```' or not fence else fence
        if not fence and re.match(r'(## |@)', l): parts.append([l])
        else: parts[-1].append(l)
    for p in parts:
        h, b = p[0], p[1:]; w = f'{os.path.basename(path)} {h}'
        if h.startswith('## '): ch['s'].append({'h': h[3:].lstrip('+'), 'b': blocks(b, w, None), **({'x': 1} if h[3] == '+' else {})})
        elif h in ('@why', '@sum'): ch[h[1:]] = blocks(b, w, None)
        elif h == '@lang': ch['lang'] = blocks(b, w, None)
        elif h == '@terms': ch['terms'] = [[x.strip() for x in l.split(';;')] for l in b if l.strip()]
        elif h.startswith('@task'):
            m = re.match(r'@task (\d+) \| (.*)', h); ch['tasks'].append({'id': f"{ch['id']}-{m[1]}", 't': m[2], 'q': blocks(b, w, None)})
        elif h in ('@hint', '@answer', '@trap'): ch['tasks'][-1][h[1:]] = blocks(b, w, None)
        else: errors.append(f'{w} 分からない印')
    chapters.append(ch)

# 本文で短く触れているだけの記述も確かめる（種類、コード、期待する表示、main の外に置く物）
LARGER = 'template <typename T> T larger(T a, T b) { return a > b ? a : b; }'
SHAPE = 'struct E { virtual ~E() = default; virtual int f() const = 0; };'
for kind, body, want, top in [
    ('error', '};\nclass A { public: int x; }\nint y = 0; void g() {', 'expected .;. after class definition', ''),
    ('error', 'std::cout << "a";\n << "b";', 'expected primary-expression', ''),
    ('error', '}\nint add(int a, int b); { return a + b;', 'expected unqualified-id', ''),
    ('run', 'std::vector<int> v; std::cout << v.size() - 1;', '18446744073709551615', ''),
    ('run', 'std::vector<N> v(1); v.reserve(9); std::cout << "/"; std::vector<M> w(1); w.reserve(9);', '写し/移動', 'struct N { N() = default; N(const N&) { std::cout << "写し"; } N(N&&) { std::cout << "移動"; } };\nstruct M { M() = default; M(const M&) { std::cout << "写し"; } M(M&&) noexcept { std::cout << "移動"; } };'),
    ('run', 'std::cout << larger<double>(3, 2.5);', '3', LARGER),
    ('run', 'std::cout << twice(4);', '8', '#include <concepts>\ntemplate <std::integral T> T twice(T n) { return n * 2; }'),
    ('error', 'twice(4.5);', 'constraints not satisfied', '#include <concepts>\ntemplate <std::integral T> T twice(T n) { return n * 2; }'),
    ('run', 'int price = 100; std::cout << static_cast<int>(price * 1.15) << " " << price * 115 / 100;', '114 115', ''),
    ('error', 'C c = 10; (void)c;', 'conversion from .int. to non-scalar', 'struct C { explicit C(int) {} };'),
    ('error', 'std::vector<E> v; v.push_back(E());', 'abstract', SHAPE),
    ('error', 'std::vector<std::unique_ptr<int>> bag; for (auto item : bag) { (void)item; }', 'deleted function', ''),
    ('error', 'lim(-0.5, 0, 1);', 'no matching function', 'template <typename T> T lim(T v, T a, T b) { return v < a ? a : v > b ? b : v; }'),
    ('error', 'const int& r = 1; int x = 2; int& q; (void)r; (void)x;', 'declared as reference but not initialized', ''),
    ('warn', 'std::string s = "ab"; for (std::size_t i = s.size() - 1; i >= 0; --i) { std::cout << s[i]; if (i == 0) break; }', 'always true', ''),
    ('warn', 'U u; (void)u;', 'Wreorder', 'struct U { int a; int b; U() : b(1), a(2) {} };'),
    ('run', 'unsigned int u = 4294967295u; u = u + 1; std::cout << u;', '0', ''),
    ('run', 'std::cout << std::clamp(15, 0, 10);', '10', ''),
    ('ub', 'int* p = nullptr; std::cout << *p;', 'null pointer', ''),
    ('ub', 'int a = 1, b = 0; std::cout << a / b;', 'division by zero', ''),
]:
    src = HEAD + top + '\nint main() {\n' + body + '\n}\n'
    jobs.append(('本文の記述 ' + body[:40], [kind], src, want, want if kind == 'run' else None, None, None))

# 小数から整数への変換: g++ は警告を出さず、Clang は出す。初期化していない変数: 検査では報告されない
p = f'{WORK}/narrow.cpp'; open(p, 'w').write('#include <iostream>\nint main() { int count = 3.7; std::cout << count; }\n')
g, c = sh(['g++', *STD, p, '-o', p + '.x'])[2], sh(['clang++', *STD, '-c', p, '-o', p + '.o'])[2]
if g or 'warning' not in c or sh([p + '.x'])[1] != '3': errors.append('本文の記述: 3.7 から int への変換')
p = f'{WORK}/uninit.cpp'; open(p, 'w').write('#include <iostream>\nint main() { int x; std::cout << x; }\n')
sh(['g++', '-g', '-fsanitize=address,undefined', p, '-o', p + '.x']); r = sh([p + '.x'])
if r[0] or r[2]: errors.append('本文の記述: 初期化していない変数は検査で報告されない')
p = f'{WORK}/null.cpp'; open(p, 'w').write('#include <iostream>\nint main() { int* p = nullptr; std::cout << *p; }\n')
sh(['g++', p, '-o', p + '.x'])
if sh([p + '.x'])[0] != -11: errors.append('本文の記述: nullptr の先を読むと止まる')
p = f'{WORK}/dtor.cpp'; open(p, 'w').write('struct D { ~D() { throw 1; } };\nint main() { try { D d; } catch (int) {} }\n')
sh(['g++', '-std=c++20', p, '-o', p + '.x'])
if sh([p + '.x'])[0] != -6: errors.append('本文の記述: デストラクタから例外が出ると強制終了する')

# 「よく出る表示」の表（1章）と、改行が残る話（3章）
for i, (src, want) in enumerate([
    ('#include <iostream>\nint main() { cout << 1; }\n', 'was not declared in this scope'),
    ('#include <iostream>\nint main() { std::vector<int> v; }\n', "is not a member of .std"),
    ('int main() {\n  if (true) {\n}\n', 'expected .}. at end of input'),
    ('void f(int) {}\nint main() { f(1, 2); }\n', 'too many arguments'),
    ('#include <algorithm>\nint main() { return std::max(1, 2.5); }\n', 'no matching function for call to'),
    ('void hello();\nint main() { hello(); }\n', 'undefined reference to'),
]):
    p = f'{WORK}/msg{i}.cpp'; open(p, 'w').write(src); e = sh(['g++', *STD, p, '-o', p + '.x'])[2]
    if not re.search(want, e): errors.append(f'よく出る表示: {want}\n{e[:300]}')
p = f'{WORK}/ws.cpp'; open(p, 'w').write('#include <iostream>\n#include <string>\nint main() { int a; std::string s; std::cin >> a; std::getline(std::cin, s); std::cout << s.size(); }\n')
sh(['g++', p, '-o', p + '.x'])
if sh([p + '.x'], stdin='20\nabc\n')[1] != '0': errors.append('本文の記述: 残っていた改行だけを読む')

rc, _, e = sh(['g++', '-std=c++20', '-g', '-O0', '-c', f'{HERE}/tools/probe.cpp', '-o', f'{WORK}/probe.o'])
if rc: sys.exit(e)
traces = {}
with cf.ThreadPoolExecutor(max_workers=(os.cpu_count() or 4)) as ex:
    fs = {ex.submit(verify, *j): j for j in jobs}
    for f in cf.as_completed(fs):
        j = fs[f]
        try: r = f.result()
        except Exception as x: errors.append(f'{j[0]} [{j[1][0]}] {type(x).__name__}: {x}'); continue
        if r: traces[j[5]] = tidy(r, j[5], *codes[j[5]])
count = {}
for j in jobs: k = j[1][0].split('=')[0]; count[k] = count.get(k, 0) + 1
print('確かめたコード:', count, '合計', len(jobs)); print('記録:', {k: len(v) for k, v in sorted(traces.items())})
if errors: print(f'\n問題 {len(errors)}件\n' + '\n\n'.join(sorted(errors))); sys.exit(1)
os.makedirs(f'{HERE}/site', exist_ok=True)
rec = lambda items: '[\n' + ',\n'.join(json.dumps(x, ensure_ascii=False, separators=(',', ':')) for x in items) + '\n]\n'
open(f'{HERE}/site/data.json', 'w').write(rec(chapters))
open(f'{HERE}/site/traces.json', 'w').write(rec([{'id': k, 's': v} for k, v in sorted(traces.items())]))
print('問題なし。章', len(chapters), '課題', sum(len(c['tasks']) for c in chapters), '用語', sum(len(c['terms']) for c in chapters))
