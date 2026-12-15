// Gemeinsame Helfer im Browser: Einstellungen aus der Seite, Geldbeträge, Servicegebühr, Texte.
export const boot = (() => { try { return JSON.parse(document.getElementById("boot").textContent); } catch { return {}; } })();

const eur = new Intl.NumberFormat(boot.locale || "de-DE", { style: "currency", currency: "EUR" });
export const money = v => eur.format(v);

// Servicegebühr je Bestellung, gestaffelt nach Warenwert – dieselbe Rechnung wie auf dem Shop-Server.
export function feeCents(itemsCents) {
  const fee = +boot.fee || 0, T = boot.feeT;
  if (!fee || !itemsCents) return 0;
  if (!T || !T.t || !T.t.length) return fee;
  for (const [upTo, cents] of T.t) if (itemsCents <= upTo) return cents;
  return T.pct ? Math.round(itemsCents * T.pct / 100) : T.t[T.t.length - 1][1];
}

// Texte für Skripte: die Seite liefert die Übersetzungen der Sätze mit, die ihre Skripte brauchen.
const dict = (() => { try { return JSON.parse(document.getElementById("texte").textContent); } catch { return {}; } })();
export const t = (s, ...args) => (dict[s] || s).replace(/\{(\d+)\}/g, (m, i) => args[i] ?? m);

export async function api(path, { method = "GET", body } = {}) {
  const r = await fetch("/api" + path, { method, headers: { "Content-Type": "application/json", "X-IC": "1" }, body: body ? JSON.stringify(body) : undefined, credentials: "same-origin" });
  let j = {};
  try { j = await r.json(); } catch {}
  if (!r.ok) throw Object.assign(new Error(j.error || t("Verbindung fehlgeschlagen. Bitte versuch es erneut.")), { status: r.status, data: j });
  return j;
}
