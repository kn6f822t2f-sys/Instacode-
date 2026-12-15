// Konto: /konto (Übersicht mit den letzten Bestellungen), /konto/bestellungen, /konto/abos, /konto/einstellungen.
// Alle Daten kommen vom Shop-Server im Namen des Besuchers (shopFetch mit seinem Cookie); nichts wird zwischengespeichert.
// Nicht angemeldet: weiter zu /login?next=… . Reiter, die es hier nicht gibt (Nummern, E-Mail nachtragen), beantwortet der Shop.

import { html, raw } from "../html.js";
import { page } from "./layout.js";
import { cardFace } from "./card.js";
import { icon } from "./icons.js";
import { subCard } from "./abo.js";
import { shopFetch } from "../shop.js";
import { whoami } from "./login.js";

const TABS = [["", "Übersicht"], ["bestellungen", "Bestellungen"], ["abos", "Abos"], ["einstellungen", "Einstellungen"]];
const STATUS = { awaiting_payment: ["Warte auf Zahlung", "pill-wait"], payment_pending: ["Zahlung in Bearbeitung", "pill-wait"], processing: ["In Bearbeitung", "pill-wait"], delivered: ["Geliefert", "pill-ok"], canceled: ["Storniert", "pill-bad"], refunded: ["Erstattet", ""] };
const PROV = { apple: "Apple", google: "Google", paypal: "PayPal", microsoft: "Microsoft", discord: "Discord", twitch: "Twitch", steam: "Steam", amazon: "Amazon", sms: "Handynummer" };
// Bewertungsanfragen sind im Shop auf Wunsch des Inhabers abgeschaltet (dort fest „SOCIAL=false“). Der Schalter erscheint
// deshalb nur, wenn er eingeschaltet wird (wie auf der Bestellseite) oder wenn jemand schon zugestimmt hat und widerrufen will.
const REVIEWS = process.env.SHOP_REVIEWS === "1";
const TZ = "Europe/Berlin";
const ORDER_ID = /^[\w-]{3,40}$/;

const day = (t, ts) => (+ts ? new Date(+ts).toLocaleDateString(t.locale, { timeZone: TZ, day: "numeric", month: "short", year: "numeric" }) : "");
const eur = (t, cents) => t.money((+cents || 0) / 100);
const first = u => String(u.name || (u.email || "").split("@")[0] || "").trim().split(/\s+/)[0] || "";

function loginUrl(ctx, req) {
  return "/login?next=" + encodeURIComponent(req.originalUrl) + (ctx.explicit && !/[?&]hl=/.test(req.originalUrl) ? "&hl=" + ctx.lang : "");
}

// ---------- Bausteine ----------
const empty = (title, text, link) => html`<div class="ac-empty">
  <p class="empty-title">${title}</p>
  <p class="hint">${text}</p>
  ${link ? html`<p><a class="btn btn-s" href="${link[0]}">${link[1]}</a></p>` : ""}
</div>`;
const failed = t => html`<p class="msg msg-bad" role="alert">${icon("info")}<span>${t("Das konnten wir gerade nicht laden. Bitte lade die Seite gleich noch einmal.")}</span></p>`;

// Eine Bestellung als Zeile: kleine Karten, Datum, Nummer, Zustand, Summe. Führt zur Bestellseite mit den Codes.
function orderRow(ctx, o) {
  const { t, cat } = ctx, items = Array.isArray(o.items) ? o.items : [];
  const n = items.reduce((s, i) => s + (+i.qty || 1), 0);
  const brands = [...new Set(items.map(i => i.brand))].slice(0, 3);
  const [label, cls] = STATUS[o.status] || [o.status, ""];
  return html`<li><a class="ac-ord" href="/bestellung/${o.id}">
    <span class="ac-fan" aria-hidden="true">${brands.map(b => cardFace(cat.get(b) || { id: String(b), name: (items.find(i => i.brand === b) || {}).name || "?", bg: "#1B1E7A", fg: "#fff" }, { size: 44 }))}</span>
    <span class="ac-ord-main">
      <b>${day(t, o.created_at)}</b>
      <small><span>${n === 1 ? t("1 Artikel") : t("{0} Artikel", n)}</span> <span class="ac-no">${o.id}</span></small>
      <span class="pill ${cls}">${t(label)}</span>
    </span>
    <b class="ac-ord-sum">${eur(t, o.total)}</b>
    ${icon("chev")}
  </a></li>`;
}
const orderList = (ctx, list) => html`<ul class="rows ac-orders">${list.map(o => orderRow(ctx, o))}</ul>`;

function head(ctx, u, tab) {
  const { t } = ctx, name = first(u);
  return html`
<header class="page page-wide ac-top">
  <span class="ac-avatar" aria-hidden="true">${(name[0] || "?").toUpperCase()}</span>
  <div>
    <h1 class="page-title" tabindex="-1">${name ? t("Hallo, {0}", name) : t("Mein Konto")}</h1>
    ${u.email ? html`<p class="page-lead ac-mail">${u.email}</p>` : ""}
  </div>
</header>
<div class="page page-wide ac-tabwrap">
  <nav class="tabs" aria-label="${t("Kontobereiche")}">
    ${TABS.map(([id, label]) => html`<a class="tab" href="/konto${id ? "/" + id : ""}"${id === tab ? raw(' aria-current="page"') : ""}>${t(label)}</a>`)}
  </nav>
</div>
${u.needsEmail ? html`<div class="page page-wide"><a class="note ac-need" href="/konto/email?r=${encodeURIComponent("/konto" + (tab ? "/" + tab : ""))}">${icon("mail")}<span><b>${t("Bestätige noch deine E-Mail-Adresse.")}</b> ${t("Dorthin schicken wir deine Codes. Ein Code genügt.")}</span></a></div>` : ""}`;
}

// ---------- Reiter ----------
function overview(ctx, u, orders, subs, pks) {
  const { t } = ctx;
  const running = Array.isArray(subs) && subs.some(s => s.status !== "ended");
  return html`
<div class="ac-qa" role="group" aria-label="${t("Schnellzugriff")}">
  <a class="btn btn-s" href="/konto/bestellungen">${icon("copy")}<span>${t("Meine Codes")}</span></a>
  ${Array.isArray(pks) && !pks.length ? html`<button class="btn btn-s" type="button" data-pk-add data-pk-once hidden>${icon("key")}<span>${t("Passkey hinzufügen")}</span></button>` : ""}
  ${running ? html`<a class="btn btn-s" href="/konto/abos">${icon("clock")}<span>${t("Abo verwalten")}</span></a>` : ""}
  <a class="btn btn-s" href="/merkliste">${icon("heart")}<span>${t("Merkliste")}</span></a>
</div>
<section class="ac-sec" aria-labelledby="acLast">
  <h2 class="pd-h" id="acLast">${t("Letzte Bestellungen")}</h2>
  ${orders == null ? failed(t) : orders.length ? html`${orderList(ctx, orders.slice(0, 3))}
    ${orders.length > 3 ? html`<p class="ac-more"><a class="link" href="/konto/bestellungen">${t("Alle {0} Bestellungen ansehen", orders.length)}</a></p>` : ""}`
    : empty(t("Noch keine Bestellungen"), t("Deine Bestellungen und Codes erscheinen hier."), ["/kategorien", t("Jetzt stöbern")])}
</section>`;
}

const ordersTab = (ctx, orders) => {
  const { t } = ctx;
  return html`<section class="ac-sec" aria-labelledby="acAll">
  <h2 class="pd-h" id="acAll">${t("Alle Bestellungen")}</h2>
  ${orders == null ? failed(t) : orders.length ? html`<p class="hint ac-sub">${t("Tippe auf eine Bestellung, um ihre Codes zu sehen.")}</p>${orderList(ctx, orders)}`
    : empty(t("Noch keine Bestellungen"), t("Deine Bestellungen und Codes erscheinen hier."), ["/kategorien", t("Jetzt stöbern")])}
</section>`;
};

const abosTab = (ctx, subs) => {
  const { t } = ctx;
  return html`<section class="ac-sec ac-abos" aria-labelledby="acAbos">
  <h2 class="pd-h" id="acAbos">${t("Deine Abos")}</h2>
  ${subs == null ? failed(t) : subs.length ? html`<div class="stack-l">${subs.map(s => subCard(ctx, s))}</div>`
    : empty(t("Noch kein Abo"), t("Mit dem instantcodes Abo bekommst du jeden Monat Codes für Dienste wie Netflix, Spotify und mehr."), ["/abo", t("Abo ansehen")])}
</section>`;
};

// Passkeys als Liste; auch einzeln abrufbar (?teil=passkeys), damit das Skript sie nach Hinzufügen und Löschen neu zeigt.
export function passkeyList(ctx, list) {
  const { t } = ctx;
  if (list == null) return failed(t);
  if (!list.length) return html`<p class="hint ac-pk-none">${t("Noch kein Passkey. Damit meldest du dich mit Face ID, Touch ID oder Windows Hello an, ohne Passwort und ohne Code.")}</p>`;
  // Der Altbestand benennt Passkeys "Anbieter · Gerät"; hier ohne Mittelpunkt: Anbieter als Titel, Gerät als eigene Zeile.
  const parts = n => String(n || "").split(/\s*·\s*/).map(x => x.trim()).filter(Boolean);
  return html`<ul class="rows ac-set">${list.map(p => { const [head = t("Passkey"), ...dev] = parts(p.name), label = [head, ...dev].join(", "); return html`<li class="ac-row">
    <span class="ac-row-i">${icon("key")}</span>
    <span class="ac-row-t"><b>${head}</b><small>${dev.length ? html`${t("Angelegt auf {0}", dev.join(", "))}<br>` : ""}${t("Hinzugefügt am {0}", day(t, p.created_at))}${p.last_used ? html`<br>${t("Zuletzt genutzt am {0}", day(t, p.last_used))}` : ""}${p.synced ? html`<br>${t("Auf deinen Geräten synchronisiert")}` : ""}</small></span>
    <button class="btn btn-s btn-quiet ac-rm" type="button" data-pk-del="${p.id}" data-name="${label}" aria-label="${t("Passkey {0} löschen", label)}">${icon("trash")}</button>
  </li>`; })}</ul>`;
}

const nlText = (t, st) => st === "active" ? t("Angemeldet: Neuigkeiten zu neuen Marken, Angeboten und Aktionen.")
  : st === "pending" ? t("Fast geschafft: Bitte bestätige die Anmeldung über den Link in unserer E-Mail.")
  : t("Neue Marken, Angebote und Aktionen per E-Mail. Abmelden geht jederzeit.");

function settingsTab(ctx, req, u, { consent, passkeys, links }) {
  const { t, cat } = ctx, a = cat.config.auth || {};
  const nl = consent ? consent.newsletter : null, review = !!(consent && consent.review);
  const linked = links && Array.isArray(links.links) ? links.links : [];
  const more = Object.keys(PROV).filter(p => p !== "sms" && a[p] === true && !linked.some(l => l.provider === p));
  const sw = (id, on, data, label, hint) => html`<li class="ac-row">
    <span class="ac-row-t"><b id="${id}L">${label}</b><small id="${id}H">${hint}</small></span>
    <button class="ac-switch" type="button" role="switch" aria-checked="${on ? "true" : "false"}" aria-labelledby="${id}L" aria-describedby="${id}H" ${raw(data)}><i></i></button>
  </li>`;
  const back = String(req.query.verbunden || "").replace(/[^a-z]/g, ""), err = String(req.query.fehler || "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, 160);
  return html`
${back && PROV[back] ? html`<p class="msg msg-ok" role="status">${icon("check")}<span>${t("{0} ist jetzt verbunden.", PROV[back])}</span></p>` : ""}
${err ? html`<p class="msg msg-bad" role="alert">${icon("info")}<span>${err}</span></p>` : ""}
<section class="ac-sec" aria-labelledby="acSetMail">
  <h2 class="pd-h" id="acSetMail">${t("E-Mail und Benachrichtigungen")}</h2>
  <ul class="rows ac-set">
    <li class="ac-row"><span class="ac-row-t"><b>${t("E-Mail-Adresse")}</b><small>${u.email || t("Noch nicht bestätigt")}</small></span>
      ${u.needsEmail ? html`<a class="btn btn-s" href="/konto/email?r=/konto/einstellungen">${t("Bestätigen")}</a>` : ""}</li>
    ${sw("acAl", u.loginAlerts, "data-alerts", t("Anmelde-Hinweise per E-Mail"), t("Wir schreiben dir bei jeder neuen Anmeldung."))}
    ${u.email ? html`<li class="ac-row" data-nl-row>
      <span class="ac-row-t"><b>${t("Newsletter")}</b><small data-nl-text>${consent ? nlText(t, nl) : t("Stand gerade nicht abrufbar.")}</small></span>
      ${consent ? html`<button class="btn btn-s" type="button" data-nl="${nl === "active" ? "off" : "on"}">${nl === "active" ? t("Abmelden") : nl === "pending" ? t("Erneut senden") : t("Anmelden")}</button>` : ""}
    </li>` : ""}
    ${consent && u.email && (REVIEWS || review) ? sw("acRv", review, "data-review", t("Bewertungsanfragen per E-Mail"), t("Nach einer Lieferung fragen wir dich einmal, wie zufrieden du warst. Freiwillig, jederzeit abschaltbar.")) : ""}
  </ul>
</section>

<section class="ac-sec" aria-labelledby="acSetPk">
  <h2 class="pd-h" id="acSetPk">${t("Passkeys")}</h2>
  <div data-pk-box aria-live="polite">${passkeyList(ctx, passkeys)}</div>
  <p class="ac-actions"><button class="btn btn-s" type="button" data-pk-add hidden>${icon("plus")}<span>${t("Passkey hinzufügen")}</span></button></p>
  <p class="hint" data-pk-cant hidden>${t("In diesem Browser kannst du keinen Passkey anlegen. Auf deinem Handy geht es meist mit Face ID oder Fingerabdruck.")}</p>
</section>

<section class="ac-sec" aria-labelledby="acSetLk">
  <h2 class="pd-h" id="acSetLk">${t("Anmeldemethoden")}</h2>
  ${links == null ? failed(t) : html`<ul class="rows ac-set">
    ${links.hasEmail ? html`<li class="ac-row"><span class="ac-row-i">${icon("mail")}</span><span class="ac-row-t"><b>${t("Code per E-Mail")}</b><small>${u.email}</small></span></li>` : ""}
    ${linked.map(l => html`<li class="ac-row"><span class="ac-row-i">${icon(l.provider === "sms" ? "phone" : "user")}</span>
      <span class="ac-row-t"><b>${l.name || PROV[l.provider] || l.provider}</b><small>${l.email ? html`${l.email}<br>` : ""}${t("Verbunden am {0}", day(t, l.created_at))}</small></span>
      <button class="btn btn-s btn-quiet" type="button" data-link-del="${l.provider}" data-name="${l.name || PROV[l.provider] || l.provider}">${t("Trennen")}</button></li>`)}
  </ul>
  ${more.length ? html`<p class="hint ac-sub">${t("Weitere Anmeldung verbinden. Danach geht es auch damit, mit einem Tipp.")}</p>
    <p class="ac-actions">${more.map(p => html`<a class="btn btn-s" href="/auth/${p}?r=%2Fkonto%2Feinstellungen&amp;link=1">${t("{0} verbinden", PROV[p])}</a>`)}</p>` : ""}`}
</section>

<section class="ac-sec ac-end" aria-labelledby="acSetEnd">
  <h2 class="pd-h" id="acSetEnd">${t("Abmelden")}</h2>
  <p class="hint ac-sub">${t("Auf diesem Gerät abmelden. Deine Bestellungen und Codes bleiben im Konto.")}</p>
  <button class="btn btn-wide" type="button" data-logout>${t("Abmelden")}</button>
  <button class="btn btn-s btn-quiet ac-del" type="button" data-del-open>${t("Konto löschen")}</button>
</section>

<dialog class="sheet ac-sheet" data-del-sheet aria-labelledby="acDelT">
  <div class="sheet-head">
    <h2 class="sheet-title" id="acDelT">${t("Konto löschen?")}</h2>
    <button class="top-btn" type="button" data-close aria-label="${t("Schließen")}">${icon("close")}</button>
  </div>
  <form class="sheet-body form" data-del-form novalidate>
    <p>${t("Dein Konto wird sofort gelöscht, mit Anmeldungen, Passkeys und Einstellungen. Das lässt sich nicht rückgängig machen.")}</p>
    <ul class="facts">
      <li>${icon("copy")}<span>${t("Deine Codes siehst du danach nicht mehr im Konto. Löse sie vorher ein oder notiere sie.")}</span></li>
      <li>${icon("clock")}<span>${raw(t("Ein laufendes Abo endet dadurch nicht. Kündigen kannst du es unter {0}.", html`<a class="link" href="/kuendigen">${t("Verträge hier kündigen")}</a>`))}</span></li>
      <li>${icon("info")}<span>${t("Bestell- und Rechnungsdaten bewahren wir nur so lange auf, wie es gesetzlich vorgeschrieben ist.")}</span></li>
      ${consent && u.email ? html`<li data-nl-note${nl === "active" || nl === "pending" ? "" : raw(" hidden")}>${icon("mail")}<span>${t("Der Newsletter hängt nicht am Konto und läuft weiter. Abmelden kannst du dich oben unter Newsletter oder über den Link in jeder E-Mail.")}</span></li>` : ""}
    </ul>
    <label class="check"><input type="checkbox" name="ok" required aria-describedby="acDelE"><span>${t("Ja, ich möchte mein Konto endgültig löschen.")}</span></label>
    <p class="err" id="acDelE" role="alert" data-error tabindex="-1"></p>
    <button class="btn btn-wide btn-bad" type="submit">${t("Konto endgültig löschen")}</button>
    <button class="btn btn-wide" type="button" data-close>${t("Abbrechen")}</button>
  </form>
</dialog>

<dialog class="sheet ac-sheet" data-ask-sheet aria-labelledby="acAskT">
  <div class="sheet-head">
    <h2 class="sheet-title" id="acAskT" data-ask-title></h2>
    <button class="top-btn" type="button" data-close aria-label="${t("Schließen")}">${icon("close")}</button>
  </div>
  <div class="sheet-body form">
    <p data-ask-text></p>
    <p class="err" role="alert" data-ask-err tabindex="-1"></p>
    <button class="btn btn-wide btn-bad" type="button" data-ask-go></button>
    <button class="btn btn-wide" type="button" data-close>${t("Abbrechen")}</button>
  </div>
</dialog>`;
}

// ---------- Seite ----------
const get = async (req, path) => { const r = await shopFetch(req, path); return { status: r.status, data: r.ok ? r.data : null }; };

export async function account(ctx, req, res) {
  const { t, cat } = ctx, tab = req.params.tab || "";
  if (tab === "favoriten") { res.redirect(302, "/merkliste"); return ""; } // im Shop dieselbe Liste wie die Merkliste
  if (!TABS.some(x => x[0] === tab)) return null;
  ctx.noStore = true;
  res.set({ "x-robots-tag": "noindex, nofollow" });
  const toLogin = () => { res.set("cache-control", "no-store").redirect(302, loginUrl(ctx, req)); return ""; };
  const u = await whoami(req, res);
  if (u === null) return toLogin();

  let body;
  if (u === undefined) {
    ctx.status = 503;
    body = html`<section class="page stack"><h1 class="page-title">${t("Konto gerade nicht erreichbar")}</h1><p class="page-lead">${t("Bitte lade die Seite gleich noch einmal.")}</p></section>`;
  } else {
    const want = { "": ["/api/orders", "/api/abo/mine", "/api/passkeys"], bestellungen: ["/api/orders"], abos: ["/api/abo/mine"], einstellungen: ["/api/consent", "/api/passkeys", "/api/auth/links"] }[tab];
    const got = await Promise.all(want.map(p => get(req, p)));
    // 401 trotz Anmeldung: Sitzung in der Zwischenzeit abgelaufen? Nur dann zur Anmeldung. Sagt /api/me weiter „angemeldet“,
    // würde /login sofort zurückschicken (Schleife); dann zeigt der Reiter nur „konnte nicht laden“.
    if (got.some(g => g.status === 401) && !(await whoami(req, res))) return toLogin();
    const d = Object.fromEntries(want.map((p, i) => [p, got[i].data]));
    const orders = d["/api/orders"] && Array.isArray(d["/api/orders"].orders) ? d["/api/orders"].orders.filter(o => o && ORDER_ID.test(o.id || "")) : null;
    const subs = d["/api/abo/mine"] && Array.isArray(d["/api/abo/mine"].subs) ? d["/api/abo/mine"].subs : null;
    const pks = d["/api/passkeys"] && Array.isArray(d["/api/passkeys"].passkeys) ? d["/api/passkeys"].passkeys : null;
    const inner = tab === "" ? overview(ctx, u, orders, subs, pks)
      : tab === "bestellungen" ? ordersTab(ctx, orders)
      : tab === "abos" ? abosTab(ctx, subs)
      : settingsTab(ctx, req, u, { consent: d["/api/consent"], passkeys: pks, links: d["/api/auth/links"] });
    const conf = { pk: typeof (cat.config.auth || {}).passkey === "string" ? cat.config.auth.passkey : "", email: u.email || "" };
    body = html`${head(ctx, u, tab)}
<div class="page page-wide ac-body" data-konto="${JSON.stringify(conf)}">${inner}</div>`;
  }
  const label = (TABS.find(x => x[0] === tab) || TABS[0])[1];
  return page(ctx, {
    path: "/konto" + (tab ? "/" + tab : ""), body, cls: "p-konto", modules: ["konto.js"], robots: "noindex,nofollow",
    title: tab ? t("{0} | Mein Konto | instantcodes", t(label)) : t("Mein Konto | instantcodes"),
    description: t("Dein instantcodes Konto: Bestellungen, Codes, Abos und Einstellungen."),
  });
}

// Bruchstück für das Skript: Passkey-Liste neu zeigen (GET /_/konto/passkeys)
export async function passkeysPart(ctx, req, res) {
  res.set({ "cache-control": "no-store", "x-robots-tag": "noindex" });
  const r = await shopFetch(req, "/api/passkeys");
  for (const c of r.setCookie) res.append("set-cookie", c);
  const list = r.ok && r.data && Array.isArray(r.data.passkeys) ? r.data.passkeys : null;
  res.status(r.status === 401 ? 401 : 200).type("html").send(String(passkeyList(ctx, list)));
  return "";
}
