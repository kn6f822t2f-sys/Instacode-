// Merkliste: liegt wie bisher nur im Browser (localStorage „instacode_v1“, Feld favs), ohne Anmeldung.
// Die Seite ist ein Rahmen; public/js/merkliste.js liest die Liste und holt die Karten als fertiges HTML
// (GET /_/konto/merkliste?ids=…), damit sie genau so an der Lochwand hängen wie im Sortiment.

import { html } from "../html.js";
import { page, crumbs } from "./layout.js";
import { hangCard } from "./card.js";
import { icon } from "./icons.js";

const ID = /^[\w-]{1,60}$/;

export function wishlist(ctx) {
  const { t } = ctx;
  const body = html`
${crumbs(t, [[t("Start"), "/"], [t("Merkliste")]])}
<header class="lhead">
  <h1 class="lhead-title" tabindex="-1" data-wish-title>${t("Merkliste")}</h1>
  <p class="lhead-text" data-wish-lead>${t("Deine gemerkten Produkte. Die Liste liegt nur auf diesem Gerät, eine Anmeldung brauchst du nicht.")}</p>
</header>
<div class="board board-list ac-wish" data-wish aria-busy="true">
  <p class="ac-wish-wait" role="status" data-wish-wait><span class="spin" aria-hidden="true"></span><span>${t("Merkliste wird geladen …")}</span></p>
  <div class="shelf" data-wish-shelf hidden></div>
</div>
<section class="empty ac-wish-empty" data-wish-empty hidden>
  <p class="empty-title">${t("Noch nichts gemerkt")}</p>
  <p class="hint">${t("Merk dir Marken für später, dann findest du sie hier mit einem Tipp wieder.")}</p>
  <p><a class="btn btn-go" href="/kategorien">${t("Sortiment ansehen")}</a></p>
</section>
<noscript><p class="page msg">${icon("info")}<span>${t("Die Merkliste liegt in deinem Browser. Zum Anzeigen braucht diese Seite JavaScript.")}</span></p></noscript>`;
  return page(ctx, {
    path: "/merkliste", body, cls: "p-merkliste", modules: ["merkliste.js"], robots: "noindex,follow",
    title: t("Merkliste | instantcodes"), description: t("Deine gemerkten Gutscheine, Guthaben und Spiele-Keys."),
  });
}

// Karten für die Merkliste, je mit Knopf zum Entfernen. Unbekannte oder ausgelistete Produkte fallen still weg.
export function wishCards(ctx, req, res) {
  const { t, cat } = ctx;
  const ids = String(req.query.ids || "").split(",").filter(x => ID.test(x)).slice(0, 100);
  const seen = new Set();
  const items = ids.map(id => [id, cat.get(id)]).filter(([, p]) => p && !seen.has(p.id) && seen.add(p.id));
  const out = items.map(([id, p]) => html`<div class="ac-wish-item" data-wish-item="${id}">
  ${hangCard(p, ctx)}
  <button class="ac-wish-rm" type="button" data-wish-rm="${id}" aria-label="${t("{0} von der Merkliste entfernen", p.name)}">${icon("close")}</button>
</div>`);
  res.set({ "cache-control": "no-store", "x-robots-tag": "noindex" }).type("html").send(String(html`${out}`));
  return "";
}
