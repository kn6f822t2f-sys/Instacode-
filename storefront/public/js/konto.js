// Konto: Schalter und Knöpfe der Einstellungen (Anmelde-Hinweise, Newsletter, Bewertungsanfragen, Passkeys,
// Anmeldemethoden, Abmelden, Konto löschen) und Codes kopieren im Reiter Abos. Die Seite kommt fertig vom Server.
import { api, t } from "./shop.js";
import { cart, toast } from "./cart.js";
import { busy, openSheet, copyText } from "./ui.js";
import { pkCan, pkAdd, pkMsg, pkForget } from "./passkey.js";

const $ = (sel, el = document) => el.querySelector(sel);
const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];
const msgOf = x => t((x && x.message) || "Das hat nicht geklappt. Bitte versuch es noch einmal.");
const root = $("[data-konto]");
const C = root ? JSON.parse(root.dataset.konto) : {};

// ---- Passkeys ----
async function refreshPasskeys() {
  const box = $("[data-pk-box]");
  if (!box) return;
  try {
    const r = await fetch("/_/konto/passkeys", { credentials: "same-origin", headers: { accept: "text/html" } });
    if (!r.ok) return;
    // Bruchstück vom eigenen Server (dort maskiert); als Knoten übernommen, nicht als Text in innerHTML.
    const doc = new DOMParser().parseFromString(await r.text(), "text/html");
    box.replaceChildren(...doc.body.childNodes);
  } catch {}
}
if (pkCan(C.pk)) $$("[data-pk-add]").forEach(b => { b.hidden = false; });
else $$("[data-pk-cant]").forEach(p => { p.hidden = false; });
$$("[data-pk-add]").forEach(b => b.addEventListener("click", async () => {
  if (b.disabled) return;
  busy(b, true);
  try { await pkAdd(); await refreshPasskeys(); if (b.hasAttribute("data-pk-once")) { b.hidden = true; const n = b.parentElement && b.parentElement.querySelector("a"); if (n) n.focus(); } toast(t("Passkey gespeichert. Ab jetzt meldest du dich mit einem Tipp an.")); }
  catch (x) { toast(pkMsg(x, true)); }
  busy(b, false);
}));

// Fokus nach Änderungen an der Liste: nächster Passkey, sonst „Passkey hinzufügen“, sonst die Überschrift.
function pkFocus() {
  const next = $("[data-pk-box] [data-pk-del]"), add = $("[data-pk-add]:not([hidden])"), h = $("#acSetPk");
  if (next || add) return next || add;
  if (h) h.tabIndex = -1;
  return h;
}

// ---- Rückfrage im Blatt (Passkey löschen, Anmeldung trennen) ----
const ask = $("[data-ask-sheet]");
function confirmSheet(title, text, go, action) {
  if (!ask) return;
  $("[data-ask-title]", ask).textContent = title;
  $("[data-ask-text]", ask).textContent = text;
  const btn = $("[data-ask-go]", ask), err = $("[data-ask-err]", ask);
  btn.textContent = go; err.textContent = "";
  ask._action = async () => {
    busy(btn, true);
    // Der Knopf, der das Blatt geöffnet hat, ist danach oft weg (Liste neu): Fokus an eine sinnvolle Stelle statt ins Leere.
    try { const to = await action(); ask.close(); if (to && to.isConnected) to.focus(); }
    catch (x) { err.textContent = msgOf(x); err.focus(); }
    busy(btn, false);
  };
  openSheet(ask);
}
if (ask) $("[data-ask-go]", ask).addEventListener("click", () => ask._action && ask._action());

document.addEventListener("click", async e => {
  const del = e.target.closest("[data-pk-del]");
  if (del) {
    const id = del.dataset.pkDel, name = del.dataset.name;
    return confirmSheet(t("Passkey löschen?"), t("Mit „{0}“ kannst du dich danach nicht mehr anmelden. Du kannst jederzeit einen neuen hinzufügen.", name), t("Passkey löschen"), async () => {
      await api("/passkeys/" + encodeURIComponent(id), { method: "DELETE" });
      pkForget(C.pk, id);
      await refreshPasskeys();
      toast(t("Passkey gelöscht"));
      return pkFocus();
    });
  }
  const link = e.target.closest("[data-link-del]");
  if (link) {
    const p = link.dataset.linkDel, name = link.dataset.name;
    return confirmSheet(t("{0} trennen?", name), t("Danach kannst du dich nicht mehr mit {0} anmelden. Du kannst die Verbindung jederzeit wieder herstellen.", name), t("Trennen"), async () => {
      await api("/auth/links/" + encodeURIComponent(p), { method: "DELETE" });
      location.reload();
    });
  }
  // Abo-Codes kopieren (Reiter Abos)
  const cp = e.target.closest("[data-copy]");
  if (cp) {
    if (await copyText(cp.dataset.copy)) return toast(t("Code kopiert"));
    // Ohne Zwischenablage: Code markieren, damit die Meldung stimmt und man ihn von Hand kopieren kann
    const val = cp.parentElement && cp.parentElement.querySelector(".code-val"), sel = getSelection();
    if (val && sel) { const r = document.createRange(); r.selectNodeContents(val); sel.removeAllRanges(); sel.addRange(r); }
    toast(t("Kopieren hat nicht geklappt. Der Code ist markiert: lange drücken und „Kopieren“ wählen."));
  }
});

// ---- Schalter: sofort umlegen, bei Fehler zurück ----
function switchOn(sel, save, said) {
  const sw = $(sel);
  if (!sw) return;
  sw.addEventListener("click", async () => {
    if (sw.getAttribute("aria-busy") === "true") return;
    const on = sw.getAttribute("aria-checked") !== "true";
    sw.setAttribute("aria-checked", String(on)); sw.setAttribute("aria-busy", "true");
    try { await save(on); toast(said(on)); }
    catch (x) { sw.setAttribute("aria-checked", String(!on)); toast(msgOf(x)); }
    sw.setAttribute("aria-busy", "false");
  });
}
switchOn("[data-alerts]", on => api("/me", { method: "PATCH", body: { loginAlerts: on } }), on => on ? t("Anmelde-Hinweise eingeschaltet") : t("Anmelde-Hinweise ausgeschaltet"));
switchOn("[data-review]", on => api("/consent/review", { method: "POST", body: { on } }), on => on ? t("Bewertungsanfragen eingeschaltet") : t("Bewertungsanfragen ausgeschaltet"));

// ---- Newsletter (Anmelden mit Bestätigung per E-Mail, Abmelden sofort) ----
const nl = $("[data-nl]");
if (nl) nl.addEventListener("click", async () => {
  if (nl.disabled) return;
  const on = nl.dataset.nl === "on", text = $("[data-nl-text]");
  busy(nl, true);
  try {
    if (on) {
      await api("/newsletter", { method: "POST", body: { email: C.email, source: "konto" } });
      text.textContent = t("Fast geschafft: Bitte bestätige die Anmeldung über den Link in unserer E-Mail.");
      nl.textContent = t("Erneut senden");
      $$("[data-nl-note]").forEach(x => { x.hidden = false; });
      toast(t("Bitte bestätige die Anmeldung in unserer E-Mail"));
    } else {
      await api("/newsletter/off", { method: "POST" });
      text.textContent = t("Neue Marken, Angebote und Aktionen per E-Mail. Abmelden geht jederzeit.");
      nl.textContent = t("Anmelden"); nl.dataset.nl = "on";
      $$("[data-nl-note]").forEach(x => { x.hidden = true; }); // Hinweis im Lösch-Blatt
      toast(t("Vom Newsletter abgemeldet"));
    }
  } catch (x) { toast(msgOf(x)); }
  busy(nl, false);
});

// ---- Abmelden ----
const out = $("[data-logout]");
if (out) out.addEventListener("click", async () => {
  busy(out, true);
  try { await api("/auth/logout", { method: "POST" }); } catch {}
  cart.patch({ user: null });
  location.assign("/login?abgemeldet=1");
});

// ---- Konto löschen: Blatt mit klarer Rückfrage und Häkchen ----
const delSheet = $("[data-del-sheet]");
if (delSheet) {
  $("[data-del-open]").addEventListener("click", () => { openSheet(delSheet); });
  const form = $("[data-del-form]", delSheet), ok = $('input[name="ok"]', form), err = $("[data-error]", form);
  ok.addEventListener("change", () => { if (ok.checked) err.textContent = ""; });
  form.addEventListener("submit", async e => {
    e.preventDefault();
    const btn = $("[type=submit]", form);
    if (btn.disabled) return;
    if (!ok.checked) { err.textContent = t("Bitte bestätige mit dem Häkchen, dass du dein Konto löschen möchtest."); ok.focus(); return; }
    busy(btn, true);
    try {
      await api("/me", { method: "DELETE" });
      cart.patch({ user: null, acct: 0 });
      location.assign("/login?geloescht=1");
    } catch (x) { err.textContent = msgOf(x); err.focus(); busy(btn, false); }
  });
}
