// The way to the database (Cloudflare), the same file in the main app, the companion and The Money Game.
//  • ASK_EVERY_TIME = true: the password is asked every time the app is opened (a new tab, the app closed and opened
//    again) and after 15 min away; its fingerprint lives only as long as the tab (sessionStorage).
//    false (asked 25 Dec 2026, "for now"): asked once on a device, then remembered there (localStorage), no lock.
//    The database itself always wants it: this only says how often he types it.
//  • Imported first in main.jsx, under every other use of fetch.
//  • The daily limit reached (402/429): nothing is sent for 15 min, then a single request goes to see.
import { CLOUD_URL } from "./cloudConfig.js";
export { CLOUD_URL };
const ASK_EVERY_TIME = false;
const PASS_KEY = "sa_cloud_pass_flag"; // "_flag": this device only, never synced
const KNOWN_KEY = "sa_cloud_known_flag"; // this device has been on this database before
const CHECK_KEY = "sa_cloud_check_flag"; // { salt, hash }: opens the app without connection (a slow hash, useless for the database)
const AWAY = 15 * 60000;
const send = window.fetch.bind(window);
const WAIT = 15 * 60000;
let until = 0, asking = false, pass = null;
try {
  pass = sessionStorage.getItem(PASS_KEY);
  if (!ASK_EVERY_TIME) { if (pass) localStorage.setItem(PASS_KEY, pass); else pass = localStorage.getItem(PASS_KEY); }
  else if (localStorage.getItem(PASS_KEY)) { localStorage.setItem(KNOWN_KEY, "1"); localStorage.removeItem(PASS_KEY); } // it used to be remembered
} catch { /* storage unavailable */ }
const withPass = (init = {}, p = pass) => ({ ...init, headers: { ...(init.headers || {}), Authorization: `Bearer ${p}` } });
const refused = () => Promise.resolve(new Response("{}", { status: 429 }));

window.fetch = function (input, init) {
  const url = typeof input === "string" ? input : (input && input.url) || String(input || "");
  if (!CLOUD_URL || !url.startsWith(`${CLOUD_URL}/`)) return send(input, init);
  if (until) {
    if (asking || Date.now() < until) return refused();
    asking = true;
  }
  return send(input, withPass(init)).then((res) => {
    if (res.status === 402 || res.status === 429) until = Date.now() + WAIT; else if (res.ok) until = 0;
    if (res.status === 401 && pass) { try { localStorage.removeItem(CHECK_KEY); } catch { /* storage unavailable */ } lock(); } // the password was changed
    return res;
  }).finally(() => { asking = false; });
};

const fingerprint = async (s) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`special-ashraf:${s}`)))].map((b) => b.toString(16).padStart(2, "0")).join("");
const slowHash = async (s, salt) => {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(s), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: new TextEncoder().encode(salt), iterations: 600000 }, k, 256);
  return [...new Uint8Array(bits)].map((b) => b.toString(16).padStart(2, "0")).join("");
};
const knownHere = async (s) => { try { const c = JSON.parse(localStorage.getItem(CHECK_KEY)); return !!c && (await slowHash(s, c.salt)) === c.hash; } catch { return false; } };
const remember = async (s) => { try { const salt = crypto.randomUUID(); localStorage.setItem(CHECK_KEY, JSON.stringify({ salt, hash: await slowHash(s, salt) })); } catch { /* storage unavailable */ } };
function lock() {
  pass = null;
  try { sessionStorage.removeItem(PASS_KEY); localStorage.removeItem(PASS_KEY); } catch { /* storage unavailable */ }
  location.reload();
}
// away 15 min (another tab, another app, the phone locked) → closed
let leftAt = 0, awayTimer = null;
document.addEventListener("visibilitychange", () => {
  clearTimeout(awayTimer);
  if (!pass || !ASK_EVERY_TIME) return;
  if (document.hidden) { leftAt = Date.now(); awayTimer = setTimeout(lock, AWAY); return; }
  if (leftAt && Date.now() - leftAt >= AWAY) { document.documentElement.style.visibility = "hidden"; lock(); }
});
const GOLD = "#C9A84C";
export function screen(html) {
  const el = document.createElement("div");
  el.style.cssText = "position:fixed;inset:0;z-index:99999;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:22px;padding:24px;background:linear-gradient(135deg,#1a0808,#0d0604 45%,#2a1408);color:#E2C97A;font-family:'Playfair Display',Georgia,serif;text-align:center";
  el.innerHTML = html;
  document.body.append(el);
  return el;
}
// → true the first time this device comes to this database
export function login() {
  if (pass) return Promise.resolve(false);
  return new Promise((done) => {
    const el = screen(`<div style="font-size:22px;letter-spacing:.14em;font-weight:700;color:${GOLD}">SPECIAL ASHRAF</div>
      <form style="display:flex;gap:10px;align-items:center;border-bottom:1px solid rgba(201,168,76,.5);padding-bottom:6px">
        <input type="text" name="username" autocomplete="username" value="special-ashraf" hidden>
        <input type="password" autocomplete="current-password" aria-label="Password" style="background:none;border:0;outline:0;color:#F0DFA8;font:inherit;font-size:18px;width:210px;text-align:center">
        <button aria-label="Open" style="background:none;border:0;color:${GOLD};font-size:22px;cursor:pointer">→</button>
      </form><div role="alert" style="min-height:18px;font-size:13px;color:#E06A5B"></div>`);
    const input = el.querySelector("input[type=password]"), msg = el.querySelector("[role=alert]");
    input.focus();
    el.querySelector("form").onsubmit = async (e) => {
      e.preventDefault();
      if (!input.value) return;
      msg.textContent = "";
      const typed = input.value, p = await fingerprint(typed);
      const res = await send(`${CLOUD_URL}/rest/v1/ashraf_data?key=eq.sa_rev&select=key,value`, withPass({}, p)).catch(() => null);
      if (res && res.status === 401) { msg.textContent = "Wrong password"; input.select(); return; }
      if (!res || (!res.ok && res.status !== 503)) { // no answer from the database: this device can still tell if it's the right one
        if (!(await knownHere(typed))) { msg.textContent = !res ? "No connection" : res.status === 423 ? "Too many tries · 15 min" : `Error ${res.status}`; return; }
      } else await remember(typed);
      pass = p;
      let first = false;
      try { (ASK_EVERY_TIME ? sessionStorage : localStorage).setItem(PASS_KEY, p); first = !localStorage.getItem(KNOWN_KEY); localStorage.setItem(KNOWN_KEY, "1"); } catch { /* storage unavailable */ }
      el.remove(); done(first);
    };
  });
}
