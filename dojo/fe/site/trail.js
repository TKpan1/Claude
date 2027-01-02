// 「戻る」ボタン。アプリの中で開いた画面と読んでいた位置を覚え、1つ前へ戻す。
// 前の画面が無いとき（途中の画面を直接開いたときなど）は、最初の画面へ戻る
// 画面の中に戻る先（前の問題など）があるときは、Trail.set で名前と動作を渡す
export const Trail = (() => {
  const now = () => location.hash || '#home';
  const list = [{ h: now(), y: 0 }];
  const btn = document.getElementById('back');
  let fresh = false;
  let mark = 0;
  let timer = 0;
  let target = null;
  let step = null;
  const T = {
    can: () => true, // その画面を今も開けるか
    save: () => undefined, // 画面を離れるときに覚えておくもの（検索の言葉など）
    restore: () => {},
    // リンクを押した時点の位置を覚える。同じページの中のリンクでは、移ったあとだと位置が変わっている
    link() {
      fresh = true;
      mark = scrollY;
      clearTimeout(timer);
      timer = setTimeout(() => {
        fresh = false;
      }, 500);
    },
    set(label, fn) {
      step = label ? { label, fn } : null;
      draw();
    },
  };
  const before = () => {
    let i = list.length - 2;
    while (i >= 0 && (!T.can(list[i].h) || list[i].h === list.at(-1).h)) i--;
    return i;
  };
  const draw = () => {
    btn.lastElementChild.textContent = step ? step.label : '戻る';
    btn.disabled = !step && before() < 0 && now() === '#home';
  };
  const show = e =>
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        T.restore(e.x);
        scrollTo({ top: e.y, behavior: 'instant' });
        draw();
      }),
    );
  btn.onclick = () => {
    if (step) return step.fn();
    const i = before();
    target = i < 0 ? { h: '#home', y: 0 } : list[i];
    list.length = Math.max(i, 0);
    list.push(target);
    location.hash = target.h;
  };
  document.addEventListener(
    'click',
    e => {
      if (e.target.closest?.('a[href^="#"]')) T.link();
    },
    true,
  );
  addEventListener('hashchange', () => {
    step = null;
    if (target) {
      show(target);
      target = null;
    } else if (!fresh && list.at(-2)?.h === now()) {
      list.pop();
      show(list.at(-1));
    } else {
      Object.assign(list.at(-1), { y: fresh ? mark : scrollY, x: T.save() });
      list.push({ h: now(), y: 0 });
      requestAnimationFrame(draw);
    }
    fresh = false;
  });
  draw();
  return T;
})();
