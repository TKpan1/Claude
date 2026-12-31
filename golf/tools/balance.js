// 自動プレイで各舞台の難しさを測る:  node golf/tools/balance.js [回数] [はじめて|慣れた人|上手]
const fs = require('fs'), path = require('path'), vm = require('vm');
const dir = path.join(__dirname, '../js');
const src = ['course.js', 'physics.js', 'career.js'].map(f => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n');
const ctx = vm.createContext({ console, Math });
vm.runInContext(src + '\n;globalThis.API={makeHole,Shot,CLUBS,pickClub,autoAim,puttRange,lieOf,strike,predict,NODES,stageHole,powerMult,AGES,YD,tierOf};', ctx);
const A = ctx.API;
const gauss = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random());

// sigma: 振り抜く線のばらつき（画面では265倍したpx）, read: 風と傾斜をどれだけ読めるか(0-1), pw: 力加減の誤差
function playHole(h, bot, skills, stage, log) {
  const mult = A.powerMult(stage, skills.power);
  let pos = { x: 0, z: 0 }, n = 0;
  while (n < h.par + 5) {
    const d = Math.hypot(h.pin.x - pos.x, h.pin.z - pos.z), surf = h.surf(pos.x, pos.z), club = A.pickClub(h, pos, mult);
    if (club.putt && d < 0.5) return n + 1;
    const lie = A.lieOf(surf, club), range = club.putt ? A.puttRange(d) : 0;
    let aim = A.autoAim(h, pos, club, mult), p;
    const opt = { club, power: mult, lieMul: club.putt ? 1 : lie.mul, range };
    if (club.putt) {
      p = Math.min(1.1, (d + 0.45) / range);
      // 一度転がして曲がりを見積もり、読みの割合だけ補正
      const t = new A.Shot(h, pos, { ...opt, aim, p }); t.run(1 / 60);
      const side = Math.cos(aim) * (t.x - h.pin.x) + Math.sin(aim) * (t.z - h.pin.z), fwd = Math.sin(aim) * (t.x - pos.x) - Math.cos(aim) * (t.z - pos.z);
      if (t.state !== 'holed') { aim -= Math.atan2(side, d) * bot.read; p *= 1 + ((d + 0.45) / Math.max(1, fwd) - 1) * bot.read; }
    } else {
      // 風と足場を見込んで一度試し打ちし、読みの割合だけ直す
      const reach = club.carry * mult * lie.mul, roll = club.loft > 48 ? 0.98 : club.loft > 30 ? 0.94 : 0.9;
      p = Math.min(1, Math.max(0.1, d * roll / reach));
      for (let i = 0; i < 2; i++) {
        const t = new A.Shot(h, pos, { ...opt, aim, p, lieSpin: lie.spin }).run(1 / 50, 25), fx = Math.sin(aim), fz = -Math.cos(aim), lx = t.x - pos.x, lz = t.z - pos.z, side = lx * -fz + lz * fx, fwd = lx * fx + lz * fz;
        if (t.state !== 'water' && fwd > 2) { if (d < reach) p = Math.min(1.05, p * (1 + (d / fwd - 1) * (bot.read * 0.5 + 0.45))); aim -= Math.atan2(side, fwd) * bot.read * (i ? 0.5 : 1); }
      }
    }
    p *= 1 + gauss() * bot.pw;
    const st = A.strike(gauss() * bot.sigma, skills.core, p);
    const s = new A.Shot(h, pos, { ...opt, aim: aim + gauss() * (club.putt ? 0.008 : 0.012), p, power: (club.putt ? 1 - 0.3 * st.k : mult * st.power), face: st.face, lieSpin: lie.spin, lieMul: opt.lieMul * (1 + (Math.random() - 0.5) * 2 * (lie.vary || 0)) });
    s.run(1 / 60); n++;
    if (log) log(club, s, d);
    if (s.state === 'holed') return n;
    if (s.state === 'water' || s.state === 'ob') { n++; if (s.state === 'water') pos = dropPos(h, s, pos); } else pos = { x: s.x, z: s.z };
  }
  return h.par + 5;
}
function dropPos(h, s, from) {
  let { x, z } = s; const L = Math.hypot(from.x - x, from.z - z) || 1;
  for (let i = 0; i < 90; i++) { x += (from.x - x) / L * 2; z += (from.z - z) / L * 2; if (h.surf(x, z) !== 'water' && h.surf(x, z) !== 'ob') return { x, z }; if (Math.hypot(from.x - x, from.z - z) < 3) break; }
  return { ...from };
}
module.exports = { A, playHole, gauss };
if (require.main === module) {
  const N = +process.argv[2] || 120;
  const bots = { はじめて: { sigma: 0.11, read: 0.25, pw: 0.09 }, 慣れた人: { sigma: 0.065, read: 0.55, pw: 0.05 }, 上手: { sigma: 0.04, read: 0.8, pw: 0.03 } };
  for (const [name, bot] of Object.entries(bots)) {
    if (process.argv[3] && process.argv[3] !== name) continue;
    console.log('\n' + name);
    for (const id in A.NODES) {
      const node = A.NODES[id], sk = { core: Math.floor((node.s + 1) / 3), power: Math.floor(node.s / 3), read: Math.floor((node.s + 2) / 3) };
      const tiers = [0, 0, 0], all = []; let sum = 0;
      for (let k = 0; k < N; k++) {
        let d = 0; const seed = Math.floor(Math.random() * 1e9);
        node.pars.forEach((p, i) => { d += playHole(A.stageHole(seed, id, i), bot, sk, node.s) - p; });
        sum += d; all.push(d); tiers[A.tierOf(node, d)]++;
      }
      console.log(id.padEnd(8), '平均', (sum / N).toFixed(1).padStart(5), ' 上/中/下', tiers.map(t => (t / N * 100).toFixed(0).padStart(3) + '%').join(' '), '  3割/8割点', all.sort((a, b) => a - b)[Math.floor(N * 0.3)], all[Math.floor(N * 0.8)]);
    }
  }
}
