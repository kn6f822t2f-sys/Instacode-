// Trends: die Ranglisten aus den Verkaufscharts (Steam, Xbox Store, PlayStation Store), wie sie der Shop-Server sammelt.
// Gezeigt wird nur, was es im Sortiment gibt; ohne Daten fehlt der Abschnitt.

import { html } from "../html.js";
import { page, crumbs, breadcrumbLd } from "./layout.js";
import { cardFace } from "./card.js";
import { rackRow } from "./home.js";
import { PLATFORMS } from "../catalog.js";

export function trends(ctx) {
  const { t, cat } = ctx, T = cat.config.trends || {};
  const pos = T.pos || {}, xb = T.xb || {}, moved = T.mv || {}, play = T.play || {}, psr = (T.ps && T.ps.r) || {};
  const all = cat.products.filter(p => !cat.isSoldOut(p));
  // Je Spiel eine Zeile: nach Platz sortiert, bei Gleichstand entscheidet die zweite Regel (günstigste Fassung oder passende Plattform).
  const rep = (list, key, second) => { const seen = new Set(); return list.slice().sort((a, b) => key(a) - key(b) || second(a) - second(b)).filter(p => { const g = p.grp || p.id; if (seen.has(g)) return false; seen.add(g); return true; }); };
  const on = plat => p => (p.plat === plat ? 0 : 1);
  const top = rep(all.filter(p => p.trend), p => p.trend, p => cat.fromPrice(p)).slice(0, 20);
  const xbox = rep(all.filter(p => xb[p.id]), p => xb[p.id], on("xbox")).slice(0, 10);
  const steam = rep(all.filter(p => pos[p.id]), p => pos[p.id], on("steam")).slice(0, 10);
  const played = rep(all.filter(p => play[p.id]), p => play[p.id], on("steam")).slice(0, 10);
  const ps = rep(all.filter(p => psr[p.id]), p => psr[p.id], on("ps5")).slice(0, 10);
  const credit = (Array.isArray(T.cards) ? T.cards : []).map(c => [cat.get(c[0]), c[1]]).filter(c => c[0] && !cat.isSoldOut(c[0]));
  const fresh = cat.listed.filter(p => p.neu && !cat.isSoldOut(p)).slice(0, 14);
  const none = !top.length && !played.length && !ps.length;

  const variants = p => cat.variants(p).filter(v => !cat.isSoldOut(v));
  const platforms = p => [...new Set(variants(p).map(v => PLATFORMS[v.plat] || v.plat).filter(Boolean))].join(", ");
  const priceOf = p => (p.amts.length > 1 ? t("ab {0}", t.money(cat.fromPrice(p))) : t.money(cat.fromPrice(p)));
  const priceAll = p => (new Set(variants(p).map(v => cat.fromPrice(v))).size > 1 ? t("ab {0}", t.money(Math.min(...variants(p).map(v => cat.fromPrice(v))))) : priceOf(p));
  const move = p => { const m = moved[p.id]; return m === "neu" ? html` <em class="tr-mv is-new">${t("Neu dabei")}</em>` : m > 0 ? html` <em class="tr-mv is-up" aria-label="${m === 1 ? t("1 Platz gestiegen") : t("{0} Plätze gestiegen", m)}">▲ ${m}</em>` : m < 0 ? html` <em class="tr-mv is-down" aria-label="${m === -1 ? t("1 Platz gefallen") : t("{0} Plätze gefallen", -m)}">▼ ${-m}</em>` : ""; };
  const source = p => [[xb[p.id], t("Platz {0} im Xbox Store", xb[p.id])], [pos[p.id], t("Platz {0} bei Steam", pos[p.id])]].filter(e => e[0]).sort((a, b) => a[0] - b[0]).map(e => e[1]).join(", ");

  const row = (p, i, sub, o = {}) => html`<li><a class="tr-row${o.card ? " is-card" : ""}" href="/marke/${p.id}">
    ${o.card ? "" : html`<b class="tr-n" aria-hidden="true">${i + 1}</b>`}
    <span class="tr-card">${cardFace(p, { size: 64 })}</span>
    <span class="tr-main"><span class="tr-name">${p.name}${p.type === "key" && p.plat && (o.plat || o.all) ? html` <small>${o.all ? platforms(p) : PLATFORMS[p.plat] || ""}</small>` : ""}</span><span class="tr-sub">${sub}</span></span>
    <span class="tr-price">${o.all ? priceAll(p) : priceOf(p)}</span>
  </a></li>`;
  const section = (title, text, rows, numbered = true) => !rows.length ? "" : html`<section class="tr-sec">
    <h2 class="sec-title">${title}</h2>
    <p class="tr-text">${text}</p>
    ${numbered ? html`<ol class="tr-list">${rows}</ol>` : html`<ul class="tr-list">${rows}</ul>`}
  </section>`;

  let when = "";
  if (T.at) {
    const d = new Date(T.at), zone = { timeZone: "Europe/Berlin" };
    const sameDay = new Intl.DateTimeFormat("de-DE", { ...zone, dateStyle: "short" }).format(d) === new Intl.DateTimeFormat("de-DE", { ...zone, dateStyle: "short" }).format(new Date());
    const time = new Intl.DateTimeFormat(t.locale, { ...zone, hour: "2-digit", minute: "2-digit" }).format(d);
    when = sameDay ? t("Stand {0} Uhr", time) : t("Stand {0}, {1} Uhr", new Intl.DateTimeFormat(t.locale, { ...zone, day: "numeric", month: "long" }).format(d), time);
  }
  const sources = [T.steamAt ? "Steam" : "", T.xbAt ? t("dem Xbox Store") : ""].filter(Boolean).join(" " + t("und") + " ") || "Steam";
  const trail = [[t("Start"), "/"], [t("Trends"), "/trends"]];

  const body = html`
${crumbs(t, [[t("Start"), "/"], [t("Trends")]])}
<header class="lhead">
  <h1 class="lhead-title">${t("Was gerade angesagt ist")}</h1>
  <p class="lhead-text">${t("Die meistverkauften und meistgespielten Spiele aus den Charts von Steam, dem Xbox Store und dem PlayStation Store. Die Listen werden laufend erneuert.")}</p>
  ${when ? html`<p class="tr-when">${when}</p>` : ""}
</header>
<div class="tr">
${none ? html`<section class="empty"><h2 class="empty-title">${t("Die Ranglisten werden gerade geladen")}</h2><p>${t("In ein paar Minuten stehen hier die aktuellen Charts. Bis dahin findest du alle Spiele in der Übersicht.")}</p><p class="sec-more"><a class="btn btn-go" href="/kategorie/keys">${t("Alle Spiele")}</a></p></section>` : ""}
${section(t("Meistverkauft in Deutschland"), t("Je Spiel der beste Platz in den Verkaufscharts von {0}. Der Pfeil zeigt die Bewegung seit gestern.", sources), top.map((p, i) => row(p, i, html`${source(p)}${move(p)}`, { all: true })))}
${section(t("Meistverkauft im Xbox Store"), t("Die Verkaufsliste des Xbox Store für Deutschland."), xbox.map((p, i) => row(p, i, t("Platz {0} im Xbox Store", xb[p.id]), { plat: true })))}
${section(t("Meistverkauft auf Steam"), t("Die Verkaufscharts von Steam für Deutschland, nur Spiele für den PC."), steam.map((p, i) => row(p, i, t("Platz {0} bei Steam", pos[p.id]))))}
${section(T.ps && T.ps.month ? t("PlayStation Store: {0}", T.ps.month) : t("PlayStation Store"), t("Die meistgeladenen PS5-Spiele in Europa laut PlayStation.Blog."), ps.map((p, i) => row(p, i, t("Platz {0} in Europa", psr[p.id]), { plat: true })))}
${section(t("Meistgespielt auf Steam"), t("Nach gleichzeitig aktiven Spielern weltweit, Wertung dieser Woche."), played.map((p, i) => row(p, i, t("Platz {0} weltweit", play[p.id]))))}
${section(t("Passendes Guthaben"), t("Spielwährung und Guthaben zu den Titeln, die gerade oben stehen."), credit.map((c, i) => row(c[0], i, c[1], { card: true })), false)}
</div>
${fresh.length >= 3 ? html`<div class="board board-after">${rackRow(ctx, { title: t("Neu im Regal"), more: [t("Alles Neue"), "/neu"], items: fresh })}</div>` : ""}
${none ? "" : html`<p class="tr-src">${t("Quellen: Steam-Shop (Verkaufscharts Deutschland, meistgespielte Spiele), Xbox Store Deutschland (Liste „Kostenpflichtige Top-Spiele“) und PlayStation.Blog (Top-Downloads Europa).")}${T.ps && /^https:\/\//.test(T.ps.link || "") ? html` <a href="${T.ps.link}" target="_blank" rel="noopener nofollow">${t("Beitrag ansehen")}</a>.` : ""} ${t("Gezeigt werden nur Titel, die es bei instantcodes gibt. Deshalb können Plätze fehlen.")}</p>`}`;

  return page(ctx, {
    path: "/trends", body, cls: "p-list", jsonld: [breadcrumbLd(trail)],
    title: t("Trends: meistverkaufte Spiele und Charts | instantcodes"),
    description: t("Die meistverkauften und meistgespielten Spiele aus den Charts von Steam, Xbox Store und PlayStation Store. Als Key bei instantcodes."),
  });
}
