// 3D の見た目。Three.js (r160) を使う。
const PAL = [
  { top: '#4c93d6', hor: '#f3e3d6', sun: '#fff1dc', sunI: 3.3, amb: 1.5, dir: [0.7, 0.5, 0.5], rough: '#5c8a3c', deep: '#4a7434', fair: '#79a94c', green: '#86b857', tree: ['#ff9dbb', '#ffb9cd', '#f98bad', '#ffd0dc'], pine: '#3f6a3e', leaf: '#ffdbe4', hill: ['#a9bccb', '#84a3a0', '#5f8464'], cloud: 0.74 },
  { top: '#2c7bcb', hor: '#dcebf3', sun: '#fff8ea', sunI: 3.5, amb: 1.45, dir: [-0.5, 0.9, 0.4], rough: '#4b7d34', deep: '#3b692c', fair: '#669b40', green: '#77ad4d', tree: ['#5f9439', '#6fa345', '#4f8433', '#82b04e'], pine: '#2f5e36', leaf: '#cfe3a0', hill: ['#9fbfd2', '#6f99a0', '#4a7855'], cloud: 0.7 },
  { top: '#1c68bd', hor: '#d8e8f2', sun: '#fffdf6', sunI: 3.8, amb: 1.4, dir: [0.35, 1, 0.3], rough: '#3e6f2e', deep: '#315c27', fair: '#588d38', green: '#69a045', tree: ['#3a6f2c', '#467c33', '#2f6227', '#54883a'], pine: '#274f2f', leaf: '#ffffff', hill: ['#93b6cf', '#5f8c98', '#3c6a48'], cloud: 0.86 },
  { top: '#3a7fc0', hor: '#f2ead2', sun: '#fff0d2', sunI: 3.5, amb: 1.4, dir: [-0.8, 0.6, 0.2], rough: '#6d8038', deep: '#5a6d31', fair: '#7f9d43', green: '#86aa4e', tree: ['#7f8f3a', '#96983f', '#637f34', '#aca04a'], pine: '#355a34', leaf: '#dccf86', hill: ['#aebfc6', '#8b9f8f', '#66805a'], cloud: 0.68 },
  { top: '#4579b4', hor: '#f8d9ae', sun: '#ffdcaa', sunI: 3.6, amb: 1.3, dir: [0.9, 0.42, 0.1], rough: '#7c7a3b', deep: '#666633', fair: '#82973f', green: '#86a94b', tree: ['#b5452a', '#c9702e', '#9c3324', '#d19a39'], pine: '#43592f', leaf: '#d8692f', hill: ['#b9b3bb', '#a48d80', '#8a6748'], cloud: 0.62 },
  { top: '#5a72b0', hor: '#fbcba6', sun: '#ffcfa0', sunI: 3.3, amb: 1.45, dir: [-0.8, 0.3, -0.55], rough: '#9a8d5e', deep: '#82774f', fair: '#9c9c5d', green: '#8fa85a', tree: ['#7d6450', '#8d735a', '#6d5a4b', '#9c8465'], pine: '#3a5641', leaf: '#fff6e6', hill: ['#aca5c0', '#8f8a9c', '#736e6c'], cloud: 0.8 },
];
const HAIR = ['#2b1d16', '#2b1d16', '#2b1d16', '#2b1d16', '#5b5552', '#e9e6df'];
const SIZE = [0.72, 0.94, 1, 1, 1, 0.96];
const WEAR = {
  start: ['#ffd23f', '#3c6fb5', '#e5402a'], elite: ['#ffffff', '#1d2f57', '#1d2f57'], club: ['#7fc6e8', '#f1efe6', '#ffffff'], range: ['#f08a2b', '#4b5563', '#f08a2b'],
  protest: ['#e5402a', '#f1efe6', '#ffffff'], univ: ['#20356b', '#d9d2bd', '#20356b'], sales: ['#cfe0ee', '#3a3f4a', '#ffffff'], caddie: ['#f3f1ea', '#2f7a4d', '#2f7a4d'],
  tour: ['#d8262c', '#17181c', '#17181c'], qt: ['#3f7fc0', '#e9e4d3', '#ffffff'], lesson: ['#f4a9b8', '#ffffff', '#ffffff'], compe: ['#8a5fb0', '#d9cfae', '#f3f1ea'], greens: ['#8a8f4a', '#5b4a35', '#d9b44a'],
  major: ['#f6c61d', '#1f2a44', '#ffffff'], king: ['#17181c', '#ffffff', '#d8262c'], champ: ['#2f7a4d', '#e6dfc8', '#ffffff'], keeper: ['#f1efe6', '#7a5a3a', '#7a5a3a'],
  legend: ['#1f5c46', '#f6f1e2', '#f6f1e2'], senior: ['#e46a4a', '#e6dfc8', '#ffffff'], month: ['#7aa7c7', '#8a7a5c', '#f3f1ea'], grand: ['#ffd23f', '#5b6472', '#e5402a'],
};

const View = (() => {
  const T = THREE, V = (x, y, z) => new T.Vector3(x, y, z), C = h => new T.Color(h);
  let R, scene, cam, scope, sun, hemi, sky, ring, hole, pal, course, ball, trail, blob, mark, golfer, flag, dots, petals, tufts, greenMap;
  const uni = { uTime: { value: 0 }, uWind: { value: new T.Vector2() } };
  const camPos = V(0, 3, 8), camAt = V(0, 1, 0); let camSnap = true, ground = null;
  const trailPts = [];
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const lam = (color, o) => new T.MeshLambertMaterial({ color, ...o });
  const mesh = (g, m, x = 0, y = 0, z = 0) => { const o = new T.Mesh(g, m); o.position.set(x, y, z); return o; };
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const tex = c => { const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t; };

  function init(el) {
    R = new T.WebGLRenderer({ canvas: el, antialias: true, powerPreference: 'high-performance' });
    ratio = Math.min(devicePixelRatio || 1, 2); R.setPixelRatio(ratio);
    R.shadowMap.enabled = true; R.shadowMap.type = T.PCFSoftShadowMap;
    R.toneMapping = T.ACESFilmicToneMapping; R.toneMappingExposure = 0.92;
    scene = new T.Scene();
    cam = new T.PerspectiveCamera(50, 1, 0.1, 2400);
    scope = new T.PerspectiveCamera(13, 1, 1, 2400);
    hemi = new T.HemisphereLight('#ffffff', '#7a8a50', 1); scene.add(hemi);
    sun = new T.DirectionalLight('#fff', 2.5); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 1, far: 80 }); sun.shadow.bias = -0.0015; sun.shadow.normalBias = 0.03;
    scene.add(sun, sun.target);

    sky = mesh(new T.SphereGeometry(1900, 32, 16), new T.ShaderMaterial({
      side: T.BackSide, depthWrite: false, fog: false, toneMapped: false,
      uniforms: { top: { value: C('#fff') }, hor: { value: C('#fff') }, sunC: { value: C('#fff') }, sunD: { value: V(0, 1, 0) }, cov: { value: 0.5 }, uTime: uni.uTime, uWind: uni.uWind },
      vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec3 d;uniform vec3 top,hor,sunC,sunD;uniform float cov,uTime;uniform vec2 uWind;
        float h2(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
        float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
        float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*n2(p);p=mat2(1.6,1.2,-1.2,1.6)*p+3.1;a*=.5;}return s;}
        void main(){vec3 n=normalize(d),L=normalize(sunD);float h=max(n.y,0.);vec3 c=mix(hor,top,pow(smoothstep(0.,.6,h),.62));
          float s=max(dot(n,L),0.);c+=sunC*(pow(s,700.)*1.6+pow(s,40.)*.22+pow(s,6.)*.1);
          if(n.y>.012){vec2 q=n.xz/(n.y+.16)*1.25+uWind*uTime*.0012;float f=fbm(q),e=fbm(q*2.7+f*1.4);float m=f*.72+e*.36;
            float a=smoothstep(.74-cov*.42,.98-cov*.3,m)*smoothstep(.012,.13,n.y);
            float g=fbm(q+L.xz*.11)*.72+e*.36;float lit=clamp(.62+(m-g)*4.2,0.,1.);
            vec3 k=mix(mix(top,vec3(.62,.66,.74),.62),mix(vec3(1.),sunC,.35)*1.02,lit);c=mix(c,k,a*.93);}
          gl_FragColor=vec4(min(c,1.),1.);\n#include <colorspace_fragment>\n}`,
    }));
    sky.renderOrder = 2; scene.add(sky); // 地面や木を描いたあと、見えている所だけ空を塗る

    ball = mesh(new T.SphereGeometry(0.045, 20, 14), new T.MeshStandardMaterial({ color: '#fff', roughness: 0.35, emissive: '#fff', emissiveIntensity: 0.25 }));
    ball.castShadow = true; scene.add(ball);
    blob = mesh(new T.CircleGeometry(0.07, 18).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: '#0c2410', transparent: true, opacity: 0.45, depthWrite: false })); scene.add(blob);
    trail = new T.Mesh(new T.BufferGeometry(), new T.MeshBasicMaterial({ color: '#ff4a2e', transparent: true, opacity: 0.9, toneMapped: false, fog: false, side: T.DoubleSide, depthWrite: false, vertexColors: false }));
    trail.geometry.setAttribute('position', new T.BufferAttribute(new Float32Array(241 * 6), 3).setUsage(T.DynamicDrawUsage));
    const idx = []; for (let i = 0; i < 240; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    trail.geometry.setIndex(idx); trail.frustumCulled = false; scene.add(trail);
    mark = new T.Group();
    mark.add(mesh(new T.RingGeometry(0.72, 1, 40).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: '#fff', transparent: true, opacity: 0.95, depthTest: false })),
      mesh(new T.CircleGeometry(0.2, 20).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: '#e5402a', depthTest: false })));
    mark.renderOrder = 5; mark.children.forEach(c => { c.renderOrder = 5; }); mark.visible = false; scene.add(mark);

    flag = makeFlag(); scene.add(flag);
    golfer = makeGolfer(); scene.add(golfer);

    const pg = new T.BufferGeometry(); pg.setAttribute('position', new T.BufferAttribute(new Float32Array(150 * 3), 3));
    const dc = canvas(32, 32), dg = dc.getContext('2d'); dg.fillStyle = '#fff'; dg.beginPath(); dg.arc(16, 16, 14, 0, 7); dg.fill();
    dots = new T.Points(pg, new T.PointsMaterial({ color: '#ffffff', map: tex(dc), size: 0.075, transparent: true, opacity: 0.8, depthWrite: false, toneMapped: false }));
    dots.frustumCulled = false; dots.visible = false; dots.data = []; scene.add(dots);

    petals = new T.InstancedMesh(new T.PlaneGeometry(0.11, 0.08), new T.MeshBasicMaterial({ color: '#fff', side: T.DoubleSide }), 70);
    petals.frustumCulled = false; petals.data = Array.from({ length: 70 }, () => ({ p: V(0, -99, 0), a: Math.random() * 6, s: 0.6 + Math.random() * 0.9 })); scene.add(petals);

    const tg = new T.BufferGeometry(), tv = [];
    for (let i = 0; i < 9; i++) { const a = i * 2.4, q = 0.02 + (i % 4) * 0.022, c = Math.cos(a) * q, s = Math.sin(a) * q, h = 0.085 + (i * 7 % 5) * 0.016, w = 0.0065; tv.push(c - Math.sin(a) * w, 0, s + Math.cos(a) * w, c + Math.sin(a) * w, 0, s - Math.cos(a) * w, c * 2.1, h, s * 2.1); }
    tg.setAttribute('position', new T.Float32BufferAttribute(tv, 3)); tg.setAttribute('normal', new T.Float32BufferAttribute(tv.map((_, i) => i % 3 === 1 ? 1 : 0), 3));
    tufts = new T.InstancedMesh(tg, sway(lam('#fff', { side: T.DoubleSide }), 0.5), 2600);
    tufts.frustumCulled = false; tufts.receiveShadow = true; scene.add(tufts);

    ring = mesh(new T.CylinderGeometry(1150, 1150, 190, 64, 1, true), new T.MeshBasicMaterial({ transparent: true, side: T.BackSide, fog: false, depthWrite: false, toneMapped: false }), 0, 70, 0); ring.renderOrder = 3; scene.add(ring);
    resize();
  }
  let slow = 0, seen = 0, ratio = 0; // 重い端末では解像度を下げて滑らかさを保つ
  function pace(ms) {
    seen++; if (ms > 27) slow++; if (seen < 70) return; const bad = slow / seen > 0.6; seen = slow = 0;
    if (bad && ratio > 0.8) { ratio = Math.max(0.8, ratio * 0.78); R.setPixelRatio(ratio); R.setSize(innerWidth, innerHeight, false); }
  }
  function resize() {
    const w = innerWidth, h = innerHeight;
    R.setSize(w, h, false); cam.aspect = w / h; cam.fov = w < h ? 56 : 44; cam.updateProjectionMatrix();
  }
  // 風で揺れる材質。高い所ほど大きく動く
  function sway(m, k) {
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, uni);
      s.vertexShader = 'uniform float uTime;uniform vec2 uWind;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        { vec3 o = vec3(instanceMatrix[3][0], 0., instanceMatrix[3][2]); float w = length(uWind);
          float f = (.55 + .45 * sin(uTime * (1.4 + w * .32) + o.x * .35 + o.z * .27)) * max(position.y, 0.) * ${k.toFixed(2)};
          vec2 b = uWind * .03 * f; mat3 im = mat3(instanceMatrix); vec3 l = vec3(b.x, 0., b.y); transformed += vec3(dot(im[0], l), 0., dot(im[2], l)) / max(dot(im[0], im[0]), .001); }`);
    };
    return m;
  }
  function makeFlag() {
    const g = new T.Group();
    g.pole = mesh(new T.CylinderGeometry(0.016, 0.016, 2.3, 8), lam('#fdfdf6'), 0, 1.15, 0); g.pole.castShadow = true;
    const fg = new T.PlaneGeometry(0.78, 0.5, 12, 3); g.base = fg.attributes.position.array.slice();
    g.cloth = mesh(fg, lam('#e5301f', { side: T.DoubleSide, emissive: '#6a0f06' })); g.cloth.frustumCulled = false;
    g.up = new T.Group(); g.up.add(g.pole, g.cloth);
    g.cup = mesh(new T.CircleGeometry(CUP_R, 28).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: '#10180c', polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), 0, 0.012, 0);
    g.rim = mesh(new T.RingGeometry(CUP_R, CUP_R + 0.02, 28).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: '#fff', polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), 0, 0.012, 0);
    g.add(g.up, g.cup, g.rim);
    return g;
  }
  function waveFlag(t) {
    const w = hole.wind, s = w.s, p = flag.cloth.geometry.attributes.position, b = flag.base;
    const droop = Math.max(0.03, 1.25 * Math.exp(-s * 0.34)), cd = Math.cos(droop), sd = Math.sin(droop), ux = w.x / s, uz = w.z / s;
    for (let i = 0; i < p.count; i++) {
      const u = b[i * 3] + 0.39, v = b[i * 3 + 1];
      const f = Math.sin(u * 8.5 - t * (3 + s * 1.7) + v * 1.5) * 0.09 * Math.min(1, 0.3 + s / 6) * (u / 0.78);
      p.setXYZ(i, ux * u * cd - uz * f, 2.02 + v - u * sd + Math.cos(u * 6 - t * (3 + s * 1.7)) * 0.02 * u, uz * u * cd + ux * f);
    }
    p.needsUpdate = true; flag.cloth.geometry.computeVertexNormals();
  }

  // ---- ゴルファー ----
  function makeGolfer() {
    const std = (color, roughness = 0.85) => new T.MeshStandardMaterial({ color, roughness }), g = new T.Group(); g.rotation.order = 'YXZ';
    const m = { shirt: std('#fff'), pants: std('#333'), cap: std('#c22'), skin: std('#d9a27e', 0.6), hair: std('#222'), shoe: std('#f2f1ea', 0.5), dark: std('#1d2126', 0.5), metal: new T.MeshStandardMaterial({ color: '#b9c0c6', metalness: 0.7, roughness: 0.3 }), glove: std('#f6f6f2', 0.6) };
    // a から b へ、太さ ra→rb の丸い筒
    const limb = (a, b, ra, rb, mat) => { const d = b.clone().sub(a), L = d.length(), o = new T.Group(); o.add(mesh(new T.CylinderGeometry(rb, ra, L, 16, 1, true), mat, 0, L / 2, 0), mesh(new T.SphereGeometry(ra, 16, 10), mat), mesh(new T.SphereGeometry(rb, 16, 10), mat, 0, L, 0)); o.position.copy(a); o.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); return o; };
    const body = new T.Group(); g.add(body); g.body = body; g.m = m; const bx = -0.84;
    for (const s of [-1, 1]) {
      const hip = V(bx - 0.03, 0.88, s * 0.085), knee = V(bx + 0.055, 0.475, s * 0.155), ank = V(bx - 0.01, 0.09, s * 0.205);
      body.add(limb(hip, knee, 0.097, 0.067, m.pants), limb(knee, ank, 0.066, 0.052, m.pants), mesh(new T.SphereGeometry(0.06, 16, 12).scale(2.05, 0.78, 0.86), m.shoe, bx + 0.065, 0.05, s * 0.215), mesh(new T.CylinderGeometry(0.052, 0.055, 0.02, 20).scale(2.1, 1, 0.88), m.dark, bx + 0.062, 0.012, s * 0.215));
    }
    body.add(mesh(new T.SphereGeometry(0.13, 20, 14).scale(0.98, 0.82, 1.2), m.pants, bx - 0.045, 0.9, 0));
    const torso = new T.Group(); torso.position.set(bx - 0.03, 0.93, 0); torso.rotation.z = -0.44; body.add(torso);
    const tw = new T.Group(); torso.add(tw); g.twist = tw;
    const prof = [[0.128, -0.05], [0.133, 0.0], [0.13, 0.1], [0.143, 0.2], [0.16, 0.31], [0.158, 0.39], [0.128, 0.45], [0.07, 0.485], [0.052, 0.49]].map(([x, y]) => new T.Vector2(x, y));
    tw.add(mesh(new T.LatheGeometry(prof, 28).scale(0.78, 1, 1.13), m.shirt), mesh(new T.CylinderGeometry(0.135, 0.135, 0.035, 28).scale(0.8, 1, 1.13), m.dark, 0, -0.045, 0), mesh(new T.CylinderGeometry(0.05, 0.056, 0.13, 16), m.skin, 0.012, 0.52, 0), mesh(new T.TorusGeometry(0.056, 0.014, 8, 22).rotateX(Math.PI / 2), m.shirt, 0.01, 0.487, 0));
    for (const s of [-1, 1]) tw.add(mesh(new T.SphereGeometry(0.07, 18, 12).scale(1, 0.95, 1.05), m.shirt, 0.008, 0.4, s * 0.168));
    const head = new T.Group(); head.position.set(0.045, 0.655, 0); head.rotation.z = -0.12; torso.add(head); g.head = head;
    head.add(mesh(new T.SphereGeometry(0.1, 28, 20).scale(1, 1.2, 0.83), m.skin), mesh(new T.SphereGeometry(0.06, 18, 12).scale(1, 0.8, 0.92), m.skin, 0.032, -0.072, 0)); // 頭と顎
    head.add(mesh(new T.SphereGeometry(0.105, 28, 16, 0, 7, 0, 1.75).scale(1, 1.17, 0.86).rotateZ(0.55), m.hair, -0.006, 0.002, 0));
    head.add(mesh(new T.SphereGeometry(0.111, 28, 12, 0, 7, 0, 1.3).scale(1, 0.98, 0.88), m.cap, 0, 0.034, 0), mesh(new T.CylinderGeometry(0.083, 0.083, 0.007, 26).scale(1.05, 1, 0.92).rotateZ(-0.13), m.cap, 0.088, 0.055, 0));
    head.add(mesh(new T.ConeGeometry(0.015, 0.042, 10).rotateZ(-0.35), m.skin, 0.1, -0.008, 0));
    for (const s of [-1, 1]) head.add(mesh(new T.SphereGeometry(0.0085, 10, 8), m.dark, 0.091, 0.016, s * 0.033), mesh(new T.SphereGeometry(0.02, 10, 8).scale(0.7, 1.2, 0.45), m.skin, -0.004, -0.006, s * 0.085));
    // 腕とクラブは肩を中心にひとつの面で回す
    const px = -0.69, py = 1.29, L = Math.hypot(px, py), plane = new T.Group(); plane.position.set(px, py, 0); plane.rotation.z = Math.atan2(-px, py); body.add(plane);
    const arms = new T.Group(); plane.add(arms); g.arms = arms; const hy = -0.57;
    for (const s of [-1, 1]) { const sh = V(-0.02, 0.01, s * 0.168), el = V(-0.025, hy * 0.47, s * 0.112), hd = V(0, hy + 0.03, s * 0.018), mid = sh.clone().lerp(el, 0.72); arms.add(limb(sh, mid, 0.056, 0.05, m.shirt), limb(mid, el, 0.038, 0.036, m.skin), limb(el, hd, 0.037, 0.026, m.skin)); }
    for (const [y, mt] of [[0.012, m.glove], [-0.045, m.skin]]) arms.add(mesh(new T.SphereGeometry(0.036, 14, 10).scale(1, 1.15, 0.95), mt, 0.004, hy + y, 0));
    const club = new T.Group(); club.position.set(0, hy, 0); arms.add(club); g.club = club; const cl = L + hy - 0.045;
    club.add(mesh(new T.CylinderGeometry(0.013, 0.011, 0.27, 12), m.dark, 0, -0.03, 0), mesh(new T.CylinderGeometry(0.0062, 0.005, cl, 10), m.metal, 0, -cl / 2, 0));
    g.heads = { wood: mesh(new T.SphereGeometry(0.056, 22, 14).scale(1.08, 0.6, 1), m.dark, 0.028, -cl + 0.004, 0.03), iron: mesh(new T.BoxGeometry(0.082, 0.05, 0.014).rotateX(0.25), m.metal, 0.03, -cl + 0.012, 0.006), putt: mesh(new T.BoxGeometry(0.105, 0.026, 0.032), m.metal, 0.012, -cl + 0.004, 0.018) };
    club.add(...Object.values(g.heads));
    g.traverse(o => { if (o.isMesh) o.castShadow = true; });
    return g;
  }
  function dress(nodeId, stage) {
    const w = WEAR[nodeId] || WEAR.tour, m = golfer.m;
    m.shirt.color.set(w[0]); m.pants.color.set(w[1]); m.cap.color.set(w[2]); m.hair.color.set(HAIR[stage]);
    golfer.scale.setScalar(SIZE[stage]); golfer.head.scale.setScalar(stage === 0 ? 1.38 : 1.04);
  }
  // s: -1=トップ 0=構え 1=フィニッシュ。down のあいだは手首のタメを残し、最後にほどく
  function pose(s, putt, down) {
    const g = golfer, a = Math.abs(s);
    if (putt) { g.arms.rotation.x = s * 0.5; g.club.rotation.x = 0; g.twist.rotation.y = s * 0.2; g.head.rotation.y = s > 0.5 ? (s - 0.5) * 0.7 : 0; g.body.rotation.y = 0; g.body.position.z = 0; return; }
    const hinge = down ? 1.5 * smooth(0.02, 0.62, a) : 1.5 * Math.pow(a, 1.25);
    g.arms.rotation.x = s * (s < 0 ? 2.25 : 2.7); g.club.rotation.x = s < 0 ? -hinge : 1.55 * a * a;
    const lead = down ? 0.55 : 1; // 切り返しは体が先に回る
    g.twist.rotation.y = s < 0 ? s * 1.3 * lead : s * 1.35; g.body.rotation.y = s < 0 ? s * 0.22 * lead : s * 0.6; g.body.position.z = s < 0 ? s * -0.025 : s * -0.09; g.head.rotation.y = s < 0 ? s * -0.35 : s * 0.75;
  }

  // ---- コース ----
  const softs = {};
  function soft(col) { // ふちのぼけた丸。むらや木かげに使う
    if (softs[col]) return softs[col]; const c = canvas(64, 64), g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, col); gr.addColorStop(0.45, col + 'b0'); gr.addColorStop(1, col + '00'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return softs[col] = c;
  }
  function paint(g, h, sc, x0, z0, detail) {
    const E = (e, k = 1) => { g.beginPath(); g.ellipse(e.x, e.z, e.rx * k, e.rz * k, e.rot, 0, 7); };
    g.setTransform(sc, 0, 0, sc, -x0 * sc, -z0 * sc); g.lineCap = 'butt'; g.lineJoin = 'round';
    const path = (from) => { g.beginPath(); h.line.forEach((p, i) => { if (i / 40 >= from - 0.001) (g._on ? g.lineTo(p.x, p.z) : (g.moveTo(p.x, p.z), g._on = 1)); }); g._on = 0; };
    g.fillStyle = pal.deep; g.fillRect(x0, z0, 4000, 4000);
    const rnd = makeRng(h.seed + 5), spot = (col, x, z, rx, rz, rot, al) => { g.save(); g.translate(x, z); g.rotate(rot); g.scale(rx, rz); g.globalAlpha = al; g.drawImage(soft(col), -1, -1, 2, 2); g.restore(); };
    g.save(); path(0); g.lineTo(h.green.x, h.green.z - 26); g.lineCap = 'round'; g.lineWidth = (h.half + 13) * 2; g.strokeStyle = pal.rough; g.stroke(); g.restore();
    for (let i = 0; i < 900; i++) {
      const z = 30 - rnd() * (h.len + 80), x = h.centerX(z) + (rnd() - 0.5) * (h.half + 40) * 2, r = 2 + rnd() * 9;
      spot(rnd() < 0.5 ? '#e9efae' : '#0d3a18', x, z, r * 1.7, r, rnd() * 3, 0.17);
    }
    g.globalAlpha = 1;
    // フェアウェイ（刈り目は進行方向に交互）
    const L = [], Rr = []; h.line.forEach((p, i) => { if (i / 40 >= h.fwFrom - 0.001) { L.push([p.x - h.half, p.z]); Rr.unshift([p.x + h.half, p.z]); } });
    g.save(); g.beginPath(); [...L, ...Rr].forEach(([x, z], i) => i ? g.lineTo(x, z) : g.moveTo(x, z)); g.closePath(); g.fillStyle = pal.fair; g.fill(); g.clip();
    g.globalAlpha = 0.13; for (let z = 0, i = 0; z > -h.len; z -= 9, i++) { g.fillStyle = i % 2 ? '#fff' : '#0e4a1c'; g.fillRect(-150, z - 9, 300, 9); }
    g.restore();
    if (h.site === 'range') { // 練習場は芝を一面に張り、50ヤードごとに線と数字を入れる
      g.fillStyle = pal.fair; g.fillRect(-h.half, -h.end, h.half * 2, h.end - 5); g.globalAlpha = 0.1; g.fillStyle = '#fff'; for (let i = 0; i < 34; i += 2) g.fillRect(-h.half, -5 - (i + 1) * 9, h.half * 2, 9);
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '700 9px "Barlow Condensed",sans-serif';
      for (let y = 50; y <= 300; y += 50) { const z = -y / YD; g.globalAlpha = 0.75; g.fillRect(-h.half, z - 0.25, h.half * 2, 0.5); g.globalAlpha = 0.9; for (const x of [-19, 19]) { g.save(); g.translate(x, z + 7.5); g.scale(1, 1.7); g.fillText(y, 0, 0); g.restore(); } }
      g.globalAlpha = 1;
    }
    for (const w of h.waters) { E(w, 1.13); g.fillStyle = '#c9b887'; g.fill(); E(w, 1.02); g.fillStyle = '#2f6f86'; g.fill(); }
    if (h.strip) { const s = h.strip, w = 3000; g.fillStyle = h.site === 'links' ? '#ead9a8' : '#cbbd95'; g.fillRect(s.side > 0 ? s.x - 5 : -s.x + 5 - w, z0 - 10, w, 4000); g.fillStyle = h.site === 'links' ? '#1f6f8f' : '#4a8ea3'; g.fillRect(s.side > 0 ? s.x : -s.x - w, z0 - 10, w, 4000); }
    // 木かげ
    const d = pal.dir, k = Math.min(1.5, 0.42 / d[1]); g.fillStyle = '#0b2a14';
    for (const t of h.trees) { spot('#0b2a14', t.x - d[0] * t.h * k * 0.6, t.z - d[2] * t.h * k * 0.6, t.r * (1.5 + k), t.r * 1.5, Math.atan2(d[2], d[0]), 0.62); }
    g.globalAlpha = 1;
    E(h.green, 1.14); g.fillStyle = pal.fair; g.fill(); E(h.green, 1.14); g.globalAlpha = 0.16; g.fillStyle = '#fff'; g.fill(); g.globalAlpha = 1;
    g.save(); E(h.green); g.fillStyle = pal.green; g.fill(); g.clip(); g.globalAlpha = 0.09;
    for (let i = -16; i < 16; i++) { g.fillStyle = i % 2 ? '#fff' : '#175c22'; g.fillRect(h.green.x + i * 1.5, h.green.z - 24, 1.5, 48); }
    g.restore();
    for (const b of h.bunkers) {
      E(b, 1.07); g.fillStyle = '#3c6e2b'; g.globalAlpha = 0.55; g.fill(); g.globalAlpha = 1; E(b); g.fillStyle = '#f1e2b4'; g.fill();
      g.save(); E(b); g.clip(); g.translate(d[0] * 1.1, d[2] * 1.1); E(b, 0.98); g.restore();
      g.save(); E(b); g.clip(); g.strokeStyle = '#c9ae74'; g.lineWidth = 1.5; g.beginPath(); g.ellipse(b.x - d[0] * 0.7, b.z - d[2] * 0.7, b.rx * 1.02, b.rz * 1.02, b.rot, 0, 7); g.globalAlpha = 0.6; g.stroke();
      if (detail) { g.globalAlpha = 0.22; g.lineWidth = 0.07; g.strokeStyle = '#a88b52'; for (let i = -18; i < 18; i++) { g.beginPath(); g.moveTo(b.x - 8, b.z + i * 0.4); g.quadraticCurveTo(b.x, b.z + i * 0.4 + 0.8, b.x + 8, b.z + i * 0.4); g.stroke(); } }
      g.restore();
    }
    g.fillStyle = pal.green; g.fillRect(-3.6, -4, 7.2, 8); g.globalAlpha = 0.1; g.fillStyle = '#fff'; for (let i = 0; i < 4; i += 2) g.fillRect(-3.6 + i * 1.8, -4, 1.8, 8); g.globalAlpha = 1;
  }
  function detailTex() {
    const c = canvas(256, 256), g = c.getContext('2d'), rnd = makeRng(9); g.fillStyle = '#808080'; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 5200; i++) { const x = rnd() * 256, y = rnd() * 256, v = rnd() < 0.5 ? 0 : 255; g.strokeStyle = `rgba(${v},${v},${v},${0.08 + rnd() * 0.14})`; g.lineWidth = 0.8 + rnd(); g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rnd() - 0.5) * 5, y - 2 - rnd() * 6); g.stroke(); }
    const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8; return t;
  }
  let detail;
  function buildGround(h) {
    const lines = (a, b, step, dense) => {
      const out = new Set(); for (let v = a; v <= b; v += step) out.add(+v.toFixed(2));
      for (const [c, r, st] of dense) for (let v = c - r; v <= c + r; v += st) out.add(+v.toFixed(2));
      return [...out].sort((p, q) => p - q).filter((v, i, arr) => !i || v - arr[i - 1] > 0.3);
    };
    const wide = 95 + Math.abs(h.bend) / 2, near = h.bunkers.filter(b => Math.hypot(b.x - h.green.x, b.z - h.green.z) > 40);
    const xs = [-900, -600, -420, -300, -220, -160, ...lines(-wide, wide, 5, [[0, 20, 0.8], ...near.map(b => [b.x, 8, 1.2]), ...(h.strip ? [[h.strip.x * h.strip.side, 10, 1.5]] : [])]), 160, 220, 300, 420, 600, 900].filter((v, i, a) => !i || v > a[i - 1]);
    const zs = [-h.end - 900, -h.end - 600, -h.end - 400, -h.end - 260, -h.end - 170, ...lines(-h.end - 110, 40, 5, [[-h.len, 23, 0.8], [0, 7, 1], ...near.map(b => [b.z, 10, 1.4])]), 70, 120, 220, 400, 700];
    const nx = xs.length, nz = zs.length, pos = new Float32Array(nx * nz * 3), uv = new Float32Array(nx * nz * 2), idx = [];
    const bx = { x0: -wide, z0: -h.end - 90, w: wide * 2, l: h.end + 130 };
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const k = j * nx + i, x = xs[i], z = zs[j]; pos.set([x, h.height(x, z), z], k * 3); uv.set([(x - bx.x0) / bx.w, 1 - (z - bx.z0) / bx.l], k * 2);
      if (i && j) idx.push(k - nx - 1, k - 1, k - nx, k - nx, k - 1, k);
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('uv', new T.BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    const sc = Math.min(6, 4000 / bx.l), c = canvas(Math.ceil(bx.w * sc), Math.ceil(bx.l * sc)); paint(c.getContext('2d'), h, sc, bx.x0, bx.z0);
    const gs = 60, c2 = canvas(1024, 1024); paint(c2.getContext('2d'), h, 1024 / gs, h.green.x - gs / 2, h.green.z - gs / 2, true);
    const m = lam('#fff', { map: tex(c) }); greenMap = tex(c2); detail = detail || detailTex();
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, { gMap: { value: greenMap }, dMap: { value: detail }, gBox: { value: new T.Vector3(h.green.x - gs / 2, h.green.z - gs / 2, gs) } });
      s.vertexShader = 'varying vec3 wp;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nwp=position;');
      s.fragmentShader = 'varying vec3 wp;uniform sampler2D gMap,dMap;uniform vec3 gBox;\n' + s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
        { vec2 q=(wp.xz-gBox.xy)/gBox.z; if(q.x>.01&&q.x<.99&&q.y>.01&&q.y<.99) diffuseColor.rgb=texture2D(gMap,vec2(q.x,1.-q.y)).rgb;
          float a=texture2D(dMap,wp.xz*.55).r-.5, b=texture2D(dMap,wp.zx*.09).r-.5; float far=smoothstep(60.,8.,length(wp-cameraPosition)); diffuseColor.rgb*=1.+a*.95*far+b*.42; }`);
    };
    const o = new T.Mesh(g, m); o.receiveShadow = true; return o;
  }
  // 葉のかたまりのテクスチャ（白黒で描き、木ごとの色を掛ける）
  function leafTex(kind) {
    const c = canvas(256, 256), g = c.getContext('2d'), rnd = makeRng(kind + 21);
    if (kind === 1) for (let i = 0; i < 46; i++) { // 針葉：枝から垂れる
      const y = 40 + rnd() * 170, x0 = 128, dir = i % 2 ? 1 : -1, L = 50 + rnd() * 70; for (let k = 0; k < L; k += 2.4) { const x = x0 + dir * k, yy = y + k * k * 0.0042, v = 90 + rnd() * 150; g.strokeStyle = `rgb(${v},${v},${v})`; g.lineWidth = 1.7; g.beginPath(); g.moveTo(x, yy - 2); g.lineTo(x + dir * (3 + rnd() * 5), yy + 8 + rnd() * 11); g.stroke(); }
    } else for (let i = 0; i < 430; i++) {
      const a = rnd() * 6.3, r = Math.sqrt(rnd()) * 112, x = 128 + Math.cos(a) * r, y = 128 + Math.sin(a) * r, v = 150 + rnd() * 105; g.fillStyle = `rgb(${v},${v},${v})`; g.beginPath(); g.ellipse(x, y, 5 + rnd() * 5, 2.6 + rnd() * 2.6, rnd() * 3.2, 0, 7); g.fill();
    }
    return tex(c);
  }
  let leafs = null;
  function foliage(kind) { // 板を球状に散らし、法線を外向きにそろえて、丸みのある陰影にする
    const rnd = makeRng(77 + kind), p = [], n = [], uv = [], col = [], q = new T.Quaternion(), e = new T.Euler(), v = V(0, 0, 0), ce = V(0, 0, 0), nn = V(0, 0, 0);
    const card = (x, y, z, w, hh, rx, ry, rz, no, sh) => {
      q.setFromEuler(e.set(rx, ry, rz)); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) { v.set(a * w, b * hh, 0).applyQuaternion(q); p.push(x + v.x, y + v.y * (kind ? 1 : 0.42), z + v.z); n.push(no.x, no.y, no.z); uv.push((a + 1) / 2, (b + 1) / 2); col.push(sh, sh, sh); }
    };
    if (kind) for (let i = 0; i < 44; i++) { const t = i / 43, y = 0.16 + t * 0.78, rad = (1 - t) * 0.62 + 0.05, a = i * 2.4; nn.set(Math.cos(a), 0.5, Math.sin(a)).normalize(); card(Math.cos(a) * rad * 0.55, y, Math.sin(a) * rad * 0.55, rad * 0.95, 0.085, 0.1, -a + 1.57 + (rnd() - 0.5), 0, nn, 0.55 + t * 0.45); }
    else {
      const lobes = [[0, 0.66, 0, 0.72, 0.24], [0.42, 0.52, 0.2, 0.52, 0.17], [-0.4, 0.5, -0.24, 0.54, 0.17], [0.1, 0.48, -0.44, 0.48, 0.15], [-0.16, 0.54, 0.42, 0.48, 0.16], [0.05, 0.84, 0.02, 0.44, 0.13]];
      for (const [lx, ly, lz, lr, lh] of lobes) for (let i = 0; i < 15; i++) {
        const u = rnd() * 2 - 1, a = rnd() * 6.3, s = Math.sqrt(1 - u * u), k = 0.62 + rnd() * 0.38; ce.set(lx + Math.cos(a) * s * lr * k, ly + u * lh * k, lz + Math.sin(a) * s * lr * k);
        nn.set(ce.x, (ce.y - 0.55) * 2.6 + 0.25, ce.z).normalize(); card(ce.x, ce.y, ce.z, 0.33 + rnd() * 0.12, 0.33 + rnd() * 0.1, rnd() * 6, rnd() * 6, rnd() * 6, nn, clamp(0.42 + (ce.y - 0.3) * 1.05 + k * 0.12, 0.35, 1));
      }
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); return g;
  }
  function buildTrees(h) {
    leafs = leafs || [leafTex(0), leafTex(1)];
    const grp = new T.Group(), rnd = makeRng(h.seed + 11), M = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler();
    const kinds = [h.trees.filter(t => !t.kind), h.trees.filter(t => t.kind)];
    const bare = season === 5, trunk = mergeGeo([new T.CylinderGeometry(0.055, 0.13, 1, 7).translate(0, 0.5, 0), ...[0.6, 2.7, 4.6].map((a, i) => new T.CylinderGeometry(0.018, 0.045, 0.62, 5).translate(0, 0.3, 0).rotateZ(0.65).rotateY(a).translate(0, 0.62 + i * 0.08, 0))]);
    const inst = (geo, mat, n) => { const o = new T.InstancedMesh(geo, mat, n); o.frustumCulled = false; grp.add(o); return o; };
    const tr = inst(trunk, lam('#5a4636'), h.trees.length);
    h.trees.forEach((t, i) => { M.compose(V(t.x, h.height(t.x, t.z) - 0.25, t.z), q.setFromEuler(e.set(0, t.tone * 6, 0)), V(t.r * (t.kind ? 0.6 : 0.95), t.h * (t.kind ? 0.7 : 0.62), t.r * (t.kind ? 0.6 : 0.95))); tr.setMatrixAt(i, M); });
    kinds.forEach((list, k) => {
      const m = sway(lam('#fff', { map: leafs[k].clone(), alphaTest: bare && !k ? 0.55 : 0.34, side: T.DoubleSide, vertexColors: true }), 4.5), prev = m.onBeforeCompile; m.map.needsUpdate = true;
      m.onBeforeCompile = s => { prev(s); s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'float faceDirection=1.;vec3 normal=normalize(vNormal);vec3 nonPerturbedNormal=normal;'); };
      const o = inst(foliage(k), m, list.length);
      list.forEach((t, i) => { M.compose(V(t.x, h.height(t.x, t.z), t.z), q.setFromEuler(e.set(0, rnd() * 6, 0)), V(t.r * (k ? 1 : 1.12), t.h * (k ? 1.1 : 1), t.r * (k ? 1 : 1.12))); o.setMatrixAt(i, M); o.setColorAt(i, C(k ? pal.pine : pal.tree[Math.floor(t.tone * 4)]).offsetHSL((rnd() - 0.5) * 0.015, 0, (rnd() - 0.5) * 0.05).multiplyScalar(k ? 1.7 : season ? 1.55 : 1.9)); });
    });
    return grp;
  }
  function mergeGeo(list) {
    const p = [], n = []; list.forEach(g => { const f = g.index ? g.toNonIndexed() : g; p.push(...f.attributes.position.array); n.push(...f.attributes.normal.array); });
    const o = new T.BufferGeometry(); o.setAttribute('position', new T.Float32BufferAttribute(p, 3)); o.setAttribute('normal', new T.Float32BufferAttribute(n, 3)); return o;
  }
  function buildWater(h) {
    const grp = new T.Group(), m = new T.MeshPhongMaterial({ color: h.site === 'links' ? '#2b86a8' : '#4f9db4', specular: '#ffffff', shininess: 140, transparent: true, opacity: 0.86 });
    m.onBeforeCompile = s => { s.uniforms.uTime = uni.uTime; s.uniforms.skyC = { value: C(pal.top).lerp(C(pal.hor), 0.55) }; s.vertexShader = 'varying vec3 wp;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nwp=(modelMatrix*vec4(position,1.)).xyz;'); s.fragmentShader = 'varying vec3 wp;uniform float uTime;uniform vec3 skyC;\n' + s.fragmentShader.replace('#include <normal_fragment_maps>', 'normal=normalize(normal+.06*vec3(sin(wp.x*.9+uTime*1.3+sin(wp.z*.5)),sin(wp.z*1.3-uTime*1.1+sin(wp.x*.7)),0.));').replace('#include <opaque_fragment>', 'float fr=pow(1.-max(dot(normalize(cameraPosition-wp),vec3(0.,1.,0.)),0.),3.);outgoingLight=mix(outgoingLight*.55,skyC,fr*.75);\n#include <opaque_fragment>'); };
    for (const w of h.waters) { const g = new T.CircleGeometry(1, 48).rotateX(-Math.PI / 2); g.scale(w.rx * 1.16, 1, w.rz * 1.16); const o = mesh(g, m, w.x, w.y, w.z); o.rotation.y = -w.rot; grp.add(o); }
    if (h.strip) { const w = h.site === 'links' ? 1600 : 46, o = mesh(new T.PlaneGeometry(w, 3000).rotateX(-Math.PI / 2), m, h.strip.side * (h.strip.x - 2 + w / 2), h.strip.y, -h.len / 2); grp.add(o); }
    return grp;
  }
  function paintHills() { // 三重の稜線。遠いほど空の色に近づけ、手前は木々の輪郭を細かく刻む
    const c = canvas(4096, 256), g = c.getContext('2d'), rnd = makeRng(41);
    pal.hill.forEach((col, k) => {
      const ph = Array.from({ length: 7 }, () => rnd() * 6.3), base = 92 + k * 46, amp = [54, 34, 15][k], gr = g.createLinearGradient(0, base - amp, 0, 256);
      gr.addColorStop(0, col); gr.addColorStop(1, '#' + C(col).lerp(C(pal.hor), 0.42).getHexString()); g.fillStyle = gr; g.beginPath(); g.moveTo(0, 256);
      for (let x = 0; x <= 4096; x += k === 2 ? 3 : 5) { const a = x / 4096 * Math.PI * 2; let y = 0; [3, 7, 13, 29, 53, 97].forEach((f, i) => { y += Math.sin(a * f + ph[i]) / Math.pow(i + 1, 1.25); }); g.lineTo(x, base - amp * y * 0.55 - (k ? rnd() * (k === 2 ? 5.5 : 2) : 0)); }
      g.lineTo(4096, 256); g.fill();
    });
    if (ring.material.map) ring.material.map.dispose(); ring.material.map = tex(c); ring.material.needsUpdate = true;
  }

  function dispose(o) { o.traverse(c => { if (c.geometry) c.geometry.dispose(); if (c.material) { if (c.material.map) c.material.map.dispose(); c.material.dispose(); } }); }
  let season = 0;
  function load(h, sn) {
    season = sn;
    if (course) { scene.remove(course); dispose(course); greenMap.dispose(); }
    hole = h; pal = PAL[season];
    const d = V(...pal.dir).normalize();
    sky.material.uniforms.top.value.set(pal.top); sky.material.uniforms.hor.value.set(pal.hor); sky.material.uniforms.sunC.value.set(pal.sun); sky.material.uniforms.sunD.value.copy(d);
    sun.color.set(pal.sun); sun.intensity = pal.sunI; sun.dir = d; hemi.color.set(pal.hor).lerp(C('#fff'), 0.4); hemi.groundColor.set(pal.rough); hemi.intensity = pal.amb;
    scene.fog = new T.Fog(C(pal.hor).lerp(C(pal.hill[1]), 0.72), 110, 1050);
    sky.material.uniforms.cov.value = pal.cloud; paintHills();
    course = new T.Group(); ground = buildGround(h); course.add(ground, buildTrees(h), buildWater(h));
    for (const s of [-1, 1]) { const x = s * 2.5, o = mesh(new T.SphereGeometry(0.075, 14, 10), lam(season === 5 ? '#ffffff' : '#e5402a'), x, h.height(x, -1.6) + 0.09, -1.6); o.castShadow = true; course.add(o); }
    scene.add(course);
    flag.position.set(h.pin.x, h.height(h.pin.x, h.pin.z), h.pin.z);
    uni.uWind.value.set(h.wind.x, h.wind.z);
    petals.material.color.set(pal.leaf); petals.data.forEach(p => { p.p.y = -99; });
    dots.data = []; trailPts.length = 0; camSnap = true;
  }
  function setBall(x, y, z) { ball.position.set(x, y + 0.045, z); }
  function plantTufts(x, z) {
    const M = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), rnd = makeRng(Math.floor(x * 31 + z * 17) + 7); let n = 0;
    const col = C(pal.rough), col2 = C(pal.deep);
    for (let i = 0; i < 7000 && n < 2600; i++) {
      const a = rnd() * Math.PI * 2, r = 0.35 + Math.pow(rnd(), 0.7) * 19, tx = x + Math.cos(a) * r, tz = z + Math.sin(a) * r, s = hole.surf(tx, tz);
      if (s !== 'rough' && s !== 'deep' && s !== 'ob') continue;
      const k = (s === 'rough' ? 0.8 : 1.35) * (0.7 + rnd() * 0.7);
      M.compose(V(tx, hole.height(tx, tz) - 0.01, tz), q.setFromEuler(e.set(0, rnd() * 6, 0)), V(k, k, k)); tufts.setMatrixAt(n, M);
      tufts.setColorAt(n, (s === 'rough' ? col : col2).clone().offsetHSL(0, 0, 0.02 + rnd() * 0.09)); n++;
    }
    tufts.count = n; tufts.instanceMatrix.needsUpdate = true; if (tufts.instanceColor) tufts.instanceColor.needsUpdate = true;
  }
  function address(x, z, aim, club) {
    golfer.visible = true; const y = hole.height(x, z), d = 0.84 * golfer.scale.x, fy = hole.height(x - Math.cos(aim) * d, z - Math.sin(aim) * d);
    golfer.position.set(x, y, z); golfer.rotation.set(0, -aim, -Math.asin(clamp((fy - y) / d, -0.35, 0.35))); // 斜面では足場に合わせて体ごと傾ける
    for (const k in golfer.heads) golfer.heads[k].visible = k === (club.putt ? 'putt' : /W$/.test(club.id) && club.id !== 'PW' && club.id !== 'SW' ? 'wood' : 'iron');
  }

  // ---- カメラ ----
  const want = { p: V(0, 0, 0), a: V(0, 0, 0), k: 5 };
  function camAim(x, z, aim, putt, pull) {
    const y = hole.height(x, z), fx = Math.sin(aim), fz = -Math.cos(aim), sx = Math.cos(aim), sz = Math.sin(aim), wide = cam.aspect > 1;
    const D = putt ? 3.9 : 5.6 + pull * 0.5, H = putt ? 1.75 : 2.15, S = wide ? 0.1 : -0.22;
    want.p.set(x - fx * D + sx * S, y + H, z - fz * D + sz * S);
    const la = putt ? 3.4 : 9;
    want.a.set(x + fx * la + sx * S * 0.6, y + (putt ? 0.05 : 1.05), z + fz * la + sz * S * 0.6); want.k = 9;
    clear(want.p, 0.7);
  }
  function camFly(b, dir, roll) {
    const D = roll ? 7 : 14, H = roll ? 2.4 : 5;
    want.p.set(b.x - dir.x * D, Math.max(b.y + H * 0.6, hole.height(b.x, b.z) + H), b.z - dir.z * D); const la = roll ? 9 : 5; want.a.set(b.x + dir.x * la, b.y + (roll ? 0.5 : 0), b.z + dir.z * la); want.k = 3.2; clear(want.p, 1.5);
  }
  function camWatch(b) { want.a.set(b.x, b.y, b.z); want.k = 8; }
  function camGreen(low) {
    const p = hole.pin, d = Math.atan2(-p.x, -p.z || 1); want.p.set(p.x + 6.5, hole.height(p.x, p.z) + 2.7, p.z + 8.5); want.a.set(p.x, hole.height(p.x, p.z) + 0.9 - (low && cam.aspect < 1 ? 2.1 : 0), p.z); want.k = 2.6; clear(want.p, 1.2);
  }
  function camOrbit(t, x, z, aim, low) {
    const a = aim + 2.42 + (still ? 0 : Math.sin(t * 0.16) * 0.3), y = hole.height(x, z), tall = cam.aspect < 1, D = tall ? 5.4 : 5;
    // ゴルファーの正面ななめ下から見上げる
    const s = golfer.scale.x; want.p.set(x + Math.sin(a) * D * (0.55 + s * 0.45), y + 0.85, z - Math.cos(a) * D * (0.55 + s * 0.45));
    const fx = -Math.sin(a), fz = Math.cos(a), off = tall ? 0.1 : -1.5;
    want.a.set(x - 0.6 * s * Math.cos(aim) + fz * -off, y + (tall ? 0.55 : 1.25) * s + 0.2 - (low ? (tall ? 1.35 : 0.5) : 0), z - 0.6 * s * Math.sin(aim) + fx * off); want.k = 4; clear(want.p, 0.6);
  }
  function clear(p, h) { p.y = Math.max(p.y, hole.height(p.x, p.z) + h); }
  function snap() { camSnap = true; }

  function flow(dt, on) { // グリーンの傾斜を、下へ流れる点で見せる
    dots.visible = on; if (!on) return;
    const g = hole.green, p = dots.geometry.attributes.position, D = dots.data;
    const born = o => { for (let i = 0; i < 8; i++) { const a = Math.random() * 6.3, r = Math.sqrt(Math.random()) * 0.96; o.x = g.x + Math.cos(a) * r * g.rx; o.z = g.z + Math.sin(a) * r * g.rz; if (ellipse(g, o.x, o.z) < 0.97) break; } o.l = 1.2 + Math.random() * 2; return o; };
    for (let i = 0; i < p.count; i++) {
      const o = D[i] || (D[i] = born({})), s = hole.grad(o.x, o.z); o.x -= s.x * 24 * dt; o.z -= s.z * 24 * dt; o.l -= dt; if (o.l < 0 || ellipse(g, o.x, o.z) > 1) born(o);
      p.setXYZ(i, o.x, hole.height(o.x, o.z) + 0.035, o.z);
    }
    p.needsUpdate = true;
  }
  function drift(dt, t) {
    const M = drift.M || (drift.M = new T.Matrix4()), q = new T.Quaternion(), e = new T.Euler(), one = V(1, 1, 1), w = hole.wind;
    const f = V(0, 0, -1).applyQuaternion(cam.quaternion);
    petals.data.forEach((o, i) => {
      if (o.p.y < hole.height(o.p.x, o.p.z) || o.p.distanceTo(cam.position) > 34 || o.p.distanceTo(cam.position) < 3.2) {
        o.p.set(cam.position.x + f.x * 14 + (Math.random() - 0.5) * 34, cam.position.y + Math.random() * 6 - 0.5, cam.position.z + f.z * 14 + (Math.random() - 0.5) * 34); o.p.x -= w.x * 1.2; o.p.z -= w.z * 1.2;
      }
      o.p.x += (w.x * 0.9 + Math.sin(t * 2 + o.a) * 0.3) * dt; o.p.z += (w.z * 0.9 + Math.cos(t * 1.7 + o.a) * 0.3) * dt; o.p.y -= (0.32 + Math.sin(t * 3 + o.a) * 0.2) * o.s * dt;
      M.compose(o.p, q.setFromEuler(e.set(t * 2.2 * o.s + o.a, o.a, t * 1.6 + o.a)), one); petals.setMatrixAt(i, M);
    });
    petals.instanceMatrix.needsUpdate = true;
  }
  function pushTrail() { const l = trailPts[trailPts.length - 1]; if (l && l.distanceTo(ball.position) < 0.7) return; if (trailPts.length > 239) for (let i = 1; i < trailPts.length; i++) trailPts.splice(i, 1); trailPts.push(ball.position.clone()); }
  function drawTrail() {
    const n = trailPts.length; trail.visible = n > 2; if (n < 3) return;
    const p = trail.geometry.attributes.position, up = V(0, 0, 0), side = V(0, 0, 0);
    for (let i = 0; i < 241; i++) {
      const a = trailPts[Math.min(i, n - 1)], b = trailPts[Math.min(i + 1, n - 1)], c = trailPts[Math.max(0, Math.min(i, n - 1) - 1)];
      up.subVectors(b, c); side.subVectors(cam.position, a).cross(up).normalize().multiplyScalar(cam.position.distanceTo(a) * 0.0019 * Math.min(1, 0.25 + i / n));
      p.setXYZ(i * 2, a.x + side.x, a.y + side.y, a.z + side.z); p.setXYZ(i * 2 + 1, a.x - side.x, a.y - side.y, a.z - side.z);
    }
    p.needsUpdate = true;
  }
  function render(dt, t, scopeBox) {
    uni.uTime.value = t;
    if (camSnap) { camPos.copy(want.p); camAt.copy(want.a); camSnap = false; } else { const k = 1 - Math.exp(-want.k * dt); camPos.lerp(want.p, k); camAt.lerp(want.a, k); }
    cam.position.copy(camPos); clear(cam.position, 0.35); cam.lookAt(camAt);
    sky.position.copy(cam.position); ring.position.set(cam.position.x, 62, cam.position.z);
    const focus = golfer.visible ? golfer.position : ball.position; sun.target.position.copy(focus); sun.position.copy(focus).addScaledVector(sun.dir, 34);
    const bd = cam.position.distanceTo(ball.position); ball.scale.setScalar(Math.max(1, bd / 9)); const gy = hole.height(ball.position.x, ball.position.z);
    blob.position.set(ball.position.x, gy + 0.02, ball.position.z); blob.scale.setScalar(Math.max(1, bd / 11)); blob.visible = ball.position.y - gy > 0.12;
    const fd = cam.position.distanceTo(flag.position); flag.pole.scale.x = flag.pole.scale.z = clamp(fd / 26, 1, 7); flag.up.scale.setScalar(clamp(fd / 85, 1, 2.1));
    waveFlag(t); drift(dt, t); drawTrail();
    R.setScissorTest(false); R.setViewport(0, 0, innerWidth, innerHeight); R.render(scene, cam);
    if (scopeBox) {
      const p = flag.position, d = V(golfer.position.x - p.x, 0, golfer.position.z - p.z).normalize(), mv = mark.visible;
      scope.position.set(p.x + d.x * 13, 0, p.z + d.z * 13); scope.position.y = Math.max(p.y + 2.2, hole.height(scope.position.x, scope.position.z) + 1.2); scope.lookAt(p.x, p.y + 1.35, p.z); scope.aspect = scopeBox.w / scopeBox.h; scope.updateProjectionMatrix();
      const us = flag.up.scale.x, px = flag.pole.scale.x; flag.up.scale.setScalar(1); flag.pole.scale.x = flag.pole.scale.z = 1; mark.visible = false;
      const y = innerHeight - scopeBox.y - scopeBox.h; R.setScissorTest(true); R.setScissor(scopeBox.x, y, scopeBox.w, scopeBox.h); R.setViewport(scopeBox.x, y, scopeBox.w, scopeBox.h); R.render(scene, scope);
      R.setScissorTest(false); flag.up.scale.setScalar(us); flag.pole.scale.x = flag.pole.scale.z = px; mark.visible = mv;
    }
  }
  const tmp = new T.Vector3();
  function project(x, y, z) { tmp.set(x, y, z).project(cam); return { x: (tmp.x + 1) / 2 * innerWidth, y: (1 - tmp.y) / 2 * innerHeight, front: tmp.z < 1 }; }
  function setMark(p) {
    mark.visible = !!p; if (!p) return; const y = hole.height(p.x, p.z), d = cam.position.distanceTo(tmp.set(p.x, y, p.z)); mark.position.set(p.x, y + 0.05 + d * 0.002, p.z); const k = p.s || Math.max(0.5, d * 0.021); mark.scale.set(k, 1, k * (p.s ? 1 : 1.9));
  }
  return {
    init, resize, pace, load, dress, pose, address, setBall, plantTufts, camAim, camFly, camWatch, camGreen, camOrbit, snap, flow, render, project, setMark, pushTrail,
    clearTrail: () => { trailPts.length = 0; }, hideGolfer: () => { golfer.visible = false; }, showBall: v => { ball.visible = v; if (!v) blob.visible = false; }, showFlag: v => { flag.up.visible = v; },
    get cam() { return cam; }, get golferScale() { return golfer.scale.x; },
  };
})();
