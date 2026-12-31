"""content/*.md を site/chapters.json と site/questions.json に変換し、形と答えを確かめる。
使い方: python3 build.py
"""
import glob, json, os, re, subprocess, sys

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
                if m := re.match(r'(sec|unit|cnt|chk|out|fill): (.*)$', line):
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


def dump(name, rows):
    with open(os.path.join(HERE, 'site', name), 'w', encoding='utf-8') as f:
        f.write('[\n' + ',\n'.join(json.dumps(r, ensure_ascii=False, separators=(',', ':')) for r in rows) + '\n]\n')


dump('chapters.json', chapters)
dump('questions.json', questions)
with open(os.path.join(HERE, 'check', 'checks.json'), 'w', encoding='utf-8') as f:
    json.dump(checks, f, ensure_ascii=False, indent=0)
print(f'{len(chapters)}章 {len(questions)}問 用語{sum(len(c["terms"]) for c in chapters)}語 検算{len(checks)}件')
r = subprocess.run(['node', os.path.join(HERE, 'check', 'run_checks.js')], capture_output=True, text=True)
print(r.stdout + r.stderr, end='')
for e in errors: print('NG', e)
sys.exit(bool(errors) or r.returncode)
