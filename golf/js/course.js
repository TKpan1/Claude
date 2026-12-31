// コース生成。座標はメートル、ティーが原点、ホールは -z 方向へ伸びる。
// 描画に依存しないので Node からも読み込める（tools/balance.js）。
const G = 9.8;
const YD = 1.0936;

const makeRng = seed => {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s + 0x6D2B79F5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// 楕円の内外判定。1 未満が内側。
const ellipse = (e, x, z) => {
  const dx = x - e.x, dz = z - e.z, c = Math.cos(e.rot), s = Math.sin(e.rot);
  return Math.hypot((dx * c + dz * s) / e.rx, (-dx * s + dz * c) / e.rz);
};

const PAR_LEN = { 3: [118, 188], 4: [310, 405], 5: [455, 525] };

function makeHole({ seed, par, mult = 1, diff = 1, site = 'park', temp = 20, wind = 1, to = 137 }) {
  const r = makeRng(seed);
  const pm = (a) => (r() - 0.5) * 2 * a;
  const [lo, hi] = PAR_LEN[par];
  const range = site === 'range'; // 打ちっぱなし：to（m）の先にグリーン、まっすぐ平らに300mまで
  const len = range ? to : Math.round(lerp(lo, hi, clamp(r() * 0.8 + diff * 0.05, 0, 1)) * mult);
  const bend = par === 3 ? 0 : (r() < 0.5 ? -1 : 1) * len * lerp(0.05, 0.2 + diff * 0.03, r());
  const half = range ? 30 : Math.max(9, 17 - diff * 1.5);

  // フェアウェイ中心線（2次ベジェ）
  const line = [];
  for (let i = 0; i <= 40; i++) {
    const t = i / 40;
    line.push({ x: 2 * t * (1 - t) * bend, z: -len * t });
  }
  const fwFrom = par === 3 ? 1 - Math.min(0.32, 34 / len) : Math.min(0.3, 55 * mult / len);
  const centerX = z => {
    const t = clamp(-z / len, 0, 1) * 40, i = Math.min(39, Math.floor(t));
    return lerp(line[i].x, line[i + 1].x, t - i);
  };

  const green = { x: 0, z: -len, rx: 9.6 + r() * 3.4, rz: 10.6 + r() * 4.2, rot: pm(0.7) };
  const pa = r() * Math.PI * 2, pr = 0.28 + r() * 0.36;
  const pin = { x: green.x + Math.cos(pa) * green.rx * pr, z: green.z + Math.sin(pa) * green.rz * pr };
  // 傾斜は手前へ下るのを基本に、左右へ振る
  const ta = Math.PI / 2 + pm(1.5), tm = 0.013 + diff * 0.004 + r() * 0.012;
  const tilt = { x: -Math.cos(ta) * tm, z: -Math.sin(ta) * tm };
  const wave = { a: 0.034 + diff * 0.007, k: 0.36 + r() * 0.12, d: r() * Math.PI, p: r() * 6 };

  const waters = [], bunkers = [];
  let strip = null;
  if (site === 'river') strip = { side: 1, x: 40 + r() * 6 + Math.max(0, bend / 2) }; // 曲がるホールでは、フェアウェイが川に沈まない所まで離す
  if (site === 'links') strip = { side: -1, x: 44 + r() * 6 + Math.max(0, -bend / 2) };
  if (!range && site !== 'river' && r() < 0.18 + diff * 0.13) {
    if (par === 3) waters.push({ x: pm(6), z: -len * (0.52 + r() * 0.1), rx: 20 + r() * 8, rz: Math.min(16, len * 0.16), rot: pm(0.3) });
    else {
      const t = 0.5 + r() * 0.2, s = bend > 0 ? 1 : -1;
      waters.push({ x: centerX(-len * t) + s * (half + 11), z: -len * t, rx: 13, rz: 26, rot: pm(0.25) });
    }
  }
  const nb = range ? 0 : site === 'river' ? (r() < 0.6 ? 1 : 0) : 1 + Math.min(3, Math.floor(r() * 1.6 + diff * 0.6));
  for (let i = 0; i < nb; i++) {
    const a = r() * Math.PI * 2;
    bunkers.push({
      x: green.x + Math.cos(a) * (green.rx + 5.2), z: green.z + Math.sin(a) * (green.rz + 5.2),
      rx: 3 + r() * 1.8, rz: 3.8 + r() * 2.4, rot: -a + Math.PI / 2, depth: 0.75,
    });
  }
  if (par > 3) for (let i = 0; i < 1 + Math.floor(diff / 2); i++) {
    const z = -(195 + pm(22) + i * 14) * mult;
    bunkers.push({ x: centerX(z) + (r() < 0.5 ? -1 : 1) * (half + 1), z, rx: 4.5 + r() * 2, rz: 7 + r() * 3, rot: pm(0.5), depth: 0.6 });
  }

  const elev = range ? 0 : pm(1.2 + diff * 1.1), hillA = range ? 0.06 : 0.5 + diff * 0.35;
  const p1 = r() * 6, p2 = r() * 6, p3 = r() * 6;
  const base = (x, z) => {
    const dg = Math.hypot(x - green.x, z - green.z), gw = 1 - smooth(15, 44, dg);
    const tw = 1 - smooth(6, 34, Math.hypot(x, z));
    const off = Math.abs(x - centerX(z));
    let h = elev * smooth(0.25, 0.92, -z / len);
    h += hillA * (Math.sin(x * 0.045 + p1) * Math.cos(z * 0.03 + p2) * 0.6 + Math.sin(x * 0.02 + z * 0.028 + p3) * 0.8) * (1 - gw) * (1 - tw);
    h += smooth(38, 110, off) * 6 + smooth(140, 600, off) * 26;
    if (gw > 0) {
      const gx = x - green.x, gz = z - green.z;
      h += gw * (tilt.x * gx + tilt.z * gz + wave.a * Math.sin((gx * Math.cos(wave.d) + gz * Math.sin(wave.d)) * wave.k + wave.p));
    }
    return h;
  };
  waters.forEach(w => { w.y = base(w.x, w.z) - 0.35; });
  if (strip) strip.y = -1.1;

  const inStrip = (x) => strip && x * strip.side > strip.x;
  const height = (x, z) => {
    let h = base(x, z);
    for (const b of bunkers) {
      const q = ellipse(b, x, z);
      if (q < 1.12) h -= b.depth * (1 - smooth(0.35, 1.12, q)) * smooth(1, 1.08, ellipse(green, x, z)); // グリーンの縁は削らない
    }
    for (const w of waters) {
      const q = ellipse(w, x, z);
      if (q < 1.5) h = lerp(h, w.y - 0.7, 1 - smooth(0.71, 1.22, q));
    }
    if (strip) h = lerp(h, strip.y - 1.2, smooth(strip.x - 6, strip.x + 6, x * strip.side));
    return h;
  };
  const grad = (x, z) => {
    const e = 0.12;
    return { x: (height(x + e, z) - height(x - e, z)) / (2 * e), z: (height(x, z + e) - height(x, z - e)) / (2 * e) };
  };

  const roughHalf = half + 13, obHalf = half + 42;
  const end = range ? 300 : len;
  const surf = (x, z) => {
    // 水の中かどうかは、見えている水面と同じく、地面が水面より低いかで決める
    if (strip && x * strip.side > strip.x - 2 && (x * strip.side > strip.x + 6 || height(x, z) < strip.y)) return 'water';
    for (const w of waters) if (ellipse(w, x, z) < 1.16 && height(x, z) < w.y) return 'water';
    const g = ellipse(green, x, z);
    if (g < 1) return 'green';
    for (const b of bunkers) if (ellipse(b, x, z) < 1) return 'bunker';
    if (g < 1.14) return 'fringe';
    if (Math.abs(x) < 4.5 && Math.abs(z) < 5) return 'tee';
    const off = Math.abs(x - centerX(z)), t = -z / len;
    if ((range ? z < -5 && z > -end : t >= fwFrom && t <= 1) && off < half) return 'fairway';
    if (z > 40 || z < -end - 48 || off > obHalf) return 'ob';
    return off < roughHalf ? 'rough' : 'deep';
  };

  // 急な所にカップを切らない。まわり80cmまで見て、4.5%を超えるなら別の場所を探す
  const steep = p => { let m = 0; for (let i = 0; i < 9; i++) { const a = i * 0.785, d = i ? 0.8 : 0, g = grad(p.x + Math.cos(a) * d, p.z + Math.sin(a) * d); m = Math.max(m, Math.hypot(g.x, g.z)); } return m; };
  if (steep(pin) > 0.045) { let best = { ...pin }, m = steep(pin); for (let i = 1; i < 40 && m > 0.045; i++) { const a = pa + i * 2.4, q = 0.28 + (i * 0.37 % 1) * 0.36, p = { x: green.x + Math.cos(a) * green.rx * q, z: green.z + Math.sin(a) * green.rz * q }, k = steep(p); if (k < m) { m = k; best = p; } } Object.assign(pin, best); }

  const trees = [];
  const dens = site === 'river' ? 0.28 : site === 'links' ? 0.16 : 0.62;
  for (let z = 26; z > -end - 62; z -= 5.5) for (const s of [-1, 1]) for (let k = 0; k < 2; k++) {
    if (r() > dens) continue;
    const x = centerX(z) + s * (roughHalf + 3 + k * 13 + r() * 12), zz = z + pm(3);
    if (z > -12 && Math.abs(x) < 24) continue;
    if (Math.hypot(x - green.x, zz - green.z) < 25) continue;
    if (inStrip(x + (strip ? strip.side * 7 : 0))) continue;
    if (waters.some(w => ellipse(w, x, zz) < 1.35)) continue;
    trees.push({ x, z: zz, h: 6 + r() * 6.5, r: 1.9 + r() * 1.5, kind: r() < 0.3 ? 1 : 0, tone: r() });
  }
  for (let i = 0; i < (site === 'links' ? 5 : 14); i++) {
    const x = pm(52), z = -end - 30 - r() * 22;
    if (inStrip(x + (strip ? strip.side * 7 : 0))) continue;
    trees.push({ x, z, h: 7 + r() * 7, r: 2.2 + r() * 1.6, kind: r() < 0.4 ? 1 : 0, tone: r() });
  }

  const stimp = Math.round((8 + diff * 0.55 + r() * 0.8) * 2) / 2;
  const wa = r() * Math.PI * 2;
  const ws = Math.max(0.05, wind * (site === 'river' ? 0.5 + r() * 2.5 : (1.4 + r() * (3.2 + diff * 0.9)) * (site === 'links' ? 1.2 : 1)));
  return {
    seed, par, len, end, bend, half, line, fwFrom, green, pin, tilt, waters, strip, bunkers, trees, diff, site,
    wind: { x: Math.cos(wa) * ws, z: Math.sin(wa) * ws, s: ws },
    temp, stimp, greenDecel: 5.49 / stimp, // スティンプ（フィート）から減速を出す
    height, grad, surf, centerX,
  };
}
