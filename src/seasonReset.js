// ═══ SEASON RESET — everything starts on 22 Dec 2026 (asked 21 Dec 2026) ═══
// Every day before it is deleted for good: tracking, plans, checks, contracts, sessions,
// Discipline, Momentum, Work Rate calendars, the GTA day layers. Runs on every launch,
// before the app opens: idempotent and self-healing — if an old copy (another device,
// an open tab) ever writes a past day back, the next launch removes it again.
// Kept: what you WROTE (visions, the Book, vibes), goals, settings, money plan.
// This file is identical in the main app, the companion and The Money Game.
export const RESET_DAY = 154;             // d154 = 22 Dec 2026 (d1 = 22 Jul 2026)
export const RESET_ISO = "2026-12-22";
const PRUNE_KEYS = [
  "sa_assign", "sa_done", "sa_times", "sa_custom_habits", "sa_habit_divisions", "sa_card_starts",
  "sa_schedule_order", "sa_schedule_start", "sa_flow_anchors", "sa_done_partial", "sa_daily_contract",
  "sa_check", "sa_sessions", "sa_disc_judged", "sa_momentum_ledger", "sa_momentum_avg", "sa_always_off",
  "sa_autofill_days", "sa_expected_minutes", "sa_target_xp", "sa_stay_done", "sa_rule_ratings",
  "sa_mindset_ratings", "sa_day_pct", "sa_gta_setup", "sa_mood", "sa_mood_character", "sa_alignment",
  "sa_live_mood", "sa_macros_daily", "sa_meal_slots", "sa_gym_done", "sa_gym_meals_taken",
  "sa_gym_sessions", "sa_gym_weights", "sa_body_tracking", "sa_trading_manual_checks", "sa_trading_hours",
];
// The Money Game: transactions dated before 22 Dec are deleted (the balance starts from that day).
const TX_KEY = "sa_finances_v1";
const pruneTxs = (fin) => {
  if (!isPlain(fin) || !Array.isArray(fin.txs)) return { v: fin, changed: false };
  const txs = fin.txs.filter((t) => !(t && typeof t.date === "string" && t.date.slice(0, 10) < RESET_ISO));
  return { v: { ...fin, txs }, changed: txs.length !== fin.txs.length };
};
const pruneOf = (key, val) => (key === TX_KEY ? pruneTxs(val) : prunePast(val));
const CLEAR_ONCE = ["sa_level_banked"];   // the levels banked so far: back to none (once)
const CLEAR_FLAG = "sa_reset_cleared_d154_v1";

const isPlain = (x) => x !== null && typeof x === "object" && !Array.isArray(x);
export function isPastKey(k) {
  let m = /^d(\d+)(?:_|$)/.exec(k);
  if (m) return parseInt(m[1], 10) < RESET_DAY;
  m = /^(\d{4}-\d{2}-\d{2})/.exec(k);
  if (m) return m[1] < RESET_ISO;
  return false;
}
// Removes the past days at the top level and one level down ({ habit: { dNNN: … } }, { days: { … } }).
export function prunePast(obj, depth = 0) {
  if (!isPlain(obj)) return { v: obj, changed: false };
  const out = {}; let changed = false;
  Object.keys(obj).forEach((k) => {
    if (isPastKey(k)) { changed = true; return; }
    const v = obj[k];
    if (depth === 0 && isPlain(v)) { const r = prunePast(v, 1); if (r.changed) changed = true; out[k] = r.v; }
    else out[k] = v;
  });
  return { v: out, changed };
}

export async function seasonReset(url, apikey) {
  const H = { apikey, Authorization: `Bearer ${apikey}` };
  const put = (key, val) => fetch(`${url}/rest/v1/ashraf_data?on_conflict=key`, {
    method: "POST", headers: { ...H, "Content-Type": "application/json", Prefer: "resolution=merge-duplicates" },
    body: JSON.stringify({ key, value: JSON.stringify(val) }),
  }).then((r) => r.ok).catch(() => false);
  const setLocal = (key, val) => { try { localStorage.setItem(key, JSON.stringify(val)); } catch { /* storage full */ } };
  // this device first
  [...PRUNE_KEYS, TX_KEY].forEach((key) => {
    try { const raw = localStorage.getItem(key); if (!raw) return; const r = pruneOf(key, JSON.parse(raw)); if (r.changed) setLocal(key, r.v); } catch { /* not JSON */ }
  });
  // then the cloud (one request; a failed load changes nothing there — the next launch retries)
  let rows = null;
  try {
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 8000);
    const keys = [...PRUNE_KEYS, TX_KEY, ...CLEAR_ONCE].map(encodeURIComponent).join(",");
    const res = await fetch(`${url}/rest/v1/ashraf_data?key=in.(${keys})&select=key,value`, { headers: H, signal: ctl.signal });
    clearTimeout(t);
    if (res.ok) rows = await res.json();
  } catch { rows = null; }
  if (!rows) return;
  const jobs = [];
  rows.forEach(({ key, value }) => {
    if (!(PRUNE_KEYS.includes(key) || key === TX_KEY) || value == null) return;
    let parsed; try { parsed = JSON.parse(value); } catch { return; }
    const r = pruneOf(key, parsed);
    if (!r.changed) return;
    setLocal(key, r.v);
    jobs.push(put(key, r.v));
  });
  let cleared = false; try { cleared = localStorage.getItem(CLEAR_FLAG) === "1"; } catch { /* storage off */ }
  if (!cleared) {
    const oks = await Promise.all(CLEAR_ONCE.map((key) => { setLocal(key, {}); return put(key, {}); }));
    if (oks.every(Boolean)) { try { localStorage.setItem(CLEAR_FLAG, "1"); } catch { /* storage off */ } }
  }
  await Promise.all(jobs);
}
