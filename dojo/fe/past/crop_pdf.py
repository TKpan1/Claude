"""figs-2022.txt に書いた範囲を、IPA のサンプル問題の PDF から切り出して site/fig に置く。
使い方: python3 -I crop_pdf.py <科目Aの PDF> <科目Bの PDF> <2022年4月の科目Bの PDF>"""
import io, os, subprocess, sys
import numpy as np
from PIL import Image

here = os.path.dirname(os.path.abspath(__file__)); pdf = dict(zip('abt', sys.argv[1:]))
for line in open(f'{here}/figs-2022.txt', encoding='utf-8'):
    if line.startswith('#'): continue
    name, book, page, *box = line.split(); x0, y0, x1, y1 = map(int, box)
    raw = subprocess.run(['pdftoppm', '-r', '180', '-f', page, '-l', page, '-gray', '-png', pdf[book]], capture_output=True, check=True).stdout
    a = np.asarray(Image.open(io.BytesIO(raw)).convert('L'))[y0:y1, x0:x1]
    ys, xs = np.where(a < 170)
    edge = xs.min() == 0 or ys.min() == 0 or xs.max() == x1 - x0 - 1 or ys.max() == y1 - y0 - 1
    a = np.pad(a[ys.min():ys.max() + 1, xs.min():xs.max() + 1], 8, constant_values=255)
    Image.fromarray(a).quantize(8).save(f'{here}/../site/fig/{name}.png', optimize=True)
    print(name, f'{a.shape[1]}x{a.shape[0]}', '範囲の端まで線がある' if edge else '')
