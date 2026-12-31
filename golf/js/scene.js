// 3D の見た目。Three.js (r160) を使う。
const PAL = [
  { top: '#3f7cc0', hor: '#cfdfea', sun: '#fff0dc', sunI: 3.5, amb: 1.55, dir: [0.70, 0.62, 0.52], rough: '#748a49', deep: '#64773f', fair: '#8a9f58', green: '#94ab66', sand: '#e4d6b2', tree: ['#f3c9d6', '#f7d6e0', '#eebccd', '#fbe4ea'], fresh: ['#9dba58', '#86a84c', '#aec468'], pine: '#4c6a3e', leaf: '#ffdbe4', hill: '#4d6b3a', cloud: 1 },
  { top: '#2f70bc', hor: '#c9dcea', sun: '#fff6e6', sunI: 3.7, amb: 1.5, dir: [-0.55, 0.85, 0.42], rough: '#617a3e', deep: '#526a36', fair: '#7a974c', green: '#88a65c', sand: '#e8dbb8', tree: ['#7fa046', '#6d9240', '#8caa4e', '#5f8539'], pine: '#40633a', leaf: '#cfe3a0', hill: '#35592c', cloud: 1 },
  { top: '#2766b4', hor: '#c4d9ea', sun: '#fffaf0', sunI: 3.9, amb: 1.5, dir: [0.42, 0.95, 0.38], rough: '#57713a', deep: '#4a6232', fair: '#6f8e46', green: '#7f9f56', sand: '#ecdfbd', tree: ['#557c37', '#628a3d', '#4b7033', '#6f9444'], pine: '#385a35', leaf: '#ffffff', hill: '#2c5026', cloud: 1 },
  { top: '#3a75b8', hor: '#d6e0e4', sun: '#fff0d6', sunI: 3.6, amb: 1.45, dir: [-0.78, 0.66, 0.28], rough: '#757f48', deep: '#646e3d', fair: '#8b9a55', green: '#90a660', sand: '#e6d8b2', tree: ['#8a9546', '#a29d48', '#728c40', '#b3a452'], pine: '#466138', leaf: '#dccf86', hill: '#52682f', cloud: 2 },
  { top: '#3e74b3', hor: '#e2dccb', sun: '#ffe2b8', sunI: 3.7, amb: 1.35, dir: [0.86, 0.50, 0.24], rough: '#827c4c', deep: '#706b42', fair: '#949a58', green: '#94a65e', sand: '#e6d5ab', tree: ['#a8482c', '#c07a34', '#8f3a28', '#c9a044', '#7d8a40'], pine: '#4b5f37', leaf: '#d8692f', hill: '#7d5a34', cloud: 2 },
  { top: '#4576b6', hor: '#e2dedb', sun: '#ffdcb4', sunI: 3.4, amb: 1.45, dir: [-0.80, 0.42, -0.42], rough: '#a1956c', deep: '#8b7f5e', fair: '#aaa074', green: '#9aa870', sand: '#e6d8b6', tree: ['#8d7f74'], fresh: ['#55703c', '#4b6638'], pine: '#435a3c', leaf: '#fff6e6', hill: '#6b6350', cloud: 2, cloudK: 0.9 },
];
const HAIR = ['#8a6f60', '#8a6f60', '#8a6f60', '#8a6f60', '#a9a29c', '#f4f1ea']; // 髪の写真に掛ける色
const FORM = [0, 1, 2, 2, 3, 4], FACE = [1, 1, 1, 1, 2, 3]; // 年代ごとの体型と肌
const SIZE = [0.8, 0.94, 1, 1, 1, 0.97];
const WEAR = {
  start: ['#ffd23f', '#3c6fb5', '#e5402a'], elite: ['#ffffff', '#1d2f57', '#1d2f57'], club: ['#7fc6e8', '#f1efe6', '#ffffff'], range: ['#f08a2b', '#4b5563', '#f08a2b'],
  protest: ['#e5402a', '#f1efe6', '#ffffff'], univ: ['#20356b', '#d9d2bd', '#20356b'], sales: ['#cfe0ee', '#3a3f4a', '#ffffff'], caddie: ['#f3f1ea', '#2f7a4d', '#2f7a4d'],
  tour: ['#d8262c', '#17181c', '#17181c'], qt: ['#3f7fc0', '#e9e4d3', '#ffffff'], lesson: ['#f4a9b8', '#ffffff', '#ffffff'], compe: ['#8a5fb0', '#d9cfae', '#f3f1ea'], greens: ['#8a8f4a', '#5b4a35', '#d9b44a'],
  major: ['#f6c61d', '#1f2a44', '#ffffff'], king: ['#17181c', '#ffffff', '#d8262c'], champ: ['#2f7a4d', '#e6dfc8', '#ffffff'], keeper: ['#f1efe6', '#7a5a3a', '#7a5a3a'],
  legend: ['#1f5c46', '#f6f1e2', '#f6f1e2'], senior: ['#e46a4a', '#e6dfc8', '#ffffff'], month: ['#7aa7c7', '#8a7a5c', '#f3f1ea'], grand: ['#ffd23f', '#5b6472', '#e5402a'],
};

const View = (() => {
  const T = THREE, V = (x, y, z) => new T.Vector3(x, y, z), C = h => new T.Color(h);
  let R, scene, cam, scope, sun, hemi, nature, hole, pal, course, ball, trail, blob, mark, golfer, G, flag, dots, petals;
  const uni = { uTime: { value: 0 }, uWind: { value: new T.Vector2() } };
  const camPos = V(0, 3, 8), camAt = V(0, 1, 0); let camSnap = true;
  const trailPts = [], REACH = { wood: 0.90, iron: 0.74, wedge: 0.65, putt: 0.44 };
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const lam = (color, o) => new T.MeshLambertMaterial({ color, ...o });
  const mesh = (g, m, x = 0, y = 0, z = 0) => { const o = new T.Mesh(g, m); o.position.set(x, y, z); return o; };
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const tex = c => { const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t; };

  const cache = {}, loader = new T.TextureLoader();
  const img = (n, srgb = true) => cache[n] || (cache[n] = Object.assign(loader.load(`img/${n}.webp`), srgb ? { colorSpace: T.SRGBColorSpace } : {}));
  function init(el, ready) {
    R = new T.WebGLRenderer({ canvas: el, antialias: true, powerPreference: 'high-performance' });
    ratio = Math.min(devicePixelRatio || 1, 2); R.setPixelRatio(ratio);
    R.shadowMap.enabled = true; R.shadowMap.type = T.PCFSoftShadowMap;
    R.toneMapping = T.CustomToneMapping; R.toneMappingExposure = 1.0;
    scene = new T.Scene();
    cam = new T.PerspectiveCamera(50, 1, 0.1, 2400);
    scope = new T.PerspectiveCamera(13, 1, 1, 2400);
    hemi = new T.HemisphereLight('#ffffff', '#7a8a50', 1); scene.add(hemi);
    sun = new T.DirectionalLight('#fff', 2.5); sun.castShadow = true; sun.shadow.mapSize.set(1536, 1536);
    Object.assign(sun.shadow.camera, { left: -4.5, right: 4.5, top: 4.5, bottom: -4.5, near: 1, far: 80 }); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.022; sun.shadow.radius = 2.2;
    scene.add(sun, sun.target);

    ['skin1', 'skin2', 'skin3'].forEach(n => img(n)); nature = makeNature(T, img, uni, R); scene.add(nature.dome, nature.grass);
    T.DefaultLoadingManager.onLoad = () => { loaded = true; if (hole) relight(true); if (ready) { ready(); ready = null; } }; // 写真素材がそろってから、映り込み・影・遠くの木の絵を作る

    ball = mesh(new T.SphereGeometry(BALL_R, 36, 24), new T.MeshStandardMaterial({ color: '#f7f7f4', map: ballSkin(), roughness: 0.3, emissive: '#fff', emissiveIntensity: 0.10, bumpMap: dimples(), bumpScale: 1.2 }));
    ball.material.onBeforeCompile = s => { // カップの中では、穴の影に入る
      Object.assign(s.uniforms, cupU); s.vertexShader = 'varying vec3 wq;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nwq=(modelMatrix*vec4(position,1.)).xyz;');
      s.fragmentShader = CUPLIT + 'varying vec3 wq;\n' + s.fragmentShader.replace('#include <opaque_fragment>', 'vec3 cq=wq-cupC;if(cq.y<0.&&length(cq.xz)<cupR*1.02)outgoingLight*=mix(.62*cupAo(-cq.y),1.,cupSun(cq));\n#include <opaque_fragment>');
    };
    ball.castShadow = true; scene.add(ball);
    blob = mesh(new T.CircleGeometry(0.034, 18).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: '#0c2410', transparent: true, opacity: 0.45, depthWrite: false })); scene.add(blob);
    trail = new T.Mesh(new T.BufferGeometry(), new T.MeshBasicMaterial({ color: '#ff4a2e', transparent: true, opacity: 0.9, toneMapped: false, fog: false, side: T.DoubleSide, depthWrite: false, vertexColors: false }));
    trail.geometry.setAttribute('position', new T.BufferAttribute(new Float32Array(241 * 6), 3).setUsage(T.DynamicDrawUsage));
    const idx = []; for (let i = 0; i < 240; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    trail.geometry.setIndex(idx); trail.frustumCulled = false; scene.add(trail);
    mark = new T.Group();
    mark.add(mesh(new T.RingGeometry(0.72, 1, 40).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: '#fff', transparent: true, opacity: 0.95, depthTest: false })),
      mesh(new T.CircleGeometry(0.2, 20).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: '#e5402a', depthTest: false })));
    mark.renderOrder = 5; mark.children.forEach(c => { c.renderOrder = 5; }); mark.visible = false; scene.add(mark);

    flag = makeFlag(); scene.add(flag);
    G = makeGolferRig(T, img); golfer = G.root; scene.add(golfer);

    const pg = new T.BufferGeometry(); pg.setAttribute('position', new T.BufferAttribute(new Float32Array(150 * 3), 3));
    const dc = canvas(32, 32), dg = dc.getContext('2d'); dg.fillStyle = '#fff'; dg.beginPath(); dg.arc(16, 16, 14, 0, 7); dg.fill();
    dots = new T.Points(pg, new T.PointsMaterial({ color: '#ffffff', map: tex(dc), size: 0.075, transparent: true, opacity: 0.8, depthWrite: false, toneMapped: false }));
    dots.frustumCulled = false; dots.visible = false; dots.data = []; scene.add(dots);

    petals = new T.InstancedMesh(new T.CircleGeometry(0.022, 7).scale(1, 0.7, 1), new T.MeshBasicMaterial({ color: '#fff', side: T.DoubleSide }), 70);
    petals.frustumCulled = false; petals.data = Array.from({ length: 70 }, () => ({ p: V(0, -99, 0), a: Math.random() * 6, s: 0.6 + Math.random() * 0.9 })); scene.add(petals);

    resize();
  }
  // カップの穴。穴の口から日が差す所と、空の光が届く量を計算で出す
  const cupU = { cupC: { value: V(0, -99, 0) }, sunD: { value: V(0, 1, 0) }, ballP: { value: V(0, -99, 0) } };
  const CUPLIT = `uniform vec3 cupC,sunD,ballP;const float cupR=${CUP_R.toFixed(4)},ballR=${BALL_R.toFixed(4)};
    float cupSun(vec3 p){vec2 q=p.xz+sunD.xz/max(sunD.y,.05)*max(-p.y,0.);return 1.-smoothstep(cupR*.96,cupR*1.03,length(q));}
    float cupAo(float d){return 1./(1.+pow(d/cupR,1.5)*1.15);}\n`;
  const cupMat = () => {
    const m = new T.MeshLambertMaterial({ side: T.DoubleSide }); m.onBeforeCompile = s => {
      Object.assign(s.uniforms, cupU); s.vertexShader = 'varying vec3 p,nn,nv,w;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\np=position;nn=normal;nv=normalMatrix*normal;w=(modelMatrix*vec4(position,1.)).xyz;');
      s.fragmentShader = CUPLIT + 'varying vec3 p,nn,nv,w;float h1(vec2 v){return fract(sin(dot(v,vec2(12.98,78.23)))*43758.5);}\n' + s.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal=normalize(nv),nonPerturbedNormal=normal;').replace('#include <color_fragment>', `
        float d=max(-p.y,0.),a=atan(p.z,p.x),g=h1(floor(vec2(a*60.,p.y*900.)));vec3 c=vec3(.74,.75,.72)*(1.-.10*step(.93,fract(a*3.8197)))*(1.-.5*smoothstep(.0015,0.,abs(d-.0275)));
        if(nn.y<.5){c=mix(c,vec3(.115,.075,.042)*(.6+g*.8),1.-smoothstep(.024,.026,d+g*.0015));c=mix(vec3(.10,.17,.045)*(.55+g*.9),c,smoothstep(.003,.008,d+g*.004));}
        else{float r=length(p.xz);c*=.86;c*=mix(.12,1.,smoothstep(.0118,.013,r));c*=1.-.35*smoothstep(.0012,0.,abs(r-.030));}
        diffuseColor.rgb=c;`).replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        vec3 b=p-(ballP-cupC);float near=1.-.72*clamp(ballR*ballR/dot(b,b),0.,1.),ao=cupAo(d);reflectedLight.directDiffuse*=cupSun(p);reflectedLight.indirectDiffuse*=ao*(.55+.45*ao)*near;reflectedLight.indirectDiffuse+=diffuseColor.rgb*directionalLights[0].color*.016*ao;`)
        .replace('#include <opaque_fragment>', 'outgoingLight*=mix(1.,.10,smoothstep(2.2,7.,distance(cameraPosition,w)));\n#include <opaque_fragment>');
    }; return m;
  };
  function digCup() { // 壁の上の縁は、傾いた芝の面に合わせる
    const g = flag.cup, px = flag.position, N = 40, y = a => hole.height(px.x + Math.cos(a) * CUP_R, px.z + Math.sin(a) * CUP_R) - px.y, p = [], n = [], ix = [], put = (x, yy, z, nx, ny, nz) => { p.push(x, yy, z); n.push(nx, ny, nz); };
    for (let i = 0; i <= N; i++) { const a = i / N * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), t = y(a) + 0.0012; for (const v of [t, -0.03, -CUP_D]) put(c * CUP_R, v, s * CUP_R, -c, 0, -s); if (i) { const k = i * 3; for (const j of [0, 1]) ix.push(k + j - 3, k + j, k + j - 2, k + j, k + j + 1, k + j - 2); } }
    const m = p.length / 3; put(0, -CUP_D, 0, 0, 1, 0); for (let i = 0; i <= N; i++) { const a = i / N * Math.PI * 2; put(Math.cos(a) * CUP_R, -CUP_D, Math.sin(a) * CUP_R, 0, 1, 0); if (i) ix.push(m, m + i, m + i + 1); }
    g.geometry.dispose(); g.geometry = new T.BufferGeometry(); g.geometry.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.geometry.setAttribute('normal', new T.Float32BufferAttribute(n, 3)); g.geometry.setIndex(ix);
    cupU.cupC.value.copy(px); cupU.sunD.value.copy(sun.dir); ring.w = 0;
  }
  const ring = { w: 0 };
  function setRing(fd) { // 遠くでは穴が見えにくいので、縁の白い輪を太らせる。寄ると消える
    const w = Math.max(0, Math.min(0.035, (fd - 3) * 0.0035)); flag.rim.visible = w > 0; if (Math.abs(w - ring.w) < 0.0008) return; ring.w = w; const p = flag.rim.geometry.attributes.position, N = p.count / 2 - 1;
    for (let i = 0; i <= N; i++) { const a = i / N * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); [CUP_R, CUP_R + w].forEach((r, k) => p.setXYZ(i * 2 + k, c * r, hole.height(flag.position.x + c * r, flag.position.z + s * r) - flag.position.y + 0.004, s * r)); } p.needsUpdate = true;
  }
  let loaded = false, envFor = -1;
  function relight(force) { if (force || envFor !== season) { scene.environment = nature.envMap(); envFor = loaded ? season : -1; } nature.bake([sun, hemi]); }
  function ballSkin() { // 転がりが見えるように、狙いを合わせる線と印を入れる
    const c = canvas(1024, 512), g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 1024, 512);
    for (const u of [256, 768]) for (let y = 12; y < 190; y++) { const s = Math.sin((y + 0.5) / 512 * Math.PI), w = 7.5 / s; g.fillStyle = '#b3261a'; g.fillRect(u - w / 2, y, w, 1); if (y > 40) for (const e of [-1, 1]) { g.fillStyle = '#2a2f38'; g.fillRect(u + e * 17 / s - 1.3 / s, y, 2.6 / s, 1); } }
    g.fillStyle = '#20242c'; g.textAlign = 'center'; g.textBaseline = 'middle'; for (const [u, v] of [[0, 256], [512, 256], [1024, 256]]) { g.font = '700 62px "Barlow Condensed",sans-serif'; g.fillText('5', u, v); }
    const t = tex(c); t.colorSpace = T.SRGBColorSpace; return t;
  }
  function dimples() { // ボールのくぼみ
    const c = canvas(512, 256), g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 512, 256); for (let j = 0; j < 15; j++) { const v = (j + 0.5) / 15, n = Math.max(3, Math.round(30 * Math.sin(v * Math.PI))); for (let i = 0; i < n; i++) { const w = 7 / Math.sin(v * Math.PI), x = (i + (j % 2) / 2) / n * 512; for (const o of [0, 512, -512]) { g.fillStyle = '#888'; g.beginPath(); g.ellipse(x + o, v * 256, w, 6.6, 0, 0, 7); g.fill(); } } } return new T.CanvasTexture(c);
  }
  let slow = 0, seen = 0, ratio = 0; // 重い端末では解像度を下げて滑らかさを保つ
  function pace(ms) {
    seen++; if (ms > 27) slow++; if (seen < 70) return; const bad = slow / seen > 0.6; seen = slow = 0;
    if (bad) nature.lighter(); if (bad && ratio > 0.8) { ratio = Math.max(0.8, ratio * 0.78); R.setPixelRatio(ratio); R.setSize(innerWidth, innerHeight, false); }
  }
  function resize() {
    const w = innerWidth, h = innerHeight;
    R.setSize(w, h, false); cam.aspect = w / h; cam.fov = w < h ? 56 : 44; cam.updateProjectionMatrix();
  }
  function makeFlag() {
    const g = new T.Group();
    g.pole = mesh(new T.CylinderGeometry(PIN_R, PIN_R, 2.4, 10), lam('#fdfdf6'), 0, 1.1, 0); g.pole.castShadow = true;
    const fg = new T.PlaneGeometry(0.78, 0.5, 12, 3); g.base = fg.attributes.position.array.slice();
    g.cloth = mesh(fg, lam('#e5301f', { side: T.DoubleSide, emissive: '#6a0f06' })); g.cloth.frustumCulled = false;
    g.up = new T.Group(); g.up.add(g.pole, g.cloth);
    g.cup = mesh(new T.BufferGeometry(), cupMat()); g.cup.frustumCulled = false; g.cup.receiveShadow = true;
    const rg = new T.BufferGeometry(), ix = []; for (let i = 0; i < 36; i++) { const k = i * 2; ix.push(k, k + 2, k + 1, k + 2, k + 3, k + 1); } rg.setAttribute('position', new T.BufferAttribute(new Float32Array(37 * 6), 3)); rg.setIndex(ix);
    g.rim = mesh(rg, new T.MeshBasicMaterial({ color: '#fff', polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, side: T.DoubleSide })); g.rim.frustumCulled = false;
    g.add(g.up, g.cup, g.rim);
    return g;
  }
  function fade(k) { for (const m of [flag.pole.material, flag.cloth.material]) { m.transparent = k < 1; m.opacity = k; } flag.pole.castShadow = k > 0.5; }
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
  const kindOf = c => c.putt ? 'putt' : /^[1-9][WU]$/.test(c.id) ? 'wood' : /^(PW|AW|SW)$/.test(c.id) ? 'wedge' : 'iron';
  let holding = '';
  function dress(nodeId, stage) {
    const w = WEAR[nodeId] || WEAR.tour, m = G.m; m.shirt.color.set(w[0]).multiplyScalar(0.92); m.collar.color.set(w[0]).multiplyScalar(0.8); m.pants.color.set(w[1]).multiplyScalar(0.9); m.cap.color.set(w[2]).multiplyScalar(0.95); m.hair.color.set(HAIR[stage]); m.brow.color.set(HAIR[stage]); m.skin.map = img('skin' + FACE[stage]); m.skin.needsUpdate = true;
    G.form(FORM[stage]); holding = ''; golfer.scale.setScalar(SIZE[stage]);
  }
  function pose(s, putt, down) { G.pose(s, down); }

  // ---- コース ----
  let season = 0;
  function load(h, sn) {
    season = sn; if (course) scene.remove(course);
    hole = h; pal = PAL[season];
    const d = V(...pal.dir).normalize();
    sun.color.set(pal.sun); sun.intensity = pal.sunI; sun.dir = d; hemi.color.set(pal.hor).lerp(C(pal.top), 0.35).lerp(C('#fff'), 0.25); hemi.groundColor.set(pal.rough).multiplyScalar(0.7); hemi.intensity = pal.amb;
    scene.fog = new T.Fog(C(pal.hor).lerp(C(pal.top), 0.16), 0.86, 1500);
    course = nature.load(h, sn, pal, d);
    for (const s of [-1, 1]) { const x = s * 3.3, o = mesh(new T.SphereGeometry(0.06, 20, 14), new T.MeshStandardMaterial({ color: season === 5 ? '#f4f4f0' : '#c8321f', roughness: 0.4 }), x, h.height(x, -0.6) + 0.07, -0.6), k = mesh(new T.CylinderGeometry(0.008, 0.008, 0.08, 8), o.material, 0, -0.05, 0); o.castShadow = true; o.add(k); course.add(o); }
    scene.add(course); relight(false);
    flag.position.set(h.pin.x, h.height(h.pin.x, h.pin.z), h.pin.z); digCup();
    uni.uWind.value.set(h.wind.x, h.wind.z);
    petals.material.color.set(pal.leaf); petals.data.forEach(p => { p.p.y = -99; });
    dots.data = []; trailPts.length = 0; camSnap = true;
  }
  function setBall(x, y, z) { const v = Math.hypot(x - ball.position.x, z - ball.position.z); if (v > 1e-5 && v < 1.5) ball.quaternion.premultiply(spinQ.setFromAxisAngle(spinA.set((z - ball.position.z) / v, 0, -(x - ball.position.x) / v), v / BALL_R)); ball.position.set(x, y + BALL_R, z); }
  let jolt = 0;
  const spinQ = new T.Quaternion(), spinA = V(0, 0, 0);
  function address(x, z, aim, club) {
    const k = kindOf(club); if (k !== holding) { holding = k; G.setClub(k); }
    golfer.visible = true; const y = hole.height(x, z), d = REACH[k] * golfer.scale.x, fy = hole.height(x - Math.cos(aim) * d, z - Math.sin(aim) * d);
    golfer.position.set(x, y, z); golfer.rotation.set(0, -aim, -Math.asin(clamp((fy - y) / d, -0.35, 0.35))); // 斜面では足場に合わせて体ごと傾ける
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
  // カップに寄る。u は球が来る向き。hi は 0=転がってくるのを低く待つ 〜 1=穴の中をのぞき込む
  function camCup(u, hi, rev) {
    const p = flag.position, tall = cam.aspect < 1, D = lerp(rev ? 1.15 : 0.98, 0.36, hi) * (tall ? 1 : 0.82), H = lerp(rev ? 0.42 : 0.46, 0.88, hi) * (tall ? 1 : 0.86), a = rev ? 0.38 : 2.42, c = Math.cos(a), s = Math.sin(a), dx = u.x * c - u.z * s, dz = u.x * s + u.z * c;
    want.p.set(p.x + dx * D, p.y + H, p.z + dz * D); want.a.set(p.x - u.x * (rev ? 0.12 : 0.04) * (1 - hi), p.y - 0.02 - 0.03 * hi, p.z - u.z * (rev ? 0.12 : 0.04) * (1 - hi)); want.k = hi ? 5 : 4.2; tight = true; zoom = lerp(0.92, 0.66, hi);
  }
  function camMiss(u, b, rev) { // 外れたら少し引いて、カップと、行き過ぎていく球の両方を見せる
    const p = flag.position, dx = b.x - p.x, dz = b.z - p.z, d = Math.hypot(dx, dz), D = 0.95 + d * 1.15, a = rev ? 0.38 : 2.42, c = Math.cos(a), s = Math.sin(a), mx = p.x + dx * 0.55, mz = p.z + dz * 0.55;
    want.p.set(mx + (u.x * c - u.z * s) * D, p.y + 0.6 + d * 0.75, mz + (u.x * s + u.z * c) * D); want.a.set(mx, p.y, mz); want.k = 4; tight = true; zoom = 0.92; clear(want.p, 0.4);
  }
  // 決めたあとの表情。カップの側から見上げる
  function camCheer(k) {
    const s = golfer.scale.x, b = cheerAt, tall = cam.aspect < 1, D = (tall ? 2.75 : 3.35) - k * 0.25, side = tall ? 0.62 : 0.9, y = golfer.position.y; want.p.set(b.x + b.ux * D * s - b.uz * side, y + 0.95 * s, b.z + b.uz * D * s + b.ux * side); want.a.set(b.x - b.uz * (tall ? 0 : -0.95), y + (tall ? 1.16 : 1.38) * s, b.z + b.ux * (tall ? 0 : -0.95)); want.k = 6; clear(want.p, 0.5);
  }
  let tight = false, cheerAt = null, zoom = 1, zoomed = 1;
  function faceCup(from, club) { // 打った場所で体をカップに向ける
    const k = kindOf(club), p = hole.pin, dx = p.x - from.x, dz = p.z - from.z, L = Math.hypot(dx, dz) || 1, aim = Math.atan2(dx, -dz), d = REACH[k] * golfer.scale.x; if (k !== holding) { holding = k; G.setClub(k); }
    const bx = from.x - Math.cos(aim) * d, bz = from.z - Math.sin(aim) * d, r = G.rig.position, s = golfer.scale.x; const h = Math.hypot(sun.dir.x, sun.dir.z), fx = dx / L + sun.dir.x / h * 0.9, fz = dz / L + sun.dir.z / h * 0.9, n = Math.hypot(fx, fz) || 1; cheerAt = { x: bx, z: bz, ux: fx / n, uz: fz / n }; // 顔に日が当たるように、少し太陽の側へ向ける
    golfer.visible = true; golfer.rotation.set(0, Math.atan2(-fz, fx), 0); const o = V(r.x * s, 0, r.z * s).applyEuler(golfer.rotation); golfer.position.set(bx - o.x, hole.height(bx, bz), bz - o.z);
  }
  function camBack(b) { // カップの向こう側から、ボールまでの線を見る
    const p = hole.pin, dx = p.x - b.x, dz = p.z - b.z, L = Math.hypot(dx, dz) || 1, D = 2.6 + L * 0.25;
    want.p.set(p.x + dx / L * D, hole.height(p.x, p.z) + 0.9 + L * 0.05, p.z + dz / L * D); want.a.set(b.x + dx * 0.35, hole.height(b.x, b.z) + 0.1, b.z + dz * 0.35); want.k = 4; clear(want.p, 0.5);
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
  function free(v) { want.p.set(v[0], v[1], v[2]); want.a.set(v[3], v[4], v[5]); } // 検証用の自由な視点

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
    petals.visible = season === 0 || season >= 4; if (!petals.visible) return; // 花びら・落ち葉・粉雪の季節だけ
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
    const z = tight ? zoom : 1; if (camSnap) zoomed = z; if (Math.abs(zoomed - z) > 0.002 || camSnap) { zoomed = lerp(zoomed, z, 1 - Math.exp(-4 * dt)); cam.fov = 2 * Math.atan(Math.tan((cam.aspect < 1 ? 56 : 44) * Math.PI / 360) * zoomed) * 180 / Math.PI; cam.updateProjectionMatrix(); }
    if (camSnap) { camPos.copy(want.p); camAt.copy(want.a); camSnap = false; } else { const k = 1 - Math.exp(-want.k * dt); camPos.lerp(want.p, k); camAt.lerp(want.a, k); }
    cam.position.copy(camPos); clear(cam.position, 0.3); if (jolt > 0) { jolt -= dt; cam.position.y -= Math.sin(jolt * 60) * jolt * 0.05; } cam.lookAt(camAt);
    nature.dome.position.copy(cam.position);
    const near = tight && cam.position.distanceTo(flag.position) < 2.6, focus = near ? flag.position : golfer.visible ? golfer.position : ball.position, sc = sun.shadow.camera, ext = near ? 1.1 : 4.5; if (sc.right !== ext) { sc.left = sc.bottom = -ext; sc.right = sc.top = ext; sc.updateProjectionMatrix(); } // カップに寄ったら影も細かく
    sun.target.position.copy(focus); sun.position.copy(focus).addScaledVector(sun.dir, 34);
    const bd = cam.position.distanceTo(ball.position); ball.scale.setScalar(Math.max(1, bd / 3.6)); ball.position.y += BALL_R * (ball.scale.x - 1); const gy = hole.height(ball.position.x, ball.position.z);
    blob.position.set(ball.position.x, gy + 0.02, ball.position.z); blob.scale.setScalar(Math.max(1, bd / 3.8)); blob.visible = ball.position.y - gy > 0.12;
    const fd = cam.position.distanceTo(flag.position); flag.pole.scale.x = flag.pole.scale.z = clamp(fd / 14, 1, 13); setRing(fd); cupU.ballP.value.copy(ball.visible ? ball.position : AWAY); flag.up.scale.setScalar(clamp(fd / 85, 1, 2.1));
    waveFlag(t); drift(dt, t); drawTrail();
    R.setScissorTest(false); R.setViewport(0, 0, innerWidth, innerHeight); nature.detail(cam.position); R.render(scene, cam); info.tri = R.info.render.triangles; const lift = BALL_R * (ball.scale.x - 1);
    if (scopeBox) {
      const p = flag.position, d = V(golfer.position.x - p.x, 0, golfer.position.z - p.z).normalize(), mv = mark.visible;
      scope.position.set(p.x + d.x * 13, 0, p.z + d.z * 13); scope.position.y = Math.max(p.y + 2.2, hole.height(scope.position.x, scope.position.z) + 1.2); scope.lookAt(p.x, p.y + 1.35, p.z); scope.aspect = scopeBox.w / scopeBox.h; scope.updateProjectionMatrix();
      const us = flag.up.scale.x, px = flag.pole.scale.x; flag.up.scale.setScalar(1); flag.pole.scale.x = flag.pole.scale.z = 1; mark.visible = false;
      const y = innerHeight - scopeBox.y - scopeBox.h; R.setScissorTest(true); R.setScissor(scopeBox.x, y, scopeBox.w, scopeBox.h); R.setViewport(scopeBox.x, y, scopeBox.w, scopeBox.h); nature.grass.visible = false; nature.detail(scope.position); R.render(scene, scope); nature.grass.visible = true; info.scope = R.info.render.triangles;
      R.setScissorTest(false); flag.up.scale.setScalar(us); flag.pole.scale.x = flag.pole.scale.z = px; mark.visible = mv;
    }
    ball.position.y -= lift;
  }
  const info = {}, tmp = new T.Vector3(), AWAY = V(0, -99, 0);
  function project(x, y, z) { tmp.set(x, y, z).project(cam); return { x: (tmp.x + 1) / 2 * innerWidth, y: (1 - tmp.y) / 2 * innerHeight, front: tmp.z < 1 }; }
  function setMark(p) {
    mark.visible = !!p; if (!p) return; const y = hole.height(p.x, p.z), d = cam.position.distanceTo(tmp.set(p.x, y, p.z)); mark.position.set(p.x, y + 0.05 + d * 0.002, p.z); const k = p.s || Math.max(0.5, d * 0.021); mark.scale.set(k, 1, k * (p.s ? 1 : 1.9));
  }
  return {
    init, resize, pace, load, dress, pose, address, setBall, plantTufts: (x, z) => nature.plant(x, z), camAim, camFly, camWatch, camGreen, camBack, camCup, camMiss, camCheer, faceCup, camOrbit, wide: () => { tight = false; }, jolt: () => { if (!still) jolt = 0.12; }, cheer: (t, big) => G.cheer(t, big), snap, free, flow, render, project, setMark, pushTrail, plan: () => nature.plan,
    clearTrail: () => { trailPts.length = 0; }, hideGolfer: () => { golfer.visible = false; }, showBall: v => { ball.visible = v; if (!v) blob.visible = false; }, showFlag: v => { flag.up.visible = v; fade(1); }, fadeFlag: k => { fade(k); flag.up.visible = k > 0.01; },
    get cam() { return cam; }, get golferScale() { return golfer.scale.x; }, get rig() { return G; }, get three() { return { R, scene, sun, hemi, nature, info }; },
  };
})();
