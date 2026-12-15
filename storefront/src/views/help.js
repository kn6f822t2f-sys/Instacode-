// Hilfe: die häufigen Fragen des bisherigen Shops (dieselben Fakten), nach Thema gruppiert, mit Suche beim Tippen
// (ohne Skript filtert dieselbe Suche auf dem Server), Kontakt und Links zu den Rechtstexten.

import { html, raw } from "../html.js";
import { page, crumbs, breadcrumbLd } from "./layout.js";
import { icon } from "./icons.js";
import { CATS } from "../catalog.js";

// Namen der Zahlungsarten wie im bisherigen Shop (Karte und Klarna kommen eigens dazu)
const PM = { apple_pay: "Apple Pay", google_pay: "Google Pay", paypal: "PayPal", revolut_pay: "Revolut Pay", amazon_pay: "Amazon Pay", link: "Link", eps: "EPS", bancontact: "Bancontact", wero: "Wero", ideal: "iDEAL | Wero", p24: "Przelewy24", mb_way: "MB WAY" };
const KL_WARN = "Achtung! Kreditaufnahme kostet Geld.";
const methods = cfg => Array.isArray(cfg.methods) && cfg.methods.length ? cfg.methods : ["apple_pay", "google_pay", "card", "link"];
const orList = (t, n) => n.length > 1 ? t("{0} oder {1}", n.slice(0, -1).join(", "), n[n.length - 1]) : n[0] || t("Karte");
const andList = (t, n) => n.length > 1 ? t("{0} und {1}", n.slice(0, -1).join(", "), n[n.length - 1]) : n[0] || "";

// Klarna-Freigabe: deckt sie nicht das ganze Sortiment ab, steht „nur für …“ dabei.
function klarnaScope(ctx) {
  const { t, cat } = ctx, k = cat.config.klarna;
  if (!Array.isArray(k) || !k.length) return "";
  const all = [...new Set(cat.products.map(p => p.cat))];
  if (all.length && all.every(c => k.includes(c))) return "";
  const n = k.map(id => (CATS.find(c => c.id === id) || {}).name).filter(Boolean).map(x => t(x));
  return n.length ? t("nur für {0}", andList(t, n)) : "";
}
// Bis zu drei Zahlungsarten plus Karte (für „Alternativ zahlst du mit …“)
const nowPay = (ctx, m = methods(ctx.cat.config)) => orList(ctx.t, [...m.filter(x => x !== "card" && PM[x]).slice(0, 3).map(x => PM[x]), ...(m.includes("card") ? [ctx.t("Karte")] : [])]);
function payNames(ctx) {
  const { t, cat } = ctx, m = methods(cat.config), n = m.filter(k => k !== "card" && PM[k]).map(k => PM[k]).slice(0, 3);
  if (m.includes("card")) n.push(t("Karte"));
  if (Array.isArray(cat.config.klarna) && cat.config.klarna.length) { const sc = klarnaScope(ctx); n.push(sc ? t("Klarna ({0})", sc) : "Klarna"); }
  return orList(t, n);
}

// Die Frage „Kann ich einen Gutschein verschenken?“ des bisherigen Shops verweist auf den Schalter „Als Geschenk senden“
// der Produktseite. Die neue Produktseite hat ihn (noch) nicht; bis dahin bleibt die Frage weg, statt etwas Falsches zu sagen.
export const GIFT_ON_PRODUCT = false;

// Fragen und Antworten. Jede gehört zu genau einem Thema (wie im bisherigen Shop).
function questions(ctx) {
  const { t, cat } = ctx, cfg = cat.config, d = cfg.deliv || { mode: "manual", text: "bis zu 24 Stunden" }, time = t(d.text || "bis zu 24 Stunden");
  const klarna = Array.isArray(cfg.klarna) ? cfg.klarna : [], sc = klarnaScope(ctx);
  const giftCards = ["gaming", "currency", "apps", "entertainment", "shopping", "payment", "subs", "topup"].some(c => klarna.includes(c));
  return [
    { topic: "lief", q: t("Wie schnell kommt mein Code an?"), a: d.mode === "auto"
      ? t("Meist sofort: Nach der Zahlung kommt dein Code automatisch per E-Mail. Manche Bestellungen prüfen wir zur Sicherheit von Hand, dann beträgt die Lieferzeit {0}. Den Stand siehst du jederzeit auf der Bestellseite.", time)
      : d.mode === "mixed"
        ? t("Viele Codes kommen direkt nach der Zahlung per E-Mail. Was für dein Produkt gilt, steht auf der Produktseite; sonst beträgt die Lieferzeit {0}. Den Stand siehst du jederzeit auf der Bestellseite.", time)
        : t("Nach der Zahlung bekommst du deinen Code per E-Mail und auf der Bestellseite. Die Lieferzeit beträgt {0} nach Zahlungseingang. Den Stand siehst du jederzeit auf der Bestellseite.", time) },
    { topic: "lief", q: t("Wo finde ich meine gekauften Codes?"), a: t("Sobald wir geliefert haben: per E-Mail, auf der Bestellseite und, wenn du angemeldet bist, in deinem Konto unter Bestellungen.") },
    { topic: "pay", q: t("Welche Zahlungsarten gibt es?"), a: t("{0}. Je nach Gerät zahlst du direkt mit einem Klick. Die Zahlung läuft sicher über Stripe, deine Kartendaten sehen wir nie.", payNames(ctx)) },
    { topic: "pay", q: t("Kann ich Gutscheine auf Rechnung kaufen?"), a: !klarna.length
      ? t("Kauf auf Rechnung ist derzeit nicht möglich. Du bezahlst sofort und sicher mit {0} und bekommst den Code per E-Mail.", nowPay(ctx))
      : !giftCards
        ? t("Für Guthaben- und Geschenkkarten leider nicht. Klarna (Rechnung, Raten oder sofort) gibt es {0}. {1} Gutscheine bezahlst du sofort und sicher mit {2}.", sc || t("für ausgewählte Produkte"), t(KL_WARN), nowPay(ctx))
        : t("Ja{0}. An der Kasse findest du Klarna: Bezahle per Rechnung (später), in Raten oder sofort. {1} Klarna prüft die Zahlung in wenigen Sekunden. Alternativ zahlst du mit {2}.", sc ? ", " + sc : "", t(KL_WARN), nowPay(ctx)) },
    { topic: "pay", q: t("Bekomme ich eine Rechnung oder einen Beleg?"), a: t("Ja. Nach dem Kauf bekommst du eine Bestellbestätigung per E-Mail, und alle Bestellungen stehen mit Betrag und Datum in deinem Kundenkonto. Brauchst du eine Rechnung mit Firmenangaben, schreib uns einfach.") },
    { topic: "code", q: t("Wie löse ich einen Code ein?"), a: t("Öffne den Dienst der Marke, wähle „Code einlösen“ und gib den Code ein. Handy-Guthaben wird direkt auf die Nummer gebucht.") },
    { topic: "code", q: t("Für welche Region gelten die Codes?"), a: t("Das steht auf jeder Produktseite unter „Gültig in“. Gutscheine gelten meist für Deutschland, Spiele-Keys für Europa.") },
    { topic: "code", q: t("Wie aktiviere ich einen Spiele-Key?"), a: t("Auf der Produktseite unter „So löst du den Code ein“ steht der genaue Weg für die jeweilige Plattform, zum Beispiel Steam, PlayStation Store, Microsoft Store oder Nintendo eShop.") },
    // Nur, solange die Produktseite „Als Geschenk senden“ wirklich anbietet (die neue hat den Schalter noch nicht)
    GIFT_ON_PRODUCT && { topic: "gift", q: t("Kann ich einen Gutschein verschenken?"), a: t("Ja. Aktiviere auf der Produktseite „Als Geschenk senden“, gib die E-Mail-Adresse ein und schreib eine persönliche Nachricht.") },
    { topic: "gift", q: t("Kann ich Guthaben für Freunde im Ausland kaufen?"), a: t("Ja. Wähle das Land deiner Freundin oder deines Freundes als Empfängerland und gib die Handynummer ein.") },
    { topic: "acc", q: t("Kann ich ohne Konto bestellen?"), a: t("Ja, als Gast reicht deine E-Mail-Adresse. Mit Konto speicherst du Codes, Nummern und Favoriten.") },
    { topic: "acc", q: t("Kann ich Codes zurückgeben?"), a: t("Digitale Codes sind nach der Auslieferung in der Regel vom Umtausch ausgeschlossen. Bei Problemen hilft der Support mit deiner Bestellnummer.") },
  ].filter(Boolean);
}

const TOPICS = [["lief", "Lieferung und Codes"], ["pay", "Bezahlung und Belege"], ["code", "Einlösen und Regionen"], ["gift", "Geschenke und Ausland"], ["acc", "Konto und Rückgabe"]];

// Suche: Groß- und Kleinschreibung egal, Akzente egal (wie im Browser-Skript)
export const fold = s => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim();
const count = (t, n) => n === 1 ? t("1 Frage") : n ? t("{0} Fragen", n) : t("Keine Treffer");

export function help(ctx, req) {
  const { t, cat } = ctx, cfg = cat.config, support = cfg.support || "info@instantcodes.de";
  const all = questions(ctx);
  const q = String(req.query.q || "").slice(0, 80), want = fold(q);
  const shown = want ? all.filter(x => fold(x.q + " " + x.a).includes(want)) : all;
  const trail = [[t("Start"), "/"], [t("Hilfe"), "/hilfe"]];
  // Alle Fragen stehen immer in der Seite; ohne Skript blendet ?q= die unpassenden aus (hidden), mit Skript filtert hilfe.js.
  const hit = new Set(shown), firstHit = shown[0];
  const item = x => html`<details data-hp-q="${fold(x.q + " " + x.a)}"${hit.has(x) ? "" : raw(" hidden")}${want && x === firstHit ? raw(" open") : ""}>
      <summary><span>${x.q}</span>${icon("down")}</summary>
      <p class="faq-a">${x.a}</p>
    </details>`;
  const groups = TOPICS.map(([id, name]) => {
    const list = all.filter(x => x.topic === id);
    return html`<section class="hp-group" id="${id}" aria-labelledby="hp-${id}" data-hp-group${list.some(x => hit.has(x)) ? "" : raw(" hidden")}>
    <h2 class="hp-group-h" id="hp-${id}">${t(name)}</h2>
    <div class="faq">${list.map(item)}</div>
  </section>`;
  });

  const body = html`
${crumbs(t, [[t("Start"), "/"], [t("Hilfe")]])}
<div class="page hp">
  <h1 class="page-title">${t("Wie können wir helfen?")}</h1>
  <p class="page-lead">${t("Antworten auf häufige Fragen und unser Support per E-Mail.")}</p>

  <form class="hp-search" action="/hilfe" method="get" role="search" data-hp-search>
    <label class="label" for="hpQ">${t("Fragen durchsuchen")}</label>
    <div class="hp-field">
      ${icon("search")}
      <input class="input" id="hpQ" name="q" type="search" value="${q}" placeholder="${t("z. B. einlösen")}" autocomplete="off" enterkeyhint="search" aria-controls="hpList" aria-describedby="hpN">
      <a class="hp-x" href="/hilfe" data-hp-clear aria-label="${t("Suche leeren")}"${q ? "" : raw(" hidden")}>${icon("close")}</a>
    </div>
    <p class="hint" id="hpN" aria-live="polite" data-hp-n>${count(t, shown.length)}</p>
    <noscript><button class="btn btn-s" type="submit">${t("Suchen")}</button></noscript>
  </form>

  <nav class="hp-topics" aria-label="${t("Themen")}" data-hp-topics${want ? raw(" hidden") : ""}>
    <div class="chips">${TOPICS.map(([id, name]) => html`<a class="chip" href="#${id}">${t(name)}</a>`)}</div>
  </nav>

  <div class="hp-list" id="hpList">
    ${groups}
    <div class="hp-none" data-hp-none${shown.length ? raw(" hidden") : ""}>
      <p>${t("Keine passende Frage gefunden. Probier ein anderes Wort oder schreib uns.")}</p>
      <a class="btn btn-s" href="/hilfe" data-hp-reset>${t("Alle Fragen zeigen")}</a>
    </div>
  </div>

  <section class="hp-contact" aria-labelledby="hpContact">
    <h2 class="hp-group-h" id="hpContact">${t("Noch etwas offen?")}</h2>
    <p>${t("Für alles Persönliche schreib uns mit deiner Bestellnummer, dann können wir am schnellsten helfen.")}</p>
    <ul class="rows">
      <li><a class="rowlink" href="mailto:${support}"><span class="rowlink-main">${t("E-Mail schreiben")}</span><span class="rowlink-sub">${support}</span>${icon("chev")}</a></li>
      ${cfg.phone && cfg.phone.tel ? html`<li><a class="rowlink" href="tel:${cfg.phone.tel}"><span class="rowlink-main">${t("Anrufen")}</span><span class="rowlink-sub"><bdi dir="ltr">${cfg.phone.show || cfg.phone.tel}</bdi>, ${t("KI-Assistent")}</span>${icon("chev")}</a></li>` : ""}
      <li><a class="rowlink" href="/konto/bestellungen"><span class="rowlink-main">${t("Meine Bestellungen")}</span><span class="rowlink-sub">${t("Codes und Status ansehen")}</span>${icon("chev")}</a></li>
    </ul>
  </section>

  <nav class="hp-legal" aria-label="${t("Rechtstexte")}">
    <a href="/agb">${t("AGB")}</a>
    <a href="/widerruf">${t("Widerrufsbelehrung")}</a>
    <a href="/datenschutz">${t("Datenschutz")}</a>
    <a href="/impressum">${t("Impressum")}</a>
  </nav>
</div>`;

  return page(ctx, {
    path: "/hilfe", title: t("Hilfe und FAQ") + " | instantcodes",
    description: t("Antworten zu Bestellung, Lieferung, Einlösen, Zahlung und Rechnung bei instantcodes – schnell und verständlich erklärt."),
    robots: want ? "noindex,follow" : undefined, body, cls: "p-help", modules: ["hilfe.js"],
    jsonld: [
      { "@context": "https://schema.org", "@type": "FAQPage", inLanguage: t.locale, mainEntity: all.map(x => ({ "@type": "Question", name: x.q, acceptedAnswer: { "@type": "Answer", text: x.a } })) },
      breadcrumbLd(trail),
    ],
  });
}
