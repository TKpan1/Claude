"""gdb の中で動き、main を1行ずつ進めて、変数・ヒープ・出力の様子を JSON に書き出す。
環境変数: TR_SRC=ソースのパス  TR_OUT=出力を書くファイル  TR_JSON=記録の保存先"""
import gdb, json, os, re
SRC, OUT, DST = os.environ['TR_SRC'], os.environ['TR_OUT'], os.environ['TR_JSON']
LINES = open(SRC, encoding='utf-8').read().split('\n')
MAX = 140
for c in ['set pagination off', 'set confirm off', 'set width 0', 'set print address off', 'set print static-members off',
          'set disable-randomization on', 'skip -gfi /usr/include/c++/*/*', 'skip -gfi /usr/include/c++/*/*/*',
          'skip -gfi /usr/include/*/c++/*/*/*', 'skip file probe.cpp', 'set print elements 60']:
    gdb.execute(c, to_string=True)
PTR, REF, RREF, STRUCT, ARR = gdb.TYPE_CODE_PTR, gdb.TYPE_CODE_REF, gdb.TYPE_CODE_RVALUE_REF, gdb.TYPE_CODE_STRUCT, gdb.TYPE_CODE_ARRAY
heap_type = {}   # 番地 -> 型（一度分かったら覚えておく）
heap_count = {}  # 番地 -> 要素数（vector の置き場所）
heap_no = {}     # 番地 -> 表示用の番号
alias = {}       # 番地 -> 確保した場所の先頭（shared_ptr は管理情報と一緒に確保するため、ずれる）
shared = {}      # shared_ptr で持つ物の番地 -> 確保した場所の先頭。どの変数からもたどれなくなっても、持ち主がいる間は残っている

def live():
    n = int(gdb.parse_and_eval('dojo_live_n'))
    a = gdb.parse_and_eval('dojo_live_addr'); s = gdb.parse_and_eval('dojo_live_size')
    return {int(a[i]): int(s[i]) for i in range(n)}

def tname(t):
    s = str(t)
    s = re.sub(r'std::__cxx11::', 'std::', s)
    s = s.replace('std::basic_string<char, std::char_traits<char>, std::allocator<char> >', 'std::string')
    for _ in range(3):
        s = re.sub(r', std::allocator<[^<>]*(?:<[^<>]*>)?[^<>]*> ?>', '>', s)
        s = re.sub(r', std::default_delete<[^<>]*> ?>', '>', s)
    return s.replace(' >', '>').strip()

def text(v):
    return re.sub(r"^\d+ (?=')", '', v.format_string(max_elements=60))

def dyn(p, t):
    try: return gdb.Value(p).cast(t.pointer()).dereference().dynamic_type
    except Exception: return t

def show(v, alive):
    """値を {k:種類, a:番地, ...} にする"""
    t = v.type.strip_typedefs(); addr = int(v.address) if v.address is not None else 0
    n = tname(t.unqualified()); o = {'a': addr}; code = t.code
    if code in (REF, RREF):
        r = v.referenced_value()
        return {**o, 'k': 'ref', 'p': int(r.address)}
    if code == PTR:
        p = int(v); tt = t.target().strip_typedefs()
        if tt.code == gdb.TYPE_CODE_FUNC: return {**o, 'k': 'val', 'v': '関数の場所'}
        if str(tt.unqualified()) == 'char' and p: return {**o, 'k': 'val', 'v': text(v)}
        if p in alive and p not in heap_type: heap_type[p] = dyn(p, tt.unqualified())
        return {**o, 'k': 'ptr', 'p': p}
    if n == 'std::string': return {**o, 'k': 'val', 'v': v.format_string()}
    if n.startswith('std::unique_ptr<'):
        q = int(gdb.Value(addr).cast(gdb.lookup_type('unsigned long').pointer()).dereference())
        if q in alive and q not in heap_type: heap_type[q] = dyn(q, t.template_argument(0).strip_typedefs())
        return {**o, 'k': 'uptr', 'p': q}
    if n.startswith('std::shared_ptr<') or n.startswith('std::weak_ptr<'):
        q = int(v['_M_ptr']); cnt = v['_M_refcount']['_M_pi']; use = int(cnt['_M_use_count']) if int(cnt) else 0
        base = next((a for a, s in alive.items() if a <= q < a + s), None)
        if base is not None and use:
            heap_type.setdefault(q, dyn(q, t.template_argument(0).strip_typedefs())); alias[q] = shared[q] = base
        return {**o, 'k': 'sptr' if 'shared' in n[:12] else 'wptr', 'p': q, 'n': use}
    if n.startswith('std::vector<'):
        im = v['_M_impl']; s, f, e = int(im['_M_start']), int(im['_M_finish']), int(im['_M_end_of_storage'])
        et = t.template_argument(0).strip_typedefs(); z = et.sizeof
        if s: heap_type[s] = et; heap_count[s] = (f - s) // z
        return {**o, 'k': 'vec', 'p': s, 'n': (f - s) // z, 'c': (e - s) // z}
    if n.startswith('std::'): return {**o, 'k': 'val', 'v': text(v)}
    if code == ARR:
        lo, hi = t.range()
        return {**o, 'k': 'arr', 'e': [show(v[i], alive) for i in range(lo, min(hi, lo + 11) + 1)]}
    if code == STRUCT:
        fs = []
        for f in t.fields():
            if not hasattr(f, 'bitpos') or f.artificial or (f.name or '').startswith('_vptr'): continue
            b = show(v[f], alive)
            if f.is_base_class: fs += b.get('f', [])
            else: fs.append([re.sub(r'^__', '', f.name or ''), b])
        return {**o, 'k': 'obj', 't': 'ラムダ' if 'lambda' in n else n, 'f': fs}
    return {**o, 'k': 'val', 'v': text(v)}

def iter_frames(f):
    while f:
        yield f
        f = f.older()

def ours(f):
    s = f.find_sal()
    return bool(s.symtab and os.path.realpath(s.symtab.fullname()) == os.path.realpath(SRC))

done = {}  # フレーム -> 実行し終えた行
def key(f): return (str(f.read_register('rbp')), f.name())

def frame_vars(f, cur, top, alive):
    vs = []; names = set(); fin = done.get(key(f), set())
    try: b = f.block()
    except RuntimeError: return vs
    while b and not b.is_global and not b.is_static:
        row = []
        for s in b:
            if not (s.is_variable or s.is_argument) or s.name in names or s.name.startswith('__'): continue
            if s.name == 'this':
                names.add('this'); me = {'k': 'ptr', 'a': 0, 'p': int(s.value(f))}
                # 初期化リストが済んだら、作っている途中の中身も見せる
                if fin: me['made'] = show(s.value(f).dereference(), alive)
                q = me['p']; base = next((a for a, z in alive.items() if a <= q < a + z), None)
                if base is not None and (q in heap_type or fin and base not in heap_type):
                    heap_type.setdefault(q, s.value(f).dereference().dynamic_type)
                    if q != base: alias[q] = base
                row.append(['this', me, tname(s.type)]); continue
            if not s.is_argument:
                loop = LINES[s.line - 1].strip().startswith('for') and s.line in fin
                if cur < s.line or cur == s.line and not loop: continue
                if s.line not in fin: continue
            names.add(s.name)
            row.append([s.name, show(s.value(f), alive), tname(s.type)])
        vs = row + vs
        if b.function: break
        b = b.superblock
    return vs

def snap():
    alias.clear()
    alive = live(); frames = []; top = True
    for q, base in shared.items():
        # 管理情報の2つ目（8バイト目から）が、持ち主の人数
        if base in alive and int(gdb.Value(base + 8).cast(gdb.lookup_type('int').pointer()).dereference()) > 0: alias[q] = base
    for f in iter_frames(gdb.selected_frame()):
        if ours(f):
            ln = f.find_sal().line
            frames.append({'f': f.function().print_name if f.function() else f.name(), 'l': ln, 'v': frame_vars(f, ln, top, alive)})
        top = False
        if f.name() == 'main': break
    frames.reverse()
    heap = []; seen = set(); again = True
    while again:
        again = False
        for a in list(heap_type):
            base = alias.get(a, a)
            if a in seen or base not in alive: continue
            seen.add(a); again = True
            t = heap_type[a]; heap_no.setdefault(a, len(heap_no) + 1); room = alive[base] // max(1, t.sizeof)
            at = lambda i: show(gdb.Value(a + i * t.sizeof).cast(t.pointer()).dereference(), alive)
            h = {'a': a, 'no': heap_no[a], 't': tname(t)}
            if a in heap_count:
                n = min(heap_count[a], room); h['e'] = [at(i) for i in range(n)]; h['free'] = room - n
            elif base == a and room > 1 and t.code != STRUCT: h['e'] = [at(i) for i in range(room)]; h['free'] = 0
            else: h['v'] = at(0)
            heap.append(h)
    heap.sort(key=lambda h: h['no'])
    return {'s': frames, 'h': heap, 'o': open(OUT, encoding='utf-8', errors='replace').read()}

steps = []
# ライブラリの中から本文の関数が呼ばれたときも止まれるようにする（make_unique からのコンストラクタなど）
if os.environ.get('TR_INTO', '1') == '1': gdb.execute('rbreak ' + os.path.basename(SRC) + ':.', to_string=True)
gdb.execute('break main', to_string=True)
# 例外は関数を飛び越えるので、受け取る側の行にも止まる場所を置く
for i, l in enumerate(LINES, 1):
    if 'catch (' in l:
        for n in (i, i + 1): gdb.execute(f'break {os.path.basename(SRC)}:{n}', to_string=True)
gdb.execute(f'run > {OUT} 2>&1', to_string=True)
ended = False
for _ in range(4000):
    try: f = gdb.selected_frame()
    except gdb.error: ended = True; break
    if not ours(f):
        # ライブラリの中に入ったら、本文のコードに戻るまで進める
        if not any(ours(g) for g in iter_frames(f)): gdb.execute('continue', to_string=True); ended = True; break
        gdb.execute('finish', to_string=True); continue
    depth = sum(1 for _ in iter_frames(f))
    st = snap(); st['l'] = f.find_sal().line
    if not steps or any(st[k] != steps[-1][k] for k in 'shol'): steps.append(st)
    if len(steps) > MAX: raise SystemExit('長すぎます')
    for g in iter_frames(f):
        if ours(g): done.setdefault(key(g), set()).add(g.find_sal().line)
        if g.name() == 'main': break
    gdb.execute('step', to_string=True)
    try:
        nf = gdb.selected_frame()
        # 関数に新しく入ったときは、同じ場所を使った前回の呼出しの記録を消す
        if ours(nf) and sum(1 for _ in iter_frames(nf)) > depth: done.pop(key(nf), None)
    except gdb.error: pass
json.dump({'steps': steps, 'end': open(OUT, encoding='utf-8', errors='replace').read(), 'ended': ended}, open(DST, 'w'), ensure_ascii=False)
