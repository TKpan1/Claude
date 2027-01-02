"""past/<年>.md の問題文が、IPA の PDF と同じ文字の並びかを確かめる。
使い方: python3 -I compare.py <PDF を pdftotext -layout で文字にしたファイルのフォルダー> [2022s など、見たい年だけ]
図の中の文字だけの差は「図」の行に出る。それ以外の差があれば直す。"""
import re, sys, os, unicodedata
from difflib import SequenceMatcher
NUM = str.maketrans('０１２３４５６７８９', '0123456789')
flat = lambda s: re.sub(r'\s', '', unicodedata.normalize('NFKC', s))
here = os.path.dirname(os.path.abspath(__file__)); bad = 0
BOOK = {y: (f'{y}{r}_fe_kamoku_%s', 'ab') for y, r in (('2026', 'r08'), ('2025', 'r07'), ('2024', 'r06'), ('2023', 'r05'))}
BOOK |= {'2022s': ('fe_kamoku_%s_set_sample', 'ab'), '2022t': ('fe_kamoku_%s_sample', 'b')}
for y in sys.argv[2:] or BOOK:
    name, parts = BOOK[y]
    mine = {b.split('\n')[0]: b for b in re.split(r'(?m)^@p ', open(f'{here}/{y}.md', encoding='utf-8').read())[1:]}
    for k in parts:
        t = open(f'{sys.argv[1]}/{name % k}{"_qs" if y == "2022s" else ""}.txt', encoding='utf-8').read().replace('\f', '\n')
        ans = dict(re.findall(r'問 *(\d+) +([ア-コ])', open(f'{sys.argv[1]}/{name % k}_ans.txt', encoding='utf-8').read()))
        t = t[[m for m in re.finditer(r'^ *問 *[１1]\b[ 　]*\S*', t, re.M) if '～' not in m[0]][0].start():]
        t = re.split(r'\n *試験問題に記載されている会社名', re.sub(r'\n *－ \d+ － *(?=\n)|〔 *メ *モ *用 *紙 *〕|〔プログラム〕|(?m:^ *(ぜい|たい|解答群|(a に関する)?解答群) *$)', '\n', t))[0]
        qs = []
        for l in t.split('\n'):
            m = re.match(r'^ *問 *([０-９0-9]+)[ 　]+(.*)$', l)
            if m and int(m[1].translate(NUM)) == len(qs) + 1: qs.append(m[2])
            elif qs: qs[-1] += '\n' + l
        for n, pdf in enumerate(qs, 1):
            q = f'{y}{k.upper()}{n}'; b = mine[q].split('\n', 1)[1].split('\n<!--')[0]
            if re.search(r'(?m)^ans: (.)', b)[1] != ans[str(n)]: print(q, '正解が解答例と違う'); bad += 1
            b = re.sub(r'(?m)^(ans|cols): .*$|^```\w*$|^:::$|^\|[-|]+\|$|!\[.*?\]\(.*?\)|\*\*(?=設問)|(?<=設問)\*\*|~|¦|⏎|`|【.*?】', '', b).replace('|', ' ')
            a, c = flat(pdf), flat(b)
            # 並びが違っても文字の過不足がなければよいので、行単位の入替えは文字の数で見る
            d = [(a[i1:i2], c[j1:j2]) for o, i1, i2, j1, j2 in SequenceMatcher(None, a, c, autojunk=False).get_opcodes() if o != 'equal']
            if d: print(q, '図' if '![' in mine[q] else '差', d)
print('正解の不一致', bad)
