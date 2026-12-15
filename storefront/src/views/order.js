// Bestellseite /bestellung/<nummer>: Hier bekommt die Käuferin ihren Code. Die Bestellung ist der Kassenbon;
// gelieferte Codes stehen in Punktschrift darüber. Der Server rendert alles fertig (geht ohne Skript),
// das Skript sieht nur nach, ob sich der Stand geändert hat, und kopiert Codes.
// Zustände des Shop-Servers: awaiting_payment, payment_pending, processing, delivered, canceled, refunded.
// Eine Teillieferung kennt er nicht: Codes kommen erst mit „delivered“, dann für alle Artikel zusammen.

import { html, raw } from "../html.js";
import { page } from "./layout.js";
import { cardFace } from "./card.js";
import { icon } from "./icons.js";
import { SHOP_ORIGIN, SHOP_HOST, shopFetch, getProductText } from "../shop.js";

// Bewertungsanfrage per E-Mail anbieten? Im Shop sind Bewertungen auf Wunsch des Inhabers abgeschaltet
// (dort fest „SOCIAL=false“), also bleibt das Kästchen aus, bis es hier eingeschaltet wird.
const REVIEWS = process.env.SHOP_REVIEWS === "1";
// Ohne Skript zählt niemand die Abrufe: Ist eine unbezahlte Bestellung so alt, kam die Zahlung nicht zustande.
const LATE_AFTER = 15 * 60e3;

const ID = /^[\w-]{3,40}$/;
const ABO_ID = /^AB-[A-Z0-9]{4,16}$/i; // Vertragsnummern der Abos; Bestellungen heißen IC-…
const STATUS = { awaiting_payment: "Warte auf Zahlung", payment_pending: "Zahlung in Bearbeitung", processing: "In Bearbeitung", delivered: "Geliefert", canceled: "Storniert", refunded: "Erstattet" };
const REDEEM = {
  steam: ["Öffne Steam und melde dich an.", "Klicke unten links auf „Spiel hinzufügen“ und dann „Ein Produkt bei Steam aktivieren“.", "Gib den Key ein und bestätige. Das Spiel erscheint in deiner Bibliothek."],
  ps5: ["Öffne auf der PS5 den PlayStation Store.", "Wähle oben das Menü mit den drei Punkten und dann „Code einlösen“.", "Gib den Code ein und bestätige."],
  xbox: ["Öffne den Microsoft Store oder redeem.microsoft.com.", "Melde dich mit deinem Microsoft-Konto an.", "Gib den 25-stelligen Code ein und bestätige."],
  xpc: ["Öffne redeem.microsoft.com oder den Microsoft Store.", "Melde dich mit deinem Microsoft-Konto an.", "Gib den Code ein. Das Spiel steht auf Xbox und Windows-PC bereit."],
  switch: ["Öffne den Nintendo eShop auf der Switch.", "Wähle links „Code einlösen“.", "Gib den Code ein und lade das Spiel herunter."],
  switch2: ["Öffne den Nintendo eShop auf der Switch 2.", "Wähle „Code einlösen“.", "Gib den Code ein und lade das Spiel herunter."],
  ea: ["Öffne die EA app und melde dich an.", "Klicke auf dein Profil und dann „Produktcode einlösen“.", "Gib den Code ein und starte den Download."],
  bnet: ["Öffne Battle.net und melde dich an.", "Klicke auf deinen Account und dann „Code einlösen“.", "Gib den Code ein und bestätige."],
  ubi: ["Öffne Ubisoft Connect und melde dich an.", "Wähle im Menü „Key aktivieren“.", "Gib den Key ein und bestätige."],
  rockstar: ["Öffne den Rockstar Games Launcher und melde dich an.", "Gehe zu „Einstellungen“ und dann „Code einlösen“.", "Gib den Code ein und starte den Download."],
  pc: ["Öffne minecraft.net/redeem.", "Melde dich mit deinem Microsoft-Konto an.", "Gib den Code ein und lade das Spiel herunter."],
};
// Dieselben Schritte wie auf der Produktseite (dort nicht exportiert); text = Schritte des Shops (Reloadly, siehe unten).
const redeemSteps = (p, name, t, text) => text && text.length ? text : p && p.type === "key" && REDEEM[p.plat] ? REDEEM[p.plat].map(s => t(s))
  : [t("Öffne den Dienst oder die App von {0}.", name), p && p.type === "sub" ? t("Wähle in deinem Konto „Code einlösen“ oder „Abo verlängern“.") : t("Wähle „Code einlösen“ oder „Guthaben aufladen“."), t("Gib den Code ein und bestätige.")];

// ---- Bestellung lesen ----
// Wie shopFetch, aber eigens für diesen einen Abruf: Der Schlüssel steht in der Adresse, und bei einem Fehler darf
// er nicht im Protokoll landen (shopFetch schreibt den ganzen Pfad mit). Liefert { status, order }.
export async function readOrder(req, id, key) {
  const h = req.headers, headers = {
    host: SHOP_HOST, "x-ic": "1", accept: "application/json",
    "x-forwarded-proto": h["x-forwarded-proto"] || "https",
    "x-forwarded-for": h["x-forwarded-for"] || req.socket?.remoteAddress || "",
  };
  for (const k of ["cookie", "user-agent", "accept-language"]) if (h[k]) headers[k] = h[k];
  try {
    const r = await fetch(`${SHOP_ORIGIN}/api/orders/${encodeURIComponent(id)}?k=${encodeURIComponent(key)}`, { headers, signal: AbortSignal.timeout(8000), redirect: "manual" });
    let data = {};
    try { data = await r.json(); } catch {}
    const o = r.ok && data && data.order;
    return { status: o && Array.isArray(o.items) ? 200 : r.ok ? 502 : r.status, order: o && Array.isArray(o.items) ? o : null };
  } catch (err) {
    console.error("[bestellung] Abruf fehlgeschlagen:", err.name || "Fehler");
    return { status: 502, order: null };
  }
}

// ---- Stand der Bestellung ----
// sk ändert sich genau dann, wenn die Seite anders aussehen muss. Das Skript vergleicht nur diesen Wert.
export function orderState(o, { late = false, now = Date.now() } = {}) {
  const open = o.status === "awaiting_payment" || o.status === "payment_pending";
  const fail = open && o.pay_fail ? o.pay_fail : null;
  const isLate = !fail && o.status === "awaiting_payment" && (late || now - (+o.created_at || now) > LATE_AFTER);
  const done = o.status === "delivered", end = o.status === "canceled" || o.status === "refunded" || !!fail || isLate;
  return { sk: o.status + (fail ? "|x" : isLate ? "|l" : ""), fail, late: isLate, done, end, wait: !done && !end, paid: !!o.paid_at, known: !!STATUS[o.status] };
}

// „CODE · PIN 1234“ trennen, damit der PIN nicht mitkopiert wird (so macht es auch die E-Mail).
export function splitCode(c) {
  const m = String(c).match(/^(.*?)\s*·\s*PIN\s*(.+)$/);
  return m ? { code: m[1], pin: m[2] } : { code: String(c), pin: null };
}

// Reloadly-Produkte (p.rl): Die Einlöse-Schritte kommen wie im Shop aus /api/product/<id>, je Produkt eine Stunde gemerkt.
// Höchstens 2 s warten: Die Codes sind wichtiger als die Anleitung, sonst gelten die allgemeinen Schritte.
const rlSteps = new Map();
export const parseSteps = s => String(s || "").replace(/<[^>]+>/g, " ").split(/(?<=[.!])\s+|\n+|\r+/).map(x => x.trim()).filter(x => x.length > 2).slice(0, 8);
async function redeemTexts(cat, o) {
  const ids = o.status !== "delivered" ? [] : [...new Set(o.items.filter(i => ownCodes(o, i).length && cat.get(i.brand)?.rl).map(i => i.brand))];
  const out = {};
  await Promise.all(ids.map(async id => {
    const hit = rlSteps.get(id);
    if (hit && Date.now() - hit.at < 3600e3) return (out[id] = hit.v);
    const j = await Promise.race([getProductText(id), new Promise(r => setTimeout(r, 2000, null).unref?.())]);
    if (!j || !("redeem" in j)) return; // keine Antwort: nicht merken, beim nächsten Mal neu fragen
    if (rlSteps.size > 500) rlSteps.clear();
    rlSteps.set(id, { at: Date.now(), v: parseSteps(j.redeem) });
    out[id] = rlSteps.get(id).v;
  }));
  return out;
}

const when = (t, ts) => Number.isFinite(+ts) && +ts > 0 ? html`<time datetime="${new Date(+ts).toISOString()}" data-or-time>${new Date(+ts).toLocaleString(t.locale, { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Berlin" })}</time>` : "";
const cents = (t, c) => t.money((+c || 0) / 100);
// Ziffernfolgen (Rufnummern) in Sätzen: In Schriften von rechts nach links würden die Zifferngruppen sonst vertauscht.
const ltr = v => "\u2066" + String(v ?? "") + "\u2069";
const isTopup = i => i.type === "topup";
const ownItem = i => !isTopup(i) && !i.gift_to; // Artikel, dessen Code die Käuferin selbst bekommt
const ownCodes = (o, i) => o.status === "delivered" && !isTopup(i) && !i.gift_to && Array.isArray(i.codes) ? i.codes : [];

function itemLabel({ t, cat }, p, i) {
  const a = i.face / 100;
  if (p && p.labels && p.amts.includes(a)) return cat.amountLabel(p, a, t.money);
  return t.money(a).replace(/[,.]00(?=\s|$)/, "");
}

// Liefert der Shop die meisten Bestellungen von selbst (wie im Shop: „auto“ oder „mixed“ mit Mehrheit)?
const fastAll = cfg => { const d = cfg.deliv || { mode: "manual" }; return d.mode === "auto" || (d.mode === "mixed" && d.share >= 0.5); };

// ---- Überschrift und Erklärung je Zustand ----
function headline(ctx, o, st) {
  const { t, cat } = ctx, d = cat.config.deliv || { mode: "manual", text: "bis zu 24 Stunden" }, time = t(d.text || "bis zu 24 Stunden");
  const fast = fastAll(cat.config);
  const topups = o.items.length > 0 && o.items.every(isTopup), gifts = o.items.filter(i => i.gift_to);
  if (st.fail) return [t("Zahlung nicht abgeschlossen"), t("{0} Es wurde nichts abgebucht. Versuch es noch einmal oder nimm eine andere Zahlungsart.", st.fail.msg ? String(st.fail.msg).slice(0, 200) : t("Die Zahlung hat nicht geklappt."))];
  if (st.late) return [t("Noch keine Zahlung eingegangen"), t("Falls du die Zahlung abgebrochen hast oder sie abgelehnt wurde: Es wurde nichts abgebucht. Du kannst es gleich noch einmal versuchen.")];
  switch (o.status) {
    case "awaiting_payment": return [t("Zahlung wird bestätigt"), t("Das dauert meist nur wenige Sekunden. Bitte lass diese Seite kurz offen.")];
    case "payment_pending": return [t("Zahlung in Bearbeitung"), t("Deine Zahlungsart braucht etwas länger. Wir melden uns per E-Mail, sobald sie bestätigt ist.")];
    case "processing":
      if (topups) return [t("Wir buchen dein Guthaben"), t("Deine Zahlung ist eingegangen. Die Lieferzeit beträgt {0}. Sobald das Guthaben gebucht ist, schreiben wir an {1}. Du kannst diese Seite schließen.", time, o.email)];
      // Nur Geschenke und Aufladungen: Hier erscheint später kein Code, also auch keinen ankündigen.
      if (!o.items.some(ownItem)) return [gifts.length === o.items.length ? (gifts.length > 1 ? t("Wir bereiten deine Geschenke vor") : t("Wir bereiten dein Geschenk vor")) : t("Wir bereiten deine Bestellung vor"),
        t("Deine Zahlung ist eingegangen. Die Lieferzeit beträgt {0}. Sobald alles erledigt ist, schreiben wir an {1}. Du kannst diese Seite schließen.", time, o.email)];
      return [t("Wir bereiten deine Codes vor"), fast
        ? t("Deine Zahlung ist eingegangen. Meist dauert das nur Sekunden. Falls wir die Bestellung noch kurz prüfen, schicken wir die Codes an {0}, sobald sie fertig sind (Lieferzeit dann {1}). Du kannst diese Seite schließen.", o.email, time)
        : t("Deine Zahlung ist eingegangen. Die Lieferzeit beträgt {0}. Sobald die Codes fertig sind, schicken wir sie an {1} und zeigen sie hier. Du kannst diese Seite schließen.", time, o.email)];
    case "delivered": {
      const n = o.items.reduce((s, i) => s + ownCodes(o, i).length, 0);
      if (n === 1) return [t("Dein Code ist da"), t("Er steht unten zum Kopieren bereit und wurde auch an {0} gesendet.", o.email)];
      if (n > 1) return [t("Deine Codes sind da"), t("Sie stehen unten zum Kopieren bereit und wurden auch an {0} gesendet.", o.email)];
      if (topups) return [t("Dein Guthaben ist gebucht"), t("Wir haben das Guthaben auf die angegebene Nummer gebucht. Noch nicht da? Warte ein paar Minuten und frag dein Guthaben beim Anbieter ab.")];
      if (gifts.length && gifts.length === o.items.length) return [gifts.length > 1 ? t("Deine Geschenke sind verschickt") : t("Dein Geschenk ist verschickt"), t("Wir haben den Code per E-Mail an {0} geschickt.", [...new Set(gifts.map(i => i.gift_to))].join(", "))];
      return [t("Deine Bestellung ist geliefert"), ""];
    }
    case "canceled": return [t("Bestellung storniert"), t("Die Zahlung wurde nicht abgeschlossen. Es wurde nichts abgebucht.")];
    case "refunded": return [t("Bestellung erstattet"), t("Wir konnten leider nicht liefern und haben den Betrag erstattet. Je nach Zahlungsart kann es einige Werktage dauern, bis das Geld wieder auf deinem Konto ist.")];
    default: return [t("Bestellung {0}", o.id), t("Den aktuellen Stand erfährst du bei uns. Schreib uns mit deiner Bestellnummer.")];
  }
}

// Verlauf für wartende Bestellungen: was schon erledigt ist, was gerade läuft, was noch kommt.
function steps(ctx, o, st) {
  const { t, cat } = ctx, time = t((cat.config.deliv && cat.config.deliv.text) || "bis zu 24 Stunden");
  const open = o.status === "awaiting_payment" || o.status === "payment_pending", busy = o.status === "processing";
  const topups = o.items.length > 0 && o.items.every(isTopup);
  // Der Shop liefert von Hand: sagen, was gerade passiert (wie in der E-Mail zur Zahlung). Liefert er meist von selbst, heißt es nur „läuft gerade“.
  const byHand = !fastAll(cat.config) && !topups;
  const list = [
    [t("Bestellung aufgegeben"), when(t, o.created_at), 1],
    [t("Zahlung bestätigt"), open ? t("wird bestätigt") : when(t, o.paid_at), st.paid ? 1 : open ? 2 : 0],
    [topups ? t("Guthaben wird gebucht") : o.items.some(ownItem) ? t("Codes werden vorbereitet") : t("Bestellung wird vorbereitet"), !busy ? "" : byHand ? t("Wir sehen uns die Bestellung kurz an, bevor sie rausgeht.") : t("läuft gerade"), busy ? 2 : 0],
    [t("Geliefert"), o.items.some(ownItem) ? t("per E-Mail und auf dieser Seite, Lieferzeit {0}", time) : t("Lieferzeit {0}", time), 0],
  ];
  return html`<ol class="or-steps" aria-label="${t("Verlauf")}">${list.map(([name, sub, s]) => html`<li class="or-step${s === 1 ? " is-done" : s === 2 ? " is-now" : ""}"${s === 2 ? raw(' aria-current="step"') : ""}><span class="or-step-dot">${s === 1 ? icon("check") : ""}</span><span class="or-step-text"><b>${name}</b>${sub ? html`<small>${sub}</small>` : ""}</span></li>`)}</ol>`;
}

// ---- Codes ----
function codeBlock(t, id, label, value, { go = false, aria } = {}) {
  return html`<div class="or-code"><span class="or-code-label" id="${id}l">${label}</span>
  <div class="code"><span class="code-val" id="${id}" translate="no"><bdi dir="ltr">${value}</bdi></span><button class="btn btn-s${go ? " btn-go" : ""}" type="button" data-or-copy="${id}" aria-label="${aria}" hidden>${icon("copy")}<span data-or-copy-text>${t("Kopieren")}</span></button></div></div>`;
}

function codesSection(ctx, o, texts = {}) {
  const { t, cat } = ctx;
  const total = o.items.reduce((s, i) => s + ownCodes(o, i).length, 0);
  const test = o.items.some(i => ownCodes(o, i).some(c => /^TEST-/.test(c)));
  // Der Textmarker liegt auf dem ersten Code; das Skript schiebt ihn nach dem Kopieren zum nächsten.
  let n = 0, how = 0;
  const blocks = o.items.map(i => {
    const p = cat.get(i.brand), codes = ownCodes(o, i), many = codes.length > 1;
    let inner;
    if (isTopup(i)) inner = html`<p class="msg msg-ok">${icon("check")}<span>${t("Guthaben wurde auf {0} gebucht.", ltr(i.phone))}</span></p>`;
    else if (i.gift_to) inner = html`<p class="msg msg-ok">${icon("check")}<span>${t("Der Code wurde an {0} gesendet.", i.gift_to)}</span></p>`;
    else inner = html`${codes.map((c, j) => {
      // Einzelner Code: „Code“ statt „Dein Code“, die Überschrift darüber sagt es schon.
      const { code, pin } = splitCode(c), id = "oc" + (++n), label = many ? t("Code {0} von {1}", j + 1, codes.length) : t("Code");
      return html`${codeBlock(t, id, label, code, { go: n === 1, aria: many ? t("Code {0} von {1} kopieren", j + 1, codes.length) : t("Code kopieren") })}${pin ? codeBlock(t, id + "p", t("PIN"), pin, { aria: t("PIN kopieren") }) : ""}`;
    })}
    ${codes.length < (+i.qty || 1) ? html`<p class="msg msg-bad">${icon("info")}<span>${!codes.length ? t("Für diesen Artikel steht hier noch kein Code. Schreib uns mit deiner Bestellnummer, wir kümmern uns darum.")
      : (+i.qty || 1) - codes.length > 1 ? t("Hier fehlen noch {0} Codes. Schreib uns mit deiner Bestellnummer, wir kümmern uns darum.", (+i.qty || 1) - codes.length)
      : t("Hier fehlt noch ein Code. Schreib uns mit deiner Bestellnummer, wir kümmern uns darum.")}</span></p>` : ""}
    ${codes.length ? html`<div class="or-redeem">
      ${p && p.ru && p.ru.url ? html`<a class="btn btn-s" href="/go/${p.id}" target="_blank" rel="noopener noreferrer"${codes.length === 1 ? html` data-or-go="oc${n}"` : ""}>${t("Jetzt einlösen")}${icon("ext")}<span class="vh"> (${t("öffnet ein neues Fenster")})</span></a>` : ""}
      <details class="or-how"${how++ ? "" : raw(" open")}><summary>${t("So löst du den Code ein")}${icon("down")}</summary>
        <ol class="redeem">${redeemSteps(p, i.name, t, texts[i.brand]).map(s => html`<li>${s}</li>`)}</ol>
        <p><a class="link" href="/hilfe">${t("Klappt nicht? Hilfe beim Einlösen")}</a></p>
      </details>
    </div>` : ""}`;
    return html`<article class="or-item">
    <header class="or-item-head">${p ? html`<span class="or-item-card" aria-hidden="true">${cardFace(p, { size: 64 })}</span>` : ""}<span><b class="or-item-name">${i.name}</b><small>${itemLabel(ctx, p, i)}${+i.qty > 1 ? html` × ${i.qty}` : ""}</small></span></header>
    ${inner}
  </article>`;
  });
  return html`<section class="or-codes" aria-labelledby="orCodesH">
  <h2 class="or-h" id="orCodesH">${total > 1 ? t("Deine Codes") : total === 1 ? t("Dein Code") : t("Deine Bestellung")}</h2>
  ${test ? html`<p class="note">${icon("info")}<span>${t("Testbestellung: Diese Codes stammen vom Testcode-Generator und sind nicht einlösbar.")}</span></p>` : ""}
  ${blocks}
</section>`;
}

// ---- Kassenbon ----
function receipt(ctx, o, st) {
  const { t, cat } = ctx;
  const pill = st.fail || st.late ? ["pill-bad", t("Nicht bezahlt")]
    : [{ delivered: "pill-ok", canceled: "pill-bad", refunded: "" }[o.status] ?? "pill-wait", st.known ? t(STATUS[o.status]) : t("Stand unklar")];
  const pay = st.fail || st.late || o.status === "canceled" ? t("nicht bezahlt") : o.status === "refunded" ? t("erstattet") : st.paid ? t("bezahlt über Stripe") : t("noch offen");
  const vat = +cat.config.vat || 0;
  // Rabatt mit Minus: Von rechts nach links setzt Intl die Richtungszeichen selbst, sonst wandert das Minus ans Ende.
  return html`<section class="bon or-bon" aria-labelledby="orBonH">
  <header class="or-bon-top">
    <p class="or-bon-shop"><span aria-hidden="true">instantcodes</span><span class="or-print"> ${t("Beleg zur Bestellung {0}", o.id)}</span></p>
    <h2 class="vh" id="orBonH">${st.paid ? t("Beleg") : t("Übersicht")}</h2>
    <span class="pill ${pill[0]}">${pill[1]}</span>
  </header>
  <dl class="or-meta">
    <div><dt>${t("Bestellnummer")}</dt><dd class="or-dot" translate="no">${o.id}</dd></div>
    <div><dt>${t("Bestellt am")}</dt><dd class="or-dot">${when(t, o.created_at)}</dd></div>
    ${st.paid ? html`<div><dt>${t("Bezahlt am")}</dt><dd class="or-dot">${when(t, o.paid_at)}</dd></div>` : ""}
    ${o.delivered_at ? html`<div><dt>${t("Geliefert am")}</dt><dd class="or-dot">${when(t, o.delivered_at)}</dd></div>` : ""}
    ${o.name ? html`<div><dt>${t("Name")}</dt><dd>${o.name}</dd></div>` : ""}
    ${o.email ? html`<div><dt>${t("E-Mail")}</dt><dd class="or-mail">${o.email}</dd></div>` : ""}
  </dl>
  <ul class="or-lines">
    ${o.items.map(i => { const p = cat.get(i.brand); return html`<li class="bon-row"><span>${i.qty} × ${i.name}<small>${itemLabel(ctx, p, i)}${i.phone ? html`, ${t("Aufladung für {0}", ltr(i.phone))}` : ""}${i.gift_to ? html`, ${t("Geschenk an {0}", i.gift_to)}` : ""}</small></span><b>${cents(t, (i.unit != null ? i.unit : i.face) * i.qty)}</b></li>`; })}
  </ul>
  <div class="or-sums">
    ${o.discount || o.fee ? html`<div class="bon-row"><span>${t("Zwischensumme")}</span><b>${cents(t, o.subtotal)}</b></div>` : ""}
    ${o.discount ? html`<div class="bon-row"><span>${t("Rabatt")}</span><b>${t.rtl ? cents(t, -o.discount) : "−" + cents(t, o.discount)}</b></div>` : ""}
    ${o.fee ? html`<div class="bon-row"><span><a href="/preise">${t("Servicegebühr")}</a></span><b>${cents(t, o.fee)}</b></div>` : ""}
    <div class="bon-row bon-sum"><span>${t("Summe")}</span><b>${cents(t, o.total)}</b></div>
    ${o.vat ? html`<div class="bon-row bon-note"><span>${vat ? t("darin {0} % MwSt.", String(vat).replace(".", ",")) : t("darin MwSt.")}</span><span>${cents(t, o.vat)}</span></div>` : ""}
    <div class="bon-row or-pay"><span>${t("Zahlung")}</span><span>${pay}</span></div>
  </div>
  ${st.paid && o.status !== "refunded" ? html`<p class="bon-foot">${t("Danke für deinen Einkauf.")}</p>` : ""}
</section>`;
}

// Artikel, die es so noch gibt: für „Nochmal versuchen“ und „Erneut kaufen“ (das Skript legt sie in den Warenkorb).
const againItems = (cat, o) => o.items.map(i => {
  const p = cat.get(i.brand), a = i.face / 100;
  if (!p || !p.amts.includes(a)) return null;
  return { id: p.id, a, q: +i.qty || 1, ...(isTopup(i) ? { type: "topup" } : {}), ...(i.phone ? { phone: i.phone } : {}), ...(i.gift_to ? { gift: { to: i.gift_to, name: i.gift_from || "", msg: i.gift_msg || "", design: i.gift_design || 0 } } : {}) };
}).filter(Boolean);

// ---- Der Teil der Seite, der sich mit dem Stand ändert (das Skript tauscht genau diesen Block) ----
export function orderLive(ctx, o, { late = false, user = null, texts = {} } = {}) {
  const { t, cat } = ctx, st = orderState(o, { late });
  const [title, lead] = headline(ctx, o, st);
  const retry = !!st.fail || st.late || o.status === "canceled";
  const sup = cat.config.support || "info@instantcodes.de";
  // Für das Skript: Stand, Kaufmeldung (einmal je Bestellung) und die Artikel für den Warenkorb. Keine Codes.
  const data = {
    id: o.id, sk: st.sk, status: o.status, fail: !!st.fail, late: st.late, paid: st.paid && (o.status === "processing" || o.status === "delivered"),
    buy: { value: Math.round(+o.total || 0) / 100, method: o.channel || "", items: o.items.map(i => ({ id: i.brand, name: i.name, a: i.face / 100, q: +i.qty || 1, price: (i.unit != null ? i.unit : i.face) / 100 })) },
    again: againItems(cat, o),
  };
  return html`<div class="or-live stack-l" data-or-live data-or="${JSON.stringify(data)}">
<header class="or-head">
  <h1 class="page-title" tabindex="-1" data-or-title>${title}</h1>
  ${lead ? html`<p class="page-lead">${lead}</p>` : ""}
  ${retry ? html`<div class="or-retry"><a class="btn btn-go btn-wide" href="/warenkorb" data-or-retry>${t("Nochmal versuchen")}</a><a class="btn btn-wide" href="/hilfe">${t("Hilfe")}</a></div>` : ""}
  ${st.wait && st.known ? steps(ctx, o, st) : ""}
  ${st.wait && st.known || (retry && o.status !== "canceled") ? html`<p class="or-auto" data-or-auto hidden><span class="spin" aria-hidden="true"></span><span data-or-auto-text>${t("Diese Seite aktualisiert sich von selbst.")}</span></p>
  <noscript><p class="or-auto"><a class="link" href="">${t("Seite neu laden")}</a> ${t("zeigt den neuesten Stand.")}</p></noscript>` : ""}
</header>
${st.done ? codesSection(ctx, o, texts) : ""}
${receipt(ctx, o, st)}
<div class="or-acts">
  ${st.paid && o.status !== "refunded" ? html`<button class="btn btn-s" type="button" data-or-print hidden>${t("Beleg drucken")}</button>
  <a class="btn btn-s" href="mailto:${sup}?subject=${encodeURIComponent(t("Rechnung zu Bestellung {0}", o.id))}">${t("Rechnung anfordern")}</a>` : ""}
  ${st.done && data.again.length ? html`<button class="btn btn-s" type="button" data-or-again hidden>${t("Erneut kaufen")}</button>` : ""}
  ${user ? html`<a class="btn btn-s" href="/konto/bestellungen">${t("Meine Bestellungen")}</a>` : ""}
  ${!st.done && !retry ? html`<a class="btn btn-s" href="/hilfe">${t("Hilfe")}</a>` : ""}
  <a class="btn btn-s" href="/">${t("Weiter einkaufen")}</a>
</div>
</div>`;
}

// ---- Gast: Konto mit einem Tipp anlegen (Code an die E-Mail der Bestellung, wie im Shop) ----
const accountBox = (t, o) => html`<section class="or-box" data-or-acct data-email="${o.email}" aria-labelledby="orAcctH" hidden>
  <h2 class="or-h" id="orAcctH" tabindex="-1">${t("Konto mit einem Tipp anlegen")}</h2>
  <div class="or-acct-body" data-or-acct-body>
    <p>${t("Deine Codes jederzeit wiederfinden, auch auf anderen Geräten. Wir schicken einen Code an {0} und legen diese Bestellung in dein Konto.", o.email)}</p>
    <div class="or-acct-step" data-or-acct-send>
      <button class="btn btn-wide" type="button" data-or-acct-go>${icon("mail")}${t("Code an meine E-Mail senden")}</button>
    </div>
    <form class="form or-acct-step" data-or-acct-form hidden novalidate>
      <div class="field">
        <label class="label" for="orCode">${t("Code aus der E-Mail")}</label>
        <input class="input input-code" id="orCode" name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="40" pattern="[0-9 ]{6,40}" placeholder="000000" aria-describedby="orCodeErr" required>
        <p class="err" id="orCodeErr" role="alert"></p>
      </div>
      <button class="btn btn-wide" type="submit">${t("Konto anlegen")}</button>
      <p class="hint">${t("Keine E-Mail? Schau im Spam-Ordner oder")} <button class="or-linkbtn" type="button" data-or-acct-again>${t("sende den Code erneut")}</button>.</p>
    </form>
    <p class="err" role="alert" data-or-acct-err></p>
    <p class="hint">${t("Ohne Passwort. Danach kannst du dich auch mit Passkey anmelden.")}</p>
  </div>
</section>`;

// Platz für die freiwillige Einwilligung in eine Bewertungsanfrage; das Skript fragt den Stand ab und füllt ihn.
const consentBox = t => html`<section class="or-box or-consent" data-or-consent hidden>
  <p class="or-consent-acct" data-or-consent-acct hidden>${t("Nach der Lieferung fragen wir dich einmal per E-Mail nach deiner Meinung. Das kannst du in deinem Konto abschalten.")} <a class="link" href="/konto/einstellungen">${t("Zum Konto")}</a></p>
  <label class="check" data-or-consent-ask hidden><input type="checkbox" data-or-consent-box><span><b>${t("Bewertungsanfrage per E-Mail (freiwillig)")}</b><br>${t("Ja, ihr dürft mich ein paar Tage nach der Lieferung einmal per E-Mail fragen, wie zufrieden ich war. Widerruf jederzeit über den Link in der E-Mail.")}</span></label>
</section>`;

// Codes und Schlüssel in der Adresse: nie speichern, nicht in Suchmaschinen, kein Referrer nach außen.
const guard = (ctx, res) => { ctx.noStore = true; res.set({ "referrer-policy": "no-referrer", "x-robots-tag": "noindex, nofollow" }); };

const shell = (ctx, id, inner, { title, cls = "" } = {}) => {
  const { t } = ctx;
  const out = String(page(ctx, {
    path: "/bestellung/" + encodeURIComponent(id), title: title || t("Bestellung {0} | instantcodes", id), robots: "noindex,nofollow",
    description: t("Stand, Beleg und Codes deiner Bestellung bei instantcodes."), cls: "p-order " + cls, modules: ["bestellung.js"], body: inner,
  }));
  // Der Schlüssel in der Adresse darf über keinen Link nach außen gelangen (zusätzlich zur Kopfzeile Referrer-Policy).
  return out.replace('<meta name="robots"', '<meta name="referrer" content="no-referrer">\n<meta name="robots"');
};

function problemPage(ctx, id, status, user) {
  const { t, cat } = ctx, sup = cat.config.support || "info@instantcodes.de";
  ctx.status = status === 404 ? 404 : 503;
  const body = status === 404 ? html`<div class="page or stack-l" data-or-root data-or-missing data-id="${id}">
  <header class="or-head">
    <h1 class="page-title">${t("Bestellung nicht gefunden")}</h1>
    <p class="page-lead">${t("Der Link ist unvollständig oder die Bestellung gehört zu einem Konto. Wenn du mit Konto bestellt hast, melde dich an.")}</p>
  </header>
  ${ABO_ID.test(id) ? html`<p class="note">${icon("info")}<span>${t("{0} ist die Nummer eines Abos.", id.toUpperCase())} <a class="link" href="/abo/${id.toUpperCase()}" data-or-abo="${id.toUpperCase()}">${t("Zum Abo")}</a></span></p>` : ""}
  <ul class="facts">
    <li>${icon("mail")}<span>${t("Den Link zu deiner Bestellung findest du in unserer E-Mail zur Zahlung.")}</span></li>
    <li>${icon("user")}<span>${t("Mit Konto stehen alle Bestellungen und Codes unter „Meine Bestellungen“.")}</span></li>
  </ul>
  <div class="or-retry">
    ${user ? html`<a class="btn btn-go btn-wide" href="/konto/bestellungen">${t("Meine Bestellungen")}</a>` : html`<a class="btn btn-go btn-wide" href="/login?r=${encodeURIComponent("/bestellung/" + id)}">${t("Anmelden")}</a>`}
    <a class="btn btn-wide" href="/hilfe">${t("Hilfe")}</a>
  </div>
  <p class="or-sup">${t("Kommst du nicht weiter?")} <a class="link" href="mailto:${sup}?subject=${encodeURIComponent(t("Bestellung {0}", id))}">${t("Schreib uns")}</a>. ${t("Mit Bestellnummer geht es am schnellsten.")}</p>
</div>` : html`<div class="page or stack-l" data-or-root data-id="${id}">
  <header class="or-head">
    <h1 class="page-title">${t("Die Bestellung lässt sich gerade nicht laden")}</h1>
    <p class="page-lead">${t("Der Shop antwortet gerade nicht. Deine Bestellung und deine Codes sind sicher gespeichert. Versuch es gleich noch einmal.")}</p>
  </header>
  <div class="or-retry">
    <a class="btn btn-go btn-wide" href="">${t("Seite neu laden")}</a>
    <a class="btn btn-wide" href="/hilfe">${t("Hilfe")}</a>
  </div>
  <p class="or-sup">${t("Die Codes stehen auch in unserer E-Mail zur Lieferung.")} <a class="link" href="mailto:${sup}?subject=${encodeURIComponent(t("Bestellung {0}", id))}">${t("Schreib uns")}</a>.</p>
</div>`;
  return shell(ctx, id, body, { title: status === 404 ? t("Bestellung nicht gefunden | instantcodes") : undefined, cls: "p-order-miss" });
}

const signedIn = async req => {
  if (!/(?:^|;\s*)ic_sess=/.test(req.headers.cookie || "")) return null;
  const r = await shopFetch(req, "/api/me");
  return (r.ok && r.data && r.data.user) || null;
};

// ---- Die Seite ----
export async function order(ctx, req, res) {
  const { t, cat } = ctx, id = String(req.params.id || ""), key = String(req.query.k || "").slice(0, 200);
  guard(ctx, res);
  if (!ID.test(id)) return problemPage(ctx, id.replace(/[^\w-]/g, "").slice(0, 40) || "-", 404, null);
  const [got, user] = await Promise.all([readOrder(req, id, key), signedIn(req)]);
  if (!got.order) return problemPage(ctx, id, got.status === 404 || got.status === 400 ? 404 : 502, user);
  const o = got.order;
  try {
    const st = orderState(o), texts = await redeemTexts(cat, o);
    const sup = cat.config.support || "info@instantcodes.de";
    const closed = o.status === "canceled" || o.status === "refunded";
    const body = html`<div class="page or stack-l" data-or-root data-id="${o.id}">
${orderLive(ctx, o, { user, texts })}
<p class="vh" role="status" aria-live="polite" data-or-say></p>
${!user && o.email && !closed ? accountBox(t, o) : ""}
${REVIEWS && !closed && !o.reviewed ? consentBox(t) : ""}
<p class="or-sup">${st.done && o.items.some(i => ownCodes(o, i).length) ? t("Problem mit einem Code?") : t("Fragen zur Bestellung?")} <a class="link" href="mailto:${sup}?subject=${encodeURIComponent(t("Bestellung {0}", o.id))}">${t("Schreib uns")}</a>. ${t("Mit Bestellnummer geht es am schnellsten.")}</p>
</div>`;
    return shell(ctx, o.id, body);
  } catch (err) {
    // Unerwartete Daten: Lieber zeigt die bisherige Bestellseite des Shops die Codes als gar keine Seite.
    // Selbst protokollieren (ohne Adresse, die trägt den Schlüssel), damit der Fehler nicht mit Adresse im Protokoll landet.
    console.error("[bestellung] Darstellung fehlgeschlagen:", err.name, String(err.message).slice(0, 160));
    return null;
  }
}

// ---- Nachsehen: liefert den Stand und, wenn er sich geändert hat, den neuen Block als fertiges HTML ----
export async function orderPoll(ctx, req, res) {
  const id = String(req.params.id || ""), key = String(req.query.k || "").slice(0, 200);
  res.set({ "cache-control": "no-store", "referrer-policy": "no-referrer", "x-robots-tag": "noindex, nofollow" });
  if (!ID.test(id)) { res.status(404).json({ gone: true }); return ""; }
  const got = await readOrder(req, id, key);
  if (!got.order) { res.status(got.status === 404 ? 404 : 503).json(got.status === 404 ? { gone: true } : { retry: true }); return ""; }
  const o = got.order, late = req.query.late === "1", st = orderState(o, { late });
  // Anmeldung und Anleitung nur abfragen, wenn sich der Stand geändert hat: Meist bleibt es bei einer Anfrage je Nachsehen.
  let markup;
  try { if (st.sk !== req.query.sk) markup = String(orderLive(ctx, o, { late, user: await signedIn(req), texts: await redeemTexts(ctx.cat, o) })); }
  catch (err) {
    console.error("[bestellung] Darstellung fehlgeschlagen:", err.name, String(err.message).slice(0, 160));
    res.status(503).json({ retry: true }); return "";
  }
  res.json({ sk: st.sk, status: o.status, fail: !!st.fail, late: st.late, html: markup });
  return "";
}
