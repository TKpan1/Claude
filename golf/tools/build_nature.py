"""木と芝の素材を作る。写真テクスチャは ez-tree（MIT, Daniel Greenheck）のものを加工して使う。

  python3 -I tools/build_nature.py <ez-tree の package/src フォルダ> <bake_sky の出力フォルダ> <golf フォルダ>
"""
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
E, B, OUT = sys.argv[1:4]
rng = np.random.default_rng(7)


def bleed(im, n=24):  # 透明部分へ色をにじませ、縮小時の黒ふちを防ぐ
    a = np.asarray(im).astype(float)
    rgb, al = a[..., :3], (a[..., 3] > 40).astype(float)
    w, c = al.copy(), rgb * al[..., None]
    for r in (2, 4, 8, 16, 32):
        W = np.asarray(Image.fromarray((w * 255).astype('u1')).filter(ImageFilter.BoxBlur(r))).astype(float) / 255
        C = np.stack([np.asarray(Image.fromarray(np.clip(c[..., k], 0, 255).astype('u1')).filter(ImageFilter.BoxBlur(r))).astype(float) for k in range(3)], -1)
        m = (w < 0.5) & (W > 0.004)
        c[m] = C[m] / W[m][:, None]
        w[m] = 1
    out = np.dstack([np.clip(c, 0, 255), a[..., 3]])
    return Image.fromarray(out.astype('u1'), 'RGBA')


def tone(im, gain=1.0):  # 葉の色味を抜いて明るさだけにし、木ごとの色を掛けられるようにする
    a = np.asarray(im).astype(float) / 255
    l = a[..., :3] @ [0.3, 0.59, 0.11]
    on = a[..., 3] > 0.5
    l = np.clip(0.74 + (l - l[on].mean()) / (l[on].std() + 1e-6) * 0.17 * gain, 0.12, 1)
    hue = a[..., :3] / (a[..., :3].mean(-1, keepdims=True) + 1e-3)
    hue = hue / hue[on].mean(0)
    rgb = np.clip(l[..., None] * (0.7 + 0.3 * hue), 0, 1)
    return Image.fromarray((np.dstack([rgb, a[..., 3]]) * 255).astype('u1'), 'RGBA')


L = f'{E}/lib/assets/leaves/'
atlas = Image.new('RGBA', (1024, 1024))
S = 512
for i, n in enumerate(('oak', 'ash', 'pine')):
    im = Image.open(L + n + '_color.png').convert('RGBA')
    bb = im.getbbox()
    im = im.crop(bb)
    im = im.resize((S - 8, S - 8), Image.LANCZOS)
    c = Image.new('RGBA', (S, S))
    c.paste(tone(im), (4, 4))
    atlas.paste(bleed(c), (i % 2 * S, i // 2 * S))
# 桜。枝に沿って五弁の花を群らせる
Z = 4
c = Image.new('RGBA', (S * Z // 2, S * Z // 2))
d = ImageDraw.Draw(c)
W = c.size[0]
tw = []


def twig(x, y, a, l, w):
    for k in range(int(l / 6)):
        x2, y2 = x + np.cos(a) * 6, y + np.sin(a) * 6
        d.line((x, y, x2, y2), fill=(92, 70, 62, 255), width=max(2, int(w)))
        x, y, a, w = x2, y2, a + rng.normal(0, 0.06), w * 0.995
        tw.append((x, y))
        if rng.random() < 0.035 and w > 3:
            twig(x, y, a + rng.choice([-1, 1]) * rng.uniform(0.4, 0.9), l * rng.uniform(0.35, 0.6), w * 0.6)


twig(W / 2, W - 6, -np.pi / 2, W * 0.86, 13)
for _ in range(3):
    twig(W / 2, W * rng.uniform(0.45, 0.8), -np.pi / 2 + rng.choice([-1, 1]) * rng.uniform(0.6, 1.0), W * 0.5, 8)
cl = [tw[i] for i in rng.integers(len(tw) // 12, len(tw), 150)]
fl = []
for x, y in cl:
    for _ in range(rng.integers(3, 8)):
        fl.append((x + rng.normal(0, 24), y + rng.normal(0, 24), rng.uniform(15, 23)))
for x, y, r in fl:
    v = rng.uniform(0.74, 1)
    ph, sq = rng.uniform(0, 6.3), rng.uniform(0.6, 1)
    for k in range(5):
        a = ph + k * 2 * np.pi / 5
        px, py = x + np.cos(a) * r * 0.55, y + np.sin(a) * r * 0.55 * sq
        q = r * 0.46
        s = v * rng.uniform(0.92, 1)
        d.ellipse((px - q, py - q * sq, px + q, py + q * sq), fill=(int(255 * s), int(250 * s), int(252 * s), 255))
    d.ellipse((x - r * 0.17, y - r * 0.17, x + r * 0.17, y + r * 0.17), fill=(int(225 * v), int(120 * v), int(140 * v), 255))
atlas.paste(bleed(c.resize((S, S), Image.LANCZOS)), (S, S))
atlas.save(f'{OUT}/img/leaf.webp', quality=82, method=6)

bark = Image.new('RGB', (1024, 512))
for i, n in enumerate(('willow', 'pine')):
    bark.paste(Image.open(f'{E}/lib/assets/bark/{n}_color_1k.jpg').convert('RGB').resize((512, 512), Image.LANCZOS), (i * 512, 0))
bark.save(f'{OUT}/img/bark.webp', quality=78, method=6)

# 芝：明るさのむらを消してくり返しを目立たなくし、R=明るさ、GB=傾き（法線）にまとめる
g = Image.open(f'{E}/app/public/grass.jpg').convert('RGB')
a = np.asarray(g).astype(float) / 255


def wrapblur(x, r):
    p = 64
    y = np.pad(x, p, mode='wrap')
    return np.asarray(Image.fromarray((np.clip(y, 0, 1) * 255).astype('u1')).filter(ImageFilter.GaussianBlur(r))).astype(float)[p:-p, p:-p] / 255


lum = a @ [0.3, 0.59, 0.11]
lo = wrapblur(lum, 20)
hi = (lum - lo)
hi = np.clip(0.5 + hi / hi.std() * 0.17, 0, 1)
brown = np.clip((a[..., 0] - a[..., 1]) * 6 + 0.35, 0, 1)
brown = wrapblur(brown, 1.2)
Image.fromarray((np.dstack([hi, brown, wrapblur(hi, 1.2)]) * 255).astype('u1')).save(f'{OUT}/img/turf.webp', quality=86, method=6)

# 空と山
sky = [np.fromfile(f'{B}/sky{k}.raw', 'u1').reshape(2048, 4096) for k in (1, 2)]
for k, s in enumerate(sky):
    Image.fromarray(s).save(f'{OUT}/img/sky{k + 1}.webp', quality=84, method=6)
h = np.fromfile(f'{B}/hill.raw', 'u1').reshape(4, 352, 8192)
top = np.concatenate([h[i][:, :4096] for i in range(3)] + [h[i][:, 4096:] for i in range(3)])  # 明るさ・距離・覆い を西半分／東半分に分けて縦に積む
Image.fromarray(top).save(f'{OUT}/img/hill.webp', quality=88, method=6)
print(top.shape)
