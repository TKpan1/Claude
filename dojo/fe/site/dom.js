// 画面づくりで共通に使う小さな道具
export const $ = (selector, el = document) => el.querySelector(selector);
export const main = $('#main');
export const DAY = 864e5;
export const pad = n => String(n).padStart(2, '0');
export const dayKey = (t = Date.now()) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
export const shuffle = list => {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

// 入力が止まってから保存する。画面を離れるときは、待たずに保存する
let pending = null;
export const flush = () => {
  const f = pending;
  pending = null;
  f?.();
};
export const soon = f => {
  let t;
  return () => {
    clearTimeout(t);
    pending = f;
    t = setTimeout(() => {
      if (pending === f) flush();
    }, 600);
  };
};
addEventListener('pagehide', flush);
