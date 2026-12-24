// The way to the database (Cloudflare), the same file in the main app, the companion and The Money Game.
//  • Every request carries the password's fingerprint; the password itself is never kept.
//  • Imported first in main.jsx, under every other use of fetch.
//  • The daily limit reached (402/429): nothing is sent for 15 min, then a single request goes to see.
import { CLOUD_URL } from "./cloudConfig.js";
export { CLOUD_URL };
const PASS_KEY = "sa_cloud_pass_flag"; // "_flag": this device only, never synced
const send = window.fetch.bind(window);
const WAIT = 15 * 60000;
let until = 0, asking = false, pass = null;
try { pass = localStorage.getItem(PASS_KEY); } catch { /* storage unavailable */ }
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
    if (res.status === 401 && pass) { pass = null; try { localStorage.removeItem(PASS_KEY); } catch { /* storage unavailable */ } location.reload(); } // the password was changed
    return res;
  }).finally(() => { asking = false; });
};

const fingerprint = async (s) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`special-ashraf:${s}`)))].map((b) => b.toString(16).padStart(2, "0")).join("");
const GOLD = "#C9A84C";
export function screen(html) {
  const el = document.createElement("div");
  el.style.cssText = "position:fixed;inset:0;z-index:99999;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:22px;padding:24px;background:linear-gradient(135deg,#1a0808,#0d0604 45%,#2a1408);color:#E2C97A;font-family:'Playfair Display',Georgia,serif;text-align:center";
  el.innerHTML = html;
  document.body.append(el);
  return el;
}
// → true when the password was just typed on this device (its first time on this database)
export function login() {
  if (pass) return Promise.resolve(false);
  return new Promise((done) => {
    const el = screen(`<div style="font-size:22px;letter-spacing:.14em;font-weight:700;color:${GOLD}">SPECIAL ASHRAF</div>
      <form style="display:flex;gap:10px;align-items:center;border-bottom:1px solid rgba(201,168,76,.5);padding-bottom:6px">
        <input type="password" autocomplete="current-password" aria-label="Password" style="background:none;border:0;outline:0;color:#F0DFA8;font:inherit;font-size:18px;width:210px;text-align:center">
        <button aria-label="Open" style="background:none;border:0;color:${GOLD};font-size:22px;cursor:pointer">→</button>
      </form><div role="alert" style="min-height:18px;font-size:13px;color:#E06A5B"></div>`);
    const input = el.querySelector("input"), msg = el.querySelector("[role=alert]");
    input.focus();
    el.querySelector("form").onsubmit = async (e) => {
      e.preventDefault();
      if (!input.value) return;
      msg.textContent = "";
      const p = await fingerprint(input.value);
      const res = await send(`${CLOUD_URL}/rest/v1/ashraf_data?key=eq.sa_rev&select=key,value`, withPass({}, p)).catch(() => null);
      if (!res) { msg.textContent = "No connection"; return; }
      if (res.status === 423) { msg.textContent = "Too many tries · 15 min"; return; }
      if (res.status === 401) { msg.textContent = "Wrong password"; input.select(); return; }
      if (!res.ok && res.status !== 503) { msg.textContent = `Error ${res.status}`; return; }
      pass = p;
      try { localStorage.setItem(PASS_KEY, p); } catch { /* storage unavailable: asked again next time */ }
      el.remove(); done(true);
    };
  });
}
