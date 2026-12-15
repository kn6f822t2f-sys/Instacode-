// Angebote: Aktionen mit festem Enddatum und Gutscheine, die gerade weniger kosten als ihr Nennwert.
// Gibt es gerade nichts, steht das ehrlich da – erfundene Rabatte gibt es nicht.

import { html } from "../html.js";
import { page, crumbs, breadcrumbLd } from "./layout.js";
import { rackRow } from "./home.js";
import { shelf } from "./listing.js";

export function deals(ctx, req) {
  const { t, cat } = ctx;
  const under = p => p.type !== "key" && !p.cur && p.amts.some(a => cat.price(p, a) < a);
  const off = p => { const x = cat.promo(p); return x ? x.pct : Math.max(...p.amts.map(a => (1 - cat.price(p, a) / a) * 100)); };
  const list = cat.listed.filter(p => !cat.isSoldOut(p) && (cat.promo(p) || under(p))).sort((a, b) => (cat.promo(b) ? 1 : 0) - (cat.promo(a) ? 1 : 0));
  const promos = list.some(p => cat.promo(p)), max = list.length ? Math.round(Math.max(...list.map(off))) : 0;
  const best = (cat.config.best || []).map(id => cat.rep(cat.get(id))).filter(p => p && !cat.isSoldOut(p)).slice(0, 12);
  const trail = [[t("Start"), "/"], [t("Angebote"), "/angebote"]];
  const lead = !list.length ? t("Hier stehen Aktionen und Gutscheine, die gerade günstiger sind als ihr Nennwert.")
    : promos ? t("Aktionen mit festem Enddatum. Neben jedem Rabatt steht der niedrigste Preis der letzten 30 Tage.")
    : list.length === 1 ? t("1 Gutschein ist gerade günstiger als der Nennwert. Der Preis gilt, solange er hier steht.")
    : t("{0} Gutscheine sind gerade günstiger als der Nennwert. Der Preis gilt, solange er hier steht.", t.num(list.length));

  const body = html`
${crumbs(t, [[t("Start"), "/"], [t("Angebote")]])}
<header class="lhead">
  <h1 class="lhead-title">${t("Angebote")}</h1>
  <p class="lhead-text">${lead}${max >= 1 ? " " + (promos ? t("Bis zu {0} % Rabatt.", max) : t("Bis zu {0} % unter Nennwert.", max)) : ""}</p>
</header>
${list.length ? html`<div class="board board-list">${shelf(ctx, list, { base: "/angebote", pageNo: +req.query.p || 1 })}</div>` : html`
<section class="empty">
  <h2 class="empty-title">${t("Gerade keine Angebote")}</h2>
  <p>${t("Sobald eine Aktion läuft oder ein Gutschein günstiger ist als sein Nennwert, steht er hier. Bis dahin findest du alles im Sortiment.")}</p>
  <p class="sec-more"><a class="btn btn-go" href="/kategorien">${t("Sortiment ansehen")}</a></p>
</section>
${best.length >= 3 ? html`<div class="board">${rackRow(ctx, { title: t("Meistgekauft"), items: best })}</div>` : ""}`}`;

  return page(ctx, {
    path: "/angebote", body, cls: "p-list", jsonld: [breadcrumbLd(trail)],
    title: t("Angebote: Gutscheine und Guthaben günstiger | instantcodes"),
    description: t("Aktuelle Angebote bei instantcodes: Aktionen mit festem Enddatum und Gutscheine unter Nennwert. Code per E-Mail."),
  });
}
