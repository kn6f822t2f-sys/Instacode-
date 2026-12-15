// Themenseiten: Rechnungskauf, Zahlungsarten, GTA 6, Einlöse-Anleitungen, „… kaufen“. Der Inhalt kommt vom Shop-Server
// (GET /api/thema) und ist derselbe wie bisher; hier bekommt er nur das neue Kleid.

import { html } from "../html.js";
import { page, crumbs, breadcrumbLd } from "./layout.js";
import { rackRow } from "./home.js";
import { icon } from "./icons.js";
import { getTheme } from "../shop.js";

// Nur Adressen dieser Website oder https-Links werden verlinkt.
const href = h => (typeof h === "string" && (/^\/(?!\/)/.test(h) || /^https:\/\//.test(h)) ? h : "#");
const list = v => (Array.isArray(v) ? v : []);

export async function theme(ctx, req) {
  const { t, cat } = ctx, path = req.path.replace(/\/+$/, "");
  const T = await getTheme(path);
  if (!T || !T.h1 || !Array.isArray(T.sections)) return null;
  if (req.path !== path) return (ctx.redirect = path, "");

  const support = cat.config.support || "";
  // Text mit anklickbarer Support-Adresse
  const text = s => { const parts = String(s ?? "").split(support || "\u0000"); return parts.map((x, i) => html`${i ? html`<a href="mailto:${support}">${support}</a>` : ""}${x}`); };
  const products = list(T.products).map(id => cat.get(id)).filter(p => p && !cat.isSoldOut(p));
  const parent = Array.isArray(T.parent) ? T.parent : null;
  const trail = [[t("Start"), "/"], ...(parent ? [[parent[1], href(parent[0])]] : []), [T.crumb || T.h1, path]];
  const faq = list(T.faq).filter(f => Array.isArray(f) && f[0] && f[1]);

  const body = html`
${crumbs(t, trail.map((x, i) => i === trail.length - 1 ? [x[0]] : x))}
<article class="th">
  <header class="page th-head">
    <h1 class="page-title">${T.h1}</h1>
    ${T.lead ? html`<p class="page-lead">${text(T.lead)}</p>` : ""}
    ${T.warn ? html`<p class="th-warn">${icon("info")}<span>${T.warn}</span></p>` : ""}
  </header>
  <div class="page th-body">
    ${T.sections.map(s => html`<section class="th-s">
      ${s.h ? html`<h2 class="pd-h">${s.h}</h2>` : ""}
      ${list(s.steps).length ? html`<ol class="redeem">${s.steps.map(x => html`<li>${x}</li>`)}</ol>` : ""}
      ${list(s.list).length ? html`<ul class="facts">${s.list.map(x => html`<li>${icon("check")}<span>${x}</span></li>`)}</ul>` : ""}
      ${list(s.links).length ? html`<ul class="rows">${s.links.map(l => html`<li><a class="rowlink" href="${href(l[0])}"><span class="rowlink-main">${l[1]}</span>${icon("chev")}</a></li>`)}</ul>` : ""}
      ${s.p ? html`<p>${text(s.p)}</p>` : ""}
      ${Array.isArray(s.more) ? html`<p><a class="btn btn-s" href="${href(s.more[0])}"${s.more[2] ? html` target="_blank" rel="noopener"` : ""}>${s.more[1]}</a></p>` : ""}
    </section>`)}
  </div>
  ${products.length ? html`<div class="board th-board">${rackRow(ctx, { title: products.length === 1 ? t("Direkt kaufen") : t("Passende Produkte"), items: products })}</div>` : ""}
  ${faq.length ? html`<section class="page th-faq">
    <h2 class="pd-h">${t("Häufige Fragen")}</h2>
    <div class="faq">${faq.map(f => html`<details><summary><span>${f[0]}</span>${icon("down")}</summary><p class="faq-a">${text(f[1])}</p></details>`)}</div>
  </section>` : ""}
  ${list(T.links).length ? html`<nav class="page th-nav" aria-label="${t("Weiterlesen")}"><h2 class="pd-h">${t("Weiterlesen")}</h2><div class="chips">${T.links.map(l => html`<a class="chip" href="${href(l[0])}">${l[1]}</a>`)}</div></nav>` : ""}
</article>`;

  return page(ctx, {
    path, body, cls: "p-theme", title: T.t || T.h1 + " | instantcodes", description: T.d || T.lead || "",
    jsonld: [breadcrumbLd(trail), ...(faq.length ? [{ "@context": "https://schema.org", "@type": "FAQPage", mainEntity: faq.map(f => ({ "@type": "Question", name: f[0], acceptedAnswer: { "@type": "Answer", text: f[1] } })) }] : [])],
  });
}
