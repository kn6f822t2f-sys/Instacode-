// Warenkorb. Der Inhalt liegt im Browser, deshalb liefert der Server das Gerüst (gefüllt und leer) und das Skript
// public/js/warenkorb.js füllt es. Vorlagen (<template>) halten Symbole und Texte auf dem Server.

import { html } from "../html.js";
import { page, deliveryText, payNames } from "./layout.js";
import { cardFace } from "./card.js";
import { rackRow } from "./home.js";
import { icon } from "./icons.js";
import { REGIONS } from "../catalog.js";

// Auskunft zu einer Warenkorb-Zeile (Marke + Betrag) für das Skript: alles, was es zum Zeichnen und Rechnen braucht.
// Die Marke muss genau so heißen wie im Sortiment des Shop-Servers, der Betrag muss dort angeboten sein.
export function lineInfo(cat, t, id, a) {
  const p = cat.byId.get(id);
  if (!p || !p.amts.includes(a)) return { id, a, ok: false };
  const topup = p.cat === "topup";
  const label = (p.type === "card" || topup) && !p.labels ? t.money(a).replace(/[,.]00(?=\s|$)/, "") : cat.amountLabel(p, a, t.money);
  return {
    id: p.id, a, ok: true, name: p.name, label: String(label), unit: cat.unitCents(p, a), sold: !topup && cat.isSoldOut(p, a), topup, cat: p.cat,
    url: topup ? `/aufladen?op=${encodeURIComponent(p.id)}` : `/marke/${encodeURIComponent(p.id)}`,
    where: topup ? "" : t("Gültig in {0}", t(REGIONS[p.region] || p.region || "Deutschland")),
    face: String(cardFace(p, { size: 72 })),
  };
}

// Deutscher Satz mit {0}, {1} …, in den fertiges HTML eingesetzt wird (Links in Rechtstexten). Der Satz bleibt für die
// Übersetzung ein Stück, die Links bleiben HTML.
export const rich = (t, sentence, ...parts) => t(sentence).split(/(\{\d+\})/).map(x => { const m = /^\{(\d+)\}$/.exec(x); return m ? parts[m[1]] ?? "" : x; });

// Symbole, die das Skript in Meldungen einsetzt.
export const noteIcons = html`<template data-icon="info">${icon("info")}</template><template data-icon="check">${icon("check")}</template>`;

// Der Bon: Artikelzeilen füllt das Skript, die übrigen Zeilen stehen schon da und werden ein- oder ausgeblendet.
export const bonBox = (ctx, { foot = "" } = {}) => {
  const { t, cat } = ctx, vat = String(cat.vat).replace(".", ",");
  return html`<div class="bon ck-bon" data-bon>
  <div data-bon-lines></div>
  <div class="bon-row ck-bon-line" data-row="sub" hidden><span>${t("Zwischensumme")}</span><b data-v="sub"></b></div>
  <div class="bon-row" data-row="discount" hidden><span data-v="discountLabel"></span><b data-v="discount"></b></div>
  <div class="bon-row" data-row="fee"><span><a href="/preise">${t("Servicegebühr")}</a> ${t("je Bestellung")}</span><b data-v="fee">–</b></div>
  <div class="bon-row bon-sum"><span>${t("Summe")}</span><b data-v="total">–</b></div>
  ${cat.vat ? html`<div class="bon-row bon-note" data-row="vat" hidden><span>${t("darin {0} % MwSt.", vat)}</span><b data-v="vat"></b></div>` : ""}
  <p class="bon-foot">${cat.vat ? t("Preise inklusive {0} % MwSt.", vat) : t("Preise inklusive MwSt.")} ${t("Der Code kommt per E-Mail, {0}.", deliveryText(cat.config, t))}</p>
  <p class="bon-foot" data-row="pending" hidden>${t("Den Code prüfen wir beim Bestellen endgültig. Gilt er nicht, siehst du vor dem Bezahlen die neue Summe.")}</p>
  <p class="bon-foot" data-row="changed" hidden>${t("Ein Preis hat sich gerade geändert. Es gilt die Summe.")}</p>
  ${foot}
</div>`;
};

// Aktionscode oder Gutschein: aufklappbares Feld, eingelöster Code mit „Entfernen“.
export const codeBox = t => html`<div class="ck-code" data-code>
  <details class="ck-code-d" data-code-off>
    <summary>${icon("tag")}<span>${t("Aktionscode einlösen")}</span>${icon("down")}</summary>
    <form class="ck-code-f" data-code-form novalidate>
      <div class="field">
        <label class="label" for="ckCode">${t("Aktionscode oder Gutschein")}</label>
        <div class="ck-inline">
          <input class="input" id="ckCode" name="code" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" maxlength="40" enterkeyhint="go" aria-describedby="ckCodeErr ckCodeHint">
          <button class="btn btn-s" type="submit">${t("Einlösen")}</button>
        </div>
        <p class="err" id="ckCodeErr" aria-live="polite"></p>
        <p class="hint" id="ckCodeHint">${t("Neu hier? Mit START5 bekommst du 5 % auf deinen ersten Kauf.")}</p>
      </div>
    </form>
  </details>
  <div class="ck-code-on" data-code-on hidden>
    ${icon("tag")}
    <p><b data-code-name></b><span data-code-text></span></p>
    <button class="btn btn-s btn-quiet" type="button" data-code-rm>${t("Entfernen")}</button>
  </div>
</div>`;

export function cartPage(ctx) {
  const { t, cat } = ctx, cfg = cat.config;
  // Die Seite selbst ist für alle gleich, aber ihr Inhalt hängt am Gerät: nie aufbewahren (wie Kasse und Bestellung).
  ctx.noStore = true;
  const best = cat.pick(cfg.best, 14).filter(p => p.cat !== "topup").slice(0, 12);
  const shelf = best.length >= 3 ? best : cat.listed.filter(p => p.cat !== "topup" && p.hot).slice(0, 12);
  const names = payNames(cfg);

  const body = html`
<div class="ck" data-cart data-state="load">
  ${noteIcons}
  <div class="page ck-wait" data-when="load">
    <h1 class="page-title">${t("Warenkorb")}</h1>
    <p class="ck-loading" role="status"><span class="spin" aria-hidden="true"></span>${t("Warenkorb wird geladen …")}</p>
    <noscript><p class="msg">${icon("info")}<span>${t("Der Warenkorb braucht JavaScript. Bitte schalte es in deinem Browser ein.")}</span></p></noscript>
  </div>

  <div class="page ck-full" data-when="full" hidden>
    <h1 class="page-title" tabindex="-1" data-title>${t("Warenkorb")}</h1>
    <p class="page-lead">${t("Die Codes kommen nach der Zahlung per E-Mail, {0}.", deliveryText(cfg, t))}</p>
    <div class="ck-notes" data-notes aria-live="polite"></div>
    <ul class="ck-lines" data-lines aria-label="${t("Artikel im Warenkorb")}"></ul>
    ${codeBox(t)}
    <section aria-label="${t("Summe")}">${bonBox(ctx)}</section>
    <p class="err ck-err" data-cart-err role="alert"></p>
    <div class="buy-actions">
      <a class="btn btn-go btn-wide" href="/kasse" data-go>${t("Zur Kasse")}</a>
      <a class="btn btn-wide" href="/kategorien">${t("Weiter einkaufen")}</a>
    </div>
    ${names.length ? html`<p class="ck-fine">${icon("lock")}<span>${t("Bezahlen mit {0}. Die Zahlung läuft über Stripe.", names.join(", "))}</span></p>` : ""}
  </div>

  <div data-when="empty" hidden>
    <div class="page ck-empty">
      <h1 class="page-title" tabindex="-1" data-title-empty>${t("Dein Warenkorb ist leer")}</h1>
      <p class="page-lead">${t("Such dir eine Karte aus dem Regal aus. Nach der Zahlung kommt der Code per E-Mail, {0}.", deliveryText(cfg, t))}</p>
      <div class="ck-notes" data-notes-empty aria-live="polite"></div>
      <div class="buy-actions">
        <a class="btn btn-go btn-wide" href="/kategorien">${t("Zum Sortiment")}</a>
        <a class="btn btn-wide" href="/aufladen">${icon("phone")}${t("Handy aufladen")}</a>
      </div>
      <p class="ck-last" data-last hidden><a class="link" href="/konto/bestellungen" data-last-a>${t("Letzte Bestellung ansehen")}</a></p>
    </div>
    ${shelf.length ? html`<div class="board ck-board">${rackRow(ctx, { title: t("Meistgekauft"), more: [t("Alle Marken"), "/marken"], items: shelf })}</div>` : ""}
  </div>

  <template data-line-tpl>
    <li class="ck-line">
      <a class="ck-line-card" data-f="card" tabindex="-1" aria-hidden="true"></a>
      <div class="ck-line-main">
        <a class="ck-line-name" data-f="name"></a>
        <span class="ck-line-sub" data-f="sub"></span>
        <span class="pill pill-bad" data-f="sold" hidden>${t("Ausverkauft")}</span>
      </div>
      <button class="ck-line-rm" type="button" data-rm>${icon("trash")}</button>
      <div class="stepper" role="group" data-f="stepper">
        <button type="button" data-step="-1" aria-label="${t("Eine weniger")}">${icon("minus")}</button>
        <input type="number" inputmode="numeric" min="1" max="10" value="1" data-qty>
        <button type="button" data-step="1" aria-label="${t("Eine mehr")}">${icon("plus")}</button>
      </div>
      <b class="ck-line-sum" data-f="sum"></b>
    </li>
  </template>
</div>
<div class="buybar" data-buybar hidden>
  <span class="buybar-sum"><small>${t("Summe")}</small><b data-buybar-total>–</b></span>
  <a class="btn btn-go" href="/kasse" data-go>${t("Zur Kasse")}</a>
</div>`;

  return page(ctx, {
    path: "/warenkorb", title: t("Warenkorb | instantcodes"), robots: "noindex,follow", cls: "p-cart", modules: ["warenkorb.js"], body,
    description: t("Dein Warenkorb bei instantcodes: Gutscheine, Guthaben und Spiele-Keys als Code per E-Mail."),
  });
}
