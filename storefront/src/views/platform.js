// Plattform-Seiten (/plattform/playstation …): Guthaben, Mitgliedschaften, Spiele und Spielwährungen einer Plattform.
// Die Listen nennen nur, was es im Sortiment gibt; was fehlt oder ausverkauft ist, fällt von selbst weg.

import { html, raw } from "../html.js";
import { page, crumbs, breadcrumbLd } from "./layout.js";
import { rackRow } from "./home.js";
import { icon } from "./icons.js";

export const PLATS = {
  playstation: { n: "PlayStation", t: "Guthaben für den PlayStation Store, PlayStation Plus und Spiele für die PS5.", ids: ["psn"], subs: ["psplus-essential", "psplus-extra", "psplus-premium"], plats: ["ps5"], cur: ["fortnite", "fcpoints", "codpoints", "apex", "rocketleague"] },
  xbox: { n: "Xbox", t: "Xbox-Guthaben, Game Pass und Spiele für Xbox und Windows-PC.", ids: ["xbox"], subs: ["gpu", "pcgp", "eaplay"], plats: ["xbox", "xpc"], cur: ["fortnite", "minecoins", "fcpoints", "codpoints", "apex"] },
  nintendo: { n: "Nintendo", t: "eShop-Guthaben, Nintendo Switch Online und Spiele für Switch und Switch 2.", ids: ["nintendo"], subs: ["nso", "nsoplus"], plats: ["switch2", "switch"], cur: ["fortnite", "minecoins", "rocketleague"] },
  pc: { n: "PC", t: "Steam, Battle.net, EA und Epic: Guthaben, Mitgliedschaften und Spiele-Keys für den PC.", ids: ["steam", "battlenet", "ea", "epic", "razer"], subs: ["pcgp", "eaplay", "nitro"], plats: ["steam", "pc", "ea", "bnet", "ubi", "rockstar"], cur: ["valorant", "lol", "wow", "hearthstone", "overwatch", "fortnite"] },
  mobil: { n: "Handy und Apps", t: "Guthaben für App Store und Google Play, Spielwährungen für Handy-Spiele und Prepaid-Aufladungen.", ids: ["apple", "gplay"], subs: [], plats: [], cur: ["brawlstars", "candycrush", "freefire", "pubg", "mlbb", "genshin"], topup: true },
};

export function platform(ctx, req) {
  const { t, cat } = ctx, key = String(req.params.name || "").toLowerCase(), P = PLATS[key];
  if (!P) return null;
  if (key !== req.params.name) return (ctx.redirect = "/plattform/" + key, "");
  // Genau die genannten Produkte: Stufen einer Mitgliedschaft (Essential, Extra, Premium) teilen sich eine Gruppe und bleiben getrennt.
  const pick = ids => ids.map(id => cat.get(id)).filter(p => p && !cat.isSoldOut(p));
  const cards = pick(P.ids), subs = pick(P.subs), cur = pick(P.cur);
  // Spiele: Brandheißes zuerst, dann nach Verkaufscharts, dann Beliebtes; je Spiel (und Plattform) eine Karte.
  const seen = new Set();
  const keys = cat.products.filter(p => p.type === "key" && P.plats.includes(p.plat) && !cat.isSoldOut(p))
    .sort((a, b) => (b.fire ? 1 : 0) - (a.fire ? 1 : 0) || (a.trend || 999) - (b.trend || 999) || (b.hot ? 1 : 0) - (a.hot ? 1 : 0))
    .filter(p => { const g = (p.grp || p.id) + "|" + (P.plats.length > 2 ? "" : p.plat); if (seen.has(g)) return false; seen.add(g); return true; });
  const topups = P.topup ? cat.products.filter(p => p.cat === "topup").length : 0;
  if (!cards.length && !subs.length && !cur.length && !keys.length) return null;

  const path = "/plattform/" + key, name = t(P.n);
  const trail = [[t("Start"), "/"], [t("Sortiment"), "/kategorien"], [name, path]];
  const body = html`
${crumbs(t, trail.map((x, i) => i === trail.length - 1 ? [x[0]] : x))}
<header class="lhead">
  <h1 class="lhead-title">${name}</h1>
  <p class="lhead-text">${t(P.t)}</p>
</header>
<nav class="chips chips-scroll" aria-label="${t("Plattform wechseln")}">${Object.entries(PLATS).map(([k, Q]) => html`<a class="chip" href="/plattform/${k}"${k === key ? raw(' aria-current="true"') : ""}>${t(Q.n)}</a>`)}</nav>
<div class="board pl-board">
  ${rackRow(ctx, { title: t("Guthaben"), items: cards, eager: true })}
  ${rackRow(ctx, { title: t("Mitgliedschaften"), items: subs })}
  ${rackRow(ctx, { title: t("Spiele"), more: [t("Alle Spiele"), "/kategorie/keys"], items: keys.slice(0, 16) })}
  ${rackRow(ctx, { title: t("Spielwährungen"), items: cur })}
</div>
<section class="sec pl-notes">
  ${subs.length ? html`<p class="pl-note">${t("Mitgliedschaften sind Codes mit fester Laufzeit. Sie verlängern sich nicht von selbst.")}</p>` : ""}
  ${topups ? html`<ul class="rows"><li><a class="rowlink" href="/aufladen"><span class="rowlink-main">${t("Handy aufladen")}</span><span class="rowlink-sub">${t("Prepaid-Guthaben für {0} Anbieter.", topups)}</span>${icon("chev")}</a></li></ul>` : ""}
  <p class="pl-note">${t("Gezeigt wird, was es gerade bei instantcodes gibt. In welchem Land ein Code gilt, steht auf der Produktseite unter „Gültig in“.")}</p>
</section>`;

  return page(ctx, {
    path, body, cls: "p-list",
    title: t("{0}: Guthaben, Mitgliedschaften und Spiele | instantcodes", name), description: t(P.t),
    jsonld: [breadcrumbLd(trail)],
  });
}
