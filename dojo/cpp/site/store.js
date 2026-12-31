// 読んだ章の印と、課題の下書きを残す。使えるときは claude.ai の自分専用の場所に、いつもこの端末にも残す。
const Store = (() => {
  const KEY = 'cpp-dojo-1', WAIT = 700;
  let docs = {}, dirty = {}, uid = null, col = null, state = 'local', lsOk = true;
  const timers = {}, busy = {}, subs = new Set();
  const emit = key => subs.forEach(f => f(key));
  const read = k => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } };
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify({ uid, docs, dirty })); lsOk = true; } catch { lsOk = false; } };
  const old = read(KEY);
  if (old && old.docs) { docs = old.docs; dirty = old.dirty || {}; uid = old.uid || null; }

  async function push(key) {
    if (!col || !dirty[key]) return;
    if (busy[key]) { busy[key] = 2; return; }
    busy[key] = 1;
    const sent = docs[key];
    try {
      await col.doc(key).set({ ...sent });
      if (docs[key].at === sent.at) { delete dirty[key]; keep(); }
      state = 'cloud';
    } catch { state = 'fail'; }
    const again = busy[key] === 2; delete busy[key]; emit(key);
    if (again) push(key);
  }
  function set(key, value) {
    docs[key] = { ...value, at: Math.max(Date.now(), (docs[key]?.at || 0) + 1) };
    dirty[key] = 1; keep(); emit(key);
    clearTimeout(timers[key]); timers[key] = setTimeout(() => push(key), WAIT);
  }
  // 別の端末で書いた方が新しければ取り込み、この端末の方が新しければ送る
  function merge(id, d) {
    if (!d || typeof d.at !== 'number') return;
    const mine = docs[id];
    if (mine && mine.at >= d.at) return;
    docs[id] = { ...d }; delete dirty[id]; keep(); emit(id);
  }
  async function connect() {
    if (!self.claude?.use) return;
    try {
      const [db, user] = await Promise.all([claude.use('db'), claude.use('user')]);
      const id = db && user ? await user.id() : null;
      if (!id) return;
      if (uid && uid !== id) {   // 別の人の記録とは混ぜない
        try { localStorage.setItem(KEY + ':' + uid, JSON.stringify({ uid, docs, dirty })); } catch {}
        const own = read(KEY + ':' + id); docs = own?.docs || {}; dirty = own?.dirty || {}; emit(null);
      }
      uid = id; keep(); col = db.collection('data/users/' + id);
      const timer = setTimeout(() => { if (state === 'local') { state = 'fail'; emit(null); } }, 10000);
      col.onSnapshot(snap => {
        clearTimeout(timer);
        snap.docs.forEach(d => merge(d.id, d.data()));
        if (!snap.metadata?.fromCache) { state = 'cloud'; Object.keys(dirty).forEach(push); emit(null); }
      }, () => { clearTimeout(timer); state = 'fail'; emit(null); });
    } catch { state = 'fail'; emit(null); }
  }
  const hot = self.claude?.hot;
  hot?.snapshot?.(() => ({ docs, dirty }));
  hot?.ready?.(d => { for (const k in d?.docs || {}) if (!docs[k] || docs[k].at < d.docs[k].at) { docs[k] = d.docs[k]; dirty[k] = 1; emit(k); } });
  addEventListener('pagehide', () => Object.keys(dirty).forEach(push));
  return {
    get: k => docs[k], set, connect, on: f => subs.add(f),
    note(key) {
      if (!docs[key]) return '';
      if (state === 'cloud' && !dirty[key]) return '保存しました';
      if (state === 'cloud') return '保存しています';
      return lsOk ? 'この端末に保存しました' : '保存できません。必要な内容はコピーして残してください';
    }
  };
})();
