// Länderseiten: alle Codes, die in einem Land gelten (/land/tuerkei), auf Wunsch je Kategorie (/land/tuerkei/gaming).

import { html, raw } from "../html.js";
import { page, crumbs, breadcrumbLd } from "./layout.js";
import { rackRow } from "./home.js";
import { shelf } from "./listing.js";
import { icon } from "./icons.js";
import { CATS, REGIONS } from "../catalog.js";

export const LAND_SLUG = { AT: "oesterreich", CH: "schweiz", NL: "niederlande", FR: "frankreich", IT: "italien", ES: "spanien", PL: "polen", GB: "grossbritannien", US: "usa", TR: "tuerkei" };
const FOR = { CH: "für die Schweiz", NL: "für die Niederlande", US: "für die USA", TR: "für die Türkei" };
const IN = { CH: "in der Schweiz", NL: "in den Niederlanden", US: "in den USA", TR: "in der Türkei" };
const forLand = (cc, t) => t(FOR[cc] || "für " + (REGIONS[cc] || cc));
const inLand = (cc, t) => t(IN[cc] || "in " + (REGIONS[cc] || cc));

export function land(ctx, req) {
  const { t, cat } = ctx, slug = String(req.params.slug || "").toLowerCase();
  const cc = Object.keys(LAND_SLUG).find(c => LAND_SLUG[c] === slug);
  if (!cc) return null;
  const all = cat.products.filter(p => p.region === cc && p.type !== "key" && !cat.isSoldOut(p));
  if (!all.length) return null;
  const cid = req.params.cat, c = cid ? CATS.find(x => x.id === cid) : null;
  if (cid && (!c || cid === "keys" || !all.some(p => p.cat === cid))) return null;

  const name = t(REGIONS[cc] || cc), base = "/land/" + slug, path = c ? base + "/" + c.id : base;
  const lands = Object.keys(LAND_SLUG).filter(x => cat.products.some(p => p.region === x && p.type !== "key")).sort((a, b) => (b === cc) - (a === cc));
  const cats = CATS.filter(x => x.id !== "keys" && all.some(p => p.cat === x.id));
  const list = c ? all.filter(p => p.cat === c.id) : all;
  const h1 = c ? t("{0} {1}", t(c.name), forLand(cc, t)) : t("Gutscheine und Guthaben {0}", forLand(cc, t));
  const trail = [[t("Start"), "/"], [name, base], ...(c ? [[t(c.name), path]] : [])];

  const body = html`
${crumbs(t, trail.map((x, i) => i === trail.length - 1 ? [x[0]] : x))}
<header class="lhead">
  <h1 class="lhead-title">${h1}</h1>
  <p class="lhead-text">${t("Diese Codes gelten {0} und funktionieren nur mit einem Konto aus diesem Land. Der Wert steht in der Landeswährung, bezahlt wird in Euro.", inLand(cc, t))}</p>
</header>
<nav class="chips chips-scroll" aria-label="${t("Land wechseln")}">
  <a class="chip" href="${c ? "/kategorie/" + c.id : "/"}"><img class="flag" src="/img/mark/flag/de-4x3.svg" alt="" width="20" height="15">${t("Deutschland")}</a>
  ${lands.map(x => html`<a class="chip" href="/land/${LAND_SLUG[x]}${c && cat.products.some(p => p.region === x && p.cat === c.id && p.type !== "key") ? "/" + c.id : ""}"${x === cc ? raw(' aria-current="true"') : ""}><img class="flag" src="/img/mark/flag/${x.toLowerCase()}-4x3.svg" alt="" width="20" height="15" loading="lazy">${t(REGIONS[x] || x)}</a>`)}
</nav>
${c ? html`
<nav class="chips chips-scroll" aria-label="${t("Kategorie")}">
  <a class="chip" href="${base}">${t("Alle")}</a>
  ${cats.map(x => html`<a class="chip" href="${base}/${x.id}"${x.id === c.id ? raw(' aria-current="true"') : ""}>${t(x.name)}</a>`)}
</nav>
<div class="board board-list">
  <div class="lbar"><p class="lbar-n">${list.length === 1 ? t("1 Karte") : t("{0} Karten", t.num(list.length))}</p></div>
  ${shelf(ctx, list, { base: path, pageNo: +req.query.p || 1 })}
</div>` : html`
<div class="board pl-board">
  ${cats.map((x, i) => { const items = all.filter(p => p.cat === x.id); return rackRow(ctx, { title: t(x.name), more: items.length > 4 ? [t("Alle {0}", t.num(items.length)), base + "/" + x.id] : null, items: items.slice(0, 12), eager: i === 0 }); })}
</div>`}
<section class="sec pl-notes">
  <p class="note">${icon("info")}<span>${t("Wichtig: Ein Code {0} lässt sich nicht mit einem deutschen Konto einlösen. Für Deutschland findest du alles im normalen Sortiment.", forLand(cc, t))}</span></p>
</section>`;

  return page(ctx, {
    path, body, cls: "p-list", jsonld: [breadcrumbLd(trail)],
    title: t("{0} | instantcodes", h1),
    description: t("Gutscheine und Guthaben {0}: Codes, die {1} gelten. Bezahlt wird in Euro, der Code kommt per E-Mail.", forLand(cc, t), inLand(cc, t)),
  });
}
