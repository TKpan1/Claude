// 進行と操作。記録はこのブラウザの localStorage だけに残す。
{
  const $ = id => document.getElementById(id);
  const KEY = 'jinsei-5hole-v1';
  const store = (() => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } })();
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch { /* 保存できない環境でも遊べる */ } };
  store.lives = store.lives || []; store.seen = store.seen || {};

  // ---- 音 ----
  let ac = null;
  const wake = () => { try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume(); } catch { ac = null; } };
  function noise(dur, freq, q, vol, type = 'bandpass', slide = 0) {
    if (!ac || store.mute) return; const n = ac.sampleRate * dur, b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 2);
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = b; f.type = type; f.frequency.value = freq; f.Q.value = q; if (slide) f.frequency.exponentialRampToValueAtTime(slide, ac.currentTime + dur); g.gain.value = vol; s.connect(f).connect(g).connect(ac.destination); s.start();
  }
  function tone(freq, dur, vol, at = 0, type = 'sine', to = 0) {
    if (!ac || store.mute) return; const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + at; o.type = type; o.frequency.setValueAtTime(freq, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + dur + 0.05);
  }
  const sfx = {
    swing: () => noise(0.22, 500, 1.2, 0.25, 'bandpass', 1900),
    hit: (pure, putt) => { if (putt) { tone(980, 0.06, 0.22, 0, 'triangle'); return; } noise(0.05, pure ? 3400 : 1500, 0.8, 0.9); tone(pure ? 1500 : 480, 0.09, pure ? 0.3 : 0.2, 0, 'triangle', pure ? 900 : 260); },
    land: s => s === 'water' ? noise(0.7, 900, 0.5, 0.6, 'lowpass', 200) : noise(0.12, s === 'bunker' ? 700 : 260, 0.7, 0.4, 'lowpass'),
    // カップの中で当たるたびに、当たった場所と強さで鳴らす
    knock: ({ k, v }) => {
      const a = Math.min(1, v / 1.3) ** 0.8, j = 0.97 + Math.random() * 0.06; if (k === 'lip') { if (v > 0.12) tone(210 * j, 0.05, 0.16 * a, 0, 'triangle', 150); return; }
      const [f, len] = k === 'floor' ? [610, 0.13] : k === 'pin' ? [1480, 0.22] : [830, 0.10]; noise(0.014, 3600, 0.7, 0.5 * a);
      [[1, 0.42, 1], [2.31, 0.26, 0.62], [3.87, 0.14, 0.4], [0.47, 0.30, 0.8]].forEach(([m, g, l]) => tone(f * m * j, len * l, g * a, 0, m === 1 ? 'triangle' : 'sine')); tone(f * 1.01 * j, len * 0.8, 0.07 * a, 0.045, 'sine'); // 筒の響き
    },
    clap: (n, k) => { // 拍手。n人ぶんの手の音を、まばらに重ねる。k は盛り上がり
      if (!ac || store.mute || !n) return; const sr = ac.sampleRate, T = 1.6 + k * 1.7, L = Math.floor(sr * T), b = ac.createBuffer(2, L, sr), A = b.getChannelData(0), B = b.getChannelData(1), who = Math.min(n, 26), amp = 0.16 * Math.pow(n / who, 0.35) / Math.pow(who, 0.42);
      for (let i = 0; i < who; i++) {
        const f = 800 + Math.random() * 1300, q = Math.exp(-2 * Math.PI * f / 2.2 / sr), c = 2 * q * Math.cos(2 * Math.PI * f / sr), pan = 0.15 + Math.random() * 0.7, rate = 0.19 + Math.random() * 0.09, end = T * (0.45 + Math.random() * 0.5), g0 = amp * (0.5 + Math.random() * 0.7);
        for (let t = Math.random() * 0.35; t < end; t += rate * (0.9 + Math.random() * 0.2)) { let y1 = 0, y2 = 0; const at = Math.floor(t * sr), g = g0 * Math.min(1, (end - t) / 0.7); for (let j = 0; j < 900 && at + j < L; j++) { const x = j < 110 ? (Math.random() * 2 - 1) * (1 - j / 110) : 0, y = x + c * y1 - q * q * y2; y2 = y1; y1 = y; A[at + j] += y * g * (1 - pan); B[at + j] += y * g * pan; } }
      }
      const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = b; g.gain.value = 0.55; s.connect(g).connect(ac.destination); s.start(ac.currentTime + 0.12);
    },
    crowd: (n, up) => { // 歓声（up）と、惜しいときのため息
      if (!ac || store.mute || n < 8) return; const t = ac.currentTime, T = up ? 2.3 : 1.2, L = Math.floor(ac.sampleRate * T), b = ac.createBuffer(1, L, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < L; i++) d[i] = Math.random() * 2 - 1;
      const s = ac.createBufferSource(), g = ac.createGain(), v = Math.min(0.5, 0.05 * Math.sqrt(n)) * (up ? 1 : 0.6); s.buffer = b; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + (up ? 0.28 : 0.16)); g.gain.setValueAtTime(v, t + (up ? 0.8 : 0.3)); g.gain.exponentialRampToValueAtTime(0.0001, t + T); g.connect(ac.destination);
      for (const [f0, f1, q, a] of up ? [[520, 780, 5, 1], [1050, 1300, 6, 0.6], [2500, 2700, 4, 0.16]] : [[620, 400, 6, 1], [1000, 760, 7, 0.5]]) { const f = ac.createBiquadFilter(), h = ac.createGain(); f.type = 'bandpass'; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + T * 0.45); h.gain.value = a; s.connect(f).connect(h).connect(g); } s.start(t);
    },
    good: () => [523, 659, 784].forEach((f, i) => tone(f, 0.35, 0.07, 0.05 + i * 0.09)),
    great: () => [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.55, 0.08, 0.05 + i * 0.09)),
    bad: () => [330, 277].forEach((f, i) => tone(f, 0.4, 0.09, 0.25 + i * 0.16)),
    tick: () => tone(700, 0.04, 0.08, 0, 'triangle'), tree: () => noise(0.18, 1800, 0.6, 0.45),
    bird: () => { const f = 2600 + Math.random() * 1500, n = 2 + Math.floor(Math.random() * 4), d = 0.09 + Math.random() * 0.08; for (let i = 0; i < n; i++) tone(f * (0.94 + Math.random() * 0.12), 0.07, 0.012 + Math.random() * 0.014, i * d, 'sine', f * (Math.random() < 0.5 ? 1.25 : 0.8)); },
  };

  // ---- 状態 ----
  // 振り抜いた指が、引き始めた場所から横へ何pxずれたかを、当たりのずれ（秒換算）に直す。数が大きいほどやさしい
  const FEEL = [['やさしい', 420], ['ふつう', 265], ['きびしい', 175]], feel = () => FEEL[store.feel ?? 1][1];
  let run = null, node = null, hole = null, mode = 'title', clock = 0, W = 0, H = 0;
  let pos = { x: 0, z: 0 }, prev = null, aim = 0, club = null, strokes = 0, hold = null, shot = null, swing = null, wait = 0, after = null, fast = 1, settleDir = null, intro = 0, holeLog = null, lieRoll = 1, readPath = null, readKey = '', guide = null, guideKey = '', goal = 0, mapKey = '', base = null, trace = null, undo = null, cine = null, cheer = null, lag = 0, last3 = null;
  const hud = $('hud'), g2 = hud.getContext('2d');
  const mult = () => node.mult ? node.mult * (1 + 0.04 * run.skills.power) : powerMult(node.s, run.skills.power);
  const wear = () => View.dress(node.wear || node.id, node.body ?? node.s);
  const surf = () => hole.surf(pos.x, pos.z);
  const pinDist = () => Math.hypot(hole.pin.x - pos.x, hole.pin.z - pos.z);
  const show = (id, on) => { $(id).hidden = !on; };
  const hide = (...ids) => ids.forEach(k => show(k, false));
  const HUD = ['info', 'side', 'clubs', 'pick', 'tip', 'data'];
  const m2y = m => Math.round(m * YD);
  const sum = a => a.reduce((x, y) => x + y, 0);

  function say(text, small = '', gold = false, big = '') {
    const e = $('say'); e.textContent = text; if (small) { const s = document.createElement('small'); s.textContent = small; e.append(s); }
    e.style.setProperty('--n', text.length); e.className = ''; void e.offsetWidth; e.className = 'on' + (gold ? ' gold' : '') + (big ? ' won ' + big : '');
  }
  const cellMark = d => d < 0 ? 'bird' : d > 0 ? 'bog' : '';
  function drawBoard() {
    if (range) { $('board').innerHTML = `<div class="who" style="grid-column:1/4"><span>打ちっぱなし</span><span class="num">的 ${m2y(hole.len)}Y</span></div><div style="grid-column:4/8"><span>打った球</span><span class="num">${range.balls}</span></div>`; return; }
    const done = run.scores, pars = node.pars, N = pars.length, from = clamp(done.length - 2, 0, N - Math.min(5, N)), tot = sum(done) - sum(pars.slice(0, done.length));
    $('board').innerHTML = `<div class="who"><span>${node.free ? `${N}ホール` : node.age + '歳'}</span><span class="num">${done.length < N ? 'PAR ' + pars[done.length] : 'END'}</span></div>`
      + pars.map((p, i) => i < from || i >= from + 5 ? '' : `<div class="${i === done.length ? 'now' : ''}"><span>${i + 1}</span><span class="num ${i < done.length ? cellMark(done[i] - p) : ''}">${i < done.length ? done[i] : i === done.length ? strokes || '' : ''}</span></div>`).join('') + '<div></div>'.repeat(Math.max(0, 5 - N))
      + `<div><span>合計</span><span class="num ${tot < 0 ? 'under' : ''}">${done.length ? signed(tot) : '-'}</span></div>`;
  }
  function drawInfo() {
    const d = pinDist(), s = surf(), m = d < 25 && s === 'green' || d < 14;
    $('dist').innerHTML = m ? `${d.toFixed(1)}<small>m</small>` : `${m2y(d)}<small>Y</small>`;
    const up = hole.height(hole.pin.x, hole.pin.z) - hole.height(pos.x, pos.z), out = [(LIE[s] || LIE.rough).name];
    if (s === 'green') { if (Math.abs(up) >= 0.03) out.push(`${up > 0 ? 'のぼり' : 'くだり'} ${Math.round(Math.abs(up) * 100)}cm`); out.push(`速さ ${hole.stimp.toFixed(1)}ft`); }
    else {
      if (Math.abs(up) >= 1) out.push(`グリーンまで${up > 0 ? 'のぼり' : 'くだり'} ${Math.round(Math.abs(up))}m`);
      if (s !== 'tee') { // 足場は2度を超えたら知らせる
        const st = stance(hole, pos.x, pos.z, aim), D = 180 / Math.PI;
        if (Math.abs(st.side) * D > 2) out.push(st.side > 0 ? 'つま先上がり（左へ出やすい）' : 'つま先下がり（右へ出やすい）');
        if (Math.abs(st.up) * D > 2) out.push(st.up > 0 ? '左足上がり（高く上がる）' : '左足下がり（低く出る）');
      }
      if (!strokes && !range) out.push(`気温 ${hole.temp}℃`);
    }
    $('lie').innerHTML = out.map(t => `<span>${t}</span>`).join('');
  }
  function drawClub() {
    $('club').textContent = club.name; $('reach').textContent = club.putt ? `いっぱいで ${puttRange(pinDist())}m` : `約 ${m2y(reach(club))}Y`;
    const l = options(), i = l.indexOf(club); $('prev').disabled = i <= 0; $('next').disabled = i >= l.length - 1;
  }
  const reach = c => c.carry * mult() * lieOf(surf(), c).mul;
  const options = () => CLUBS.filter(c => surf() === 'green' ? c.putt : surf() === 'fringe' ? !c.teeOnly : usable(c, surf(), false));
  function drawWind() {
    const lv = run.skills.read, w = hole.wind, e = $('windtext'); e.textContent = '';
    if (lv < 1) { e.textContent = '旗を見る'; return; }
    if (w.s < 0.2) { e.textContent = '無風'; return; } const a = Math.atan2(w.x, -w.z) - aim, svg = `<svg viewBox="-10 -10 20 20" style="transform:rotate(${(a * 180 / Math.PI).toFixed(0)}deg)"><path d="M0-9 6 1H2V9H-2V1H-6Z" /></svg>`;
    e.innerHTML = svg; e.append(lv >= 2 ? `${w.s.toFixed(1)}m` : '風');
  }
  const TIPS = [
    '下へ引いて振りかぶり、上へ振り抜いて打つ。\n引いた長さが、飛ぶ距離になる。',
    '引き始めた場所へまっすぐ戻すと、芯に当たる。\n右へずれると右、左へずれると左へ飛ぶ。',
    '左右になぞると、向きが変わる。\n白い的は無風のときの着地点。風は旗で読む。',
    '右の地図を押すと、コース全体を見て狙える。\nクラブの名前を押すと、一覧から選べる。',
    'グリーンでは、点が流れるほうへ曲がる。\n短く引けば短く、長く引けば長く転がる。',
  ];
  function tip() {
    const n = store.tips || 0, f = surf(), lie = !club.putt && strokes && LIE_TIPS[f] && !(store.been || {})[f]; // はじめて来た場所の説明を優先する
    const t = club.putt ? (store.puttTip ? '' : TIPS[4]) : lie ? LIE_TIPS[f] : TIPS[n] && n < 4 ? TIPS[n] : ''; $('tip').innerText = t; $('tip').dataset.at = lie ? f : ''; show('tip', !!t);
  }

  // ---- ホールの進行 ----
  function startHole(quick) {
    const i = run.scores.length;
    hole = node.free ? freeHole(i) : stageHole(run.seed, node.id, i); View.load(hole, node.s); wear();
    pos = { x: 0, z: 0 }; strokes = 0; prev = null; holeLog = { pure: 0, shots: [], putts: 0 }; undo = null;
    hide(...HUD); View.setBall(0, hole.height(0, 0), 0); View.showBall(true); View.showFlag(true); View.wide(); cine = cheer = null; show('top', true); show('title', false); closeCard();
    drawBoard(); View.hideGolfer(); intro = quick ? 0 : 1.9; mode = 'intro'; View.camGreen(); View.snap();
    say(`${i + 1}番`, `パー${hole.par}　${m2y(hole.len)}Y`);
    if (quick) ready();
  }
  function ready() {
    if (!range || !club || club.putt) club = pickClub(hole, pos, mult()); aim = autoAim(hole, pos, club, mult()); shot = null; swing = null; hold = null; goal = 0; fast = 1; mode = 'aim'; cine = cheer = null; View.wide(); View.showFlag(flagIn()); pulling(false);
    lieRoll = 1 + (Math.random() * 2 - 1) * lieOf(surf(), club).vary;
    View.clearTrail(); View.setBall(pos.x, hole.height(pos.x, pos.z), pos.z); show('data', false); View.address(pos.x, pos.z, aim, club); View.pose(0, club.putt); View.plantTufts(pos.x, pos.z);
    View.camAim(pos.x, pos.z, aim, club.putt, 0); if (strokes) View.snap();
    show('info', true); sidebar(); show('clubs', true); drawBoard(); drawInfo(); drawClub(); drawWind(); tip();
  }
  function sidebar() {
    const g = club.putt; show('side', true); show('scope', surf() !== 'green'); show('mapb', !range); show('to', !!range); $('to').textContent = `的を変える`; show('back2', surf() === 'green'); $('mapb').className = g ? 'putt' : ''; mapKey = ''; base = null;
  }
  function choose(c) {
    if (!c || mode !== 'aim') return; const was = club.putt; club = c; sfx.tick(); show('pick', false);
    lieRoll = 1 + (Math.random() * 2 - 1) * lieOf(surf(), club).vary; View.address(pos.x, pos.z, aim, club); View.showFlag(flagIn()); if (was !== club.putt) sidebar(); drawClub(); tip();
  }
  const setClub = step => { const l = options(); choose(l[l.indexOf(club) + step]); };
  function pickList() {
    if (mode !== 'aim' || hold) return; const e = $('pick'), l = options(); if (!e.hidden || l.length < 2) return show('pick', false);
const best = pickClub(hole, pos, mult()), d = pinDist(), far = !best.putt && reach(best) < d * 0.97;
    e.innerHTML = `<div class="hint"><span>ピンまで${best.putt ? d.toFixed(1) + 'm' : m2y(d) + 'Y'}${far ? '（届かない）' : ''}<br>おすすめは${best.name}</span><button id="kinds">使い分け</button></div>` + l.map((c, i) => `<button data-i="${i}" class="${c === club ? 'on' : ''}">${c.name.replace('ユーティリティ', 'UT')}<span class="num">${c.putt ? puttRange(d) + 'm' : m2y(reach(c)) + 'Y'}</span></button>`).join(''); show('pick', true); show('tip', false);
    e.querySelectorAll('[data-i]').forEach(b => { b.onclick = () => choose(l[+b.dataset.i]); }); $('kinds').onclick = () => { mode = 'menu'; hide('clubs', 'tip', 'pick', 'side'); sfx.tick(); guideCard('club', closeMenu); };
  }
  const shotOpt = p => {
    const lie = lieOf(surf(), club); return { club, aim, p, range: club.putt ? puttRange(pinDist()) : 0, power: club.putt ? 1 : mult(), lieMul: club.putt ? 1 : lie.mul, lieSpin: lie.spin };
  };
  // ---- スイング：下へ引いて、引き始めた場所へ振り抜く ----
  function pulling(on) { // 引いている間は手元を空け、最初の数打だけ次の動きを上に出す
    document.body.classList.toggle('pull', on); if (on) { show('pick', false); $('tip').innerText = 'そのまま上へ振り抜く。\n白い輪へまっすぐ戻す。'; show('tip', (store.tips || 0) < 3); }
  }
  function put(h, x, y, t) { // 指の動きを一つ受け取る
    h.cx = x; h.cy = y; const dx = x - h.x, dy = y - h.y;
    if (h.fired) { if (h.xc === null) { const a = h.up[h.up.length - 1]; h.up.push({ x, y, t }); if (y <= h.y) h.xc = a.y - y > 0.5 ? a.x + (x - a.x) * (a.y - h.y) / (a.y - y) : x; } return; }
    if (!h.kind) { if (Math.abs(dx) > 9 && Math.abs(dx) > Math.abs(dy) * 1.2) { h.kind = 'aim'; h.ax = x; } else if (dy > 12) { h.kind = 'pull'; pulling(true); } else return; }
    if (h.kind === 'aim') { aim = h.aim + (x - h.ax) / Math.min(W, 520) * (club.putt ? 0.42 : 0.75); drawWind(); return; }
    h.p = clamp((dy - 14) / h.D, 0, 1.1); const s = h.s, l = s[s.length - 1];
    if (l && t - l.t > 50) s.push({ x: l.x, y: l.y, t: t - 16 }); // 止めていた指は、動き出す直前までそこにあった
    s.push({ x, y, t }); while (s.length > 2 && t - s[0].t > 70) s.shift();
    const v = h.v = (s[0].y - y) / Math.max(1, t - s[0].t); // 上向きの速さ px/ms
    if (!h.top || y >= h.top.y - 2 || v < 0.12 && t - h.top.t > 160) { h.top = { x, y, t, p: h.p }; h.up = [h.top]; } else h.up.push({ x, y, t });
    if (v > (club.putt ? 0.22 : 0.35) && h.top.y - y >= 14 && h.top.p > 0.05) downswing(h);
  }
  function downswing(h) { // 切り返し。引いた長さで力が決まり、あとは戻す線だけを見る
    h.fired = true; pulling(false); swing = { t: 0, p: h.top.p, from: -h.p, h, launched: false, down: clamp((h.top.y - h.y) / h.v / 1000, club.putt ? 0.24 : 0.16, club.putt ? 0.42 : 0.3) };
    mode = 'swing'; hide('clubs', 'pick', 'tip', 'side'); View.setMark(null); View.flow(0, false); sfx.swing();
    const at = $('tip').dataset.at; $('tip').dataset.at = ''; if (at) (store.been = store.been || {})[at] = 1; else if (club.putt) store.puttTip = 1; else store.tips = (store.tips || 0) + 1; save();
  }
  function crossing(h) { // 途中で指が離れたら、振り抜いた線をそのまま延ばす
    if (h.xc !== null) return h.xc; const a = h.top, b = h.up[h.up.length - 1], dy = a.y - b.y; return b.x + (dy > 6 ? clamp((b.x - a.x) / dy, -1, 1) : 0) * Math.max(0, b.y - h.y);
  }
  const faceText = f => `フェースが${Math.abs(f).toFixed(1)}°${f > 0 ? '開いた・右へ' : '閉じた・左へ'}`;
  const COLS = [['初速', 'm/s'], ['打ち出し', '°'], ['スピン', 'rpm'], ['最高点', 'm'], ['キャリー', 'Y'], ['左右', 'Y']];
  function shotData(s) { // 計測器の表示。飛んでいる間も更新する
    const e = s.land || s, dx = e.x - prev.x, dz = e.z - prev.z, a = s.aim0, side = dx * Math.cos(a) + dz * Math.sin(a), fwd = dx * Math.sin(a) - dz * Math.cos(a), y = Math.round(Math.abs(side) * YD);
    return [s.v0.toFixed(1), s.up.toFixed(1), Math.round(s.rpm / 10) * 10, Math.round(s.apex), Math.round(Math.max(0, fwd) * YD), y ? (side < 0 ? '左' : '右') + y : '0'];
  }
  function drawData(s) {
    const v = shotData(s), el = $('data'); if (!el.childElementCount) el.innerHTML = COLS.map(([n, u]) => `<div><span>${n}</span><b class="num"></b><small>${u}</small></div>`).join('');
    v.forEach((t, i) => { el.children[i].children[1].textContent = t; });
  }
  function launch() {
    const p = swing.p, h = swing.h, off = crossing(h) - h.x, st = strike(off / feel(), run.skills.core, p), o = shotOpt(p); trace = { h, off, pure: st.pure, r: winPx(p), t: 0 }; const so = { ...o, power: o.power * (club.putt ? 1 - 0.3 * st.k : st.power), face: st.face, lieMul: o.lieMul * (club.putt ? 1 : lieRoll), seed: Math.floor(Math.random() * 1e9) };
    shot = new Shot(hole, pos, so); cine = foresee(so); lag = 0; last3 = null;
    prev = { ...pos }; undo = { pos: prev, strokes, pure: holeLog.pure, pureAll: run.stats.pure, putts: holeLog.putts, gir: holeLog.gir, fw: holeLog.fw }; strokes++; settleDir = { x: Math.sin(aim), z: -Math.cos(aim) }; shot.aim0 = aim; mode = 'fly'; if (!club.putt) { show('data', true); drawData(shot); } swing.launched = true; sfx.hit(st.pure, club.putt); drawBoard(); show('info', false);
    shot.surf0 = surf(); if (st.pure) { holeLog.pure++; run.stats.pure++; }
    const side = faceText(st.face); try { navigator.vibrate && navigator.vibrate(st.pure ? 12 : [8, 40, 8]); } catch { /* 振動のない端末 */ }
    if (!club.putt && store.tips < 3) { $('tip').innerText = '画面を押すと、早送り。'; show('tip', true); }
    if (st.pure) say('芯', p > 1.001 ? '振り切った' : ''); else if (st.power < 0.6) say('ダフリ', side); else say(st.k < 0.45 ? 'まずまず' : 'ミスショット', side);
  }
  // 打った瞬間に最後まで計算しておき、カップのそばを通る球なら、入る前から寄って見せる（入るかどうかは画面では分からない）
  const STEP = 1 / 120, CROWD = { start: 1, elite: 14, club: 5, protest: 6, univ: 16, sales: 3, caddie: 5, tour: 70, qt: 9, lesson: 6, compe: 8, major: 110, king: 90, champ: 24, legend: 70, senior: 45, month: 5, grand: 1 };
  const crowd = () => range ? 0 : node.free ? 3 : CROWD[node.id] || 0;
  function foresee(opt) {
    const s = new Shot(hole, pos, opt), P = hole.pin, D = () => Math.hypot(s.x - P.x, s.z - P.z), at = { x: s.x, z: s.z }; let near = 99, tn = 0, v = 0;
    while (!s.done && s.t < 60) { s.step(STEP); const d = D(); if (d > 1.6 && near > 1.6) { at.x = s.x; at.z = s.z; } if (d < near && (s.state !== 'air' || s.y - hole.height(s.x, s.z) < 0.3)) { near = d; tn = s.t; v = s.speed; } }
    const holed = s.state === 'holed'; if (!holed && (near > 0.3 || v > 3.2)) return null; const L = Math.hypot(P.x - at.x, P.z - at.z) || 1; return { tn: holed ? s.in : tn, u: { x: (P.x - at.x) / L, z: (P.z - at.z) / L }, on: false, flag: flagIn(), putt: !!opt.club.putt, holed, near };
  }
  function cupShot(dt) { // カップに寄る。球が縁に近づくあいだ、速い球ほどゆっくり見せる
    const left = cine.tn - shot.t, d = pinNow(), low = shot.state !== 'air' || shot.y - hole.height(shot.x, shot.z) < 3.5;
    if (!cine.on) { if (left > (cine.putt ? 1.5 : 1.25) || !low || fast > 1 && left > 0.25) return false; cine.on = true; cine.hi = 0; show('data', false); show('tip', false); trace = null; $('say').className = ''; if (!cine.putt) { View.clearTrail(); View.camCup(cine.u, 0, true); View.snap(); } }
    if (cine.putt && cine.flag) View.fadeFlag(clamp((left - 0.7) / 0.6, 0, 1)); if (shot.state !== 'holed' && left < -0.04 && d > 0.09) { d > 3 ? View.camWatch(shot) : View.camMiss(cine.u, shot, !cine.putt); return true; }
    cine.hi = Math.min(1, cine.hi + dt * (d < 0.22 || shot.state === 'holed' ? 2.2 : 0)); View.camCup(cine.u, cine.hi, !cine.putt); return true;
  }
  const pinNow = () => Math.hypot(shot.x - hole.pin.x, shot.z - hole.pin.z);
  const tempo = () => !cine || !cine.on || fast > 1 || shot.state === 'air' || shot.state === 'holed' ? 1 : lerp(1, clamp(0.32 / Math.max(0.05, shot.speed), 0.26, 1), 1 - smooth(0.14, 0.5, pinNow()));
  const flagIn = () => !club.putt || pinDist() > 6; // 近いパットは旗を抜いておく。遠いパットは、球が近づいたら抜く
  const knocks = () => { for (const h of shot.hits.splice(0)) sfx.knock(h); };
  // 決めたあと：結果の名前、拍手、よいときは喜ぶ姿。そのあとスコアカードへ
  function celebrate(d0, putt) {
    const d = strokes - hole.par, name = holeName(strokes, hole.par), under = d < 0, great = strokes === 1 || d <= -2, long = putt && d0 >= 7, n = crowd(), how = strokes === 1 ? `${m2y(d0)}Y` : !putt ? `${m2y(d0)}Yから、じかに入った` : d0 >= 2 ? `${d0.toFixed(1)}mのパットを沈めた` : '';
    const show3 = under || long || !putt; (under ? sfx.great : d === 0 || show3 ? sfx.good : () => {})(); sfx.clap(n, great ? 1 : under || show3 ? 0.75 : d === 0 ? 0.35 : 0.1); if (under || long) sfx.crowd(n, true);
    if (show3) { cheer = { t: 0, big: great || !putt }; View.showBall(false); View.wide(); View.faceCup(prev, club); View.cheer(0, cheer.big); View.camCheer(0); View.snap(); }
    say(name, how, under, show3 ? 'low' : 'mid'); wait = show3 ? (great ? 3.4 : 2.7) : 1.35; after = holeOut;
  }
  function settled() {
    if (range) return rangeSettled();
    const s = shot, d0 = Math.hypot(prev.x - hole.pin.x, prev.z - hole.pin.z), c = club, mv = Math.hypot(s.x - prev.x, s.z - prev.z); mode = 'settle'; show('tip', false); View.clearTrail(); View.setMark(null); run.stats.shots = (run.stats.shots || 0) + 1;
    holeLog.shots.push({ club: c.name, from: LIE[s.surf0].name, d: c.putt ? null : shotData(s), total: c.putt ? mv.toFixed(1) + 'm' : m2y(mv) + 'Y', end: { holed: 'カップイン', water: '池', ob: 'OB' }[s.state] || (LIE[surfAt(s)] || {}).name || '' });
    if (c.putt && s.surf0 === 'green') holeLog.putts++; if (strokes === 1 && hole.par > 3) holeLog.fw = s.state === 'stop' && ['fairway', 'green', 'fringe'].includes(surfAt(s)); if (!holeLog.gir && strokes <= hole.par - 2 && (s.state === 'holed' || s.state === 'stop' && surfAt(s) === 'green')) holeLog.gir = true;
    const later = (sec, fn) => { wait = sec; after = fn; };
    if (s.state === 'holed') {
      if (c.putt) run.stats.putt = Math.max(run.stats.putt, d0); View.jolt(); try { navigator.vibrate && navigator.vibrate([22, 60, 14, 70, 10, 40, 8]); } catch { /* 振動のない端末 */ }
      return later(swing.auto ? 0.6 : 0.95, () => celebrate(swing.auto ? 0 : d0, !!c.putt));
    }
    if (s.state === 'water') { sfx.land('water'); strokes++; say('池ポチャ', '一打足して、水の手前から'); pos = dropPoint(s, prev); View.showBall(false); return later(1.7, next); }
    if (s.state === 'ob') { strokes++; say('OB', '一打足して、打ち直し'); pos = prev; return later(1.7, next); }
    pos = { x: s.x, z: s.z }; const d = pinDist(), sf = surf(), len = Math.hypot(pos.x - prev.x, pos.z - prev.z);
    if (c.id === '1W' && (sf === 'fairway' || sf === 'green' || sf === 'fringe')) run.stats.drive = Math.max(run.stats.drive, m2y(len));
    if (cine && cine.near < 0.12) sfx.crowd(crowd(), false);
    if (d < 0.5 && strokes < hole.par + 5) { say(s.lip ? 'カップに蹴られた' : d < 0.15 ? '惜しい' : 'OK', `残り${Math.round(d * 100)}cm。そのまま入れる`); return later(1.15, tapIn); }
    if (!c.putt) say(sf === 'green' ? (d < 2.5 ? 'ベタピン' : 'ナイスオン') : LIE[sf] ? LIE[sf].name : '', sf === 'green' ? `ピンまで ${d.toFixed(1)}m` : `${m2y(len)}Y　残り ${m2y(d)}Y`, sf === 'green' && d < 2.5);
    else say(`残り ${d.toFixed(1)}m`, s.lip ? 'カップに蹴られた' : '');
    later(c.putt ? 1 : 2.4, next);
  }
  function tapIn() { // 残り50cm以内は、軽く押し込むところまで自動で見せる
    club = CLUBS[CLUBS.length - 1]; aim = Math.atan2(hole.pin.x - pos.x, -(hole.pin.z - pos.z)); View.showFlag(false); View.address(pos.x, pos.z, aim, club); View.pose(0, true); mode = 'swing'; after = null;
    const u = { x: Math.sin(aim), z: -Math.cos(aim) }; View.camCup(u, 0.25, false); View.snap(); swing = { t: 0, p: 0.3, from: -0.3, h: null, launched: false, down: 0.3, auto: true };
  }
  function autoTap() {
    const d = pinDist(), o = { club, range: 1, seed: 1 }; let best = null; // 1m転がる強さを基準に、必ず入る強さと向きを探す
    for (const a of [0, 0.01, -0.01, 0.02, -0.02, 0.04, -0.04, 0.07, -0.07]) for (let p = d + 0.16; p < d + 0.7 && !best; p += 0.12) { const t = { ...o, aim: aim + a, p }; if (new Shot(hole, pos, t).run().state === 'holed') best = t; }
    if (!best) { strokes++; holeLog.putts++; return celebrate(0, true); } shot = new Shot(hole, pos, best); cine = foresee(best); if (cine) { cine.on = true; cine.hi = 0.25; } lag = 0; last3 = null; prev = { ...pos }; strokes++; settleDir = { x: Math.sin(aim), z: -Math.cos(aim) }; shot.aim0 = aim; shot.surf0 = surf(); mode = 'fly'; swing.launched = true; sfx.hit(true, true); drawBoard();
  }
  function rangeSettled() { // 練習場では記録だけして、次の球を置く
    const s = shot, mv = Math.hypot(s.x - prev.x, s.z - prev.z), d = Math.hypot(s.x - hole.pin.x, s.z - hole.pin.z); range.balls++; (range.log = range.log || []).push({ club: club.name, d: shotData(s), total: m2y(mv) }); mode = 'settle'; show('tip', false); View.clearTrail();
    if (s.state === 'holed') { View.jolt(); say('カップイン', `${m2y(mv)}Yから、じかに入った`, true, 'mid'); sfx.great(); } else say(`${m2y(mv)}Y`, d < 12 ? `ピンまで ${d.toFixed(1)}m` : '');
    pos = { x: 0, z: 0 }; strokes = 0; wait = s.state === 'holed' ? 2.6 : 1.8; after = next;
  }
  const surfAt = s => hole.surf(s.x, s.z);
  function dropPoint(s, from) {
    let { x, z } = s.safe; const ok = () => !['water', 'ob', 'bunker'].includes(hole.surf(x, z)), L = Math.hypot(from.x - x, from.z - z) || 1;
    for (let i = 0; i < L / 1.5; i++) { if (ok() && i > 1) return { x, z }; x += (from.x - x) / L * 1.5; z += (from.z - z) / L * 1.5; }
    return { ...from };
  }
  function next() {
    View.showBall(true); if (strokes >= hole.par + 5) { strokes = hole.par + 5; say('ギブアップ', '次のホールへ'); wait = 1.4; after = holeOut; mode = 'settle'; return; }
    ready();
  }
  function holeOut() {
    const d = strokes - hole.par, name = strokes >= hole.par + 5 && shot.state !== 'holed' ? 'ギブアップ' : holeName(strokes, hole.par), i = run.scores.length;
    run.scores.push(strokes); if (node.free) run.card.push({ p: holeLog.putts, g: !!holeLog.gir, f: holeLog.fw }); if (strokes === 1) run.stats.ace++; if (d < 0) run.stats.birdie++;
    if (d > 1) sfx.bad(); save(); strokes = 0; drawBoard(); cine = null; View.wide(); if (!cheer) { View.hideGolfer(); View.camGreen(true); } mode = 'card'; hide(...HUD);
    const tot = sum(run.scores) - sum(node.pars.slice(0, i + 1)), left = node.pars.length - 1 - i;
    const need = node.free ? `　残り${left}ホール` : left ? forkHint(tot, left) : '';
    card(`<p class="sub" style="margin:0">${i + 1}番　パー${hole.par}</p><h2 class="big ${d < 0 ? 'under' : ''}">${name}</h2><p>合計 <b class="num" style="font-size:22px">${signed(tot)}</b>${need}</p><details><summary>このホールの弾道データ</summary><div class="scroll"><table><thead><tr><th>クラブ</th><th>結果</th><th>距離</th>${COLS.map(([n, u]) => `<th>${n}<small>${u}</small></th>`).join('')}</tr></thead><tbody>${holeLog.shots.map((h, k) => `<tr><td>${k + 1}. ${h.club}</td><td>${h.end}</td><td class="num">${h.total}</td>${h.d ? h.d.map(v => `<td class="num">${v}</td>`).join('') : '<td></td>'.repeat(6)}</tr>`).join('')}</tbody></table></div></details><div class="row"><button class="go" id="ok">${left ? '次のホールへ' : '結果を見る'}</button></div>`);
    $('ok').onclick = () => { sfx.tick(); left ? startHole() : node.free ? freeEnd() : roundEnd(); };
  }
  const forkHint = (tot, left) => { const c = node.cut[0]; return `　残り${left}ホールを${tot <= c ? signed(c - tot) + '以下' : '−' + (tot - c) + '以下'}で回れば「${upName(0)}」`; };
  const upName = t => node.ends ? node.ends[t][0] : NODES[node.next[t]].place;

  // ---- 人生の進行 ----
  function newRun() {
    store.run = run = { seed: Math.floor(Math.random() * 1e9), node: 'start', scores: [], skills: { core: 0, power: 0, read: 0 }, hist: [], prize: 0, stats: { pure: 0, drive: 0, putt: 0, ace: 0, birdie: 0 } };
    node = NODES.start; save(); stageCard();
  }
  function resume() { run = store.run; node = NODES[run.node]; run.scores.length >= 5 ? roundEnd() : run.scores.length ? startHole() : stageCard(); }
  const forkRows = hit => node.cut.concat(null).map((c, t) => {
    const twin = !node.ends && t < 2 && node.next[t] === node.next[t + 1];
    return `<li class="${hit === t ? 'hit' : ''}"><span class="num">${t < 2 ? signed(c) + '<small>以下</small>' : signed(node.cut[1] + 1) + '<small>以上</small>'}</span><span>${node.ends && !store.seen[node.id + t] && hit !== t ? '？' : upName(t)}${twin || (t === 2 && !node.ends && node.next[1] === node.next[2]) ? (t === 1 ? '（実力で）' : '（お情けで）') : ''}</span></li>`;
  }).join('');
  function stageCard() {
    mode = 'card'; show('title', false); hole = stageHole(run.seed, node.id, 0); View.load(hole, node.s); View.dress(node.id, node.s); View.setBall(0, hole.height(0, 0), 0); View.showBall(true);
    View.address(0, 0, 0, CLUBS[node.pars[0] > 3 ? 0 : 3]); View.pose(0); View.plantTufts(0, 0); orbit = true; View.camOrbit(clock, 0, 0, 0, true); View.snap(); show('top', false);
    card(`<div class="age"><span class="num">${node.age}<small>歳</small></span><span>${SEASONS[node.s]}<br>${node.pars.length}ホール・パー${sum(node.pars)}</span></div><h2>${node.place}</h2><p>${node.text}</p><ul class="fork">${forkRows()}</ul><div class="row"><button class="go" id="ok">ティーグラウンドへ</button></div>`);
    $('ok').onclick = () => { wake(); sfx.tick(); orbit = false; startHole(); };
  }
  function roundEnd() {
    mode = 'card'; const tot = sum(run.scores) - sum(node.pars), t = tierOf(node, tot); show('top', false); show('title', false);
    if (!hole) { hole = stageHole(run.seed, node.id, 4); View.load(hole, node.s); View.showBall(false); View.hideGolfer(); View.camGreen(true); View.snap(); }
    if (node.ends) return ending(tot, t);
    const lamps = run.scores.map((s, i) => `<span class="lamp num ${s <= node.pars[i] ? 'lit' : ''}">${s}</span>`).join('');
    const nx = NODES[node.next[t]], pr = node.prize[t];
    const grow = Object.entries(SKILLS).map(([k, s]) => { const lv = run.skills[k]; return `<button data-k="${k}"><b>${s.name}</b><span class="pips">${[0, 1, 2, 3, 4].map(i => `<i class="${i < lv ? 'f' : ''}"></i>`).join('')}</span><span>${k === 'read' ? READ_TEXT[lv] : s.text}</span></button>`; }).join('');
    card(`<p class="sub" style="margin:0">${node.age}歳　${node.place}</p><div class="lamps">${lamps}<span class="num sum ${tot < 0 ? 'under' : ''}">${signed(tot)}</span></div><h2>${node.out[t]}</h2>${pr ? `<p>賞金 <b>${yen(pr)}</b></p>` : ''}<ul class="fork">${forkRows(t)}</ul><h3>${nx.age}歳までに、どれを伸ばす？</h3><div class="grow">${grow}</div>`);
    document.querySelectorAll('.grow button').forEach(b => { b.onclick = () => { sfx.good(); commit(tot, t); run.skills[b.dataset.k]++; run.node = node.next[t]; node = NODES[run.node]; run.scores = []; save(); stageCard(); }; });
  }
  function commit(tot, t) { run.hist.push({ id: node.id, scores: run.scores.slice(), tot, t }); run.prize += node.prize[t]; }
  function ending(tot, t) {
    commit(tot, t); const [name, text] = node.ends[t], total = sum(run.hist.map(h => h.tot)), first = !store.seen[node.id + t];
    store.seen[node.id + t] = 1; const d = new Date(); const life = { end: name, prize: run.prize, total, at: `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}`, hist: run.hist, stats: run.stats };
    store.lives.unshift(life); store.lives.length = Math.min(store.lives.length, 60); store.run = null; save(); sfx.great(); lifeCard(life, text, first); run = null;
  }
  function lifeCard(l, text, first) {
    const rows = l.hist.map(h => { const n = NODES[h.id]; return `<li><span class="num">${n.age}歳</span><span>${n.place}</span><span class="dots">${h.scores.map((s, i) => `<i class="${s <= n.pars[i] ? 'lit' : ''}"></i>`).join('')}</span><span class="num ${h.tot < 0 ? 'under' : ''}">${signed(h.tot)}</span></li>`; }).join('');
    const s = l.stats;
    card(`${first ? '<p class="sub" style="margin:0">はじめての結末</p>' : ''}<h2 class="big">${l.end}</h2>${text ? `<p>${text}</p>` : ''}<ul class="life">${rows}</ul>
      <dl class="facts"><div><dt>生涯獲得賞金</dt><dd class="num">${yen(l.prize)}</dd></div><div><dt>三十ホールの合計</dt><dd class="num ${l.total < 0 ? 'under' : ''}">${signed(l.total)}</dd></div><div><dt>最長ドライブ</dt><dd class="num">${s.drive ? s.drive + 'Y' : '-'}</dd></div><div><dt>いちばん長いパット</dt><dd class="num">${s.putt ? s.putt.toFixed(1) + 'm' : '-'}</dd></div><div><dt>バーディー以上</dt><dd class="num">${s.birdie}</dd></div><div><dt>${s.ace ? 'ホールインワン' : '芯で打った回数'}</dt><dd class="num">${s.ace || s.pure}</dd></div></dl>
      <div class="row">${text ? '<button class="go" id="again">もう一度、十歳から</button>' : ''}<button id="copy">結果をコピー</button><button id="back">${text ? 'タイトルへ' : '一覧へもどる'}</button></div>`, true);
    if (text) $('again').onclick = () => { wake(); newRun(); };
    $('back').onclick = () => text ? title() : bookCard();
    $('copy').onclick = async () => {
      const t = `ゴルフ「${l.end}」\n` + l.hist.map(h => `${NODES[h.id].age}歳 ${h.scores.map((s, i) => s <= NODES[h.id].pars[i] ? '●' : '○').join('')} ${signed(h.tot)} ${NODES[h.id].place}`).join('\n') + `\n賞金 ${yen(l.prize)}　合計 ${signed(l.total)}`;
      try { await navigator.clipboard.writeText(t); $('copy').textContent = 'コピーしました'; } catch { $('copy').textContent = 'コピーできませんでした'; }
    };
  }
  function bookCard() {
    const all = Object.values(NODES).filter(n => n.ends).flatMap(n => n.ends.map((e, t) => [n.id + t, e[0]])), got = all.filter(([k]) => store.seen[k]).length, best = store.lives.reduce((a, l) => Math.max(a, l.prize), 0);
    show('title', false); mode = 'card'; const rounds = store.rounds || [];
    card(`<h2>これまでの記録</h2><h3 style="margin-top:12px">人生</h3><p>${store.lives.length ? `${store.lives.length}回の人生で、結末は ${got} / ${all.length}。いちばん稼いだ人生は ${yen(best)}。` : `結末は全部で${all.length}。まだひとつも見つかっていません。`}</p><ul class="ends">${all.map(([k, n]) => `<li class="${store.seen[k] ? 'got' : ''}">${store.seen[k] ? n : '？'}</li>`).join('')}</ul>
      ${store.lives.length ? `<ul class="life">${store.lives.map((l, i) => `<li style="grid-template-columns:minmax(0,1fr) auto auto"><span><b>${l.end}</b><br><span class="sub">${l.at}　${yen(l.prize)}　合計${signed(l.total)}</span></span><button data-i="${i}" style="min-height:44px">見る</button></li>`).join('')}</ul>` : ''}<h3>コースを回った記録</h3>${rounds.length ? `<ul class="life" style="margin-top:8px">${rounds.map((r, i) => `<li style="grid-template-columns:minmax(0,1fr) auto auto"><span><b>${r.set.n}ホール　${sum(r.scores)}打（${signed(sum(r.scores) - sum(FREE_PARS[r.set.n]))}）</b><br><span class="sub">${r.at}　${nameOf('site', r.set.site)}・${SEASONS[r.set.season]}</span></span><button data-r="${i}" style="min-height:44px">見る</button></li>`).join('')}</ul>` : '<p>まだありません。</p>'}<p class="sub" style="margin-top:16px">記録はこのブラウザの中にだけ残ります。</p><div class="row"><button class="go" id="ok">もどる</button></div>`, true);
    $('ok').onclick = title; document.querySelectorAll('[data-r]').forEach(b => { b.onclick = () => freeResult(store.rounds[+b.dataset.r]); }); document.querySelectorAll('[data-i]').forEach(b => { b.onclick = () => lifeCard(store.lives[+b.dataset.i]); });
  }
  function menuCard() {
    if (mode !== 'aim' || hold) return; if (range) return rangeMenu(); if (node.free) return freeMenu(); mode = 'menu'; hide('clubs', 'tip', 'pick', 'side');
    card(`<h2>${node.place}</h2><ul class="fork">${forkRows()}</ul><p class="sub">打ち終えたホールまで保存されています。</p>${feelRow()}<div class="row"><button class="go" id="ok">つづける</button><button id="how">遊び方・クラブ</button><button id="mute">${store.mute ? '音を出す' : '音を消す'}</button><button id="quit">タイトルへ</button></div>`);
    $('how').onclick = () => guideCard('club', () => { mode = 'aim'; menuCard(); });
    feelBind(); $('ok').onclick = () => { closeMenu(); }; $('quit').onclick = title;
    $('mute').onclick = () => { store.mute = !store.mute; save(); $('mute').textContent = store.mute ? '音を出す' : '音を消す'; };
  }
  function card(html, full) { const c = $('card'); c.innerHTML = html; c.className = full ? 'full' : ''; c.hidden = false; c.scrollTop = 0; cardAt = performance.now(); }
  let cardAt = 0; // 出た直後のカードは押せなくして、二度押しで先へ進まないようにする
  $('card').addEventListener('click', e => { if (e.isTrusted && performance.now() - cardAt < 320 && !e.target.closest('[role=tab],label')) { e.stopPropagation(); e.preventDefault(); } }, true);
  function closeCard() { show('card', false); }
  let orbit = false, range = null;
  // ---- 進路のない遊び方：コースを回る・打ちっぱなし ----
  const SET = store.free = Object.assign({ n: 9, site: 'park', season: 1, wind: 1, far: 1, to: 137, rwind: 0 }, store.free);
  const farList = () => FREE.far.filter(([v]) => v || store.run), farVal = () => SET.far || store.run ? SET.far : 1;
  const freeRow = (k, title, cols) => { const list = k === 'far' ? farList() : FREE[k === 'rwind' ? 'wind' : k]; return radios(k, title, list, k === 'far' ? farVal() : SET[k], cols); };
  const freeBind = fn => document.querySelectorAll('.pickone input:not([name=feel])').forEach(e => { e.onchange = () => { SET[e.name] = e.name === 'site' ? e.value : +e.value; save(); sfx.tick(); fn && fn(); }; });
  function golferOf(far, r) { // 飛距離を選んだ自分、または続きの人生の自分
    if (!far && r) { const n = NODES[r.node]; return { node: { age: n.age, mult: AGE_MULT[n.s], body: n.s, wear: r.node }, skills: { ...r.skills } }; }
    return { node: { age: 30, mult: far || 1, body: 3, wear: 'lesson' }, skills: { core: 2, power: 0, read: 5 } };
  }
  const freeStats = () => ({ pure: 0, drive: 0, putt: 0, ace: 0, birdie: 0 });
  function freeCard() {
    show('title', false); mode = 'card'; const r = store.round;
    card(`<h2>コースを回る</h2><p class="sub">進路も賞金もなし。好きな長さで、気ままに。</p>${r && r.scores.length ? `<div class="row" style="margin-top:14px"><button class="go" id="cont2">${r.scores.length < r.set.n ? `つづきから　${r.scores.length + 1}番／全${r.set.n}ホール` : `${r.set.n}ホールの結果を見る`}</button></div>` : ''}${freeRow('n', 'ホール数')}${freeRow('site', 'コース')}${freeRow('season', '季節', 3)}${freeRow('wind', '風')}${freeRow('far', 'ドライバーの飛距離', farList().length > 3 ? 2 : 3)}${feelRow()}<div class="row stick"><button class="${r && r.scores.length ? '' : 'go'}" id="ok">${r && r.scores.length ? '新しく回る' : 'スタート'}</button><button id="back">もどる</button></div>`, true);
    freeBind(); feelBind(); $('back').onclick = () => { sfx.tick(); title(); }; $('ok').onclick = () => { wake(); sfx.tick(); newRound(); }; if (r && r.scores.length) $('cont2').onclick = () => { wake(); sfx.tick(); playRound(store.round); };
  }
  function newRound() { const g = golferOf(farVal(), store.run); store.round = { seed: Math.floor(Math.random() * 1e9), set: { n: SET.n, site: SET.site, season: SET.season, wind: SET.wind }, who: g.node, skills: g.skills, scores: [], card: [], redo: 0, stats: freeStats() }; save(); playRound(store.round); }
  function playRound(r) { range = null; orbit = false; run = r; node = { ...r.who, id: r.who.wear, free: true, s: r.set.season, pars: FREE_PARS[r.set.n], place: 'コースを回る' }; run.scores.length >= node.pars.length ? freeEnd() : startHole(); }
  const freeHole = i => makeHole({ seed: (run.seed + i * 7919) >>> 0, par: node.pars[i], mult: node.mult, diff: 1.5, site: run.set.site, temp: TEMPS[node.s], wind: run.set.wind });
  const nameOf = (k, v) => (FREE[k].find(e => e[0] === v) || ['', ''])[1];
  function sheet(pars, scores) { // スコアカード。9ホールごとに分ける
    const part = (a, b, label) => { const P = pars.slice(a, b), S = scores.slice(a, b); return `<table class="sheet"><thead><tr><th>${label}</th>${P.map((_, i) => `<th>${a + i + 1}</th>`).join('')}<th>計</th></tr></thead><tbody><tr><td>パー</td>${P.map(v => `<td class="num">${v}</td>`).join('')}<td class="num">${sum(P)}</td></tr><tr><td>打数</td>${P.map((v, i) => `<td class="num">${S[i] ? `<i class="${cellMark(S[i] - v)}">${S[i]}</i>` : ''}</td>`).join('')}<td class="num">${sum(S) || ''}</td></tr></tbody></table>`; };
    return pars.length > 9 ? part(0, 9, '前半') + part(9, 18, '後半') : part(0, pars.length, '');
  }
  function freeMenu() {
    mode = 'menu'; hide('clubs', 'tip', 'pick', 'side'); const s = run.set;
    card(`<h2>コースを回る</h2><p class="sub">${nameOf('site', s.site)}・${SEASONS[s.season]}・風${nameOf('wind', s.wind)}。打ち終えたホールまで保存されています。</p>${sheet(node.pars, run.scores)}${feelRow()}<div class="row"><button class="go" id="ok">つづける</button>${undo ? '<button id="redo">いまの一打を打ち直す</button>' : ''}<button id="how">遊び方・クラブ</button><button id="mute">${store.mute ? '音を出す' : '音を消す'}</button><button id="quit">タイトルへ</button></div>`, true);
    feelBind(); $('ok').onclick = closeMenu; $('quit').onclick = title; $('how').onclick = () => guideCard('club', freeMenu); $('mute').onclick = () => { store.mute = !store.mute; save(); $('mute').textContent = store.mute ? '音を出す' : '音を消す'; };
    if (undo) $('redo').onclick = () => { sfx.tick(); pos = { ...undo.pos }; strokes = undo.strokes; run.stats.pure = undo.pureAll; Object.assign(holeLog, { pure: undo.pure, putts: undo.putts, gir: undo.gir, fw: undo.fw }); undo = null; holeLog.shots.pop(); run.redo++; closeCard(); ready(); View.snap(); };
  }
  function freeEnd() {
    const d = new Date(), r = { at: `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}`, set: run.set, scores: run.scores, card: run.card, redo: run.redo, stats: run.stats }; (store.rounds = store.rounds || []).unshift(r); store.rounds.length = Math.min(60, store.rounds.length); store.round = null; save(); sfx.good(); run = null; freeResult(r, true);
  }
  function freeResult(r, fresh) {
    show('top', false); show('title', false); mode = 'card'; const pars = FREE_PARS[r.set.n], tot = sum(r.scores) - sum(pars), n = pars.length, long = pars.filter(p => p > 3).length, same = (store.rounds || []).filter(q => q !== r && q.set.n === r.set.n && !q.redo), best = same.length ? Math.min(...same.map(q => sum(q.scores))) : 0;
    const cnt = [['バーディー以上', r.scores.filter((s, i) => s < pars[i]).length], ['パー', r.scores.filter((s, i) => s === pars[i]).length], ['パット数', sum(r.card.map(c => c.p))], ['パーオン', `${r.card.filter(c => c.g).length}<small>／${n}</small>`], ['フェアウェイキープ', `${r.card.filter(c => c.f).length}<small>／${long}</small>`], ['芯で打った回数', r.stats.pure]];
    card(`<p class="sub" style="margin:0">${r.at}　${nameOf('site', r.set.site)}・${SEASONS[r.set.season]}・${n}ホール</p><div class="lamps" style="margin-top:8px"><span class="num" style="font-size:56px;line-height:1">${sum(r.scores)}<small style="font-size:22px;margin-left:3px">打</small></span><span class="num sum ${tot < 0 ? 'under' : ''}">${signed(tot)}</span></div>${fresh && !r.redo && best && sum(r.scores) < best ? `<p><b>${n}ホールの自己ベスト更新。</b>これまでは${best}打。</p>` : ''}${r.redo ? `<p class="sub">打ち直し ${r.redo}回</p>` : ''}${sheet(pars, r.scores)}<dl class="facts">${cnt.map(([a, b]) => `<div><dt>${a}</dt><dd class="num">${b}</dd></div>`).join('')}</dl><p class="sub">パーオンは、パーより2打以上少なくグリーンに乗せたホールの数。</p><div class="row">${fresh ? '<button class="go" id="again">もう一度回る</button>' : ''}<button id="back">${fresh ? 'タイトルへ' : '一覧へもどる'}</button></div>`, true);
    if (fresh) $('again').onclick = freeCard; $('back').onclick = () => fresh ? title() : bookCard();
  }
  function startRange() {
    const g = golferOf(farVal(), store.run); range = { balls: 0, log: [] }; run = { skills: g.skills, stats: freeStats(), scores: [] }; node = { ...g.node, id: g.node.wear, free: true, s: SET.season, pars: [3] }; rangeField(); club = null; next();
  }
  function rangeField() {
    const g = golferOf(farVal(), store.run); Object.assign(node, g.node, { s: SET.season }); run.skills = g.skills; orbit = false; closeCard(); show('title', false); hole = makeHole({ seed: Math.floor(Math.random() * 1e9), par: 3, diff: 1, site: 'range', temp: TEMPS[node.s], wind: SET.rwind, to: SET.to });
    View.load(hole, node.s); wear(); View.showFlag(true); View.snap(); pos = { x: 0, z: 0 }; strokes = 0; holeLog = { pure: 0, shots: [] }; show('top', true);
  }
  function nextTarget() { // 的を 50→100→150→200Y と替え、その距離のクラブに持ち替える
    if (mode !== 'aim' || hold || !range) return; const l = FREE.to.map(e => e[0]); SET.to = l[(l.indexOf(SET.to) + 1) % l.length]; save(); sfx.tick(); rangeField(); club = null; ready(); View.snap();
  }
  function rangeMenu() {
    mode = 'menu'; hide('clubs', 'tip', 'pick', 'side'); const by = {}, was = JSON.stringify(SET); const far0 = farVal(); range.log.forEach(h => { (by[h.club] = by[h.club] || []).push(h); });
    const avg = (l, i) => Math.round(sum(l.map(h => +h.d[i])) / l.length), rows = Object.entries(by).map(([c, l]) => `<tr><td>${c}</td><td class="num">${l.length}</td><td class="num">${avg(l, 4)}</td><td class="num">${Math.round(sum(l.map(h => parseInt(h.total))) / l.length)}</td><td class="num">${(sum(l.map(h => +h.d[0])) / l.length).toFixed(1)}</td><td class="num">${avg(l, 2)}</td></tr>`).join('');
    card(`<h2>打ちっぱなし</h2><p class="sub">球はいくらでもある。気がすむまで。</p>${rows ? `<div class="scroll" style="margin-top:12px"><table><thead><tr><th>クラブの平均</th><th>球数</th><th>キャリー<small>Y</small></th><th>トータル<small>Y</small></th><th>初速<small>m/s</small></th><th>スピン<small>rpm</small></th></tr></thead><tbody>${rows}</tbody></table></div>` : ''}${freeRow('to', '的までの距離')}${freeRow('season', '季節', 3)}${freeRow('rwind', '風')}${freeRow('far', 'ドライバーの飛距離', farList().length > 3 ? 2 : 3)}${feelRow()}<div class="row stick"><button class="go" id="ok">つづける</button><button id="how">遊び方・クラブ</button><button id="quit">タイトルへ</button></div>`, true);
    freeBind(); feelBind(); $('how').onclick = () => guideCard('club', rangeMenu); $('quit').onclick = title; $('ok').onclick = () => { sfx.tick(); if (JSON.stringify(SET) === was) return closeMenu(); if (farVal() !== far0) range.log = []; rangeField(); // 飛距離を変えたら、平均は取り直す
       club = null; ready(); View.snap(); };
  }
  const closeMenu = () => { closeCard(); mode = 'aim'; show('clubs', true); sidebar(); drawClub(); drawInfo(); drawWind(); tip(); };
  const radios = (name, title, list, val, cols, note = '') => `<fieldset class="pickone"><legend>${title}</legend><div style="grid-template-columns:repeat(${cols || list.length},minmax(0,1fr))">${list.map(([v, n]) => `<label><input type="radio" name="${name}" id="${name}${String(v).replace('.', '_')}" value="${v}" ${v === val ? 'checked' : ''}>${n}</label>`).join('')}</div>${note ? `<p>${note}</p>` : ''}</fieldset>`;
  const feelRow = () => radios('feel', '芯に当てるむずかしさ', FEEL.map(([n], i) => [i, n]), store.feel ?? 1, 3, '振り抜いた指が、引き始めた場所からどれだけずれてもよいか。');
  const feelBind = () => document.querySelectorAll('[name=feel]').forEach(e => { e.onchange = () => { store.feel = +e.value; save(); sfx.tick(); }; });

  function guideCard(tab, back) { // はじめての人向けの説明
    const T = [['hit', '遊び方'], ['club', 'クラブ'], ['place', '場所'], ['word', 'ことば']], r = run || store.run, n = run ? node : r ? NODES[r.node] : NODES.start, who = { name: run && node.free && node.body === 3 ? 'いまの設定のあなた' : `${n.age}歳のあなた`, mult: run ? mult() : powerMult(n.s, r ? r.skills.power : 0) };
    card(`<div class="tabs" role="tablist">${T.map(([k, t]) => `<button role="tab" id="tab-${k}" aria-selected="${k === tab}">${t}</button>`).join('')}</div><div id="page" role="tabpanel">${guideHtml(tab, who)}</div><div class="row"><button class="go" id="ok">もどる</button></div>`, true);
    T.forEach(([k]) => { $('tab-' + k).onclick = () => { sfx.tick(); guideCard(k, back); }; }); $('ok').onclick = () => { sfx.tick(); back(); };
  }

  // ---- コース図。いまの球が下、ピンが上 ----
  function planView(w, h) {
    const p = hole.pin, d = Math.max(2, pinDist()), a = Math.atan2(p.x - pos.x, pos.z - p.z), m = club.putt ? 3.5 : Math.min(24, 8 + d * 0.12), s = Math.min(h / (d + m * 2), club.putt ? 16 : 5), c = Math.cos(a), n = Math.sin(a), mx = (pos.x + p.x) / 2, mz = (pos.z + p.z) / 2;
    return { w, h, s, a, mx, mz, at: (x, z) => [w / 2 + ((x - mx) * c + (z - mz) * n) * s, h / 2 + ((z - mz) * c - (x - mx) * n) * s], to: (X, Y) => { const u = (X - w / 2) / s, v = (Y - h / 2) / s; return { x: mx + u * c - v * n, z: mz + u * n + v * c }; } };
  }
  function planBase(cv, v) { // 地面の絵に、水と木を重ねる
    const d = Math.min(3, devicePixelRatio || 1), M = View.plan(), c = document.createElement('canvas'); c.width = cv.width = Math.round(v.w * d); c.height = cv.height = Math.round(v.h * d); if (!M) return c;
    const g = c.getContext('2d'), oval = (e, k) => { g.beginPath(); g.ellipse(e.x, e.z, e.rx * k, e.rz * k, e.rot || 0, 0, 7); };
    g.filter = 'brightness(1.12)'; g.fillStyle = M.deep; g.fillRect(0, 0, c.width, c.height); g.scale(d, d); g.save(); g.translate(v.w / 2, v.h / 2); g.scale(v.s, v.s); g.rotate(-v.a); g.translate(-v.mx, -v.mz);
    g.drawImage(M.c, M.x, M.z, M.w, M.l); g.drawImage(M.gc, M.gx, M.gz, M.gs, M.gs); g.filter = 'none'; g.fillStyle = '#4a7f9b'; hole.waters.forEach(w => { oval(w, 1); g.fill(); });
    if (hole.strip) { const t = hole.strip; g.fillRect(t.side > 0 ? t.x : -t.x - 900, -hole.end - 400, 900, 900 + hole.end); }
    for (const t of hole.trees) { g.fillStyle = 'rgba(14,34,20,.4)'; g.beginPath(); g.arc(t.x + 0.9, t.z + 0.9, t.r * 1.25, 0, 7); g.fill(); g.fillStyle = t.kind ? '#2f5a3a' : '#4c7440'; g.beginPath(); g.arc(t.x, t.z, t.r * 1.2, 0, 7); g.fill(); }
    g.restore(); return c;
  }
  function planDraw(cv, v, b, big) {
    const g = cv.getContext('2d'), d = cv.width / v.w; g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(b, 0, 0); g.setTransform(d, 0, 0, d, 0, 0); g.lineCap = 'round'; g.lineJoin = 'round';
    const B = v.at(pos.x, pos.z), P = v.at(hole.pin.x, hole.pin.z), L = club.putt ? pinDist() : guide ? Math.hypot(guide.x - pos.x, guide.z - pos.z) : reach(club), E = v.at(pos.x + Math.sin(aim) * L, pos.z - Math.cos(aim) * L), ln = (c, w) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(...B); g.lineTo(...E); g.stroke(); };
    const dot = (p, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(p[0], p[1], r, 0, 7); g.fill(); };
    ln('rgba(8,24,16,.5)', big ? 5 : 3.5); ln('#fff', big ? 2 : 1.5);
    if (!club.putt) { const q = guide ? v.at(guide.x, guide.z) : E; g.strokeStyle = 'rgba(8,24,16,.5)'; g.lineWidth = 4; g.beginPath(); g.arc(q[0], q[1], big ? 9 : 5, 0, 7); g.stroke(); g.strokeStyle = '#fff'; g.lineWidth = 2; g.stroke(); }
    const k = big ? 1.5 : 1; g.strokeStyle = '#fff'; g.lineWidth = 1.3 * k; g.beginPath(); g.moveTo(P[0], P[1]); g.lineTo(P[0], P[1] - 13 * k); g.stroke(); g.fillStyle = '#e2402b'; g.beginPath(); g.moveTo(P[0], P[1] - 13 * k); g.lineTo(P[0] + 8 * k, P[1] - 10 * k); g.lineTo(P[0], P[1] - 7 * k); g.fill(); dot(P, 1.4 * k, '#fff');
    dot(B, 4.6 * k, 'rgba(8,24,16,.55)'); dot(B, 3.2 * k, '#fff');
    if (big) { // 池とバンカーを越えるのに要る距離
      g.font = '600 16px "Barlow Condensed",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      const used = [v.at(hole.pin.x, hole.pin.z)]; for (const e of [...hole.waters, ...hole.bunkers]) { let far = 0, ahead = 0; for (let i = 0; i < 20; i++) { const t = i * 0.314, x = Math.cos(t) * e.rx, z = Math.sin(t) * e.rz, X = e.x + x * Math.cos(e.rot) - z * Math.sin(e.rot), Z = e.z + x * Math.sin(e.rot) + z * Math.cos(e.rot); far = Math.max(far, Math.hypot(X - pos.x, Z - pos.z)); } const q = v.at(e.x, e.z); if (q[1] > B[1] - 6 || q[1] < 8 || q[0] < 14 || q[0] > v.w - 14 || used.some(u => Math.abs(u[0] - q[0]) < 26 && Math.abs(u[1] - q[1]) < 17)) continue; used.push(q); g.lineWidth = 3.5; g.strokeStyle = 'rgba(8,24,16,.8)'; g.strokeText(m2y(far), q[0], q[1]); g.fillStyle = '#fff'; g.fillText(m2y(far), q[0], q[1]); }
    }
  }
  function miniMap() {
    if (range || $('side').hidden) return; const cv = $('map'), key = [pos.x, pos.z, club.id, aim.toFixed(3), guideKey].join(); if (key === mapKey && base) return; mapKey = key;
    if (!base) { const v = planView(cv.clientWidth, cv.clientHeight); base = { v, c: planBase(cv, v) }; } planDraw(cv, base.v, base.c);
  }
  function planCard() {
    if (mode !== 'aim' || hold || club.putt) return; mode = 'menu'; hide('clubs', 'tip', 'pick', 'side'); sfx.tick();
    card(`<h2>${run.scores.length + 1}番　パー${hole.par}　コース図</h2><p class="sub" style="margin-top:2px">押したところを狙う。図の数字は、池やバンカーを越える距離（Y）。</p><canvas id="plan" style="height:${Math.round(Math.min(480, H * 0.5))}px"></canvas><dl class="plan"><dt>狙いまで</dt><dt>そこからピン</dt><dt>クラブ</dt><dd class="num" id="pd"></dd><dd class="num" id="pr"></dd><dd class="t" id="pc"></dd></dl><div class="row" style="margin-top:14px"><button class="go" id="ok">ここを狙う</button><button id="pinaim">ピンを狙う</button></div>`, true);
    const cv = $('plan'), v = planView(cv.clientWidth, cv.clientHeight), b = planBase(cv, v);
    const draw = () => { guide = predict(hole, pos, shotOpt(Math.min(1, (goal || pinDist()) / reach(club)))); const d = goal || Math.min(pinDist(), reach(club)), x = pos.x + Math.sin(aim) * d, z = pos.z - Math.cos(aim) * d; planDraw(cv, v, b, true); $('pd').textContent = m2y(d) + 'Y'; $('pr').textContent = m2y(Math.hypot(hole.pin.x - x, hole.pin.z - z)) + 'Y'; $('pc').textContent = club.name + (goal > reach(club) * 1.03 ? '（届かない）' : ''); };
    const set = (x, z) => { const d = Math.hypot(x - pos.x, z - pos.z); if (d < 5) return; const l = options(); aim = Math.atan2(x - pos.x, pos.z - z); goal = Math.hypot(x - hole.pin.x, z - hole.pin.z) < 1 ? 0 : d; club = [...l].reverse().find(c => !c.putt && reach(c) >= d * 0.985) || l[0]; draw(); };
    const at = e => { const r = cv.getBoundingClientRect(), q = v.to(e.clientX - r.left, e.clientY - r.top); set(q.x, q.z); };
    cv.onpointerdown = e => { cv.setPointerCapture(e.pointerId); at(e); }; cv.onpointermove = e => { if (cv.hasPointerCapture(e.pointerId)) at(e); };
    $('pinaim').onclick = () => { sfx.tick(); set(hole.pin.x, hole.pin.z); }; $('ok').onclick = () => { sfx.tick(); closeMenu(); }; draw();
  }
  function look(back) { // グリーンを見る／カップの向こうから見る。画面を押すと戻る
    if (mode !== 'aim' || hold) return; mode = 'look'; hide('clubs', 'tip', 'pick', 'side'); sfx.tick(); View.setMark(null); back ? View.camBack(pos) : View.camGreen(); View.snap(); $('tip').innerText = '画面を押すと、もどる。'; show('tip', true);
  }
  function unlook() { mode = 'aim'; View.camAim(pos.x, pos.z, aim, club.putt, 0); View.snap(); show('clubs', true); sidebar(); tip(); }

  function title() {
    range = null; run = null; swing = null; trace = null; mode = 'title'; closeCard(); hide('top', ...HUD); show('title', true); orbit = true; shot = null; hold = null; View.setMark(null); View.flow(0, false); $('say').className = '';
    const r = store.run, n = r ? NODES[r.node] : NODES.start; show('cont', !!r); if (r) $('cont').textContent = `人生のつづき　${n.age}歳・${Math.min(5, r.scores.length + 1)}番`;
    $('new').textContent = r ? '人生を十歳からやり直す' : '人生をはじめる'; $('new').className = r ? '' : 'go'; delete $('new').dataset.sure;
    hole = stageHole(r ? r.seed : 20260405, n.id, 0); View.load(hole, n.s); View.dress(n.id, n.s); View.setBall(0, hole.height(0, 0), 0); View.showBall(true); View.showFlag(true); View.address(0, 0, 0, CLUBS[3]); View.pose(0); View.plantTufts(0, 0); View.camOrbit(clock, 0, 0, 0); View.snap();
  }

  // ---- 入力 ----
  const gl = $('gl');
  gl.addEventListener('pointerdown', e => {
    wake(); if (mode === 'look') return unlook(); show('pick', false); if (mode === 'intro') { intro = 0.01; return; } if (mode === 'fly' || mode === 'settle') { fast = 4; if (mode === 'settle') wait = Math.min(wait, 0.15); return; }
    if (mode !== 'aim' || hold || !e.isPrimary) return; try { gl.setPointerCapture(e.pointerId); } catch { /* 指がもう離れている */ }
    const D = Math.max(60, Math.min(300, H * 0.34, (H - e.clientY - 34) / 1.1)); // 低いところから引き始めても、最後まで引ける長さにする
    hold = { id: e.pointerId, x: e.clientX, y: e.clientY, cx: e.clientX, cy: e.clientY, aim, p: 0, D, s: [], up: [], top: null, kind: '', fired: false, xc: null, v: 0 };
  });
  gl.addEventListener('pointermove', e => {
    if (!hold || e.pointerId !== hold.id) return; const l = e.getCoalescedEvents ? e.getCoalescedEvents() : []; for (const c of l.length ? l : [e]) if (hold) put(hold, c.clientX, c.clientY, c.timeStamp);
  });
  const up = e => {
    const h = hold; if (!h || e.pointerId !== h.id) return; hold = null; if (h.fired) return;
    if (e.type === 'pointerup' && h.top && h.top.p > 0.05 && h.top.y - h.cy >= 8 && h.v > (club.putt ? 0.15 : 0.25)) return downswing(h); // 短く払って離した
    if (h.kind !== 'pull') return; pulling(false); tip(); View.pose(0, club.putt); View.setMark(null); if (h.p > 0.12) { $('tip').innerText = '打つときは、離さずに上へ振り抜く。'; show('tip', true); }
  };
  gl.addEventListener('pointerup', up); gl.addEventListener('pointercancel', up);
  $('now').onclick = pickList; $('mapb').onclick = planCard; $('scope').onclick = () => look(false); $('back2').onclick = () => look(true); $('prev').onclick = () => setClub(-1); $('next').onclick = () => setClub(1); $('menu').onclick = menuCard;
  $('new').onclick = () => { wake(); const b = $('new'), t = performance.now(); if (store.run && !b.dataset.sure) { b.dataset.sure = t; b.textContent = 'いまの人生を消して始める'; return; } if (b.dataset.sure && t - b.dataset.sure < 700) return; newRun(); }; $('cont').onclick = () => { wake(); orbit = false; resume(); }; $('book').onclick = bookCard; $('guide').onclick = () => { show('title', false); mode = 'card'; guideCard('hit', title); }; $('range').onclick = () => { wake(); startRange(); }; $('round').onclick = () => { wake(); sfx.tick(); freeCard(); }; $('to').onclick = nextTarget;
  addEventListener('keydown', e => {
    if (mode !== 'aim' || hold) return; if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { aim += (e.key === 'ArrowLeft' ? -1 : 1) * (club.putt ? 0.006 : 0.015); drawWind(); } else if (e.key === 'ArrowUp') setClub(-1); else if (e.key === 'ArrowDown') setClub(1); else return; e.preventDefault();
  });

  // ---- 手元の表示（引いた長さと、戻す場所） ----
  function drawHud() {
    g2.setTransform(hud.width / W, 0, 0, hud.width / W, 0, 0); g2.clearRect(0, 0, W, H); if (trace) drawTrace(); if (mode !== 'aim' && mode !== 'swing') return;
    const h = hold && hold.kind === 'pull' && mode === 'aim' ? hold : mode === 'swing' ? swing.h : null; if (h && (h.p > 0.02 || h.fired)) drawPull(h);
    if (mode === 'aim' && club.putt) drawRead(); else if (mode === 'aim' && guide) {
      const P = q => View.project(q.x, hole.height(q.x, q.z) + 0.05, q.z), a = P(guide), c = P(guide.rest); // 着地点から止まる目安まで
      if (a.front && c.front && Math.hypot(guide.x - guide.rest.x, guide.z - guide.rest.z) > 1) { g2.lineWidth = 2.5; g2.strokeStyle = '#fff'; g2.setLineDash([2, 6]); g2.beginPath(); g2.moveTo(a.x, a.y); g2.lineTo(c.x, c.y); g2.stroke(); g2.setLineDash([]); g2.fillStyle = '#d6301e'; g2.beginPath(); g2.arc(c.x, c.y, 4, 0, 7); g2.fill(); }
    }
  }
  const seg = (x, y, X, Y, c, w) => { g2.strokeStyle = c; g2.lineWidth = w; g2.beginPath(); g2.moveTo(x, y); g2.lineTo(X, Y); g2.stroke(); };
  const ringAt = (x, y, r, c, w) => { g2.strokeStyle = c; g2.lineWidth = w; g2.beginPath(); g2.arc(x, y, r, 0, 7); g2.stroke(); };
  const pathOf = l => { g2.beginPath(); l.forEach((q, i) => i ? g2.lineTo(q.x, q.y) : g2.moveTo(q.x, q.y)); g2.stroke(); };
  const winPx = p => (0.034 + 0.008 * run.skills.core) * (p > 1.001 ? 0.62 : 1) * feel(); // 芯に当たる幅
  function drawPull(h) { // 指の下に、引いた長さと、戻す場所を出す
    const o = shotOpt(1), p = h.fired ? h.top.p : h.p, full = club.putt ? o.range : club.carry * mult() * o.lieMul, d = goal || pinDist(), need = (club.putt ? d + 0.3 : d) / full, k = v => h.y + 14 + h.D * v, s = h.x > W * 0.5 ? -1 : 1, r = winPx(p); g2.lineCap = 'round';
    seg(h.x, h.y, h.x, k(1.1), 'rgba(6,22,14,.42)', 6); seg(h.x, h.y, h.x, k(1), 'rgba(255,255,255,.6)', 1.5); seg(h.x, k(1), h.x, k(1.1), '#ff8a76', 2); for (const v of [0.25, 0.5, 0.75, 1]) seg(h.x - 6, k(v), h.x + 6, k(v), 'rgba(255,255,255,.75)', 1.5);
    ringAt(h.x, h.y, r, 'rgba(6,22,14,.5)', 5); ringAt(h.x, h.y, r, '#fff', 2);
    if (h.fired) { g2.strokeStyle = '#fff'; g2.lineWidth = 3; g2.lineJoin = 'round'; pathOf(h.up); return; }
    if (need <= 1.1) { seg(h.x - 15, k(need), h.x + 15, k(need), '#ff5a40', 3); g2.font = '700 14px "Zen Kaku Gothic New",sans-serif'; g2.textAlign = s > 0 ? 'right' : 'left'; g2.textBaseline = 'middle'; halo(goal ? '狙い' : 'ピン', h.x - s * 22, k(need), '#fff'); }
    seg(h.x, h.y, h.cx, h.cy, 'rgba(255,255,255,.95)', 3); g2.textAlign = s > 0 ? 'left' : 'right'; g2.textBaseline = 'middle'; const y = Math.min(H - 40, h.cy);
    g2.font = '600 44px "Barlow Condensed",sans-serif'; halo(club.putt ? `${(full * p).toFixed(1)}m` : `${m2y(full * p)}Y`, h.cx + s * 54, y - 8, '#fff'); g2.font = '500 18px "Barlow Condensed",sans-serif'; halo(`${Math.round(p * 100)}%`, h.cx + s * 55, y + 21, p > 1.001 ? '#ffb3a5' : '#fff');
  }
  function drawTrace() { // 打った直後に、戻した線と芯からのずれを見せる
    const { h, off, pure, r, t } = trace; if (t > 1.5 || !['swing', 'fly', 'settle'].includes(mode)) { trace = null; return; } g2.globalAlpha = Math.min(1, (1.5 - t) / 0.5); g2.lineCap = g2.lineJoin = 'round'; const c = pure ? '#fff' : '#ff8a76', x = clamp(h.x + off, 14, W - 14), l = h.up.filter(q => q.y > h.y).concat({ x, y: h.y });
    g2.strokeStyle = 'rgba(6,22,14,.4)'; g2.lineWidth = 6; pathOf(l); g2.strokeStyle = c; g2.lineWidth = 2.5; pathOf(l); ringAt(h.x, h.y, r, 'rgba(6,22,14,.5)', 5); ringAt(h.x, h.y, r, '#fff', 2); g2.fillStyle = c; g2.beginPath(); g2.arc(x, h.y, 5, 0, 7); g2.fill(); g2.globalAlpha = 1;
  }
  function halo(t, x, y, c) { g2.lineWidth = 4; g2.lineJoin = 'round'; g2.strokeStyle = 'rgba(12,50,34,.75)'; g2.strokeText(t, x, y); g2.fillStyle = c; g2.fillText(t, x, y); }
  function drawRead() { // 狙いの線。読みの段階が上がると曲がりが見える
    const lv = run.skills.read, part = [0, 0, 0.3, 0.55, 0.78, 1][lv], d = pinDist(), p = hold && hold.kind === 'pull' && hold.p > 0.05 ? hold.p : Math.min(1, (d + 0.3) / puttRange(d)), key = aim.toFixed(4) + p.toFixed(3) + pos.x;
    if (key !== readKey) {
      readKey = key; readPath = []; const s = new Shot(hole, pos, shotOpt(p)); let i = 0; while (!s.done && i < 2400) { if (i++ % 6 === 0) readPath.push([s.x, s.z]); s.step(1 / 90); }
    }
    const line = (pts, style, w, dash) => { g2.beginPath(); let on = false; for (const [x, z] of pts) { const q = View.project(x, hole.height(x, z) + 0.03, z); if (!q.front) continue; on ? g2.lineTo(q.x, q.y) : g2.moveTo(q.x, q.y); on = true; } g2.lineWidth = w; g2.strokeStyle = style; g2.setLineDash(dash); g2.stroke(); g2.setLineDash([]); };
    const dist = puttRange(d) * p, str = Array.from({ length: 14 }, (_, i) => [pos.x + Math.sin(aim) * dist * i / 13, pos.z - Math.cos(aim) * dist * i / 13]);
    line(str, 'rgba(255,255,255,.8)', 2, [6, 7]); if (part) line(readPath.slice(0, Math.max(2, Math.round(readPath.length * part))), '#ffe9a0', 3, []);
  }

  // ---- 毎フレーム ----
  let song = 4;
  function frame(dt, blind) {
    clock += dt; if ((song -= dt) < 0) { song = 3 + Math.random() * 9; if (!blind && node && node.s !== 5 && ['aim', 'settle', 'look'].includes(mode)) sfx.bird(); }
    if (mode === 'intro') { intro -= dt; if (intro <= 0) { ready(); } }
    if (mode === 'aim') {
      const pull = hold && hold.kind === 'pull' ? hold.p : 0;
      View.address(pos.x, pos.z, aim, club); View.pose(-pull, club.putt); View.camAim(pos.x, pos.z, aim, club.putt, pull);
      if (club.putt) { View.flow(dt, true); View.setMark(hold && pull > 0.05 ? { x: pos.x + Math.sin(aim) * puttRange(pinDist()) * pull, z: pos.z - Math.cos(aim) * puttRange(pinDist()) * pull, s: 0.13 } : null); }
      else { View.flow(dt, false); const p = pull > 0.05 ? pull : Math.min(1, (goal || pinDist()) / reach(club)); const key = p.toFixed(3) + aim.toFixed(4) + club.id + pos.x; if (key !== guideKey) { guideKey = key; guide = predict(hole, pos, shotOpt(p)); } View.setMark(guide); }
    }
    if (swing) {
      swing.t += dt; const down = swing.down, q = swing.t / down;
      if (q < 1) View.pose(swing.from * (1 - q * q), club.putt, true); else { if (!swing.launched) swing.auto ? autoTap() : launch(); const f = Math.min(1, (swing.t - down) / 0.5), top = club.putt ? swing.p : Math.min(1, 0.35 + swing.p * 0.65); View.pose(top * (1 - (1 - f) * (1 - f)), club.putt); }
    }
    if (trace) trace.t += dt;
    if (mode === 'fly') {
      lag += dt * fast * tempo() * (shot.club.putt || shot.state !== 'air' ? 1 : 1.25); const air = shot.state === 'air', b0 = shot.bounces, tr = shot.treeHit;
      while (lag >= STEP && !shot.done) { last3 = [shot.x, shot.y, shot.z]; shot.step(STEP); lag -= STEP; } // 刻みを一定にして、先に計算した結果とそろえる
      const f = shot.done || !last3 ? 1 : lag / STEP, B = last3 ? { x: lerp(last3[0], shot.x, f), y: lerp(last3[1], shot.y, f), z: lerp(last3[2], shot.z, f) } : shot; knocks();
      if (shot.bounces > b0 && b0 < 3) sfx.land(shot.land.s); if (shot.treeHit && !tr) sfx.tree();
      View.setBall(B.x, B.y, B.z); if (!shot.club.putt && !shot.land0) { drawData(shot); shot.land0 = shot.land; } if (air && !(cine && cine.on)) View.pushTrail();
      if (shot.speed > 1) { const s = shot.speed, k = 1 - Math.exp(-3 * dt); settleDir.x = lerp(settleDir.x, shot.vx / s, k); settleDir.z = lerp(settleDir.z, shot.vz / s, k); }
      if (cine && cupShot(dt)) { /* カップに寄っている */ } else if (shot.club.putt) { if (pinDist() > 5) View.camFly(shot, settleDir, true); else View.camWatch({ x: lerp(shot.x, hole.pin.x, 0.5), y: shot.y + 0.1, z: lerp(shot.z, hole.pin.z, 0.5) }); }
      else if (shot.t > 0.75 || pinDist() < 35) { View.camFly(shot, settleDir, !air); } else View.camWatch(shot);
      if (shot.done) settled();
    }
    if (mode === 'settle' && shot && shot.state === 'holed' && !cheer) { if (!shot.still) { shot.step(dt); View.setBall(shot.x, shot.y, shot.z); knocks(); } if (cine) cupShot(dt); } // 穴の中で、底に落ち着くまで
    if (cheer && orbit) cheer = null; if (cheer && (mode === 'settle' || mode === 'card')) { cheer.t += dt; View.cheer(cheer.t, cheer.big); View.camCheer(cheer.t); }
    if (mode === 'settle') { wait -= dt; if (wait <= 0) { const f = after; after = null; f && f(); } }
    if (orbit && (mode === 'title' || mode === 'card')) View.camOrbit(clock, 0, 0, 0, mode === 'card');
    if (blind) return; // 検証用：描画を省いて時間だけ進める
    miniMap(); let box = null; if (!$('scope').hidden && !$('side').hidden) { const r = $('scope').firstElementChild.getBoundingClientRect(); box = { x: r.left + 3, y: r.top + 3, w: r.width - 6, h: r.height - 3 }; }
    View.render(dt, clock, box); drawHud();
  }
  function resize() { W = innerWidth; H = innerHeight; const d = Math.min(devicePixelRatio || 1, 2); hud.width = W * d; hud.height = H * d; View.resize(); }

  try {
    if (!window.THREE) throw new Error('three');
    const shown = () => { gl.style.opacity = 1; }; View.init(gl, shown); setTimeout(shown, 9000); resize(); addEventListener('resize', () => { resize(); base = null; mapKey = ''; if (mode === 'menu' && $('plan')) { mode = 'aim'; planCard(); } }); title(); if (document.fonts) ['600 20px "Barlow Condensed"', '500 20px "Barlow Condensed"', '700 14px "Zen Kaku Gothic New"'].forEach(f => document.fonts.load(f, '0Yピン狙い').catch(() => {}));
    let last = performance.now(); const loop = t => { const dt = Math.min(0.05, Math.max(0.001, (t - last) / 1000)); View.pace(t - last); last = t; frame(dt); requestAnimationFrame(loop); }; requestAnimationFrame(loop);
  } catch (err) {
    console.error(err); show('title', false); show('fail', true); $('fail').textContent = err.message === 'three' ? '3Dの部品を読み込めませんでした。通信を確かめて、開き直してください。' : 'この端末では3D表示（WebGL）が使えないため、遊べません。';
  }
  // 動作確認用の窓口
  window.__golf = { get state() { return { mode, strokes, pos, aim, club: club && club.id, node: node && node.id, run, pull: hold ? hold.p : 0, D: hold ? hold.D : 0, goal, trace }; }, get hole() { return hole; }, get shot() { return shot; }, frame, feel, next: () => next(), sfx, get cine() { return cine; }, play: (p, a) => { if (a !== undefined) aim = a; const x = W / 2, y = H * 0.7, top = { x, y: y + 100, t: 0, p }; downswing({ x, y, D: 200, p, v: 1, cx: x, cy: y, top, up: [top, { x, y, t: 50 }], xc: x }); }, title: () => title(), mult, pinDist, store, get rangeLog() { return range && range.log; }, roundEnd: s => { run.scores = s; roundEnd(); }, jump: (id, sk) => { newRun(); run.node = id; node = NODES[id]; Object.assign(run.skills, sk || {}); stageCard(); } };
}
