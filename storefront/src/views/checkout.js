// Kasse auf einer Seite: E-Mail, Zahlungsart, Bestellung als Bon, Zustimmung, „Zahlungspflichtig bestellen“.
// Der Warenkorb liegt im Browser, deshalb füllt public/js/kasse.js Bon und Summe. Bestellt und bezahlt wird über die
// API des Shop-Servers, genau wie im bisherigen Shop (POST /api/pay/intent oder /api/checkout, Zahlungsfeld von Stripe).
// Rechtstexte, Zustimmung und Knopfbeschriftung sind wörtlich aus dem bisherigen Shop übernommen: nicht umformulieren.

import { html, json } from "../html.js";
import { page } from "./layout.js";
import { icon } from "./icons.js";
import { shopFetch } from "../shop.js";
import { bonBox, noteIcons, rich } from "./cart.js";
import { CARD_BRANDS, PM, pmFine, pmRows } from "../../public/js/pay-rechnen.js";

// Die Zeichen der Zahlungsarten liegen beim Shop-Server unter /pay/. Für die übrigen gibt es ein Schild mit dem Namen.
const MARK = { apple_pay: "apple-pay", google_pay: "google-pay", paypal: "paypal", amazon_pay: "amazon-pay", klarna: "klarna", revolut_pay: "revolut", visa: "visa", mastercard: "mastercard", amex: "amex" };
const SAFE_LOGO = /^\/[\w./-]+\.(svg|png|webp)$/;
const NAMES = { ...PM, visa: "Visa", mastercard: "Mastercard", amex: "Amex", klarna: "Klarna", ideal: "iDEAL" };
function mark(cfg, k) {
  const own = cfg.paylogos && typeof cfg.paylogos[k] === "string" && SAFE_LOGO.test(cfg.paylogos[k]) ? cfg.paylogos[k] : "";
  const src = own || (MARK[k] ? `/pay/${MARK[k]}.svg` : "");
  return src ? html`<span class="ck-mark"><img src="${src}" alt="" loading="lazy" decoding="async"></span>` : html`<span class="ck-mark ck-mark-t" aria-hidden="true">${NAMES[k] || k}</span>`;
}

// Länder für die freiwillige Rechnungsangabe: dieselbe Liste wie im bisherigen Shop, Namen in der Sprache der Seite.
const LANDS = "DE AT CH BE BG DK EE FI FR GR IE IS IT CA HR LV LI LT LU MT NL NO PL PT RO SE SK SI ES CZ TR HU US GB CY".split(" ");
function lands(t) {
  let names;
  try { names = new Intl.DisplayNames([t.locale || "de-DE"], { type: "region" }); } catch { names = null; }
  const name = c => (names && names.of(c)) || c;
  const rest = LANDS.slice(3).map(c => [c, name(c)]).sort((a, b) => a[1].localeCompare(b[1], t.locale || "de"));
  return [...LANDS.slice(0, 3).map(c => [c, name(c)]), ...rest];
}

// Wer ist das? Angemeldetes Konto oder eine bei einer früheren Bestellung bestätigte Adresse (Cookie des Shop-Servers).
// Ohne Cookie weiß der Shop-Server nichts, dann wird er gar nicht erst gefragt.
async function who(req, res) {
  if (!req.headers.cookie) return { user: null, mail: "", verified: false };
  const [me, ev] = await Promise.all([shopFetch(req, "/api/me"), shopFetch(req, "/api/checkout/email")]);
  for (const c of [...me.setCookie, ...ev.setCookie]) res.append("set-cookie", c);
  const u = me.ok && me.data && me.data.user ? me.data.user : null;
  const userMail = u && u.verified !== false && typeof u.email === "string" ? u.email : "";
  const evMail = ev.ok && ev.data && typeof ev.data.email === "string" ? ev.data.email : "";
  return { user: u, mail: userMail || evMail, verified: !userMail && !!evMail };
}

export async function checkout(ctx, req, res) {
  const { t, cat } = ctx, cfg = cat.config;
  // Die Kasse zeigt die E-Mail-Adresse des Kontos: Der Browser darf die Seite nicht aufbewahren, auch nicht für die Zurück-Taste.
  ctx.noStore = true;
  const me = await who(req, res);
  const rows = pmRows(cfg, { klarna: Array.isArray(cfg.klarna) && cfg.klarna.length > 0 });
  const fine = pmFine(cfg, "card");
  const support = cfg.support || "info@instantcodes.de";

  // Was das Skript wissen muss. Der veröffentlichbare Schlüssel von Stripe kommt zur Laufzeit aus den Einstellungen des Shops.
  const data = {
    email: me.mail, user: !!me.user, name: me.user && typeof me.user.name === "string" ? me.user.name.trim().slice(0, 80) : "", verified: me.verified, evreq: !!cfg.evreq, payments: !!cfg.payments, sheet: !!cfg.sheet,
    direct: Array.isArray(cfg.direct) ? cfg.direct : [], pk: typeof cfg.pk === "string" ? cfg.pk : "", klarna: Array.isArray(cfg.klarna) ? cfg.klarna : null,
  };

  const pmRow = (r, i) => html`<label class="ck-pm${r.k === "card" ? " is-many" : ""}"${r.k === "klarna" ? html` data-klarna hidden` : ""}>
        <input type="radio" name="pm" value="${r.k}"${i === 0 ? html` checked` : ""}${r.warn ? html` aria-describedby="ckPmWarn"` : ""}>
        <span class="ck-pm-t"><b>${r.k === "card" ? [t("Karte"), ...r.marks.map(k => PM[k])].join(", ") : r.name}</b>${r.sub ? html`<small>${r.k === "card" ? r.sub : t(r.sub)}</small>` : ""}${r.warn ? html`<small class="ck-pm-warn" id="ckPmWarn">${t(r.warn)}</small>` : ""}</span>
        <span class="ck-pm-marks" aria-hidden="true">${(r.k === "card" ? [...(r.sub ? CARD_BRANDS.map(b => b[0]) : []), ...r.marks] : r.marks).map(k => mark(cfg, k))}</span>
      </label>`;

  const consent = rich(t, "Ich akzeptiere die {0} und habe die {1} gelesen. Ich stimme der sofortigen Lieferung zu und weiß, dass mein {2} damit erlischt.",
    html`<a href="/agb" target="_blank" rel="noopener">${t("AGB")}</a>`, html`<a href="/datenschutz" target="_blank" rel="noopener">${t("Datenschutzerklärung")}</a>`, html`<a href="/widerruf" target="_blank" rel="noopener">${t("Widerrufsrecht")}</a>`);

  const body = html`
<div class="ck ck-kasse" data-kasse data-state="load">
  ${noteIcons}<template data-icon="shield">${icon("shield")}</template>
  <script type="application/json" id="ckData">${json(data)}</script>
  <div class="page ck-page">
    <a class="ck-back" href="/warenkorb">${icon("back")}<span>${t("Zurück zum Warenkorb")}</span></a>
    <h1 class="page-title" tabindex="-1" data-title>${t("Kasse")}</h1>
    <div class="ck-notes" data-notes aria-live="polite"></div>
    <div data-when="load">
      <p class="ck-loading" role="status"><span class="spin" aria-hidden="true"></span>${t("Kasse wird geladen …")}</p>
      <noscript><p class="msg">${icon("info")}<span>${t("Die Kasse braucht JavaScript. Bitte schalte es in deinem Browser ein.")}</span></p></noscript>
    </div>

    <form class="ck-form" data-form data-when="full" novalidate hidden>
      <section class="ck-step" aria-labelledby="ckH1">
        <h2 class="ck-h" id="ckH1"><span class="ck-n" aria-hidden="true">1</span>${t("E-Mail für deine Codes")}</h2>
        ${me.user ? "" : html`<p class="ck-acc">${t("Schon Kunde?")} <a class="link" href="/login?r=%2Fkasse">${t("Anmelden")}</a></p>`}
        <div class="ck-mailok" data-mail-fixed hidden>
          ${icon("check")}
          <p><small>${t("Codes und Rechnung gehen an")}</small><b data-mail-show></b></p>
          <button class="btn btn-s btn-quiet" type="button" data-mail-change hidden>${t("Ändern")}</button>
        </div>
        <div class="field" data-mail-edit>
          <label class="label" for="ckMail">${t("E-Mail-Adresse")}</label>
          <input class="input" id="ckMail" name="email" type="email" autocomplete="email" inputmode="email" autocapitalize="none" spellcheck="false" enterkeyhint="next" placeholder="${t("deine@email.de")}" aria-describedby="ckMailErr ckMailHint">
          <p class="err" id="ckMailErr" aria-live="polite"></p>
          <p class="hint" id="ckMailHint">${t("Hierhin schicken wir deine Codes und die Rechnung. Gelegentlich empfehlen wir dir dort ähnliche Produkte – dem kannst du jederzeit widersprechen.")}</p>
        </div>
        <div class="ck-ev" data-ev hidden>
          <p class="ck-ev-t">${icon("mail")}<span>${t("Bitte bestätige zuerst deine E-Mail-Adresse mit dem Code.")}</span></p>
          <button class="btn btn-wide" type="button" data-ev-send>${t("Code senden")}</button>
          <div class="field" data-ev-code hidden>
            <label class="label" for="ckEvCode">${t("Code aus der E-Mail")}</label>
            <input class="input input-code" id="ckEvCode" inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="[0-9]*" aria-describedby="ckEvErr ckEvHint">
            <p class="err" id="ckEvErr" aria-live="polite"></p>
            <button class="btn btn-wide" type="button" data-ev-ok>${t("Bestätigen")}</button>
            <p class="hint" id="ckEvHint">${t("Keine E-Mail? Schau im Spam-Ordner oder sende den Code erneut.")} <button class="link ck-linkbtn" type="button" data-ev-again>${t("Code erneut senden")}</button></p>
          </div>
        </div>
        <details class="ck-opt" data-who>
          <summary><span><b>${t("Angaben für die Rechnung")}</b><small>${t("Name und Land, freiwillig")}</small></span>${icon("down")}</summary>
          <div class="ck-opt-b form">
            <div class="ck-two">
              <div class="field"><label class="label" for="ckFirst">${t("Vorname")}</label><input class="input" id="ckFirst" name="first" autocomplete="given-name" maxlength="40"></div>
              <div class="field"><label class="label" for="ckLast">${t("Nachname")}</label><input class="input" id="ckLast" name="last" autocomplete="family-name" maxlength="40"></div>
            </div>
            <div class="field"><label class="label" for="ckLand">${t("Land")}</label>
              <select class="input" id="ckLand" name="country" autocomplete="country"><option value="">${t("Keine Angabe")}</option>${lands(t).map(([c, n]) => html`<option value="${c}">${n}</option>`)}</select>
            </div>
          </div>
        </details>
        <p class="ck-fine ck-priv">${icon("shield")}<span>${rich(t, "Wir nutzen deine Angaben nur für diese Bestellung und die Rechnung. Mehr in der {0}.", html`<a href="/datenschutz" target="_blank" rel="noopener">${t("Datenschutzerklärung")}</a>`)}</span></p>
      </section>

      <section class="ck-step" aria-labelledby="ckH2">
        <h2 class="ck-h" id="ckH2"><span class="ck-n" aria-hidden="true">2</span>${t("Zahlungsart")}</h2>
        <div class="ck-pms" role="radiogroup" aria-labelledby="ckH2" data-pms>${rows.map(pmRow)}</div>
      </section>

      <section class="ck-step" aria-labelledby="ckH3">
        <h2 class="ck-h" id="ckH3"><span class="ck-n" aria-hidden="true">3</span>${t("Deine Bestellung")}</h2>
        ${bonBox(ctx, { foot: html`<p class="bon-foot ck-bon-to">${rich(t, "Lieferung per E-Mail an {0} und auf deiner Bestellseite.", html`<b data-bon-mail>${t("deine E-Mail-Adresse")}</b>`)}</p>` })}
        <p class="ck-edit"><a class="link" href="/warenkorb">${t("Warenkorb ändern")}</a></p>
      </section>

      <div class="ck-order">
        <label class="check ck-consent" data-consent-row><input type="checkbox" id="ckOk" name="consent" aria-describedby="ckErr"><span>${consent}</span></label>
        <p class="err ck-err" id="ckErr" role="alert" tabindex="-1" data-error></p>
        <button class="btn btn-go btn-wide ck-paybtn" type="submit" data-pay>${icon("lock")}<span>${t("Zahlungspflichtig bestellen")}</span></button>
        <p class="ck-fine">${icon("shield")}<span data-fine>${t(...fine)}</span></p>
        <p class="ck-help">${rich(t, "Fragen zur Bestellung? Schreib uns an {0}.", html`<a class="link" href="mailto:${support}">${support}</a>`)}</p>
      </div>
    </form>
  </div>

  <dialog class="sheet ck-sheet" data-sheet aria-labelledby="ckSheetT">
    <div class="sheet-head">
      <h2 class="sheet-title" id="ckSheetT" data-sheet-title>${t("Zahlung")}</h2>
      <button class="top-btn" type="button" data-sheet-close aria-label="${t("Schließen")}">${icon("close")}</button>
    </div>
    <div class="sheet-body ck-sheet-b">
      <div class="bon ck-sheet-sum"><div class="bon-row bon-sum"><span>${t("Summe")}</span><b data-sheet-total></b></div></div>
      <p class="ck-to">${icon("mail")}<span>${t("Codes gehen an")} <b data-sheet-mail></b></span></p>
      <p class="ck-loading" role="status" data-sheet-wait><span class="spin" aria-hidden="true"></span>${t("Zahlungsfeld wird geladen …")}</p>
      <div class="ck-pe" data-pe></div>
      <p class="err ck-err" role="alert" tabindex="-1" data-sheet-err></p>
      <button class="btn btn-go btn-wide" type="button" data-sheet-pay disabled>${icon("lock")}<span data-sheet-paytext></span></button>
      <p class="ck-fine">${icon("shield")}<span data-sheet-fine></span></p>
    </div>
  </dialog>
</div>`;

  return page(ctx, {
    path: "/kasse", title: t("Kasse | instantcodes"), robots: "noindex,nofollow", cls: "p-kasse", modules: ["kasse.js"], body,
    description: t("Kasse bei instantcodes: E-Mail-Adresse, Zahlungsart und Bestellung prüfen."),
  });
}
