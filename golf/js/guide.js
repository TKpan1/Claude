// はじめての人向けの説明。距離・弾道・芝ごとの割合は physics.js の値からそのまま出す（文章と実際の動きをずらさない）
const LIE_TIPS = { // その場所にはじめて来たときだけ出す
  rough: 'ラフは芝が長く、少し飛ばない。\nクラブの距離は、その分を引いて出してある。',
  deep: '深いラフでは、大きく飛ばなくなる。\n届かないときは、フェアウェイへ戻すのが安全。',
  bunker: '砂の上。サンドかアプローチなら、\n飛ぶ距離があまり落ちない。',
  fringe: 'グリーンのふち。\nピンが近ければ、パターで転がすのがやさしい。',
};
const guideHtml = (tab, { mult, name }) => {
  const Y = m => Math.round(m * YD), by = id => CLUBS.find(c => c.id === id), dist = c => Y(c.carry * mult), pc = v => Math.round((1 - v) * 100);
  const ids = l => l.map(by).map(c => `<span>${c.name.replace('ユーティリティ', 'UT')}<b class="num">${dist(c)}</b></span>`).join('');
  const step = Math.round((dist(by('5I')) - dist(by('9I'))) / 4);
  const arcs = () => { // 横から見た弾道。縦横は同じ縮尺
    const list = [['SW', 'サンド'], ['9I', '9番'], ['7I', '7番'], ['5I', '5番'], ['1W', 'ドライバー']], far = by('1W').carry * mult, W = 330, s = 296 / far; let top = 0;
    const paths = list.map(([id, n]) => {
      const c = by(id), k = speedFor(c, c.carry * mult), a = launchUp(c, k) * Math.PI / 180, v = c.v * k, o = { vx: 0, vy: v * Math.sin(a), vz: -v * Math.cos(a), w: rpmToW(launchSpin(c, k)), axis: 0 }, p = [[0, 0]]; let x = 0, y = 0;
      for (let t = 0; t < 12; t += 1 / 60) { aero(o, airDensity(20), 0, 0, 1 / 60); x -= o.vz / 60; y += o.vy / 60; if (y < 0) break; top = Math.max(top, y); if (Math.round(t * 60) % 6 === 0) p.push([x, y]); } p.push([x, 0]); return { n, x, p, y: dist(c), id };
    });
    const g = top * s + 14, P = q => `${(8 + q[0] * s).toFixed(1)} ${(g - q[1] * s).toFixed(1)}`;
    return `<svg class="arcs" viewBox="0 0 ${W} ${(g + 46).toFixed(0)}" role="img" aria-label="クラブごとの弾道"><rect x="0" y="${g}" width="${W}" height="5" rx="2" fill="#7f9c58"/>${paths.map(q => `<path d="M${q.p.map(P).join('L')}" fill="none" stroke="${q.id === '1W' ? '#cf3a26' : '#1b4a35'}" stroke-width="2" stroke-linejoin="round"/><circle cx="${8 + q.x * s}" cy="${g}" r="3.5" fill="${q.id === '1W' ? '#cf3a26' : '#1b4a35'}"/><text x="${Math.min(W - 2, 8 + q.x * s + (q.id === '1W' ? 26 : 0))}" y="${g + 22}" text-anchor="${q.id === '1W' ? 'end' : 'middle'}">${q.n}</text><text class="n" x="${Math.min(W - 2, 8 + q.x * s + (q.id === '1W' ? 26 : 0))}" y="${g + 41}" text-anchor="${q.id === '1W' ? 'end' : 'middle'}">${q.y}Y</text>`).join('')}</svg>`;
  };
  const move = (label, line, dot, extra = '') => `<figure><svg viewBox="0 0 96 112" aria-hidden="true"><path d="M48 18V100" stroke="#c3ccc2" stroke-width="2"/><circle cx="48" cy="18" r="9" fill="none" stroke="#17221c" stroke-width="2"/>${extra}<path d="${line}" fill="none" stroke="#1b4a35" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/><circle cx="${dot[0]}" cy="${dot[1]}" r="8" fill="#1b4a35"/></svg><figcaption>${label}</figcaption></figure>`;
  const row = (t, d) => `<dt>${t}</dt><dd>${d}</dd>`;
  return {
    hit: () => `<div class="moves">${move('下へ引く', 'M48 20V74M40 66l8 9 8-9', [48, 92])}${move('上へ振り抜く', 'M48 92V36M40 44l8-9 8 9', [48, 96])}${move('ずれると曲がる', 'M48 92L70 26', [48, 96], '<circle cx="71" cy="18" r="5" fill="#cf3a26"/>')}</div>
      <ol class="steps"><li><b>距離を見る。</b>左上の数字が、ピン（旗）までの距離。</li><li><b>クラブを選ぶ。</b>距離に合うクラブが、はじめから選ばれている。変えるときは下のクラブ名を押す。</li><li><b>向きを決める。</b>左右になぞる。地図を押して、狙う場所を選んでもよい。</li><li><b>引いて、振り抜く。</b>赤い「ピン」の印まで引き、そのまま上へ。白い輪へまっすぐ戻すと、芯に当たる。</li><li><b>グリーンではパター。</b>白い点が流れるほうへ曲がるので、反対側へ少しずらして狙う。</li></ol>
      <p class="note">はじめに選ばれるクラブは、坂の分を計算に入れてある。風は入っていないので、向かい風なら1つ長く、追い風なら1つ短くする。「ピン」の印は、平らな所で球がピンの真上に落ちる長さ。落ちてから転がる分だけ、少し手前で返す。のぼりは長めに、くだりは短めに引く。</p>`,
    club: () => `${arcs()}<p class="sub" style="margin-top:4px">${name}が、芯で打ったときに飛ぶ距離（Y）。</p>
      <ul class="kinds"><li><h3>ドライバー</h3><p>いちばん飛ぶ。使えるのは、最初の一打のティーだけ。落ちてからもよく転がる。ずれたときの曲がりも、いちばん大きい。</p><div>${ids(['1W'])}</div></li>
      <li><h3>ウッドとユーティリティ</h3><p>芝の上から遠くへ運ぶ。長いホールの二打目や、ドライバーでは池やバンカーに届いてしまうティーで使う。</p><div>${ids(['3W', '5W', '4U'])}</div></li>
      <li><h3>アイアン</h3><p>グリーンを狙うクラブ。番号が大きいほど飛ばないかわりに、高い角度で出て急に落ちるので、止まりやすい。番号が1つ変わると、約${step}Y変わる。</p><div>${ids(['5I', '6I', '7I', '8I', '9I'])}</div></li>
      <li><h3>ウェッジ</h3><p>グリーンの近くから、高く上げて止める。バンカーではサンドかアプローチを選ぶ。</p><div>${ids(['PW', 'AW', 'SW'])}</div></li>
      <li><h3>パター</h3><p>グリーンの上で転がす。すぐ外のカラーからも使える。</p></li></ul>`,
    place: () => `<dl class="terms">${row('ティー', '一打目を打つ場所。ドライバーを使えるのは、ここだけ。')}${row('フェアウェイ', '短く刈った芝。どのクラブも、そのままの距離で飛ぶ。')}${row('ラフ', `長い芝。飛ぶ距離が約${pc(LIE.rough.mul)}%落ちる。スピンも減り、落ちてから転がりやすい。`)}${row('深いラフ', `約${pc(LIE.deep.mul)}%落ち、ばらつきも大きい。短いクラブで、フェアウェイへ戻すのが安全。`)}${row('バンカー', `砂。サンドかアプローチなら約${pc(lieOf('bunker', by('SW')).mul)}%、ほかのクラブは約${pc(LIE.bunker.mul)}%落ちる。`)}${row('カラー', 'グリーンのふち。ピンが近ければ、パターで転がす。')}${row('グリーン', '旗のある、いちばん短い芝。パターだけを使う。')}${row('斜面', 'つま先上がりは左へ、つま先下がりは右へ出やすい。左上に出たら、反対側へ少しずらして狙う。')}</dl>`,
    word: () => `<dl class="terms">${row('パー', 'そのホールの基準の打数。パー4なら、4打で入れば基準どおり。')}${row('バーディー', '基準より1打少ない。2打少ないとイーグル。')}${row('ボギー', '基準より1打多い。')}${row('合計', '基準との差を足したもの。−は少なく、＋は多い。少ないほどよい。')}${row('ピン', '旗のこと。根元に穴（カップ）がある。')}${row('キャリー', '落ちるまでに飛んだ距離。このあと転がる分は入らない。')}${row('Y（ヤード）', '距離の単位。1Yは約0.91m。カップに近い所とグリーンの上では、m で出る。')}${row('芯', 'クラブの、いちばんよく飛ぶところ。')}${row('OB', 'コースの外。1打足して、同じ場所から打ち直す。')}${row('池', '1打足して、水の手前から打つ。')}${row('タップイン', '残り50cm未満は「OK」。1打足して、自動で押し込む。')}${row('ギブアップ', '基準より5打多くなったら、そのホールは終わり。')}</dl>`,
  }[tab]();
};
