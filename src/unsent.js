// Transactions added while the cloud is down (quota, offline) are never lost: "synced" = the cloud's copy this
// device last had; what changed here since is put onto the cloud's newest copy before it's used.
const SYNCED_KEY = "sa_fin_synced_copy_cf";
export const readSynced = () => { try { return JSON.parse(localStorage.getItem(SYNCED_KEY) || "null"); } catch { return null; } };
export const setSynced = (fin) => { try { localStorage.setItem(SYNCED_KEY, JSON.stringify(fin)); } catch { /* storage full */ } };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
export function mergeFin(synced, mine, theirs) {
  if (!mine || !Array.isArray(mine.txs)) return theirs;
  const base = new Map(((synced && synced.txs) || []).map((t) => [t.id, t])), cloud = new Map(theirs.txs.map((t) => [t.id, t])), here = new Map(mine.txs.map((t) => [t.id, t]));
  // the cloud's transactions: mine when edited here, gone when deleted here
  const kept = theirs.txs.filter((t) => !(base.has(t.id) && !here.has(t.id))).map((t) => (here.has(t.id) && base.has(t.id) && !same(here.get(t.id), base.get(t.id)) ? here.get(t.id) : t));
  // added here and not in the cloud (deleted elsewhere = it was synced → stays deleted)
  const added = mine.txs.filter((t) => !cloud.has(t.id) && !base.has(t.id));
  if (!added.length && same(kept, theirs.txs)) return theirs;
  return { ...theirs, txs: [...added, ...kept].sort((a, b) => String(b.date || "").localeCompare(String(a.date || ""))) };
}
