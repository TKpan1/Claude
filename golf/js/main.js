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
    cup: () => { [0, 0.07, 0.13, 0.18].forEach((t, i) => tone(620 - i * 60, 0.05, 0.25, t, 'triangle')); },
    good: () => [523, 659, 784].forEach((f, i) => tone(f, 0.35, 0.12, 0.25 + i * 0.09)),
    great: () => [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.5, 0.13, 0.25 + i * 0.09)),
    bad: () => [330, 277].forEach((f, i) => tone(f, 0.4, 0.09, 0.25 + i * 0.16)),
    tick: () => tone(700, 0.04, 0.08, 0, 'triangle'), tree: () => noise(0.18, 1800, 0.6, 0.45),
  };

  // ---- 状態 ----
  const T_RING = 1.3, SWEET = 0.8; // 輪が一周する秒数と、ボールに重なる位置
  let run = null, node = null, hole = null, mode = 'title', clock = 0, W = 0, H = 0;
  let pos = { x: 0, z: 0 }, prev = null, aim = 0, club = null, strokes = 0, hold = null, shot = null, swing = null, wait = 0, after = null, fast = 1, settleDir = null, intro = 0, holeLog = null, lieRoll = 1, readPath = null, readKey = '', guide = null, guideKey = '';
  const hud = $('hud'), g2 = hud.getContext('2d');
  const mult = () => powerMult(node.s, run.skills.power);
  const surf = () => hole.surf(pos.x, pos.z);
  const pinDist = () => Math.hypot(hole.pin.x - pos.x, hole.pin.z - pos.z);
  const show = (id, on) => { $(id).hidden = !on; };
  const m2y = m => Math.round(m * YD);
  const sum = a => a.reduce((x, y) => x + y, 0);

  function say(text, small = '', gold = false) {
    const e = $('say'); e.textContent = text; if (small) { const s = document.createElement('small'); s.textContent = small; e.append(s); }
    e.className = ''; void e.offsetWidth; e.className = 'on' + (gold ? ' gold' : '');
  }
  const cellMark = d => d < 0 ? 'bird' : d > 0 ? 'bog' : '';
  function drawBoard() {
    if (range) { $('board').innerHTML = `<div class="who" style="grid-column:1/4"><span>${node.age}歳</span><span class="num">練習場</span></div><div style="grid-column:4/8"><span>打った球</span><span class="num">${range.balls}</span></div>`; return; }
    const done = run.scores, pars = node.pars, tot = sum(done) - sum(pars.slice(0, done.length));
    $('board').innerHTML = `<div class="who"><span>${node.age}歳</span><span class="num">${done.length < 5 ? 'PAR ' + pars[done.length] : 'END'}</span></div>`
      + pars.map((p, i) => `<div class="${i === done.length ? 'now' : ''}"><span>${i + 1}</span><span class="num ${i < done.length ? cellMark(done[i] - p) : ''}">${i < done.length ? done[i] : i === done.length ? strokes || '' : ''}</span></div>`).join('')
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
      if (!strokes) out.push(`気温 ${hole.temp}℃`);
    }
    $('lie').innerHTML = out.map(t => `<span>${t}</span>`).join('');
  }
  function drawClub() {
    const lie = lieOf(surf(), club);
    $('club').textContent = club.name;
    $('reach').textContent = club.putt ? `最大 ${puttRange(pinDist())}m` : `約 ${m2y(club.carry * mult() * lie.mul)}Y`;
    const l = options(), i = l.indexOf(club); $('prev').disabled = i <= 0; $('next').disabled = i >= l.length - 1;
  }
  const options = () => CLUBS.filter(c => surf() === 'green' ? c.putt : surf() === 'fringe' ? !c.teeOnly : usable(c, surf(), false));
  function drawWind() {
    const lv = run.skills.read, w = hole.wind, e = $('windtext'); e.textContent = '';
    if (lv < 1) { e.textContent = '旗のようす'; return; }
    const a = Math.atan2(w.x, -w.z) - aim, svg = `<svg viewBox="-10 -10 20 20" style="transform:rotate(${(a * 180 / Math.PI).toFixed(0)}deg)"><path d="M0-9 6 1H2V9H-2V1H-6Z" fill="#14261b"/></svg>`;
    e.innerHTML = svg; e.style.display = 'flex'; e.style.alignItems = 'center'; e.append(lv >= 2 ? `${w.s.toFixed(1)}m` : '風');
  }
  const TIPS = [
    '画面を下に引くと振りかぶる。\n白い的が着地点、赤い点が止まる目安。',
    '白い輪がボールに重なった瞬間に指を離す。\n早いと左、遅いと右へ曲がる。',
    '左右に動かすと向きが変わる。\n的に風は入っていない。右上の旗で読む。',
    'グリーンでは、点が流れるほうへ曲がる。',
  ];
  function tip() {
    const n = store.tips || 0, i = club.putt ? (store.puttTip ? -1 : 3) : n < 3 ? n : -1; show('tip', i >= 0); if (i >= 0) $('tip').innerText = TIPS[i];
  }

  // ---- ホールの進行 ----
  function startHole(quick) {
    const i = run.scores.length;
    hole = stageHole(run.seed, node.id, i); View.load(hole, node.s); View.dress(node.id, node.s);
    pos = { x: 0, z: 0 }; strokes = 0; prev = null; holeLog = { pure: 0, shots: [] };
    View.setBall(0, hole.height(0, 0), 0); View.showBall(true); View.showFlag(true); show('top', true); show('title', false); closeCard();
    drawBoard(); View.hideGolfer(); intro = quick ? 0 : 1.9; mode = 'intro'; View.camGreen(); View.snap();
    say(`${i + 1}番`, `パー${hole.par}　${m2y(hole.len)}Y`);
    if (quick) ready();
  }
  function ready() {
    if (!range || !club || club.putt) club = pickClub(hole, pos, mult()); aim = autoAim(hole, pos, club, mult()); shot = null; swing = null; hold = null; fast = 1; mode = 'aim';
    lieRoll = 1 + (Math.random() * 2 - 1) * lieOf(surf(), club).vary;
    View.clearTrail(); View.setBall(pos.x, hole.height(pos.x, pos.z), pos.z); show('data', false); View.address(pos.x, pos.z, aim, club); View.pose(0, club.putt); View.plantTufts(pos.x, pos.z);
    View.camAim(pos.x, pos.z, aim, club.putt, 0); if (strokes) View.snap();
    show('info', true); show('scope', surf() !== 'green'); show('clubs', true); drawBoard(); drawInfo(); drawClub(); drawWind(); tip();
  }
  function setClub(step) {
    const l = options(), n = l[l.indexOf(club) + step]; if (!n || mode !== 'aim') return; club = n; sfx.tick();
    lieRoll = 1 + (Math.random() * 2 - 1) * lieOf(surf(), club).vary; View.address(pos.x, pos.z, aim, club); drawClub(); tip();
  }
  const shotOpt = p => {
    const lie = lieOf(surf(), club); return { club, aim, p, range: club.putt ? puttRange(pinDist()) : 0, power: club.putt ? 1 : mult(), lieMul: club.putt ? 1 : lie.mul, lieSpin: lie.spin };
  };
  const lag = () => store.lag ?? 30; // 画面表示と指の検知の遅れ（ミリ秒）を差し引く
  function release() {
    const p = hold.p, ph = (hold.ring % T_RING) / T_RING, late = hold.ring > T_RING && ph < 0.16, e = (late ? ph + 1 - SWEET : ph - SWEET) * T_RING - lag() / 1000, st = strike(e, run.skills.core, p);
    swing = { t: 0, p, st, e, from: -p, launched: false }; mode = 'swing'; show('clubs', false); show('tip', false); View.setMark(null); View.flow(0, false); sfx.swing();
    if (club.putt) store.puttTip = 1; else store.tips = (store.tips || 0) + 1; save();
  }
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
    const { p, st } = swing, o = shotOpt(p); shot = new Shot(hole, pos, { ...o, power: o.power * (club.putt ? 1 - 0.3 * st.k : st.power), face: st.face, lieMul: o.lieMul * (club.putt ? 1 : lieRoll) });
    prev = { ...pos }; strokes++; settleDir = { x: Math.sin(aim), z: -Math.cos(aim) }; shot.aim0 = aim; mode = 'fly'; if (!club.putt) { show('data', true); drawData(shot); } swing.launched = true; sfx.hit(st.pure, club.putt); drawBoard(); show('scope', false); show('info', false);
    shot.surf0 = surf(); if (st.pure) { holeLog.pure++; run.stats.pure++; }
    const ms = Math.round(Math.abs(swing.e) * 1000), side = `${ms}ミリ秒${st.face < 0 ? '早い・左へ' : '遅い・右へ'}`;
    if (st.pure) say('芯', p > 1.001 ? '振り切った' : ''); else if (st.power < 0.6) say('ダフリ', side); else say(st.k < 0.45 ? 'まずまず' : 'ミスショット', side);
  }
  function settled() {
    if (range) return rangeSettled();
    const s = shot, d0 = Math.hypot(prev.x - hole.pin.x, prev.z - hole.pin.z), c = club, mv = Math.hypot(s.x - prev.x, s.z - prev.z); mode = 'settle'; View.clearTrail(); View.setMark(null); run.stats.shots = (run.stats.shots || 0) + 1;
    holeLog.shots.push({ club: c.name, from: LIE[s.surf0].name, d: c.putt ? null : shotData(s), total: c.putt ? mv.toFixed(1) + 'm' : m2y(mv) + 'Y', end: { holed: 'カップイン', water: '池', ob: 'OB' }[s.state] || (LIE[surfAt(s)] || {}).name || '' });
    const later = (sec, fn) => { wait = sec; after = fn; };
    if (s.state === 'holed') {
      sfx.cup(); View.showBall(false); if (c.putt) run.stats.putt = Math.max(run.stats.putt, d0); if (!c.putt) say('カップイン', '', true);
      return later(c.putt ? 0.7 : 1.3, holeOut);
    }
    if (s.state === 'water') { sfx.land('water'); strokes++; say('池ポチャ', '一打足して、水の手前から'); pos = dropPoint(s, prev); View.showBall(false); return later(1.7, next); }
    if (s.state === 'ob') { strokes++; say('OB', '一打足して、打ち直し'); pos = prev; return later(1.7, next); }
    pos = { x: s.x, z: s.z }; const d = pinDist(), sf = surf(), len = Math.hypot(pos.x - prev.x, pos.z - prev.z);
    if (c.id === '1W' && (sf === 'fairway' || sf === 'green' || sf === 'fringe')) run.stats.drive = Math.max(run.stats.drive, m2y(len));
    if (d < 0.5) { strokes++; say('タップイン', `残り${Math.round(d * 100)}cm`); return later(1.1, () => { pos = { ...hole.pin }; holeOut(); }); }
    if (!c.putt) say(sf === 'green' ? (d < 2.5 ? 'ベタピン' : 'ナイスオン') : LIE[sf] ? LIE[sf].name : '', sf === 'green' ? `ピンまで ${d.toFixed(1)}m` : `${m2y(len)}Y　残り ${m2y(d)}Y`, sf === 'green' && d < 2.5);
    else say(`残り ${d.toFixed(1)}m`, s.lip ? 'カップに蹴られた' : '');
    later(c.putt ? 1 : 2.4, next);
  }
  function rangeSettled() { // 練習場では記録だけして、次の球を置く
    const s = shot, mv = Math.hypot(s.x - prev.x, s.z - prev.z), d = Math.hypot(s.x - hole.pin.x, s.z - hole.pin.z); range.balls++; (range.log = range.log || []).push({ club: club.name, d: shotData(s), total: m2y(mv) }); mode = 'settle'; View.clearTrail();
    if (s.state === 'holed') { sfx.cup(); say('カップイン', '', true); } else say(`${m2y(mv)}Y`, d < 12 ? `ピンまで ${d.toFixed(1)}m` : '');
    pos = { x: 0, z: 0 }; strokes = 0; wait = 2.4; after = next;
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
    const d = strokes - hole.par, name = strokes >= hole.par + 5 ? 'ギブアップ' : holeName(strokes, hole.par), i = run.scores.length;
    run.scores.push(strokes); if (strokes === 1) run.stats.ace++; if (d < 0) run.stats.birdie++;
    (d < 0 ? sfx.great : d === 0 ? sfx.good : sfx.bad)(); save(); strokes = 0; drawBoard(); View.hideGolfer(); View.camGreen(true); mode = 'card'; ['info', 'scope', 'clubs', 'tip', 'data'].forEach(k => show(k, false));
    const tot = sum(run.scores) - sum(node.pars.slice(0, i + 1)), left = 4 - i;
    const need = left ? forkHint(tot, left) : '';
    card(`<p class="sub" style="margin:0">${i + 1}番　パー${hole.par}</p><h2 class="big ${d < 0 ? 'under' : ''}">${name}</h2><p>合計 <b class="num" style="font-size:22px">${signed(tot)}</b>${need}</p><details><summary>このホールの弾道データ</summary><div class="scroll"><table><thead><tr><th>クラブ</th><th>結果</th><th>距離</th>${COLS.map(([n, u]) => `<th>${n}<small>${u}</small></th>`).join('')}</tr></thead><tbody>${holeLog.shots.map((h, k) => `<tr><td>${k + 1}. ${h.club}</td><td>${h.end}</td><td class="num">${h.total}</td>${h.d ? h.d.map(v => `<td class="num">${v}</td>`).join('') : '<td></td>'.repeat(6)}</tr>`).join('')}</tbody></table></div></details><div class="row"><button class="go" id="ok">${left ? '次のホールへ' : '結果を見る'}</button></div>`);
    $('ok').onclick = () => { sfx.tick(); left ? startHole() : roundEnd(); };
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
    show('title', false); mode = 'card';
    card(`<h2>これまでの人生</h2><p>${store.lives.length ? `${store.lives.length}回の人生で、結末は ${got} / ${all.length}。いちばん稼いだ人生は ${yen(best)}。` : `結末は全部で${all.length}。まだひとつも見つかっていません。`}</p><ul class="ends">${all.map(([k, n]) => `<li class="${store.seen[k] ? 'got' : ''}">${store.seen[k] ? n : '？'}</li>`).join('')}</ul>
      ${store.lives.length ? `<h3>記録</h3><ul class="life" style="margin-top:8px">${store.lives.map((l, i) => `<li style="grid-template-columns:minmax(0,1fr) auto auto"><span><b>${l.end}</b><br><span class="sub">${l.at}　${yen(l.prize)}　合計${signed(l.total)}</span></span><button data-i="${i}" style="min-height:44px">見る</button></li>`).join('')}</ul>` : ''}<p class="sub">記録はこのブラウザの中にだけ残ります。</p><div class="row"><button class="go" id="ok">もどる</button></div>`, true);
    $('ok').onclick = title; document.querySelectorAll('[data-i]').forEach(b => { b.onclick = () => lifeCard(store.lives[+b.dataset.i]); });
  }
  function menuCard() {
    if (mode !== 'aim' || hold) return; if (range) return rangeMenu(); mode = 'menu'; ['clubs', 'tip'].forEach(k => show(k, false));
    card(`<h2>${node.place}</h2><ul class="fork">${forkRows()}</ul><p class="sub">打ち終えたホールまで保存されています。</p>${lagRow()}<div class="row"><button class="go" id="ok">つづける</button><button id="mute">${store.mute ? '音を出す' : '音を消す'}</button><button id="quit">タイトルへ</button></div>`);
    lagBind(); $('ok').onclick = () => { closeCard(); mode = 'aim'; show('clubs', true); tip(); }; $('quit').onclick = title;
    $('mute').onclick = () => { store.mute = !store.mute; save(); $('mute').textContent = store.mute ? '音を出す' : '音を消す'; };
  }
  function card(html, full) { const c = $('card'); c.innerHTML = html; c.className = full ? 'full' : ''; c.hidden = false; c.scrollTop = 0; }
  function closeCard() { show('card', false); }
  let orbit = false, range = null;
  function startRange() { // 続きの人生があれば、その年齢と能力のまま打つ
    const r = store.run, n = r ? NODES[r.node] : NODES.lesson; range = { balls: 0 };
    run = { skills: r ? { ...r.skills } : { core: 1, power: 1, read: 2 }, stats: { pure: 0, drive: 0, putt: 0, ace: 0, birdie: 0 }, scores: [] };
    node = { ...n, pars: [3] }; rangeField(); club = null; next();
  }
  function rangeField() {
    orbit = false; closeCard(); show('title', false); hole = makeHole({ seed: Math.floor(Math.random() * 1e9), par: 3, diff: 1, site: 'range', temp: TEMPS[node.s] });
    View.load(hole, node.s); View.dress(node.id, node.s); View.showFlag(true); View.snap(); pos = { x: 0, z: 0 }; strokes = 0; holeLog = { pure: 0, shots: [] }; show('top', true);
  }
  function rangeMenu() {
    mode = 'menu'; ['clubs', 'tip'].forEach(k => show(k, false)); const by = {}; range.log = range.log || []; range.log.forEach(h => { (by[h.club] = by[h.club] || []).push(h); });
    const avg = (l, i) => Math.round(sum(l.map(h => +h.d[i])) / l.length), rows = Object.entries(by).map(([c, l]) => `<tr><td>${c}</td><td class="num">${l.length}</td><td class="num">${avg(l, 4)}</td><td class="num">${Math.round(sum(l.map(h => parseInt(h.total))) / l.length)}</td><td class="num">${(sum(l.map(h => +h.d[0])) / l.length).toFixed(1)}</td><td class="num">${avg(l, 2)}</td></tr>`).join('');
    card(`<h2>練習場</h2><p>${node.age}歳のあなた。芯 ${run.skills.core}・飛距離 ${run.skills.power}・読み ${run.skills.read}</p>${rows ? `<div class="scroll" style="margin-top:12px"><table><thead><tr><th>クラブの平均</th><th>球数</th><th>キャリー<small>Y</small></th><th>トータル<small>Y</small></th><th>初速<small>m/s</small></th><th>スピン<small>rpm</small></th></tr></thead><tbody>${rows}</tbody></table></div>` : ''}${lagRow()}<div class="row"><button class="go" id="ok">つづける</button><button id="wind">風を変える</button><button id="quit">タイトルへ</button></div>`);
    lagBind(); $('ok').onclick = () => { closeCard(); mode = 'aim'; show('clubs', true); tip(); }; $('wind').onclick = () => { rangeField(); ready(); }; $('quit').onclick = title;
  }
  const lagRow = () => `<label class="lag" for="lag"><span>タイミングの補正 <b class="num" id="lagv">${lag()}</b> ミリ秒</span><input type="range" id="lag" min="0" max="150" step="5" value="${lag()}"><small>ぴったり離しても「遅い」と出るときは、大きくする。</small></label>`;
  const lagBind = () => { $('lag').oninput = e => { store.lag = +e.target.value; $('lagv').textContent = store.lag; save(); }; };
  function title() {
    range = null; mode = 'title'; closeCard(); ['top', 'info', 'scope', 'clubs', 'tip', 'data'].forEach(k => show(k, false)); show('title', true); orbit = true; shot = null; hold = null; View.setMark(null); View.flow(0, false); $('say').className = '';
    const r = store.run, n = r ? NODES[r.node] : NODES.start; show('cont', !!r); if (r) $('cont').textContent = `つづきから　${n.age}歳・${Math.min(5, r.scores.length + 1)}番`;
    $('new').textContent = r ? '十歳からやり直す' : 'はじめる'; $('new').className = r ? '' : 'go'; delete $('new').dataset.sure;
    hole = stageHole(r ? r.seed : 20260405, n.id, 0); View.load(hole, n.s); View.dress(n.id, n.s); View.setBall(0, hole.height(0, 0), 0); View.showBall(true); View.showFlag(true); View.address(0, 0, 0, CLUBS[3]); View.pose(0); View.plantTufts(0, 0); View.camOrbit(clock, 0, 0, 0); View.snap();
  }

  // ---- 入力 ----
  const gl = $('gl');
  gl.addEventListener('pointerdown', e => {
    wake(); if (mode === 'intro') { intro = 0.01; return; } if (mode === 'fly' || mode === 'settle') { fast = 4; if (mode === 'settle') wait = Math.min(wait, 0.15); return; }
    if (mode !== 'aim' || hold || !e.isPrimary) return; gl.setPointerCapture(e.pointerId); hold = { id: e.pointerId, x: e.clientX, y: e.clientY, aim, p: 0, ring: 0 };
  });
  gl.addEventListener('pointermove', e => {
    if (!hold || e.pointerId !== hold.id) return; const dx = e.clientX - hold.x, dy = e.clientY - hold.y;
    hold.p = clamp((dy - 14) / Math.min(300, H * 0.34), 0, 1.1); aim = hold.aim + (Math.abs(dx) < 4 ? 0 : dx - Math.sign(dx) * 4) / Math.min(W, 520) * (club.putt ? 0.42 : 0.75); drawWind();
  });
  const up = e => { if (!hold || e.pointerId !== hold.id) return; if (e.type === 'pointerup' && hold.p > 0.05 && hold.ring > 0.12) release(); else { View.pose(0, club.putt); View.setMark(null); } hold = null; };
  gl.addEventListener('pointerup', up); gl.addEventListener('pointercancel', up);
  $('prev').onclick = () => setClub(-1); $('next').onclick = () => setClub(1); $('menu').onclick = menuCard;
  $('new').onclick = () => { wake(); if (store.run && !$('new').dataset.sure) { $('new').dataset.sure = 1; $('new').textContent = 'いまの人生を消して始める'; return; } newRun(); }; $('cont').onclick = () => { wake(); orbit = false; resume(); }; $('book').onclick = bookCard; $('range').onclick = () => { wake(); startRange(); };
  addEventListener('keydown', e => {
    if (mode !== 'aim' || hold) return; if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { aim += (e.key === 'ArrowLeft' ? -1 : 1) * (club.putt ? 0.006 : 0.015); drawWind(); } else if (e.key === 'ArrowUp') setClub(-1); else if (e.key === 'ArrowDown') setClub(1); else return; e.preventDefault();
  });

  // ---- 手元の表示（輪とパワー） ----
  function drawHud() {
    g2.setTransform(hud.width / W, 0, 0, hud.width / W, 0, 0); g2.clearRect(0, 0, W, H); if (mode !== 'aim' && mode !== 'swing') return;
    const b = View.project(pos.x, hole.height(pos.x, pos.z) + 0.05, pos.z), r0 = 9;
    if (hold && hold.p > 0.05) {
      const ph = (hold.ring % T_RING) / T_RING, R = 96, r = ph < SWEET ? r0 + (R - r0) * (1 - ph / SWEET) : r0 * (1 - (ph - SWEET) / (1 - SWEET) * 0.9), near = Math.abs(ph - SWEET) * T_RING < 0.034 + 0.008 * run.skills.core;
      g2.lineWidth = 7; g2.strokeStyle = 'rgba(12,50,34,.35)'; g2.beginPath(); g2.arc(b.x, b.y, r, 0, 7); g2.stroke();
      g2.lineWidth = 4; g2.strokeStyle = near ? '#ffc928' : '#fff'; g2.beginPath(); g2.arc(b.x, b.y, r, 0, 7); g2.stroke();
      g2.lineWidth = 2; g2.strokeStyle = 'rgba(255,255,255,.75)'; g2.setLineDash([3, 4]); g2.beginPath(); g2.arc(b.x, b.y, r0 + 3, 0, 7); g2.stroke(); g2.setLineDash([]);
      // パワー
      const o = shotOpt(1), full = club.putt ? o.range : club.carry * mult() * o.lieMul, h = Math.min(230, H * 0.3), x = W > 700 ? W / 2 + 190 : W - 34, y = Math.min(H - 100, b.y + 50), d = pinDist(), need = d / full, k = v => y - h * v / 1.1;
      g2.fillStyle = '#0e4b34'; rr(x - 13, y - h - 4, 26, h + 8, 6); g2.fillStyle = '#fbfaf2'; rr(x - 9, y - h, 18, h, 3); g2.fillStyle = '#f3c2b8'; g2.fillRect(x - 9, k(1.1), 18, k(1) - k(1.1));
      g2.fillStyle = hold.p > 1 ? '#d6301e' : '#2f9e5b'; g2.fillRect(x - 9, k(hold.p), 18, y - k(hold.p));
      g2.font = '700 14px "Zen Kaku Gothic New",sans-serif'; g2.textAlign = 'right'; g2.textBaseline = 'middle';
      if (need <= 1.1) { g2.fillStyle = '#d6301e'; g2.fillRect(x - 17, k(need) - 1.5, 30, 3); halo('ピン', x - 20, k(need), '#fff'); }
      g2.font = '700 27px "Barlow Condensed",sans-serif'; halo(club.putt ? `${(full * hold.p).toFixed(1)}m` : `${m2y(full * hold.p)}Y`, x + 13, y - h - 22, '#fff');
    }
    if (mode === 'aim' && club.putt) drawRead(); else if (mode === 'aim' && guide) {
      const P = q => View.project(q.x, hole.height(q.x, q.z) + 0.05, q.z), a = P(guide), c = P(guide.rest); // 着地点から止まる目安まで
      if (a.front && c.front && Math.hypot(guide.x - guide.rest.x, guide.z - guide.rest.z) > 1) { g2.lineWidth = 2.5; g2.strokeStyle = '#fff'; g2.setLineDash([3, 4]); g2.beginPath(); g2.moveTo(a.x, a.y); g2.lineTo(c.x, c.y); g2.stroke(); g2.setLineDash([]); g2.fillStyle = '#d6301e'; g2.beginPath(); g2.arc(c.x, c.y, 4, 0, 7); g2.fill(); }
    }
  }
  function rr(x, y, w, h, r) { g2.beginPath(); g2.roundRect(x, y, w, h, r); g2.fill(); }
  function halo(t, x, y, c) { g2.lineWidth = 4; g2.lineJoin = 'round'; g2.strokeStyle = 'rgba(12,50,34,.75)'; g2.strokeText(t, x, y); g2.fillStyle = c; g2.fillText(t, x, y); }
  function drawRead() { // 狙いの線。読みの段階が上がると曲がりが見える
    const lv = run.skills.read, part = [0, 0, 0.3, 0.55, 0.78, 1][lv], d = pinDist(), p = hold && hold.p > 0.05 ? hold.p : Math.min(1, (d + 0.3) / puttRange(d)), key = aim.toFixed(4) + p.toFixed(3) + pos.x;
    if (key !== readKey) {
      readKey = key; readPath = []; const s = new Shot(hole, pos, shotOpt(p)); let i = 0; while (!s.done && i < 2400) { if (i++ % 6 === 0) readPath.push([s.x, s.z]); s.step(1 / 90); }
    }
    const line = (pts, style, w, dash) => { g2.beginPath(); let on = false; for (const [x, z] of pts) { const q = View.project(x, hole.height(x, z) + 0.03, z); if (!q.front) continue; on ? g2.lineTo(q.x, q.y) : g2.moveTo(q.x, q.y); on = true; } g2.lineWidth = w; g2.strokeStyle = style; g2.setLineDash(dash); g2.stroke(); g2.setLineDash([]); };
    const dist = puttRange(d) * p, str = Array.from({ length: 14 }, (_, i) => [pos.x + Math.sin(aim) * dist * i / 13, pos.z - Math.cos(aim) * dist * i / 13]);
    line(str, 'rgba(255,255,255,.8)', 2.5, [7, 7]); if (part) line(readPath.slice(0, Math.max(2, Math.round(readPath.length * part))), '#ffc928', 4, []);
  }

  // ---- 毎フレーム ----
  function frame(dt, blind) {
    clock += dt;
    if (mode === 'intro') { intro -= dt; if (intro <= 0) { ready(); } }
    if (mode === 'aim') {
      const pull = hold ? hold.p : 0; if (hold && hold.p > 0.05) hold.ring += dt; else if (hold) hold.ring = 0;
      View.address(pos.x, pos.z, aim, club); View.pose(-pull, club.putt); View.camAim(pos.x, pos.z, aim, club.putt, pull);
      if (club.putt) { View.flow(dt, true); View.setMark(hold && pull > 0.05 ? { x: pos.x + Math.sin(aim) * puttRange(pinDist()) * pull, z: pos.z - Math.cos(aim) * puttRange(pinDist()) * pull, s: 0.13 } : null); }
      else { View.flow(dt, false); const p = pull > 0.05 ? pull : Math.min(1, pinDist() / (club.carry * mult() * lieOf(surf(), club).mul)); const key = p.toFixed(3) + aim.toFixed(4) + club.id + pos.x; if (key !== guideKey) { guideKey = key; guide = predict(hole, pos, shotOpt(p)); } View.setMark(guide); }
    }
    if (swing) {
      swing.t += dt; const down = club.putt ? 0.24 : 0.17, q = swing.t / down;
      if (q < 1) View.pose(swing.from * (1 - q * q), club.putt, true); else { if (!swing.launched) launch(); const f = Math.min(1, (swing.t - down) / 0.5), top = club.putt ? swing.p : Math.min(1, 0.35 + swing.p * 0.65); View.pose(top * (1 - (1 - f) * (1 - f)), club.putt); }
    }
    if (mode === 'fly') {
      let left = dt * fast * (shot.club.putt || shot.state !== 'air' ? 1 : 1.25); const air = shot.state === 'air', b0 = shot.bounces, tr = shot.treeHit;
      while (left > 0 && !shot.done) { shot.step(Math.min(1 / 120, left)); left -= 1 / 120; }
      if (shot.bounces > b0 && b0 < 3) sfx.land(shot.land.s); if (shot.treeHit && !tr) sfx.tree();
      View.setBall(shot.x, shot.y, shot.z); if (!shot.club.putt && !shot.land0) { drawData(shot); shot.land0 = shot.land; } if (air) View.pushTrail();
      if (shot.speed > 1) { const s = shot.speed, k = 1 - Math.exp(-3 * dt); settleDir.x = lerp(settleDir.x, shot.vx / s, k); settleDir.z = lerp(settleDir.z, shot.vz / s, k); }
      if (shot.club.putt) { if (pinDist() > 5) View.camFly(shot, settleDir, true); else View.camWatch({ x: lerp(shot.x, hole.pin.x, 0.5), y: shot.y + 0.1, z: lerp(shot.z, hole.pin.z, 0.5) }); }
      else if (shot.t > 0.75 || pinDist() < 35) { View.camFly(shot, settleDir, !air); } else View.camWatch(shot);
      if (shot.done) settled();
    }
    if (mode === 'settle') { wait -= dt; if (wait <= 0) { const f = after; after = null; f && f(); } }
    if (orbit && (mode === 'title' || mode === 'card')) View.camOrbit(clock, 0, 0, 0, mode === 'card');
    if (blind) return; // 検証用：描画を省いて時間だけ進める
    let box = null; if (!$('scope').hidden) { const r = $('scope').firstElementChild.getBoundingClientRect(); box = { x: r.left + 4, y: r.top + 4, w: r.width - 8, h: r.height - 8 }; }
    View.render(dt, clock, box); drawHud();
  }
  function resize() { W = innerWidth; H = innerHeight; const d = Math.min(devicePixelRatio || 1, 2); hud.width = W * d; hud.height = H * d; View.resize(); }

  try {
    if (!window.THREE) throw new Error('three');
    const shown = () => { gl.style.opacity = 1; }; View.init(gl, shown); setTimeout(shown, 9000); resize(); addEventListener('resize', resize); title();
    let last = performance.now(); const loop = t => { const dt = Math.min(0.05, Math.max(0.001, (t - last) / 1000)); View.pace(t - last); last = t; frame(dt); requestAnimationFrame(loop); }; requestAnimationFrame(loop);
  } catch (err) {
    console.error(err); show('title', false); show('fail', true); $('fail').textContent = err.message === 'three' ? '3Dの部品を読み込めませんでした。通信を確かめて、開き直してください。' : 'この端末では3D表示（WebGL）が使えないため、遊べません。';
  }
  // 動作確認用の窓口
  window.__golf = { get state() { return { mode, strokes, pos, aim, club: club && club.id, node: node && node.id, run, ring: hold ? hold.ring : 0, pull: hold ? hold.p : 0 }; }, get hole() { return hole; }, get shot() { return shot; }, T_RING, SWEET, frame, mult, pinDist, store, get rangeLog() { return range && range.log; }, roundEnd: s => { run.scores = s; roundEnd(); }, jump: (id, sk) => { newRun(); run.node = id; node = NODES[id]; Object.assign(run.skills, sk || {}); stageCard(); } };
}
