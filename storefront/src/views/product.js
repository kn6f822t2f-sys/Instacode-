// Produktseite: die Karte am Haken, Betrag wählen, Bon mit Summe, in den Warenkorb.

import { html, raw } from "../html.js";
import { page, crumbs, breadcrumbLd, deliveryText } from "./layout.js";
import { cardFace, coverUrl } from "./card.js";
import { rackRow } from "./home.js";
import { icon } from "./icons.js";
import { CATS, PLATFORMS, REGIONS } from "../catalog.js";
import { PUBLIC_BASE } from "../shop.js";

const STORE_IN = { steam: "in Steam", pc: "beim Hersteller", ea: "in der EA app", bnet: "in Battle.net", ubi: "in Ubisoft Connect", rockstar: "im Rockstar Games Launcher", ps5: "im PlayStation Store", xbox: "im Microsoft Store", xpc: "im Microsoft Store", switch: "im Nintendo eShop", switch2: "im Nintendo eShop" };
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

const regionName = (p, t) => t(REGIONS[p.region] || p.region || "Deutschland");
const flag = code => /^[A-Z]{2}$/.test(code || "") && code !== "EU" ? html`<img class="flag" src="/img/mark/flag/${code.toLowerCase()}-4x3.svg" alt="" width="20" height="15" loading="lazy">` : "";

function describe(p, ctx) {
  const { t, cat } = ctx, d = cat.config.deliv || {}, time = t(d.text || "bis zu 24 Stunden");
  if (p.type === "key") return t("{0} als digitaler {1}-Key. Nach der Zahlung bekommst du den Key per E-Mail (Lieferzeit {2}) und löst ihn {3} ein. Der Key bleibt in deinem Konto gespeichert.", p.name, PLATFORMS[p.plat] || "", time, t(STORE_IN[p.plat] || "beim Hersteller"));
  if (p.type === "sub") return t("{0} als digitaler Code. Nach der Zahlung kommt der Code per E-Mail, du löst ihn in deinem Konto ein und die Laufzeit startet. Kein Abo, keine automatische Verlängerung über instantcodes.", p.name);
  return t("Digitaler {0}-Code. Nach der Zahlung bekommst du den Code per E-Mail, Lieferzeit {1}. In deinem Konto bleibt er gespeichert.", p.name, time);
}

function redeemSteps(p, text, t) {
  if (text) return String(text).split(/(?<=[.!])\s+|\n+/).map(x => x.trim()).filter(Boolean).slice(0, 6);
  if (p.type === "key" && REDEEM[p.plat]) return REDEEM[p.plat].map(s => t(s));
  return [t("Öffne den Dienst oder die App von {0}.", p.name), p.type === "sub" ? t("Wähle in deinem Konto „Code einlösen“ oder „Abo verlängern“.") : t("Wähle „Code einlösen“ oder „Guthaben aufladen“."), t("Gib den Code ein und bestätige.")];
}

export function product(ctx, req) {
  const { t, cat } = ctx, cfg = cat.config;
  const p = cat.get(req.params.id);
  if (!p) return null;
  if (p.cat === "topup") return null; // Handy aufladen braucht die Rufnummer – vorerst die bisherige Seite.
  if (p.id !== req.params.id) return (ctx.redirect = "/marke/" + p.id, "");

  const c = CATS.find(x => x.id === p.cat) || CATS[0];
  const isKey = p.type === "key", isCard = p.type === "card";
  const avail = p.amts.filter(a => !cat.isSoldOut(p, a));
  const asked = Number(req.query.a);
  const preferred = p.amts.includes(asked) ? asked : p.amts[Math.min(1, p.amts.length - 1)];
  const chosen = avail.includes(preferred) ? preferred : avail[0] ?? null;
  const variants = cat.variants(p).filter(v => v.id !== p.id);
  const platformVariants = isKey ? cat.variants(p) : [];
  const countryVariants = isKey ? [] : cat.variants(p);
  const similar = cat.listed.filter(x => x.cat === p.cat && x.id !== p.id && (!p.grp || x.grp !== p.grp)).slice(0, 10);
  const foreign = !["DE", "AT", "EU"].includes(p.region);
  const region = regionName(p, t);
  const desc = describe(p, ctx);
  const fee = itemsCents => cat.feeCents(itemsCents);
  const unit = chosen != null ? cat.unitCents(p, chosen) : 0;
  const steps = redeemSteps(p, null, t);
  const promo = cat.promo(p);
  const title = isKey ? t("{0} ({1}) kaufen | instantcodes", p.name, PLATFORMS[p.plat] || "Key") : t("{0} kaufen | instantcodes", /guthaben|karte|card|key/i.test(p.name) ? p.name : p.name + (p.type === "sub" ? "" : " " + t("Guthaben")));
  const metaDesc = isKey ? desc : t("{0} als digitaler Code für {1}. Der Code wird nach dem Kauf per E-Mail zugestellt.", p.name, region);
  const prices = (avail.length ? avail : p.amts).map(a => cat.price(p, a));
  const trail = [[t("Start"), "/"], [t(c.name), "/kategorie/" + c.id], [p.name, "/marke/" + p.id]];

  const amountSub = a => cat.isSoldOut(p, a) ? html`<small>${t("ausverkauft")}</small>`
    : !isCard || Math.abs(cat.price(p, a) - a) > 0.004 ? html`<small>${isCard ? t("für {0}", t.money(cat.price(p, a))) : t.money(cat.price(p, a))}</small>` : "";
  const amountLabel = a => isCard && !p.labels ? t.money(a).replace(/[,.]00(?=\s|$)/, "") : cat.amountLabel(p, a, t.money);

  const body = html`
${crumbs(t, trail.map((x, i) => i === trail.length - 1 ? [x[0]] : x))}
<article class="pd" data-product="${JSON.stringify({ id: p.id, name: p.name, card: isCard, px: Object.fromEntries(p.amts.map(a => [a, cat.unitCents(p, a)])), labels: Object.fromEntries(p.amts.map(a => [a, String(amountLabel(a))])) })}">
  <div class="pd-stage">
    <div class="pd-hang hang">${cardFace(p, { eager: true, size: 230 })}</div>
  </div>
  <div class="pd-main">
    <h1 class="pd-title">${p.name}</h1>
    <p class="pd-meta"><span>${flag(p.region)}${t("Gültig in {0}", region)}</span>${isKey ? html`<span>${PLATFORMS[p.plat] || ""}${p.ed && p.ed !== "Standard" ? " · " + p.ed : ""}</span>` : ""}${p.usk ? html`<span>${t("USK ab {0}", p.usk)}</span>` : ""}</p>

    ${platformVariants.length > 1 ? html`<nav class="pd-var" aria-label="${t("Plattform")}">
      <h2 class="pd-label">${t("Plattform")}</h2>
      <div class="chips">${platformVariants.map(v => html`<a class="chip" href="/marke/${v.id}"${v.id === p.id ? raw(' aria-current="true"') : ""}>${PLATFORMS[v.plat] || v.plat}${v.ed && v.ed !== "Standard" ? " · " + v.ed : ""}</a>`)}</div>
    </nav>` : ""}
    ${countryVariants.length > 1 ? html`<nav class="pd-var" aria-label="${t("Land der Karte")}">
      <h2 class="pd-label">${t("Für welches Land?")}</h2>
      <div class="chips">${countryVariants.map(v => html`<a class="chip" href="/marke/${v.id}"${v.id === p.id ? raw(' aria-current="true"') : ""}>${flag(v.region)}${v.region === p.region && v.id !== p.id ? v.name : regionName(v, t)}</a>`)}</div>
    </nav>` : ""}

    <form class="buy" action="/warenkorb" method="get" data-buy>
      <input type="hidden" name="add" value="${p.id}">
      ${p.amts.length > 1 || !isKey ? html`<fieldset class="amts">
        <legend class="pd-label">${isCard ? t("Betrag wählen") : t("Variante wählen")}</legend>
        <div class="amts-grid">
          ${p.amts.map(a => html`<label class="amt${cat.isSoldOut(p, a) ? " is-sold" : ""}">
            <input type="radio" name="a" value="${a}"${a === chosen ? raw(" checked") : ""}${cat.isSoldOut(p, a) ? raw(" disabled") : ""}>
            <span class="amt-tag"><b>${amountLabel(a)}</b>${amountSub(a)}</span>
          </label>`)}
        </div>
      </fieldset>` : html`<input type="hidden" name="a" value="${p.amts[0]}">`}

      <div class="qty">
        <span class="pd-label" id="qtyLabel">${t("Anzahl")}</span>
        <div class="stepper" role="group" aria-labelledby="qtyLabel">
          <button type="button" data-step="-1" aria-label="${t("Eine weniger")}">${icon("minus")}</button>
          <input name="q" type="number" inputmode="numeric" min="1" max="10" value="1" aria-labelledby="qtyLabel" data-qty>
          <button type="button" data-step="1" aria-label="${t("Eine mehr")}">${icon("plus")}</button>
        </div>
      </div>

      <div class="bon" aria-live="polite">
        <div class="bon-row"><span data-bon="line">${chosen != null ? html`1 × ${p.name}${isCard ? " " + amountLabel(chosen) : ""}` : p.name}</span><b data-bon="items">${chosen != null ? t.money(unit / 100) : "–"}</b></div>
        ${promo && chosen != null && cat.promoRef(p, chosen) ? html`<div class="bon-row bon-note"><span>${t("Aktion: −{0} %. Niedrigster Preis der letzten 30 Tage: {1}", promo.pct, t.money(cat.promoRef(p, chosen)))}</span></div>` : ""}
        <div class="bon-row"><span><a href="/preise">${t("Servicegebühr")}</a> ${t("je Bestellung")}</span><b data-bon="fee">${chosen != null ? t.money(fee(unit) / 100) : "–"}</b></div>
        <div class="bon-row bon-sum"><span>${t("Summe")}</span><b data-bon="total">${chosen != null ? t.money((unit + fee(unit)) / 100) : "–"}</b></div>
        <p class="bon-foot">${cat.vat ? t("inkl. {0} % MwSt.", String(cat.vat).replace(".", ",")) : t("inkl. MwSt.")} · ${t("Code per E-Mail {0}", deliveryText(cfg, t))}</p>
      </div>

      ${chosen == null ? html`<p class="soldout">${t("Derzeit ausverkauft")}</p>` : html`<div class="buy-actions">
        <button class="btn btn-go btn-wide" type="submit" name="go" value="kasse" data-buy-now>${t("Jetzt kaufen")}</button>
        <button class="btn btn-wide" type="submit" data-add>${t("In den Warenkorb")}</button>
      </div>`}
    </form>

    <section class="pd-info">
      <h2 class="pd-h">${t("Das bekommst du")}</h2>
      <p>${desc}</p>
      ${foreign ? html`<p class="note">${icon("info")}<span>${t("Wichtig: Dieser Code gilt nur für {0} und funktioniert nur mit einem Konto aus diesem Land. Der Wert ist in der Landeswährung angegeben, der Preis in Euro.", region)}</span></p>` : ""}
    </section>
    <section class="pd-info">
      <h2 class="pd-h">${t("So löst du den Code ein")}</h2>
      <ol class="redeem">${steps.map(s => html`<li>${s}</li>`)}</ol>
      ${p.ru && p.ru.url ? html`<p><a class="link" href="/go/${p.id}" target="_blank" rel="noopener">${t(p.ru.label || "Zur Einlöse-Seite")} ${icon("ext")}<span class="vh"> (${t("öffnet ein neues Fenster")})</span></a></p>` : ""}
    </section>
    <section class="pd-info">
      <h2 class="pd-h">${t("Lieferung und Zahlung")}</h2>
      <ul class="facts">
        <li>${icon("mail")}<span>${t("Der Code kommt per E-Mail und steht auf deiner Bestellseite. Lieferzeit {0} nach Zahlungseingang.", t((cfg.deliv && cfg.deliv.text) || "bis zu 24 Stunden"))}</span></li>
        <li>${icon("lock")}<span>${t("Die Zahlung läuft über Stripe. Deine Kartendaten sehen wir nie.")}</span></li>
        <li>${icon("tag")}<span>${t("Zum Preis kommt eine Servicegebühr je Bestellung. Sie steht oben im Bon, bevor du bezahlst.")}</span></li>
      </ul>
    </section>
  </div>
</article>
${similar.length ? html`<div class="board board-after">${rackRow(ctx, { title: t("Hängt daneben"), more: [t(c.name), "/kategorie/" + c.id], items: similar })}</div>` : ""}
${chosen != null ? html`<div class="buybar" data-buybar hidden>
  <span class="buybar-sum"><small>${t("Summe")}</small><b data-bon="total">${t.money((unit + fee(unit)) / 100)}</b></span>
  <button class="btn btn-go" type="button" data-buybar-go>${t("Jetzt kaufen")}</button>
</div>` : ""}`;

  return page(ctx, {
    path: "/marke/" + p.id, title, description: metaDesc, body, cls: "p-product", modules: ["product.js"],
    ogImage: p.cov ? PUBLIC_BASE + coverUrl(p, "l", 1280) : undefined,
    jsonld: [{
      "@context": "https://schema.org", "@type": "Product", name: p.name, description: metaDesc, sku: p.id, category: c.name,
      image: PUBLIC_BASE + (p.cov ? coverUrl(p, "p", 640) : "/og.png"), brand: { "@type": "Brand", name: p.name },
      offers: { "@type": "AggregateOffer", priceCurrency: "EUR", lowPrice: Math.min(...prices), highPrice: Math.max(...prices), offerCount: avail.length || p.amts.length, availability: "https://schema.org/" + (avail.length ? "InStock" : "OutOfStock"), url: PUBLIC_BASE + "/marke/" + p.id, seller: { "@type": "Organization", name: "instantcodes" } },
    }, breadcrumbLd(trail)],
  });
}
