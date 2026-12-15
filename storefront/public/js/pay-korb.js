// Gemeinsames Werk für Warenkorb und Kasse: Warenkorb mit dem Sortiment abgleichen, Summen rechnen (sofort selbst,
// dann maßgeblich vom Shop-Server über POST /api/quote), Bon zeichnen, bezahlte Bestellung erkennen.
import { cart } from "./cart.js";
import { api, boot, money, t } from "./shop.js";
import { MAX_LINES, clampQ, infoKey, infoQuery, orderItems, promoCode, settle, totals, voucherOf, EMAIL_RE } from "./pay-rechnen.js";

export const cfg = { fee: boot.fee, feeT: boot.feeT, vat: boot.vat };
export const euro = cents => money((cents || 0) / 100);

// Alte Warenkörbe aufräumen: jede Zeile braucht ihren Schlüssel k, eine Zahl als Betrag und 1 bis 10 Stück.
export function tidy() {
  const list = cart.items();
  let dirty = list.length > MAX_LINES;
  const out = list.slice(0, MAX_LINES).filter(i => i && i.id != null && Number.isFinite(+i.a)).map(i => {
    const n = { ...i, a: +i.a, q: clampQ(i.q), k: i.k || Date.now().toString(36) + Math.random().toString(36).slice(2, 6) };
    if (n.a !== i.a || n.q !== i.q || n.k !== i.k) dirty = true;
    return n;
  });
  if (dirty || out.length !== list.length) cart.replace(out);
  return out;
}

// Auskunft des eigenen Servers je Marke und Betrag: Name, Betragsschild, Stückpreis, Bestand, Karte.
// Wirft bei jeder Störung. Dann bleibt der Warenkorb unangetastet (nichts wird entfernt, nur weil das Netz hakt).
export async function loadInfo(items) {
  const q = infoQuery(items);
  if (!q) return { info: new Map(), klarna: null };
  const r = await fetch("/_/kasse/korb?i=" + encodeURIComponent(q), { headers: { accept: "application/json" }, credentials: "same-origin" });
  const j = r.ok ? await r.json() : null;
  if (!j || !Array.isArray(j.items)) throw new Error("korb");
  return { info: new Map(j.items.map(x => [infoKey(x.id, x.a), x])), klarna: j.klarna || null };
}

// Warenkorb mit dem Sortiment abgleichen. Was es nicht mehr gibt, fliegt raus (wie bisher), der Aufrufer sagt es dem Kunden.
// Liefert { lines: [{ ...Zeile, x: Auskunft }], dropped: Anzahl, klarna }.
export async function syncCart() {
  const list = tidy();
  if (!list.length) return { lines: [], dropped: 0, klarna: null };
  const { info, klarna } = await loadInfo(list);
  const known = i => info.get(infoKey(i.id, i.a));
  // Entfernt wird nur auf eine klare Antwort hin: Fehlt zu einer Zeile die Auskunft, stimmt etwas mit der Antwort nicht.
  const slug = i => /^[\w.-]{1,80}$/.test(String(i.id));
  if (list.some(i => slug(i) && !known(i))) throw new Error("korb");
  const keep = list.filter(i => known(i) && known(i).ok);
  const dropped = list.length - keep.length;
  if (dropped) cart.replace(keep);
  return { lines: keep.map(i => ({ ...i, x: known(i) })), dropped, klarna };
}

export const localSums = lines => totals(lines.map(l => ({ unit: l.x.unit, q: l.q })), cart.state(), cfg);

// E-Mail-Adresse, die der Shop schon kennt: in der Kasse die eingetragene, sonst die zuletzt benutzte dieses Geräts.
export const knownEmail = () => { const m = String(cart.state().lastEmail || "").trim().toLowerCase(); return EMAIL_RE.test(m) ? m : ""; };

// Maßgebliche Summe vom Shop-Server. Antwort: { total, discount, fee, vat, lines: [{ label, amount }] } in Cent.
// Liefert { quote } oder { error, block }: block = der Server lehnt diesen Warenkorb ab (ausverkauft, Betrag gibt es nicht mehr).
let seq = 0;
export async function fetchQuote(lines, email) {
  const my = ++seq, state = cart.state();
  try {
    const quote = await api("/quote", { method: "POST", body: { items: orderItems(lines), promo: promoCode(state) || undefined, email: email || knownEmail() || undefined } });
    return my === seq ? { quote } : { stale: true };
  } catch (x) {
    if (my !== seq) return { stale: true };
    return { error: x, block: x.status === 400 ? x.message : "" };
  }
}

// Summen für die Anzeige: eigene Rechnung, darüber die Auskunft des Servers (siehe settle in pay-rechnen.js).
export function sumsOf(lines, quote, forced) {
  const state = cart.state();
  return settle(localSums(lines), quote, { hasCode: !!promoCode(state), cfg, forced });
}

// Text einer Bon-Zeile: „2 × Steam 20 €“.
export const rowText = l => `${l.q} × ${l.x.name}${l.x.label && l.x.label !== l.x.name ? " " + l.x.label : ""}`;
// Unterzeile eines Artikels: Betrag, Gültigkeit, Rufnummer, Geschenk.
export function subText(l, { where = false } = {}) {
  const parts = [l.x.label];
  if (where && l.x.where) parts.push(l.x.where);
  // Rufnummer und Adresse bleiben auch auf Arabisch von links nach rechts (Unicode-Isolierung, Text bleibt Text).
  const ltr = v => "\u2066" + String(v) + "\u2069";
  if (l.phone) parts.push(ltr(l.phone));
  if (l.gift && l.gift.to) parts.push(t("Geschenk an {0}", ltr(l.gift.to)));
  return parts.filter(Boolean).join(", ");
}

const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };

// Bon füllen. root enthält [data-bon-lines] für die Artikelzeilen, [data-row="…"] für Zeilen, die nur manchmal
// erscheinen, und [data-v="…"] für Beträge. detail: Unterzeile je Artikel (Kasse: was, wo gültig, für wen).
export function paintBon(root, lines, sums, { detail = false } = {}) {
  if (!root) return;
  const state = cart.state(), box = root.querySelector("[data-bon-lines]");
  if (box) box.replaceChildren(...lines.map(l => {
    // <bdi>: „2 × Steam 20 €“ bleibt auch auf Arabisch in seiner Reihenfolge.
    const row = el("div", "bon-row"), left = el("span");
    left.append(el("bdi", "", rowText(l)));
    if (detail) { const s = subText({ ...l, x: { ...l.x, label: "" } }, { where: true }); if (s) left.append(el("small", "ck-bon-sub", s)); }
    row.append(left, el("b", "", euro(l.x.unit * l.q)));
    return row;
  }));
  const set = (k, v) => root.querySelectorAll(`[data-v="${k}"]`).forEach(n => { n.textContent = v; });
  const show = (k, on) => root.querySelectorAll(`[data-row="${k}"]`).forEach(n => { n.hidden = !on; });
  const code = promoCode(state);
  show("sub", sums.discount > 0);
  set("sub", euro(sums.sub));
  show("discount", sums.discount > 0);
  set("discountLabel", voucherOf(state) ? t("Gutschein {0}", voucherOf(state).code) : t("Rabatt (5 %, Startgeschenk)"));
  set("discount", "−" + euro(sums.discount));
  show("fee", sums.fee > 0);
  set("fee", euro(sums.fee));
  set("total", euro(sums.total));
  show("vat", sums.vat > 0);
  set("vat", euro(sums.vat));
  show("pending", !!code && sums.pending);
  show("changed", !!sums.changed);
}

// Kommt jemand nach der Zahlung zurück (Zurück-Taste, Rückkehr vom Anbieter): Stand der letzten Bestellung dieses
// Warenkorbs holen. Bezahlt → die bestellten Zeilen aus dem Warenkorb nehmen. Was danach dazukam, bleibt liegen
// (ohne gemerkte Zeilen, etwa bei Bestellungen aus dem bisherigen Shop, wird wie bisher alles geleert).
// Liefert null oder { id, url, status, paid, rest (Zeilen, die noch im Warenkorb liegen), fail }.
export async function lastOrder() {
  const s = cart.state(), id = s.cartOrder, key = id && s.keys && s.keys[id];
  if (!id || !key) return null;
  const url = `/bestellung/${encodeURIComponent(id)}?k=${encodeURIComponent(key)}`;
  let o;
  try { o = (await api(`/orders/${encodeURIComponent(id)}?k=${encodeURIComponent(key)}`)).order; }
  catch (x) { if (x.status === 404) cart.patch({ cartOrder: null }); return null; }
  if (!o) return null;
  if (["processing", "delivered"].includes(o.status)) {
    const done = new Set(Array.isArray(s.cartKeys) ? s.cartKeys : []);
    const rest = done.size ? cart.items().filter(i => !done.has(i.k)) : [];
    cart.patch({ cart: rest, promo: 0, vc: null, cartOrder: null, cartKeys: null });
    return { id, url, status: o.status, paid: true, rest: rest.length };
  }
  if (["canceled", "refunded"].includes(o.status)) { cart.patch({ cartOrder: null, cartKeys: null }); return null; }
  return { id, url, status: o.status, paid: false, fail: o.pay_fail || null };
}

// Schlüssel der Bestellung merken (wie bisher im Zustand des Geräts): Die Bestellseite findet sie damit wieder.
// Dazu, welche Zeilen bestellt wurden (cartKeys), damit nach der Zahlung nur diese aus dem Warenkorb verschwinden.
export function rememberOrder(r) {
  const s = cart.state();
  cart.patch({ keys: { ...(s.keys || {}), [r.id]: r.key }, cartOrder: r.id, cartKeys: cart.items().map(i => i.k).filter(Boolean) });
}
export const orderUrl = r => `/bestellung/${encodeURIComponent(r.id)}?k=${encodeURIComponent(r.key)}`;

// Meldung in den Hinweisbereich der Seite setzen (ersetzt eine frühere mit demselben Namen).
export function note(box, name, text, { kind = "", link } = {}) {
  if (!box) return;
  box.querySelector(`[data-note="${name}"]`)?.remove();
  if (!text) return;
  const p = el("p", "msg" + (kind ? " msg-" + kind : ""));
  p.dataset.note = name;
  const body = el("span", "", text);
  if (link) { body.append(" "); const a = el("a", "link", link[1]); a.href = link[0]; body.append(a); }
  const tpl = document.querySelector(`template[data-icon="${kind === "ok" ? "check" : "info"}"]`);
  p.append(tpl ? tpl.content.cloneNode(true) : el("span"), body);
  box.append(p);
}

// Fehler an einem Feld zeigen oder wegnehmen. Das Feld nennt in aria-describedby zuerst sein Fehler-Element (danach den Hinweis).
const errBoxOf = input => document.getElementById((input.getAttribute("aria-describedby") || "").split(" ")[0]);
export function fieldBad(input, text) {
  const box = errBoxOf(input);
  input.setAttribute("aria-invalid", "true");
  if (box) box.textContent = text;
  input.scrollIntoView({ block: "center" });
  input.focus({ preventScroll: true });
}
export function fieldClear(input) {
  const box = errBoxOf(input);
  input.removeAttribute("aria-invalid");
  if (box) box.textContent = "";
}
