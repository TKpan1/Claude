"""past/figs-<回>.txt に書いた範囲を、IPA の冊子の画像から切り出して site/fig に置く（午前問題用）。
使い方: python3 -I crop.py 2019a <ページ画像のフォルダー（p-000.jpg から並ぶ）> [図の名前…]
figs の1行: 名前 ページ 左 上 右 下 [消す所の 左,上,右,下 …]   座標は 1432×2026 のページ画像の画素"""
import os, sys
import numpy as np
from PIL import Image
from scipy import ndimage

here = os.path.dirname(os.path.abspath(__file__)); exam, pages, only = sys.argv[1], sys.argv[2], sys.argv[3:]
for line in open(f'{here}/figs-{exam}.txt', encoding='utf-8'):
    w = line.split()
    if not w or w[0].startswith('#') or (only and w[0] not in only): continue
    a = np.asarray(Image.open(f'{pages}/p-{int(w[1]):03}.jpg').convert('L')).astype(float).copy()
    x0, y0, x1, y1 = map(int, w[2:6])
    for e in w[6:]:
        l, t, r, b = map(int, e.split(',')); a[t:b, l:r] = 255
    a = np.clip((a[y0:y1, x0:x1] - 70) * 255 / 130, 0, 255)  # 紙の薄い灰色を白に、線を黒に寄せる
    # スキャンの小さなごみを消す。近くにほかの線や点がある点（点線、コロンなど）と、3つ以上並ぶ点（⋮ など）は残す
    ink = a < 170; lab, n = ndimage.label(ndimage.binary_dilation(ink, structure=np.ones((3, 3)), iterations=7))
    dots, m = ndimage.label(ink, structure=np.ones((3, 3)))
    group = np.bincount([lab[dots == j][0] for j in range(1, m + 1)], minlength=n + 1)  # まとまりごとの点の数
    for i, k in enumerate(ndimage.sum_labels(ink, lab, range(1, n + 1)) if n else []):
        if k <= 14 and group[i + 1] < 3: a[lab == i + 1] = 255
    ys, xs = np.where(a < 170)
    if not len(ys): print('空の図', w[0]); continue
    a = np.pad(a[ys.min():ys.max() + 1, xs.min():xs.max() + 1], 8, constant_values=255)
    out = f'{here}/../site/fig/{w[0]}.png'; Image.fromarray(a.astype('uint8')).quantize(8).save(out, optimize=True)
    edge = [k for k, hit in (('左', xs.min() == 0), ('上', ys.min() == 0), ('右', xs.max() == x1 - x0 - 1), ('下', ys.max() == y1 - y0 - 1)) if hit]
    print(w[0], f'{a.shape[1]}x{a.shape[0]}', f'{os.path.getsize(out) // 1024}KB', ('範囲の端まで線がある: ' + ''.join(edge)) if edge else '')
