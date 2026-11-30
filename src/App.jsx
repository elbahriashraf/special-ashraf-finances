import React, { useState, useEffect, useMemo, useRef } from "react";

/* ═══════════════════════════════════════════════════════════════
   SPECIAL ASHRAF — FINANCES
   Dark luxury · Gold · Cormorant / Playfair Display
   Data: single state object `fin` → localStorage (Supabase-ready)
   ═══════════════════════════════════════════════════════════════ */
// ═══════════════════════════════════════════════════════════════
// TRADING TAB — paste this whole block at top level, above your
// main App component. Requires GOLD, GOLD_LIGHT, INK, CREAM,
// CURRENCY, cloudLoad, cloudSave, fmt(n) to already exist in scope
// (same names your file already uses elsewhere).
// ═══════════════════════════════════════════════════════════════

const TRADING_LOSS_PCT_KEY = "sa_trading_loss_pcts"; // { daily, weekly, monthly }
const TRADING_READINESS_KEY_READ = "sa_trading_readiness_today"; // published by the main app
const MINDSET_RATINGS_KEY_READ = "sa_mindset_ratings"; // published by main/companion app
const FINANCE_START_DATE = new Date("2026-07-22"); // must match the main app's START_DATE

function TradingTab({ fin, setFin, capital, planSummary, dailyTarget, yearInAmt }) {
  const [tSubTab, setTSubTab] = useState("dashboard"); // "dashboard" | "tracking"
  const [amount, setAmount] = useState("");
  const [comment, setComment] = useState("");
  const [flow, setFlow] = useState("in");

  const [lossPcts, setLossPcts] = useState(() => {
    try { const r = localStorage.getItem(TRADING_LOSS_PCT_KEY); return r ? JSON.parse(r) : { daily: 2, weekly: 5, monthly: 10 }; }
    catch { return { daily: 2, weekly: 5, monthly: 10 }; }
  });
  const [editingLossPcts, setEditingLossPcts] = useState(false);

  const [readiness, setReadiness] = useState(null); // { completionRateUntilNow } — published by the main app
  const [moodPct, setMoodPct] = useState(null); // null = data unavailable, excluded from checklist rather than guessed

  // Salat / Duaa are manual checkboxes now, not derived — reset each day.
  const TRADING_MANUAL_KEY = "sa_trading_manual_checks";
  const [manualChecks, setManualChecks] = useState(() => {
    try {
      const r = JSON.parse(localStorage.getItem(TRADING_MANUAL_KEY) || "{}");
      const todayKey = new Date().toISOString().slice(0, 10);
      return r.date === todayKey ? r : { date: todayKey, salat: false, duaa: false };
    } catch { return { date: new Date().toISOString().slice(0, 10), salat: false, duaa: false }; }
  });
  const toggleManualCheck = (key) => {
    setManualChecks((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      try { localStorage.setItem(TRADING_MANUAL_KEY, JSON.stringify(next)); } catch { }
      cloudSave(TRADING_MANUAL_KEY, next);
      return next;
    });
  };

  useEffect(() => {
    cloudLoad(TRADING_LOSS_PCT_KEY).then((remote) => {
      if (remote && typeof remote === "object") {
        setLossPcts(remote);
        try { localStorage.setItem(TRADING_LOSS_PCT_KEY, JSON.stringify(remote)); } catch { }
      }
    });
    const pull = () => {
      cloudLoad(TRADING_READINESS_KEY_READ).then((r) => { if (r) setReadiness(r); });
      // Mood schema is a best-effort read — if the shape doesn't match what's
      // expected, moodPct stays null and the checklist item is simply
      // excluded from scoring rather than silently guessed as pass/fail.
      cloudLoad("sa_live_mood").then((r) => {
        // Only trust it if it was published recently (Mood tab needs to be
        // open for it to update) — otherwise it's a stale reading, and
        // showing "data unavailable" is more honest than a wrong old number.
        if (r && typeof r.mood === "number" && r.updatedAt && Date.now() - r.updatedAt < 10 * 60 * 1000) {
          setMoodPct(Math.round(r.mood));
        }
      });
    };
    pull();
    const iv = setInterval(pull, 60000);
    return () => clearInterval(iv);
  }, []);

  const saveLossPcts = (next) => {
    setLossPcts(next);
    try { localStorage.setItem(TRADING_LOSS_PCT_KEY, JSON.stringify(next)); } catch { }
    cloudSave(TRADING_LOSS_PCT_KEY, next);
  };

  const addTradingTx = () => {
    const val = parseFloat(amount);
    if (!val || val <= 0) return;
    const tx = {
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      type: flow, amount: val,
      comment: comment.trim(),
      incomeType: "Trading",
      date: new Date().toISOString().slice(0, 10),
      ts: Date.now(),
    };
    setFin((p) => ({ ...p, txs: [tx, ...p.txs] }));
    setAmount(""); setComment("");
  };

  // ── Trading-only figures ──
  const txs = fin.txs || [];
  const tradingTxs = txs.filter((t) => t.incomeType === "Trading");
  const totalBalance = (capital || 0) + tradingTxs.reduce((s, t) => s + (t.type === "in" ? t.amount : -t.amount), 0);
  const moneyInAll = tradingTxs.filter((t) => t.type === "in").reduce((s, t) => s + t.amount, 0);
  const moneyOutAll = tradingTxs.filter((t) => t.type === "out").reduce((s, t) => s + t.amount, 0);

  const todayKey = new Date().toISOString().slice(0, 10);
  const weekAgoKey = (() => { const d = new Date(); d.setDate(d.getDate() - 6); return d.toISOString().slice(0, 10); })();
  const monthKey = todayKey.slice(0, 7);

  const netFor = (pred) => {
    const list = tradingTxs.filter(pred);
    const inAmt = list.filter((t) => t.type === "in").reduce((s, t) => s + t.amount, 0);
    const outAmt = list.filter((t) => t.type === "out").reduce((s, t) => s + t.amount, 0);
    return { in: inAmt, out: outAmt, net: inAmt - outAmt };
  };
  const dayStats = netFor((t) => t.date === todayKey);
  const weekStats = netFor((t) => t.date >= weekAgoKey);
  const monthStats = netFor((t) => t.date && t.date.startsWith(monthKey));
  const yearStats = planSummary?.yearRangeStartISO
    ? netFor((t) => t.date >= planSummary.yearRangeStartISO && t.date < planSummary.yearRangeEndISO)
    : { in: 0, out: 0, net: 0 };
  const tradesToday = tradingTxs.filter((t) => t.date === todayKey).length;

  const dailyLossLimit = Math.round(totalBalance * (lossPcts.daily / 100));
  const weeklyLossLimit = Math.round(totalBalance * (lossPcts.weekly / 100));
  const monthlyLossLimit = Math.round(totalBalance * (lossPcts.monthly / 100));

  // ── Checklist — each item is a pass/fail, contributing an equal share of 100% ──
  const checklist = [
    { label: "Salat is done", checked: !!manualChecks.salat, available: true, manualKey: "salat" },
    { label: "Duaa is done", checked: !!manualChecks.duaa, available: true, manualKey: "duaa" },
    { label: moodPct != null ? `Mood is ${moodPct}%` : "Mood", checked: (moodPct ?? 0) >= 80, available: moodPct != null },
    { label: readiness?.completionRateUntilNow != null ? `Completion rate today is ${readiness.completionRateUntilNow}%` : "Completion rate today", checked: (readiness?.completionRateUntilNow ?? 0) >= 80, available: readiness != null },
    { label: "Number of trades today", checked: tradesToday < 3, available: true, value: tradesToday, target: 3, pct: Math.round((tradesToday / 3) * 100) },
    { label: "Daily loss limit", checked: dayStats.out <= dailyLossLimit, available: true, value: dayStats.out, target: dailyLossLimit, pct: dailyLossLimit > 0 ? Math.round((dayStats.out / dailyLossLimit) * 100) : 0 },
    { label: "Weekly loss limit", checked: weekStats.out <= weeklyLossLimit, available: true, value: weekStats.out, target: weeklyLossLimit, pct: weeklyLossLimit > 0 ? Math.round((weekStats.out / weeklyLossLimit) * 100) : 0 },
    { label: "Monthly loss limit", checked: monthStats.out <= monthlyLossLimit, available: true, value: monthStats.out, target: monthlyLossLimit, pct: monthlyLossLimit > 0 ? Math.round((monthStats.out / monthlyLossLimit) * 100) : 0 },
  ];
  const scoredItems = checklist.filter((c) => c.available);
  const checkedCount = scoredItems.filter((c) => c.checked).length;
  const readinessPct = scoredItems.length ? Math.round((checkedCount / scoredItems.length) * 100) : 0;
  const ableToTrade = readinessPct >= 80;

  return (
    <div style={{ animation: "saFadeUp 0.45s ease" }}>
      <>
        {/* Status */}
        <div style={{
          textAlign: "center", padding: "2rem 1rem", marginBottom: "1.75rem",
          border: `1px solid ${ableToTrade ? "rgba(74,124,89,0.4)" : "rgba(192,57,43,0.4)"}`, borderRadius: "1px",
          background: ableToTrade ? "radial-gradient(ellipse at 50% 0%, rgba(74,124,89,0.1) 0%, transparent 65%)" : "radial-gradient(ellipse at 50% 0%, rgba(192,57,43,0.1) 0%, transparent 65%)",
        }}>
          <div style={{ fontFamily: "'Cormorant', serif", fontSize: "11px", letterSpacing: "0.3em", textTransform: "uppercase", color: "rgba(201,168,76,0.7)", marginBottom: "10px" }}>Status</div>
          <div style={{ fontFamily: "'Playfair Display', serif", fontSize: "clamp(28px, 5vw, 40px)", fontWeight: 900, color: ableToTrade ? "#4A7C59" : "#C0392B", lineHeight: 1 }}>
            {ableToTrade ? "ABLE TO TRADE" : "NOT ABLE TO TRADE"}
          </div>
          <div style={{ fontFamily: "'Playfair Display', serif", fontSize: "16px", fontWeight: 700, color: ableToTrade ? "#4A7C59" : "#C0392B", marginTop: "8px" }}>
            {readinessPct}% collected
          </div>
        </div>

        {/* Balance + In/Out */}
        <div className="sa-balance-grid" style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "28px", maxWidth: "560px", margin: "0 auto 1.25rem" }}>
          <div style={{ textAlign: "center" }}>
            <div style={{ fontFamily: "'Cormorant', serif", fontStyle: "italic", fontSize: "11px", color: "rgba(201,168,76,0.6)" }}>Actual Balance · Trading</div>
            <div className="sa-balance-value" style={{ fontFamily: "'Playfair Display', serif", fontSize: "22px", fontWeight: 700, color: CREAM, whiteSpace: "nowrap" }}>{Math.round(totalBalance).toLocaleString()} <span style={{ fontSize: "11px", fontWeight: 600 }}>MAD</span></div>
          </div>
          <div style={{ textAlign: "center" }}>
            <div style={{ fontFamily: "'Cormorant', serif", fontStyle: "italic", fontSize: "11px", color: "rgba(201,168,76,0.6)" }}>Money In · Trading</div>
            <div className="sa-balance-value" style={{ fontFamily: "'Playfair Display', serif", fontSize: "18px", fontWeight: 700, color: "#4A7C59", whiteSpace: "nowrap" }}>+{Math.round(moneyInAll).toLocaleString()} <span style={{ fontSize: "10px", fontWeight: 600 }}>MAD</span></div>
          </div>
          <div style={{ textAlign: "center" }}>
            <div style={{ fontFamily: "'Cormorant', serif", fontStyle: "italic", fontSize: "11px", color: "rgba(201,168,76,0.6)" }}>Money Out · Trading</div>
            <div className="sa-balance-value" style={{ fontFamily: "'Playfair Display', serif", fontSize: "18px", fontWeight: 700, color: "#C0392B", whiteSpace: "nowrap" }}>−{Math.round(moneyOutAll).toLocaleString()} <span style={{ fontSize: "10px", fontWeight: 600 }}>MAD</span></div>
          </div>
        </div>

        {/* Profit targets */}
        <div className="sa-profit-grid" style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "28px", maxWidth: "560px", margin: "0 auto 1.75rem" }}>
          {[
            { label: "Daily Profit", stats: dayStats, target: dailyTarget },
            { label: "Monthly Profit", stats: monthStats, target: planSummary?.target },
            { label: "Yearly Profit", stats: yearStats, target: planSummary?.yearSurplusTarget },
          ].map(({ label, stats, target }) => {
            const hasTarget = target != null && target > 0;
            const pct = hasTarget ? Math.round((stats.net / target) * 100) : null;
            const color = stats.net >= 0 ? "#4A7C59" : "#C0392B";
            return (
              <div key={label} style={{ textAlign: "center" }}>
                <div style={{ fontFamily: "'Cormorant', serif", fontStyle: "italic", fontSize: "11px", color: "rgba(201,168,76,0.6)" }}>{label}</div>
                <div className="sa-profit-value" style={{ fontFamily: "'Playfair Display', serif", fontSize: "16px", fontWeight: 700, color, whiteSpace: "nowrap" }}>
                  {Math.round(stats.net).toLocaleString()}{hasTarget ? ` / ${Math.round(target).toLocaleString()}` : ""} <span style={{ fontSize: "10px" }}>MAD</span>
                </div>
                {hasTarget && (
                  <div style={{ marginTop: "3px", display: "flex", flexDirection: "column", alignItems: "center" }}>
                    <div style={{ height: "3px", width: "90px", background: "rgba(201,168,76,0.1)", borderRadius: "2px", overflow: "hidden" }}>
                      <div style={{ height: "100%", width: `${Math.min(100, Math.max(0, pct))}%`, background: color, transition: "width 0.7s ease" }} />
                    </div>
                    <span style={{ fontFamily: "'Cormorant', serif", fontSize: "10px", color, marginTop: "1px" }}>{pct}%</span>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Loss limit % settings */}
        <div style={{ border: "1px solid rgba(201,168,76,0.2)", borderRadius: "1px", padding: "1.25rem 1.5rem", marginBottom: "1.75rem" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px" }}>
            <span style={{ fontFamily: "'Cormorant', serif", fontSize: "10.5px", letterSpacing: "0.18em", textTransform: "uppercase", color: "rgba(201,168,76,0.65)" }}>Loss Limits · % of Total Balance</span>
            <button onClick={() => setEditingLossPcts((v) => !v)} style={{ background: "none", border: "1px solid rgba(201,168,76,0.3)", borderRadius: "1px", color: GOLD, fontSize: "10px", fontFamily: "'Cormorant', serif", padding: "4px 10px", cursor: "pointer" }}>
              {editingLossPcts ? "Done" : "✎ Change"}
            </button>
          </div>
          <div style={{ display: "flex", gap: "20px", flexWrap: "wrap" }}>
            {[["daily", "Daily", dailyLossLimit], ["weekly", "Weekly", weeklyLossLimit], ["monthly", "Monthly", monthlyLossLimit]].map(([key, label, limitMAD]) => (
              <div key={key} style={{ textAlign: "center" }}>
                <div style={{ fontFamily: "'Cormorant', serif", fontStyle: "italic", fontSize: "11px", color: "rgba(201,168,76,0.55)" }}>{label}</div>
                {editingLossPcts ? (
                  <input
                    type="number" step="0.5" defaultValue={lossPcts[key]}
                    onBlur={(e) => saveLossPcts({ ...lossPcts, [key]: Math.max(0, parseFloat(e.target.value) || 0) })}
                    style={{ width: "70px", textAlign: "center", background: "rgba(250,248,243,0.03)", border: "1px solid rgba(201,168,76,0.3)", borderRadius: "1px", color: CREAM, fontFamily: "'Playfair Display', serif", fontSize: "14px", padding: "4px" }}
                  />
                ) : (
                  <div style={{ fontFamily: "'Playfair Display', serif", fontSize: "15px", fontWeight: 700, color: CREAM }}>{lossPcts[key]}%</div>
                )}
                <div style={{ fontFamily: "'Cormorant', serif", fontSize: "10px", color: "rgba(201,168,76,0.45)", marginTop: "2px" }}>≈ {limitMAD.toLocaleString()} MAD</div>
              </div>
            ))}
          </div>
        </div>

        {/* Checklist */}
        <div style={{ border: "1px solid rgba(201,168,76,0.2)", borderRadius: "1px", padding: "1.25rem 1.5rem" }}>
          <div style={{ fontFamily: "'Cormorant', serif", fontSize: "10.5px", letterSpacing: "0.18em", textTransform: "uppercase", color: "rgba(201,168,76,0.65)", marginBottom: "14px" }}>Checklist</div>
          <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
            {checklist.map((c, i) => (
              <div key={i} onClick={c.manualKey ? () => toggleManualCheck(c.manualKey) : undefined} style={{
                padding: "4px 10px", textAlign: "center",
                border: `1px solid ${!c.available ? "rgba(201,168,76,0.12)" : c.checked ? "rgba(74,124,89,0.3)" : "rgba(192,57,43,0.25)"}`,
                background: !c.available ? "rgba(201,168,76,0.02)" : c.checked ? "rgba(74,124,89,0.05)" : "rgba(192,57,43,0.04)",
                borderRadius: "1px", opacity: c.available ? 1 : 0.5,
                cursor: c.manualKey ? "pointer" : "default",
              }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: "10px" }}>
                  <span style={{ fontSize: "12px", flexShrink: 0, color: !c.available ? "rgba(201,168,76,0.4)" : c.checked ? "#4A7C59" : "#C0392B" }}>
                    {!c.available ? "—" : c.checked ? "✓" : "✕"}
                  </span>
                  <span style={{ fontFamily: "'Cormorant', serif", fontStyle: "italic", fontWeight: 600, fontSize: "12.5px", background: "linear-gradient(160deg, #F5D98B 0%, #C9A84C 45%, #7A5C0A 100%)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent", backgroundClip: "text" }}>{c.label}</span>
                  {!c.available && <span style={{ fontFamily: "'Cormorant', serif", fontSize: "10px", color: "rgba(201,168,76,0.4)" }}>data unavailable</span>}
                </div>
                {c.available && c.target !== undefined && (
                  <div style={{ marginTop: "1px", display: "flex", flexDirection: "column", alignItems: "center" }}>
                    <div style={{ height: "3px", width: "180px", background: "rgba(201,168,76,0.1)", borderRadius: "2px", overflow: "hidden" }}>
                      <div style={{ height: "100%", width: `${Math.min(100, Math.max(0, c.pct))}%`, background: c.checked ? "#4A7C59" : "#C0392B", transition: "width 0.7s ease" }} />
                    </div>
                    <span style={{ fontFamily: "'Cormorant', serif", fontSize: "10.5px", color: c.checked ? "#4A7C59" : "#C0392B", whiteSpace: "nowrap", marginTop: "1px" }}>
                      {c.target !== null
                        ? <>{Math.round(c.value).toLocaleString()}/{Math.round(c.target).toLocaleString()} MAD · {c.pct}%</>
                        : <>{c.value >= 0 ? "+" : ""}{Math.round(c.value).toLocaleString()} MAD</>
                      }
                    </span>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </>
    </div>
  );
}

const GOLD = "#C9A84C";
const GOLD_LIGHT = "#F5D98B";
const INK = "#050300";
const CREAM = "#FAF8F3";

/* ── Theme system (ported from Companion) — only the BACKGROUND changes;
   gold/cream text stays constant. "Mood (Auto)" reads Companion's daily
   mood-character pick from the shared cloud store and derives a matching
   background from that character's aura color — same day-key logic as
   Companion (both apps share the "2026-07-22" start date), so the two
   apps land on the same mood for the same day. No "Sun"/light preset —
   Finances has no light-mode text system to support it. */
const MOOD_AURA_BY_ID = {
  king: "#F5D98B", warrior: "#C0392B", monk: "#4A7C59", hustler: "#D98E34",
  wildcard: "#B285D9", ghost: "#8FA3B8", charmer: "#E85D9C", storm: "#5B7FE8",
};
function themeDayKey() {
  const start = new Date("2026-07-22"); start.setHours(0, 0, 0, 0);
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const dayNum = Math.max(1, Math.floor((today - start) / 86400000) + 1);
  return `d${String(dayNum).padStart(2, "0")}`;
}
function hexToHsl(hex) {
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let h = 0, s = 0;
  const l = (max + min) / 2;
  const d = max - min;
  if (d !== 0) {
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r: h = (g - b) / d + (g < b ? 6 : 0); break;
      case g: h = (b - r) / d + 2; break;
      default: h = (r - g) / d + 4;
    }
    h /= 6;
  }
  return { h: h * 360, s: s * 100, l: l * 100 };
}
function hslToRgb(h, s, l) {
  h /= 360; s /= 100; l /= 100;
  if (s === 0) { const v = Math.round(l * 255); return [v, v, v]; }
  const hue2rgb = (p, q, t) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return [
    Math.round(hue2rgb(p, q, h + 1 / 3) * 255),
    Math.round(hue2rgb(p, q, h) * 255),
    Math.round(hue2rgb(p, q, h - 1 / 3) * 255),
  ];
}
function deriveMoodBackground(auraHex) {
  const { h, s } = hexToHsl(auraHex);
  const sat = Math.max(s, 35);
  const stops = [
    { l: 9, pos: 0 }, { l: 17, pos: 35 }, { l: 8, pos: 65 }, { l: 4, pos: 100 },
  ];
  const rgbStops = stops.map(st => ({ ...st, rgb: hslToRgb(h, sat, st.l) }));
  const toHex = (v) => v.toString(16).padStart(2, "0");
  return `linear-gradient(135deg, ${rgbStops.map(st => `#${st.rgb.map(toHex).join("")} ${st.pos}%`).join(", ")})`;
}
const THEME_REDBROWN = "linear-gradient(135deg, #2C0A0A 0%, #1A0A08 30%, #2E1008 60%, #1C0606 100%)";
const THEME_GTA5 = "linear-gradient(135deg, #4A2411 0%, #6B3410 30%, #2B1440 65%, #10081F 100%)";
const THEME_GTA6 = "linear-gradient(135deg, #2B0B3D 0%, #5C1257 35%, #1B0A38 65%, #0D0420 100%)";
const THEME_SANANDREAS = "linear-gradient(135deg, #1B2E0A 0%, #2E4D0F 30%, #4A2E0A 65%, #1A0F05 100%)";
const THEME_DUBAI = "linear-gradient(135deg, #2A1F0A 0%, #4A3410 30%, #1F1508 65%, #0D0904 100%)";
const THEME_MIAMI = "linear-gradient(135deg, #0A3D3D 0%, #0F5C5C 30%, #4D1F3D 65%, #1F0A1A 100%)";
const THEME_WC2014 = "linear-gradient(135deg, #003D2E 0%, #00523D 30%, #002B4D 65%, #001220 100%)";
const THEME_NOSTALGIA2014 = "linear-gradient(135deg, #3D2B1F 0%, #5C4530 30%, #2E2015 65%, #150F0A 100%)";
const THEME_FOCUS = "linear-gradient(135deg, #1A1D1F 0%, #14171A 30%, #0F1113 65%, #0A0B0D 100%)";
const THEME_ORIGINAL = INK;
const THEME_PRESETS = [
  { id: "mood", label: "Mood (Auto)" },
  { id: "original", label: "Original" },
  { id: "redbrown", label: "Redbrown" },
  { id: "gta5", label: "GTA V" },
  { id: "gta6", label: "GTA VI" },
  { id: "sanandreas", label: "San Andreas" },
  { id: "dubai", label: "Dubai" },
  { id: "miami", label: "Miami" },
  { id: "wc2014", label: "2014 World Cup" },
  { id: "nostalgia2014", label: "2014 Nostalgia" },
  { id: "focus", label: "Focus Mode" },
];
function resolveBackgroundTheme(themeChoice, todayMoodAura) {
  if (themeChoice === "original") return THEME_ORIGINAL;
  if (themeChoice === "gta5") return THEME_GTA5;
  if (themeChoice === "gta6") return THEME_GTA6;
  if (themeChoice === "sanandreas") return THEME_SANANDREAS;
  if (themeChoice === "dubai") return THEME_DUBAI;
  if (themeChoice === "miami") return THEME_MIAMI;
  if (themeChoice === "wc2014") return THEME_WC2014;
  if (themeChoice === "nostalgia2014") return THEME_NOSTALGIA2014;
  if (themeChoice === "focus") return THEME_FOCUS;
  if (themeChoice === "mood") {
    if (todayMoodAura) return deriveMoodBackground(todayMoodAura);
    return THEME_REDBROWN;
  }
  return THEME_REDBROWN;
}
const LS_KEY = "sa_finances_v1";
const CURRENCY = "MAD";
const INVEST_PCT = 0.8;

/* ─── Shared Supabase sync (same table as the main Special Ashraf app) ─── */
const SUPABASE_URL = "https://lvqrylyxfwtslxchiots.supabase.co";
const SUPABASE_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imx2cXJ5bHl4Znd0c2x4Y2hpb3RzIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzk3MTI2MzAsImV4cCI6MjA5NTI4ODYzMH0.9_1tRNxna6FmiIru8fPbXpDv1njf12gC1EsITTfGzBg";

async function cloudLoad(key) {
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/ashraf_data?key=eq.${key}&select=value`, {
      headers: { "apikey": SUPABASE_KEY, "Authorization": `Bearer ${SUPABASE_KEY}` },
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (data && data[0]) return JSON.parse(data[0].value);
    return null;
  } catch { return null; }
}
async function cloudSave(key, val) {
  try {
    await fetch(`${SUPABASE_URL}/rest/v1/ashraf_data?on_conflict=key`, {
      method: "POST",
      headers: {
        "apikey": SUPABASE_KEY,
        "Authorization": `Bearer ${SUPABASE_KEY}`,
        "Content-Type": "application/json",
        "Prefer": "resolution=merge-duplicates",
      },
      body: JSON.stringify({ key, value: JSON.stringify(val) }),
    });
  } catch { /* silent — local copy still saved */ }
}

// Mirrors the main app's GOALS_2026 names, so a spend here can be linked to
// a goal there — The Process reads this same "sa_finances_v1" cloud record
// and sums "out" transactions whose linkedGoal matches a goal's name.
const TX_TYPES_KEY_IN = "sa_tx_types_in";
const TX_TYPES_KEY_OUT = "sa_tx_types_out";
const DEFAULT_TX_TYPES_IN = ["Trading", "Business", "Family", "Other"];
const DEFAULT_TX_TYPES_OUT = ["Trading", "Shopping", "Bills", "Transport", "Loan", "Other"];

const LINKABLE_2026_GOALS = [
  "Special Ashraf Self-Date", '"Special" Necklace', '"77" Necklace', "Ramadan Vibes", "Ramadan Food",
  "Special Ashraf Jerseys 1", "Special Ashraf Caps 1", "300$ Wealth", "Special Ashraf Clothes 1",
  "Casque OR Airpods", "Amine Tsubasa", "Solo Night Vibes", "PS4/PS5 - FC26 - Ecran*",
  "Late Night Dates. (For You, Golf, Michlifen, Trips)", "Sell The Tracker Online", "750$ Wealth.",
  "12 000MAD Lwalida", "Crest 3D", "My Girl", "My Girl Date", "Weekend Solo-Trip",
  "Special Ashraf Clothes 2", "Special Ashraf Caps 2", "Special Ashraf Shoes 1",
  "my F50 & my Brazuca & my Trionda", "200$ Lwalida", "Money Giveaway", "1K$ Wealth", "Funded Account",
  "1,5K$ Wealth.", "Special Ashraf Clothes 3", "Special Ashraf Caps 3", "Special Ashraf Jerseys 2",
  "Special Ashraf Shoes 2", "Permis", "2K$ Wealth.", "20 000MAD Lwalid.", "Special Ashraf Clothes 4",
  "Special Ashraf Caps 4", "Special Ashraf Jerseys 3", "2,5K$ Wealth.",
];

/* ─── Safe storage (works in browser + falls back in sandboxed previews) ─── */
const store = {
  load() {
    try { const r = localStorage.getItem(LS_KEY); return r ? JSON.parse(r) : null; } catch { return null; }
  },
  save(data) {
    try { localStorage.setItem(LS_KEY, JSON.stringify(data)); } catch { }
  },
};

/* ─── Date helpers ─── */
const todayKey = () => new Date().toISOString().slice(0, 10);
const dKey = (d) => d.toISOString().slice(0, 10);
const daysAgo = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return d; };
const monthKey = () => new Date().toISOString().slice(0, 7);

const fmt = (n) => {
  const sign = n < 0 ? "−" : "";
  const abs = Math.abs(n);
  return sign + abs.toLocaleString("en-US", { minimumFractionDigits: abs % 1 ? 2 : 0, maximumFractionDigits: 2 });
};

/* ─── Fonts + global ─── */
function GlobalStyle({ bg }) {
  useEffect(() => {
    let tag = document.querySelector('meta[name="viewport"]');
    if (!tag) {
      tag = document.createElement("meta");
      tag.name = "viewport";
      document.head.appendChild(tag);
    }
    tag.content = "width=device-width, initial-scale=1, maximum-scale=1, viewport-fit=cover";
  }, []);

  return (
    <style>{`
      @import url('https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,400;0,500;0,600;0,700;1,400&family=Cormorant:ital,wght@0,400;0,500;0,600;1,400;1,500&family=Cinzel:wght@400;500;600;700;900&family=Bodoni+Moda:opsz,wght@6..96,400..900&display=swap');
      * { box-sizing: border-box; margin: 0; padding: 0; }
      html, body { overscroll-behavior-x: none; }
      html, body, #root { min-height: 100%; background: ${bg}; background-attachment: fixed; scrollbar-width: none; -ms-overflow-style: none; }
      * { scrollbar-width: none; -ms-overflow-style: none; }
      ::-webkit-scrollbar { display: none; width: 0; height: 0; }
      input, textarea, button { font-family: inherit; outline: none; -webkit-tap-highlight-color: transparent; }
      * { -webkit-tap-highlight-color: transparent; }
      input::placeholder, textarea::placeholder { color: rgba(250,248,243,0.25); font-style: italic; }
      .sa-lux-input::placeholder { color: rgba(221,182,78,0.38); text-shadow: none; }
      .sa-lux-input::-webkit-outer-spin-button, .sa-lux-input::-webkit-inner-spin-button { -webkit-appearance: none; margin: 0; }
      .sa-lux-input[type=number] { -moz-appearance: textfield; }
      body, .sa-container { -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; }
      input, textarea { -webkit-user-select: text; user-select: text; }
      input[type="number"] { -moz-appearance: textfield; }
      input[type="number"]::-webkit-inner-spin-button,
      input[type="number"]::-webkit-outer-spin-button { -webkit-appearance: none; margin: 0; }
      @keyframes saStepIn { from { opacity: 0; transform: translateX(28px) scale(0.985); filter: blur(2px); } to { opacity: 1; transform: translateX(0) scale(1); filter: blur(0); } }
      @keyframes saStepOut { from { opacity: 1; transform: translateX(0) scale(1); } to { opacity: 0; transform: translateX(-28px) scale(0.985); filter: blur(2px); } }
      @keyframes saRecorded { 0% { opacity: 0; transform: scale(0.6); } 45% { opacity: 1; transform: scale(1.08); } 70% { transform: scale(0.98); } 100% { opacity: 1; transform: scale(1); } }
      @keyframes saShakeX { 0%,100% { transform: translateX(0); } 20%,60% { transform: translateX(-6px); } 40%,80% { transform: translateX(6px); } }
      @keyframes saFadeUp { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: translateY(0); } }
      @keyframes saDiamond { from { transform: rotate(0deg) scale(0.6); opacity: 0; } to { transform: rotate(45deg) scale(1); opacity: 1; } }
      @keyframes saGlowPulse { 0%,100% { opacity: 0.5; } 50% { opacity: 1; } }
      @keyframes saShimmer { 0% { background-position: 0% center; } 100% { background-position: -300% center; } }
      .sa-gold-shimmer {
        background: linear-gradient(100deg, #3D2B06 0%, #6B4E0A 12%, #8B6914 22%, #6B4E0A 32%, #3D2B06 42%, #6B4E0A 54%, #A8842E 64%, #6B4E0A 74%, #3D2B06 84%, #6B4E0A 92%, #3D2B06 100%);
        background-size: 300% auto;
        -webkit-background-clip: text;
        -webkit-text-fill-color: transparent;
        background-clip: text;
        animation: saShimmer 30s linear infinite;
      }
      @media (prefers-reduced-motion: reduce) { * { animation: none !important; transition: none !important; } }

      /* ── Mobile ── */
      @media (max-width: 600px) {
        .sa-container { padding: 0 calc(14px + env(safe-area-inset-right)) calc(116px + env(safe-area-inset-bottom)) calc(14px + env(safe-area-inset-left)) !important; }
        .sa-header { padding: calc(28px + env(safe-area-inset-top)) 0 20px !important; }
        .sa-eyebrow { font-size: 9px !important; letter-spacing: 0.32em !important; }
        .sa-nav {
          gap: 4px !important; flex-wrap: nowrap !important; width: 100% !important;
          position: fixed !important; bottom: 0 !important; left: 0 !important; right: 0 !important;
          margin-bottom: 0 !important; z-index: 50 !important;
          background: radial-gradient(ellipse at 20% 0%, rgba(201,168,76,0.06) 0%, transparent 55%), radial-gradient(ellipse at 85% 100%, rgba(201,168,76,0.05) 0%, transparent 50%), ${bg} !important;
          background-attachment: fixed !important;
          backdrop-filter: blur(12px) !important; -webkit-backdrop-filter: blur(12px) !important;
          padding: 6px calc(4px + env(safe-area-inset-right)) calc(6px + env(safe-area-inset-bottom)) calc(4px + env(safe-area-inset-left)) !important;
        }
        .sa-nav-btn { flex: 1 1 0 !important; padding: 6px 4px !important; font-size: 9.5px !important; letter-spacing: 0.02em !important; white-space: nowrap !important; border: none !important; border-bottom: none !important; -webkit-appearance: none !important; appearance: none !important; }
        .sa-topbar {
          display: block !important;
          position: fixed !important; top: 0 !important; left: 0 !important; right: 0 !important;
          height: env(safe-area-inset-top) !important;
          background: rgba(5,3,0,0.96) !important;
          backdrop-filter: blur(12px) !important; -webkit-backdrop-filter: blur(12px) !important;
          z-index: 50 !important;
        }
        .sa-balance-section { padding: 26px 16px 22px !important; margin-bottom: 16px !important; }
        .sa-dash .sa-balance-section { padding: 14px 10px !important; margin-bottom: 0 !important; }
        .sa-dash-grid { gap: 10px !important; margin-bottom: 10px !important; }
        .sa-dash-tiles { grid-template-columns: 1fr 1fr !important; }
        .sa-split-grid { gap: 10px !important; margin-bottom: 16px !important; }
        .sa-split-card { padding: 18px 18px 16px !important; }
        .sa-period-grid { gap: 10px !important; margin-bottom: 18px !important; }
        .sa-flow-section { padding: 18px 16px 12px !important; }
        .sa-form-section { padding: 18px 16px 16px !important; margin-bottom: 22px !important; }
        .sa-form-row { flex-direction: column !important; }
        .sa-form-row > div { flex: 1 1 auto !important; min-width: 0 !important; width: 100% !important; }
        .sa-ledger-row { flex-wrap: wrap !important; gap: 6px 10px !important; padding: 12px 14px !important; }
        .sa-ledger-amt { font-size: 16px !important; }
        .sa-plan-header { flex-direction: column !important; align-items: flex-start !important; gap: 10px !important; }
        .sa-plan-grid { gap: 10px !important; }
        .sa-plan-card { padding: 18px 18px 16px !important; }
        .sa-plan-achieved { padding: 26px 16px 22px !important; }
        .sa-yearly-split { flex-direction: column !important; gap: 20px !important; }
        .sa-yearly-split > div { flex: 0 1 auto !important; }
        .sa-yearly-divider { width: 100% !important; height: 1px !important; margin: 0 auto !important; }
        .sa-filter-row { gap: 6px !important; }
        .sa-icon-btn { width: 32px !important; height: 34px !important; font-size: 13px !important; }
        .sa-flow-filter-group { flex: 1 1 0 !important; min-width: 0 !important; }
        .sa-flow-filter-btn { flex: 1 1 0 !important; padding: 8px 4px !important; font-size: 9.5px !important; letter-spacing: 0.02em !important; white-space: nowrap !important; }
        .sa-profit-grid { gap: 6px !important; }
        .sa-profit-value { font-size: 11px !important; }
        .sa-profit-value span { font-size: 8px !important; }
        .sa-balance-grid { gap: 6px !important; }
        .sa-balance-value { font-size: 15px !important; }
        .sa-balance-value span { font-size: 8.5px !important; }
      }
    `}</style>
  );
}

/* ─── Ornamental background ─── */
function LuxuryBg({ bg }) {
  return (
    <div style={{ position: "fixed", inset: 0, pointerEvents: "none", zIndex: 0 }}>
      <div style={{ position: "absolute", inset: 0, background: `radial-gradient(ellipse at 20% 0%, rgba(201,168,76,0.06) 0%, transparent 55%), radial-gradient(ellipse at 85% 100%, rgba(201,168,76,0.05) 0%, transparent 50%), ${bg}` }} />
      {/* Frame lines */}
      <div style={{ position: "absolute", top: 0, left: 0, right: 0, height: "2px", background: `linear-gradient(90deg, transparent, ${GOLD} 30%, ${GOLD_LIGHT} 50%, ${GOLD} 70%, transparent)` }} />
      <div style={{ position: "absolute", bottom: 0, left: 0, right: 0, height: "1px", background: "linear-gradient(90deg, transparent, rgba(201,168,76,0.4) 50%, transparent)" }} />
      {/* Corner marks */}
      {[["12px", "12px", "0,10 0,0 10,0"], ["12px", null, "10,0 20,0 20,10"], [null, "12px", "0,10 0,20 10,20"], [null, null, "10,20 20,20 20,10"]].map(([top, left, pts], i) => (
        <svg key={i} width="20" height="20" style={{ position: "absolute", top: top || "auto", bottom: top ? "auto" : "12px", left: left || "auto", right: left ? "auto" : "12px", opacity: 0.5 }}>
          <polyline points={pts} fill="none" stroke={GOLD} strokeWidth="1.5" />
        </svg>
      ))}
    </div>
  );
}

function PeriodChip({ label, net, inAmt, outAmt }) {
  const pos = net > 0, neg = net < 0;
  return (
    <div style={{
      border: "1px solid rgba(201,168,76,0.18)", borderRadius: "1px",
      padding: "16px 18px 14px", position: "relative", overflow: "hidden",
      background: "linear-gradient(160deg, rgba(201,168,76,0.045) 0%, transparent 60%)",
    }}>
      <div style={{ position: "absolute", top: 0, left: 0, width: "22px", height: "1.5px", background: GOLD, opacity: 0.7 }} />
      <div style={{ fontFamily: "'Cormorant', serif", fontSize: "11px", letterSpacing: "0.22em", textTransform: "uppercase", color: "rgba(201,168,76,0.75)", marginBottom: "8px" }}>{label}</div>
      <div style={{
        fontFamily: "'Playfair Display', serif", fontSize: "22px", fontWeight: 600,
        ...(pos
          ? {
              background: "linear-gradient(160deg, #F5D98B 0%, #C9A84C 45%, #7A5C0A 100%)",
              WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent", backgroundClip: "text",
            }
          : { color: neg ? "rgba(250,248,243,0.85)" : "rgba(250,248,243,0.45)" }),
      }}>
        {pos ? "+" : ""}{fmt(net)} <span style={{ fontSize: "11px", fontFamily: "'Cormorant', serif", letterSpacing: "0.1em", color: "rgba(201,168,76,0.6)" }}>{CURRENCY}</span>
      </div>
      <div style={{ display: "flex", gap: "12px", marginTop: "7px" }}>
        <span style={{ fontFamily: "'Cormorant', serif", fontSize: "12.5px", color: "rgba(201,168,76,0.8)" }}>▲ {fmt(inAmt)}</span>
        <span style={{ fontFamily: "'Cormorant', serif", fontSize: "12.5px", color: "rgba(250,248,243,0.45)" }}>▼ {fmt(outAmt)}</span>
      </div>
    </div>
  );
}

/* ─── 14-day flow sparkline ─── */
function FlowChart({ txs }) {
  const days = useMemo(() => {
    const out = [];
    for (let i = 13; i >= 0; i--) {
      const key = dKey(daysAgo(i));
      let net = 0;
      txs.forEach((t) => { if (t.date === key) net += t.type === "in" ? t.amount : -t.amount; });
      out.push({ key, net });
    }
    return out;
  }, [txs]);

  const [hover, setHover] = useState(null);
  const max = Math.max(...days.map((d) => Math.abs(d.net)), 1);
  const W = 640, H = 120, mid = H / 2;
  const bw = W / 14;

  return (
    <div style={{ position: "relative" }}>
      <svg viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", display: "block" }} onMouseLeave={() => setHover(null)}>
        <line x1="0" y1={mid} x2={W} y2={mid} stroke="rgba(201,168,76,0.25)" strokeWidth="1" strokeDasharray="3 4" />
        {days.map((d, i) => {
          const h = Math.abs(d.net) / max * (mid - 10);
          const isHov = hover === i;
          return (
            <g key={d.key} onMouseEnter={() => setHover(i)}>
              <rect x={i * bw} y={0} width={bw} height={H} fill="transparent" />
              {d.net !== 0 && (
                <rect
                  x={i * bw + bw * 0.28} width={bw * 0.44}
                  y={d.net > 0 ? mid - h : mid}
                  height={Math.max(h, 2)}
                  fill={GOLD}
                  opacity={d.net > 0 ? (isHov ? 1 : 0.85) : (isHov ? 0.55 : 0.32)}
                  style={{ transition: "opacity 0.2s" }}
                />
              )}
              {d.net === 0 && <circle cx={i * bw + bw / 2} cy={mid} r="1.5" fill="rgba(201,168,76,0.3)" />}
            </g>
          );
        })}
      </svg>
      {hover !== null && (
        <div style={{
          position: "absolute", top: "-8px", left: `${(hover + 0.5) / 14 * 100}%`, transform: "translateX(-50%)",
          background: "rgba(5,3,0,0.95)", border: "1px solid rgba(201,168,76,0.4)", borderRadius: "1px",
          padding: "5px 10px", whiteSpace: "nowrap", pointerEvents: "none",
        }}>
          <span style={{ fontFamily: "'Cormorant', serif", fontSize: "12px", color: "rgba(250,248,243,0.6)", marginRight: "8px" }}>
            {new Date(days[hover].key + "T00:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric" })}
          </span>
          <span style={{ fontFamily: "'Playfair Display', serif", fontSize: "13px", color: days[hover].net >= 0 ? GOLD_LIGHT : "rgba(250,248,243,0.8)" }}>
            {days[hover].net > 0 ? "+" : ""}{fmt(days[hover].net)}
          </span>
        </div>
      )}
    </div>
  );
}

function ThemePickerPanel({ current, onSelect, onClose }) {
  return (
    <div
      onClick={onClose}
      style={{
        position: "fixed", inset: 0, zIndex: 200,
        background: "rgba(0,0,0,0.6)", backdropFilter: "blur(6px)",
        display: "flex", alignItems: "center", justifyContent: "center",
        padding: "24px",
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          background: INK, border: "1px solid rgba(201,168,76,0.35)", borderRadius: "1px",
          boxShadow: "0 20px 60px rgba(0,0,0,0.6)",
          padding: "22px 18px", width: "100%", maxWidth: "230px", textAlign: "center",
        }}
      >
        <div style={{ fontFamily: "'Playfair Display', serif", fontSize: "12px", letterSpacing: "0.2em", fontWeight: 700, color: GOLD, textTransform: "uppercase", marginBottom: "14px" }}>Theme</div>
        <div style={{ display: "flex", flexDirection: "column", gap: "7px", maxHeight: "260px", overflowY: "auto" }}>
          {THEME_PRESETS.map((p) => (
            <div
              key={p.id}
              onClick={() => { onSelect(p.id); onClose(); }}
              style={{
                display: "flex", alignItems: "center", justifyContent: "center",
                padding: "9px 12px", borderRadius: "1px", cursor: "pointer", flexShrink: 0,
                background: current === p.id ? "rgba(201,168,76,0.18)" : "rgba(201,168,76,0.05)",
                border: current === p.id ? "1px solid rgba(201,168,76,0.55)" : "1px solid rgba(201,168,76,0.18)",
              }}
            >
              <span style={{ fontFamily: "'Playfair Display', serif", fontSize: "12px", fontWeight: 700, color: current === p.id ? GOLD_LIGHT : "rgba(201,168,76,0.75)" }}>{p.label}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ═══════════════════════ APP ═══════════════════════ */
export default function App() {
  const [tab, setTab] = useState("dashboard");
  const [fin, setFin] = useState(() => store.load() || { txs: [] });
  const loaded = useRef(false);
  const [cloudReady, setCloudReady] = useState(false);

  const [themeChoice, setThemeChoiceRaw] = useState(() => {
    try { return localStorage.getItem("sa_theme_choice") || "mood"; } catch { return "mood"; }
  });
  const [themePanelOpen, setThemePanelOpen] = useState(false);
  const [todayMoodAura, setTodayMoodAura] = useState(null);
  const setThemeChoice = (choice) => {
    setThemeChoiceRaw(choice);
    try { localStorage.setItem("sa_theme_choice", choice); } catch { }
    cloudSave("sa_theme_choice", choice);
  };
  useEffect(() => {
    cloudLoad("sa_theme_choice").then((saved) => {
      if (saved) {
        setThemeChoiceRaw(saved);
        try { localStorage.setItem("sa_theme_choice", saved); } catch { }
      }
    });
    // Reads Companion's daily mood-character pick from the shared cloud
    // store so "Mood (Auto)" matches it here too.
    cloudLoad("sa_mood_character").then((chars) => {
      const charId = chars && chars[themeDayKey()];
      if (charId && MOOD_AURA_BY_ID[charId]) setTodayMoodAura(MOOD_AURA_BY_ID[charId]);
    });
  }, []);
  const resolvedBg = resolveBackgroundTheme(themeChoice, todayMoodAura);

  // ── The Plan — mirrors this month's target/Earned figures from the main
  // app's Special Ashraf Finances Money page (The Process). We don't have
  // access to that codebase's goal/ledger logic here, so the main app
  // publishes a small summary to a shared key and we just read it. ──
  const PLAN_SUMMARY_KEY = "sa_finance_plan_current_month";
  const [planSummary, setPlanSummary] = useState(() => {
    try { const r = localStorage.getItem(PLAN_SUMMARY_KEY); return r ? JSON.parse(r) : null; } catch { return null; }
  });
  const [refreshingPlan, setRefreshingPlan] = useState(false);
  // Trading hours — published by the main app: the Trading tab's planned hours per month
  // and the real "Learn Trading" hours per day.
  const TRADING_HOURS_KEY = "sa_trading_hours";
  const [tradingHours, setTradingHours] = useState(() => {
    try { const r = localStorage.getItem(TRADING_HOURS_KEY); return r ? JSON.parse(r) : null; } catch { return null; }
  });
  // Money Score — Overall + Discipline on time (published by the main app's dashboard) + trading hours.
  const MONEY_INPUTS_KEY = "sa_money_score_inputs", MONEY_COEFFS_KEY = "sa_money_score_coeffs";
  const [moneyInputs, setMoneyInputs] = useState(() => {
    try { const r = localStorage.getItem(MONEY_INPUTS_KEY); return r ? JSON.parse(r) : null; } catch { return null; }
  });
  const [moneyCoeffs, setMoneyCoeffs] = useState(() => {
    try { const r = localStorage.getItem(MONEY_COEFFS_KEY); return r ? JSON.parse(r) : { hours: 2, overall: 1, discipline: 1 }; } catch { return { hours: 2, overall: 1, discipline: 1 }; }
  });
  const [editingCoeffs, setEditingCoeffs] = useState(false);
  const [moneyPanelOpen, setMoneyPanelOpen] = useState(false);
  const saveMoneyCoeffs = (next) => { setMoneyCoeffs(next); try { localStorage.setItem(MONEY_COEFFS_KEY, JSON.stringify(next)); } catch { } cloudSave(MONEY_COEFFS_KEY, next); };
  useEffect(() => { cloudLoad(MONEY_COEFFS_KEY).then((r) => { if (r && typeof r === "object") { setMoneyCoeffs(r); try { localStorage.setItem(MONEY_COEFFS_KEY, JSON.stringify(r)); } catch { } } }); }, []);
  const pullTradingHours = () => Promise.all([
    cloudLoad(TRADING_HOURS_KEY).then((remote) => {
      if (remote) { setTradingHours(remote); try { localStorage.setItem(TRADING_HOURS_KEY, JSON.stringify(remote)); } catch { } }
    }),
    cloudLoad(MONEY_INPUTS_KEY).then((remote) => {
      if (remote) { setMoneyInputs(remote); try { localStorage.setItem(MONEY_INPUTS_KEY, JSON.stringify(remote)); } catch { } }
    }),
  ]);
  useEffect(() => {
    const id = setInterval(pullTradingHours, 60000);
    const onVis = () => { if (document.visibilityState === "visible") pullTradingHours(); };
    document.addEventListener("visibilitychange", onVis);
    return () => { clearInterval(id); document.removeEventListener("visibilitychange", onVis); };
  }, []);
  // Pulls both this app's own transaction log AND the main app's published
  // plan summary from the cloud in one go — one button, both refreshed.
  const refreshFromMainApp = () => {
    setRefreshingPlan(true);
    Promise.all([
      pullTradingHours(),
      cloudLoad(PLAN_SUMMARY_KEY).then((remote) => {
        if (remote) {
          setPlanSummary(remote);
          try { localStorage.setItem(PLAN_SUMMARY_KEY, JSON.stringify(remote)); } catch { }
        }
      }),
      cloudLoad(LS_KEY).then((remote) => {
        if (remote && Array.isArray(remote.txs)) {
          setFin(remote);
          store.save(remote);
        }
      }),
    ]).finally(() => setRefreshingPlan(false));
  };
  useEffect(() => { refreshFromMainApp(); }, []);

  useEffect(() => {
    cloudLoad(LS_KEY).then((remote) => {
      if (remote && Array.isArray(remote.txs)) {
        setFin(remote);
        store.save(remote);
      }
      setCloudReady(true);
    });
  }, []);

  useEffect(() => {
    if (!loaded.current) { loaded.current = true; return; }
    store.save(fin);
    if (cloudReady) cloudSave(LS_KEY, fin);
  }, [fin, cloudReady]);

  /* ─── Capital — set in the main app (The Process → Special Ashraf
     Finances), read-only here. Added on top of the running transaction
     total but NEVER counted as money in or out: every in/out/net figure
     below still comes purely from txs. If every transaction is deleted,
     the balance floor is this capital, not 0. ─── */
  const CAPITAL_KEY = "sa_capital";
  const [capital, setCapital] = useState(() => {
    try { const r = localStorage.getItem(CAPITAL_KEY); return r ? parseFloat(r) || 0 : 0; } catch { return 0; }
  });
  useEffect(() => {
    const pull = () => cloudLoad(CAPITAL_KEY).then((remote) => {
      if (typeof remote === "number") {
        setCapital(remote);
        try { localStorage.setItem(CAPITAL_KEY, String(remote)); } catch { }
      }
    });
    pull();
    const iv = setInterval(pull, 60000);
    return () => clearInterval(iv);
  }, []);

  /* ─── Derived ─── */
  const txs = fin.txs;
  const txsBalance = useMemo(() => txs.reduce((a, t) => a + (t.type === "in" ? t.amount : -t.amount), 0), [txs]);
  const balance = capital + txsBalance;
  const invested = balance > 0 ? balance * INVEST_PCT : 0;
  const toSpend = balance > 0 ? balance * (1 - INVEST_PCT) : Math.max(balance, 0);

  const period = (filterFn) => {
    let inAmt = 0, outAmt = 0;
    txs.forEach((t) => { if (filterFn(t)) { if (t.type === "in") inAmt += t.amount; else outAmt += t.amount; } });
    return { inAmt, outAmt, net: inAmt - outAmt };
  };
  const tk = todayKey(), wk7 = dKey(daysAgo(6)), mk = monthKey();
  const pToday = period((t) => t.date === tk);
  const p7 = period((t) => t.date >= wk7);
  const pMonth = period((t) => t.date.startsWith(mk));
  const pAll = period(() => true);

  // ── Working days (Mon–Fri) left in the current month, today counted as
  // still remaining if it's itself a weekday. Computed first since Daily
  // Target now divides by this real count instead of a flat 20. ──
  const workingDaysLeft = (() => {
    const now = new Date();
    const year = now.getFullYear(), month = now.getMonth();
    const lastDay = new Date(year, month + 1, 0).getDate();
    let count = 0;
    for (let d = now.getDate(); d <= lastDay; d++) {
      const dow = new Date(year, month, d).getDay(); // 0 Sun … 6 Sat
      if (dow >= 1 && dow <= 5) count++;
    }
    return count;
  })();

  // ── Trading only for now: what trading made (Trading in − Trading out) ──
  const isTradingTx = (t) => t.incomeType === "Trading";
  const tradingNet = (pred) => txs.reduce((a, t) => (isTradingTx(t) && pred(t) ? a + (t.type === "in" ? t.amount : -t.amount) : a), 0);
  const tradingMonth = tradingNet((t) => t.date && t.date.startsWith(mk));

  // ── Actual Target — what is still left to make this month ──
  // This Month Target − what trading already made this month. No daily quota:
  // a good day can cover a week, a red day is paid back by the next ones.
  const calDaysLeft = (() => { const n = new Date(); return new Date(n.getFullYear(), n.getMonth() + 1, 0).getDate() - n.getDate() + 1; })();
  const actualTarget = planSummary && planSummary.target != null ? planSummary.target - tradingMonth : null; // < 0 = above target
  const dailyTarget = null; // removed — kept as null for the Trading tab's Daily Profit (no daily quota)

  // ── Monthly Target — money earned this month vs This Month Target ──
  const monthlyPct = planSummary && planSummary.target > 0
    ? Math.round((tradingMonth / planSummary.target) * 100)
    : 0;
  const monthlyPctColor = monthlyPct >= 100 ? GOLD_LIGHT : monthlyPct >= 60 ? "rgba(201,168,76,0.85)" : "rgba(250,248,243,0.6)";

  // ── Yearly Target — money in during the rolling "this age" window vs
  // Total Surplus target, and actual balance vs Balance-at-End-of-Age target.
  const yearInAmt = (planSummary && planSummary.yearRangeStartISO)
    ? tradingNet((t) => t.date >= planSummary.yearRangeStartISO && t.date < planSummary.yearRangeEndISO)
    : 0;
  const yearSurplusPct = planSummary && planSummary.yearSurplusTarget > 0
    ? Math.round((yearInAmt / planSummary.yearSurplusTarget) * 100) : 0;
  const yearBalancePct = planSummary && planSummary.yearEndBalanceTarget > 0
    ? Math.round((balance / planSummary.yearEndBalanceTarget) * 100) : 0;

  const GOLD_TEXT_STYLE = { background: "linear-gradient(160deg, #F5D98B 0%, #C9A84C 45%, #7A5C0A 100%)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent", backgroundClip: "text" };
  const yearSurplusColor = yearSurplusPct >= 100 ? GOLD_LIGHT : yearSurplusPct >= 60 ? "rgba(201,168,76,0.85)" : "rgba(250,248,243,0.6)";
  const yearBalanceColor = yearBalancePct >= 100 ? GOLD_LIGHT : yearBalancePct >= 60 ? "rgba(201,168,76,0.85)" : "rgba(250,248,243,0.6)";

  // ── Spending — what Ashraf is free to spend = Special Ashraf Lifestyle (main app → Lifestyle by Age) ──
  // Not Needed: that also carries parents' programs, challenge fees, budgets. Trading losses and Sadaqah aren't spending.
  // Day and month reset at midnight.
  const spendingDayKey = todayKey();
  const isTodaySpending = (t) => t.date === spendingDayKey;
  const isLiving = (t) => t.type === "out" && t.incomeType !== "Trading" && t.incomeType !== "Sadaqah";
  const livingOut = (pred) => txs.reduce((a, t) => (isLiving(t) && pred(t) ? a + t.amount : a), 0);
  const living = planSummary?.lifestyleByMonth || null; // { "2026-11": MAD, … } every month of the plan
  const livingSum = (pred) => (living ? Object.entries(living).reduce((a, [k, v]) => (pred(k) ? a + v : a), 0) : null);
  const spendMonthKey = spendingDayKey.slice(0, 7);
  const monthLiving = living ? (living[spendMonthKey] || 0) : null;

  // Daily = what's left of this month's budget ÷ the days left (today included).
  // Today's own spending doesn't change today's amount — tomorrow's.
  const spendDaysLeft = (() => { const d = new Date(spendingDayKey + "T12:00:00"); return new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate() - d.getDate() + 1; })();
  const outToday = livingOut(isTodaySpending);
  const outMonthBeforeToday = livingOut((t) => t.date && t.date.startsWith(spendMonthKey) && t.date < spendingDayKey);
  const dailyAllowance = monthLiving != null ? Math.max(0, monthLiving - outMonthBeforeToday) / spendDaysLeft : null;

  const firstPlanMonth = living ? Object.keys(living).sort()[0] : null;
  const allTimeOut = living ? livingOut((t) => t.date && t.date.slice(0, 7) >= firstPlanMonth && t.date.slice(0, 7) <= spendMonthKey) : 0;
  const ageStart = planSummary?.yearRangeStartISO || null, ageEnd = planSummary?.yearRangeEndISO || null;
  const spendRows = [
    {
      label: "All Time",
      sub: firstPlanMonth ? `Since ${new Date(firstPlanMonth + "-01T12:00:00").toLocaleDateString("en-US", { month: "short", year: "numeric" })}` : "",
      data: living ? (() => { const allowance = livingSum((k) => k <= spendMonthKey); return { out: allTimeOut, allowance, diff: allTimeOut - allowance }; })() : null,
    },
    {
      label: "Yearly",
      sub: planSummary?.yearRangeLabel || "",
      // the whole age (July → June): every month's Lifestyle budget summed
      data: living && ageStart ? (() => { const out = livingOut((t) => t.date >= ageStart && t.date < ageEnd); const allowance = livingSum((k) => k >= ageStart.slice(0, 7) && k < ageEnd.slice(0, 7)); return { out, allowance, diff: out - allowance }; })() : null,
    },
    {
      label: "Monthly",
      sub: new Date(spendingDayKey + "T12:00:00").toLocaleDateString("en-US", { month: "long", year: "numeric" }),
      data: monthLiving != null ? (() => { const out = livingOut((t) => t.date && t.date.startsWith(spendMonthKey)); return { out, allowance: monthLiving, diff: out - monthLiving }; })() : null,
    },
    {
      label: "Daily",
      sub: new Date(spendingDayKey + "T12:00:00").toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }),
      data: dailyAllowance != null ? { out: outToday, allowance: dailyAllowance, diff: outToday - dailyAllowance } : null,
      showPct: dailyAllowance > 0 ? Math.round((outToday / dailyAllowance) * 100) : null,
    },
  ];

  // ── Trading hours ──
  // Monthly is the plan's number for the month (fixed). Daily and weekly carry what's missed:
  // daily = what's left of the month ÷ days left (today included); weekly = what's left of the
  // month at the start of the week, spread over the days left, × this week's days in the month.
  // Mastery = every hour ever done toward 10,000; average per day since the first day of work.
  const hoursData = (() => {
    if (!tradingHours || !tradingHours.doneByDay) return null;
    const pad = (n) => String(n).padStart(2, "0");
    const keyOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    const now = new Date(); now.setHours(12, 0, 0, 0);
    const today = keyOf(now), monthK = today.slice(0, 7);
    const byDay = tradingHours.doneByDay || {};
    const doneSum = (pred) => Object.entries(byDay).reduce((a, [k, v]) => (pred(k) ? a + (Number(v) || 0) : a), 0);
    const planned = Number((tradingHours.plannedByMonth || {})[monthK]) || 0;
    const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    const doneMonth = doneSum((k) => k.startsWith(monthK));
    const doneToday = Number(byDay[today]) || 0;
    // Daily
    const beforeToday = doneSum((k) => k.startsWith(monthK) && k < today);
    const daysLeft = monthEnd - now.getDate() + 1;
    const dayTarget = planned > 0 ? Math.max(0, planned - beforeToday) / daysLeft : null;
    // Weekly (Monday → Sunday, inside this month)
    const dow = (now.getDay() + 6) % 7; // 0 = Monday
    const wStartDay = Math.max(1, now.getDate() - dow);
    const wEndDay = Math.min(monthEnd, wStartDay + (6 - ((new Date(now.getFullYear(), now.getMonth(), wStartDay).getDay() + 6) % 7)));
    const wStartK = `${monthK}-${pad(wStartDay)}`;
    const beforeWeek = doneSum((k) => k.startsWith(monthK) && k < wStartK);
    const daysLeftAtWeek = monthEnd - wStartDay + 1;
    const weekTarget = planned > 0 ? Math.max(0, planned - beforeWeek) * (wEndDay - wStartDay + 1) / daysLeftAtWeek : null;
    const doneWeek = doneSum((k) => k >= wStartK && k <= today && k.startsWith(monthK));
    // Mastery
    const total = doneSum(() => true);
    const workedDays = Object.keys(byDay).filter((k) => (Number(byDay[k]) || 0) > 0).sort();
    const first = workedDays[0];
    let avg = null;
    if (first) {
      const f = new Date(first + "T12:00:00");
      const daysUpToYesterday = Math.round((now - f) / 86400000); // days before today since the first day
      const n = daysUpToYesterday + (doneToday > 0 ? 1 : 0);
      avg = n > 0 ? (total - (doneToday > 0 ? 0 : doneToday)) / n : null;
    }
    // Last 30 days (today only once it has hours), from the first day of work at most.
    let avg30 = null;
    if (first) {
      let sum = 0, n = 0;
      for (let i = 0; i < 30; i++) {
        const d = new Date(now); d.setDate(d.getDate() - i);
        const k = keyOf(d);
        if (k < first) break;
        if (i === 0 && doneToday <= 0) continue;
        sum += Number(byDay[k]) || 0; n++;
      }
      avg30 = n > 0 ? sum / n : null;
    }
    const wLabel = (d) => new Date(now.getFullYear(), now.getMonth(), d).toLocaleDateString("en-US", { month: "short", day: "numeric" });
    return {
      rows: [
        { label: "Monthly", sub: now.toLocaleDateString("en-US", { month: "long", year: "numeric" }), done: doneMonth, target: planned > 0 ? planned : null },
        { label: "Weekly", sub: `${wLabel(wStartDay)} – ${wLabel(wEndDay)}`, done: doneWeek, target: weekTarget },
        { label: "Daily", sub: now.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }), done: doneToday, target: dayTarget },
      ],
      total, avg, avg30, since: first,
    };
  })();
  // Money Score: each part in %, weighted by its coefficient. Trading hours = your average
  // hours per day over the last 30 days ÷ 5 h (capped at 100%); Discipline = on time.
  const moneyScore = (() => {
    const parts = [
      { key: "hours", label: "Trading hours", pct: hoursData && hoursData.avg30 != null ? Math.min(100, Math.round((hoursData.avg30 / 5) * 100)) : null, sub: hoursData && hoursData.avg30 != null ? `${(Math.round(hoursData.avg30 * 10) / 10)} h / 5 h a day · last 30 days` : "" },
      { key: "overall", label: "Overall", pct: moneyInputs && moneyInputs.overall != null ? Math.round(moneyInputs.overall) : null, sub: "continuous goals · this season" },
      { key: "discipline", label: "Discipline", pct: moneyInputs && moneyInputs.discipline != null && moneyInputs.disciplineKind === "on-time" ? Math.round(moneyInputs.discipline) : null, sub: "on time · this season" },
    ];
    let w = 0, sum = 0;
    parts.forEach((p) => { const c = Number(moneyCoeffs[p.key]) || 0; if (p.pct != null && c > 0) { w += c; sum += p.pct * c; } });
    return { parts, pct: w > 0 ? Math.round(sum / w) : null };
  })();
  const scoreColor = (v) => (v == null ? "rgba(201,168,76,0.5)" : v >= 80 ? "#3CB371" : v >= 60 ? "#C9A84C" : "#C0392B");
  const fmtH = (v) => { const r = Math.round((Number(v) || 0) * 10) / 10; return Number.isInteger(r) ? String(r) : r.toFixed(1); };

  /* ─── Tracking form state ─── */
  // The entry in progress survives tab switches and reloads (this device only).
  const TX_DRAFT_KEY = "sa_tx_draft";
  const txDraft0 = (() => { try { return JSON.parse(localStorage.getItem(TX_DRAFT_KEY) || "null") || {}; } catch { return {}; } })();
  const [amount, setAmount] = useState(txDraft0.amount || "");
  const [comment, setComment] = useState(txDraft0.comment || "");
  const [flow, setFlow] = useState(txDraft0.flow === "out" ? "out" : "in");
  const [incomeType, setIncomeType] = useState(txDraft0.incomeType || "");
  const [txTypeAttempted, setTxTypeAttempted] = useState(false); // shows the required-cue only after a failed submit, not on first load
  // Guided entry: Money In / Out → amount → comment → type → recorded. null = only the two buttons.
  const [txStep, setTxStep] = useState(["amount", "comment", "type"].includes(txDraft0.step) ? txDraft0.step : null); // null | "amount" | "comment" | "type"
  useEffect(() => {
    try {
      if (txStep) localStorage.setItem(TX_DRAFT_KEY, JSON.stringify({ step: txStep, flow, amount, comment, incomeType }));
      else localStorage.removeItem(TX_DRAFT_KEY);
    } catch { }
  }, [txStep, flow, amount, comment, incomeType]);
  const [txFlash, setTxFlash] = useState(null); // last recorded {type, amount}, shown briefly
  const [txShake, setTxShake] = useState(false); // a required box left empty
  const [txLeaving, setTxLeaving] = useState(false); // the current step is sliding out
  const TX_STEP_MS = 220;
  // Slide the current view out, then show the next one (it slides in on mount).
  const txGo = (fn) => { if (txLeaving) return; setTxLeaving(true); setTimeout(() => { fn(); setTxLeaving(false); }, TX_STEP_MS); };
  const [txTypesIn, setTxTypesIn] = useState(() => {
    try { const r = localStorage.getItem(TX_TYPES_KEY_IN); return r ? JSON.parse(r) : DEFAULT_TX_TYPES_IN; } catch { return DEFAULT_TX_TYPES_IN; }
  });
  const [txTypesOut, setTxTypesOut] = useState(() => {
    try { const r = localStorage.getItem(TX_TYPES_KEY_OUT); return r ? JSON.parse(r) : DEFAULT_TX_TYPES_OUT; } catch { return DEFAULT_TX_TYPES_OUT; }
  });
  const [addingNewType, setAddingNewType] = useState(false);
  const [newTypeDraft, setNewTypeDraft] = useState("");

  useEffect(() => {
    cloudLoad(TX_TYPES_KEY_IN).then((remote) => {
      if (Array.isArray(remote) && remote.length) {
        setTxTypesIn(remote);
        try { localStorage.setItem(TX_TYPES_KEY_IN, JSON.stringify(remote)); } catch { }
      }
    });
    cloudLoad(TX_TYPES_KEY_OUT).then((remote) => {
      if (Array.isArray(remote) && remote.length) {
        setTxTypesOut(remote);
        try { localStorage.setItem(TX_TYPES_KEY_OUT, JSON.stringify(remote)); } catch { }
      }
    });
  }, []);

  const txTypes = flow === "in" ? txTypesIn : txTypesOut;
  const commitNewType = () => {
    const name = newTypeDraft.trim();
    if (!name) { setAddingNewType(false); return; }
    const key = flow === "in" ? TX_TYPES_KEY_IN : TX_TYPES_KEY_OUT;
    const setter = flow === "in" ? setTxTypesIn : setTxTypesOut;
    setter((prev) => {
      if (prev.includes(name)) return prev;
      const next = [...prev, name];
      try { localStorage.setItem(key, JSON.stringify(next)); } catch { }
      cloudSave(key, next);
      return next;
    });
    setIncomeType(name);
    setNewTypeDraft("");
    setAddingNewType(false);
  };

  const addTx = () => {
    const val = parseFloat(amount);
    if (!val || val <= 0) return;
    if (!incomeType) { setTxTypeAttempted(true); return; } // type is mandatory now, for both flows
    const tx = {
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      type: flow, amount: val,
      comment: comment.trim(),
      incomeType,
      date: todayKey(),
      ts: Date.now(),
    };
    setFin((p) => ({ ...p, txs: [tx, ...p.txs] }));
    setAmount(""); setComment(""); setIncomeType(""); setTxTypeAttempted(false);
    setTxStep(null);
    setTxFlash({ type: tx.type, amount: tx.amount, comment: tx.comment, incomeType: tx.incomeType });
    setTimeout(() => { setTxLeaving(true); setTimeout(() => { setTxFlash(null); setTxLeaving(false); }, TX_STEP_MS); }, 1300);
  };
  // Swipe: left = next (✓ on the last step), right = back. Touch on the phone,
  // two-finger swipe on the trackpad.
  const txTouch = useRef(null);
  const txWheel = useRef({ x: 0, t: 0, lock: false });
  const txSwipe = (dir) => { if (txLeaving) return; if (dir === "left") txNext(); else txBack(); };
  const txSwipeHandlers = {
    onTouchStart: (e) => { const t = e.touches[0]; txTouch.current = { x: t.clientX, y: t.clientY }; },
    onTouchEnd: (e) => {
      const st = txTouch.current; txTouch.current = null; if (!st) return;
      const t = e.changedTouches[0], dx = t.clientX - st.x, dy = t.clientY - st.y;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) txSwipe(dx < 0 ? "left" : "right");
    },
    onWheel: (e) => {
      if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
      const now = Date.now(), w = txWheel.current;
      if (now - w.t > 350) { w.x = 0; w.lock = false; } // a new gesture
      w.t = now;
      if (w.lock) return; // one step per gesture
      w.x += e.deltaX;
      if (Math.abs(w.x) > 90) { w.lock = true; txSwipe(w.x > 0 ? "left" : "right"); }
    },
  };
  const txBack = () => txGo(() => setTxStep((st) => (st === "type" ? "comment" : st === "comment" ? "amount" : null)));
  // 12500.5 → "12 500.5" while typing — a thin space every three digits, no commas
  // (the stored value stays plain).
  const groupAmount = (raw) => { if (!raw) return ""; const [i, d] = String(raw).split("."); return (i ? Number(i).toLocaleString("en-US").replace(/,/g, "\u2005") : "0") + (d !== undefined ? "." + d : ""); };
  const txNext = () => {
    const nope = () => { setTxShake(true); setTimeout(() => setTxShake(false), 420); };
    if (txStep === "amount") { const v = parseFloat(amount); if (!v || v <= 0) return nope(); txGo(() => setTxStep("comment")); return; }
    if (txStep === "comment") { if (!comment.trim()) return nope(); txGo(() => setTxStep("type")); return; }
    if (txStep === "type") { if (!incomeType) return nope(); txGo(() => addTx()); }
  };;

  const deleteTx = (id) => setFin((p) => ({ ...p, txs: p.txs.filter((t) => t.id !== id) }));

  /* ─── Search + sort ───
     Independent Year / Month / Day pickers in a calendar-style panel — any
     subset can be set: month only, month+day (any year), year only, or all
     three, or none (shows everything). Each field is matched only if set. */
  const [sortBy, setSortBy] = useState("newest");
  const [filterYear, setFilterYear] = useState("");   // "YYYY" or ""
  const [filterMonth, setFilterMonth] = useState("");  // "01".."12" or ""
  const [filterDay, setFilterDay] = useState("");     // "01".."31" or ""
  const [datePanelOpen, setDatePanelOpen] = useState(false);
  const [sortPanelOpen, setSortPanelOpen] = useState(false);

  const [flowFilter, setFlowFilter] = useState("all"); // "all" | "in" | "out"

  const matchesSearch = (t) => {
    if (flowFilter !== "all" && t.type !== flowFilter) return false;
    if (filterYear && t.date.slice(0, 4) !== filterYear) return false;
    if (filterMonth && t.date.slice(5, 7) !== filterMonth) return false;
    if (filterDay && t.date.slice(8, 10) !== filterDay) return false;
    return true;
  };

  const filteredTxs = useMemo(() => txs.filter(matchesSearch), [txs, filterYear, filterMonth, filterDay, flowFilter]);

  const availableYears = useMemo(() => {
    const s = new Set(txs.map((t) => t.date.slice(0, 4)));
    const arr = Array.from(s).sort((a, b) => b.localeCompare(a));
    const thisYear = String(new Date().getFullYear());
    if (!arr.includes(thisYear)) arr.unshift(thisYear);
    return arr;
  }, [txs]);

  const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const daysInSelectedMonth = filterMonth ? new Date(2024, parseInt(filterMonth, 10), 0).getDate() : 31;

  const dateFilterSummary = (() => {
    const parts = [];
    if (filterMonth) parts.push(MONTH_NAMES[parseInt(filterMonth, 10) - 1]);
    if (filterDay) parts.push(filterDay);
    if (filterYear) parts.push(filterYear);
    return parts.length ? parts.join(" ") : null;
  })();

  const sortedTxs = useMemo(() => {
    const arr = [...filteredTxs];
    if (sortBy === "oldest") arr.sort((a, b) => a.ts - b.ts);
    else if (sortBy === "amount_high") arr.sort((a, b) => b.amount - a.amount);
    else if (sortBy === "amount_low") arr.sort((a, b) => a.amount - b.amount);
    else arr.sort((a, b) => b.ts - a.ts); // newest
    return arr;
  }, [filteredTxs, sortBy]);

  const isAmountSort = sortBy === "amount_high" || sortBy === "amount_low";

  /* ─── Grouped ledger — only used for date-based sorts; amount sorts show
     a flat list instead, since amount ordering cuts across day groups. ─── */
  const grouped = useMemo(() => {
    if (isAmountSort) return null;
    const g = {};
    sortedTxs.forEach((t) => { (g[t.date] = g[t.date] || []).push(t); });
    return Object.entries(g).sort((a, b) => sortBy === "oldest" ? a[0].localeCompare(b[0]) : b[0].localeCompare(a[0]));
  }, [sortedTxs, sortBy, isAmountSort]);

  const dateLabel = (key) => {
    if (key === tk) return "Today";
    if (key === dKey(daysAgo(1))) return "Yesterday";
    return new Date(key + "T00:00:00").toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
  };

  return (
    <div style={{ minHeight: "100vh", background: resolvedBg, backgroundAttachment: "fixed", color: CREAM, position: "relative" }}>
      <GlobalStyle bg={resolvedBg} />
      <LuxuryBg bg={resolvedBg} />
      <div className="sa-topbar" style={{ display: "none" }} />

      <div className="sa-container" style={{ position: "relative", zIndex: 1, maxWidth: "880px", margin: "0 auto", padding: "0 calc(22px + env(safe-area-inset-right)) calc(80px + env(safe-area-inset-bottom)) calc(22px + env(safe-area-inset-left))" }}>

        {/* ─── Header ─── */}
        <header className="sa-header" style={{ textAlign: "center", padding: "calc(26px + env(safe-area-inset-top)) 0 18px" }}>
          <h1
            key={tab}
            onClick={() => setThemePanelOpen(true)}
            style={{
              fontFamily: "'Cinzel', serif", fontSize: "clamp(14px, 3.2vw, 17px)", fontWeight: 700,
              letterSpacing: "0.08em", lineHeight: 1.3, textTransform: "uppercase", whiteSpace: "nowrap",
              background: "linear-gradient(160deg, #F5D98B 0%, #C9A84C 45%, #7A5C0A 100%)",
              WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent", backgroundClip: "text",
              animation: "saFadeUp 0.4s ease", cursor: "pointer",
            }}>
            Special Ashraf Finances
            <span style={{
              display: "block", fontFamily: "'Cinzel', serif", fontWeight: 500,
              fontSize: "9px", letterSpacing: "0.45em", marginTop: "3px",
            }}>
              The Money Game
            </span>
          </h1>
        </header>

        {themePanelOpen && (
          <ThemePickerPanel
            current={themeChoice}
            onSelect={setThemeChoice}
            onClose={() => setThemePanelOpen(false)}
          />
        )}

        {/* ─── Nav ─── */}
        <nav className="sa-nav" style={{ display: "flex", justifyContent: "center", gap: "6px", marginBottom: "38px", flexWrap: "wrap" }}>
          {[["dashboard", "Dashboard"], ["tracking", "Tracking"], ["plan", "The Plan"], ["trading", "Trading"]].map(([id, label]) => {
            const active = tab === id;
            return (
              <button key={id} className="sa-nav-btn" onClick={() => setTab(id)} style={{
                padding: "11px 34px", cursor: "pointer", background: "transparent",
                border: "none",
                fontFamily: "'Cormorant', serif", fontSize: "15px", fontWeight: 600,
                letterSpacing: "0.24em", textTransform: "uppercase",
                transition: "color 0.3s ease", flex: "0 1 auto",
                ...(active
                  ? {
                      background: "linear-gradient(160deg, #F5D98B 0%, #C9A84C 45%, #7A5C0A 100%)",
                      WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent", backgroundClip: "text",
                    }
                  : { color: "rgba(201,168,76,0.55)" }),
              }}>{label}</button>
            );
          })}
        </nav>

        {/* ═══════════ DASHBOARD ═══════════ */}
        {tab === "dashboard" && (
          <div className="sa-dash" style={{ animation: "saFadeUp 0.45s ease" }}>

            {moneyPanelOpen && moneyScore.pct != null && (
              <div onClick={() => { setMoneyPanelOpen(false); setEditingCoeffs(false); }}
                style={{ position: "fixed", inset: 0, zIndex: 200, background: "rgba(0,0,0,0.55)", display: "flex", alignItems: "center", justifyContent: "center", padding: "20px" }}>
                <div onClick={(e) => e.stopPropagation()}
                  style={{ width: "min(420px, 100%)", background: "#140C08", border: "1px solid rgba(201,168,76,0.35)", padding: "18px 16px 16px", textAlign: "center", boxShadow: "0 18px 50px rgba(0,0,0,0.6)" }}>
                  <div style={{ fontFamily: "'Cormorant', serif", fontSize: "10.5px", letterSpacing: "0.2em", textTransform: "uppercase", color: "rgba(201,168,76,0.65)" }}>Money Score</div>
                  <div style={{ fontFamily: "'Playfair Display', serif", fontSize: "30px", fontWeight: 700, color: scoreColor(moneyScore.pct), lineHeight: 1.2, marginBottom: "14px" }}>{moneyScore.pct}%</div>
                  <div style={{ display: "grid", gridTemplateColumns: `repeat(${moneyScore.parts.length}, minmax(0, 1fr))`, gap: "10px" }}>
                    {moneyScore.parts.map((p) => (
                      <div key={p.key} style={{ textAlign: "center" }}>
                        <div style={{ fontFamily: "'Cormorant', serif", fontStyle: "italic", fontSize: "12px", color: "rgba(201,168,76,0.65)", marginBottom: "4px", lineHeight: 1.3 }}>
                          {p.label}
                          <span style={{ display: "block", fontSize: "9.5px", color: "rgba(201,168,76,0.45)" }}>{p.sub}</span>
                        </div>
                        <div style={{ fontFamily: "'Playfair Display', serif", fontSize: "18px", fontWeight: 600, color: scoreColor(p.pct) }}>{p.pct == null ? "—" : `${p.pct}%`}</div>
                        <div style={{ marginTop: "4px", fontFamily: "'Playfair Display', serif", fontSize: "11px", color: "rgba(201,168,76,0.6)" }}>
                          {editingCoeffs
                            ? <input type="number" min="0" step="0.5" value={moneyCoeffs[p.key] ?? 0} onChange={(e) => saveMoneyCoeffs({ ...moneyCoeffs, [p.key]: Math.max(0, Number(e.target.value) || 0) })}
                                style={{ width: "54px", textAlign: "center", background: "rgba(255,255,255,0.06)", border: "1px solid rgba(201,168,76,0.3)", color: "#F5D98B", fontFamily: "'Playfair Display', serif", fontSize: "11px", padding: "3px", outline: "none" }} />
                            : `×${moneyCoeffs[p.key] ?? 0}`}
                        </div>
                      </div>
                    ))}
                  </div>
                  <div style={{ display: "flex", justifyContent: "center", gap: "10px", marginTop: "16px" }}>
                    <button onClick={() => setEditingCoeffs((v) => !v)}
                      style={{ background: "none", border: "1px solid rgba(201,168,76,0.3)", color: "rgba(201,168,76,0.8)", padding: "5px 12px", cursor: "pointer", fontFamily: "'Cormorant', serif", fontSize: "10px", letterSpacing: "0.16em", textTransform: "uppercase" }}>{editingCoeffs ? "Done" : "Coefficients"}</button>
                    <button onClick={() => { setMoneyPanelOpen(false); setEditingCoeffs(false); }}
                      style={{ background: "none", border: "1px solid rgba(201,168,76,0.3)", color: "rgba(201,168,76,0.8)", padding: "5px 12px", cursor: "pointer", fontFamily: "'Cormorant', serif", fontSize: "10px", letterSpacing: "0.16em", textTransform: "uppercase" }}>Close</button>
                  </div>
                </div>
              </div>
            )}

            {/* One screen: Balance | Money Score · Target | Daily | Sadaqah · Spending | Trading Hours */}
            <div className="sa-dash-grid" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: "12px", marginBottom: "12px", alignItems: "stretch" }}>
            {/* Actual balance */}
            <section className="sa-balance-section" style={{
              textAlign: "center", padding: "22px 16px 20px", marginBottom: 0,
              border: "1px solid rgba(201,168,76,0.25)", borderRadius: "1px", position: "relative",
              background: "radial-gradient(ellipse at 50% 0%, rgba(201,168,76,0.08) 0%, transparent 65%)",
            }}>
              <div style={{ position: "absolute", top: 0, left: "50%", transform: "translateX(-50%)", width: "120px", height: "2px", background: `linear-gradient(90deg, transparent, ${GOLD}, transparent)`, animation: "saGlowPulse 4s ease infinite" }} />
              <div style={{ fontFamily: "'Cormorant', serif", fontSize: "12px", letterSpacing: "0.35em", textTransform: "uppercase", color: "rgba(201,168,76,0.75)", marginBottom: "10px" }}>Actual Balance</div>
              <div className="sa-gold-shimmer" style={{ fontFamily: "'Playfair Display', serif", fontSize: "clamp(34px, 6vw, 50px)", fontWeight: 600, lineHeight: 1, textShadow: "0 0 40px rgba(201,168,76,0.25)" }}>
                {fmt(balance)}
              </div>
              <div style={{ fontFamily: "'Cormorant', serif", fontStyle: "italic", fontSize: "15px", letterSpacing: "0.2em", color: "rgba(201,168,76,0.7)", marginTop: "6px" }}>{CURRENCY}</div>

            </section>

            {/* Money Score — am I doing well with money? */}
            {moneyScore.pct != null && (
              <section className="sa-balance-section" style={{
                textAlign: "center", padding: "16px 14px", marginBottom: 0,
                border: "1px solid rgba(201,168,76,0.2)", borderRadius: "1px",
                background: "linear-gradient(150deg, rgba(201,168,76,0.05) 0%, transparent 55%)", boxSizing: "border-box",
                display: "flex", flexDirection: "column", justifyContent: "center",
              }}>
                <div style={{ fontFamily: "'Cormorant', serif", fontSize: "10.5px", letterSpacing: "0.2em", textTransform: "uppercase", color: "rgba(201,168,76,0.65)", marginBottom: "10px" }}>
                  Money Score
                </div>
                <div onClick={() => setMoneyPanelOpen(true)} title="See the parts"
                  style={{ cursor: "pointer", fontFamily: "'Playfair Display', serif", fontSize: "clamp(40px, 7vw, 56px)", fontWeight: 700, color: scoreColor(moneyScore.pct), lineHeight: 1.1 }}>{moneyScore.pct}%</div>
              </section>
            )}

            </div>

            <div className="sa-dash-grid sa-dash-tiles" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "12px", marginBottom: "12px", alignItems: "stretch" }}>
            {/* Daily Target InshaALLAH SWT + Daily Spending — side by side */}
              {actualTarget != null && (() => {
                const reached = actualTarget <= 0;
                return (
                  <section className="sa-balance-section" style={{
                    flex: "1 1 260px", textAlign: "center", padding: "16px 14px",
                    border: "1px solid rgba(201,168,76,0.2)", borderRadius: "1px",
                    background: "linear-gradient(150deg, rgba(201,168,76,0.05) 0%, transparent 55%)",
                    boxSizing: "border-box",
                    display: "flex", flexDirection: "column", justifyContent: "center",
                  }}>
                    <div style={{ fontFamily: "'Cormorant', serif", fontSize: "10.5px", letterSpacing: "0.2em", textTransform: "uppercase", color: "rgba(201,168,76,0.65)", marginBottom: "8px", lineHeight: 1.3 }}>
                      Actual Target InshaALLAH SWT
                      <span style={{ display: "block", fontFamily: "'Cormorant', serif", fontStyle: "italic", fontSize: "11.5px", letterSpacing: "normal", textTransform: "none", color: "rgba(201,168,76,0.5)" }}>
                        {new Date().toLocaleDateString("en-US", { month: "long" })} · {calDaysLeft} day{calDaysLeft === 1 ? "" : "s"} left
                      </span>
                    </div>
                    <div style={{
                      fontFamily: "'Playfair Display', serif", fontSize: "22px", fontWeight: 600,
                      ...(reached ? { color: "#3CB371" } : { background: "linear-gradient(160deg, #F5D98B 0%, #C9A84C 45%, #7A5C0A 100%)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent", backgroundClip: "text" }),
                    }}>
                      {reached ? `+${fmt(Math.round(-actualTarget))}` : fmt(Math.round(actualTarget))} <span style={{ fontSize: "12px", fontFamily: "'Cormorant', serif", color: "rgba(201,168,76,0.55)", WebkitTextFillColor: "initial" }}>{CURRENCY}</span>
                    </div>
                    <div style={{ margin: "12px auto 0", width: "min(260px, 90%)" }}>
                      <div style={{ height: "5px", background: "rgba(250,248,243,0.06)", borderRadius: "2px", overflow: "hidden" }}>
                        <div style={{ height: "100%", width: `${Math.max(0, Math.min(100, monthlyPct))}%`, background: "linear-gradient(90deg, #7A5C0A 0%, #C9A84C 50%, #F5D98B 100%)", transition: "width 0.7s ease" }} />
                      </div>
                      <div style={{
                        fontFamily: "'Playfair Display', serif", fontSize: "15px", fontWeight: 600, marginTop: "8px",
                        background: "linear-gradient(160deg, #F5D98B 0%, #C9A84C 45%, #7A5C0A 100%)",
                        WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent", backgroundClip: "text",
                      }}>
                        {fmt(Math.round(tradingMonth))} / {fmt(planSummary.target)} · {monthlyPct}%
                      </div>
                    </div>
                  </section>
                );
              })()}

              {(() => {
                const dailyRow = spendRows.find((r) => r.label === "Daily");
                if (!dailyRow || !dailyRow.data) return null;
                const { out, allowance, diff } = dailyRow.data;
                const over = diff > 0;
                return (
                  <section className="sa-balance-section" style={{
                    flex: "1 1 260px", textAlign: "center", padding: "16px 14px",
                    border: "1px solid rgba(201,168,76,0.2)", borderRadius: "1px",
                    background: "linear-gradient(150deg, rgba(201,168,76,0.05) 0%, transparent 55%)",
                    boxSizing: "border-box",
                    display: "flex", flexDirection: "column", justifyContent: "center",
                  }}>
                    <div style={{ fontFamily: "'Cormorant', serif", fontSize: "10.5px", letterSpacing: "0.2em", textTransform: "uppercase", color: "rgba(201,168,76,0.65)", marginBottom: "8px", lineHeight: 1.3 }}>
                      Daily Spending
                      {dailyRow.sub && (
                        <span style={{ display: "block", fontFamily: "'Cormorant', serif", fontStyle: "italic", fontSize: "11.5px", letterSpacing: "normal", textTransform: "none", color: "rgba(201,168,76,0.5)" }}>
                          {dailyRow.sub}
                        </span>
                      )}
                    </div>
                    <div style={{
                      fontFamily: "'Playfair Display', serif", fontSize: "22px", fontWeight: 600,
                      ...(over
                        ? { color: "#C0392B" }
                        : { background: "linear-gradient(160deg, #F5D98B 0%, #C9A84C 45%, #7A5C0A 100%)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent", backgroundClip: "text" }),
                    }}>
                      {fmt(Math.round(out))} <span style={{ fontSize: "13px", fontFamily: "'Cormorant', serif", color: "rgba(201,168,76,0.55)", WebkitTextFillColor: "initial" }}>/</span> {fmt(Math.round(allowance))} <span style={{ fontSize: "12px", fontFamily: "'Cormorant', serif", color: "rgba(201,168,76,0.55)", WebkitTextFillColor: "initial" }}>{CURRENCY}</span>
                    </div>
                    <div style={{ margin: "12px auto 0", width: "min(260px, 90%)" }}>
                      <div style={{ height: "5px", background: "rgba(250,248,243,0.06)", borderRadius: "2px", overflow: "hidden" }}>
                        <div style={{ height: "100%", width: `${allowance > 0 ? Math.min(100, Math.round((out / allowance) * 100)) : 0}%`, background: over ? "linear-gradient(90deg, #8B2E22, #C0392B)" : "linear-gradient(90deg, #7A5C0A 0%, #C9A84C 50%, #F5D98B 100%)", transition: "width 0.7s ease" }} />
                      </div>
                      <div style={{
                        fontFamily: "'Playfair Display', serif", fontSize: "15px", fontWeight: 600, marginTop: "8px",
                        ...(over
                          ? { color: "#C0392B" }
                          : { background: "linear-gradient(160deg, #F5D98B 0%, #C9A84C 45%, #7A5C0A 100%)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent", backgroundClip: "text" }),
                      }}>
                        {dailyRow.showPct != null
                          ? `${dailyRow.showPct}%`
                          : <>{over ? "−" : ""}{fmt(Math.abs(Math.round(diff)))} <span style={{ fontSize: "11px", fontFamily: "'Cormorant', serif", color: "rgba(201,168,76,0.55)", WebkitTextFillColor: "initial" }}>{CURRENCY}</span></>
                        }
                      </div>
                    </div>
                  </section>
                );
              })()}
            {/* Weekly Sadaqah — 10% of net Trading income (In − Out), Friday-only checkable */}
            {(() => {
              const sadaqahTxs = txs.filter((t) => t.type === "out" && t.incomeType === "Sadaqah");
              const lastSadaqahDate = sadaqahTxs.length
                ? sadaqahTxs.reduce((max, t) => (t.date > max ? t.date : max), sadaqahTxs[0].date)
                : null;
              const inWindow = txs.filter((t) => t.incomeType === "Trading" && (!lastSadaqahDate || t.date > lastSadaqahDate));
              const tradingIn = inWindow.filter((t) => t.type === "in").reduce((s, t) => s + t.amount, 0);
              const tradingOut = inWindow.filter((t) => t.type === "out").reduce((s, t) => s + t.amount, 0);
              const sadaqahDue = Math.max(0, (tradingIn - tradingOut) * 0.10);
              const today = todayKey();
              const isFriday = new Date().getDay() === 5;
              const paidToday = sadaqahTxs.some((t) => t.date === today);

              const toggleSadaqah = () => {
                if (!isFriday) return;
                if (paidToday) {
                  setFin((p) => ({ ...p, txs: p.txs.filter((t) => !(t.type === "out" && t.incomeType === "Sadaqah" && t.date === today)) }));
                } else {
                  if (sadaqahDue <= 0) return;
                  const tx = {
                    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
                    type: "out", amount: Math.round(sadaqahDue * 100) / 100,
                    comment: "Weekly Sadaqah",
                    incomeType: "Sadaqah",
                    date: today,
                    ts: Date.now(),
                  };
                  setFin((p) => ({ ...p, txs: [tx, ...p.txs] }));
                }
              };

              return (
                <section
                  className="sa-balance-section"
                  onClick={toggleSadaqah}
                  style={{
                    textAlign: "center", padding: "16px 14px", marginBottom: 0,
                    border: "1px solid rgba(201,168,76,0.2)", borderRadius: "1px",
                    background: "linear-gradient(150deg, rgba(201,168,76,0.05) 0%, transparent 55%)",
                    boxSizing: "border-box",
                    cursor: isFriday ? "pointer" : "default",
                    opacity: isFriday || paidToday ? 1 : 0.75,
                  }}
                  title={isFriday ? (paidToday ? "Undo this week's Sadaqah" : "Mark Sadaqah as paid") : "Only checkable on Fridays"}
                >
                  <div style={{ fontFamily: "'Cormorant', serif", fontSize: "10.5px", letterSpacing: "0.2em", textTransform: "uppercase", color: paidToday ? "#3CB371" : "rgba(201,168,76,0.65)", marginBottom: "2px" }}>
                    Weekly Sadaqah
                  </div>
                  <div style={{
                    fontFamily: "'Playfair Display', serif", fontSize: "22px", fontWeight: 600,
                    ...(paidToday
                      ? { color: "#3CB371" }
                      : { background: "linear-gradient(160deg, #F5D98B 0%, #C9A84C 45%, #7A5C0A 100%)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent", backgroundClip: "text" }),
                  }}>
                    {fmt(Math.round(sadaqahDue))} <span style={{ fontSize: "12px", fontFamily: "'Cormorant', serif", color: paidToday ? "rgba(60,179,113,0.7)" : "rgba(201,168,76,0.55)", WebkitTextFillColor: "initial" }}>{CURRENCY}</span>
                  </div>
                </section>
              );
            })()}

            </div>

            <div className="sa-dash-grid" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: "12px", marginBottom: "12px", alignItems: "stretch" }}>
            {/* Spending — over/under the 20% allowance */}
            <section className="sa-balance-section" style={{
              textAlign: "center", padding: "16px 14px", marginBottom: 0,
              border: "1px solid rgba(201,168,76,0.2)", borderRadius: "1px",
              background: "linear-gradient(150deg, rgba(201,168,76,0.05) 0%, transparent 55%)",
              boxSizing: "border-box",
              display: "flex", flexDirection: "column", justifyContent: "center",
            }}>
              <div style={{ fontFamily: "'Cormorant', serif", fontSize: "10.5px", letterSpacing: "0.2em", textTransform: "uppercase", color: "rgba(201,168,76,0.65)", marginBottom: "12px" }}>
                Spending
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: "12px" }}>
                {spendRows.map((r) => {
                  if (!r.data) return null;
                  const { out, allowance, diff } = r.data;
                  const over = diff > 0;
                  return (
                    <div key={r.label} style={{ textAlign: "center" }}>
                      <div style={{ fontFamily: "'Cormorant', serif", fontStyle: "italic", fontSize: "11px", color: "rgba(201,168,76,0.55)", marginBottom: "6px", lineHeight: 1.3 }}>
                        {r.label}
                        {r.sub && (
                          <span style={{ display: "block", fontFamily: "'Cormorant', serif", fontStyle: "italic", fontSize: "9px", color: "rgba(201,168,76,0.4)" }}>
                            {r.sub}
                          </span>
                        )}
                      </div>
                      <div style={{
                        fontFamily: "'Playfair Display', serif", fontSize: "16px", fontWeight: 600,
                        ...(over
                          ? { color: "#C0392B" }
                          : { background: "linear-gradient(160deg, #F5D98B 0%, #C9A84C 45%, #7A5C0A 100%)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent", backgroundClip: "text" }),
                      }}>
                        {fmt(Math.round(out))} <span style={{ fontSize: "11px", fontFamily: "'Cormorant', serif", color: "rgba(201,168,76,0.55)", WebkitTextFillColor: "initial" }}>/</span> {fmt(Math.round(allowance))} <span style={{ fontSize: "10px", fontFamily: "'Cormorant', serif", color: "rgba(201,168,76,0.55)", WebkitTextFillColor: "initial" }}>{CURRENCY}</span>
                      </div>
                      <div style={{
                        fontFamily: "'Playfair Display', serif", fontSize: "12px", fontWeight: 600, marginTop: "4px",
                        ...(over
                          ? { color: "#C0392B" }
                          : { background: "linear-gradient(160deg, #F5D98B 0%, #C9A84C 45%, #7A5C0A 100%)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent", backgroundClip: "text" }),
                      }}>
                        {r.showPct != null
                          ? `${r.showPct}%`
                          : <>{over ? "−" : ""}{fmt(Math.abs(Math.round(diff)))} <span style={{ fontSize: "9px", fontFamily: "'Cormorant', serif", color: "rgba(201,168,76,0.55)", WebkitTextFillColor: "initial" }}>{CURRENCY}</span></>
                        }
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Trading Hours — the plan's hours, with missed hours carried onto the days left */}
            {hoursData && (
              <section className="sa-balance-section" style={{
                textAlign: "center", padding: "16px 14px", marginBottom: 0,
                border: "1px solid rgba(201,168,76,0.2)", borderRadius: "1px",
                background: "linear-gradient(150deg, rgba(201,168,76,0.05) 0%, transparent 55%)",
                boxSizing: "border-box",
              }}>
                <div style={{ fontFamily: "'Cormorant', serif", fontSize: "10.5px", letterSpacing: "0.2em", textTransform: "uppercase", color: "rgba(201,168,76,0.65)", marginBottom: "12px" }}>
                  Trading Hours
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: "12px" }}>
                  {hoursData.rows.map((r) => {
                    if (r.target == null) return null;
                    const reached = r.done >= r.target - 0.05;
                    const left = Math.max(0, r.target - r.done);
                    const tone = reached ? { color: "#3CB371" } : { background: "linear-gradient(160deg, #F5D98B 0%, #C9A84C 45%, #7A5C0A 100%)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent", backgroundClip: "text" };
                    return (
                      <div key={r.label} style={{ textAlign: "center" }}>
                        <div style={{ fontFamily: "'Cormorant', serif", fontStyle: "italic", fontSize: "11px", color: "rgba(201,168,76,0.55)", marginBottom: "6px", lineHeight: 1.3 }}>
                          {r.label}
                          <span style={{ display: "block", fontSize: "9px", color: "rgba(201,168,76,0.4)" }}>{r.sub}</span>
                        </div>
                        <div style={{ fontFamily: "'Playfair Display', serif", fontSize: "16px", fontWeight: 600, ...tone }}>
                          {fmtH(r.done)} <span style={{ fontSize: "11px", fontFamily: "'Cormorant', serif", color: "rgba(201,168,76,0.55)", WebkitTextFillColor: "initial" }}>/</span> {fmtH(r.target)} <span style={{ fontSize: "10px", fontFamily: "'Cormorant', serif", color: "rgba(201,168,76,0.55)", WebkitTextFillColor: "initial" }}>h</span>
                        </div>
                        <div style={{ fontFamily: "'Playfair Display', serif", fontSize: "12px", fontWeight: 600, marginTop: "4px", ...tone }}>
                          {reached ? "Done ✓" : <>{fmtH(left)} <span style={{ fontSize: "9px", fontFamily: "'Cormorant', serif", color: "rgba(201,168,76,0.55)", WebkitTextFillColor: "initial" }}>h left</span></>}
                        </div>
                      </div>
                    );
                  })}
                  <div style={{ textAlign: "center" }}>
                    <div style={{ fontFamily: "'Cormorant', serif", fontStyle: "italic", fontSize: "11px", color: "rgba(201,168,76,0.55)", marginBottom: "6px", lineHeight: 1.3 }}>
                      Mastery
                      <span style={{ display: "block", fontSize: "9px", color: "rgba(201,168,76,0.4)" }}>{hoursData.since ? `Since ${new Date(hoursData.since + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}` : "10,000 hours"}</span>
                    </div>
                    <div style={{ fontFamily: "'Playfair Display', serif", fontSize: "16px", fontWeight: 600, background: "linear-gradient(160deg, #F5D98B 0%, #C9A84C 45%, #7A5C0A 100%)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent", backgroundClip: "text" }}>
                      {fmt(Math.round(hoursData.total))} <span style={{ fontSize: "11px", fontFamily: "'Cormorant', serif", color: "rgba(201,168,76,0.55)", WebkitTextFillColor: "initial" }}>/</span> 10,000 <span style={{ fontSize: "10px", fontFamily: "'Cormorant', serif", color: "rgba(201,168,76,0.55)", WebkitTextFillColor: "initial" }}>h</span>
                    </div>
                    {hoursData.avg != null && (
                      <div style={{ fontFamily: "'Playfair Display', serif", fontSize: "12px", fontWeight: 600, marginTop: "4px", color: hoursData.avg >= 5 ? "#3CB371" : "#C0392B" }}>
                        {fmtH(hoursData.avg)} <span style={{ fontSize: "9px", fontFamily: "'Cormorant', serif" }}>h / day avg</span>
                      </div>
                    )}
                  </div>
                </div>
              </section>
            )}
            </div>


            {/* Movements — all Money In / Money Out, with date, sort and flow filters */}
            <div style={{ marginTop: "22px" }}>
            {/* Search + Sort */}
            <div className="sa-filter-row" style={{ display: "flex", gap: "8px", marginBottom: "12px", alignItems: "center", position: "relative" }}>
              <button className="sa-icon-btn" onClick={() => setDatePanelOpen((v) => !v)} title={dateFilterSummary || "All Dates"} style={{
                flexShrink: 0, width: "38px", height: "38px",
                display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer",
                background: dateFilterSummary ? "rgba(201,168,76,0.12)" : "rgba(250,248,243,0.03)",
                border: `1px solid ${dateFilterSummary ? "rgba(201,168,76,0.5)" : "rgba(201,168,76,0.18)"}`,
                borderRadius: "1px", fontSize: "15px",
              }}>
                📅
              </button>
              {dateFilterSummary && (
                <button className="sa-icon-btn" onClick={() => { setFilterYear(""); setFilterMonth(""); setFilterDay(""); }} title="Clear date filter" style={{
                  flexShrink: 0, width: "26px", height: "38px",
                  display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer",
                  background: "transparent", border: "none",
                  color: "rgba(250,248,243,0.4)", fontSize: "13px",
                }}>✕</button>
              )}
              <button className="sa-icon-btn" onClick={() => setSortPanelOpen((v) => !v)} title="Sort" style={{
                flexShrink: 0, width: "38px", height: "38px",
                display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer",
                background: sortPanelOpen ? "rgba(201,168,76,0.12)" : "rgba(250,248,243,0.03)",
                border: `1px solid ${sortPanelOpen ? "rgba(201,168,76,0.5)" : "rgba(201,168,76,0.18)"}`,
                borderRadius: "1px", fontSize: "15px", color: GOLD,
              }}>
                ⇅
              </button>
              <div className="sa-flow-filter-group" style={{ display: "flex", gap: "4px", minWidth: 0 }}>
                {[["all", "All"], ["in", "Money In"], ["out", "Money Out"]].map(([id, label]) => {
                  const active = flowFilter === id;
                  return (
                    <button key={id} className="sa-flow-filter-btn" onClick={() => setFlowFilter(id)} style={{
                      padding: "10px 14px", cursor: "pointer",
                      background: active ? "rgba(201,168,76,0.12)" : "transparent",
                      border: `1px solid ${active ? "rgba(201,168,76,0.5)" : "rgba(201,168,76,0.18)"}`,
                      borderRadius: "1px",
                      fontFamily: "'Cormorant', serif", fontSize: "12.5px", letterSpacing: "0.06em", textTransform: "uppercase",
                      color: active ? GOLD_LIGHT : "rgba(250,248,243,0.4)",
                      transition: "all 0.2s ease", whiteSpace: "nowrap",
                    }}>{label}</button>
                  );
                })}
              </div>

              {sortPanelOpen && (
                <div style={{
                  position: "absolute", top: "calc(100% + 8px)", left: "84px", zIndex: 20,
                  minWidth: "210px", padding: "8px",
                  background: INK, border: "1px solid rgba(201,168,76,0.35)", borderRadius: "1px",
                  boxShadow: "0 20px 60px rgba(0,0,0,0.6)",
                  display: "flex", flexDirection: "column", gap: "4px",
                }}>
                  {[
                    ["newest", "Newest First"],
                    ["oldest", "Oldest First"],
                    ["amount_high", "Amount: High → Low"],
                    ["amount_low", "Amount: Low → High"],
                  ].map(([id, label]) => (
                    <button key={id} onClick={() => { setSortBy(id); setSortPanelOpen(false); }} style={{
                      padding: "9px 12px", textAlign: "left", cursor: "pointer",
                      background: sortBy === id ? "rgba(201,168,76,0.14)" : "transparent",
                      border: `1px solid ${sortBy === id ? GOLD : "transparent"}`,
                      borderRadius: "1px",
                      fontFamily: "'Cormorant', serif", fontSize: "13px", letterSpacing: "0.06em", textTransform: "uppercase",
                      color: sortBy === id ? GOLD_LIGHT : "rgba(250,248,243,0.55)",
                    }}>{label}</button>
                  ))}
                </div>
              )}

              {datePanelOpen && (
                <div style={{
                  position: "absolute", top: "calc(100% + 8px)", left: 0, zIndex: 20,
                  width: "min(340px, 90vw)", padding: "18px",
                  background: INK, border: "1px solid rgba(201,168,76,0.35)", borderRadius: "1px",
                  boxShadow: "0 20px 60px rgba(0,0,0,0.6)",
                }}>
                  <div style={{ fontFamily: "'Cormorant', serif", fontSize: "11px", letterSpacing: "0.2em", textTransform: "uppercase", color: "rgba(201,168,76,0.6)", marginBottom: "10px" }}>Year</div>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: "6px", marginBottom: "18px" }}>
                    {availableYears.map((y) => (
                      <button key={y} onClick={() => setFilterYear(filterYear === y ? "" : y)} style={{
                        padding: "6px 12px", cursor: "pointer",
                        background: filterYear === y ? "rgba(201,168,76,0.18)" : "transparent",
                        border: `1px solid ${filterYear === y ? GOLD : "rgba(201,168,76,0.2)"}`,
                        borderRadius: "1px", fontFamily: "'Playfair Display', serif", fontSize: "13px",
                        color: filterYear === y ? GOLD_LIGHT : "rgba(250,248,243,0.55)",
                      }}>{y}</button>
                    ))}
                  </div>

                  <div style={{ fontFamily: "'Cormorant', serif", fontSize: "11px", letterSpacing: "0.2em", textTransform: "uppercase", color: "rgba(201,168,76,0.6)", marginBottom: "10px" }}>Month</div>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: "6px", marginBottom: "18px" }}>
                    {MONTH_NAMES.map((name, i) => {
                      const mm = String(i + 1).padStart(2, "0");
                      const active = filterMonth === mm;
                      return (
                        <button key={mm} onClick={() => { setFilterMonth(active ? "" : mm); if (active) setFilterDay(""); }} style={{
                          padding: "8px 4px", cursor: "pointer",
                          background: active ? "rgba(201,168,76,0.18)" : "transparent",
                          border: `1px solid ${active ? GOLD : "rgba(201,168,76,0.2)"}`,
                          borderRadius: "1px", fontFamily: "'Cormorant', serif", fontSize: "13px",
                          color: active ? GOLD_LIGHT : "rgba(250,248,243,0.55)",
                        }}>{name}</button>
                      );
                    })}
                  </div>

                  <div style={{ fontFamily: "'Cormorant', serif", fontSize: "11px", letterSpacing: "0.2em", textTransform: "uppercase", color: "rgba(201,168,76,0.6)", marginBottom: "10px" }}>Day</div>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: "5px", marginBottom: "18px" }}>
                    {Array.from({ length: daysInSelectedMonth }, (_, i) => i + 1).map((d) => {
                      const dd = String(d).padStart(2, "0");
                      const active = filterDay === dd;
                      return (
                        <button key={dd} onClick={() => setFilterDay(active ? "" : dd)} style={{
                          padding: "6px 0", cursor: "pointer",
                          background: active ? "rgba(201,168,76,0.18)" : "transparent",
                          border: `1px solid ${active ? GOLD : "rgba(201,168,76,0.15)"}`,
                          borderRadius: "1px", fontFamily: "'Cormorant', serif", fontSize: "12px",
                          color: active ? GOLD_LIGHT : "rgba(250,248,243,0.5)",
                        }}>{d}</button>
                      );
                    })}
                  </div>

                  <div style={{ display: "flex", justifyContent: "space-between", gap: "10px" }}>
                    <button onClick={() => { setFilterYear(""); setFilterMonth(""); setFilterDay(""); }} style={{
                      padding: "8px 16px", background: "none", border: "1px solid rgba(201,168,76,0.25)", borderRadius: "1px",
                      cursor: "pointer", fontFamily: "'Cormorant', serif", fontSize: "12px", letterSpacing: "0.1em",
                      textTransform: "uppercase", color: "rgba(250,248,243,0.45)",
                    }}>Clear All</button>
                    <button onClick={() => setDatePanelOpen(false)} style={{
                      padding: "8px 20px", background: "rgba(201,168,76,0.14)", border: `1px solid ${GOLD}`, borderRadius: "1px",
                      cursor: "pointer", fontFamily: "'Cormorant', serif", fontSize: "12px", letterSpacing: "0.1em",
                      textTransform: "uppercase", color: GOLD_LIGHT,
                    }}>Done</button>
                  </div>
                </div>
              )}
            </div>

            {/* Ledger */}
            {sortedTxs.length === 0 ? null : isAmountSort ? (
              <div style={{ marginBottom: "28px" }}>
                {sortedTxs.map((t) => (
                  <div key={t.id} className="sa-ledger-row" style={{
                    display: "flex", alignItems: "center", gap: "14px",
                    padding: "13px 16px", marginBottom: "8px",
                    border: `1px solid ${t.type === "in" ? "rgba(201,168,76,0.22)" : "rgba(250,248,243,0.1)"}`,
                    borderRadius: "1px",
                    background: t.type === "in" ? "linear-gradient(90deg, rgba(201,168,76,0.06), transparent 60%)" : "transparent",
                  }}>
                    <span style={{
                      width: "7px", height: "7px", flexShrink: 0, transform: "rotate(45deg)",
                      background: t.type === "in" ? GOLD : "transparent",
                      border: `1.5px solid ${t.type === "in" ? GOLD : "rgba(250,248,243,0.4)"}`,
                    }} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontFamily: "'Cormorant', serif", fontSize: "16px", color: CREAM, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {t.comment || <span style={{ fontStyle: "italic", color: "rgba(250,248,243,0.3)" }}>No comment</span>}
                      </div>
                      <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                        <span style={{ fontFamily: "'Cormorant', serif", fontSize: "12px", letterSpacing: "0.12em", color: "rgba(250,248,243,0.3)" }}>
                          {dateLabel(t.date)} · {new Date(t.ts).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}
                        </span>
                      </div>
                    </div>
                    <div className="sa-ledger-amt" style={{ fontFamily: "'Playfair Display', serif", fontSize: "18px", fontWeight: 600, color: t.type === "in" ? GOLD_LIGHT : "rgba(250,248,243,0.75)", whiteSpace: "nowrap" }}>
                      {t.type === "in" ? "+" : "−"}{fmt(t.amount)}
                    </div>
                    <button onClick={() => deleteTx(t.id)} title="Delete" style={{
                      background: "transparent", border: "none", cursor: "pointer",
                      color: "rgba(250,248,243,0.25)", fontSize: "16px", padding: "4px 6px",
                      fontFamily: "'Cormorant', serif", transition: "color 0.2s",
                    }}
                      onMouseEnter={(e) => e.currentTarget.style.color = "rgba(201,168,76,0.9)"}
                      onMouseLeave={(e) => e.currentTarget.style.color = "rgba(250,248,243,0.25)"}
                    >×</button>
                  </div>
                ))}
              </div>
            ) : grouped.map(([date, list]) => {
              return (
                <div key={date} style={{ marginBottom: "28px" }}>
                  {list.map((t) => (
                    <div key={t.id} className="sa-ledger-row" style={{
                      display: "flex", alignItems: "center", gap: "14px",
                      padding: "13px 16px", marginBottom: "8px",
                      border: `1px solid ${t.type === "in" ? "rgba(201,168,76,0.22)" : "rgba(250,248,243,0.1)"}`,
                      borderRadius: "1px",
                      background: t.type === "in" ? "linear-gradient(90deg, rgba(201,168,76,0.06), transparent 60%)" : "transparent",
                    }}>
                      <span style={{
                        width: "7px", height: "7px", flexShrink: 0, transform: "rotate(45deg)",
                        background: t.type === "in" ? GOLD : "transparent",
                        border: `1.5px solid ${t.type === "in" ? GOLD : "rgba(250,248,243,0.4)"}`,
                      }} />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontFamily: "'Cormorant', serif", fontSize: "16px", color: CREAM, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                          {t.comment || <span style={{ fontStyle: "italic", color: "rgba(250,248,243,0.3)" }}>No comment</span>}
                        </div>
                        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                          <span style={{ fontFamily: "'Cormorant', serif", fontSize: "12px", letterSpacing: "0.12em", color: "rgba(250,248,243,0.3)" }}>
                            {new Date(t.ts).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}
                          </span>
                          {t.incomeType && (
                            <span style={{
                              fontFamily: "'Cormorant', serif", fontStyle: "italic", fontSize: "11px",
                              color: GOLD, border: `1px solid rgba(201,168,76,0.35)`, borderRadius: "1px",
                              padding: "1px 8px", whiteSpace: "nowrap",
                            }}>◆ {t.incomeType}</span>
                          )}
                        </div>
                      </div>
                      <div className="sa-ledger-amt" style={{ fontFamily: "'Playfair Display', serif", fontSize: "18px", fontWeight: 600, color: t.type === "in" ? GOLD_LIGHT : "rgba(250,248,243,0.75)", whiteSpace: "nowrap" }}>
                        {t.type === "in" ? "+" : "−"}{fmt(t.amount)}
                      </div>
                      <button onClick={() => deleteTx(t.id)} title="Delete" style={{
                        background: "transparent", border: "none", cursor: "pointer",
                        color: "rgba(250,248,243,0.25)", fontSize: "16px", padding: "4px 6px",
                        fontFamily: "'Cormorant', serif", transition: "color 0.2s",
                      }}
                        onMouseEnter={(e) => e.currentTarget.style.color = "rgba(201,168,76,0.9)"}
                        onMouseLeave={(e) => e.currentTarget.style.color = "rgba(250,248,243,0.25)"}
                      >×</button>
                    </div>
                  ))}
                </div>
              );
            })}
            </div>
          </div>
        )}

        {/* ═══════════ THE PLAN ═══════════ */}
        {tab === "plan" && (
          <div style={{ animation: "saFadeUp 0.45s ease" }}>

            {!planSummary ? (
              <div style={{ textAlign: "center", padding: "60px 20px", fontFamily: "'Cormorant', serif", fontStyle: "italic", fontSize: "16px", color: "rgba(250,248,243,0.3)" }}>
                No plan published yet — open Special Ashraf Finances in The Process (main app) once to sync this month's target.
              </div>
            ) : (() => {
              return (
                <>
                  <div className="sa-plan-grid" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "16px", marginBottom: "22px" }}>
                    <div className="sa-plan-card" style={{
                      position: "relative",
                      border: "1px solid rgba(201,168,76,0.2)", borderRadius: "1px", padding: "22px 22px 18px",
                      background: "linear-gradient(150deg, rgba(201,168,76,0.05) 0%, transparent 55%)",
                    }}>
                      <button onClick={refreshFromMainApp} disabled={refreshingPlan} aria-label="Refresh from Main App" style={{
                        position: "absolute", top: "10px", right: "10px",
                        background: "none", border: "none", padding: "4px",
                        cursor: refreshingPlan ? "default" : "pointer", color: GOLD, fontSize: "16px", lineHeight: 1,
                        opacity: refreshingPlan ? 0.5 : 1,
                      }}>↻</button>
                      <div style={{ fontFamily: "'Cormorant', serif", fontSize: "11px", letterSpacing: "0.24em", textTransform: "uppercase", color: "rgba(201,168,76,0.75)", marginBottom: "10px" }}>This Month Target</div>
                      <div style={{
                        fontFamily: "'Playfair Display', serif", fontSize: "28px", fontWeight: 600,
                        background: "linear-gradient(160deg, #F5D98B 0%, #C9A84C 45%, #7A5C0A 100%)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent", backgroundClip: "text",
                      }}>
                        {fmt(planSummary.target)} <span style={{ fontSize: "12px", fontFamily: "'Cormorant', serif", color: "rgba(201,168,76,0.6)", WebkitTextFillColor: "initial" }}>{CURRENCY}</span>
                      </div>
                    </div>
                    <div className="sa-plan-card" style={{
                      border: "1px solid rgba(201,168,76,0.2)", borderRadius: "1px", padding: "22px 22px 18px",
                      background: "linear-gradient(150deg, rgba(201,168,76,0.05) 0%, transparent 55%)",
                    }}>
                      <div style={{ fontFamily: "'Cormorant', serif", fontSize: "11px", letterSpacing: "0.24em", textTransform: "uppercase", color: "rgba(201,168,76,0.75)", marginBottom: "10px" }}>This Month Needed</div>
                      <div style={{
                        fontFamily: "'Playfair Display', serif", fontSize: "28px", fontWeight: 600,
                        background: "linear-gradient(160deg, #F5D98B 0%, #C9A84C 45%, #7A5C0A 100%)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent", backgroundClip: "text",
                      }}>
                        {fmt(planSummary.monthlyNeeded)} <span style={{ fontSize: "12px", fontFamily: "'Cormorant', serif", color: "rgba(201,168,76,0.6)", WebkitTextFillColor: "initial" }}>{CURRENCY}</span>
                      </div>
                    </div>
                  </div>

                  {/* Monthly Target */}
                  {planSummary && planSummary.target != null && (
                    <section className="sa-balance-section" style={{
                      textAlign: "center", padding: "26px 20px", marginBottom: "22px",
                      border: "1px solid rgba(201,168,76,0.2)", borderRadius: "1px",
                      background: "linear-gradient(150deg, rgba(201,168,76,0.05) 0%, transparent 55%)",
                      minHeight: "190px", boxSizing: "border-box",
                      display: "flex", flexDirection: "column", justifyContent: "center",
                    }}>
                      <div style={{ fontFamily: "'Cormorant', serif", fontSize: "10.5px", letterSpacing: "0.2em", textTransform: "uppercase", color: "rgba(201,168,76,0.65)", marginBottom: "8px", lineHeight: 1.3 }}>
                        Monthly Target
                        <span style={{ display: "block", fontFamily: "'Cormorant', serif", fontStyle: "italic", fontSize: "11.5px", letterSpacing: "normal", textTransform: "none", color: "rgba(201,168,76,0.5)" }}>
                          {new Date().toLocaleDateString("en-US", { month: "long", year: "numeric" })} <span style={{ color: "rgba(201,168,76,0.4)" }}>· {calDaysLeft} day{calDaysLeft === 1 ? "" : "s"} left</span>
                        </span>
                      </div>
                      <div style={{
                        fontFamily: "'Playfair Display', serif", fontSize: "22px", fontWeight: 600,
                        background: "linear-gradient(160deg, #F5D98B 0%, #C9A84C 45%, #7A5C0A 100%)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent", backgroundClip: "text",
                      }}>
                        {fmt(Math.round(tradingMonth))} <span style={{ fontSize: "13px", fontFamily: "'Cormorant', serif", color: "rgba(201,168,76,0.55)", WebkitTextFillColor: "initial" }}>/</span> {fmt(planSummary.target)} <span style={{ fontSize: "12px", fontFamily: "'Cormorant', serif", color: "rgba(201,168,76,0.55)", WebkitTextFillColor: "initial" }}>{CURRENCY}</span>
                      </div>
                      <div style={{ margin: "12px auto 0", width: "min(260px, 90%)" }}>
                        <div style={{ height: "5px", background: "rgba(250,248,243,0.06)", borderRadius: "2px", overflow: "hidden" }}>
                          <div style={{ height: "100%", width: `${Math.min(100, monthlyPct)}%`, background: `linear-gradient(90deg, ${GOLD}, ${GOLD_LIGHT})`, transition: "width 0.7s ease" }} />
                        </div>
                        <div style={{
                          fontFamily: "'Playfair Display', serif", fontSize: "15px", fontWeight: 600, marginTop: "8px",
                          background: "linear-gradient(160deg, #F5D98B 0%, #C9A84C 45%, #7A5C0A 100%)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent", backgroundClip: "text",
                        }}>
                          {monthlyPct}%
                        </div>
                      </div>
                    </section>
                  )}

                  {/* Yearly Target */}
                  {planSummary && planSummary.yearSurplusTarget != null && (
                    <section className="sa-balance-section" style={{
                      textAlign: "center", padding: "26px 20px", marginBottom: "22px",
                      border: "1px solid rgba(201,168,76,0.2)", borderRadius: "1px",
                      background: "linear-gradient(150deg, rgba(201,168,76,0.05) 0%, transparent 55%)",
                      minHeight: "190px", boxSizing: "border-box",
                      display: "flex", flexDirection: "column", justifyContent: "center",
                    }}>
                      <div style={{ fontFamily: "'Cormorant', serif", fontSize: "10.5px", letterSpacing: "0.2em", textTransform: "uppercase", color: "rgba(201,168,76,0.65)", marginBottom: "18px", lineHeight: 1.3 }}>
                        Yearly Target
                        <span style={{ display: "block", fontFamily: "'Cormorant', serif", fontStyle: "italic", fontSize: "11.5px", letterSpacing: "normal", textTransform: "none", color: "rgba(201,168,76,0.5)" }}>
                          {planSummary.yearRangeLabel}
                        </span>
                      </div>
                      <div className="sa-yearly-split" style={{ display: "flex", justifyContent: "center", gap: "28px", flexWrap: "wrap" }}>
                        <div style={{ textAlign: "center", flex: "1 1 160px" }}>
                          <div style={{ fontFamily: "'Cormorant', serif", fontStyle: "italic", fontSize: "11px", color: "rgba(201,168,76,0.55)", marginBottom: "6px" }}>
                            Target to Earn
                          </div>
                          <div style={{
                            fontFamily: "'Playfair Display', serif", fontSize: "18px", fontWeight: 600,
                            background: "linear-gradient(160deg, #F5D98B 0%, #C9A84C 45%, #7A5C0A 100%)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent", backgroundClip: "text",
                          }}>
                            {fmt(yearInAmt)} <span style={{ fontSize: "11px", fontFamily: "'Cormorant', serif", color: "rgba(201,168,76,0.55)", WebkitTextFillColor: "initial" }}>/</span> {fmt(planSummary.yearSurplusTarget)} <span style={{ fontSize: "11px", fontFamily: "'Cormorant', serif", color: "rgba(201,168,76,0.55)", WebkitTextFillColor: "initial" }}>{CURRENCY}</span>
                          </div>
                          <div style={{
                            fontFamily: "'Playfair Display', serif", fontSize: "13px", fontWeight: 600, marginTop: "6px",
                            background: "linear-gradient(160deg, #F5D98B 0%, #C9A84C 45%, #7A5C0A 100%)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent", backgroundClip: "text",
                          }}>{yearSurplusPct}%</div>
                        </div>
                        <div className="sa-yearly-divider" style={{ width: "1px", background: "rgba(201,168,76,0.2)" }} />
                        <div style={{ textAlign: "center", flex: "1 1 160px" }}>
                          <div style={{ fontFamily: "'Cormorant', serif", fontStyle: "italic", fontSize: "11px", color: "rgba(201,168,76,0.55)", marginBottom: "6px" }}>
                            Target Balance
                          </div>
                          <div style={{
                            fontFamily: "'Playfair Display', serif", fontSize: "18px", fontWeight: 600,
                            background: "linear-gradient(160deg, #F5D98B 0%, #C9A84C 45%, #7A5C0A 100%)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent", backgroundClip: "text",
                          }}>
                            {fmt(balance)} <span style={{ fontSize: "11px", fontFamily: "'Cormorant', serif", color: "rgba(201,168,76,0.55)", WebkitTextFillColor: "initial" }}>/</span> {fmt(planSummary.yearEndBalanceTarget)} <span style={{ fontSize: "11px", fontFamily: "'Cormorant', serif", color: "rgba(201,168,76,0.55)", WebkitTextFillColor: "initial" }}>{CURRENCY}</span>
                          </div>
                          <div style={{
                            fontFamily: "'Playfair Display', serif", fontSize: "13px", fontWeight: 600, marginTop: "6px",
                            background: "linear-gradient(160deg, #F5D98B 0%, #C9A84C 45%, #7A5C0A 100%)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent", backgroundClip: "text",
                          }}>{yearBalancePct}%</div>
                        </div>
                      </div>
                    </section>
                  )}
                </>
              );
            })()}
          </div>
        )}

        {/* ═══════════ TRACKING ═══════════ */}
        {tab === "tracking" && (
          <div style={{ animation: "saFadeUp 0.45s ease" }}>

            {/* Entry — simple, clean, gold. One box at a time, centered:
                Money In / Money Out → amount → comment → type → recorded → back to the two buttons. */}
            <section {...(txStep ? txSwipeHandlers : {})} style={{ minHeight: "calc(100vh - 300px)", display: "flex", flexDirection: "column", justifyContent: "center", padding: "10px 2px", touchAction: "pan-y" }}>
              {(() => {
                const anim = txLeaving ? `saStepOut ${TX_STEP_MS}ms ease forwards` : `saStepIn ${TX_STEP_MS + 80}ms cubic-bezier(.2,.8,.2,1)`;
                const line = txShake ? "#C0392B" : "rgba(201,168,76,0.45)";
                if (txFlash) return (
                  <div key="recorded" style={{ textAlign: "center", padding: "20px 0", animation: txLeaving ? anim : "saFadeUp 0.35s ease" }}>
                    <div style={{ fontFamily: "'Bodoni Moda', 'Didot', serif", fontOpticalSizing: "auto", fontVariantNumeric: "lining-nums", fontSize: "38px", fontWeight: 500, letterSpacing: "0.02em", background: "linear-gradient(160deg, #F5D98B 0%, #C9A84C 45%, #7A5C0A 100%)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent", backgroundClip: "text" }}>
                      {txFlash.type === "in" ? "+" : "−"}{groupAmount(String(txFlash.amount))} <span style={{ fontSize: "12px", letterSpacing: "0.3em" }}>{CURRENCY}</span>
                    </div>
                    <div style={{ fontFamily: "'Cinzel', serif", fontSize: "10px", letterSpacing: "0.35em", textTransform: "uppercase", color: "rgba(201,168,76,0.6)", marginTop: "8px" }}>{txFlash.comment} · {txFlash.incomeType}</div>
                  </div>
                );
                if (!txStep) return (
                  <div key="flows" style={{ display: "flex", gap: "12px", animation: anim }}>
                    {[["in", "Money In"], ["out", "Money Out"]].map(([id, label]) => (
                      <button key={id} onClick={() => txGo(() => {
                        setFlow(id); setAmount(""); setComment(""); setIncomeType(""); setTxTypeAttempted(false); setAddingNewType(false);
                        setTxStep("amount");
                      })} style={{
                        flex: 1, padding: "18px 10px", cursor: "pointer", background: "transparent",
                        border: "1px solid rgba(201,168,76,0.45)", borderRadius: "1px",
                        fontFamily: "'Cormorant', serif", fontSize: "15px", fontWeight: 600, letterSpacing: "0.2em", textTransform: "uppercase", color: GOLD_LIGHT,
                      }}>{label}</button>
                    ))}
                  </div>
                );
                // Champagne gold — softer, more luxurious than the UI gold.
                const LUX = "#DDB64E";
                const field = {
                  width: "100%", boxSizing: "border-box", padding: "6px 10px 0", background: "transparent", textAlign: "center",
                  border: "none", outline: "none", display: "block", caretColor: "transparent",
                  fontFamily: "'Cinzel', serif", letterSpacing: "0.08em",
                  // the header's gold (SPECIAL ASHRAF FINANCES): light → deep gold
                  background: "linear-gradient(160deg, #F5D98B 0%, #C9A84C 45%, #7A5C0A 100%)",
                  WebkitBackgroundClip: "text", backgroundClip: "text", WebkitTextFillColor: "transparent", color: LUX,
                };
                const key = (e) => { if (e.key === "Enter") { e.preventDefault(); txNext(); } if (e.key === "Escape") txGo(() => setTxStep(null)); };
                return (
                  <div key={txStep} style={{ position: "relative", padding: "18px 0", minHeight: "92px", display: "flex", flexDirection: "column", justifyContent: "center", animation: txShake ? "saShakeX 0.4s ease" : anim }}>
                    {txStep === "amount" && (
                      <input autoFocus type="text" inputMode="decimal" value={groupAmount(amount)} onKeyDown={key}
                        onChange={(e) => { const raw = e.target.value.replace(/[^0-9.]/g, "").replace(/(\..*)\./g, "$1"); setAmount(raw); }}
                        className="sa-lux-input" style={{ ...field, fontFamily: "'Bodoni Moda', 'Didot', serif", fontOpticalSizing: "auto", fontVariantNumeric: "lining-nums", fontSize: "50px", fontWeight: 500, letterSpacing: "0.02em", lineHeight: 1, padding: "6px 10px 0", height: "54px" }} />
                    )}
                    {txStep === "amount" && (
                      <div style={{ textAlign: "center", fontFamily: "'Cinzel', serif", fontSize: "9px", fontWeight: 600, letterSpacing: "0.45em", paddingLeft: "0.45em", lineHeight: 1, margin: "5px 0 4px", pointerEvents: "none",
                        background: "linear-gradient(160deg, #F5D98B 0%, #C9A84C 45%, #7A5C0A 100%)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent", backgroundClip: "text" }}>{CURRENCY}</div>
                    )}
                    {txStep === "comment" && (
                      <input autoFocus value={comment} onChange={(e) => setComment(e.target.value)} onKeyDown={key}
                        aria-label="Comment" className="sa-lux-input" style={{ ...field, fontSize: "22px", fontWeight: 600, textTransform: "uppercase" }} />
                    )}
                    {txStep === "type" && (addingNewType ? (
                      <input autoFocus value={newTypeDraft} onChange={(e) => setNewTypeDraft(e.target.value)}
                        onKeyDown={(e) => { if (e.key === "Enter") commitNewType(); if (e.key === "Escape") { setAddingNewType(false); setNewTypeDraft(""); } }}
                        onBlur={commitNewType} aria-label="New type" className="sa-lux-input"
                        style={{ ...field, fontSize: "22px", fontWeight: 600, textTransform: "uppercase" }} />
                    ) : (
                      <select autoFocus value={incomeType} onKeyDown={key}
                        onChange={(e) => { if (e.target.value === "__add_new__") { setAddingNewType(true); return; } setIncomeType(e.target.value); }}
                        style={{ ...field, textAlignLast: "center", fontSize: "22px", fontWeight: 600, textTransform: "uppercase", appearance: "none", WebkitAppearance: "none", cursor: "pointer" }}>
                        <option value="" style={{ background: INK }}></option>
                        {txTypes.map((t) => <option key={t} value={t} style={{ background: INK, color: GOLD_LIGHT, WebkitTextFillColor: GOLD_LIGHT }}>{t}</option>)}
                        <option value="__add_new__" style={{ background: INK, fontStyle: "italic", color: GOLD, WebkitTextFillColor: GOLD }}>+ Add new type…</option>
                      </select>
                    ))}
                    {/* where to tap — a faded gold line hugging the text, as wide as what's written */}
                    {(() => {
                      const shown = (txStep === "amount" ? groupAmount(amount) : txStep === "comment" ? comment : (addingNewType ? newTypeDraft : incomeType)).toUpperCase();
                      const font = txStep === "amount" ? "500 50px 'Bodoni Moda', serif" : "600 22px Cinzel, serif";
                      let w = 0;
                      try { const c = (window.__saMeasure ||= document.createElement("canvas").getContext("2d")); c.font = font; w = c.measureText(shown || "").width * 1.08; } catch { }
                      const width = Math.min(Math.max(w + 70, 160), 560);
                      return <div style={{ height: "1.5px", width: `${width}px`, maxWidth: "90%", margin: "1px auto 0", pointerEvents: "none", transition: "width 0.2s ease", background: `linear-gradient(90deg, transparent, ${txShake ? "#C0392B" : "rgba(221,182,78,0.85)"}, transparent)` }} />;
                    })()}
                  </div>
                );
              })()}
            </section>
          </div>
        )}


        {tab === "trading" && <TradingTab fin={fin} setFin={setFin} capital={capital} planSummary={planSummary} dailyTarget={dailyTarget} yearInAmt={yearInAmt} />}
      </div>
    </div>
  );
}
