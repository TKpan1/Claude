// ゴルファー。golfer-data.js の人体（CC0）に骨を入れ、手と足の位置から関節を逆算して動かす。
// 体の座標は、両足の中点が原点、+x がボール側、-z が目標方向。
const makeGolferRig = (T, img) => {
  const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), Q = () => new T.Quaternion();
  const bin = (s, A) => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return new A(u.buffer); };
  const B = Object.fromEntries(GOLFER.bones.map((n, i) => [n, i])), D = GOLFER;

  // ---- メッシュと材質 ----
  const geo = new T.BufferGeometry();
  geo.setAttribute('uv', new T.BufferAttribute(bin(D.uv, Uint16Array), 2, true));
  geo.setAttribute('skinIndex', new T.BufferAttribute(bin(D.si, Uint8Array), 4));
  geo.setAttribute('skinWeight', new T.BufferAttribute(bin(D.sw, Uint8Array), 4, true));
  geo.setIndex(new T.BufferAttribute(bin(D.idx, Uint16Array), 1));
  D.groups.forEach(([, s, n], i) => geo.addGroup(s, n, i));
  const S = 1 / 16000, forms = D.forms.map(f => {
    const p = bin(f.pos, Int16Array), a = new Float32Array(p.length); for (let i = 0; i < p.length; i++) a[i] = p[i] * S;
    return { pos: new T.BufferAttribute(a, 3), nor: new T.BufferAttribute(bin(f.nor, Int8Array), 3, true), J: f.joints.map(j => V(...j)), grip: f.grip.map(j => V(...j)), hand: f.hand.map(j => V(...j)) };
  });
  const std = o => new T.MeshStandardMaterial({ roughness: 0.85, envMapIntensity: 0.9, ...o }), cloth = img('cloth-n', false);
  const nrm = k => ({ normalMap: cloth, normalScale: new T.Vector2(k, k) });
  const m = {
    skin: std({ map: img('skin1'), roughness: 0.52 }), glove: std({ color: '#f3f2ee', roughness: 0.6 }), shirt: std({ ...nrm(1.5), roughness: 0.9, side: T.DoubleSide }), collar: std({ roughness: 0.9, side: T.DoubleSide }),
    pants: std({ ...nrm(1.25), roughness: 0.92, side: T.DoubleSide }), shoe: std({ map: img('shoe'), roughness: 0.45 }), eye: std({ map: img('eye'), roughness: 0.12 }),
    brow: std({ map: img('brow'), alphaTest: 0.35, side: T.DoubleSide }), lash: std({ map: img('lash'), alphaTest: 0.4, side: T.DoubleSide, color: '#222' }), hair: std({ map: img('hair'), alphaTest: 0.42, side: T.DoubleSide, roughness: 0.6 }), cap: std({ roughness: 0.82, side: T.DoubleSide }),
  };
  // 帽子の縫い目
  const cc = document.createElement('canvas'); cc.width = 768; cc.height = 256; const cg = cc.getContext('2d'); cg.fillStyle = '#fff'; cg.fillRect(0, 0, 768, 256);
  for (let i = 0; i < 6; i++) { const x = i * 128; cg.fillStyle = 'rgba(0,0,0,.34)'; cg.fillRect(x - 1, 0, 2, 128); cg.fillRect(x + 766, 0, 2, 128); cg.fillStyle = 'rgba(0,0,0,.12)'; cg.fillRect(x - 6, 0, 1, 128); cg.fillRect(x + 6, 0, 1, 128); cg.fillStyle = 'rgba(0,0,0,.2)'; cg.beginPath(); cg.arc(x + 64, 52, 2.2, 0, 7); cg.fill(); }
  cg.fillStyle = 'rgba(0,0,0,.16)'; cg.fillRect(0, 118, 768, 2); for (const y of [142, 150, 158, 166, 174, 182]) cg.fillRect(0, y, 768, 1);
  cg.fillStyle = 'rgba(20,24,20,.5)'; cg.fillRect(0, 196, 768, 60);
  m.cap.map = new T.CanvasTexture(cc); m.cap.map.colorSpace = T.SRGBColorSpace; m.cap.map.wrapS = T.RepeatWrapping;
  // 肌は光が少し回り込む
  m.skin.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n#if NUM_DIR_LIGHTS > 0\nfloat wr=clamp((dot(normal,directionalLights[0].direction)+.35)/1.35,0.,1.)-saturate(dot(normal,directionalLights[0].direction));reflectedLight.directDiffuse+=wr*directionalLights[0].color*vec3(.20,.09,.055)*diffuseColor.rgb;\n#endif'); };

  const root = new T.Group(), rig = new T.Group(); root.rotation.order = 'YXZ'; root.add(rig);
  const bones = GOLFER.bones.map(() => { const b = new T.Bone(); rig.add(b); return b; }), inv = bones.map(() => new T.Matrix4());
  const body = new T.SkinnedMesh(geo, D.groups.map(([n]) => m[n])); rig.add(body); body.castShadow = body.receiveShadow = true; body.frustumCulled = false;
  const skel = new T.Skeleton(bones, inv);
  let F = null, J = null, L = null;
  const at = n => J[B[n]];
  function form(i) {
    F = forms[i]; J = F.J; geo.setAttribute('position', F.pos); geo.setAttribute('normal', F.nor); J.forEach((j, k) => inv[k].makeTranslation(-j.x, -j.y, -j.z)); body.bind(skel, new T.Matrix4());
    const seg = (a, b) => at(a).distanceTo(at(b)); L = { ua: seg('upperarm01.L', 'lowerarm01.L'), la: seg('lowerarm01.L', 'wrist.L'), th: seg('upperleg01.L', 'lowerleg01.L'), sh: seg('lowerleg01.L', 'foot.L') };
  }

  // ---- 逆算 ----
  const X = V(1, 0, 0), Y = V(0, 1, 0), Z = V(0, 0, 1), m1 = new T.Matrix4(), m2 = new T.Matrix4();
  // 二つの向き（主軸 a と、それに直交させる b）の組から、元の姿勢 → 新しい姿勢の回転を出す
  const frame = (M, a, b) => { const x = a.clone().normalize(), y = b.clone().addScaledVector(x, -b.dot(x)).normalize(), z = V().crossVectors(x, y); return M.makeBasis(x, y, z); };
  const turn = (a0, b0, a1, b1) => { frame(m1, a0, b0); frame(m2, a1, b1); return Q().setFromRotationMatrix(m2.multiply(m1.transpose())); };
  const put = (n, p, q) => { const b = bones[B[n]]; b.position.copy(p); b.quaternion.copy(q); };
  function limb(A, C, l1, l2, pole) { // 根もと A と先 C から、ひじ・ひざの位置
    const ac = C.clone().sub(A), d = Math.min(ac.length(), (l1 + l2) * 0.9995), u = ac.normalize(), k = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - k * k));
    const p = pole.clone().addScaledVector(u, -pole.dot(u)).normalize(); return { e: A.clone().addScaledVector(u, k).addScaledVector(p, h), p, u };
  }
  const bend = (a, e, c) => { const u = at(c).clone().sub(at(a)).normalize(), v = at(e).clone().sub(at(a)); return v.addScaledVector(u, -v.dot(u)).normalize(); }; // 元の姿勢でひじが張り出す向き

  // ---- スイングの形。H=握りの位置、d=シャフトの向き、t=トウの向き ----
  const K = (at, H, d, t, o) => ({ at, H, d, t, ...o });
  // hip/sh=腰と肩の回転、lp/ls=骨盤と背骨の前傾、sb=右への側屈、px/py/pz=骨盤のずれ、heel=右かかと、hd=頭の回転、lk=左ひざ
  const ADDR = { hip: 0.02, sh: 0.02, lp: 0.42, ls: 0.70, sb: 0.15, px: -0.125, py: -0.04, pz: 0, heel: 0, hd: 0, lk: 0 };
  const BACK = club => [
    K(0, club.H.slice(), null, null, ADDR),
    K(-0.32, [0.30, 0.70, 0.50], [0.05, 0.02, 1], [0, 1, 0], { hip: -0.28, sh: -0.78, lp: 0.42, ls: 0.70, sb: 0, px: -0.125, py: -0.04, pz: 0.02, heel: 0, hd: -0.08, lk: 0.2 }),
    K(-0.62, [0.24, 1.16, 0.74], [-0.38, 0.88, 0.12], [-0.12, -0.12, -1], { hip: -0.52, sh: -1.22, lp: 0.42, ls: 0.70, sb: -0.05, px: -0.125, py: -0.04, pz: 0.03, heel: 0, hd: -0.16, lk: 0.5 }),
    K(-1, [-0.12, 1.60, 0.46], [0.22, 0.22, -1], [-0.42, -0.86, -0.25], { hip: -0.78, sh: -1.62, lp: 0.42, ls: 0.68, sb: -0.10, px: -0.12, py: -0.035, pz: 0.03, heel: 0, hd: -0.24, lk: 0.8 }),
  ];
  const DOWN = club => [
    K(-1, [-0.12, 1.60, 0.46], [0.22, 0.22, -1], [-0.42, -0.86, -0.25], { hip: -0.78, sh: -1.62, lp: 0.42, ls: 0.68, sb: -0.10, px: -0.12, py: -0.035, pz: 0.03, heel: 0, hd: -0.24, lk: 0.8 }),
    K(-0.62, [0.14, 1.12, 0.62], [-0.60, 0.72, -0.10], [-0.15, 0, -1], { hip: -0.12, sh: -1.02, lp: 0.44, ls: 0.70, sb: 0.12, px: -0.13, py: -0.06, pz: -0.05, heel: 0.05, hd: -0.2, lk: 0.2 }),
    K(-0.3, [0.28, 0.66, 0.26], [-0.12, -0.02, 1], [0.1, 1, 0], { hip: 0.28, sh: -0.42, lp: 0.42, ls: 0.70, sb: 0.24, px: -0.13, py: -0.05, pz: -0.09, heel: 0.16, hd: -0.12, lk: 0 }),
    K(0, [club.H[0] + 0.02, club.H[1] + 0.05, club.H[2] - 0.12], null, null, { hip: 0.66, sh: 0.30, lp: 0.36, ls: 0.66, sb: 0.34, px: -0.11, py: -0.03, pz: -0.12, heel: 0.3, hd: -0.05, lk: -0.1 }),
    K(0.25, [0.30, 0.76, -0.60], [0.06, -0.06, -1], [-0.2, 1, 0], { hip: 1.0, sh: 0.92, lp: 0.26, ls: 0.54, sb: 0.36, px: -0.09, py: -0.02, pz: -0.14, heel: 0.45, hd: 0.15, lk: -0.1 }),
    K(0.52, [0.10, 1.26, -0.70], [-0.40, 0.86, -0.30], [-0.1, 0.3, 1], { hip: 1.28, sh: 1.45, lp: 0.12, ls: 0.30, sb: 0.26, px: -0.07, py: -0.01, pz: -0.16, heel: 0.7, hd: 0.7, lk: -0.1 }),
    K(1, [-0.26, 1.56, -0.26], [0.72, -0.36, 0.62], [0.3, -0.8, -0.5], { hip: 1.50, sh: 1.92, lp: 0.02, ls: 0.02, sb: 0.08, px: -0.06, py: -0.005, pz: -0.17, heel: 1, hd: 1.45, lk: -0.1 }),
  ];
  const lp3 = (P, i, t, f) => { const g = j => f(P[clamp(j, 0, P.length - 1)]), a = g(i - 1), b = g(i), c = g(i + 1), d = g(i + 2), n = i > 0 ? P[i - 1].at : P[i].at, e = P[Math.min(P.length - 1, i + 2)].at, h = P[i + 1].at - P[i].at; // 間隔の違いをならした三次補間
    const r = b.map ? b : [b], A = a.map ? a : [a], C = c.map ? c : [c], E = d.map ? d : [d]; const out = r.map((v, k) => { const m0 = i > 0 ? (C[k] - A[k]) / (P[i + 1].at - n) * h : (C[k] - v), m1 = i + 2 < P.length ? (E[k] - v) / (e - P[i].at) * h : (C[k] - v), t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * v + (t3 - 2 * t2 + t) * m0 + (3 * t2 - 2 * t3) * C[k] + (t3 - t2) * m1; }); return b.map ? out : out[0]; };

  // クラブごとの立ち方。D=ボールまでの距離、z=ボールより右に体の中心を置く量、w=足幅の半分
  const SETUP = { wood: { D: 0.90, z: 0.16, w: 0.27, H: [0.40, 0.56, 0.02] }, iron: { D: 0.74, z: 0.03, w: 0.22, H: [0.33, 0.52, -0.03] }, wedge: { D: 0.65, z: 0.0, w: 0.18, H: [0.30, 0.50, -0.05] }, putt: { D: 0.44, z: 0.05, w: 0.15, H: [0.22, 0.69, -0.02] } };
  const tw = { L: -0.35, R: 0.55 }; // シャフトのまわりに手を回す量（V字が右肩を指す向き）
  let kind = 'iron', setup = SETUP.iron, shaft = 0.9, keysB = null, keysD = null;

  // ---- クラブ ----
  const metal = std({ color: '#c3c8cc', metalness: 1, roughness: 0.28, envMapIntensity: 1.2 }), graphite = std({ color: '#1b1d21', roughness: 0.32, metalness: 0.3 }), rubber = std({ color: '#1a1b1d', roughness: 0.95 }), gloss = std({ color: '#121418', roughness: 0.16, metalness: 0.35, envMapIntensity: 1.3 });
  const club = new T.Group(); rig.add(club);
  const me = (g, mt, x = 0, y = 0, z = 0) => { const o = new T.Mesh(g, mt); o.position.set(x, y, z); o.castShadow = true; return o; };
  const grip = me(new T.CylinderGeometry(0.0135, 0.0095, 0.27, 14).translate(0, -0.075, 0), rubber), rod = me(new T.CylinderGeometry(0.0062, 0.0045, 1, 10).translate(0, -0.5, 0), metal); club.add(grip, rod);
  const outline = (pts, depth, bevel = 0.0015) => { const s = new T.Shape(); pts.forEach(([x, y], i) => i ? s.lineTo(x, y) : s.moveTo(x, y)); return new T.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 6 }).translate(0, 0, -depth / 2); };
  const heads = { wood: new T.Group(), iron: new T.Group(), wedge: new T.Group(), putt: new T.Group() };
  { // ドライバー：洋なし形の丸いヘッドに、平らなフェース
    const g = new T.SphereGeometry(1, 36, 24), p = g.attributes.position; for (let i = 0; i < p.count; i++) { let x = p.getX(i), y = p.getY(i), z = p.getZ(i); const back = Math.max(0, z), w = 1 - 0.28 * back * back; z = Math.max(z, -0.62); x *= w; y = y > 0 ? y * (0.95 - 0.35 * back) : y * 0.62; p.setXYZ(i, x * 0.062 + 0.046, y * 0.036 + 0.026, z * 0.064 + 0.032); }
    g.computeVertexNormals(); heads.wood.add(me(g, gloss), me(new T.CylinderGeometry(0.0085, 0.010, 0.05, 14), gloss, 0.002, 0.05, 0));
    const f = me(outline([[0.004, 0.006], [0.03, 0.001], [0.07, 0.003], [0.096, 0.02], [0.094, 0.04], [0.06, 0.056], [0.02, 0.052], [0.004, 0.034]], 0.001), std({ color: '#5a6067', metalness: 0.9, roughness: 0.4 }), 0, 0, -0.0085); heads.wood.add(f);
  }
  for (const [k, w, loft] of [['iron', 1, 0.5], ['wedge', 1.1, 0.95]]) { // アイアン：ヒールが低く、トウが高い刃
    const h = heads[k], b = me(outline([[0.006, 0.0], [0.06, -0.002], [0.076, 0.006], [0.081, 0.028], [0.076, 0.05], [0.066, 0.055], [0.012, 0.029], [0.002, 0.026]].map(([x, y]) => [x * w, y * w]), 0.006), metal); b.rotation.x = loft; b.position.y = 0.004; h.add(b, me(new T.CylinderGeometry(0.0062, 0.0068, 0.06, 12), metal, 0.001, 0.045, 0.004)); h.add(me(new T.BoxGeometry(0.066 * w, 0.013, 0.017), metal, 0.036 * w, 0.004, 0.006));
  }
  heads.putt.add(me(new T.BoxGeometry(0.108, 0.026, 0.022), metal, 0.03, 0.014, 0), me(new T.BoxGeometry(0.03, 0.01, 0.05), std({ color: '#2a2d31', metalness: 0.8, roughness: 0.35 }), 0.03, 0.008, 0.034), me(new T.BoxGeometry(0.002, 0.001, 0.05), std({ color: '#fff' }), 0.03, 0.0137, 0.034), me(new T.CylinderGeometry(0.005, 0.005, 0.05, 10), metal, 0.0, 0.045, 0));
  Object.values(heads).forEach(h => club.add(h));
  const headAt = () => V(setup.D - (kind === 'putt' ? 0.03 : 0.045), 0.006, -setup.z + (kind === 'putt' ? 0.052 : 0.042)); // ボールのすぐ後ろ
  function setClub(k) {
    kind = k; setup = SETUP[k]; for (const n in heads) heads[n].visible = n === k; rod.material = k === 'wood' ? graphite : metal;
    // 腕の届く所に手を置き直しながら、ヘッドがちょうどボールの後ろに来る長さと角度を決める
    const h = headAt(), aim = (k, o) => { for (let i = 0; i < 4; i++) { const d = h.clone().sub(V(...k.H)).normalize(); k.d = d.toArray(); k.t = X.clone().addScaledVector(d, -d.x).normalize().toArray(); apply(k.H, k.d, k.t, k); k.H = club.position.toArray(); } return h.distanceTo(club.position); };
    keysB = BACK(setup); keysD = DOWN(setup); if (k !== 'putt') { shaft = aim(keysB[0]); const im = keysD[3], H = im.H.slice(); aim(im); const v = V(...im.H).sub(h).setLength(shaft).add(h); im.H = v.toArray(); im.d = h.clone().sub(v).normalize().toArray(); } else shaft = h.distanceTo(V(...setup.H));
    rod.scale.y = shaft; for (const n in heads) heads[n].position.y = -shaft; rig.position.set(-setup.D, 0, setup.z);
  }

  // ---- 一枚の姿勢 ----
  const SP = ['spine05', 'spine04', 'spine03', 'spine02', 'spine01'];
  function apply(H, d, t, o) {
    const G = V(...H); d = V(...d).normalize(); t = V(...t); t.addScaledVector(d, -t.dot(d)).normalize();
    const tilt = (lean, side, tw) => Q().setFromAxisAngle(Z, -lean).multiply(Q().setFromAxisAngle(X, side)).multiply(Q().setFromAxisAngle(Y, tw));
    // 骨盤と背骨
    const r0 = at('root'), rp = V(r0.x + o.px, r0.y + o.py, o.pz), pos = {}, rq = {}; pos.root = rp; rq.root = tilt(o.lp, o.sb * 0.3, o.hip); put('root', rp, rq.root);
    let pn = 'root'; SP.forEach((n, i) => { const k = (i + 1) / 5, q = tilt(lerp(o.lp, o.ls, k), o.sb * lerp(0.3, 1, k), lerp(o.hip, o.sh, k)); pos[n] = at(n).clone().sub(at(pn)).applyQuaternion(rq[pn]).add(pos[pn]); rq[n] = q; put(n, pos[n], q); pn = n; });
    const chain = (n, par, q) => { pos[n] = at(n).clone().sub(at(par)).applyQuaternion(rq[par]).add(pos[par]); rq[n] = q; put(n, pos[n], q); };
    const hq = tilt(o.gaze ?? lerp(0.98, 0.1, smooth(0.35, 1.2, o.hd)), o.sb * 0.35, o.hd); chain('neck01', 'spine01', rq.spine01.clone().slerp(hq, 0.45)); chain('head', 'neck01', hq);
    // 手。クラブの向きに合わせて握り、左腕が届く所まで寄せる
    const f = V().crossVectors(d, t).negate(); // フェースの向き（構えで目標方向）
    const free = o.rh && V(...o.rh); // 右手をクラブから離して、手首をここへ持っていく
    const [cl, al, nl, cr, ar, nr] = F.grip, ql = turn(al, nl, d, f.clone().negate().applyAxisAngle(d, tw.L)), qr = turn(ar, nr, d, f.clone().applyAxisAngle(d, tw.R)), GAP = 0.055;
    const wl0 = at('wrist.L').clone().sub(cl).applyQuaternion(ql), wr0 = at('wrist.R').clone().sub(cr).applyQuaternion(qr).addScaledVector(d, GAP); if (free) wr0.copy(free).sub(G);
    for (const s of ['L', 'R']) { // 肩甲骨は腕を上げる・伸ばす側へ少し動く
      const q = rq.spine01.clone(), c = 'clavicle.' + s; chain(c, 'spine01', q); const sh = at('upperarm01.' + s).clone().sub(at(c)).applyQuaternion(q), w = (s === 'L' ? wl0 : wr0).clone().add(G).sub(pos[c]).normalize(), u = sh.clone().normalize(), ax = V().crossVectors(u, w), a = Math.asin(clamp(ax.length(), 0, 1)); if (a > 0.01) q.premultiply(Q().setFromAxisAngle(ax.normalize(), a * (s === 'R' ? 0.42 : 0.26))); chain(c, 'spine01', q); chain('upperarm01.' + s, c, Q());
    }
    const R = (L.ua + L.la) * 0.988; for (let i = 0; i < 6; i++) for (const [s, w] of free ? [['L', wl0]] : [['L', wl0], ['R', wr0]]) { const v = G.clone().add(w).sub(pos['upperarm01.' + s]), n = v.length(); if (n > R) G.addScaledVector(v, -(n - R) / n); }
    for (let [s, w, qh, side] of [['L', wl0, ql, -1], ['R', wr0, qr, 1]]) {
      const own = free && side > 0, A = pos['upperarm01.' + s], C = own ? free.clone() : G.clone().add(w); if (own) { const v = C.clone().sub(A), n = v.length(); if (n > R) C.copy(A).addScaledVector(v, R / n); } const pole = own ? V(...o.elbow) : V(-0.35, -1, side * 0.35).lerp(V(0, 0, side).applyQuaternion(rq.spine01).add(V(0, -0.6, 0)), 0.45), { e, p } = limb(A, C, L.ua, L.la, pole), p0 = bend('upperarm01.' + s, 'lowerarm01.' + s, 'wrist.' + s);
      const u0 = at('lowerarm01.' + s).clone().sub(at('upperarm01.' + s)), l0 = at('wrist.' + s).clone().sub(at('lowerarm01.' + s)), u1 = e.clone().sub(A), l1 = C.clone().sub(e); if (own) qh = turn(F.hand[1], ar, l1, V(...o.thumb));
      const qu = turn(u0, p0, u1, p), q1 = turn(l0, p0, l1, p), fit = Q().setFromUnitVectors(l0.clone().applyQuaternion(qh).normalize(), l1.clone().normalize()).multiply(qh);
      const sw = Q().setFromUnitVectors(u0.clone().applyQuaternion(rq.spine01).normalize(), u1.clone().normalize()).multiply(rq.spine01);
      put('upperarm01.' + s, A, sw.clone().slerp(qu, 0.45)); put('upperarm02.' + s, at('upperarm02.' + s).clone().sub(at('upperarm01.' + s)).applyQuaternion(qu).add(A), sw.slerp(qu, 0.85));
      put('lowerarm01.' + s, e, q1.clone().slerp(fit, 0.25)); put('lowerarm02.' + s, at('lowerarm02.' + s).clone().sub(at('lowerarm01.' + s)).applyQuaternion(q1).add(e), q1.slerp(fit, 0.7)); put('wrist.' + s, C, qh);
    }
    club.position.copy(G); club.quaternion.setFromRotationMatrix(m1.makeBasis(t, d.clone().negate(), V().crossVectors(t, d.clone().negate())));
    // 脚。左足は踏んだまま、右足はつま先を軸にかかとが上がる
    for (const [s, side] of [['L', -1], ['R', 1]]) {
      const hip = 'upperleg01.' + s, kn = 'lowerleg01.' + s, an = 'foot.' + s, toe = 'toe1-1.' + s, up = side > 0 ? o.heel : 0; chain(hip, 'root', Q());
      const flare = side < 0 ? 0.30 : -0.10, qf = Q().setFromAxisAngle(Y, flare + (side > 0 ? up * 1.0 : 0)).multiply(Q().setFromAxisAngle(Z, -up * 1.0)), base = V(at(an).x, at(an).y, side * setup.w);
      const t0 = at(toe).clone().sub(at(an)), tp = base.clone().add(t0.clone().applyAxisAngle(Y, flare)), C = tp.clone().sub(t0.clone().applyQuaternion(qf)); C.z -= up * 0.05;
      const dir = V(1, 0, side * 0.16).applyAxisAngle(Y, o.hip * (side > 0 ? 0.55 : 0.4) + (side < 0 ? -o.lk * 0.45 : 0)), { e, p } = limb(pos[hip], C, L.th, L.sh, dir), p0 = bend(hip, kn, an);
      const u0 = at(kn).clone().sub(at(hip)), l0 = at(an).clone().sub(at(kn)); put(hip, pos[hip], turn(u0, p0, e.clone().sub(pos[hip]), p)); put(kn, e, turn(l0, p0, C.clone().sub(e), p));
      put(an, C, qf); put(toe, tp.clone().setZ(tp.z - up * 0.05), Q().setFromAxisAngle(Y, flare + (side > 0 ? up * 1.0 : 0)));
    }
  }
  const NUM = ['hip', 'sh', 'lp', 'ls', 'sb', 'px', 'py', 'pz', 'heel', 'hd', 'lk'];
  // s: -1=トップ 0=構え 1=フィニッシュ。down は切り返してから
  function pose(s, down) {
    if (kind === 'putt') { // 肩の振り子
      const a = s * 0.42, H0 = V(...setup.H), piv = V(0.30, 1.22, -0.02), h = H0.clone().sub(piv).applyAxisAngle(X, a).add(piv), h0 = headAt().sub(H0).normalize(), d = h0.clone().applyAxisAngle(X, a), t = X.clone().addScaledVector(h0, -h0.x).normalize().applyAxisAngle(X, a);
      return apply(h.toArray(), d.toArray(), t.toArray(), { ...ADDR, lp: 0.55, ls: 0.86, px: -0.19, sb: 0.03 + a * 0.35, sh: s * 0.10, hip: 0, gaze: 1.35, hd: s > 0.5 ? (s - 0.5) * 0.7 : 0 });
    }
    const P = s > 0 || down ? keysD : keysB, x = s > 0 || down ? s : -s, A = P === keysB ? P.map(k => ({ ...k, at: -k.at })) : P; let i = 0; while (i < A.length - 2 && x > A[i + 1].at) i++;
    const u = clamp((x - A[i].at) / (A[i + 1].at - A[i].at), 0, 1), o = {}; for (const n of NUM) o[n] = lp3(A, i, u, k => k[n]); apply(lp3(A, i, u, k => k.H), lp3(A, i, u, k => k.d), lp3(A, i, u, k => k.t), o);
  }
  // ---- 決めたあとの喜び。左手にクラブを提げて、右の拳を握る。t は秒、big は拳を突き上げる ----
  const UP = { hip: 0, sh: 0.05, lp: 0.05, ls: 0.06, sb: 0, px: -0.075, py: -0.008, pz: 0, heel: 0, hd: 0, lk: 0, gaze: 0.06 }, HIT = { ...UP, hip: 0.10, sh: 0.26, lp: 0.20, ls: 0.30, px: -0.115, py: -0.045, gaze: 0.16 };
  const PUMP = [ // at, 右手首, ひじの向き, 親指の向き, 体の沈み（0=立つ 1=力をこめる）
    [0, [0.10, 0.88, 0.30], [-1, -0.5, 0.3], [1, 0, -0.2], 0], [0.24, [0.36, 1.02, 0.27], [-0.4, -1, 0.5], [1, 0.5, 0], 0.25], [0.42, [0.25, 1.52, 0.36], [0.2, -1, 0.7], [1, 0.15, 0.25], 0.2], [0.58, [0.27, 1.24, 0.40], [-0.5, -1, 0.8], [1, 0.1, 0.3], 1], [0.86, [0.26, 1.36, 0.38], [-0.3, -1, 0.8], [1, 0.1, 0.3], 0.6], [1.0, [0.27, 1.25, 0.40], [-0.5, -1, 0.8], [1, 0.1, 0.3], 1], [1.7, [0.26, 1.28, 0.39], [-0.4, -1, 0.8], [1, 0.1, 0.3], 0.6], [2.6, [0.20, 1.02, 0.33], [-0.8, -1, 0.3], [1, 0.6, 0], 0.1]];
  const RAISE = [[0, [0.10, 0.88, 0.30], [-1, -0.5, 0.3], [1, 0, -0.2], 0], [0.22, [0.34, 1.06, 0.26], [-0.4, -1, 0.5], [-0.2, 1, 0], 0.7], [0.5, [0.10, 1.96, 0.24], [0.5, -0.2, 1], [-1, 0, -0.2], 0], [0.72, [0.14, 1.88, 0.25], [0.5, -0.2, 1], [-1, 0, -0.2], 0.12], [0.95, [0.10, 1.97, 0.24], [0.5, -0.2, 1], [-1, 0, -0.2], 0], [1.9, [0.12, 1.94, 0.25], [0.5, -0.2, 1], [-1, 0, -0.2], 0.05], [2.8, [0.28, 1.26, 0.27], [-0.5, -1, 0.35], [-0.6, 1, 0], 0.3]];
  function cheer(t, big) {
    const K = big ? RAISE : PUMP, i = Math.max(0, K.findIndex((k, j) => j === K.length - 1 || t < K[j + 1][0])), a = K[i], b = K[Math.min(i + 1, K.length - 1)], u = b === a ? 0 : smooth(0, 1, clamp((t - a[0]) / (b[0] - a[0]), 0, 1)), mix = (p, q) => p.map((v, j) => lerp(v, q[j], u)), k = lerp(a[4], b[4], u), o = {};
    for (const n in UP) o[n] = lerp(UP[n], HIT[n], k); if (big) { const r = smooth(0.25, 0.5, t) * (1 - smooth(2, 2.8, t)); o.gaze -= r * 0.22; o.ls -= r * 0.10; o.sb -= r * 0.05; } o.py += Math.sin(Math.max(0, t) * 2.2) * 0.002;
    const s = J[B['upperarm01.R']].y / 1.45; o.rh = mix(a[1], b[1]).map(v => v * s); o.elbow = mix(a[2], b[2]); o.thumb = mix(a[3], b[3]);
    const H = [0.13 * s, 0.80 * s - k * 0.03, -0.31 * s], dy = clamp((H[1] - 0.05) / shaft, 0, 0.96), h = Math.sqrt(1 - dy * dy); apply(H, [h * 0.94, -dy, -h * 0.34], [-0.34, 0, -0.94], o);
  }
  form(2); setClub('iron');
  const wrists = () => ['L', 'R'].map(s => { const d = V().subVectors(bones[B['wrist.' + s]].position, bones[B['lowerarm01.' + s]].position).normalize(), g = F.grip[s === 'L' ? 0 : 3], q = bones[B['wrist.' + s]].quaternion, h = (s === 'L' ? F.hand[0] : F.hand[1]).clone().applyQuaternion(q); return Math.round(d.angleTo(h) * 57.3); }); // 手首の折れ角（検証用）
  return { root, rig, m, form, setClub, pose, cheer, club, bones, body, wrists, tw };
};
