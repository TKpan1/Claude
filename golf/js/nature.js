// 空・山・芝・木・水。写真素材と事前計算した画像（img/）に、季節の色と光を実行時に付ける。
// 葉・樹皮・芝の写真は ez-tree のもの（MIT License, Copyright (c) 2024 Daniel Greenheck。全文は img/LICENSE-ez-tree.txt）。
const makeNature = (T, img, uni, R) => {
  const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), C = h => new T.Color(h), H = T.ShaderChunk;
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const keep = (n, srgb, wrap) => { const t = img(n, srgb); t.keep = true; if (wrap) t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8; return t; };
  const flat = t => { t.minFilter = T.LinearFilter; t.generateMipmaps = false; return t; };
  const turf = keep('turf', false, true), leafMap = keep('leaf', true), bark = keep('bark', true, true), hillMap = flat(keep('hill', false)), clouds = [flat(keep('sky1', false)), flat(keep('sky2', false))];

  // ---- 全体に効く描き方 ----
  // 霞：遠いほど空の色へ。near=濃さの上限、far=かすむ距離
  H.fog_fragment = '#ifdef USE_FOG\n gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,fogNear*(1.-exp(-vFogDepth/fogFar)));\n#endif';
  // 明るさのまとめ方。写真のように白へなだらかに飛ばし、色とコントラストを少し戻す
  H.tonemapping_pars_fragment = H.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }', 'vec3 CustomToneMapping( vec3 color ){ color=max(AgXToneMapping(color),0.); float l=dot(color,vec3(.2126,.7152,.0722)); color=max(mix(vec3(l),color,1.16),0.); return clamp(pow(color,vec3(1.16))*1.12,0.,1.); }');
  H.lights_fragment_maps = H.lights_fragment_maps.replace('iblIrradiance += getIBLIrradiance( geometryNormal );', ''); // まわりの明るさは半球の光で付け、環境画像は映り込みだけに使う
  const SHADED = H.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight ); directLight.color*=treeShade;');
  const ONE = 'vec3 normal=normalize(vNormal);vec3 nonPerturbedNormal=normal;float faceDirection=1.;';

  // ---- 空と遠くの山 ----
  const S = { tCloud: { value: clouds[0] }, tHill: { value: hillMap }, top: { value: C('#fff') }, hor: { value: C('#fff') }, sunC: { value: C('#fff') }, sunD: { value: V(0, 1, 0) }, sunA: { value: 0 }, hillC: { value: C('#fff') }, cloudK: { value: 1 }, snow: { value: 0 } };
  const SKY = `uniform sampler2D tCloud,tHill;uniform vec3 top,hor,sunC,sunD,hillC;uniform float sunA,cloudK,snow;
    vec3 skyAt(vec3 n,float disc){
      float el=asin(clamp(n.y,-1.,1.)),u=fract((atan(n.x,n.z)-sunA)/6.2831853+.5),h=max(n.y,0.),s=max(dot(n,sunD),0.);
      vec3 c=mix(hor,top,1.-exp(-h*3.1));c=mix(c,hor*1.03,exp(-h*16.)*.75);
      c+=sunC*(pow(s,8.)*.10+pow(s,60.)*.16);
      float v=clamp(pow(max(el,0.)/1.5707963,.7407407),.002,.998);
      float a=texture2D(tCloud,vec2(u,v*.5)).r*cloudK*smoothstep(.0,.05,h),q=texture2D(tCloud,vec2(u,.5+v*.5)).r/.72;
      float lit=clamp((q-.12)/.86,0.,1.25);vec3 k=mix(mix(top,vec3(.40,.44,.52),.6),mix(vec3(1.),sunC,.35)*.98,min(lit,1.))+max(lit-1.,0.)*.3;
      c=mix(c,mix(k,hor,exp(-h*9.)*.62),a);
      c+=disc*sunC*(smoothstep(.99985,.99994,s)*2.+pow(s,900.)*.8)*(1.-a*.9);
      float e=(el*57.29578+.4)/8.8;if(e<1.){float w=step(.5,u),x=clamp(fract(u*2.),.00013,.99987),y=clamp(1.-e,.004,.996);
        float cv=e<0.?1.:texture2D(tHill,vec2(x,1.-(w*3.+2.+y)/6.)).r;
        if(cv>.002){float l=texture2D(tHill,vec2(x,1.-(w*3.+y)/6.)).r,d=texture2D(tHill,vec2(x,1.-(w*3.+1.+y)/6.)).r,m=1200.*exp(d*3.0758),z=1.-exp(-m/7600.);
          vec3 g=mix(hillC,vec3(.55),snow*smoothstep(.62,.9,d))*(.16+l*1.15);g=mix(hillC*.60,g,smoothstep(.10,.30,e));g=mix(g,mix(hor,top,.30)*.93,z);c=mix(c,g,cv);}}
      return c;}`;
  const dome = new T.Mesh(new T.SphereGeometry(1900, 48, 24), new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, fog: false, toneMapped: false, uniforms: S,
    vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 d;${SKY}void main(){gl_FragColor=vec4(min(skyAt(normalize(d),1.),1.),1.);\n#include <colorspace_fragment>\n}` }));
  dome.renderOrder = 2; dome.frustumCulled = false; // 地面や木を描いたあと、見えている所だけ空を塗る
  let pm = null, env = null;
  function envMap() { // 金属や靴、水に映る空
    pm = pm || new T.PMREMGenerator(R); const s = new T.Scene(), d = new T.Mesh(new T.SphereGeometry(50, 32, 16), dome.material), g = new T.Mesh(new T.CircleGeometry(49, 24).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: C(pal.rough).multiplyScalar(0.9), toneMapped: false })); g.position.y = -1.6; s.add(d, g);
    const old = env; env = pm.fromScene(s, 0.01, 0.1, 100); if (old) old.dispose(); d.geometry.dispose(); g.geometry.dispose(); g.material.dispose(); return env.texture;
  }

  // ---- 風で揺れる形 ----
  const SWAY = k => `{ vec3 o=vec3(instanceMatrix[3][0],0.,instanceMatrix[3][2]);float w=length(uWind);
    float f=(.55+.45*sin(uTime*(1.4+w*.32)+o.x*.35+o.z*.27))*max(position.y,0.)*${k.toFixed(3)};
    vec2 b=uWind*.03*f;mat3 im=mat3(instanceMatrix);vec3 l=vec3(b.x,0.,b.y);transformed+=vec3(dot(im[0],l),0.,dot(im[2],l))/max(dot(im[0],im[0]),.0001); }`;

  // ---- 地面の塗り分け ----
  let pal = null, season = 0, hole = null, G = null; const softs = {};
  const soft = col => { if (softs[col]) return softs[col]; const c = canvas(64, 64), g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, col); gr.addColorStop(0.45, col + 'b0'); gr.addColorStop(1, col + '00'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return softs[col] = c; };
  // mask のときは色の代わりに R=草の長さ、G=砂、B=林の中 を塗る
  const MASK = { deep: '#ff0000', rough: '#a80000', fair: '#480000', fringe: '#380000', green: '#000000', tee: '#280000', sand: '#00ff00', shore: '#30c000', water: '#00ff00' };
  function paint(g, h, sc, x0, z0, P, mask) {
    const E = (e, k = 1) => { g.beginPath(); g.ellipse(e.x, e.z, e.rx * k, e.rz * k, e.rot, 0, 7); };
    g.setTransform(sc, 0, 0, sc, -x0 * sc, -z0 * sc); g.lineCap = 'round'; g.lineJoin = 'round';
    const path = ex => { g.beginPath(); h.line.forEach((p, i) => i ? g.lineTo(p.x, p.z) : g.moveTo(p.x, p.z + ex)); g.lineTo(h.green.x, h.green.z - ex - (h.end - h.len)); };
    g.fillStyle = mask ? '#ff00ff' : P.deep; g.fillRect(x0, z0, 4000, 4000);
    if (mask) for (let i = 0; i <= 8; i++) { path(26); g.lineWidth = (h.half + 48 - i * 1.6) * 2; g.strokeStyle = `rgb(255,0,${Math.round(255 * (1 - i / 8))})`; g.stroke(); }
    const rnd = makeRng(h.seed + 5), spot = (col, x, z, rx, rz, rot, al) => { g.save(); g.translate(x, z); g.rotate(rot); g.scale(rx, rz); g.globalAlpha = al; g.drawImage(soft(col), -1, -1, 2, 2); g.restore(); };
    for (let i = 0; i < (mask ? 1 : 5); i++) { path(26); g.lineWidth = (h.half + 13 + (mask ? 0 : 2 - i)) * 2; g.globalAlpha = mask ? 1 : 0.34; g.strokeStyle = P.rough; g.stroke(); } g.globalAlpha = 1;
    if (!mask) for (let i = 0; i < 1100; i++) { const z = 34 - rnd() * (h.end + 90), x = h.centerX(z) + (rnd() - 0.5) * (h.half + 46) * 2, r = 1.5 + rnd() * 8; spot(rnd() < 0.5 ? '#c9cf86' : '#12331a', x, z, r * (1.2 + rnd()), r, rnd() * 3, 0.07 + rnd() * 0.12); }
    const L = [], Q = []; h.line.forEach((p, i) => { if (i / 40 >= h.fwFrom - 0.001) { L.push([p.x - h.half, p.z]); Q.unshift([p.x + h.half, p.z]); } });
    const fw = () => { g.beginPath(); if (h.site === 'range') g.rect(-h.half, -h.end, h.half * 2, h.end - 5); else { const a = [...L, ...Q]; a.forEach(([x, z], i) => { const n = a[(i + 1) % a.length]; i ? g.quadraticCurveTo(x, z, (x + n[0]) / 2, (z + n[1]) / 2) : g.moveTo((x + n[0]) / 2, (z + n[1]) / 2); }); g.closePath(); } };
    fw(); if (!mask) { g.lineWidth = 3.2; g.strokeStyle = P.fair; g.globalAlpha = 0.4; g.stroke(); g.globalAlpha = 1; } g.fillStyle = P.fair; g.fill();
    if (!mask) { // 刈り目は進行方向に交互。むらも少し
      g.save(); fw(); g.clip(); for (let z = -4, i = 0; z > -h.end; z -= 7, i++) { g.globalAlpha = i % 2 ? 0.075 : 0.10; g.fillStyle = i % 2 ? '#f3f6c4' : '#0e3316'; g.fillRect(-160, z - 7, 320, 7); }
      for (let i = 0; i < 260; i++) { const z = -rnd() * h.end; spot(rnd() < 0.5 ? '#d6d391' : '#1d4a20', h.centerX(z) + (rnd() - 0.5) * h.half * 2.2, z, 2 + rnd() * 9, 1 + rnd() * 4, rnd() * 3, 0.05 + rnd() * 0.09); } g.restore();
      if (h.site === 'range') { g.fillStyle = '#f6f7ee'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '700 9px "Barlow Condensed",sans-serif'; for (let y = 50; y <= 300; y += 50) { const z = -y / YD; g.globalAlpha = 0.72; g.fillRect(-h.half, z - 0.25, h.half * 2, 0.5); g.globalAlpha = 0.86; for (const x of [-19, 19]) { g.save(); g.translate(x, z + 7.5); g.scale(1, 1.7); g.fillText(y, 0, 0); g.restore(); } } g.globalAlpha = 1; }
    }
    for (const w of h.waters) { E(w, 1.14); g.fillStyle = P.deep; g.fill(); E(w, 1.055); g.fillStyle = P.shore; g.fill(); E(w, 1.0); g.fillStyle = P.water; g.fill(); }
    if (h.strip) { const s = h.strip, w = 3000, links = h.site === 'links'; g.fillStyle = links ? P.sand : P.shore; g.fillRect(s.side > 0 ? s.x - (links ? 7 : 4) : -s.x + (links ? 7 : 4) - w, z0 - 10, w, 4000); g.fillStyle = links ? P.shore : P.water; g.fillRect(s.side > 0 ? s.x : -s.x - w, z0 - 10, w, 4000); }
    E(h.green, 1.14); g.fillStyle = P.fringe; g.fill();
    g.save(); E(h.green); g.fillStyle = P.green; g.fill(); if (!mask) { g.clip(); for (let i = -18; i < 18; i++) { g.globalAlpha = 0.055; g.fillStyle = i % 2 ? '#fbffd8' : '#0f4a1c'; g.fillRect(h.green.x + i * 0.9, h.green.z - 26, 0.9, 52); } for (let i = 0; i < 90; i++) spot(rnd() < 0.5 ? '#dfe3a0' : '#1f5a28', h.green.x + (rnd() - 0.5) * 30, h.green.z + (rnd() - 0.5) * 30, 1 + rnd() * 3, 1 + rnd() * 3, 0, 0.05 + rnd() * 0.07); } g.restore();
    const d = sun; for (const b of h.bunkers) {
      if (!mask) { E(b, 1.16); g.globalAlpha = 0.3; g.fillStyle = P.deep; g.fill(); E(b, 1.06); g.globalAlpha = 0.6; g.fill(); g.globalAlpha = 1; } E(b); g.fillStyle = P.sand; g.fill();
      if (mask) continue; g.save(); E(b); g.clip(); // 太陽側の縁の影と、レーキの筋
      for (let i = 0; i < 5; i++) { g.strokeStyle = '#6b5632'; g.globalAlpha = 0.09; g.lineWidth = 0.35 + i * 0.34; g.beginPath(); g.ellipse(b.x - d.x * 0.35, b.z - d.z * 0.35, b.rx * 1.03, b.rz * 1.03, b.rot, 0, 7); g.stroke(); }
      if (sc > 9) { g.lineWidth = 0.05; for (let i = -30; i < 30; i++) for (const [o, c, a] of [[0, '#8d7748', 0.28], [0.06, '#fff8e2', 0.3]]) { g.globalAlpha = a; g.strokeStyle = c; g.beginPath(); g.moveTo(b.x - 9, b.z + i * 0.26 + o); g.quadraticCurveTo(b.x, b.z + i * 0.26 + 1.3 + o, b.x + 9, b.z + i * 0.26 + o); g.stroke(); } }
      g.restore();
    }
    g.globalAlpha = 1; g.fillStyle = P.fair; g.fillRect(-5, -5.6, 10, 11.2); g.fillStyle = P.tee; g.fillRect(-3.8, -4.2, 7.6, 8.4); if (!mask) { for (let i = 0; i < 6; i++) { g.globalAlpha = 0.06; g.fillStyle = i % 2 ? '#fbffd8' : '#0f4a1c'; g.fillRect(-3.8 + i * 1.267, -4.2, 1.267, 8.4); } g.globalAlpha = 1; }
  }
  const sun = V(0, 1, 0); let plan = null;

  const GVARS = 'uniform sampler2D tMask,gMap,gMask,tTurf,tShade;uniform vec4 bx,gb;uniform vec2 sl;uniform vec3 sunD;\n';
  function ground(h) {
    const lines = (a, b, step, dense) => { const out = new Set(); for (let v = a; v <= b; v += step) out.add(+v.toFixed(2)); for (const [c, r, st] of dense) for (let v = c - r; v <= c + r; v += st) out.add(+v.toFixed(2)); return [...out].sort((p, q) => p - q).filter((v, i, arr) => !i || v - arr[i - 1] > 0.3); };
    const wide = 95 + Math.abs(h.bend) / 2, near = h.bunkers.filter(b => Math.hypot(b.x - h.green.x, b.z - h.green.z) > 40);
    const xs = [-900, -600, -420, -300, -220, -160, ...lines(-wide, wide, 5, [[0, 20, 0.8], ...near.map(b => [b.x, 8, 1]), ...h.waters.map(w => [w.x, w.rx * 1.5, 1.6]), ...(h.strip ? [[h.strip.x * h.strip.side, 10, 1.5]] : [])]), 160, 220, 300, 420, 600, 900].filter((v, i, a) => !i || v > a[i - 1]);
    const zs = [-h.end - 900, -h.end - 600, -h.end - 400, -h.end - 260, -h.end - 170, ...lines(-h.end - 110, 40, 5, [[-h.len, 23, 0.8], [0, 7, 1], ...near.map(b => [b.z, 10, 1.2]), ...h.waters.map(w => [w.z, w.rz * 1.5, 1.8])]), 70, 120, 220, 400, 700];
    for (const [a, c] of [[xs, h.pin.x], [zs, h.pin.z]]) { const i = a.findIndex(v => v > c - 1.4), j = a.findIndex(v => v > c + 1.4); a.splice(i, j - i, ...Array.from({ length: 14 }, (_, k) => c - 1.3 + k * 0.2)); } // カップのまわりは、球が浮いて見えないように細かく
    const nx = xs.length, nz = zs.length, pos = new Float32Array(nx * nz * 3), nor = new Float32Array(nx * nz * 3), idx = [], lot = [], b = { x: -wide, z: -h.end - 90, w: wide * 2, l: h.end + 130 }, n = V();
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const k = j * nx + i, x = xs[i], z = zs[j], e = 0.4; pos.set([x, h.height(x, z), z], k * 3); n.set(h.height(x - e, z) - h.height(x + e, z), 2 * e, h.height(x, z - e) - h.height(x, z + e)).normalize(); nor.set([n.x, n.y, n.z], k * 3);
      if (i && j) (Math.hypot((x + xs[i - 1]) / 2 - h.pin.x, (z + zs[j - 1]) / 2 - h.pin.z) < 1.9 ? lot : idx).push(k - nx - 1, k - 1, k - nx, k - nx, k - 1, k);
    }
    const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(pos, 3)); geo.setAttribute('normal', new T.BufferAttribute(nor, 3)); geo.setIndex(idx.concat(lot)); geo.addGroup(0, idx.length, 0); geo.addGroup(idx.length, lot.length, 1); // 二つ目は、穴の開くカップのまわり
    const P = { deep: pal.deep, rough: pal.rough, fair: pal.fair, fringe: pal.fair, green: pal.green, tee: pal.green, sand: pal.sand, shore: '#8f8258', water: '#5c5a3c' }, gs = 60, gx = h.green.x - gs / 2, gz = h.green.z - gs / 2;
    const make = (w, l, sc, x0, z0, pp, mask) => { const c = canvas(Math.ceil(w * sc), Math.ceil(l * sc)); paint(c.getContext('2d'), h, sc, x0, z0, pp, mask); const t = new T.CanvasTexture(c); if (!mask) t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t; };
    const sc = Math.min(6, 4000 / b.l), sl = new T.Vector2(sun.x / sun.y, sun.z / sun.y);
    G = { map: make(b.w, b.l, sc, b.x, b.z, P), mask: make(b.w, b.l, sc / 2, b.x, b.z, MASK, true), gMap: make(gs, gs, 1024 / gs, gx, gz, P), gMask: make(gs, gs, 512 / gs, gx, gz, MASK, true), rt: new T.WebGLRenderTarget(1024, Math.min(4096, Math.ceil(1024 * b.l / b.w)), { depthBuffer: false, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter }) };
    plan = { c: G.map.image, x: b.x, z: b.z, w: b.w, l: b.l, gc: G.gMap.image, gx, gz, gs, deep: P.deep }; // コース図にも同じ絵を使う
    G.u = { tMask: { value: G.mask }, gMap: { value: G.gMap }, gMask: { value: G.gMask }, tTurf: { value: turf }, tShade: { value: G.rt.texture }, bx: { value: new T.Vector4(b.x, b.z, b.w, b.l) }, gb: { value: new T.Vector4(gx, gz, gs, gs) }, sl: { value: sl }, sunD: { value: sun }, floorC: { value: C(pal.deep).multiplyScalar(0.42).lerp(C('#2a2415'), 0.35) } };
    const hook = cup => s => {
      Object.assign(s.uniforms, G.u, { cupP: { value: new T.Vector3(h.pin.x, h.pin.z, CUP_R) } });
      s.vertexShader = 'varying vec3 wp;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nwp=position;').replace('#include <uv_vertex>', '');
      s.fragmentShader = (cup ? '#define CUP\n' : '') + 'varying vec3 wp;uniform vec3 floorC,cupP;\n' + GVARS + s.fragmentShader.replace('#include <map_pars_fragment>', 'uniform sampler2D map;').replace('#include <map_fragment>', `
        vec3 gV=cameraPosition-wp;float gd=length(gV);gV/=gd;vec2 P=wp.xz;
        #ifdef CUP
          float cd=distance(P,cupP.xy);if(cd<cupP.z)discard;
        #endif
        vec3 t1=texture2D(tTurf,P*.62).rgb,t2=texture2D(tTurf,P.yx*.173+.31).rgb,t3=texture2D(tTurf,P*.0287+.7).rgb;
        vec2 jt=(vec2(t1.b+t2.b,t1.r+t2.g)-1.)*.34;
        vec2 uv=vec2((P.x+jt.x-bx.x)/bx.z,1.-(P.y+jt.y-bx.y)/bx.w),q=vec2((P.x+jt.x*.5-gb.x)/gb.z,1.-(P.y+jt.y*.5-gb.y)/gb.w);
        float gi=step(.01,q.x)*step(q.x,.99)*step(.01,q.y)*step(q.y,.99);
        vec3 base=mix(texture2D(map,uv).rgb,texture2D(gMap,q).rgb,gi),mk=mix(texture2D(tMask,uv).rgb,texture2D(gMask,q).rgb,gi);
        float rg=mk.r,sd=mk.g,wood=mk.b;
        vec3 t4=texture2D(tTurf,P.yx*.0067+.13).rgb;float lift=1.+smoothstep(3.,30.,gd)*1.6;
        float v=1.+(t1.r-.5)*mix(.7,1.7,rg)+((t2.r-.5)*mix(.35,1.35,rg)+(t3.b-.5)*mix(.45,1.35,rg))*lift+(t4.b-.5)*mix(.5,1.3,rg)*1.5;
        vec3 gc=base*max(v,.1);gc=mix(gc,gc*vec3(1.34,1.10,.80),smoothstep(.45,1.0,t2.g*.45+t3.g*.45+t4.g*.35)*mix(.22,.55,rg));
        gc*=mix(1.,mix(1.10,.74,max(gV.y,0.)),rg);
        #ifdef CUP
          float fine=(1.-smoothstep(.7,1.6,cd))*(1.-smoothstep(1.2,3.,gd)); // 寄ったときだけ、刈った芝の粒を見せる
          vec3 f1=texture2D(tTurf,P*2.9+.17).rgb,f2=texture2D(tTurf,P.yx*6.7+.41).rgb;gc*=1.+fine*((f1.r-.5)*1.1+(f2.g-.5)*1.15);
          gc*=1.-.30*fine*(1.-smoothstep(cupP.z,cupP.z+.012,cd));
        #endif
        vec3 sc=base*(1.+(t1.r-.5)*.34+(t2.r-.5)*.16+(t3.b-.5)*.25);
        diffuseColor.rgb=mix(gc,sc,sd);diffuseColor.rgb=mix(diffuseColor.rgb,floorC*(.55+t2.r*.9),wood*.8);
        vec2 gs=vec2(texture2D(tTurf,(P+vec2(.014,0.))*.62).b-t1.b,texture2D(tTurf,(P+vec2(0.,.014))*.62).b-t1.b)*mix(1.1,3.0,rg)*(1.-sd*.6);
        gs+=vec2(texture2D(tTurf,(P+vec2(.05,0.)).yx*.173+.31).b-t2.b,texture2D(tTurf,(P+vec2(0.,.05)).yx*.173+.31).b-t2.b)*mix(.5,3.6,rg)*lift*(1.-sd*.7);
        #ifdef CUP
          gs+=vec2(texture2D(tTurf,(P+vec2(.003,0.))*2.9+.17).b-f1.b,texture2D(tTurf,(P+vec2(0.,.003))*2.9+.17).b-f1.b)*2.2*fine;
        #endif
        vec2 us=vec2((P.x-sl.x*wp.y-bx.x)/bx.z,1.-(P.y-sl.y*wp.y-bx.y)/bx.w);float ins=step(0.,us.x)*step(us.x,1.)*step(0.,us.y)*step(us.y,1.);
        float treeShade=mix(1.,mix(.05,1.,texture2D(tShade,us).r),ins),treeAmb=mix(1.,mix(.62,1.,texture2D(tShade,us,4.).r),ins)*mix(1.,.6,wood);`)
        .replace('#include <normal_fragment_maps>', 'normal=normalize(normal+mat3(viewMatrix)*vec3(-gs.x,0.,-gs.y));')
        .replace('#include <lights_fragment_begin>', SHADED)
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        #if NUM_DIR_LIGHTS > 0
          reflectedLight.directDiffuse+=directionalLights[0].color*treeShade*pow(max(dot(-gV,sunD),0.),4.)*(1.-sd)*diffuseColor.rgb*vec3(.95,1.,.5)*.26;
        #endif
        reflectedLight.indirectDiffuse*=treeAmb;`);
    };
    const mats = [false, true].map(cup => { const m = new T.MeshLambertMaterial({ map: G.map }); m.onBeforeCompile = hook(cup); m.customProgramCacheKey = () => cup ? 'ground-cup' : 'ground'; return m; });
    const o = new T.Mesh(geo, mats); o.receiveShadow = true; return o;
  }

  // ---- ボールのまわりの草。色は足もとの地面から取り、継ぎ目を見せない ----
  const MAXG = 8000; let grassN = MAXG;
  const grass = (() => {
    const p = [], n = [], uv = [], rnd = makeRng(33);
    for (let i = 0; i < 11; i++) {
      const a = i * 2.4 + rnd(), q = 0.1 + rnd() * 0.9, l = (rnd() - 0.35) * 0.7, h = 0.5 + rnd() * 0.5, w = 0.030 + rnd() * 0.022, c = Math.cos(a), s = Math.sin(a), b = a + (rnd() - 0.5) * 2, tx = -Math.sin(b) * w, tz = Math.cos(b) * w;
      const at = (t, k, e) => { const r = q + l * t * t; return [c * r + tx * k * e, h * (t - 0.18 * t * t), s * r + tz * k * e]; }, A = [at(0, 1, 1), at(0, 1, -1), at(0.55, 0.8, 1), at(0.55, 0.8, -1), at(1, 0, 0)];
      for (const [t, k] of [[0, 0], [1, 0], [2, 0.55], [1, 0], [3, 0.55], [2, 0.55], [2, 0.55], [3, 0.55], [4, 1]]) { p.push(...A[t]); n.push(c * 0.35, 1, s * 0.35); uv.push(0.5, k); }
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    const m = new T.MeshLambertMaterial({ side: T.DoubleSide }), link = { map: { value: null } };
    m.onBeforeCompile = s => {
      m.sh = s; Object.assign(s.uniforms, uni, G.u, { gCol: { value: G.map } });
      s.vertexShader = 'uniform float uTime;uniform vec2 uWind;uniform sampler2D gCol;varying vec3 vT;varying float vS,vH;\n' + GVARS + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        ${SWAY(0.35)}
        vec3 ib=instanceMatrix[3].xyz;vec2 q=vec2((ib.x-gb.x)/gb.z,1.-(ib.z-gb.y)/gb.w);float gi=step(.01,q.x)*step(q.x,.99)*step(.01,q.y)*step(q.y,.99);
        vT=mix(texture2D(gCol,vec2((ib.x-bx.x)/bx.z,1.-(ib.z-bx.y)/bx.w)).rgb,texture2D(gMap,q).rgb,gi);
        vS=mix(.05,1.,texture2D(tShade,vec2((ib.x-sl.x*ib.y-bx.x)/bx.z,1.-(ib.z-sl.y*ib.y-bx.y)/bx.w)).r);vH=uv.y;`);
      s.fragmentShader = 'varying vec3 vT;varying float vS,vH;uniform vec3 sunD;\n' + s.fragmentShader.replace('#include <color_fragment>', 'float treeShade=vS;diffuseColor.rgb=vT*vColor*mix(.62,1.26,vH);').replace('#include <normal_fragment_begin>', ONE).replace('#include <lights_fragment_begin>', SHADED)
        .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n#if NUM_DIR_LIGHTS > 0\nreflectedLight.directDiffuse+=directionalLights[0].color*vS*vH*diffuseColor.rgb*vec3(.95,1.,.5)*.10;\n#endif');
    };
    const o = new T.InstancedMesh(g, m, MAXG); o.setColorAt(0, C('#fff')); o.frustumCulled = false; o.receiveShadow = true; o.count = 0;
    o.relink = () => { if (m.sh) { for (const k in G.u) if (m.sh.uniforms[k]) m.sh.uniforms[k].value = G.u[k].value; m.sh.uniforms.gCol.value = G.map; } }; return o;
  })();
  const TALL = { rough: [0.10, 0.056], deep: [0.13, 0.10], ob: [0.14, 0.11], fairway: [0.075, 0.016], fringe: [0.075, 0.018], tee: [0.07, 0.011] };
  function plant(x, z) {
    const M = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), p = V(), k = V(), c = C('#fff'), rnd = makeRng(Math.floor(x * 31 + z * 17) + 7); let n = 0;
    for (let i = 0; i < grassN * 1.5 && n < grassN; i++) {
      const a = rnd() * Math.PI * 2, r = 0.1 + Math.pow(rnd(), 0.62) * 10.5, tx = x + Math.cos(a) * r, tz = z + Math.sin(a) * r, s = hole.surf(tx, tz), t = TALL[s];
      if (!t || (t[1] < 0.03 && r > 6)) continue; const far = 1 + r * 0.055, fade = 1 - smooth(6, 10.6, r) * 0.8, v = 0.7 + rnd() * 0.65, low = r < 0.16 ? 0.5 : 1; // ボールのすぐ脇は、ボールが隠れない高さに
      M.compose(p.set(tx, hole.height(tx, tz) - 0.004, tz), q.setFromEuler(e.set((rnd() - 0.5) * 0.3, rnd() * 6.3, (rnd() - 0.5) * 0.3)), k.set(t[0] * v * far, t[1] * v * low * fade, t[0] * v * far)); grass.setMatrixAt(n, M);
      const l = 0.86 + rnd() * 0.3, w = rnd() * 0.12; grass.setColorAt(n, c.setRGB(l * (1 + w), l, l * (1 - w))); n++;
    }
    grass.count = n; grass.instanceMatrix.needsUpdate = true; grass.instanceColor.needsUpdate = true;
  }

  // ---- 木 ----
  const bag = () => ({ p: [], n: [], uv: [], c: [], i: [] });
  const toGeo = b => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(b.p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(b.n, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(b.uv, 2)); if (b.c.length) g.setAttribute('color', new T.Float32BufferAttribute(b.c, 3)); g.setIndex(b.i); return g; };
  function tube(b, pts, r0, r1, sides, u0) { // 枝。まわりを一周で樹皮の絵の半分に対応させる
    const base = b.p.length / 3, d = V(), s = V(), t = V(); let len = 0;
    pts.forEach((p, i) => { d.subVectors(pts[Math.min(i + 1, pts.length - 1)], pts[Math.max(i - 1, 0)]).normalize(); s.set(Math.abs(d.y) > 0.9 ? 1 : 0, Math.abs(d.y) > 0.9 ? 0 : 1, 0).cross(d).normalize(); t.crossVectors(d, s); if (i) len += p.distanceTo(pts[i - 1]); const r = lerp(r0, r1, i / (pts.length - 1)) * (i ? 1 : 1.25);
      for (let k = 0; k <= sides; k++) { const a = k / sides * Math.PI * 2, c = Math.cos(a), q = Math.sin(a); b.p.push(p.x + (s.x * c + t.x * q) * r, p.y + (s.y * c + t.y * q) * r, p.z + (s.z * c + t.z * q) * r); b.n.push(s.x * c + t.x * q, s.y * c + t.y * q, s.z * c + t.z * q); b.uv.push(u0 + k / sides * 0.5, len * 5); } });
    for (let i = 0; i < pts.length - 1; i++) for (let k = 0; k < sides; k++) { const q = base + i * (sides + 1) + k; b.i.push(q, q + 1, q + sides + 1, q + 1, q + sides + 2, q + sides + 1); }
  }
  function card(b, at, dir, roll, w, h, cell, nor, sh) { // 小枝の写真を貼った板。根もとが at
    const base = b.p.length / 3, s = V(dir.y, -dir.x, 0.001).normalize(), n = V().crossVectors(s, dir), u = V().addScaledVector(s, Math.cos(roll)).addScaledVector(n, Math.sin(roll)), cx = cell % 2 * 0.5, cy = cell < 2 ? 0.5 : 0, e = 0.006;
    for (const [i, j] of [[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 1]]) { const x = at.x + u.x * i * w + dir.x * j * h, y = at.y + u.y * i * w + dir.y * j * h, z = at.z + u.z * i * w + dir.z * j * h, m = nor(x, y, z); b.p.push(x, y, z); b.n.push(m.x, m.y, m.z); b.uv.push(cx + e + (i + 0.5) * (0.5 - 2 * e), cy + e + j * (0.5 - 2 * e)); const q = sh(x, y, z); b.c.push(q, q, q); }
    b.i.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  // 広葉樹。幹から太い枝が葉のかたまりへ伸び、かたまりごとに小枝を散らす。高さ1、樹冠の半径 0.3
  function broad(seed, cell, o = {}) {
    const rnd = makeRng(seed), W = bag(), L = bag(), lobes = [], n = o.lobes || 13, fork = o.fork || 0.27;
    for (let i = 0; i < n; i++) { const t = i / (n - 1), y = lerp(0.40, 0.87, t) + (rnd() - 0.5) * 0.06, env = Math.sqrt(Math.max(0, 1 - Math.pow((y - 0.60) / 0.36, 2))), r = i === n - 1 ? 0.02 : (0.60 + rnd() * 0.4) * env * 0.205, a = i * 2.4 + rnd() * 0.7; lobes.push({ c: V(Math.cos(a) * r, y, Math.sin(a) * r), r: 0.095 + rnd() * 0.04 }); }
    const lean = V((rnd() - 0.5) * 0.05, 0, (rnd() - 0.5) * 0.05), spine = t => V(lean.x * t * t + Math.sin(t * 5) * 0.008, t * 0.74, lean.z * t * t); tube(W, (o.low ? [0, 0.3, 0.65, 1] : [0, 0.12, 0.28, 0.45, 0.65, 0.85, 1]).map(spine), 0.021, 0.004, o.low ? 5 : 9, 0);
    for (const l of lobes) {
      const s = spine(clamp((l.c.y - 0.16 - rnd() * 0.08) / 0.74, fork / 0.74, 0.9)), m = s.clone().lerp(l.c, 0.5).add(V((rnd() - 0.5) * 0.04, -0.018, (rnd() - 0.5) * 0.04)); tube(W, o.low ? [s, l.c] : [s, m, l.c], 0.0085, 0.003, o.low ? 3 : 5, 0);
      for (let k = 0; k < 4; k++) { if (o.low) { rnd(); rnd(); rnd(); rnd(); continue; } const e = l.c.clone().add(V(rnd() - 0.5, rnd() * 0.7 - 0.2, rnd() - 0.5).normalize().multiplyScalar(l.r * 0.9)); tube(W, [m.clone().lerp(l.c, 0.4 + rnd() * 0.6), e], 0.003, 0.0012, 3, 0); }
      const c = (o.cards || 17) * (o.low ? 0.45 : 1) | 0; for (let k = 0; k < c; k++) {
        const u = 1 - 2 * (k + 0.5) / c, a = k * 2.4 + rnd() * 0.8, s2 = Math.sqrt(1 - u * u), d = V(Math.cos(a) * s2, u * 0.8 + 0.12, Math.sin(a) * s2).normalize(), size = (o.size || 0.135) * (o.low ? 1.38 : 1) * (0.8 + rnd() * 0.45), at = l.c.clone().addScaledVector(d, l.r * (0.15 + rnd() * 0.35));
        d.add(V((rnd() - 0.5) * 0.7, (rnd() - 0.5) * 0.5 - (o.droop || 0), (rnd() - 0.5) * 0.7)).normalize();
        card(L, at, d, rnd() * 6.3, size, size, cell, (x, y, z) => V(x, (y - 0.56) * 0.8, z).multiplyScalar(2.6).add(V(x - l.c.x, y - l.c.y + 0.02, z - l.c.z).multiplyScalar(3.4)).normalize(), (x, y, z) => { const q = Math.hypot(x / 0.30, (y - 0.60) / 0.38, z / 0.30), k2 = clamp((y - l.c.y) / l.r * 0.5 + 0.5, 0, 1); return clamp(0.20 + 0.62 * smooth(0.25, 1, q) * (0.45 + 0.55 * k2) + 0.22 * smooth(0.35, 0.95, y), 0.16, 1); });
      }
    }
    return { wood: toGeo(W), leaf: toGeo(L) };
  }
  // 針葉樹。まっすぐな幹に、輪になった枝が下ほど長く垂れる
  function conifer(seed, low) {
    const rnd = makeRng(seed), W = bag(), L = bag(); tube(W, [0, 0.1, 0.4, 0.7, 0.9].map(t => V(Math.sin(t * 4) * 0.006, t, 0)), 0.02, 0.002, 8, 0.5);
    for (let i = 0; i < 21; i++) {
      const t = i / 20, y = lerp(0.17, 0.965, Math.pow(t, 0.92)), len = (0.27 * Math.pow(1 - t, 0.78) + 0.03) * (0.82 + rnd() * 0.3), m = t > 0.85 ? 4 : 6;
      for (let k = 0; k < m; k++) {
        const a = i * 1.1 + k * Math.PI * 2 / m + rnd() * 0.5, d = V(Math.cos(a), lerp(-0.20, 0.55, t * t) + (rnd() - 0.5) * 0.2, Math.sin(a)).normalize(), at = V(Math.cos(a) * 0.006, y, Math.sin(a) * 0.006); if (!low && t < 0.7 && k % 2) tube(W, [at, at.clone().addScaledVector(d, len * 0.6)], 0.0035, 0.001, 3, 0.5);
        const nn = (x, yy, z) => V(x, (yy - y) * 0.6 + 0.09, z).normalize(), sh = (x, yy, z) => clamp(0.22 + 0.72 * smooth(0.1, 1, Math.hypot(x, z) / Math.max(len, 0.05)) + 0.15 * t, 0.16, 1);
        for (const [r, q] of low ? [[0.5, 0.08]] : [[0.1, 0.12], [1.3, 0.05]]) card(L, at.clone().addScaledVector(d, len * q), d, r + (rnd() - 0.5) * 0.6, len * (low ? 1.25 : 0.92) + 0.02, len * 0.95 + 0.02, 2, nn, sh);
        if (!low && t < 0.6) { const e = at.clone().addScaledVector(d, len * 0.42); for (const s of [-1, 1]) { const d2 = d.clone().applyAxisAngle(V(0, 1, 0), s * 0.75); card(L, e, d2, 0.2, len * 0.55, len * 0.58, 2, nn, sh); } }
      }
    }
    card(L, V(0, 0.90, 0), V(0.03, 1, 0).normalize(), 0.4, 0.07, 0.11, 2, () => V(0, 1, 0), () => 1); card(L, V(0, 0.90, 0), V(0.03, 1, 0).normalize(), 2, 0.07, 0.11, 2, () => V(0, 1, 0), () => 1);
    return { wood: toGeo(W), leaf: toGeo(L) };
  }
  const twigs = (() => { // 冬の細枝
    const c = canvas(512, 512), g = c.getContext('2d'), rnd = makeRng(4); g.strokeStyle = '#a89a8c'; g.lineCap = 'round'; g.translate(0, 256);
    const go = (x, y, a, l, w) => { for (let i = 0; i < l; i += 5) { const nx = x + Math.cos(a) * 5, ny = y + Math.sin(a) * 5; g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.lineTo(nx, ny); g.stroke(); x = nx; y = ny; a += (rnd() - 0.5) * 0.22; w = Math.max(1.1, w * 0.985); if (w > 1.15 && rnd() < 0.105) go(x, y, a + (rnd() < 0.5 ? -1 : 1) * (0.35 + rnd() * 0.5), (l - i) * (0.5 + rnd() * 0.35), w * 0.7); } };
    g.save(); g.beginPath(); g.rect(256, -252, 252, 250); g.clip(); for (let i = 0; i < 3; i++) go(382, -2, -Math.PI / 2 + (i - 1) * 0.35, 235 - Math.abs(i - 1) * 40, 4.5); g.restore();
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; t.keep = true; return t;
  })();
  const cut = { value: 0.03 }; // 影や遠くの木の絵を焼くときだけ、抜きの境目を固くする
  function leafMat(map, thick = 0.28) {
    const m = new T.MeshLambertMaterial({ map, side: T.DoubleSide, vertexColors: true }); m.alphaToCoverage = true;
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, uni, { uCut: cut, sunD: { value: sun } });
      s.vertexShader = 'uniform float uTime;uniform vec2 uWind;varying vec3 wp;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n${SWAY(4.5)}\nwp=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;`);
      s.fragmentShader = 'uniform float uCut;uniform vec3 sunD;varying vec3 wp;\n' + s.fragmentShader.replace('#include <alphatest_fragment>', `
        { vec2 dx=dFdx(vMapUv*1024.),dy=dFdy(vMapUv*1024.);float lod=max(0.,.5*log2(max(dot(dx,dx),dot(dy,dy))));float a=diffuseColor.a*(1.+lod*${thick.toFixed(2)});
          a=(a-.42)/max(fwidth(a),.02)+.5;if(a<uCut)discard;diffuseColor.a=uCut>.4?1.:clamp(a,0.,1.); }`).replace('#include <normal_fragment_begin>', ONE)
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        #if NUM_DIR_LIGHTS > 0
          float thru=pow(max(dot(normalize(wp-cameraPosition),sunD),0.),2.);reflectedLight.directDiffuse+=directionalLights[0].color*diffuseColor.rgb*(.05+thru*.30)*vec3(1.,1.,.7);
        #endif
        reflectedLight.indirectDiffuse*=1.3;`);
    }; return m;
  }
  let kit = null;
  const species = sn => { // 季節ごとの樹種。[形, 葉の材質, 割合, 色]
    const two = (a, b, o = {}) => ({ ...broad(a, b, o), low: broad(a, b, { ...o, low: true }) });
    kit = kit || { oak: two(3, 0), ash: two(8, 1, { lobes: 12, size: 0.15, droop: 0.15 }), sakura: two(21, 3, { lobes: 15, size: 0.125, fork: 0.2, cards: 20 }), bare: two(14, 1, { lobes: 12, size: 0.185, cards: 6 }), pine: { ...conifer(5), low: conifer(5, true) }, leaf: leafMat(leafMap), twig: leafMat(twigs, 0.10), bark: new T.MeshLambertMaterial({ map: bark, color: '#b9aea2' }) };
    return [...(sn === 0 ? [['sakura', 0.62, pal.tree], ['ash', 0.38, pal.fresh]] : sn === 5 ? [['bare', 0.72, ['#d8cabb', '#e4d8ca', '#c9bcae', '#efe4d6']], ['oak', 0.28, pal.fresh]] : [['oak', 0.52, pal.tree], ['ash', 0.48, pal.tree]]), ['pine', 0, [pal.pine]]];
  };
  const mats = n => n === 'bare' ? kit.twig : kit.leaf;
  function forest(h) {
    const grp = new T.Group(), rnd = makeRng(h.seed + 11), M = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), sp = species(season), near = new T.Group(); grp.add(near); grp.near = near; near.cells = [];
    sp.forEach(([name, share, cols], si) => {
      const list = h.trees.filter(t => { if (t.kind) return name === 'pine'; if (name === 'pine') return false; const u = (t.tone * 7.31) % 1; return si ? u >= sp[0][1] : u < sp[0][1]; }); if (!list.length) return;
      const g = kit[name], cells = {}; list.forEach(t => (cells[Math.floor(t.z / 60)] = cells[Math.floor(t.z / 60)] || []).push(t)); // 奥行き60mごとに分け、見えない所は描かず、遠い所は簡略版にする
      for (const c of Object.values(cells)) {
        const im = (geo, m) => { const o = new T.InstancedMesh(geo, m, c.length); near.add(o); return o; }, hi = [im(g.wood, kit.bark), im(g.leaf, mats(name))], lo = [im(g.low.wood, kit.bark), im(g.low.leaf, mats(name))], B = new T.Box3();
        c.forEach((t, i) => { const y = h.height(t.x, t.z), k = C(cols[Math.floor(rnd() * cols.length)]).offsetHSL((rnd() - 0.5) * 0.02, (rnd() - 0.5) * 0.08, (rnd() - 0.5) * 0.045); M.compose(V(t.x, y - 0.12, t.z), q.setFromEuler(e.set((rnd() - 0.5) * 0.05, rnd() * 6.3, (rnd() - 0.5) * 0.05)), V(t.r / 0.3, t.h * 1.02, t.r / 0.3)); for (const o of [...hi, ...lo]) o.setMatrixAt(i, M); hi[1].setColorAt(i, k); lo[1].setColorAt(i, k); B.expandByPoint(V(t.x - 5, y - 1, t.z - 5)).expandByPoint(V(t.x + 5, y + t.h * 1.2, t.z + 5)); });
        const S = B.getBoundingSphere(new T.Sphere()); for (const o of [...hi, ...lo]) o.boundingSphere = S; near.cells.push({ hi, lo, B });
      }
    });
    // コースの外の林。自前の木を描いた絵を、カメラへ向けた板に貼る
    const spots = [], ob = h.half + 45, links = h.site === 'links'; for (let i = 0; i < 9000 && spots.length < beltN; i++) {
      const x = (rnd() - 0.5) * 2 * (ob + 230 + Math.abs(h.bend) / 2), z = lerp(150, -h.end - 330, rnd()), off = Math.abs(x - h.centerX(clamp(z, -h.end, 0))), out = Math.max(off - ob, -h.end - 58 - z, z - 58); if (out < 0 || rnd() > Math.exp(-out / 85)) continue; if (h.strip && x * h.strip.side > h.strip.x - 9 && (links || x * h.strip.side < h.strip.x + 54)) continue; if (links && out < 70 && rnd() < 0.75) continue; spots.push([x, z, out]);
    }
    spots.sort((a, b) => b[1] - a[1]); const pg = new T.PlaneGeometry(1, 1).translate(0, 0.5, 0), belt = new T.InstancedMesh(pg, beltMat(), Math.max(1, spots.length)), cell = new Float32Array(spots.length * 2 || 2); belt.count = spots.length; belt.frustumCulled = false;
    spots.forEach(([x, z, out], i) => { const u = rnd(), k = u < 0.36 ? sp.length - 1 : u < 0.36 + 0.64 * sp[0][1] ? 0 : 1, hh = (k === sp.length - 1 ? 10 : 8) + rnd() * 6 + Math.min(4, out * 0.03), w = hh * 0.92 * (0.85 + rnd() * 0.35); M.compose(V(x, h.height(x, z) - 0.3, z), q.identity(), V(w, hh * 1.14, 1)); belt.setMatrixAt(i, M); cell[i * 2] = k; cell[i * 2 + 1] = rnd() < 0.5 ? 1 : -1; const cl = sp[k][2]; belt.setColorAt(i, C(cl[Math.floor(rnd() * cl.length)]).offsetHSL((rnd() - 0.5) * 0.02, 0, (rnd() - 0.5) * 0.05)); });
    pg.setAttribute('cell', new T.InstancedBufferAttribute(cell, 2)); grp.add(belt); grp.belt = belt; return grp;
  }
  let beltN = 1300; const cardRT = new T.WebGLRenderTarget(1024, 512, { type: T.HalfFloatType, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, samples: 4 });
  const beltMat = () => { const m = new T.ShaderMaterial({ fog: true, uniforms: T.UniformsUtils.merge([T.UniformsLib.fog, {}]), side: T.DoubleSide,
    vertexShader: `attribute vec2 cell;varying vec2 vU;varying vec3 vC;\n#include <fog_pars_vertex>
      void main(){vec3 b=(modelMatrix*instanceMatrix[3]).xyz;float sx=length(instanceMatrix[0].xyz),sy=length(instanceMatrix[1].xyz);vec2 f=normalize(cameraPosition.xz-b.xz+1e-4);
        vec3 vd=normalize(cameraPosition-b),up=normalize(vec3(0.,1.,0.)-vd*max(vd.y,0.)*.9);vec3 p=b+vec3(f.y,0.,-f.x)*position.x*sx*cell.y+up*position.y*sy;vU=vec2((cell.x+uv.x)*.25,uv.y);vC=instanceColor;vec4 mvPosition=viewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mvPosition;\n#include <fog_vertex>\n}`,
    fragmentShader: `uniform sampler2D map;varying vec2 vU;varying vec3 vC;\n#include <common>\n#include <fog_pars_fragment>
      void main(){vec4 t=texture2D(map,vU);float a=(t.a-.40)/max(fwidth(t.a),.02)+.5;if(a<.03)discard;gl_FragColor=vec4(t.rgb/max(t.a,.12)*vC*mix(.5,1.,smoothstep(.0,.45,vU.y)),clamp(a,0.,1.));\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n#include <fog_fragment>\n}` });
    m.uniforms.map = { value: cardRT.texture }; m.alphaToCoverage = true; return m; };
  function bake(lights) { // 遠くの木の絵と、地面に落ちる木の影
    const pr = R.getRenderTarget(), pa = R.getClearAlpha(), pc = R.getClearColor(C('#000')), s = new T.Scene(), sp = species(season), M = new T.Matrix4(), cw = 0.92; cut.value = 0.5;
    lights.forEach(l => s.add(l.clone())); const cam = new T.OrthographicCamera(0, cw * 4, 1.14, 0, 0.1, 20); cam.position.set(0, 0, 8); const tmp = [], fog = null; s.fog = fog;
    sp.forEach(([n], i) => { for (const [g, m] of [[kit[n].wood, kit.bark], [kit[n].leaf, mats(n)]]) { const o = new T.InstancedMesh(g, m, 1); o.setMatrixAt(0, M.makeTranslation(cw * (i + 0.5), 0.02, 0)); if (m !== kit.bark) o.setColorAt(0, C('#fff')); o.frustumCulled = false; s.add(o); tmp.push(o); } });
    R.setRenderTarget(cardRT); R.setClearColor('#000', 0); R.clear(); R.render(s, cam); tmp.forEach(o => o.dispose()); s.traverse(o => { if (o.isLight && o.dispose) o.dispose(); });
    if (G && trees) {
      const dark = (map) => new T.ShaderMaterial({ side: T.DoubleSide, transparent: true, depthTest: false, depthWrite: false, uniforms: { map: { value: map }, bx: G.u.bx, sl: G.u.sl }, vertexShader: 'uniform vec4 bx;uniform vec2 sl;varying vec2 vU;void main(){vU=uv;vec4 w=modelMatrix*instanceMatrix*vec4(position,1.);vec2 q=w.xz-sl*w.y;gl_Position=vec4((q.x-bx.x)/bx.z*2.-1.,1.-(q.y-bx.y)/bx.w*2.,0.,1.);}', fragmentShader: map ? 'uniform sampler2D map;varying vec2 vU;void main(){if(texture2D(map,vU).a<.4)discard;gl_FragColor=vec4(0.,0.,0.,.62);}' : 'void main(){gl_FragColor=vec4(0.,0.,0.,1.);}' });
      const D = new Map([[kit.leaf, dark(leafMap)], [kit.twig, dark(twigs)], [kit.bark, dark(null)]]), ss = new T.Scene(), par = trees.near.parent; ss.add(trees.near); const back = trees.near.children.map(o => o.material); trees.near.children.forEach(o => { o.material = D.get(o.material); }); trees.near.cells.forEach(c => { c.hi.forEach(o => { o.visible = true; o.frustumCulled = false; }); c.lo.forEach(o => { o.visible = false; }); });
      R.setRenderTarget(G.rt); R.setClearColor('#fff', 1); R.clear(); R.render(ss, cam); trees.near.children.forEach((o, i) => { o.material = back[i]; o.frustumCulled = true; }); par.add(trees.near); D.forEach(m => m.dispose());
    }
    R.setRenderTarget(pr); R.setClearColor(pc, pa); cut.value = 0.03;
  }

  // ---- 水 ----
  function water(h) {
    const grp = new T.Group(), links = h.site === 'links', m = new T.ShaderMaterial({ fog: true, toneMapped: false, uniforms: { ...T.UniformsUtils.merge([T.UniformsLib.fog, { deepC: { value: C(links ? '#0d3a4a' : '#1b2f27') }, treeC: { value: C(pal.deep).lerp(C(pal.pine), 0.4).multiplyScalar(0.62) }, treeK: { value: links ? 0 : 1 }, amp: { value: links ? 1.7 : 1 } }]), ...S, ...uni, tTurf: { value: turf } },
      vertexShader: 'varying vec3 wp;\n#include <fog_pars_vertex>\nvoid main(){vec4 w=modelMatrix*vec4(position,1.);wp=w.xyz;vec4 mvPosition=viewMatrix*w;gl_Position=projectionMatrix*mvPosition;\n#include <fog_vertex>\n}',
      fragmentShader: `varying vec3 wp;uniform float uTime,treeK,amp;uniform vec2 uWind;uniform vec3 deepC,treeC;uniform sampler2D tTurf;\n#include <common>\n#include <fog_pars_fragment>\n${SKY}
        float hgt(vec2 p){return texture2D(tTurf,p*.021+uWind*uTime*.0016,3.4).b*.62+texture2D(tTurf,p.yx*.053-uWind.yx*uTime*.003+.4,3.2).b*.28+texture2D(tTurf,p*.13+uTime*.006,3.).b*.10;}
        void main(){vec3 v=wp-cameraPosition;float d=length(v);v/=d;vec2 p=wp.xz;float w=length(uWind),e=.22+d*.006,k=(.30+w*.16)*amp*.9/(1.+d*.012),a=hgt(p);
          vec3 n=normalize(vec3((a-hgt(p+vec2(e,0.)))/e*k,1.,(a-hgt(p+vec2(0.,e)))/e*k));vec3 r=reflect(v,n);r.y=abs(r.y)+.004;r=normalize(r);
          vec3 c=skyAt(r,0.);float az=atan(r.x,r.z),ln=.05+.12*texture2D(tTurf,vec2(az*.9,.37),2.).b+.06*texture2D(tTurf,vec2(az*4.,.61),1.).b;c=mix(c,treeC*(.7+.8*texture2D(tTurf,vec2(az*3.,r.y*2.)).r),treeK*(1.-smoothstep(ln-.05,ln+.05,r.y))*.9);
          float f=.02+.98*pow(1.-max(dot(-v,n),0.),5.);c=mix(deepC,c,clamp(f*1.45+.07,0.,1.));c+=sunC*pow(max(dot(r,sunD),0.),500.)*1.6;
          gl_FragColor=vec4(min(c,1.),1.);\n#include <colorspace_fragment>\n#include <fog_fragment>\n}` });
    for (const w of h.waters) { const g = new T.CircleGeometry(1, 64).rotateX(-Math.PI / 2); g.scale(w.rx * 1.16, 1, w.rz * 1.16); const o = new T.Mesh(g, m); o.position.set(w.x, w.y, w.z); o.rotation.y = -w.rot; grp.add(o); }
    if (h.strip) { const w = links ? 1600 : 46, o = new T.Mesh(new T.PlaneGeometry(w, 3000).rotateX(-Math.PI / 2), m); o.position.set(h.strip.side * (h.strip.x - 2 + w / 2), h.strip.y, -h.len / 2); grp.add(o); }
    return grp;
  }

  // ---- まとめ ----
  let trees = null, course = null;
  function load(h, sn, p, dir) {
    if (course) { course.removeFromParent(); course.traverse(o => { if (o.isInstancedMesh) o.dispose(); if (o.geometry && !Object.values(kit).some(k => k.wood === o.geometry || k.leaf === o.geometry || (k.low && (k.low.wood === o.geometry || k.low.leaf === o.geometry)))) o.geometry.dispose(); for (const m of [].concat(o.material || [])) if (!Object.values(kit).includes(m)) m.dispose(); }); for (const k of ['map', 'mask', 'gMap', 'gMask', 'rt']) G[k].dispose(); }
    hole = h; pal = p; season = sn; sun.copy(dir); S.top.value.set(p.top); S.hor.value.set(p.hor); S.sunC.value.set(p.sun); S.sunD.value.copy(dir); S.sunA.value = Math.atan2(dir.x, dir.z); S.hillC.value.set(p.hill); S.tCloud.value = clouds[p.cloud - 1]; S.cloudK.value = p.cloudK ?? 1; S.snow.value = sn === 5 ? 1 : 0;
    course = new T.Group(); trees = forest(h); course.add(ground(h), trees, water(h)); grass.relink(); return course;
  }
  function detail(p) { if (trees) for (const c of trees.near.cells) { const near = c.B.distanceToPoint(p) < lod; c.hi.forEach(o => { o.visible = near; }); c.lo.forEach(o => { o.visible = !near; }); } }
  let lod = 60;
  const lighter = () => { lod *= 0.6; grassN = Math.max(2200, grassN * 0.55 | 0); grass.count = Math.min(grass.count, grassN); if (trees) trees.belt.count = Math.min(trees.belt.count, beltN = Math.max(500, beltN * 0.6 | 0)); };
  return { get plan() { return plan; }, dome, grass, detail, load, plant, envMap, bake, lighter };
};
