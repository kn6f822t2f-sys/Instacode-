// Handy aufladen: Nummer eingeben, Anbieter von der Lochwand nehmen, Betrag wählen, Bon.
// Im Warenkorb liegt die Aufladung wie bisher als { id: Anbieter, a: Betrag, q: 1, type: "topup", phone: "+49 151…" }.

import { html, raw } from "../html.js";
import { page, crumbs, breadcrumbLd } from "./layout.js";
import { cardFace } from "./card.js";
import { icon } from "./icons.js";
import { COUNTRIES } from "../catalog.js";

// Vorwahlen, an denen sich der Anbieter meist erkennen lässt (wie bisher im Shop). Nur ein Vorschlag:
// wer seine Nummer mitgenommen hat, wählt den Anbieter selbst.
const PREFIX = {
  DE: { telekom: "151 160 170 171 175", vodafone: "152 162 172 173 174", o2: "155 157 159 163 176 177 178 179" },
  TR: { turkcell: "530 531 532 533 534 535 536 537 538 539 561", "vodafone-tr": "540 541 542 543 544 545 546 547 548 549", turktelekom: "501 505 506 507 551 552 553 554 555 559" },
};
const EXAMPLE = { DE: "151 2345678", TR: "532 1234567" };

// Wird dieser Anbieter gleich nach der Zahlung gebucht? (gleiche Regel wie der Shop-Server)
const instant = (d, id) => !!d && (d.mode === "auto" || (d.mode === "mixed" && (d.slow ? !d.slow.includes(id) : (d.ids || []).includes(id))));
const digits = v => String(v || "").replace(/\D/g, "").replace(/^0+/, "").slice(0, 12);
const group = n => (n.length > 3 ? n.slice(0, 3) + " " + n.slice(3) : n);

export const topup = (ctx, req) => render(ctx, req, null);
export function topupBrand(ctx, req) {
  const p = ctx.cat.get(req.params.id);
  return p && p.cat === "topup" ? render(ctx, req, p) : null;
}

function render(ctx, req, brand) {
  const { t, cat } = ctx, cfg = cat.config, d = cfg.deliv || {};
  const all = cat.products.filter(p => p.cat === "topup");
  if (!all.length) return null;

  // Land: das des Anbieters, sonst ?land=, sonst Deutschland. Angeboten werden nur Länder mit Anbietern.
  const lands = COUNTRIES.filter(c => all.some(p => p.region === c.c));
  const asked = String(req.query.land || "").toUpperCase();
  const preset = brand || all.find(p => p.id === req.query.op) || null;
  const land = lands.find(c => c.c === (preset ? preset.region : asked)) || lands.find(c => c.c === "DE") || lands[0];
  // Auf der Seite eines Anbieters hängt dessen Karte vorn.
  const ops = all.filter(p => p.region === land.c).sort((x, y) => (brand ? (y.id === brand.id) - (x.id === brand.id) : 0));
  const number = digits(req.query.n);
  const detect = Object.fromEntries(Object.entries(PREFIX[land.c] || {}).filter(([id]) => ops.some(o => o.id === id)).map(([id, list]) => [id, list.split(" ")]));
  const guessed = !preset && number.length >= 3 ? ops.find(o => (detect[o.id] || []).includes(number.slice(0, 3))) : null;
  const op = preset || guessed || null;
  const pick = o => o.amts[Math.min(1, o.amts.length - 1)];
  const a0 = Number(req.query.a), amount = op ? (op.amts.includes(a0) ? a0 : pick(op)) : null;
  const unit = op ? cat.unitCents(op, amount) : 0, fee = op ? cat.feeCents(unit) : 0;
  const fast = ops.some(o => instant(d, o.id));
  const time = t(d.text || "bis zu 24 Stunden");
  const when = o => instant(d, o.id) ? t("Das Guthaben wird direkt nach der Zahlung gebucht.") : t("Das Guthaben wird nach der Zahlung gebucht. Lieferzeit {0}.", time);

  const path = brand ? "/marke/" + brand.id : "/aufladen";
  const h1 = brand ? t("{0} aufladen", brand.name) : t("Handy aufladen");
  const lead = brand
    ? t("Prepaid-Guthaben für {0}. Nummer eingeben, Betrag wählen, bezahlen.", brand.name) + " " + when(brand)
    : t("Guthaben für {0} Anbieter. Nummer eingeben, Betrag wählen, bezahlen.", ops.length) + " " + (fast ? t("Das Guthaben wird direkt nach der Zahlung gebucht.") : t("Das Guthaben wird nach der Zahlung gebucht. Lieferzeit {0}.", time));
  const trail = brand ? [[t("Start"), "/"], [t("Handy aufladen"), "/aufladen"], [brand.name, path]] : [[t("Start"), "/"], [t("Handy aufladen"), path]];
  const data = {
    c: land.c, dial: land.dial, detect,
    ops: Object.fromEntries(ops.map(o => [o.id, { name: o.name, first: pick(o), px: Object.fromEntries(o.amts.map(a => [a, cat.unitCents(o, a)])) }])),
  };

  const body = html`
${crumbs(t, trail.map((x, i) => i === trail.length - 1 ? [x[0]] : x))}
<form class="tu" action="${path}" method="get" novalidate data-topup="${JSON.stringify(data)}">
  <header class="tu-head">
    <h1 class="page-title">${h1}</h1>
    <p class="page-lead">${lead}</p>
  </header>

  <section class="tu-step" aria-labelledby="tuNum">
    <h2 class="tu-h" id="tuNum">${t("Welche Nummer?")}</h2>
    ${lands.length > 1 ? html`<div class="chips tu-lands" role="group" aria-label="${t("Land der Nummer")}">${lands.map(c => html`<a class="chip" href="/aufladen${c.c === "DE" ? "" : "?land=" + c.c}"${c.c === land.c ? raw(' aria-current="true"') : ""}><img class="flag" src="/img/mark/flag/${c.c.toLowerCase()}-4x3.svg" alt="" width="20" height="15">${t(c.n)} <bdi>${c.dial}</bdi></a>`)}</div>` : ""}
    <div class="field">
      <label class="label" for="tuN">${t("Handynummer ohne die erste 0")}</label>
      <div class="tu-phone" dir="ltr"><span class="tu-dial" aria-hidden="true">${land.dial}</span><input class="input tu-n" id="tuN" name="n" type="tel" inputmode="tel" autocomplete="tel-national" placeholder="${EXAMPLE[land.c] || "151 2345678"}" value="${number ? group(number) : ""}" aria-describedby="tuNErr" maxlength="18"></div>
      <p class="err" id="tuNErr" role="alert"></p>
    </div>
    <div class="tu-saved" data-saved hidden></div>
  </section>

  <fieldset class="tu-step tu-opstep">
    <legend class="tu-h">${t("Welcher Anbieter?")}</legend>
    <p class="hint" data-hint aria-live="polite">${guessed ? t("Automatisch erkannt: {0}. Stimmt das nicht? Wähle einen anderen Anbieter.", guessed.name) : op ? t("Wähle einen anderen Anbieter, falls die Nummer woanders ist.") : t("Wähle den Mobilfunkanbieter der Nummer.")}</p>
    <div class="board tu-board">
      <div class="tu-ops">
        ${ops.map(o => html`<label class="tu-op">
          <input type="radio" name="op" value="${o.id}"${op && o.id === op.id ? raw(" checked") : ""}>
          <span class="tu-card">${cardFace(o, { size: 110 })}</span>
          <span class="tu-name">${o.name}</span>
        </label>`)}
      </div>
    </div>
    <p class="err" id="tuOpErr" role="alert"></p>
  </fieldset>

  <div class="tu-step" data-amounts>
    ${ops.map(o => html`<fieldset class="amts" data-for="${o.id}"${op && o.id === op.id ? "" : raw(" hidden disabled")}>
      <legend class="tu-h">${t("Wie viel Guthaben?")}</legend>
      <div class="amts-grid">
        ${o.amts.map(a => html`<label class="amt">
          <input type="radio" name="a" value="${a}"${op && o.id === op.id && a === amount ? raw(" checked") : ""}>
          <span class="amt-tag"><b>${t.money(a).replace(/[,.]00(?=\s|$)/, "")}</b>${Math.abs(cat.price(o, a) - a) > 0.004 ? html`<small>${t("für {0}", t.money(cat.price(o, a)))}</small>` : ""}</span>
        </label>`)}
      </div>
    </fieldset>`)}
    <p class="tu-none hint"${op ? raw(" hidden") : ""} data-none>${t("Die Beträge siehst du, sobald der Anbieter gewählt ist.")}</p>
    <p class="err" id="tuAErr" role="alert"></p>
  </div>

  <div class="tu-pay">
    <div class="bon" aria-live="polite">
      <div class="bon-row"><span>${t("Nummer")}</span><b data-bon="num" dir="ltr">${number ? land.dial + " " + group(number) : "–"}</b></div>
      <div class="bon-row"><span>${t("Anbieter")}</span><b data-bon="op">${op ? op.name : "–"}</b></div>
      <div class="bon-row"><span>${t("Guthaben")}</span><b data-bon="items">${op ? t.money(unit / 100) : "–"}</b></div>
      <div class="bon-row"><span><a href="/preise">${t("Servicegebühr")}</a> ${t("je Bestellung")}</span><b data-bon="fee">${op ? t.money(fee / 100) : "–"}</b></div>
      <div class="bon-row bon-sum"><span>${t("Summe")}</span><b data-bon="total">${op ? t.money((unit + fee) / 100) : "–"}</b></div>
      <p class="bon-foot">${cat.vat ? t("inkl. {0} % MwSt.", String(cat.vat).replace(".", ",")) : t("inkl. MwSt.")}</p>
    </div>
    <label class="check tu-keep"><input type="checkbox" data-keep><span>${t("Nummer auf diesem Gerät merken")}</span></label>
    <div class="buy-actions">
      <button class="btn btn-go btn-wide" type="submit" data-buy-now>${t("Jetzt aufladen")}</button>
      <button class="btn btn-wide" type="submit" data-add>${t("In den Warenkorb")}</button>
    </div>
    <noscript><p class="msg">${icon("info")}<span>${t("Zum Aufladen braucht diese Seite JavaScript.")}</span></p></noscript>
  </div>
</form>

<section class="sec tu-info">
  <h2 class="sec-title">${t("So läuft die Aufladung")}</h2>
  <ol class="redeem">
    <li>${t("Du gibst die Nummer ein und wählst Anbieter und Betrag.")}</li>
    <li>${t("Du bezahlst an der Kasse. Ein Konto brauchst du nicht.")}</li>
    <li>${fast ? t("Das Guthaben wird direkt nach der Zahlung auf die Nummer gebucht. Du bekommst eine Bestätigung per E-Mail.") : t("Das Guthaben wird auf die Nummer gebucht, Lieferzeit {0}. Du bekommst eine Bestätigung per E-Mail.", time)}</li>
  </ol>
  <p class="note">${icon("info")}<span>${t("Prüfe die Nummer genau. Das Guthaben wird auf genau diese Nummer gebucht und gilt nur für Prepaid-Karten des gewählten Anbieters.")}</span></p>
</section>
${brand && ops.length > 1 ? html`<section class="sec"><h2 class="sec-title">${t("Andere Anbieter")}</h2><div class="chips">${ops.filter(o => o.id !== brand.id).map(o => html`<a class="chip" href="/marke/${o.id}">${o.name}</a>`)}</div></section>` : ""}`;

  const prices = (brand ? [brand] : ops).flatMap(o => o.amts.map(a => cat.price(o, a)));
  return page(ctx, {
    path, body, cls: "p-topup", modules: ["aufladen.js"],
    title: brand ? t("{0} aufladen: Prepaid-Guthaben online | instantcodes", brand.name) : t("Handy aufladen: Prepaid-Guthaben online kaufen | instantcodes"),
    description: brand
      ? t("{0} online aufladen: Nummer eingeben, Betrag wählen, bezahlen. Guthaben von {1} bis {2}.", brand.name, t.money(Math.min(...brand.amts)), t.money(Math.max(...brand.amts)))
      : t("Prepaid-Handy online aufladen: Guthaben für {0}. Nummer eingeben, Betrag wählen, bezahlen.", ops.slice(0, 6).map(o => o.name).join(", ")),
    jsonld: [breadcrumbLd(trail), ...(brand ? [{
      "@context": "https://schema.org", "@type": "Product", name: t("{0} Guthaben", brand.name), sku: brand.id, brand: { "@type": "Brand", name: brand.name },
      offers: { "@type": "AggregateOffer", priceCurrency: "EUR", lowPrice: Math.min(...prices), highPrice: Math.max(...prices), offerCount: brand.amts.length, availability: "https://schema.org/InStock" },
    }] : [])],
  });
}
