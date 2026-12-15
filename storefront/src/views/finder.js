// Geschenk-Finder: drei Angaben, dann Vorschläge des Shop-Servers (POST /api/ai/geschenk wie bisher).
// Die Vorschläge kommen als { picks: [{ id, a, why }], head, text, mode }; die Karten dazu rendert /_/finder/karten.

import { html, raw } from "../html.js";
import { page, crumbs, breadcrumbLd } from "./layout.js";
import { cardFace } from "./card.js";
import { icon } from "./icons.js";

const WHO = [["partner", "Partnerin oder Partner"], ["freund", "Freundin oder Freund"], ["familie", "Familie"], ["kind", "Kind oder Teenager"], ["kollege", "Kollegin oder Kollege"]];
const LIKES = [["gaming", "Gaming"], ["filme", "Filme und Serien"], ["musik", "Musik und Konzerte"], ["mode", "Mode und Beauty"], ["essen", "Essen und Genuss"], ["technik", "Technik und Apps"], ["reisen", "Reisen und Erlebnisse"], ["zuhause", "Zuhause und Hobby"], ["offen", "Weiß ich nicht"]];
const BUDGET = [10, 15, 25, 50, 100];

export function finder(ctx) {
  const { t } = ctx, trail = [[t("Start"), "/"], [t("Geschenk-Finder"), "/geschenk-finder"]];
  const opt = (type, name, value, label, checked) => html`<label class="gf-opt"><input type="${type}" name="${name}" value="${value}"${checked ? raw(" checked") : ""}><span class="chip">${label}</span></label>`;
  const body = html`
${crumbs(t, [[t("Start"), "/"], [t("Geschenk-Finder")]])}
<header class="page">
  <h1 class="page-title">${t("Geschenk-Finder")}</h1>
  <p class="page-lead">${t("Drei Angaben, drei Vorschläge. Digitale Gutscheine kommen per E-Mail.")}</p>
</header>
<form class="page gf" data-finder novalidate>
  <fieldset class="gf-step"><legend class="pd-h">${t("Für wen ist das Geschenk?")}</legend><div class="chips">${WHO.map(([v, n]) => opt("radio", "who", v, t(n), v === "freund"))}</div></fieldset>
  <fieldset class="gf-step"><legend class="pd-h">${t("Was mag die Person?")}</legend><p class="hint">${t("Bis zu drei")}</p><div class="chips">${LIKES.map(([v, n]) => opt("checkbox", "likes", v, t(n), false))}</div></fieldset>
  <fieldset class="gf-step"><legend class="pd-h">${t("Wie viel möchtest du ausgeben?")}</legend><div class="chips">${BUDGET.map(v => opt("radio", "budget", v, t("bis {0}", t.money(v).replace(/[,.]00(?=\s|$)/, "")), v === 25))}</div><p class="hint">${t("Gemeint ist der Preis, den du bezahlst.")}</p></fieldset>
  <p class="err" role="alert" data-error tabindex="-1"></p>
  <button class="btn btn-go btn-wide" type="submit">${t("Vorschläge zeigen")}</button>
  <noscript><p class="msg">${icon("info")}<span>${t("Der Geschenk-Finder braucht JavaScript.")}</span></p></noscript>
</form>
<section class="page gf-out" data-out aria-live="polite" hidden></section>`;
  return page(ctx, {
    path: "/geschenk-finder", body, cls: "p-finder", modules: ["finder.js"], jsonld: [breadcrumbLd(trail)],
    title: t("Geschenk-Finder: den passenden Gutschein finden | instantcodes"),
    description: t("Für wen, was mag die Person, wie viel: Der Geschenk-Finder schlägt passende digitale Gutscheine vor. Code per E-Mail."),
  });
}

// Karten zu den Vorschlägen (?i=id:betrag,id:betrag): fertige Listeneinträge, den Grund trägt das Skript als Text ein.
export function finderPicks(ctx, req, res) {
  const { t, cat } = ctx;
  const items = String(req.query.i || "").split(",").slice(0, 6).map(x => { const [id, a] = x.split(":"); const p = cat.get(id); return p && p.cat !== "topup" && p.amts.includes(+a) && !cat.isSoldOut(p, +a) ? { p, a: +a } : null; }).filter(Boolean);
  const out = html`${items.map(({ p, a }) => html`<li class="gf-pick" data-id="${p.id}" data-a="${a}" data-name="${p.name}">
  <a class="gf-card" href="/marke/${p.id}?a=${a}" tabindex="-1" aria-hidden="true">${cardFace(p, { size: 96 })}</a>
  <div class="gf-main">
    <a class="gf-name" href="/marke/${p.id}?a=${a}">${p.name}</a>
    <p class="gf-amt">${p.type === "card" && !p.labels ? t("{0} Guthaben", t.money(a).replace(/[,.]00(?=\s|$)/, "")) : cat.amountLabel(p, a, t.money)} <b>${t.money(cat.price(p, a))}</b></p>
    <p class="gf-why" data-why></p>
  </div>
  <div class="gf-acts"><button class="btn btn-s" type="button" data-pick>${t("In den Warenkorb")}</button></div>
</li>`)}`;
  res.set({ "cache-control": "no-store", "x-robots-tag": "noindex" }).type("html").send(String(out));
}
