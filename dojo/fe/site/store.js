// 学習の記録。1つの項目を1つの文書として data/users/<id> に保存する。db が使えないときは、この端末に保存する
export class Store {
  data = {};
  mode = 'wait';
  waiting = new Set();
  queued = new Set();
  chain = {};
  busy = {};
  gone = new Set();
  constructor(prefix) {
    this.prefix = prefix;
  }
  // onChange は記録が届いたとき、onStatus は保存の様子を伝える文が変わったときに呼ぶ
  start(onChange, onStatus) {
    Object.assign(this, { onChange, onStatus });
    this.connect();
  }
  get(id) {
    return this.data[id];
  }
  ids(head) {
    return Object.keys(this.data).filter(k => k.startsWith(head));
  }
  put(id, v) {
    if (v == null) {
      delete this.data[id];
      this.gone.add(id);
    } else {
      this.data[id] = v;
      this.gone.delete(id);
    }
    this.write(id);
  }
  write(id) {
    if (this.mode === 'wait') {
      this.waiting.add(id);
      return;
    }
    const v = this.data[id];
    if (this.mode === 'local') {
      try {
        v ? localStorage.setItem(this.prefix + id, JSON.stringify(v)) : localStorage.removeItem(this.prefix + id);
      } catch {
        this.onStatus('この端末に保存できませんでした');
      }
      return;
    }
    if (this.queued.has(id)) return;
    this.queued.add(id);
    this.busy[id] = (this.busy[id] || 0) + 1;
    this.chain[id] = (this.chain[id] || Promise.resolve())
      .then(() => {
        this.queued.delete(id);
        const now = this.data[id];
        return now ? this.col.doc(id).set(JSON.parse(JSON.stringify(now))) : this.col.doc(id).delete();
      })
      .then(
        () => this.onStatus('保存しました'),
        () => this.onStatus('保存できませんでした。通信を確認してください'),
      )
      .finally(() =>
        setTimeout(() => {
          if (!--this.busy[id]) delete this.busy[id];
        }, 4000),
      );
  }
  ready(mode, msg) {
    this.mode = mode;
    for (const id of this.waiting) this.write(id);
    this.waiting.clear();
    this.onStatus(msg);
    this.onChange(true);
  }
  local() {
    try {
      for (const k of Object.keys(localStorage))
        if (k.startsWith(this.prefix)) {
          const id = k.slice(this.prefix.length);
          if (!this.waiting.has(id)) this.data[id] = JSON.parse(localStorage.getItem(k));
        }
    } catch {}
    this.ready('local', 'この端末だけに保存しています');
  }
  async connect() {
    try {
      const db = await (window.claude?.use?.('db') ?? null);
      const user = await (window.claude?.use?.('user') ?? null);
      const id = user && (await user.id());
      if (!db || !id) return this.local();
      this.col = db.collection('data/users/' + id);
    } catch {
      return this.local();
    }
    const slow = setTimeout(
      () => this.mode === 'wait' && this.onStatus('記録の読み込みに時間がかかっています…'),
      10000,
    );
    this.col.onSnapshot(
      snap => {
        const cached = snap.metadata?.fromCache;
        if (cached && this.mode === 'wait') return;
        clearTimeout(slow);
        const here = new Set(snap.docs.map(d => d.id));
        const mine = k => this.waiting.has(k) || this.busy[k];
        for (const d of snap.docs)
          if (!mine(d.id) && !this.gone.has(d.id)) this.data[d.id] = JSON.parse(JSON.stringify(d.data()));
        if (!cached) {
          for (const k of this.gone) if (!here.has(k)) this.gone.delete(k);
          if (this.mode === 'db')
            for (const k of Object.keys(this.data)) if (!here.has(k) && !mine(k)) delete this.data[k];
        }
        if (this.mode === 'wait') this.ready('db', '保存しました');
        else this.onChange(false);
      },
      () => {
        clearTimeout(slow);
        this.onStatus('記録を読み込めませんでした。ここでの解答はまだ保存されていません');
      },
    );
  }
}
