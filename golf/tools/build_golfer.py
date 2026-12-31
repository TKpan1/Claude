"""ゴルファーの人体データを作る。

MakeHuman 由来の CC0 データ（npm の ara3d-data に同梱）を読み、年齢ごとの体型に変形し、
服・靴・髪・帽子・握った手をひとつのスキンメッシュにまとめて js/golfer-data.js と img/ に書き出す。

  python3 -I tools/build_golfer.py <ara3d-data の assets フォルダ> <golf フォルダ>
"""
import base64, gzip, json, sys
import numpy as np
from PIL import Image, ImageFilter

SRC, OUT = sys.argv[1], sys.argv[2]
TYPES = {'Uint32Array': '<u4', 'Uint8Array': 'u1', 'Float32Array': '<f4', 'Uint16Array': '<u2'}


def load(name):
    b = gzip.decompress(open(f'{SRC}/{name}.pack', 'rb').read())
    n = int.from_bytes(b[4:8], 'little')
    h = json.loads(b[8:8 + n])
    h['a'] = {a['name']: np.frombuffer(b, TYPES[a['type']], a['length'], 8 + n + a['offset']) for a in h['arrays']}
    return h


base, targets = load('base'), load('targets')
JOINTS, BONES = base['meta']['joints'], {b['name']: b for b in base['meta']['bones']}
P0 = base['a']['positions'].reshape(-1, 3).astype(float)
NV0 = len(P0)
TA = {k: targets['a'][k] for k in ('idx', 'xlo', 'xhi', 'ylo', 'yhi', 'zlo', 'zhi')}


def target(name):
    o, n, s = targets['meta']['targets'][name]
    # 番号も値も、ひとつ前との差で入っている
    d = [np.cumsum((TA[c + 'lo'][o:o + n].astype(int) | TA[c + 'hi'][o:o + n].astype(int) << 8).astype(np.uint16).astype(np.int16).astype(int)).astype(np.int16) for c in 'xyz']
    out = np.zeros_like(P0)
    i = np.cumsum(TA['idx'][o:o + n].astype(int))
    assert not n or i.max() < NV0, name
    out[i] = np.stack(d, 1) * s
    print('  ', name, n, '最大のずれ', np.abs(out).max(0).round(2))
    return out


# 年齢ごとの体型。child は 10 歳前後、young は 25 歳、old は 90 歳の形
FORMS = [
    dict(child=1.0, w=-0.1), dict(child=0.4, young=0.6, w=-0.3), dict(young=1.0, w=0.02), dict(young=0.68, old=0.32, w=0.28), dict(young=0.36, old=0.64, w=0.16),
]


def morph(f):
    p, w = P0.copy(), f.get('w', 0)
    for age in ('child', 'young', 'old'):
        k = f.get(age, 0)
        if not k:
            continue
        p += k * target(f'macrodetails/asian-male-{age}')
        p += k * (1 - abs(w)) * target(f'macrodetails/universal-male-{age}-averagemuscle-averageweight')
        p += k * abs(w) * target(f'macrodetails/universal-male-{age}-averagemuscle-{"max" if w > 0 else "min"}weight')
    return p


# ---- 骨。163 本を、スイングに要る 28 本へまとめる ----
KEEP = ['root', 'spine05', 'spine04', 'spine03', 'spine02', 'spine01', 'neck01', 'head']
for s in 'LR':
    KEEP += [f'{b}.{s}' for b in ('clavicle', 'upperarm01', 'upperarm02', 'lowerarm01', 'lowerarm02', 'wrist', 'upperleg01', 'lowerleg01', 'foot', 'toe1-1')]


def keeper(b):
    s = b[-2:]
    if b.startswith('toe'):
        return 'toe1-1' + s
    if b.startswith('upperleg02'):
        return 'upperleg01' + s
    if b.startswith('lowerleg02'):
        return 'lowerleg01' + s
    if b in ('neck02', 'neck03'):
        return 'neck01'
    while b not in KEEP:
        b = BONES[b]['parent']
    return b


names = [b['name'] for b in base['meta']['bones']]
to = np.array([KEEP.index(keeper(b)) for b in names])
wOff, wBone, wVal = base['a']['wOff'], base['a']['wBone'], base['a']['wVal']
NV = len(P0)
W = np.zeros((NV, len(KEEP)))
WF = np.zeros((NV, len(names)))  # 指を曲げるときだけ使う元の重み
for v in range(NV):
    for i in range(wOff[v], wOff[v + 1]):
        W[v, to[wBone[i]]] += wVal[i]
        WF[v, wBone[i]] += wVal[i]


def rot(axis, a):
    x, y, z = axis / np.linalg.norm(axis)
    K = np.array([[0, -z, y], [z, 0, -x], [-y, x, 0]])
    return np.eye(3) + np.sin(a) * K + (1 - np.cos(a)) * K @ K


unit = lambda v: v / np.linalg.norm(v)


def shaft_of(pts, along, across, n):
    """曲げた指の輪の中心を通るシャフト。通る点と、ヘッド側への向き"""
    c = np.mean([np.mean(pts[f][1:], 0) for f in (2, 3, 4, 5)], 0)
    a = unit(np.linalg.svd(np.array([np.mean(pts[f][1:], 0) for f in (2, 3, 4, 5)]) - c)[2][0])
    a = a if a @ along > 0 else -a
    k = np.radians(49)  # シャフトは手の甲の向きに対して約 49 度
    ac = unit(across - along * (across @ along))
    return c, unit(np.cos(k) * along + np.sin(k) * ac + n * (a @ n) * 0.5)


def thumb_on(shaft, P, across, n):
    """親指の四つの関節点。先がシャフトの表面に乗るまで寄せる"""
    c, a = shaft
    top = unit((across - a * (across @ a)) * 0.9 + n * 0.45)
    ln = [np.linalg.norm(P[i + 1] - P[i]) for i in range(3)]
    s = max((x for x in np.arange(-0.2, 1.6, 0.005) if np.linalg.norm(c + a * x + top * OFF - P[0]) < sum(ln) * 0.965), default=0.3)
    goal = c + a * s + top * OFF
    q = [P[0], P[0] + unit(goal - P[0] + top * 0.12) * ln[0], None, None]
    q[2] = q[1] + unit(goal - q[1]) * ln[1]
    q[3] = goal
    for _ in range(60):  # 先と根もとから交互に長さを合わせる
        q[3] = goal
        q[2] = q[3] + unit(q[2] - q[3]) * ln[2]
        q[1] = q[2] + unit(q[1] - q[2]) * ln[1]
        q[1] = q[0] + unit(q[1] - q[0]) * ln[0]
        q[2] = q[1] + unit(q[2] - q[1]) * ln[1]
        q[3] = q[2] + unit(q[3] - q[2]) * ln[2]
    return q


OFF = 0.205  # シャフトの中心から親指の骨まで（単位 10cm）


def grip(p, side):
    """指を曲げてグリップを握った形にする。握りの中心と軸、手のひらの向きも返す"""
    J = lambda n: p[JOINTS[n]].mean(0)
    H = lambda b: J(BONES[b + side]['head'])
    T = lambda b: J(BONES[b + side]['tail'])
    across = unit(H('finger2-1') - H('finger5-1'))
    along = unit(H('finger3-1') - H('wrist'))
    n = unit(np.cross(along, across))
    thumb = T('finger1-3') - H('finger3-1')
    if n @ thumb < 0:
        n = -n  # 手のひら側
    M = {names.index('wrist' + side): (np.eye(3), np.zeros(3))}
    pts = {}
    sol = None
    for f in (2, 3, 4, 5, 1):  # 親指は、ほかの指で決まるシャフトの位置に合わせて最後に置く
        R, t = np.eye(3), np.zeros(3)
        # 人差し指側は指の中ほど、小指側は指の付け根で握る。シャフトが手のひらを斜めに通る
        ang = {2: [0.42, 1.50, 0.95], 3: [0.80, 1.52, 0.95], 4: [1.16, 1.52, 0.95], 5: [1.48, 1.45, 0.90]}.get(f)
        for k in range(1, 4):
            b = f'finger{f}-{k}'
            h, tl = H(b), T(b)
            d = unit(tl - h)
            if f > 1:
                Rl = rot(np.cross(d, n), ang[k - 1])
            else:  # 親指はシャフトの上面に腹を乗せて伸ばす。指先の位置から三つの関節を逆算する
                if sol is None:
                    sol = thumb_on(shaft_of(pts, along, across, n)[:2], [H('finger1-1'), H('finger1-2'), H('finger1-3'), T('finger1-3')], across, n)
                want = unit(sol[k] - sol[k - 1])
                cur = R @ d
                Rl = R.T @ rot(np.cross(cur, want), np.arccos(np.clip(cur @ want, -1, 1))) @ R
            h2 = R @ h + t
            R2 = R @ Rl
            t = h2 - R2 @ h
            R = R2
            M[names.index(b + side)] = (R, t)
            pts.setdefault(f, []).append(R @ h + t)
        pts[f].append(R @ T(f'finger{f}-3') + t)
    q = p.copy()
    use = [i for i in range(len(names)) if names[i].endswith(side) and names[i].startswith('finger')]
    w = WF[:, use]
    hit = w.sum(1) > 0
    acc = p * (1 - w.sum(1, keepdims=True))
    for j, i in enumerate(use):
        R, t = M[i]
        acc += w[:, j:j + 1] * (p @ R.T + t)
    q[hit] = acc[hit]
    c, a = shaft_of(pts, along, across, n)
    tip = sol[3] - c
    print('  親指の先とシャフトの中心の距離', side, round(float(np.linalg.norm(tip - a * (tip @ a)) * 100), 1), 'mm')
    return q, c, a, n


# ---- 部品 ----
def comps(nv, faces):
    par = list(range(nv))

    def find(a):
        while par[a] != a:
            par[a] = par[par[a]]
            a = par[a]
        return a
    for f in faces:
        for x in f[1:]:
            par[find(int(x))] = find(int(f[0]))
    return np.array([find(i) for i in range(nv)])


def proxy(name):
    h = load('proxies/' + name)
    a, n = h['a'], h['meta']['vertexCount']
    refs, w, off = a['refs'].reshape(n, -1), a['weights'].reshape(n, -1), a['offsets'].reshape(n, 3)
    faces, fuv, o = [], [], 0
    for s in a['faceSizes']:
        faces.append(a['faceVerts'][o:o + 4][:s if s else 4])
        fuv.append(a['faceUVs'][o:o + 4][:s if s else 4])
        o += 4 if len(a['faceVerts']) == 4 * len(a['faceSizes']) else s
    sc = h['meta']['scale']

    def fit(p):
        k = np.array([abs(p[int(sc[i][0])][i] - p[int(sc[i][1])][i]) / sc[i][2] for i in range(3)])
        return (p[refs] * w[..., None]).sum(1) + off * k
    return dict(fit=fit, W=(W[refs] * w[..., None]).sum(1), faces=faces, fuv=fuv, uv=a['uvs'].reshape(-1, 2), hide=a['deleteVerts'], n=n)


suit, shoes, hair, eyes, brow, lash = (proxy(n) for n in ('outfit_male_casualsuit06', 'shoes_shoes05', 'hair_short02', 'eyes_low-poly', 'eyebrows_eyebrow001', 'eyelashes_eyelashes01'))
bf = base['a']['faceVerts'].reshape(-1, 4)
bu = base['a']['faceUVs'].reshape(-1, 4)
hidden = np.zeros(NV, bool)
hidden[suit['hide']] = hidden[shoes['hide']] = True
vis = ~hidden[bf].all(1)


def cuff(p):  # 手首からの距離。手袋の口をまっすぐ切るために使う
    J = lambda n: p[JOINTS[n]].mean(0)
    w = J(BONES['wrist.L']['head'])
    d = unit(J(BONES['finger3-1.L']['head']) - w)
    return (p - w) @ d + 0.10, d


ps = [morph(f) for f in FORMS]
armL = (W[:, KEEP.index('wrist.L')] + W[:, KEEP.index('lowerarm02.L')]) > 0.5
glove = armL & (cuff(ps[2])[0] > 0)
isg = glove[bf].all(1)
rim = np.zeros(NV, bool)  # 手袋と肌の境目の点
rim[np.intersect1d(bf[isg].ravel(), bf[~isg].ravel())] = True

bodies, meta = [], []
for p in ps:
    p2, cl, al, nl = grip(p, '.L')
    p3, cr, ar, nr = grip(p2, '.R')
    s, d = cuff(p)
    p3 = p3 - (s * rim)[:, None] * d
    bodies.append(p3)
    meta.append((cl, al, nl, cr, ar, nr))

adult = ps[2]
sp = suit['fit'](adult)
cid = comps(suit['n'], suit['faces'])
groups = {c: sp[cid == c] for c in np.unique(cid)}
big = sorted(groups, key=lambda c: -len(groups[c]))
for c in big[:8]:
    print('服の部品', c, len(groups[c]), groups[c].min(0).round(2), groups[c].max(0).round(2))
waist = 0.6
top_ids = {c for c in groups if groups[c][:, 1].mean() > waist + 0.6}


def part(fits, wts, faces, fuv, uv, pick=None):
    """面を三角形にし、(頂点, UV) の組でまとめ直す"""
    key, vi, ti, tri = {}, [], [], []
    for i, f in enumerate(faces):
        if pick is not None and not pick[i]:
            continue
        ids = []
        for v, t in zip(f, fuv[i]):
            k = (int(v), int(t))
            if k not in key:
                key[k] = len(vi)
                vi.append(k[0])
                ti.append(k[1])
            ids.append(key[k])
        for j in range(1, len(ids) - 1):
            if len({f[0], f[j], f[j + 1]}) == 3:
                tri.append((ids[0], ids[j], ids[j + 1]))
    vi = np.array(vi)
    tri = np.array(tri)
    pos, nor = [], []
    for p in fits:
        n = np.zeros_like(p)
        for f in faces:
            a = p[f[0]]
            for j in range(1, len(f) - 1):
                c = np.cross(p[f[j]] - a, p[f[j + 1]] - a)
                n[f[0]] += c
                n[f[j]] += c
                n[f[j + 1]] += c
        n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-12
        pos.append(p[vi])
        nor.append(n[vi])
    return dict(pos=pos, nor=nor, W=wts[vi], uv=uv[np.array(ti)], tri=tri)


buv = base['a']['uvs'].reshape(-1, 2)
parts = {}
# 袖の下の腕は少し細らせて、布を突き抜けないようにする
arm = sum(W[:, KEEP.index(f'{b}.{x}')] * k for x in 'LR' for b, k in (('upperarm01', 1), ('upperarm02', 0.55), ('clavicle', 1)))[:, None]
gloves = []
for i, p in enumerate(bodies):
    n = np.zeros_like(p)
    c = np.cross(p[bf[:, 1]] - p[bf[:, 0]], p[bf[:, 2]] - p[bf[:, 0]])
    for j in range(4):
        np.add.at(n, bf[:, j], c)
    n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-12
    bodies[i] = p - n * arm * 0.13
    gloves.append(p + n * 0.022)  # 手袋の革の厚み
parts['skin'] = part(bodies, W, bf, bu, buv, vis & (~isg | rim[bf].any(1)))  # 手袋の口の内側にも肌を一列残す
parts['glove'] = part(gloves, W, bf, bu, buv, vis & isg)
sfit = [suit['fit'](p) for p in ps]
istop = np.array([cid[f[0]] in top_ids for f in suit['faces']])
parts['shirt'] = part(sfit, suit['W'], suit['faces'], suit['fuv'], suit['uv'], istop)
parts['pants'] = part(sfit, suit['W'], suit['faces'], suit['fuv'], suit['uv'], ~istop)
parts['shoe'] = part([shoes['fit'](p) for p in ps], shoes['W'], shoes['faces'], shoes['fuv'], shoes['uv'])
parts['eye'] = part([eyes['fit'](p) for p in ps], eyes['W'], eyes['faces'], eyes['fuv'], eyes['uv'])
parts['brow'] = part([brow['fit'](p) for p in ps], brow['W'], brow['faces'], brow['fuv'], brow['uv'])
parts['lash'] = part([lash['fit'](p) for p in ps], lash['W'], lash['faces'], lash['fuv'], lash['uv'])

# ---- 帽子。頭の形をなぞって、少し外側に張る ----
headv = np.where((W[:, KEEP.index('head')] > 0.6) & (np.arange(NV) < 13380))[0]
NA, NB = 48, 12


def cap(p):
    h = p[headv]
    ey = p[JOINTS[BONES['eye.L']['head']]].mean(0)
    size = (h[:, 1].max() - h[:, 1].min())
    k = size / 2.35
    top = h[:, 1].max()
    c = np.array([0, ey[1] + 0.42 * k, (h[:, 2].max() + h[:, 2].min()) / 2 - 0.08 * k])
    d = h - c
    r = np.linalg.norm(d, axis=1)
    d = d / r[:, None]
    g = np.zeros((NB + 1, NA, 3))
    for j in range(NB + 1):
        for i in range(NA):
            a = i / NA * 2 * np.pi  # 0 = 正面
            # ふちは前が眉の上、後ろがうなじの上
            low = -0.02 + 0.10 * np.cos(a) - 0.20 * (0.5 - 0.5 * np.cos(a)) ** 1.5
            e = low + (np.pi / 2 - low) * (j / NB)
            v = np.array([np.sin(a) * np.cos(e), np.sin(e), np.cos(a) * np.cos(e)])
            w = np.exp((d @ v - 1) * 90)
            ear = np.abs(h[:, 0]) > 0.98 * np.percentile(np.abs(h[:, 0]), 97)
            w = w * np.where(ear, 0.05, 1)
            rr = (w * r).sum() / w.sum()
            front = max(0, np.cos(a)) ** 2 * np.sin(np.pi * min(1, j / NB)) * 0.12 * k
            g[j, i] = c + v * (rr + 0.115 * k + front)
    for _ in range(3):
        g[1:-1] = (g[1:-1] * 2 + np.roll(g, 1, 1)[1:-1] + np.roll(g, -1, 1)[1:-1] + g[:-2] + g[2:]) / 6
        g[0] = (g[0] * 2 + np.roll(g[0], 1, 0) + np.roll(g[0], -1, 0)) / 4
    g[-1] = g[-1].mean(0)
    # つば
    nb, nd = 17, 7
    br = np.zeros((2, nd, nb, 3))
    arc = np.linspace(-1.02, 1.02, nb)
    for i, a in enumerate(arc):
        t = (a / (2 * np.pi) * NA) % NA
        i0 = int(t) % NA
        root = g[0, i0] * (1 - t % 1) + g[0, (i0 + 1) % NA] * (t % 1)
        u = a / 1.02
        for j in range(nd):
            q = j / (nd - 1)
            L = 0.74 * k * np.sqrt(max(0, 1 - 0.93 * u ** 2)) * q
            v = root + np.array([np.sin(a) * L * 0.30, -L * 0.20 - 0.10 * k * u * u * q - 0.03 * k * q * q, np.cos(a * 0.45) * L])
            br[0, j, i] = v + [0, 0.02 * k, 0]
            br[1, j, i] = v - [0, 0.012 * k, 0]
    return g, br


def grid_faces(a, b, wrap, off=0, flip=False):
    f = []
    for j in range(a - 1):
        for i in range(b if wrap else b - 1):
            q = [off + j * b + i, off + j * b + (i + 1) % b, off + (j + 1) * b + (i + 1) % b, off + (j + 1) * b + i]
            f.append(q[::-1] if flip else q)
    return f


caps = [cap(p) for p in ps]
cf = grid_faces(NB + 1, NA, True)
o1 = (NB + 1) * NA
cf += grid_faces(7, 17, False, o1, True) + grid_faces(7, 17, False, o1 + 7 * 17)
# つばの前ふちを閉じる
e0, e1 = o1 + 6 * 17, o1 + 7 * 17 + 6 * 17
cf += [[e0 + i, e0 + i + 1, e1 + i + 1, e1 + i][::-1] for i in range(16)]
cv = [np.concatenate([g.reshape(-1, 3), b.reshape(-1, 3)]) for g, b in caps]
cw = np.zeros((len(cv[0]), len(KEEP)))
cw[:, KEEP.index('head')] = 1
cuv = np.concatenate([np.array([[i / NA, 0.5 + 0.5 * j / NB] for j in range(NB + 1) for i in range(NA)]), np.array([[i / 16, 0.25 + 0.2 * j / 6] for j in range(7) for i in range(17)]), np.array([[i / 16, 0.02 + 0.2 * j / 6] for j in range(7) for i in range(17)])])
parts['cap'] = part(cv, cw, cf, cf, cuv)
mc = cv[2][:o1 + 119].mean(0)
if (parts['cap']['nor'][2][NA * 3] @ (parts['cap']['pos'][2][NA * 3] - mc)) < 0:
    print('帽子の面を裏返す')
    cf = [f[::-1] for f in cf]
    parts['cap'] = part(cv, cw, cf, cf, cuv)

# 髪は帽子に隠れる所を取り除く
hv = [hair['fit'](p) for p in ps]
g = caps[2][0]
hc = hv[2]
edge = g[0]
ctr = edge.mean(0)
ang = np.arctan2(hc[:, 0] - ctr[0], hc[:, 2] - ctr[2]) % (2 * np.pi)
lim = np.interp(ang, np.linspace(0, 2 * np.pi, NA + 1), np.append(edge[:, 1], edge[0, 1]))
above = hc[:, 1] > lim + 0.05
parts['hair'] = part(hv, hair['W'], hair['faces'], hair['fuv'], hair['uv'], np.array([not above[f].any() for f in hair['faces']]))

# ---- 襟。シャツの首まわりのふちから立ち上げて折り返す ----
from collections import Counter
ed = Counter()
for f, t in zip(suit['faces'], istop):
    if t:
        for a, b in zip(f, np.roll(f, -1)):
            if a != b:
                ed[tuple(sorted((int(a), int(b))))] += 1
adj = {}
for (a, b), c in ed.items():
    if c == 1:
        adj.setdefault(a, []).append(b)
        adj.setdefault(b, []).append(a)
loops, seen = [], set()
for s in adj:
    if s in seen:
        continue
    lp, cur, prev = [s], s, None
    seen.add(s)
    while True:
        nx = [x for x in adj[cur] if x not in seen]
        if not nx:
            break
        cur = nx[0]
        seen.add(cur)
        lp.append(cur)
    loops.append(lp)
neck = max((l for l in loops if len(l) > 10), key=lambda l: sfit[2][l][:, 1].mean())
print('首まわり', len(neck), [round(sfit[2][l][:, 1].mean(), 2) for l in loops])


def collar(sv, p):
    c = sv[neck].mean(0)
    k = (p[:13380, 1].max() - p[:13380, 1].min()) / 16.6
    L = sv[neck]
    out = np.zeros((6, len(neck), 3))
    for i, v in enumerate(L):
        r = v - c
        r[1] = 0
        r = unit(r)
        fr = max(0, r[2]) ** 3  # 前は開く
        h = (0.34 - 0.24 * fr) * k
        out[0, i] = v + r * 0.02 * k - [0, 0.06 * k, 0]
        out[1, i] = v - r * 0.03 * k + [0, h * 0.75, 0]
        out[2, i] = v - r * 0.02 * k + [0, h, 0]
        out[3, i] = v + r * 0.09 * k + [0, h * 0.9, 0]
        out[4, i] = v + r * (0.24 + 0.05 * fr) * k + [0, h * 0.25 - 0.02 * k, 0]
        out[5, i] = v + r * (0.42 + 0.16 * fr) * k + [0, -0.17 * k - 0.18 * k * fr, 0]
    for _ in range(2):
        out[:, :] = (out * 2 + np.roll(out, 1, 1) + np.roll(out, -1, 1)) / 4
    return out.reshape(-1, 3)


cov = [collar(s, p) for s, p in zip(sfit, ps)]
nf = grid_faces(6, len(neck), True)
cow = np.concatenate([suit['W'][neck]] * 6)
couv = np.array([[i / len(neck), j / 5] for j in range(6) for i in range(len(neck))])
parts['collar'] = part(cov, cow, nf, nf, couv)

# ---- 書き出し。前 = +x、左手側（目標方向）= -z、足もとが 0 ----
AX = lambda v: np.stack([v[..., 2], v[..., 1], -v[..., 0]], -1)
order = ['skin', 'glove', 'shirt', 'collar', 'pants', 'shoe', 'eye', 'brow', 'lash', 'hair', 'cap']
forms = []
for i, p in enumerate(ps):
    foot = parts['shoe']['pos'][i][:, 1].min()
    h = p[:13380, 1].max() - foot
    k = 1.72 / h
    off = np.array([0, foot, p[JOINTS[BONES['foot.L']['head']]].mean(0)[2]])
    F = lambda v: AX((v - off) * k)
    J = lambda n: F(p[JOINTS[n]].mean(0))
    joints = [J(BONES[b]['head']) for b in KEEP]
    cl, al, nl, cr, ar, nr = meta[i]
    pos = np.concatenate([F(parts[n]['pos'][i]) for n in order])
    nor = np.concatenate([AX(parts[n]['nor'][i]) for n in order])
    forms.append(dict(pos=base64.b64encode(np.clip(np.round(pos * 16000), -32767, 32767).astype('<i2').tobytes()).decode(), nor=base64.b64encode(np.round(nor * 127).astype('i1').tobytes()).decode(),
                      joints=[[round(float(x), 4) for x in j] for j in joints],
                      hand=[[round(float(x), 4) for x in unit(J(BONES[f'finger3-1.{q}']['head']) - J(BONES[f'wrist.{q}']['head']))] for q in 'LR'],
                      grip=[[round(float(x), 4) for x in v] for v in (F(cl), AX(al), AX(nl), F(cr), AX(ar), AX(nr))]))
    print('体型', i, '高さ', round(h / 10, 3), 'm 頂点', len(pos))
Wa = np.concatenate([parts[n]['W'] for n in order])
idx4 = np.argsort(-Wa, 1)[:, :4]
w4 = np.take_along_axis(Wa, idx4, 1)
w4 /= w4.sum(1, keepdims=True)
wq = np.round(w4 * 255).astype(int)
wq[:, 0] += 255 - wq.sum(1)
uv = np.concatenate([parts[n]['uv'] for n in order])
tri, gr, o = [], [], 0
for n in order:
    t = parts[n]['tri'] + o
    gr.append([n, sum(len(x) for x in tri) * 3, len(t) * 3])
    tri.append(t)
    o += len(parts[n]['uv'])
tri = np.concatenate(tri)
print('三角形', len(tri), gr)
b64 = lambda a: base64.b64encode(a.tobytes()).decode()
data = dict(bones=KEEP, groups=gr, uv=b64(np.round(np.clip(uv, 0, 1) * 65535).astype('<u2')), si=b64(idx4.astype('u1')), sw=b64(wq.astype('u1')), idx=b64(tri.astype('<u2')), forms=forms)
with open(f'{OUT}/js/golfer-data.js', 'w') as f:
    f.write('// tools/build_golfer.py が書き出したデータ。元は MakeHuman の CC0 素材\nconst GOLFER = ' + json.dumps(data, separators=(',', ':')).replace(',"', ',\n"') + ';\n')

# ---- 画像 ----
T = f'{SRC}/textures/'
used = np.zeros((1024, 1024), bool)
from PIL import ImageDraw
m = Image.new('L', (1024, 1024))
dr = ImageDraw.Draw(m)
for t in parts['skin']['tri']:
    q = parts['skin']['uv'][t]
    dr.polygon([(x * 1024, (1 - y) * 1024) for x, y in q], fill=255)
m = m.filter(ImageFilter.MaxFilter(9))
for s, n in (('young', 'skin1'), ('middleage', 'skin2'), ('old', 'skin3')):
    im = Image.open(T + f'skin_{s}_asian_male.jpg').convert('RGB').resize((1024, 1024), Image.LANCZOS)
    Image.composite(im, Image.new('RGB', (1024, 1024), (205, 165, 135)), m).save(f'{OUT}/img/{n}.webp', quality=82)
Image.open(T + 'outfit_male_casualsuit06_normal.jpg').convert('RGB').resize((1024, 1024), Image.LANCZOS).save(f'{OUT}/img/cloth-n.webp', quality=88)
s = Image.open(T + 'outfit_shoes05.jpg').convert('L').resize((512, 512), Image.LANCZOS)
a = np.asarray(s).astype(float) / 255
a = 0.30 + 0.70 * np.clip(a * 1.5, 0, 1) ** 0.6
Image.fromarray((a * 255).astype('u1')).save(f'{OUT}/img/shoe.webp', quality=82)
Image.open(T + 'hair_short02_dye.png').convert('RGBA').resize((512, 512), Image.LANCZOS).save(f'{OUT}/img/hair.webp', quality=80)
Image.open(T + 'eyes_darkbrown.png').convert('RGB').resize((256, 256), Image.LANCZOS).save(f'{OUT}/img/eye.webp', quality=85)
Image.open(T + 'eyebrows_eyebrow001.png').convert('RGBA').resize((256, 256), Image.LANCZOS).save(f'{OUT}/img/brow.webp', quality=80)
Image.open(T + 'eyelashes_eyelashes01.png').convert('RGBA').resize((256, 256), Image.LANCZOS).save(f'{OUT}/img/lash.webp', quality=80)
