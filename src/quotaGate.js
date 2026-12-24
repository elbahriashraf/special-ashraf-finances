// The database's quota is used up (HTTP 402): every refused request still counts in the quota's logs. After one
// 402 nothing is sent for 15 min — requests get the same 402 from here — then a single one goes to see if it's back.
// Imported first in main.jsx, under every other use of fetch. Opening the page again asks right away.
const WAIT = 15 * 60000;
const send = window.fetch.bind(window);
let until = 0, asking = false;
const refused = () => Promise.resolve(new Response("{}", { status: 402 }));
window.fetch = function (input, init) {
  const url = typeof input === "string" ? input : (input && input.url) || String(input || "");
  if (!url.includes(".supabase.co/rest/")) return send(input, init);
  if (until) {
    if (asking || Date.now() < until) return refused();
    asking = true;
  }
  return send(input, init).then((res) => {
    if (res.status === 402) until = Date.now() + WAIT; else if (res.ok) until = 0;
    return res;
  }).finally(() => { asking = false; });
};
