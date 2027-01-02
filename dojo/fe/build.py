"""content/*.md（解説と自作の問題）と past/*.md（公式の公開問題）を site/chapters.json と site/questions.json に変換し、形と答えを確かめる。
使い方: python3 build.py            全部を作る
        python3 build.py 2019a      past/2019a.md だけを確かめる（site には書かない）
"""
import glob, json, os, re, struct, subprocess, sys
from difflib import SequenceMatcher

ONLY = sys.argv[1] if len(sys.argv) > 1 else ''

HERE = os.path.dirname(os.path.abspath(__file__))
errors, checks = [], []


def split_reason(line):
    text, _, why = line.partition(' ;; ')
    return text.strip(), why.strip()


def parse(text):
    chapters, questions = [], []
    ch = q = sec = None
    mode, fence = None, False
    for raw in text.split('\n'):
        line = raw.rstrip()
        if line.startswith('```'):
            fence = not fence
        elif not fence:
            if m := re.match(r'# (\d+) \| (.+?) \| (.+)$', line):
                ch = {'id': m[1], 't': m[2], 'g': m[3], 'aim': '', 'secs': [], 'terms': []}
                chapters.append(ch); mode = 'ch'; continue
            if line.startswith('## '):
                sec = {'h': line[3:], 'b': []}
                ch['secs'].append(sec); mode = 'sec'; continue
            if line == '@terms':
                mode = 'terms'; continue
            if m := re.match(r'@q (\d+)$', line):
                q = {'id': f"{ch['id']}-{m[1]}", 'c': ch['id'], 's': 0, 'q': [], 'ch': [], 'x': []}
                questions.append(q); mode = 'q'; continue
            if mode == 'ch' and line.startswith('aim: '):
                ch['aim'] = line[5:]; continue
            if mode == 'terms' and line:
                ch['terms'].append(split_reason(line)); continue
            if mode in ('q', 'x'):
                if m := re.match(r'(sec|unit|cnt|chk|val|out|fill): (.*)$', line):
                    if m[1] == 'sec':
                        q['s'] = int(m[2]) - 1
                    elif m[1] == 'unit':
                        q['unit'] = m[2]
                    else:
                        call, _, want = m[2].rpartition('=> ')
                        if m[1] == 'fill':
                            q.setdefault('call', call.strip())
                        checks.append({'q': q['id'], 'k': m[1], 'call': call.strip(), 'want': want.strip()})
                    continue
                if m := re.match(r'([*-]) (.+)$', line):
                    t, why = split_reason(m[2])
                    q['ch'].append({'t': t, 'w': why, 'ok': m[1] == '*'}); continue
                if line.startswith('= '):
                    q['ans'] = [a.strip() for a in line[2:].split(' | ')]; continue
                if line.startswith('! '):
                    q['x'].append(line[2:]); mode = 'x'; continue
        if mode == 'sec':
            sec['b'].append(line)
        elif mode == 'q':
            q['q'].append(line)
        elif mode == 'x' and line:
            q['x'].append(line)
    return chapters, questions


chapters, questions = [], []
for path in sorted(glob.glob(os.path.join(HERE, 'content', '*.md'))):
    c, q = parse(open(path, encoding='utf-8').read())
    chapters += c; questions += q

for c in chapters:
    for s in c['secs']:
        s['b'] = '\n'.join(s['b']).strip()
    if not (c['aim'] and c['secs'] and c['terms']):
        errors.append(f"{c['id']}: 目標・解説・用語のどれかがない")
chapters.sort(key=lambda c: c['id'])
questions.sort(key=lambda q: q['c'])
nsec = {c['id']: len(c['secs']) for c in chapters}
words = [t[0] for c in chapters for t in c['terms']]
errors += [f'用語「{w}」が2回出てくる' for w in sorted({w for w in words if words.count(w) > 1})]
seen = set()
for q in questions:
    q['q'] = '\n'.join(q['q']).strip(); q['x'] = '\n'.join(q['x'])
    if q['id'] in seen: errors.append(f"{q['id']}: 番号が重複")
    seen.add(q['id'])
    if not 0 <= q['s'] < nsec[q['c']]: errors.append(f"{q['id']}: 解説の番号が範囲外")
    if 'ans' in q:
        if q['ch']: errors.append(f"{q['id']}: 入力式なのに選択肢がある")
        if not q['x']: errors.append(f"{q['id']}: 解説がない")
        del q['ch']
    else:
        good = [x for x in q['ch'] if x['ok']]
        if len(q['ch']) != 4 or len(good) != 1: errors.append(f"{q['id']}: 選択肢の数が正しくない")
        if any(not x['w'] for x in q['ch']): errors.append(f"{q['id']}: 理由のない選択肢がある")
        if len({x['t'] for x in q['ch']}) != len(q['ch']): errors.append(f"{q['id']}: 同じ選択肢がある")
        q['ch'].sort(key=lambda x: not x['ok'])  # 先頭が正解。並べ替えは表示のときに行う
        q['ch'] = [[x['t'], x['w']] for x in q['ch']]


KANA = 'アイウエオカキクケコ'


def png_size(m):
    with open(os.path.join(HERE, 'site', 'fig', m[2] + '.png'), 'rb') as f:
        w, h = struct.unpack('>II', f.read(24)[16:])
    used.add(m[2])
    return f'![{m[1]}]({m[2]} {w}x{h})'


def fill(src, choice, names):
    """プログラムの空欄に選択肢を入れる。改行を含む選択肢は、空欄と同じ字下げにそろえる"""
    for name, v in zip(names, choice.split(' ¦ ')):
        src = re.sub(rf'^( *)(.*?)【{name}】', lambda m: m[1] + m[2] + v.replace('⏎', '\n' + m[1]), src, flags=re.M)
    return src


def parse_past(text, notes):
    out, q, fence = [], None, False
    for line in text.split('\n'):
        if line.startswith('```'): fence = not fence
        if not fence:
            # 年度の後ろの文字：午前問題（M）は春期が h、秋期が a。サンプル問題はセットが s、2022年4月の分が t
            if m := re.match(r'@p (\d{4})([ha](?=M)|[st](?=[AB]))?([ABM])(\d+)$', line):
                q = {'id': line[3:], 'y': m[1] + m[2] if m[2] else int(m[1]), 'k': m[3], 'n': int(m[4]), 'q': [], 'ch': []}
                out.append(q); continue
            if q and (m := re.match(rf'([{KANA}]) (.+)$', line)):
                if m[1] != KANA[len(q['ch'])]: errors.append(f"{q['id']}: 選択肢の順番が違う")
                q['ch'].append([m[2], '']); continue
            if q and (m := re.match(r'(cols|ans): (.+)$', line)):
                if m[1] == 'cols': q['cols'] = m[2].split(' ¦ ')
                else: q['r'] = KANA.index(m[2])
                continue
        if q: q['q'].append(line)
    by = {q['id']: q for q in out}
    n = None
    for line in notes.split('\n'):
        if m := re.match(r'@n (\S+) = (\S+)$', line): by[m[1]]['same'], n = m[2], None  # 前に出た問題と同じ。解説は元の問題から写す
        elif m := re.match(r'@n (\S+) (\d\d)-(\d+)$', line):
            n = by[m[1]]; n['c'], n['s'], n['x'], n['chk'] = m[2], int(m[3]) - 1, [], []
        elif m := re.match(rf'([{KANA}]) ;; (.+)$', line): n['ch'][KANA.index(m[1])][1] = m[2]
        elif m := re.match(r'(run|chk|out|cnt|first|end|bad|loop):(?: (.*))?$', line):
            if m[1] == 'run': n['call'] = m[2] or ''
            else:
                call, _, want = m[2].rpartition(' => ') if m[1] != 'loop' else (m[2], '', ''); n['chk'].append([m[1], call, want])
        elif line.startswith('now: '): n['now'] = line[5:]
        elif line.startswith('! '): n['x'].append(line[2:])
        elif line and n: n['x'].append(line)
    for q in out:
        if len(q['ch']) < 4 or 'r' not in q: errors.append(f"{q['id']}: 選択肢か正解が足りない"); continue
        if 'same' not in q and 'x' not in q: errors.append(f"{q['id']}: 解説がない"); continue
        q['q'] = re.sub(r'!\[(.*?)\]\((\S+)\)', png_size, '\n'.join(q['q']).strip())
        for c in q['ch']: c[0] = re.sub(r'!\[(.*?)\]\((\S+)\)', png_size, c[0])
        if 'same' in q: continue
        q['x'] = '\n'.join(q['x'])
        if not q['x'] or not q['ch'][q['r']][1]: errors.append(f"{q['id']}: 正解の理由か解説がない")
        if q['k'] != 'B' and (no := [KANA[i] for i, c in enumerate(q['ch']) if not c[1]]): blank.append(q['id'] + ' ' + ''.join(no))
        if not -1 <= q['s'] < nsec[q['c']]: errors.append(f"{q['id']}: 解説の番号が範囲外")  # -1 は、章はあるが当てはまる解説がない問題
        for t in [q['q'], q['x'], q.get('now', '')] + [x for c in q['ch'] for x in c]:
            if bad := re.search(r'\{(?!(?:ov|un|da|sq|sp|sb|fr):)[a-z]{2}:|\{(?:ov|un|da|sq|sp|sb|fr):[^{}]*$', t): errors.append(f"{q['id']}: 数式の書き方が違う {bad[0]}")
        if 'call' in q:
            src = re.search(r'```pseudo\n(.*?)\n```', q['q'], re.S)[1]
            names = list(dict.fromkeys(re.findall(r'【(.*?)】', src)))
            codes = [fill(src, c[0], names) for c in q['ch']] if names else [src]
            q['run'] = {'src': codes[q['r'] if names else 0], 'call': q.pop('call')}
            past_checks.append({'id': q['id'], 'r': q['r'] if names else 0, 'codes': codes, 'call': q['run']['call'], 'chk': q['chk']})
        elif q['chk']: errors.append(f"{q['id']}: 検算があるのに run がない")
        del q['chk']
    return out


past, past_checks, used, blank = [], [], set(), []
newest = lambda p: (os.path.basename(p)[:4], os.path.basename(p)[4] not in 'ht')
for path in sorted(glob.glob(os.path.join(HERE, 'past', f'{ONLY or "20"}*.md')), key=newest, reverse=True):
    notes = os.path.join(HERE, 'past', 'notes-' + os.path.basename(path))
    past += parse_past(open(path, encoding='utf-8').read(), open(notes, encoding='utf-8').read())
if not ONLY:
    by = {q['id']: q for q in past}
    for q in (q for q in past if 'same' in q):
        o = by[q['same']]; words = lambda x: [c[0] for c in x['ch']]
        near = min(SequenceMatcher(None, *p).ratio() for p in zip(words(o), words(q)))
        if near < .5 or len(o['ch']) != len(q['ch']) or o['r'] != q['r']: errors.append(f"{q['id']}: {o['id']} と選択肢か正解が違う")
        q |= {k: o[k] for k in ('c', 's', 'x', 'now') if k in o}
        for a, c in zip(q['ch'], o['ch']): a[1] = c[1]
for f in os.listdir(os.path.join(HERE, 'site', 'fig')):
    if f[:-4] not in used and f.startswith(ONLY): errors.append(f'{f}: 使われていない図')
if blank: print('理由のない選択肢:', '、'.join(blank))


def check_tables(where, text, need_head):
    """続いた表の行には、見出しの区切りが2行目に1つだけあること"""
    for t in re.findall(r'(?:^\|.*(?:\n|$))+', re.sub(r'```.*?```', '', text, flags=re.S), re.M):
        at = [i for i, l in enumerate(t.splitlines()) if re.fullmatch(r'\|[\s:|-]+\|?', l)]
        if at != [1] and (at or need_head): errors.append(f'{where}: 表の形が崩れている {t.splitlines()[0]}')


for c in chapters:
    for s in c['secs']: check_tables(f"{c['id']} {s['h']}", s['b'], True)
for q in past + questions: check_tables(q['id'], q['q'], False); check_tables(q['id'], q.get('x', ''), False)


if ONLY:
    for e in errors: print('NG', e)
    print(f'{ONLY}: {len(past)}問、直す所 {len(errors)}件')
    sys.exit(bool(errors))


def check_sum(where, text):
    """例の中の「数の式＝答え」を計算して確かめる。答えに「約」が付くときは、書いてあるけたまで合えばよい"""
    for left, near, want, pct in re.findall(r'((?<![\d.])[\d.,()＋−×÷]*[＋−×÷][\d.,()＋−×÷]*)＝(約?)([\d.,]*\d)(％?)', text):
        got = eval(left.replace(',', '').translate(str.maketrans('＋−×÷', '+-*/')), {'__builtins__': {}}) * (100 if pct else 1)
        want = want.replace(',', '')
        gap = .5 / 10 ** len(want.partition('.')[2]) if near else 1e-9 * max(1, abs(got))
        if abs(got - float(want)) > gap: errors.append(f'{where}: {left}＝{want} は {got}')
        else: sums_ok.append(where)


# 式の一覧：章-節 | 名前 | 式 | 例。「# 」は区切りの見出し
sums, sums_ok = [], []
for line in open(os.path.join(HERE, 'content', 'sums.txt'), encoding='utf-8').read().splitlines():
    if line.startswith('# '): sums.append({'g': line[2:], 'list': []}); continue
    at, name, form, ex = line.split(' | ')
    ch, k = at.split('-')
    if not 1 <= int(k) <= nsec[ch]: errors.append(f'式の一覧 {name}: 解説の番号が範囲外')
    check_sum(name, ex)
    sums[-1]['list'].append([at, name, form, ex])


def dump(name, rows):
    with open(os.path.join(HERE, 'site', name), 'w', encoding='utf-8') as f:
        f.write('[\n' + ',\n'.join(json.dumps(r, ensure_ascii=False, separators=(',', ':')) for r in rows) + '\n]\n')


dump('chapters.json', chapters)
dump('questions.json', past + questions)
dump('sums.json', sums)
with open(os.path.join(HERE, 'check', 'checks.json'), 'w', encoding='utf-8') as f:
    json.dump(checks, f, ensure_ascii=False, indent=0)
with open(os.path.join(HERE, 'check', 'past_checks.json'), 'w', encoding='utf-8') as f:
    json.dump(past_checks, f, ensure_ascii=False, indent=0)
print(f'{len(chapters)}章 公式{len(past)}問（午前{sum(q["k"] == "M" for q in past)}問） 自作{len(questions)}問 用語{sum(len(c["terms"]) for c in chapters)}語 検算{len(checks)}件 式{sum(len(g["list"]) for g in sums)}（例の計算{len(sums_ok)}件）')
code = 0
for js in ('run_checks.js', 'run_past.js'):
    r = subprocess.run(['node', os.path.join(HERE, 'check', js)], capture_output=True, text=True)
    print(r.stdout + r.stderr, end=''); code |= r.returncode
for e in errors: print('NG', e)
sys.exit(bool(errors) or code)
