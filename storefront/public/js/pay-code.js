// Aktionscode und Gutschein: dieselben Regeln wie im bisherigen Shop. START5 ist das Startgeschenk (5 % auf den ersten
// Kauf), alles andere ist ein persönlicher Gutschein mit festem Betrag, den der Shop-Server unter /api/voucher/<CODE> kennt.
// Gemerkt wird wie bisher im Zustand des Geräts (promo oder vc). Endgültig prüft der Server beim Bestellen.
import { cart, toast } from "./cart.js";
import { api, money, t } from "./shop.js";
import { CODE_RE, START_CODE, START_RATE, normCode } from "./pay-rechnen.js";

// Liefert { ok, text }: text ist die Meldung für den Kunden (Erfolg oder Fehler).
export async function applyCode(value) {
  const v = normCode(value);
  if (v === START_CODE) {
    cart.patch({ promo: START_RATE, vc: null });
    return { ok: true, text: t("Rabatt angewendet: 5 % auf deinen ersten Kauf") };
  }
  if (!CODE_RE.test(v)) return { ok: false, text: v ? t("Dieser Code ist nicht gültig.") : t("Bitte gib einen Aktionscode ein.") };
  try {
    const j = await api("/voucher/" + encodeURIComponent(v));
    if (!j || typeof j.code !== "string" || !(+j.amount > 0)) return { ok: false, text: t("Dieser Code ist nicht gültig.") };
    cart.patch({ vc: { code: j.code, amt: +j.amount, brand: j.brand }, promo: 0 });
    return { ok: true, text: t("Gutschein {0} eingetragen: {1} Nachlass", j.code, money(j.amount / 100)) };
  } catch (x) {
    // Keine Verbindung oder zu viele Versuche sind kein „ungültig“: dann stimmt die Meldung des Servers.
    return { ok: false, text: x.network || x.status === 429 || x.status >= 500 ? x.message : t("Dieser Code ist nicht gültig.") };
  }
}

export function removeCode() { cart.patch({ promo: 0, vc: null }); }

// ?code=CODE aus der Adresse: eintragen und aus der Adresszeile nehmen (Teilen und Lesezeichen ohne Code).
export function codeFromLink() {
  try {
    const u = new URL(location.href), c = normCode(u.searchParams.get("code"));
    if (!c || !CODE_RE.test(c)) return;
    u.searchParams.delete("code");
    history.replaceState(history.state, "", u.pathname + u.search + u.hash);
    // Warenkorb und Kasse zeichnen Code und Summe neu, sobald er eingetragen ist (Ereignis „cart:code“).
    setTimeout(() => applyCode(c).then(r => { if (r.ok) { toast(r.text); dispatchEvent(new Event("cart:code")); } }), 600);
  } catch {}
}
