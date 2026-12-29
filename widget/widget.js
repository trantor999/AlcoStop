// AlcoStop: units of alcohol this week against the weekly guideline (UK: 14 units).
// A unit is 10 ml of pure alcohol. Values are hundredths of a unit, so that sums stay exact.
// "l" and "s" were wine of any kind at 12% before red and white were told apart: they stay as white.
const DRINKS = [
  { key: "r", name: "Large red", short: "Red L", mark: "L", icon: "wine", cents: 350 },            // 250 ml at 14%
  { key: "l", name: "Large white", short: "White L", mark: "L", icon: "wine", pale: true, cents: 300 }, // 250 ml at 12%
  { key: "p", name: "Pint", short: "Pint", icon: "pint-glass", cents: 270 },                         // 568 ml at 4.8%
  { key: "q", name: "Small red", short: "Red S", mark: "S", icon: "wine", cents: 175 },            // 125 ml at 14%
  { key: "s", name: "Small white", short: "White S", mark: "S", icon: "wine", pale: true, cents: 150 }, // 125 ml at 12%
  { key: "b", name: "Bottle", short: "Bottle", icon: "beer-bottle", cents: 170 },                    // 330 ml at 5%
];
const MAX_A_DAY = 40, KEEP_DAYS = 60;

const settingsOf = ctx => ctx.settings ?? Object.fromEntries(Object.entries(widget.settings).map(([key, s]) => [key, s.default]));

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
const weekOf = (day, firstWeekday = 0) => daysFrom(day - (partsOf(day).weekday - firstWeekday + 7) % 7, 7);
const midnights = (now, n = 3) => Array.from({ length: n }, (_, i) => { const d = new Date(now); return { at: new Date(d.getFullYear(), d.getMonth(), d.getDate() + i + 1).getTime() + 1000, state: {} }; });

// The log: 1 string for each day, 1 letter for each drink, in the order of the taps.
const today = ctx => dayOf(ctx.now, ctx.timeZone);
const centsOf = drinks => [...(drinks ?? "")].reduce((sum, key) => sum + (DRINKS.find(d => d.key === key)?.cents ?? 0), 0);
const units = (ctx, cents) => new Intl.NumberFormat(ctx.locale, { maximumFractionDigits: 1 }).format(cents / 100);
function tally(ctx) {
  const { weekStartsOn, weeklyGoal: goal } = settingsOf(ctx), now = today(ctx);
  const days = weekOf(now, weekStartsOn === "Sunday" ? 0 : 1).map(day => ({ day, drinks: ctx.state.log[day] ?? "", isToday: day === now }));
  const all = days.map(d => d.drinks).join(""), sum = centsOf(all), left = goal * 100 - sum;
  return { days, all, goal, sum, left, canUndo: !!ctx.state.log[now], value: units(ctx, sum), verdict: units(ctx, Math.abs(left)) + (left < 0 ? " units over" : " units left") };
}

const P = (light, dark) => ({ light, dark });
const GROUND = P("#8E1B4A", "#4A0E27"), WELL = P("#AD3A69", "#712345"), INK = "#FFFFFF", SOFT = "#FFFFFFE0", AMBER = "#FFC247", EMPTY = { color: INK, opacity: 0.22 };
const FULL = { maxWidth: "infinity", maxHeight: "infinity" }, LEFT = { maxWidth: "infinity", frameAlign: "leading" };
const t = (s, font, weight = "regular", o = {}) => Text(String(s), { font, weight, color: weight === "regular" ? SOFT : INK, lineLimit: 1, ...o });
const number = (w, font, o) => t(w.value, font, "bold", { contentTransition: "numericText", accentable: true, privacy: true, minScale: 0.6, ...LEFT, ...o });
const undo = w => Button({ action: "undo", hidden: !w.canUndo }, Icon("arrow-bend-up-left", { label: "Undo", font: 17, weight: "semibold", color: INK, width: 32, height: 32, border: { color: { color: INK, opacity: 0.4 }, width: 1 }, clip: "circle" }));

// The beer mats: 1 for each unit of the allowance. A large allowance shares 14 mats.
function mats(w, o) {
  const n = w.goal <= 21 ? w.goal : 14, filled = (w.sum / 100) * n / w.goal;
  return Dots({ data: Array.from({ length: n }, (_, i) => Math.max(0, Math.min(1, filled - i))), columns: 7, gap: 0.2, color: AMBER, empty: EMPTY, label: "One mat for each unit", privacy: true, ...o });
}

const glass = (d, font) => Icon(d.icon, { font, style: d.pale ? "regular" : "fill", color: d.pale ? INK : AMBER });
const key = (d, height, label, name) => Button({ action: "add", args: { drink: d.key }, label: "Add " + d.name }, HStack({ spacing: 4, maxWidth: "infinity", height, background: WELL, cornerRadius: 14 }, label));
const grid = (height, label) => VStack({ spacing: 8 }, [DRINKS.slice(0, 3), DRINKS.slice(3)].map(pair => HStack({ spacing: 8 }, pair.map(d => key(d, height, label(d))))));
const short = d => [glass(d, 17), d.mark ? t(d.mark, 13, "semibold", { margin: { leading: -2 } }) : null];
const stacked = d => VStack({ spacing: 4 }, glass(d, 28), t(d.short, 13, "semibold"));
const wide = ctx => d => [glass(d, 17), VStack({ align: "leading", spacing: 4, padding: { trailing: 4 } }, t(d.short, 13, "semibold"), t(units(ctx, d.cents), 13))];
const tall = ctx => d => VStack({ spacing: 6 }, glass(d, 34), HStack({ spacing: 6 }, t(d.short, 15, "semibold"), t(units(ctx, d.cents), 15)));

const hero = w => HStack({ spacing: 12, height: 98 },
  VStack({ align: "leading", spacing: 2, ...LEFT }, t("This week", 15), number(w, 48), t("of " + w.goal + " units", 15)),
  VStack({ align: "trailing", spacing: 0, width: 150, height: 98 }, undo(w), Spacer({ minLength: 8 }), mats(w, { width: 150, height: 46 })));

function week(ctx, w, h) {
  const top = Math.max(600, ...w.days.map(d => centsOf(d.drinks)));
  return VStack({ spacing: 10 },
    HStack({ spacing: 8 }, t(w.verdict, 15, "semibold", { privacy: true, ...LEFT }), t(units(ctx, centsOf(w.days.find(d => d.isToday).drinks)) + " today", 15, "regular", { privacy: true, fixedSize: true })),
    HStack({ spacing: 0 }, w.days.map((d, i) => {
      const got = centsOf(d.drinks);
      return [i ? Spacer({ minLength: 0 }) : null, VStack({ spacing: 6, width: 30 },
        ZStack({ align: "bottom", width: 14, height: h, frameAlign: "bottom" }, Capsule({ fill: got ? AMBER : EMPTY, width: 14, height: Math.max(14, h * got / top), privacy: true })),
        t(sayDay(d.day, ctx.locale, { weekday: "narrow" }), 13, d.isToday ? "bold" : "regular", { label: sayDay(d.day, ctx.locale, { weekday: "long" }) }))];
    })));
}

const kinds = (ctx, w, height) => VStack({ align: "leading", spacing: 0 }, t("Drinks this week", 17, "semibold", { height: 28, ...LEFT }),
  DRINKS.map(d => { const n = [...w.all].filter(k => k === d.key).length;
    return HStack({ spacing: 8, height }, glass(d, 17), t(d.name, 15, "semibold", LEFT),
      t(n, 15, "semibold", { width: 40, frameAlign: "trailing", monospacedDigit: true, privacy: true }),
      t(units(ctx, n * d.cents) + " units", 15, "regular", { width: 90, frameAlign: "trailing", monospacedDigit: true, privacy: true })); }));

widget = {
  layout: 2,
  settings: {
    weekStartsOn: { title: "Week starts on", type: "list", choices: ["Monday", "Sunday"], default: "Monday" },
    weeklyGoal: { title: "Weekly goal", type: "number", min: 1, max: 50, step: 1, default: 14 },
  },
  initialState: { log: {} },
  refreshMinutes: 720,
  timeline(ctx) { return midnights(ctx.now); },
  actions: {
    add(ctx, args) {
      const { log } = ctx.state, now = today(ctx);
      if (!DRINKS.some(d => d.key === args?.drink) || (log[now] ?? "").length >= MAX_A_DAY) return;
      log[now] = (log[now] ?? "") + args.drink;
      for (const day of Object.keys(log)) if (+day < now - KEEP_DAYS) delete log[day];
    },
    undo(ctx) {
      const { log } = ctx.state, now = today(ctx);
      if (log[now]) log[now] = log[now].slice(0, -1);
      if (!log[now]) delete log[now];
    },
  },
  render(ctx) {
    const w = tally(ctx), f = ctx.family, gap = Spacer({ minLength: 8 }), out = { margin: { horizontal: -4, bottom: -4 } };
    const root = { containerBackground: { linear: [GROUND, GROUND] }, tint: AMBER, color: INK, design: "rounded", padding: 4, spacing: 0, ...FULL };
    if (f === "small") return VStack({ ...root, align: "leading" },
      HStack({ spacing: 4, align: "top" }, VStack({ align: "leading", spacing: 4, ...LEFT }, number(w, 20), t("of " + w.goal + " units", 15, "regular", { minScale: 0.87 })), undo(w)),
      gap, VStack(out, grid(32, short)));
    if (f === "medium") return HStack({ ...root, spacing: 12 },
      VStack({ align: "leading", spacing: 0, width: 102, maxHeight: "infinity" },
        HStack({ spacing: 4 }, number(w, 28), undo(w)), t("of " + w.goal + " units", 15, "regular", { padding: { top: 4 } }), t("this week", 15, "regular", { padding: { top: 6 } }), gap, mats(w, { width: 102, height: 32 })),
      VStack({ maxWidth: "infinity", margin: { vertical: -4, trailing: -4 } }, grid(61, stacked)));
    if (f === "extraWide") return HStack({ ...root, spacing: 32 },
      VStack({ spacing: 0, ...FULL }, hero(w), gap, VStack(out, grid(94, tall(ctx)))),
      VStack({ spacing: 0, ...FULL }, week(ctx, w, 64), gap, kinds(ctx, w, 26)));
    const big = f === "extraLarge";
    return VStack(root, hero(w), gap, week(ctx, w, big ? 48 : 40), gap, big ? [kinds(ctx, w, 26), gap] : null, VStack(out, grid(44, wide(ctx))));
  },
  extraWide: ctx => widget.render(ctx),
  lockScreen: {
    circular: ctx => { const w = tally(ctx); return Gauge({ value: Math.min(w.sum / 100, w.goal), max: w.goal, valueLabel: w.value, label: "Units this week", style: "circularCapacity", privacy: true }); },
    // Room for 4 buttons: the wines are small glasses here, and 2 taps are exactly 1 large glass.
    rectangular: ctx => { const w = tally(ctx); return VStack({ align: "leading", spacing: 4, ...LEFT },
      Text(w.value + " of " + w.goal + " units", { font: 15, weight: "semibold", lineLimit: 1, privacy: true }),
      HStack({ spacing: 4 }, ["q", "s", "p", "b"].map(k => DRINKS.find(d => d.key === k)).map(d => Button({ action: "add", args: { drink: d.key }, label: "Add " + d.name },
        HStack({ spacing: 0, width: 34, height: 32, background: "fill", cornerRadius: 8 }, Icon(d.icon, { font: d.mark ? 13 : 17, style: d.pale ? "regular" : "fill" }), d.mark ? Text(d.pale ? "W" : "R", { font: 13, weight: "semibold" }) : null))))); },
    inline: ctx => { const w = tally(ctx); return Text(w.value + " of " + w.goal + " units", { lineLimit: 1, privacy: true }); },
  },
};
