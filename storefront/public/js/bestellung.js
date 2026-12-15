// Bestellseite: Die Seite steht fertig da. Dieses Skript sieht nach, ob sich der Stand geändert hat (wie der Shop:
// erst oft, dann seltener), kopiert Codes, legt Artikel für einen neuen Versuch in den Warenkorb, bietet Gästen
// ein Konto an und meldet den Kauf genau einmal.
import { cart, toast } from "./cart.js";
import { boot, t, api, ev } from "./shop.js";
import { busy, copyText } from "./ui.js";

const root = document.querySelector("[data-or-root]");
if (root) start();

function start() {
  const id = root.dataset.id, qs = new URLSearchParams(location.search);
  const saved = () => { const k = cart.state().keys; return k && typeof k === "object" ? k : {}; };
  const urlKey = qs.get("k") || "";

  // Nicht gefunden, aber dieses Gerät kennt den Schlüssel noch (Link ohne Schlüssel, Sprachwechsel): damit öffnen.
  if (root.hasAttribute("data-or-missing")) {
    const k = saved()[id];
    if (k && k !== urlKey) location.replace(`/bestellung/${encodeURIComponent(id)}?k=${encodeURIComponent(k)}`);
    // Nummer eines Abos: Kennt dieses Gerät den Schlüssel des Vertrags, geht der Link gleich damit auf.
    const abo = root.querySelector("[data-or-abo]"), ak = abo && (cart.state().aboKeys || {})[abo.dataset.orAbo];
    if (ak) abo.href += "?k=" + encodeURIComponent(ak);
    return;
  }
  const live = () => root.querySelector("[data-or-live]");
  if (!live()) return;
  const key = urlKey || saved()[id] || "";
  // Schlüssel merken, damit die Bestellung auf diesem Gerät auch ohne Link aufgeht (wie bisher: state.keys).
  if (urlKey && saved()[id] !== urlKey) cart.patch({ keys: { ...saved(), [id]: urlKey } });
  // Angaben, die Stripe an die Rückkehr-Adresse hängt, gehören nicht in Verlauf und Lesezeichen.
  if (["payment_intent", "payment_intent_client_secret", "redirect_status", "setup_intent", "setup_intent_client_secret"].some(p => qs.has(p))) {
    ["payment_intent", "payment_intent_client_secret", "redirect_status", "setup_intent", "setup_intent_client_secret"].forEach(p => qs.delete(p));
    try { const rest = qs.toString(); history.replaceState(null, "", location.pathname + (rest ? "?" + rest : "")); } catch {}
  }

  let data = {};
  const say = root.querySelector("[data-or-say]");

  // ---- nach jedem Tausch: Knöpfe zeigen, Zeiten in Ortszeit, Kauf melden ----
  function wire() {
    const el = live();
    try { data = JSON.parse(el.dataset.or); } catch { data = {}; }
    el.querySelectorAll("[data-or-copy],[data-or-print],[data-or-again],[data-or-auto]").forEach(x => { x.hidden = false; });
    el.querySelectorAll("time[data-or-time]").forEach(x => {
      const d = new Date(x.dateTime);
      if (!isNaN(d)) x.textContent = d.toLocaleString(boot.locale || "de-DE", { dateStyle: "medium", timeStyle: "short" });
    });
    const closed = data.status === "canceled" || data.status === "refunded";
    root.querySelectorAll("[data-or-acct],[data-or-consent]").forEach(x => { if (closed) x.hidden = true; });
    bought();
  }

  // Bezahlt: Warenkorb leeren, wenn die Bestellung daraus kam, und den Kauf einmal je Bestellung melden.
  // Gemerkt wird wie bisher im gemeinsamen Speicher (höchstens 30 Nummern); die Listen des bisherigen Shops zählen mit.
  // Auf dieser Seite nur einmal prüfen (auch ohne Speicher, etwa wenn der Browser ihn sperrt).
  const fired = new Set();
  function bought() {
    const d = data;
    if (!d.paid || !d.id || fired.has(d.id)) return;
    fired.add(d.id);
    const once = () => { try {
      const s = cart.state();
      if (s.cartOrder === d.id) cart.patch({ cart: [], promo: 0, vc: null, cartOrder: null });
      const list = k => (Array.isArray(s[k]) ? s[k] : []);
      if ([...list("evp"), ...list("evb"), ...list("tkb")].includes(d.id)) return;
      cart.patch({ evp: [...list("evp"), d.id].slice(-30) });
      ev("purchase", { id: d.id, value: d.buy.value, currency: "EUR", items: d.buy.items, method: d.buy.method });
    } catch {} };
    // Zwei Tabs mit derselben Bestellung: nacheinander prüfen und merken, sonst zählt der Kauf doppelt.
    try { if (navigator.locks) navigator.locks.request("ic-kauf", once).catch(once); else once(); } catch { once(); }
  }

  // ---- Kopieren ----
  const selectAll = el => { try { const r = document.createRange(); r.selectNodeContents(el); const s = getSelection(); s.removeAllRanges(); s.addRange(r); return true; } catch { return false; } };
  async function copy(el) {
    if (await copyText(el.textContent.trim())) return true;
    // ältere Browser und eingebettete Ansichten: markieren und kopieren lassen
    let ok = false;
    if (selectAll(el)) { try { ok = document.execCommand("copy"); } catch {} }
    if (ok) getSelection().removeAllRanges();
    return ok;
  }
  async function onCopy(btn) {
    const el = document.getElementById(btn.dataset.orCopy);
    if (!el) return;
    if (!await copy(el)) { selectAll(el); toast(t("Kopieren hat nicht geklappt. Der Code ist markiert: lange drücken und „Kopieren“ wählen.")); return; }
    const label = btn.querySelector("[data-or-copy-text]");
    toast(btn.dataset.orCopy.endsWith("p") ? t("PIN kopiert") : t("Code kopiert"));
    btn.classList.add("is-done");
    if (label) label.textContent = t("Kopiert");
    clearTimeout(btn._t);
    btn._t = setTimeout(() => { btn.classList.remove("is-done"); if (label) label.textContent = t("Kopieren"); }, 2200);
    // Der Textmarker wandert zum nächsten Code, der noch nicht kopiert ist: so bleibt sichtbar, was noch fehlt.
    btn.dataset.orDone = "1";
    const next = [...live().querySelectorAll("[data-or-copy]")].find(b => !b.dataset.orDone);
    if (next && btn.classList.contains("btn-go")) { btn.classList.remove("btn-go"); next.classList.add("btn-go"); }
  }

  // ---- Artikel wieder in den Warenkorb ----
  const same = (c, i) => c.id === i.id && Math.round(c.a * 100) === Math.round(i.a * 100) && (c.phone || "") === (i.phone || "") && (c.gift ? c.gift.to : "") === (i.gift ? i.gift.to : "");
  function retry() {
    // Kam die Bestellung aus dem Warenkorb, liegt er noch da; beim Direktkauf wandern die Artikel jetzt hinein.
    for (const i of data.again || []) if (!cart.items().some(c => same(c, i))) cart.add(i);
    if (!cart.items().length) { toast(t("Diese Artikel gibt es gerade nicht mehr")); location.href = "/"; return; }
    location.href = "/kasse";
  }
  let againAt = 0;
  function again() {
    // Doppeltipp legt sonst alles zweimal in den Warenkorb.
    if (Date.now() - againAt < 1500) return;
    againAt = Date.now();
    let n = 0;
    for (const { gift, ...i } of data.again || []) { cart.add(i); ev("add_to_cart", { id: i.id, a: i.a, q: i.q }); n++; }
    toast(n ? t("Wieder im Warenkorb") : t("Diese Artikel gibt es nicht mehr"), n ? ["/warenkorb", t("Ansehen")] : null);
  }

  root.addEventListener("click", e => {
    const hit = sel => e.target.closest(sel);
    let b;
    if ((b = hit("[data-or-copy]"))) onCopy(b);
    else if (hit("[data-or-print]")) { try { print(); } catch {} }
    else if (hit("[data-or-retry]")) { e.preventDefault(); retry(); }
    else if (hit("[data-or-again]")) again();
    else if ((b = hit("[data-or-go]"))) {
      // Der Link öffnet die Einlöse-Seite in einem neuen Fenster; der Code liegt dann schon in der Zwischenablage.
      const el = document.getElementById(b.dataset.orGo);
      if (el) copy(el).then(ok => { if (ok) toast(t("Code kopiert. Füge ihn auf der Einlöse-Seite ein.")); });
    }
  });

  // ---- Nachsehen ----
  // Abstände wie im Shop: Zahlung offen alle 2,5 s; nach rund 40 s ohne Zahlung oder bei abgelehnter Zahlung alle 6 s
  // (ein später Erfolg dreht die Seite um); Zahlung in Bearbeitung alle 20 s; bezahlt erst alle 3 s, dann alle 15 s.
  let n = 0, errs = 0, timer = 0, skipped = false, running = false;
  const waitFor = () => data.fail || data.late ? (n < 90 ? 6000 : 0) : ({ awaiting_payment: 2500, payment_pending: 20000, processing: n < 20 ? 3000 : 15000 })[data.status] || 0;
  const pending = () => data.status === "awaiting_payment" || data.status === "payment_pending" || data.status === "processing";
  function plan(ms) {
    clearTimeout(timer);
    if (ms && n < 500) { timer = setTimeout(tick, ms); return; }
    // Schluss mit Nachsehen, aber noch kein Ergebnis: ehrlich sagen und Neuladen anbieten.
    const note = live().querySelector("[data-or-auto]");
    if (!note || !pending()) return;
    const a = document.createElement("a");
    a.className = "link"; a.href = location.href; a.textContent = t("Seite neu laden");
    note.replaceChildren(document.createTextNode(t("Wir sehen jetzt nicht mehr von selbst nach.") + " "), a);
  }
  async function tick() {
    if (running) return;
    if (document.hidden) { skipped = true; return; }
    running = true; n++;
    const late = data.status === "awaiting_payment" && !data.fail && (data.late || n > 16);
    let r = null, j = null;
    try {
      r = await fetch(`/_/bestellung/${encodeURIComponent(id)}/stand?k=${encodeURIComponent(key)}&sk=${encodeURIComponent(data.sk || "")}${late ? "&late=1" : ""}&hl=${encodeURIComponent(boot.lang || "de")}`, { headers: { accept: "application/json" }, credentials: "same-origin", cache: "no-store" });
      j = await r.json();
    } catch {}
    running = false;
    if (r && r.status === 404) { location.reload(); return; } // Bestellung gibt es nicht mehr: Die Seite erklärt, wie es weitergeht.
    if (!r || !r.ok || !j || !j.sk) { errs++; plan(Math.min(30000, 6000 * errs)); return; } // Aussetzer: später wieder, nichts wegnehmen
    errs = 0;
    if (j.html && j.sk !== data.sk) swap(j.html);
    plan(waitFor());
  }
  // Neuen Stand einsetzen: fertiges HTML vom eigenen Server (dort maskiert), in einem Zug getauscht, damit nichts flackert.
  function swap(markup) {
    const next = new DOMParser().parseFromString(markup, "text/html").querySelector("[data-or-live]"), old = live();
    if (!next || !old) return;
    const hadFocus = old.contains(document.activeElement);
    old.replaceWith(next);
    wire();
    const title = next.querySelector("[data-or-title]");
    if (say && title) say.textContent = title.textContent;
    if (hadFocus && title) title.focus({ preventScroll: true });
    if (title && scrollY > 240) toast(title.textContent, ["#inhalt", t("Ansehen")]);
  }
  document.addEventListener("visibilitychange", () => { if (!document.hidden && skipped) { skipped = false; tick(); } });
  addEventListener("pageshow", e => { if (e.persisted && pending()) tick(); });

  wire();
  plan(waitFor());
  account(id);
  consent(id, key);
}

// ---- Gast: Konto mit einem Tipp anlegen. Ein Code geht an die E-Mail der Bestellung; mit dem Code entsteht das Konto
// (oder die Anmeldung), und der Shop legt alle Gastbestellungen dieser Adresse hinein. ----
function account() {
  const box = root.querySelector("[data-or-acct]");
  // Kennt dieses Gerät schon ein Konto, bleibt das Angebot weg (wie bisher: state.acct).
  if (!box || cart.state().acct) return;
  const email = box.dataset.email, send = box.querySelector("[data-or-acct-send]"), form = box.querySelector("[data-or-acct-form]");
  const input = form.querySelector("input"), fieldErr = document.getElementById("orCodeErr"), err = box.querySelector("[data-or-acct-err]");
  const fail = (text, atField) => { (atField ? fieldErr : err).textContent = text; if (atField) { input.setAttribute("aria-invalid", "true"); input.focus(); } };
  const clear = () => { err.textContent = ""; fieldErr.textContent = ""; input.removeAttribute("aria-invalid"); };
  box.hidden = false;

  async function sendCode(btn) {
    if (btn.disabled) return;
    clear(); busy(btn, true);
    let ok = false;
    try { await api("/auth/code", { method: "POST", body: { email } }); ok = true; } catch (x) { fail(x.message); }
    busy(btn, false);
    if (!ok) return;
    send.hidden = true; form.hidden = false; input.value = "";
    toast(t("Code an {0} geschickt", email));
    input.focus({ preventScroll: true });
  }
  box.querySelector("[data-or-acct-go]").addEventListener("click", e => sendCode(e.currentTarget));
  box.querySelector("[data-or-acct-again]").addEventListener("click", e => sendCode(e.currentTarget));

  let sending = false;
  input.addEventListener("input", () => {
    input.value = input.value.replace(/\D/g, "").slice(0, 6);
    if (input.hasAttribute("aria-invalid")) clear();
    // requestSubmit fehlt in älteren Safari-Versionen (iOS 15): dann den Knopf drücken lassen.
    if (input.value.length === 6 && !sending) form.requestSubmit ? form.requestSubmit() : form.querySelector("[type=submit]").click();
  });
  form.addEventListener("submit", async e => {
    e.preventDefault();
    if (sending) return;
    clear();
    if (input.value.length !== 6) return fail(t("Bitte gib den 6-stelligen Code ein."), true);
    const btn = form.querySelector("[type=submit]");
    sending = true; busy(btn, true);
    try {
      const { user: u } = await api("/auth/verify", { method: "POST", body: { email, code: input.value } });
      // Wie bisher merken: Dieses Gerät kennt ein Konto, und wer angemeldet ist (so zeigt das Konto sofort den richtigen Stand).
      cart.patch({ acct: 1, ...(u ? { user: { name: u.name || (u.email || "").split("@")[0] || "Kunde", email: u.email || "", provider: u.google ? "google" : "email", loginAlerts: !!u.loginAlerts, verified: u.verified !== false && !u.needsEmail, needsEmail: !!u.needsEmail, emailHint: u.emailHint || "", logins: u.logins || [] } } : {}) });
      ev("login", { method: "code" });
      const h = box.querySelector("h2"), p = document.createElement("p"), a = document.createElement("a");
      h.textContent = t("Fertig. Die Bestellung liegt in deinem Konto.");
      p.textContent = t("Du bist angemeldet. Beim nächsten Mal geht es mit einem Code per E-Mail.");
      a.className = "btn btn-wide"; a.href = "/konto"; a.textContent = t("Zum Konto");
      box.querySelector("[data-or-acct-body]").replaceChildren(p, a);
      h.focus({ preventScroll: true });
      toast(t("Angemeldet. Die Bestellung liegt in deinem Konto."));
    } catch (x) { sending = false; busy(btn, false); fail(x.message, true); }
  });
}

// ---- Freiwillige Einwilligung in eine Bewertungsanfrage per E-Mail (Stand und Speichern beim Shop-Server) ----
async function consent(id, key) {
  const box = root.querySelector("[data-or-consent]");
  if (!box) return;
  let j;
  try { j = await api(`/consent/review?order=${encodeURIComponent(id)}&k=${encodeURIComponent(key)}`); } catch { return; }
  if (!box.isConnected || j.reviewed || j.asked) return;
  const c = box.querySelector("[data-or-consent-box]");
  if (j.account) box.querySelector("[data-or-consent-acct]").hidden = false;
  else { c.checked = !!j.on; box.querySelector("[data-or-consent-ask]").hidden = false; }
  box.hidden = false;
  c.addEventListener("change", async () => {
    const on = c.checked;
    try { await api("/consent/review", { method: "POST", body: { order: id, k: key, on } }); toast(on ? t("Danke! Wir fragen dich nach der Lieferung einmal per E-Mail.") : t("Keine Bewertungsanfrage per E-Mail")); }
    catch (x) { c.checked = !on; toast(x.message); }
  });
}
