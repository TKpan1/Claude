const FULL = { maxWidth: "infinity", maxHeight: "infinity" };
const system = ({ ground = { light: "#FFFFFF", dark: "#1F1F1F" }, well = { light: "#F4F4F4", dark: "#2C2C2C" }, ink = { light: "#1A1A1A", dark: "#EFEFEF" }, gray = { light: "#1A1A1AB3", dark: "#EFEFEFB3" }, accent = ink, muted = { light: "#1A1A1A9E", dark: "#EFEFEF8C" } } = {}) => {
  const t = (s, font, weight, o = {}) => Text(String(s), { font, weight, color: ink, lineLimit: 1, ...o }), pill = (label, color, { icon, font = 15, ...o }) => HStack({ spacing: 6, clip: "capsule", ...o }, icon ? Icon(icon, { font: 17, weight: "semibold", color }) : null, t(label, font, "semibold", { color, padding: { trailing: icon ? 4 : 0 } }));
  return { ground, well, ink, gray, accent, muted, t, second: (s, font = 15, o = {}) => t(s, font, "regular", { color: gray, ...o }),
    quiet: (label, action, args, o = {}) => Button({ action, args }, pill(label, ink, { height: 32, padding: { horizontal: 12 }, border: { color: { color: ink, opacity: 0.2 }, width: 1 }, ...o })),
    pair: (title, line, font = 15, o = {}) => VStack({ align: "leading", spacing: font > 13 ? 6 : 4, maxWidth: "infinity", frameAlign: "leading" }, t(title, font, "semibold", o), line ? t(line, font, "regular", { color: gray, ...o }) : null),
    root: { containerBackground: { linear: [ground, ground] }, tint: accent, color: ink, lineGap: 3, padding: 4, ...FULL } }; };

const DAY = 86400000;
const dayAt = (year, month, day) => Date.UTC(year, month - 1, day) / DAY;
const FORMATS = new Map(), formatOf = (locale, options) => { const key = locale + JSON.stringify(options); if (!FORMATS.has(key)) FORMATS.set(key, new Intl.DateTimeFormat(locale, options)); return FORMATS.get(key); };
const dayOf = (when, zone) => {
  if (typeof when === "string" && /^\d{4}-\d{2}-\d{2}([T ][\d:.]+)?$/.test(when)) return dayAt(+when.slice(0, 4), +when.slice(5, 7), +when.slice(8, 10));
  if (typeof when === "number" && Math.abs(when) < 1e7) return when;
  const date = new Date(typeof when === "number" && when >= 1e9 && when < 4e9 ? when * 1000 : when ?? NaN), p = {};
  if (isNaN(date)) return NaN;
  for (const { type, value } of formatOf("en-US", { timeZone: zone, year: "numeric", month: "numeric", day: "numeric" }).formatToParts(date)) p[type] = +value;
  return dayAt(p.year, p.month, p.day);
};
const partsOf = day => { const d = new Date(day * DAY); return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, n: d.getUTCDate(), weekday: d.getUTCDay() }; };
const sayDay = (day, locale, options = { weekday: "short", month: "short", day: "numeric" }) => formatOf(locale, { ...options, timeZone: "UTC" }).format(new Date(day * DAY));
const daysFrom = (first, n) => Array.from({ length: n }, (_, i) => first + i);
const midnights = (now, n = 3) => Array.from({ length: n }, (_, i) => { const d = new Date(now); return { at: new Date(d.getFullYear(), d.getMonth(), d.getDate() + i + 1).getTime() + 1000, state: {} }; });
const weekOf = (day, firstWeekday = 0) => daysFrom(day - (partsOf(day).weekday - firstWeekday + 7) % 7, 7);
const monthGrid = (year, month, firstWeekday = 0) => { const first = weekOf(dayAt(year, month, 1), firstWeekday)[0], weeks = Math.ceil((dayAt(year, month + 1, 1) - first) / 7); return Array.from({ length: weeks }, (_, w) => daysFrom(first + w * 7, 7).map(day => ({ day, n: partsOf(day).n, inMonth: partsOf(day).month === (month + 11) % 12 + 1 }))); };
const weekdayLabels = (locale, firstWeekday = 0, width = "narrow") => daysFrom(3 + firstWeekday, 7).map(day => sayDay(day, locale, { weekday: width }));

const P = (light, dark) => ({ light, dark });
const GROUND = P("#FFF1DE", "#2A1E1A"), INK = P("#3A2414", "#FFF4E0"), FIRE = P("#B4530A", "#FFB547"), PAGE = P("#FFFFFF", "#3A2A22"), ONBAND = P("#FFFFFF", "#2A1E1A"), SAT = P("#2F5DA8", "#9DBBFF");
const monthAt = (today, off) => { const p = partsOf(today), m = p.month - 1 + off; return { year: p.year + Math.floor(m / 12), month: ((m % 12) + 12) % 12 + 1 }; };
// Google Calendar's event colors (colorId 1-11). An event with none takes the calendar's own color, which the tool does not give: Peacock.
const GCOLORS = { 1: "#7986CB", 2: "#33B679", 3: "#8E24AA", 4: "#E67C73", 5: "#F6BF26", 6: "#F4511E", 7: "#039BE5", 8: "#616161", 9: "#3F51B5", 10: "#0B8043", 11: "#D50000" }, GDEFAULT = "#039BE5";

const LINK = "https://www.google.com/";
const pad2 = n => String(n).padStart(2, "0");
const isoDay = day => { const p = partsOf(day); return p.year + "-" + pad2(p.month) + "-" + pad2(p.n) + "T00:00:00"; };
// One event, as the widget keeps it: all-day ones by day number, timed ones by ms.
const toEvent = e => {
  if (!e || typeof e !== "object" || !e.start) return null;
  if (String(e.status ?? "").toLowerCase() === "cancelled") return null;
  if (e.eventType && String(e.eventType).toLowerCase() !== "default") return null;
  const u = typeof e.htmlLink === "string" && e.htmlLink.startsWith(LINK) ? e.htmlLink : null, title = String(e.summary ?? "").trim() || "(無題)", c = GCOLORS[e.colorId] ? String(e.colorId) : null;
  if (e.start.date) { const sd = dayOf(e.start.date), ed = e.end?.date ? dayOf(e.end.date) : sd + 1; return isNaN(sd) ? null : { id: String(e.id ?? ""), t: title, all: true, sd, ed: ed > sd ? ed : sd + 1, u, c }; }
  const s = Date.parse(e.start.dateTime), en = Date.parse(e.end?.dateTime ?? "");
  return isNaN(s) ? null : { id: String(e.id ?? ""), t: title, all: false, s, e: isNaN(en) ? s + 3600000 : en, u, c };
};
const live = (ctx, today) => (ctx.state.ev ?? []).filter(x => x.all ? x.ed > today : x.e > ctx.now);
const nextUp = (ctx, today) => {
  const evs = live(ctx, today), timed = evs.filter(x => !x.all), now = timed.filter(x => x.s <= ctx.now), soon = timed.filter(x => x.s > ctx.now);
  let pick = now.length ? now[now.length - 1] : soon[0];
  if (now.length && soon[0] && soon[0].s - ctx.now <= 600000 && ctx.now - pick.s > 600000) pick = soon[0];
  return pick ?? evs.find(x => x.all) ?? null;
};
// The colors of each day's events (3 at most), for one month: { day: [color] }.
const colorsOf = (ctx, year, month) => {
  const first = dayAt(year, month, 1), last = dayAt(year, month + 1, 1), out = {};
  for (const x of ctx.state.ev ?? []) {
    const a = x.all ? x.sd : dayOf(x.s, ctx.timeZone), b = x.all ? x.ed - 1 : dayOf(Math.max(x.s, x.e - 1), ctx.timeZone), col = GCOLORS[x.c] ?? GDEFAULT;
    for (let d = Math.max(a, first); d <= Math.min(b, last - 1); d++) { const l = out[d] ??= []; if (l.length < 3) l.push(col); }
  }
  return out;
};

widget = {
  layout: 2,
  initialState: { off: {}, ev: null, ok: 0 },
  refreshMinutes: 30,
  async load(ctx) {
    const today = dayOf(ctx.now, ctx.timeZone), p = partsOf(today), from = dayAt(p.year, p.month, 1), to = Math.max(dayAt(p.year, p.month + 1, 1), today + 7);
    const list = [];
    let token = null;
    for (let i = 0; i < 3; i++) {
      const r = await connector.call("list_events", { startTime: isoDay(from), endTime: isoDay(to), orderBy: "startTime", pageSize: 100, eventType: ["DEFAULT"], ...(token ? { pageToken: token } : {}) });
      const d = r.data;
      if (!d || typeof d !== "object") throw new Error("予定を読めませんでした");
      if (d.events === undefined && d.timeZone && !d.nextPageToken) break;
      if (!Array.isArray(d.events)) throw new Error("予定を読めませんでした");
      list.push(...d.events);
      token = typeof d.nextPageToken === "string" && d.nextPageToken ? d.nextPageToken : null;
      if (!token) break;
    }
    const all = list.map(toEvent).filter(Boolean);
    ctx.state.ev = all.slice(Math.max(0, all.length - 100));
    ctx.state.ok = ctx.now;
  },
  actions: {
    async refresh(ctx) { await widget.load(ctx); },
    prev(ctx) { const o = ctx.state.off ?? {}; ctx.state.off = { ...o, [ctx.family]: (o[ctx.family] ?? 0) - 1 }; },
    next(ctx) { const o = ctx.state.off ?? {}; ctx.state.off = { ...o, [ctx.family]: (o[ctx.family] ?? 0) + 1 }; },
    today(ctx) { ctx.state.off = { ...(ctx.state.off ?? {}), [ctx.family]: 0 }; },
  },
  leftOut: { small: ["prev", "next", "today", "refresh"], medium: ["prev", "next", "today", "refresh"], large: ["prev", "next", "today"] },
  timeline(ctx) {
    const today = dayOf(ctx.now, ctx.timeZone), at = new Set(midnights(ctx.now).map(m => m.at));
    for (const x of live(ctx, today).filter(x => !x.all).slice(0, 4)) for (const a of [x.s, x.e]) if (a > ctx.now) at.add(a);
    return [...at].sort((a, b) => a - b).slice(0, 10).map(a => ({ at: a, state: {} }));
  },
  render(ctx) {
    const f = ctx.family, xl = f === "extraLarge", today = dayOf(ctx.now, ctx.timeZone), tp = partsOf(today);
    const { t, second, root, pair, muted, gray } = system({ ground: GROUND, well: P("#FFFFFF99", "#FFFFFF14"), ink: INK, gray: P("#3A2414B3", "#FFF4E0B3"), muted: P("#3A2414A0", "#FFF4E09E"), accent: FIRE });
    const card = { ...root, spacing: 0, align: "leading" }, WARM = P("#9A4508", "#FFB547");
    const monthName = (y, m, o = { month: "long" }) => formatOf(ctx.locale, { ...o, timeZone: "UTC" }).format(new Date(dayAt(y, m, 1) * DAY));
    // The motif: a tear-off leaf, an orange band over a page with today's number.
    const leaf = (w, h, num, sub, band = 28, bf = 15) => VStack({ spacing: 0, width: w, height: h, background: PAGE, cornerRadius: "concentric" },
      t(monthName(tp.year, tp.month, { month: "short" }), bf, "bold", { color: ONBAND, height: band, maxWidth: "infinity", background: FIRE, textAlign: "center" }),
      VStack({ spacing: 0, ...FULL }, t(tp.n, num, "bold", { contentTransition: "numericText", accentable: true }), sub ? t(sayDay(today, ctx.locale, { weekday: "short" }), 15, "regular", { color: gray }) : null));
    const dayColor = (i, dim) => i === 0 ? FIRE : i === 6 ? SAT : dim ? gray : INK;
    const labels = (font, height) => HStack({ spacing: 0, height }, weekdayLabels(ctx.locale, 0).map((l, i) => t(l, font, "semibold", { color: i === 0 ? FIRE : i === 6 ? SAT : muted, maxWidth: "infinity", textAlign: "center" })));
    // cols: { day: [color] } puts the event colors as dots under each number.
    const grid = (y, m, rowH, size, mark, cols, mono = true) => ZStack({},
      VStack({ spacing: 0 }, monthGrid(y, m, 0).map(w => HStack({ spacing: 0 }, w.map((c, i) => {
        const isT = mark && c.day === today, dots = cols ? cols[c.day] ?? [] : [], lift = cols ? { y: -Math.min(3, rowH / 6) } : undefined;
        return ZStack({ maxWidth: "infinity", height: rowH, hidden: !c.inMonth },
          Circle({ fill: isT ? INK : { color: INK, opacity: 0 }, width: size, height: size, offset: lift }),
          t(c.n, 13, isT ? "bold" : "regular", { color: isT ? GROUND : dayColor(i, c.day < today && mark), monospacedDigit: mono, maxWidth: "infinity", textAlign: "center", offset: lift, accentable: isT }),
          dots.length ? HStack({ spacing: 2, height: 4, offset: { y: rowH / 2 - 2.5 }, label: "予定あり" }, dots.map(col => Circle({ fill: col, width: 4, height: 4, privacy: true }))) : null);
      })))));
    // The leaf of medium: today's date on the band, this month with event colors on the page.
    const monthLeaf = (w, h) => {
      const weeks = monthGrid(tp.year, tp.month, 0).length, band = 20, lab = 15, rh = Math.floor((h - band - lab - 5) / weeks);
      return VStack({ spacing: 0, width: w, height: h, background: PAGE, cornerRadius: "concentric" },
        t(sayDay(today, ctx.locale, { month: "short", day: "numeric", weekday: "short" }), 13, "bold", { color: ONBAND, height: band, maxWidth: "infinity", background: FIRE, textAlign: "center", minScale: 0.7, padding: { horizontal: 4 } }),
        VStack({ spacing: 0, padding: { horizontal: 2, top: 1, bottom: 4 }, ...FULL, frameAlign: "top" }, labels(13, lab), grid(tp.year, tp.month, rh, Math.min(rh, 18), true, colorsOf(ctx, tp.year, tp.month), false)));
    };
    // Events: today and the next 7 days.
    const ev = ctx.state.ev, hm = ms => formatOf(ctx.locale, { hour: "numeric", minute: "2-digit", hour12: ctx.units?.hours === 12, timeZone: ctx.timeZone }).format(new Date(ms));
    const md = day => sayDay(day, ctx.locale, { month: "numeric", day: "numeric", weekday: "short" });
    const startDay = x => x.all ? x.sd : dayOf(x.s, ctx.timeZone), isToday = x => startDay(x) <= today, isNow = x => x.all ? x.sd <= today : x.s <= ctx.now;
    const evs = ev ? live(ctx, today).filter(x => startDay(x) < today + 7).slice(0, 20) : [];
    const when = x => { if (x.all) return (x.sd <= today ? "今日" : md(x.sd)) + " 終日"; if (x.s <= ctx.now) return "今 · 〜" + hm(x.e); const d = startDay(x); return (d === today ? "今日 " : d === today + 1 ? "明日 " : md(d) + " ") + hm(x.s); };
    const todayN = evs.filter(isToday).length, head1 = ev === null ? "予定" : "今日 " + todayN + "件";
    const row = (x, h, font) => { const body = xl ? HStack({ spacing: 8, height: h, maxWidth: "infinity" }, Capsule({ fill: GCOLORS[x.c] ?? GDEFAULT, width: 4, height: 28, privacy: true }), t(x.t, font, "semibold", { lineLimit: 2, privacy: true, maxWidth: "infinity", frameAlign: "leading" }), t(when(x), 13, isNow(x) ? "semibold" : "regular", { color: isToday(x) ? WARM : gray, fixedSize: true })) : VStack({ align: "leading", spacing: font < 15 ? 0 : 2, lineGap: font < 15 ? 1 : 3, height: h, maxWidth: "infinity", frameAlign: "leading" }, t(x.t, font, "semibold", { lineLimit: 2, privacy: true }), t(when(x), 13, isNow(x) ? "semibold" : "regular", { color: isToday(x) ? WARM : gray, minScale: 0.75 }));
      return x.u && f !== "small" ? Link(x.u, body) : body; };
    const refresh = Button({ action: "refresh" }, Icon("arrow-clockwise", { label: "更新", font: 15, color: gray, width: 32, height: 32 }));
    const events = (rowH, font = 13, head = head1, hasRefresh = true, warm = !hasRefresh) => {
      const title = t(head, 15, "semibold", { color: warm ? WARM : INK, maxWidth: "infinity", frameAlign: "leading", minScale: 0.7 }), pad = { trailing: hasRefresh ? 32 : 0 };
      return ZStack({ align: "topTrailing", ...FULL },
        evs.length ? List({ id: "events", spacing: 0 }, Header({ height: 32, padding: pad }, title), evs.map(x => row(x, rowH, font)))
          : VStack({ spacing: 0, align: "leading", ...FULL }, HStack({ height: 32, padding: pad }, title),
            VStack({ spacing: 6, ...FULL }, Icon("calendar-check", { font: 28, color: muted }), second(ev === null ? (ctx.loadError ? "取得できません" : "読み込み中") : "7日間 予定なし", 13))),
        hasRefresh ? refresh : null);
    };
    if (f === "small") return VStack({ ...card, padding: 0 }, events(Math.floor((ctx.height - 32 - 32) / 2), 13, sayDay(today, ctx.locale, { month: "short", day: "numeric" }), false));
    if (f === "medium") {
      const H = ctx.height - 32, W = ctx.width - 32;
      return HStack({ ...card, spacing: 12, padding: 0 }, monthLeaf(130, H), events(Math.floor((H - 32) / 2), 13, head1, false, false));
    }
    const H = ctx.height - 40;
    if (!xl) return VStack({ ...card, spacing: 12 },
      HStack({ spacing: 12 }, leaf(46, 50, 24, false, 18, 13),
        VStack({ align: "leading", spacing: 2, maxWidth: "infinity", frameAlign: "leading" }, t(monthName(tp.year, tp.month, { year: "numeric", month: "long" }), 17, "semibold"), second(sayDay(today, ctx.locale, { weekday: "long" })))),
      events(Math.floor((H - 50 - 12 - 32) / 4)));
    const off = (ctx.state.off ?? {})[f] ?? 0, cur = monthAt(today, off), g = monthGrid(cur.year, cur.month, 0).length, rh = Math.floor(138 / g);
    const nav = (icon, action, label, o = {}) => Button({ action, ...o }, Icon(icon, { label, font: 17, color: INK, width: 32, height: 32, border: { color: { color: INK, opacity: 0.2 }, width: 1 }, clip: "circle" }));
    const head = HStack({ spacing: 12 }, leaf(56, 60, 28, false, 20, 13),
      VStack({ spacing: 8, align: "leading", maxWidth: "infinity" }, t(monthName(cur.year, cur.month, { year: "numeric", month: "long" }), 17, "semibold"),
        HStack({ spacing: 8, margin: { leading: -4 } }, nav("caret-left", "prev", "前の月"), nav("caret-right", "next", "次の月"),
          Button({ action: "today", hidden: off === 0 }, HStack({ height: 32, padding: { horizontal: 12 }, clip: "capsule", border: { color: { color: INK, opacity: 0.2 }, width: 1 } }, t("今日", 13, "semibold"))))));
    return VStack({ ...card, spacing: 12 }, head,
      VStack({ spacing: 4, height: 158, frameAlign: "top" }, labels(13), grid(cur.year, cur.month, rh, Math.min(rh - 2, 22), true, off === 0 ? colorsOf(ctx, cur.year, cur.month) : null)),
      events(Math.floor((H - 60 - 12 - 158 - 12 - 32) / 5)));
  },
};
