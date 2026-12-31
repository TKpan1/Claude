// 弾道・着地・転がりの計算（SI 単位）。
// 空気抵抗とマグナス揚力を積分し、風は高さとともに強くなる。spin は表面速度 rω（m/s、バックスピンが正）で持つ。
const BALL = { m: 0.04593, r: 0.02135 };
const AREA = Math.PI * BALL.r * BALL.r;
const rpmToW = rpm => rpm * Math.PI / 30 * BALL.r;
const airDensity = temp => 1.225 * 288.15 / (273.15 + temp);

// v: 初速 m/s, up: 打ち出し角, spin: rpm, loft: 実際のロフト（傾斜の影響に使う）, curl: フェースの開き1度あたりの回転軸の傾き
const CLUBS = [
  { id: '1W', name: 'ドライバー', v: 63.5, up: 13, spin: 2800, loft: 10.5, curl: 3.1, teeOnly: true },
  { id: '3W', name: '3番ウッド', v: 60, up: 12.5, spin: 3700, loft: 15, curl: 2.7 },
  { id: '5W', name: '5番ウッド', v: 57.5, up: 13.5, spin: 4300, loft: 18, curl: 2.5 },
  { id: '4U', name: '4番ユーティリティ', v: 55, up: 14.5, spin: 4700, loft: 22, curl: 2.3 },
  { id: '5I', name: '5番アイアン', v: 52, up: 15.5, spin: 5300, loft: 25, curl: 2.1 },
  { id: '6I', name: '6番アイアン', v: 49.5, up: 17, spin: 6000, loft: 28, curl: 2 },
  { id: '7I', name: '7番アイアン', v: 47, up: 19, spin: 6700, loft: 32, curl: 1.8 },
  { id: '8I', name: '8番アイアン', v: 44.2, up: 21.5, spin: 7400, loft: 36, curl: 1.6 },
  { id: '9I', name: '9番アイアン', v: 41.3, up: 24, spin: 8000, loft: 40, curl: 1.5 },
  { id: 'PW', name: 'ピッチング', v: 38.3, up: 27, spin: 8500, loft: 45, curl: 1.3 },
  { id: 'AW', name: 'アプローチ', v: 34.6, up: 30, spin: 8800, loft: 50, curl: 1.2 },
  { id: 'SW', name: 'サンド', v: 31, up: 33.5, spin: 9000, loft: 56, curl: 1.1 },
  { id: 'PT', name: 'パター', v: 0, up: 0, spin: 0, loft: 3, curl: 0, carry: 0, putt: true },
];
const PUTT_RANGE = [3, 6, 12, 24, 45];

// 揚力・抗力係数（スピン比 S = rω / v）。TrackMan 公表の PGA ツアー平均（1W 275Y / 7I 172Y / PW 136Y）に合わせた
const liftC = S => 1.05 * (S < 0.306 ? -3.25 * S * S + 1.99 * S : Math.min(0.33, 0.305 + 0.05 * (S - 0.306)));
const dragC = (S, v) => 0.21 + 0.3 * Math.min(S, 0.6) + (v < 28 ? 0.05 * (28 - v) / 28 : 0);

// 一歩ぶんの空力加速度。axis: 回転軸の傾き（rad, 正で右へ曲がる）
function aero(o, rho, wx, wz, dt) {
  const ax = o.vx - wx, ay = o.vy, az = o.vz - wz, v = Math.hypot(ax, ay, az) || 1e-6, S = Math.abs(o.w) / v;
  const k = 0.5 * rho * AREA * v / BALL.m, d = k * dragC(S, v), l = k * v * liftC(S) * Math.sign(o.w);
  const hs = Math.hypot(ax, az) || 1e-6, rx = -az / hs, rz = ax / hs; // 進行方向の右
  const ux = -ax * ay / (v * hs), uy = hs / v, uz = -az * ay / (v * hs); // 揚力の向き（傾きなし）
  const c = Math.cos(o.axis), s = Math.sin(o.axis);
  o.vx += (-ax * d + (ux * c + rx * s) * l) * dt;
  o.vy += (-ay * d + uy * c * l - G) * dt;
  o.vz += (-az * d + (uz * c + rz * s) * l) * dt;
  o.w *= 1 - 0.045 * dt;
}
// 平らな場所での無風キャリー（m）
function flatCarry(v, up, rpm, temp = 20) {
  const a = up * Math.PI / 180, o = { vx: 0, vy: v * Math.sin(a), vz: -v * Math.cos(a), w: rpmToW(rpm), axis: 0 }, rho = airDensity(temp);
  let y = 0, z = 0, t = 0; const dt = 1 / 80; o.top = 0;
  while ((y > 0 || t === 0) && t < 15) { aero(o, rho, 0, 0, dt); y += o.vy * dt; z -= o.vz * dt; t += dt; o.top = Math.max(o.top, y); }
  return Object.assign(o, { carry: z, t, land: Math.atan2(-o.vy, -o.vz) * 180 / Math.PI });
}
// ゆっくり振るほど高く上がり、速度の割にスピンは残る（k = 初速の割合）
const launchUp = (c, k) => c.up + Math.max(0, 1 - k) * (6 + c.loft * 0.2);
const launchSpin = (c, k) => c.spin * Math.pow(k, 0.72);
for (const c of CLUBS) if (!c.putt) { // 飛距離 → 初速の対応表
  c.table = []; for (let k = 0.08; k < 1.3; k += 0.04) c.table.push([flatCarry(c.v * k, launchUp(c, k), launchSpin(c, k)).carry, k]);
  c.carry = flatCarry(c.v, c.up, c.spin).carry;
}
const speedFor = (club, carry) => {
  const t = club.table; if (carry <= t[0][0]) return t[0][1] * Math.sqrt(Math.max(0.02, carry / t[0][0]));
  for (let i = 1; i < t.length; i++) if (carry <= t[i][0]) return lerp(t[i - 1][1], t[i][1], (carry - t[i - 1][0]) / (t[i][0] - t[i - 1][0]));
  return t[t.length - 1][1];
};

// mul: 飛ぶ割合, vary: ばらつき, spin: スピンの残り（ラフではフライヤーになる）
const LIE = {
  tee: { mul: 1, vary: 0, spin: 1, name: 'ティー' },
  fairway: { mul: 1, vary: 0, spin: 1, name: 'フェアウェイ' },
  fringe: { mul: 0.98, vary: 0.02, spin: 0.95, name: 'カラー' },
  green: { mul: 1, vary: 0, spin: 1, name: 'グリーン' },
  rough: { mul: 0.89, vary: 0.06, spin: 0.62, name: 'ラフ' },
  deep: { mul: 0.68, vary: 0.13, spin: 0.45, name: '深いラフ' },
  bunker: { mul: 0.72, vary: 0.08, spin: 0.7, name: 'バンカー' },
};
const lieOf = (surf, club) => {
  const l = LIE[surf] || LIE.rough;
  return surf === 'bunker' && club.loft >= 50 ? { ...l, mul: 0.88, vary: 0.05, spin: 0.85 } : l;
};

const GROUND = { // roll: 転がりの減速 m/s², e: 反発の倍率, mu: 芝との摩擦
  tee: { roll: 3.3, e: 0.85, mu: 0.5 }, fairway: { roll: 3.3, e: 0.85, mu: 0.5 }, fringe: { roll: 1.6, e: 0.75, mu: 0.52 }, green: { roll: 0.6, e: 0.62, mu: 0.56 },
  rough: { roll: 4.6, e: 0.62, mu: 0.6 }, deep: { roll: 8, e: 0.4, mu: 0.75 }, bunker: { roll: 14, e: 0.05, mu: 0.9 }, ob: { roll: 5, e: 0.7, mu: 0.55 }, water: { roll: 9, e: 0, mu: 1 },
};
const CUP_R = 0.054, CUP_D = 0.108, BALL_R = 0.02135, PIN_R = 0.0085, LIP = 10; // 実寸のカップ（半径と深さ）、ボール、旗ざお。LIP は縁の芝で勢いが落ちる割合（推定）

// 当たりのずれ e（負=左。画面では横ずれpxから換算する）→ フェースの向き（度）と当たり
function strike(e, level, p) {
  const win = (0.034 + 0.008 * level) * (p > 1.001 ? 0.62 : 1);
  const over = Math.max(0, Math.abs(e) - win), k = Math.min(1, over / 0.15);
  return { pure: over === 0, k, face: Math.sign(e) * k * 7.5, power: over > 0.21 ? 0.55 : 1 - 0.2 * k };
}
// 足場の傾き。side>0 はつま先上がり、up>0 は左足上がり
function stance(hole, x, z, aim) {
  const g = hole.grad(x, z), s = Math.sin(aim), c = Math.cos(aim);
  return { up: Math.atan(g.x * s - g.z * c), side: Math.atan(g.x * c + g.z * s) };
}

class Shot {
  constructor(hole, from, { club, aim, p, range, power = 1, face = 0, wind = true, lieMul = 1, lieSpin = 1, slope = true, seed }) {
    this.h = hole; this.x = from.x; this.z = from.z; this.y = hole.height(from.x, from.z);
    this.vx = this.vy = this.vz = 0; this.w = 0; this.axis = 0; this.rho = airDensity(hole.temp);
    this.t = 0; this.club = club; this.wind = wind; this.bounces = 0; this.state = 'air'; this.apex = 0; this.y0 = this.y;
    this.hit = new Set(); this.land = null; this.safe = { x: from.x, z: from.z }; this.slow = 0; this.sink = 0; this.hits = []; this.way = []; this.tick = 0; this.pole = !club.putt; this.rnd = seed === undefined ? Math.random : makeRng(seed); // 打つ前に同じ種で先を計算すると、同じ結果になる
    if (club.putt) {
      const v = Math.sqrt(2 * hole.greenDecel * range * p) * Math.sqrt(power), a = aim + face * 0.3 * Math.PI / 180;
      this.vx = Math.sin(a) * v; this.vz = -Math.cos(a) * v; this.state = 'roll'; this.v0 = v; return;
    }
    const st = slope && hole.surf(from.x, from.z) !== 'tee' ? stance(hole, from.x, from.z, aim) : { up: 0, side: 0 };
    // つま先上がりはロフトのぶんだけ左へ出る
    if (wind) face -= st.side * 180 / Math.PI * Math.tan(club.loft * Math.PI / 180) * 0.9;
    const k = speedFor(club, club.carry * p * power * lieMul), v = club.v * k, up = Math.max(0.09, launchUp(club, k) * Math.PI / 180 + st.up * 0.75), a = aim + face * 0.75 * Math.PI / 180;
    this.rpm = launchSpin(club, k) * lieSpin; this.v0 = v; this.up = up * 180 / Math.PI;
    this.w = rpmToW(this.rpm); this.axis = clamp(face * club.curl, -38, 38) * Math.PI / 180;
    this.vx = Math.sin(a) * Math.cos(up) * v; this.vz = -Math.cos(a) * Math.cos(up) * v; this.vy = Math.sin(up) * v; this.y += 0.03;
  }
  get speed() { return Math.hypot(this.vx, this.vz); }
  get done() { return this.state === 'stop' || this.state === 'holed' || this.state === 'water' || this.state === 'ob'; }

  step(dt) {
    if (this.state === 'holed' && !this.still) { this.t += dt; return this.rim(dt); } // 入ったあと、底で止まるまで
    if (this.done) return;
    this.t += dt;
    const px = this.x, pz = this.z;
    if (this.state === 'air') {
      const hgt = this.y - this.h.height(this.x, this.z), wk = this.wind ? Math.pow(clamp(hgt, 0.5, 40) / 10, 0.16) : 0;
      aero(this, this.rho, this.h.wind.x * wk, this.h.wind.z * wk, dt);
      this.x += this.vx * dt; this.y += this.vy * dt; this.z += this.vz * dt;
      this.apex = Math.max(this.apex, this.y - this.y0); if (++this.tick % 8 === 0) this.way.push([this.x, this.z]);
      if (this.wind) this.trees();
      const g = this.h.height(this.x, this.z);
      if (this.wind && this.y - g < 2.2 && this.nearPin(px, pz) < 0.035 && this.speed > 1.5) {
        this.vx *= -0.12; this.vz *= -0.12; this.vy = Math.min(this.vy, 0); this.pinHit = true;
      }
      if (this.y <= g) this.touch(g);
      return;
    }
    const s = this.h.surf(this.x, this.z), v = this.speed;
    if (s === 'water') { this.state = 'water'; return; }
    this.safe = { x: this.x, z: this.z };
    if (Math.hypot(px - this.h.pin.x, pz - this.h.pin.z) < CUP_R + v * dt + 0.004) { this.rim(dt); if (this.state === 'roll' && this.sink >= 0) this.rest(dt); return; }
    const gr = this.h.grad(this.x, this.z);
    const dec = s === 'green' ? this.h.greenDecel : GROUND[s].roll;
    this.vx -= gr.x * G * 0.714 * dt; this.vz -= gr.z * G * 0.714 * dt;
    const v2 = this.speed, drop = Math.min(v2, dec * dt);
    if (v2 > 0) { this.vx *= (v2 - drop) / v2; this.vz *= (v2 - drop) / v2; }
    this.x += this.vx * dt; this.z += this.vz * dt; this.y = this.h.height(this.x, this.z);
    this.rest(dt);
  }
  rest(dt) {
    this.slow = this.speed < 0.06 ? this.slow + dt : 0;
    if (this.slow > 0.12 || this.t > 45) this.state = this.h.surf(this.x, this.z) === 'ob' ? 'ob' : 'stop';
  }
  // カップのまわり。球を大きさのある玉として、縁・壁・底・旗ざおとの当たりを細かい刻みで計算する。
  // sink は球の下端が芝の面からどれだけ下か（負の値）。球の中心が縁より下がったらカップイン
  rim(dt) {
    const p = this.h.pin, n = Math.max(1, Math.ceil(dt * 1500)), ds = dt / n, gr = this.h.grad(p.x, p.z), y0 = this.h.height(p.x, p.z), dec = this.h.greenDecel, R = CUP_R, r = BALL_R;
    const knock = (k, v) => { if (v > 0.07 && this.hits.length < 60) this.hits.push({ k, v }); };
    for (let i = 0; i < n; i++) {
      let dx = this.x - p.x, dz = this.z - p.z, D = Math.hypot(dx, dz) || 1e-6;
      this.vx -= gr.x * G * 0.714 * ds; this.vz -= gr.z * G * 0.714 * ds;
      if (D >= R && this.sink >= 0 && this.vy <= 0.02) { const v = this.speed, d = Math.min(v, dec * ds); if (v) { this.vx *= (v - d) / v; this.vz *= (v - d) / v; } this.vy = 0; this.sink = 0; }
      else this.vy -= G * ds;
      this.x += this.vx * ds; this.z += this.vz * ds; this.sink += this.vy * ds;
      dx = this.x - p.x; dz = this.z - p.z; D = Math.hypot(dx, dz) || 1e-6; const ux = dx / D, uz = dz / D, c = this.sink + r, out = this.vx * ux + this.vz * uz;
      if (D >= R) { if (this.sink < 0) { this.sink = 0; if (this.vy < 0) this.vy *= -0.2; } }
      else if (c > 0) { // 縁の角に乗っている
        const q = R - D, L = Math.hypot(q, c);
        if (L < r) {
          const a = q / L, b = c / L, vn = -out * a + this.vy * b; this.x -= ux * a * (r - L); this.z -= uz * a * (r - L); this.sink += b * (r - L);
          if (vn < 0) { const j = (vn < -0.25 ? 1.25 : 1) * vn; this.vx += ux * a * j; this.vz += uz * a * j; this.vy -= b * j; knock('lip', -vn); this.lip = true; }
          const f = 1 - LIP * ds; this.vx *= f; this.vz *= f; // 縁の芝が沈んで、勢いが落ちる
        }
      } else if (D > R - r) { // 筒の内側
        this.x = p.x + ux * (R - r); this.z = p.z + uz * (R - r); if (out > 0) { this.vx -= ux * out * 1.6; this.vz -= uz * out * 1.6; const v = this.speed, f = v ? Math.max(0, 1 - out * 0.35 / v) : 0; this.vx *= f; this.vz *= f; knock('wall', out); }
      }
      if (this.pole && D < r + PIN_R) { const x = r + PIN_R; this.x = p.x + ux * x; this.z = p.z + uz * x; if (out < 0) { this.vx -= ux * out * 1.18; this.vz -= uz * out * 1.18; knock('pin', -out); this.pinHit = true; } }
      if (this.sink < -CUP_D) { this.sink = -CUP_D; if (this.vy < 0) { knock('floor', -this.vy); this.vy *= this.vy < -0.12 ? -0.58 : 0; this.vx *= 0.92; this.vz *= 0.92; } if (Math.abs(this.vy) < 0.05) { this.vx *= 0.99; this.vz *= 0.99; if (this.speed < 0.02) this.still = true; } }
      if (this.state !== 'holed' && this.sink + r < 0) { this.state = 'holed'; this.in = this.t; }
    }
    if (this.state === 'holed' && this.t - this.in > 1.1) this.still = true;
    this.y = y0 + gr.x * (this.x - p.x) + gr.z * (this.z - p.z) + this.sink;
  }
  nearPin(px, pz) {
    const dx = this.x - px, dz = this.z - pz, L = dx * dx + dz * dz;
    const t = L ? clamp(((this.h.pin.x - px) * dx + (this.h.pin.z - pz) * dz) / L, 0, 1) : 0;
    return Math.hypot(px + dx * t - this.h.pin.x, pz + dz * t - this.h.pin.z);
  }
  trees() {
    for (const t of this.h.trees) {
      if (this.hit.has(t)) continue;
      const dx = this.x - t.x, dz = this.z - t.z;
      if (dx * dx + dz * dz > t.r * t.r) continue;
      const y = this.y - this.h.height(t.x, t.z);
      if (y > t.h || y < t.h * 0.22) continue;
      this.hit.add(t);
      if (this.rnd() < 0.65) {
        this.vx = this.vx * 0.2 + (this.rnd() - 0.5) * 3; this.vz = this.vz * 0.2 + (this.rnd() - 0.5) * 3;
        this.vy *= 0.3; this.w *= 0.2; this.treeHit = true;
      }
    }
  }
  touch(g) { // 芝への着地。めり込みで面が起き、摩擦でスピンが前進を削る
    this.y = g;
    const s = this.h.surf(this.x, this.z), q = GROUND[s];
    if (!this.land) this.land = { x: this.x, z: this.z, s };
    if (s === 'water') { // 水の手前で、最後に陸の上にいた所を覚える
      for (let i = this.way.length - 1; i >= 0; i--) { const [x, z] = this.way[i], k = this.h.surf(x, z); if (k !== 'water' && k !== 'ob') { this.safe = { x, z }; break; } } this.state = 'water'; return;
    }
    this.safe = { x: this.x, z: this.z };
    if (this.nearPin(this.x, this.z) < CUP_R && this.speed < 6) { this.vx *= 0.15; this.vz *= 0.15; this.vy = Math.max(this.vy, -2.6); this.sink = -BALL_R - 0.001; this.state = 'holed'; this.in = this.t; this.hits.push({ k: this.pole ? 'pin' : 'wall', v: 1.4 }); return; } // 直接飛び込んだ
    const gr = this.h.grad(this.x, this.z), v = Math.hypot(this.vx, this.vy, this.vz), hs = this.speed || 1e-6;
    const ang = Math.atan2(-this.vy, hs) * 180 / Math.PI, soft = s === 'green' || s === 'fringe', dent = Math.tan(clamp(15.4 * (v / 18.6) * Math.pow(Math.max(0, ang) / 44.4, soft ? 0.5 : 1), 0, 27) * Math.PI / 180) * (soft ? 1.7 : 0.85); // グリーンは低い角度の球も受け止める（追い風4mの7番で、転がりは13Yほど。推定）
    let nx = -gr.x - this.vx / hs * dent, ny = 1, nz = -gr.z - this.vz / hs * dent; const n = Math.hypot(nx, ny, nz); nx /= n; ny /= n; nz /= n;
    const vn = -(this.vx * nx + this.vy * ny + this.vz * nz); if (vn <= 0) { this.state = 'roll'; this.vy = 0; return; }
    let tx = this.vx + nx * vn, ty = this.vy + ny * vn, tz = this.vz + nz * vn; const vt = Math.hypot(tx, ty, tz) || 1e-6; tx /= vt; ty /= vt; tz /= vt;
    const e = (vn > 20 ? 0.12 : 0.51 - 0.0375 * vn + 0.000903 * vn * vn) * q.e, slip = vt + this.w;
    const cut = Math.sign(slip) * Math.min(q.mu * (1 + e) * vn, Math.abs(slip) * 2 / 7), nt = vt - cut;
    this.w -= cut * 2.5; this.axis *= 0.4;
    this.vx = tx * nt + nx * vn * e; this.vy = ty * nt + ny * vn * e; this.vz = tz * nt + nz * vn * e;
    if (s === 'bunker') { this.vx *= 0.25; this.vz *= 0.25; }
    this.bounces++; this.landed = true;
    if (this.vy < 0.45 || this.bounces > 9) { // 残ったスピンを転がりに混ぜてから転がす
      this.state = 'roll'; const v1 = this.speed || 1e-6, f = (v1 * 5 - this.w * 2) / 7 / v1; this.vx *= f; this.vz *= f; this.vy = 0;
    }
  }
  run(dt = 1 / 120, max = 60) { while (!this.done && this.t < max) this.step(dt); return this; }
}

// 無風・芯で打ったときの着地点と、止まる目安
function predict(hole, from, opt) {
  const s = new Shot(hole, from, { ...opt, wind: false });
  while (!s.land && !s.done && s.t < 12) s.step(1 / 40);
  const land = s.land || { x: s.x, z: s.z }; s.run(1 / 60, 30);
  return { x: land.x, z: land.z, rest: { x: s.x, z: s.z } };
}

const usable = (club, lie, onGreen) => onGreen ? !!club.putt : lie === 'fringe' ? !club.teeOnly : !club.putt && (!club.teeOnly || lie === 'tee');

function pickClub(hole, pos, mult) {
  const lie = hole.surf(pos.x, pos.z), d = Math.hypot(hole.pin.x - pos.x, hole.pin.z - pos.z);
  if (lie === 'green' || (lie === 'fringe' && d < 14)) return CLUBS[CLUBS.length - 1];
  const need = d - 4 + (hole.height(hole.pin.x, hole.pin.z) - hole.height(pos.x, pos.z)) * 0.9;
  const list = CLUBS.filter(c => usable(c, lie, false) && !c.putt);
  // 深いラフや砂からは、長いクラブを選ばない
  const max = lie === 'deep' ? 'PW' : lie === 'bunker' ? '7I' : lie === 'rough' ? '5W' : list[0].id;
  const from = Math.max(0, list.findIndex(c => c.id === max));
  let best = list[from];
  for (const c of list.slice(from)) if (c.carry * mult * lieOf(lie, c).mul >= need) best = c;
  return best;
}
const puttRange = d => PUTT_RANGE.find(r => r >= d * 1.12) || 45;

// 狙いの初期値。届かないときはフェアウェイの中央へ
function autoAim(hole, pos, club, mult) {
  const d = Math.hypot(hole.pin.x - pos.x, hole.pin.z - pos.z), reach = club.carry * mult * 1.04;
  let t = hole.pin;
  if (!club.putt && reach < d - 12) { const z = pos.z - reach * 0.97; t = { x: hole.centerX(z), z }; }
  return Math.atan2(t.x - pos.x, -(t.z - pos.z));
}
