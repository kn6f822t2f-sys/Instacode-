// Seitengerüst: Kopf, Kopfzeile, Inhalt, Fußzeile. Jede Seite ist fertiges HTML; JavaScript ergänzt nur
// (Warenkorb-Zähler, Suche, Menü).

import { html, raw, json, esc } from "../html.js";
import { LANGS } from "../i18n.js";
import { PUBLIC_BASE } from "../shop.js";
import { ASSET_V } from "../assets.js";
import { icon, sprite } from "./icons.js";
import { CLIENT_TEXTS } from "../client-texts.js";

const PAY_NAMES = { apple_pay: "Apple Pay", google_pay: "Google Pay", paypal: "PayPal", revolut_pay: "Revolut Pay", amazon_pay: "Amazon Pay", link: "Link", card: "Kreditkarte", eps: "eps", bancontact: "Bancontact", klarna: "Klarna" };
export const payNames = cfg => (cfg.methods || []).map(k => PAY_NAMES[k]).filter(Boolean);

// Zugesagte Lieferzeit in einem Satzteil – „sofort“ nur, wenn der Shop wirklich automatisch liefert.
export const deliveryText = (cfg, t) => {
  const d = cfg.deliv || { mode: "manual", text: "bis zu 24 Stunden" };
  return d.mode === "auto" ? t("meist sofort") : t("in {0}", t(d.text));
};

const organization = cfg => ({
  "@context": "https://schema.org",
  "@graph": [
    { "@type": "Organization", name: "instantcodes", alternateName: ["instant codes", "InstantCodes"], url: PUBLIC_BASE + "/", logo: PUBLIC_BASE + "/icon-512.png", email: cfg.support || "info@instantcodes.de" },
    { "@type": "WebSite", name: "instantcodes", url: PUBLIC_BASE + "/", inLanguage: "de-DE", potentialAction: { "@type": "SearchAction", target: PUBLIC_BASE + "/suche?q={q}", "query-input": "required name=q" } },
    { "@type": "OnlineStore", name: "instantcodes", url: PUBLIC_BASE + "/", description: "Digitale Gutscheine, Guthabenkarten, Spiele-Keys und Handy-Guthaben. Code per E-Mail.", paymentAccepted: payNames(cfg).join(", "), currenciesAccepted: "EUR", areaServed: "DE", knowsLanguage: "de" },
  ],
});

export function page(ctx, { title, description, path, robots, jsonld = [], body, modules = [], cls = "", ogImage }) {
  const { t, cat, explicitLang } = ctx, cfg = cat.config, lang = t.lang;
  const url = l => PUBLIC_BASE + path + (l === "de" ? "" : (path.includes("?") ? "&" : "?") + "hl=" + l);
  const self = url(explicitLang ? lang : "de");
  const boot = {
    lang, locale: t.locale, vat: cat.vat, fee: +cfg.fee || 0, feeT: cfg.feeT || null, deliv: cfg.deliv || null,
    support: cfg.support || "info@instantcodes.de", track: cfg.track || null, v: ASSET_V,
  };
  const cats = cat.categories();
  return "<!doctype html>" + html`
<html lang="${lang}"${t.rtl ? raw(' dir="rtl"') : ""}>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${title}</title>
<meta name="description" content="${description}">
<meta name="robots" content="${robots || "index,follow,max-image-preview:large"}">
<link rel="canonical" href="${self}">
${Object.keys(LANGS).map(l => html`<link rel="alternate" hreflang="${l}" href="${url(l)}">`)}
<link rel="alternate" hreflang="x-default" href="${url("de")}">
<meta name="theme-color" content="#1B1E7A">
<meta name="color-scheme" content="light">
<meta property="og:type" content="website">
<meta property="og:site_name" content="instantcodes">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${description}">
<meta property="og:url" content="${self}">
<meta property="og:image" content="${ogImage || PUBLIC_BASE + "/og.png"}">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" type="image/svg+xml" href="/favicon.svg">
<link rel="icon" type="image/png" href="/favicon.png">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="preload" href="/_/fonts/sofia-sans-extra-condensed-latin-wght-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/_/fonts/sofia-sans-latin-wght-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/_/${ASSET_V}/app.css">
<noscript><style>.ck-loading,.ac-wish-wait{display:none!important}</style></noscript>
<script type="application/ld+json">${json(organization(cfg))}</script>
${jsonld.map(j => html`<script type="application/ld+json">${json(j)}</script>`)}
<script type="application/json" id="boot">${json(boot)}</script>
${lang !== "de" ? html`<script type="application/json" id="texte">${json(Object.fromEntries(CLIENT_TEXTS.map(s => [s, t(s)])))}</script>` : ""}
<script type="module" src="/_/${ASSET_V}/js/app.js"></script>
<script type="module" src="/_/${ASSET_V}/js/track.js"></script>
${modules.map(m => html`<script type="module" src="/_/${ASSET_V}/js/${m}"></script>`)}
</head>
<body class="${cls}">
${sprite}
<a class="skip" href="#inhalt">${t("Zum Inhalt springen")}</a>
<header class="top">
  <a class="brand" href="/" aria-label="instantcodes – ${t("Startseite")}">instantcodes</a>
  <nav class="top-cats" aria-label="${t("Kategorien")}">${cats.map(c => html`<a href="/kategorie/${c.id}"${path === "/kategorie/" + c.id ? raw(' aria-current="page"') : ""}>${t(c.short || c.name)}</a>`)}</nav>
  <nav class="top-nav" aria-label="${t("Hauptmenü")}">
    <a class="top-btn" href="/suche" data-open="search" aria-label="${t("Suchen")}">${icon("search")}</a>
    <a class="top-btn" href="/konto" aria-label="${t("Konto")}">${icon("user")}</a>
    <a class="top-btn top-cart" href="/warenkorb" aria-label="${t("Warenkorb")}">${icon("cart")}<b class="top-count" data-cart-count hidden></b></a>
    <a class="top-btn" href="/kategorien" data-open="menu" aria-label="${t("Menü")}">${icon("menu")}</a>
  </nav>
</header>
<main id="inhalt">
${body}
</main>
<footer class="foot">
  <p class="foot-brand">instantcodes</p>
  <p class="foot-line">${t("Gutscheine, Guthaben und Spiele-Keys. Der Code kommt per E-Mail, {0}.", deliveryText(cfg, t))}</p>
  <form class="st-nl" data-nl novalidate hidden aria-labelledby="stNlH">
    <h2 class="st-nl-h" id="stNlH">${t("Newsletter")}</h2>
    <p class="st-nl-p">${t("Neue Marken, Angebote und Aktionen per E-Mail. Abmelden geht jederzeit mit einem Klick.")}</p>
    <label class="label" for="stNlMail">${t("E-Mail-Adresse für den Newsletter")}</label>
    <div class="st-nl-row"><input class="input" id="stNlMail" name="email" type="email" autocomplete="email" inputmode="email" placeholder="${t("deine@email.de")}" aria-describedby="stNlFine stNlMsg"><button class="btn" type="submit">${t("Anmelden")}</button></div>
    <p class="st-nl-fine" id="stNlFine">${raw(esc(t("Du bekommst zuerst eine E-Mail zur Bestätigung. Erst danach schicken wir dir Werbung per E-Mail. Widerruf jederzeit, mehr unter {0}.")).replace("{0}", html`<a href="/datenschutz">${t("Datenschutz")}</a>`))}</p>
    <p class="st-nl-msg" id="stNlMsg" data-nl-msg role="status" aria-live="polite"></p>
  </form>
  <div class="foot-cols">
    <nav aria-label="${t("Sortiment")}" data-st-cats>
      <h2>${t("Sortiment")}</h2>
      ${cats.map(c => html`<a href="/kategorie/${c.id}">${t(c.name)}</a>`)}
      <a href="/marken">${t("Alle Marken von A bis Z")}</a>
    </nav>
    <nav aria-label="${t("Hilfe und Konto")}">
      <h2>${t("Hilfe und Konto")}</h2>
      <a href="/hilfe">${t("Hilfe und häufige Fragen")}</a>
      <a href="/konto">${t("Mein Konto")}</a>
      <a href="/konto/bestellungen">${t("Meine Bestellungen")}</a>
      <a href="/merkliste">${t("Merkliste")}</a>
      <a href="/abo">${t("Abo")}</a>
      <a href="mailto:${cfg.support || "info@instantcodes.de"}">${cfg.support || "info@instantcodes.de"}</a>
    </nav>
    <nav aria-label="${t("Rechtliches")}">
      <h2>${t("Rechtliches")}</h2>
      <a href="/impressum">${t("Impressum")}</a>
      <a href="/agb">${t("AGB")}</a>
      <a href="/datenschutz">${t("Datenschutz")}</a>
      <a href="/datenschutz" data-ck-open>${t("Cookie-Einstellungen")}</a>
      <a href="/widerruf">${t("Widerrufsbelehrung")}</a>
      <a href="/preise">${t("Preise und Servicegebühr")}</a>
      <a href="/kuendigen">${t("Verträge hier kündigen")}</a>
    </nav>
  </div>
  <p class="foot-pay">${t("Bezahlen mit {0}. Die Zahlung läuft über Stripe.", payNames(cfg).join(", "))}</p>
  <nav class="foot-lang" aria-label="${t("Sprache")}">
    ${Object.entries(LANGS).map(([l, name]) => html`<a href="${path.split("?")[0]}?hl=${l}" hreflang="${l}" lang="${l}"${l === lang ? raw(' aria-current="true"') : ""}>${name}</a>`)}
  </nav>
  ${lang !== "de" ? html`<p class="foot-note">${t("Automatisch übersetzt. Verbindlich ist die deutsche Fassung.")}</p>` : ""}
  <p class="foot-note">© ${new Date().getFullYear()} instantcodes. ${t("Alle Preise inklusive Mehrwertsteuer, soweit sie anfällt. Markennamen und Logos gehören ihren Inhabern.")}</p>
</footer>
<div class="toast" id="toast" role="status" aria-live="polite"></div>
</body>
</html>`;
}

export const crumbs = (t, items) => html`<nav class="crumbs" aria-label="${t("Du bist hier")}">${items.map(([name, href], i) => html`${i ? raw('<span aria-hidden="true">/</span>') : ""}${href ? html`<a href="${href}">${name}</a>` : html`<span aria-current="page">${name}</span>`}`)}</nav>`;

export const breadcrumbLd = items => ({
  "@context": "https://schema.org", "@type": "BreadcrumbList",
  itemListElement: items.map(([name, href], i) => ({ "@type": "ListItem", position: i + 1, name, item: PUBLIC_BASE + (href || "") })),
});
