"""past/<回>.md の午前の問題文を、IPA の冊子の画像から機械で読み取った文字と比べ、正解も解答例と比べる。
使い方: python3 -I compare_am.py 2019a <読み取った文字のフォルダー（p-000.txt から並ぶ）> <解答例の文字ファイル> [問の番号…]
機械の読み違いも出るので、出た所は冊子の画像で確かめる。"""
import glob, os, re, sys, unicodedata
from difflib import SequenceMatcher
here = os.path.dirname(os.path.abspath(__file__)); exam, ocr, key, only = sys.argv[1], sys.argv[2], sys.argv[3], [int(x) for x in sys.argv[4:]]
SAME = str.maketrans({'ー': '-', '一': '-', '―': '-', '−': '-', '‐': '-', '─': '-', 'カ': '力', 'ロ': '口', 'ニ': '二', 'エ': '工', 'ハ': '八', 'へ': 'ヘ', 'べ': 'ベ', 'ぺ': 'ペ', 'O': '0', 'o': '0', 'l': '1', 'I': '1', '|': '1', '.': '・', ',': '、', '。': '・', '〔': '(', '〕': ')', '「': '', '」': '', '“': '', '”': '', '"': '', "'": '', 'ッ': 'ツ', 'ャ': 'ヤ', 'ュ': 'ユ', 'ョ': 'ヨ', 'ァ': 'ア', 'ィ': 'イ', 'ゥ': 'ウ', 'ェ': '工', 'ォ': 'オ', 'っ': 'つ', 'ゃ': 'や', 'ゅ': 'ゆ', 'ょ': 'よ'})
flat = lambda s: re.sub(r'\s', '', unicodedata.normalize('NFKC', s)).translate(SAME)
ans = {int(n): a for n, a in re.findall(r'問 *(\d+) +([ア-エ])', open(key, encoding='utf-8').read())}
text = ''.join(open(f, encoding='utf-8').read() for f in sorted(glob.glob(f'{ocr}/p-*.txt'))); T = flat(text)
qs = [(int(b.split('\n')[0]), b.split('\n', 1)[1]) for b in re.split(rf'(?m)^@p {exam}M', open(f'{here}/{exam}.md', encoding='utf-8').read())[1:]]
bad = 0
if len(ans) != 80: print('解答例が80問分ない', len(ans))
for n, b in qs:
    if only and n not in only: continue
    m = re.search(r'(?m)^ans: (.)', b)
    if not m or m[1] != ans[n]: print(f'問{n}: 正解が解答例（{ans[n]}）と違う'); bad += 1
    pic = '![' in b
    b = re.sub(r'(?m)^(ans|cols): .*$|^```\w*$|^:::$|^\|[-|: ]+\|$|!\[.*?\]\(.*?\)|^<!--.*$', '', b)
    b = re.sub(r'\{(?:ov|un|da|sq|sp|sb|fr):|\}|//|~|¦|⏎|`|\*\*|【|】', '', b).replace('|', ' ')
    out = []
    # 段落ごとに、読み取った文字の中でいちばん近い所を探して違いを見る
    for line in (l for l in b.split('\n') if len(flat(l)) > 7):
        a = flat(line); hit = SequenceMatcher(None, a, T, autojunk=False).find_longest_match()
        lo = max(0, hit.b - hit.a - 12); t = T[lo:hit.b + len(a) - hit.a + 14 + len(a) // 12]
        ops = SequenceMatcher(None, a, t, autojunk=False).get_opcodes()
        while ops and ops[0][0] == 'insert': ops.pop(0)
        while ops and ops[-1][0] == 'insert': ops.pop()
        d = [(a[i1:i2], t[j1:j2] if i2 < len(a) else t[j1:j1 + i2 - i1]) for o, i1, i2, j1, j2 in ops if o != 'equal']
        d = [x for x in d if re.search(r'[^-・、()=:;*]', x[0] + x[1])]
        if d: out.append(('  ' + line[:26] + '…', d, 1 - sum(max(map(len, x)) for x in d) / len(a)))
    if out:
        print(f'問{n}' + ('（図あり）' if pic else ''))
        for l, d, r in out: print(l, f'{r:.0%}', '' if r > .55 else '読み取りが合わない。画像で確かめる', ' '.join(f'[{x}|{y}]' for x, y in d) if r > .55 else '')
print('正解の不一致', bad, '／ 書いた問題', len(qs))
