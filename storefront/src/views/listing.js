// Listen: Kategorie, Bereich, alle Kategorien, Suche, Neu, alle Marken.

import { html, raw } from "../html.js";
import { page, crumbs, breadcrumbLd } from "./layout.js";
import { hangCard } from "./card.js";
import { searchForm } from "./home.js";
import { icon } from "./icons.js";
import { CATS, SUBS } from "../catalog.js";
import { PUBLIC_BASE } from "../shop.js";

const PER_PAGE = 60;

// Karten als Raster an der Lochwand, seitenweise.
export function shelf(ctx, items, { base, pageNo = 1, eager = true }) {
  const { t } = ctx, pages = Math.max(1, Math.ceil(items.length / PER_PAGE)), n = Math.min(Math.max(1, pageNo), pages);
  const slice = items.slice((n - 1) * PER_PAGE, n * PER_PAGE);
  const link = i => base + (base.includes("?") ? "&" : "?") + "p=" + i;
  return html`<div class="shelf">${slice.map((p, i) => hangCard(p, { ...ctx, eager: eager && i < 4 }))}</div>
  ${pages > 1 ? html`<nav class="pager" aria-label="${t("Seiten")}">
    ${n > 1 ? html`<a class="btn" href="${n === 2 ? base : link(n - 1)}" rel="prev">${t("Zurück")}</a>` : html`<span></span>`}
    <span class="pager-n">${t("Seite {0} von {1}", n, pages)}</span>
    ${n < pages ? html`<a class="btn btn-go" href="${link(n + 1)}" rel="next">${t("Weiter")}</a>` : html`<span></span>`}
  </nav>` : ""}`;
}

const SORTS = [["pop", "Beliebt"], ["az", "A bis Z"], ["price", "Günstigster Preis"]];
function sorted(ctx, list, sort) {
  const { cat } = ctx;
  if (sort === "az") return list.slice().sort((a, b) => a.name.localeCompare(b.name, "de"));
  if (sort === "price") return list.slice().sort((a, b) => cat.fromPrice(a) - cat.fromPrice(b));
  return list;
}
const sortForm = (t, action, sort, extra = "") => html`<form class="sortbar" action="${action}" method="get" data-autosubmit>
  ${extra}
  <label for="sort">${t("Sortieren")}</label>
  <select id="sort" name="s">${SORTS.map(([v, n]) => html`<option value="${v}"${v === sort ? raw(" selected") : ""}>${t(n)}</option>`)}</select>
  <noscript><button class="btn" type="submit">${t("Anwenden")}</button></noscript>
</form>`;

const CAT_SEO = {
  gaming: "Steam Guthaben, PlayStation Store Karte (PSN), Xbox Guthaben und Nintendo eShop Karte online kaufen. Code per E-Mail, direkt einlösbar.",
};

export function category(ctx, req) {
  const { t, cat } = ctx, id = req.params.id;
  const c = CATS.find(x => x.id === id), sub = c ? null : SUBS.find(x => x.id === id);
  if (!c && !sub) return null;
  const parent = c || CATS.find(x => x.id === sub.parent);
  const sort = SORTS.some(x => x[0] === req.query.s) ? req.query.s : "pop";
  const all = c ? cat.inCategory(c.id) : cat.inSub(sub.id);
  if (!all.length) return null;
  const list = sorted(ctx, all, sort), pageNo = +req.query.p || 1;
  const name = t(c ? c.name : sub.name), desc = t(c ? c.desc : sub.desc);
  const subs = cat.subsOf(parent.id);
  const path = "/kategorie/" + id, base = path + (sort !== "pop" ? "?s=" + sort : "");
  const trail = [[t("Start"), "/"], [t("Sortiment"), "/kategorien"], ...(sub ? [[t(parent.name), "/kategorie/" + parent.id]] : []), [name, path]];
  const body = html`
${crumbs(t, trail.map((x, i) => i === trail.length - 1 ? [x[0]] : x))}
<header class="lhead">
  <h1 class="lhead-title">${name}</h1>
  <p class="lhead-text">${desc}${c ? "" : " " + t("Nach der Zahlung kommt dein Code per E-Mail.")}</p>
</header>
${subs.length > 1 ? html`<nav class="chips chips-scroll" aria-label="${t("Bereiche")}">
  <a class="chip" href="/kategorie/${parent.id}"${c ? raw(' aria-current="true"') : ""}>${t("Alle")}</a>
  ${subs.map(s => html`<a class="chip" href="/kategorie/${s.id}"${sub && sub.id === s.id ? raw(' aria-current="true"') : ""}>${t(s.name)}</a>`)}
</nav>` : ""}
<div class="board board-list">
  <div class="lbar"><p class="lbar-n">${id === "keys" ? t("{0} Spiele", t.num(all.length)) : all.length === 1 ? t("1 Karte") : t("{0} Karten", t.num(all.length))}</p>${sortForm(t, path, sort)}</div>
  ${shelf(ctx, list, { base, pageNo })}
</div>`;
  return page(ctx, {
    path, title: t("{0} online kaufen – per E-Mail | instantcodes", name), description: CAT_SEO[id] ? t(CAT_SEO[id]) : desc + " " + t("Code per E-Mail."), body, cls: "p-list",
    robots: pageNo > 1 || sort !== "pop" ? "noindex,follow" : undefined, modules: ["list.js"],
    jsonld: [{ "@context": "https://schema.org", "@type": "CollectionPage", name, description: desc, url: PUBLIC_BASE + path, mainEntity: { "@type": "ItemList", itemListElement: all.slice(0, 30).map((p, i) => ({ "@type": "ListItem", position: i + 1, name: p.name, url: PUBLIC_BASE + "/marke/" + p.id })) } }, breadcrumbLd(trail)],
  });
}

export function categories(ctx) {
  const { t, cat } = ctx;
  const body = html`
<header class="lhead">
  <h1 class="lhead-title">${t("Das ganze Sortiment")}</h1>
  <p class="lhead-text">${t("{0} Karten und Spiele – such dir aus, was du brauchst.", t.num(cat.listed.length))}</p>
  ${searchForm(t)}
</header>
<section class="sec sec-tight">
  <ul class="aisles">
    ${cat.categories().map(c => html`<li><a class="aisle" href="/kategorie/${c.id}">
      <span class="aisle-name">${t(c.name)}</span><span class="aisle-desc">${t(c.desc)}</span>
      <span class="aisle-n">${t.num(cat.inCategory(c.id).length)}</span>${icon("chev")}
    </a>
    ${cat.subsOf(c.id).length > 1 ? html`<div class="chips aisle-subs">${cat.subsOf(c.id).map(s => html`<a class="chip" href="/kategorie/${s.id}">${t(s.name)}</a>`)}</div>` : ""}</li>`)}
  </ul>
  <p class="sec-more"><a class="link" href="/marken">${t("Alle Marken von A bis Z")}</a></p>
</section>`;
  return page(ctx, { path: "/kategorien", title: t("Alle Kategorien: Gutscheine, Guthaben und Spiele-Keys | instantcodes"), description: t("Alle Kategorien im Überblick: Gaming-Guthaben, Spiele-Keys, Streaming, Shopping, Prepaid-Karten und Handy-Guthaben. Code per E-Mail."), body, cls: "p-list" });
}

export function search(ctx, req) {
  const { t, cat } = ctx, q = String(req.query.q || "").slice(0, 80).trim();
  const hits = q ? cat.search(q, 120) : [];
  const popular = cat.pick(cat.config.best, 8);
  const results = !q ? "" : hits.length ? html`<div class="board board-list">
    <div class="lbar"><p class="lbar-n">${hits.length === 1 ? t("1 Treffer für „{0}“", q) : t("{0} Treffer für „{1}“", hits.length, q)}</p></div>
    ${shelf(ctx, hits, { base: "/suche?q=" + encodeURIComponent(q), pageNo: +req.query.p || 1 })}
  </div>` : html`<div class="empty">
    <p class="empty-title">${t("Nichts gefunden für „{0}“", q)}</p>
    <p>${t("Prüf die Schreibweise oder such nach der Marke, zum Beispiel „Steam“ oder „Netflix“.")}</p>
  </div>`;
  // Nur die Trefferliste (für die Suche beim Tippen).
  if (req.query.teil === "1") return String(results || "");
  const body = html`
<header class="lhead">
  <h1 class="lhead-title">${t("Suche")}</h1>
  ${searchForm(t, q)}
</header>
<div data-results>${results}</div>
${!hits.length && popular.length ? html`<div class="board board-list"><div class="lbar"><p class="lbar-n">${t("Oft gekauft")}</p></div>${shelf(ctx, popular, { base: "/suche", eager: false })}</div>` : ""}`;
  return page(ctx, { path: "/suche", title: q ? t("Suche nach „{0}“ | instantcodes", q) : t("Suche | instantcodes"), description: t("Marke, Spiel oder Gutschein suchen."), robots: "noindex,follow", body, cls: "p-list", modules: ["list.js"] });
}

export function newest(ctx) {
  const { t, cat } = ctx, list = cat.newest(60);
  if (!list.length) return null;
  const body = html`<header class="lhead"><h1 class="lhead-title">${t("Neu im Regal")}</h1><p class="lhead-text">${t("Was zuletzt ins Sortiment gekommen ist.")}</p></header>
<div class="board board-list">${shelf(ctx, list, { base: "/neu" })}</div>`;
  return page(ctx, { path: "/neu", title: t("Neu im Sortiment | instantcodes"), description: t("Neue Gutscheine, Guthabenkarten und Spiele-Keys bei instantcodes."), body, cls: "p-list" });
}

export function brands(ctx) {
  const { t, cat } = ctx;
  const list = cat.listed.filter(p => p.type !== "key").sort((a, b) => a.name.localeCompare(b.name, "de"));
  const groups = new Map();
  for (const p of list) { const k = /^[a-z]/i.test(p.name) ? p.name[0].toUpperCase() : "#"; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(p); }
  const body = html`<header class="lhead"><h1 class="lhead-title">${t("Alle Marken von A bis Z")}</h1><p class="lhead-text">${t("{0} Marken. Spiele findest du unter Spiele-Keys.", t.num(list.length))}</p></header>
<section class="sec sec-tight">
  <nav class="az-nav" aria-label="${t("Buchstaben")}">${[...groups.keys()].map(k => html`<a href="#az-${k === "#" ? "0" : k}">${k}</a>`)}</nav>
  ${[...groups].map(([k, items]) => html`<section class="az" id="az-${k === "#" ? "0" : k}"><h2>${k}</h2><ul>${items.map(p => html`<li><a href="/marke/${p.id}"><span>${p.name}</span><b>${p.amts.length > 1 ? t("ab {0}", t.money(cat.fromPrice(p))) : t.money(cat.fromPrice(p))}</b></a></li>`)}</ul></section>`)}
</section>`;
  return page(ctx, { path: "/marken", title: t("Alle Marken von A bis Z | instantcodes"), description: t("Alle Gutschein- und Guthabenmarken bei instantcodes von A bis Z."), body, cls: "p-list" });
}
