// 画面の明るさの切り替え。head で読み込み、画面が出る前に決める。
// 選んでいなければ、表示している側の指定（data-theme）か端末の設定に合わせる。
// 選んだ明るさは、この端末に残して data-look に入れる。いま暗いかどうかは data-dark で分かる
const Look = (() => {
  const root = document.documentElement,
    key = document.currentScript.dataset.key,
    mq = matchMedia('(prefers-color-scheme:dark)');
  const own = v => (v === 'dark' || v === 'light' ? v : '');
  const around = () => own(root.dataset.theme) || (mq.matches ? 'dark' : 'light');
  const now = () => own(root.dataset.look) || around();
  let btn = null;
  function draw() {
    const dark = now() === 'dark';
    root.toggleAttribute('data-dark', dark);
    if (btn) {
      const t = dark ? '明るい画面にする' : '暗い画面にする';
      btn.setAttribute('aria-label', t);
      btn.title = t;
    }
  }
  function set(v) {
    v = own(v);
    if (v) root.dataset.look = v;
    else delete root.dataset.look;
    try {
      v ? localStorage.setItem(key, v) : localStorage.removeItem(key);
    } catch {
      /* 保存できない設定でも切り替えはできる */
    }
    draw();
  }
  try {
    const v = own(localStorage.getItem(key));
    if (v) root.dataset.look = v;
  } catch {}
  draw();
  mq.addEventListener('change', draw);
  new MutationObserver(draw).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
  document.addEventListener('DOMContentLoaded', () => {
    btn = document.getElementById('look');
    draw();
    // 押した結果が端末と同じ明るさなら、選んだ印を消して、また端末に合わせる
    btn.onclick = () => {
      const v = now() === 'dark' ? 'light' : 'dark';
      set(v === around() ? '' : v);
    };
  });
  return { set, get: () => own(root.dataset.look) };
})();
