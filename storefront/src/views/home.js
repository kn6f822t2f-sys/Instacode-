// Startseite: Suche, das Kartenregal, die Abteilungen, der Ablauf.

import { html } from "../html.js";
import { page, payNames } from "./layout.js";
import { hangCard, coverUrl } from "./card.js";
import { icon } from "./icons.js";

export const searchForm = (t, value = "") => html`<form class="search" action="/suche" role="search">
  <label class="vh" for="q">${t("Marke oder Spiel suchen")}</label>
  ${icon("search")}
  <input id="q" name="q" type="search" value="${value}" placeholder="${t("Marke oder Spiel suchen")}" autocomplete="off" enterkeyhint="search" data-search>
  <button class="search-go" type="submit">${t("Suchen")}</button>
</form>`;

// Eine Regalreihe: Schild mit Titel, darunter die Karten an ihren Haken (waagerecht wischen).
export const rackRow = (ctx, { title, more, items, eager = false }) => !items.length ? "" : html`<section class="row">
  <header class="row-head">
    <h2 class="row-title">${title}</h2>
    ${more ? html`<a class="row-more" href="${more[1]}">${more[0]}</a>` : ""}
  </header>
  <div class="row-rail" tabindex="0" role="group" aria-label="${title}">
    ${items.map((p, i) => hangCard(p, { ...ctx, eager: eager && i < 3 }))}
  </div>
</section>`;

export function home(ctx) {
  const { t, cat } = ctx, cfg = cat.config;
  const best = cat.pick(cfg.best, 12), seen = cat.pick(cfg.seen, 12).filter(p => !best.slice(0, 6).includes(p));
  const fire = cat.listed.find(p => p.fire && p.type === "key" && p.cov);
  const keys = cat.listed.filter(p => p.type === "key" && p.cov && (p.hot || p.trend || p.neu) && p !== fire).slice(0, 12);
  const fresh = cat.newest(12).filter(p => p.type !== "key");
  const topups = cat.inCategory("topup").slice(0, 12);
  const cats = cat.categories();
  const count = id => cat.inCategory(id).length;

  const body = html`
<section class="hero">
  <h1 class="hero-title">${t("Gutscheine, Guthaben, Spiele-Keys.")}</h1>
  <p class="hero-text">${t("Karte aussuchen, bezahlen, Code per E-Mail bekommen. Lieferzeit: {0}.", t((cfg.deliv && cfg.deliv.text) || "bis zu 24 Stunden"))}</p>
  ${searchForm(t)}
</section>

<div class="board">
  ${best.length >= 3 ? rackRow(ctx, { title: t("Meistgekauft"), items: best, eager: true }) : ""}
  ${fire ? html`<a class="poster" href="/marke/${fire.id}">
    <img src="${coverUrl(fire, "l", 960)}" srcset="${coverUrl(fire, "l", 640)} 640w, ${coverUrl(fire, "l", 960)} 960w, ${coverUrl(fire, "l", 1280)} 1280w" sizes="(min-width: 700px) 660px, 100vw" alt="" width="960" height="540" loading="lazy" decoding="async">
    <span class="poster-text">
      <b>${(fire.spot && fire.spot.t) || fire.name}</b>
      <span>${t("Als Key für PlayStation und Xbox")}</span>
      <em>${t("ab {0}", t.money(cat.fromPrice(fire)))}</em>
    </span>
  </a>` : ""}
  ${rackRow(ctx, { title: t("Gerade gefragt"), items: seen })}
  ${rackRow(ctx, { title: t("Spiele-Keys"), more: [t("Alle Spiele"), "/kategorie/keys"], items: keys })}
  ${rackRow(ctx, { title: t("Handy aufladen"), more: [t("Alle Anbieter"), "/kategorie/topup"], items: topups })}
  ${rackRow(ctx, { title: t("Neu im Regal"), more: [t("Alles Neue"), "/neu"], items: fresh })}
</div>

<section class="sec">
  <h2 class="sec-title">${t("Das ganze Sortiment")}</h2>
  <ul class="aisles">
    ${cats.map(c => html`<li><a class="aisle" href="/kategorie/${c.id}">
      <span class="aisle-name">${t(c.name)}</span>
      <span class="aisle-desc">${t(c.desc)}</span>
      <span class="aisle-n">${t.num(count(c.id))}</span>
      ${icon("chev")}
    </a></li>`)}
  </ul>
</section>

<section class="sec">
  <h2 class="sec-title">${t("So kommt dein Code zu dir")}</h2>
  <ol class="steps">
    <li><b>${t("Karte aussuchen")}</b><span>${t("Marke oder Spiel wählen, Betrag antippen.")}</span></li>
    <li><b>${t("Sicher bezahlen")}</b><span>${t("Mit {0}. Die Zahlung läuft über Stripe, deine Kartendaten sehen wir nie.", payNames(cfg).slice(0, 4).join(", "))}</span></li>
    <li><b>${t("Code per E-Mail bekommen")}</b><span>${t("Lieferzeit {0} nach Zahlungseingang. Den Stand siehst du jederzeit auf deiner Bestellseite.", t((cfg.deliv && cfg.deliv.text) || "bis zu 24 Stunden"))}</span></li>
  </ol>
  <p class="sec-more"><a class="link" href="/hilfe">${t("Alle Fragen und Antworten")}</a></p>
</section>`;

  return page(ctx, {
    path: "/",
    title: t("Gutscheine & Guthaben online kaufen – per E-Mail | instantcodes"),
    description: t("Geschenkkarten, Gaming-Guthaben und Handy-Guthaben online kaufen: Amazon, Steam, PlayStation, Netflix, Spotify und mehr. Sicher bezahlen, Code per E-Mail."),
    body, cls: "p-home",
  });
}
