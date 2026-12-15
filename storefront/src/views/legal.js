// Rechtstexte: AGB, Widerrufsbelehrung, Datenschutz, Preise, Impressum. Schmale Lesespalte, Umschalter zwischen den
// fünf Texten, Inhaltsverzeichnis, druckfreundlich. Der Wortlaut steht in legal/docs.js (wörtlich vom Inhaber).
// AGB, Widerruf und Datenschutz bleiben in jeder Sprache deutsch, wie im bisherigen Shop, mit einem Hinweis oben.

import { html, raw } from "../html.js";
import { page, crumbs, breadcrumbLd } from "./layout.js";
import { icon } from "./icons.js";
import { DOCS, LEGAL_STAND, imprint, withToc } from "./legal/docs.js";

// Reihenfolge und Kurznamen des Umschalters wie bisher
const SWITCH = [["agb", "AGB"], ["widerruf", "Widerruf"], ["datenschutz", "Datenschutz"], ["preise", "Preise"], ["impressum", "Impressum"]];

// Seitentitel und Beschreibung wie beim bisherigen Shop
const META = {
  agb: ["AGB", "Allgemeine Geschäftsbedingungen von instantcodes: Vertragsschluss, Preise, Bezahlung, Lieferung digitaler Codes per E-Mail und Widerruf."],
  widerruf: ["Widerrufsbelehrung", "Widerrufsbelehrung für digitale Inhalte bei instantcodes."],
  datenschutz: ["Datenschutz", "Datenschutzerklärung von instantcodes: welche Daten wir bei Bestellung, Bezahlung und im Konto verarbeiten, wozu und welche Rechte du hast."],
  preise: ["Preise und Gebühren", "Was Guthaben, Gutscheine und Spiele-Keys bei instantcodes kosten: Nennwert, Key-Preise, Servicegebühr pro Bestellung, keine Aufschläge je Zahlungsart."],
  impressum: ["Impressum", "Impressum von instantcodes: Anbieter, Anschrift und E-Mail."],
};

// Hinweis für Rechtstexte, die nur deutsch gelten. Die Sätze in anderen Sprachen sind die Übersetzungen des Inhabers
// aus dem bisherigen Shop; sie gelten, solange das Wörterbuch keine eigene Übersetzung hat.
const GERMAN_ONLY = "Dieser Rechtstext ist nur auf Deutsch verbindlich und wird deshalb nicht übersetzt.";
const GERMAN_ONLY_SHOP = {
  en: "This legal text is only binding in German, so it is not translated.",
  tr: "Bu yasal metin yalnızca Almanca olarak bağlayıcıdır, bu yüzden çevrilmemiştir.",
  ar: "هذا النص القانوني ملزم باللغة الألمانية فقط، لذلك لم تتم ترجمته.",
  ru: "Этот юридический текст имеет силу только на немецком языке, поэтому он не переведён.",
  pl: "Ten tekst prawny jest wiążący tylko w języku niemieckim, dlatego nie jest tłumaczony.",
  fr: "Ce texte juridique ne fait foi qu’en allemand ; il n’est donc pas traduit.",
  es: "Este texto legal solo es vinculante en alemán, por eso no se traduce.",
  it: "Questo testo legale è vincolante solo in tedesco, perciò non viene tradotto.",
};
const germanOnlyNote = t => { const s = t(GERMAN_ONLY); return s === GERMAN_ONLY ? GERMAN_ONLY_SHOP[t.lang] || s : s; };

// „Dezember 2026“ in der Sprache der Seite (der Stand selbst steht in docs.js)
const MONTHS = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];
const standIn = (locale, de) => {
  const [m, y] = de.split(" "), i = MONTHS.indexOf(m);
  return i < 0 ? de : new Intl.DateTimeFormat(locale, { month: "long", year: "numeric" }).format(new Date(Date.UTC(+y, i, 15)));
};

// Für deutsch bleibende Texte: nur Platzhalter füllen, nichts übersetzen
const keep = (s, ...a) => s.replace(/\{(\d+)\}/g, (m, i) => a[i] ?? m);

const docSwitch = (t, id) => html`<nav class="lgl-docs" aria-label="${t("Rechtstexte")}">
  <div class="chips">${SWITCH.map(([k, name]) => html`<a class="chip" href="/${k}"${k === id ? raw(' aria-current="page"') : ""}>${t(name)}</a>`)}</div>
</nav>`;

function view(id) {
  return async function legalView(ctx) {
    const { t, cat } = ctx, cfg = cat.config, de = t.lang === "de";
    const [name, description] = META[id];
    const trail = [[t("Start"), "/"], [t(name), "/" + id]];
    let head, article, toc = [];
    if (id === "impressum") {
      head = html`<h1 class="page-title">${t("Impressum")}</h1>`;
      article = imprint(cfg, t);
    } else {
      const d = DOCS[id], keepGerman = d.german && !de;
      const tr = d.german ? keep : t;
      // Deutsch bleibende Texte: Titel und Stand ebenfalls deutsch, wie im bisherigen Shop
      ({ html: article, toc } = withToc(id, d.body(cfg, tr)));
      head = html`<h1 class="page-title">${tr(d.title)}</h1>
<p class="lgl-stand">${tr("Stand: {0}", keepGerman || de ? LEGAL_STAND : standIn(t.locale, LEGAL_STAND))}</p>`;
      if (keepGerman) head = html`<p class="note lgl-note">${icon("globe")}<span>${germanOnlyNote(t)}</span></p>${raw('<div lang="de" dir="ltr">')}${head}${raw("</div>")}`;
    }
    const german = id !== "preise" && id !== "impressum" && !de;
    const body = html`
${crumbs(t, [[t("Start"), "/"], [t(name)]])}
<div class="page page-wide lgl lgl-${id}">
  <header class="lgl-head">
    ${head}
    ${docSwitch(t, id)}
  </header>
  <div class="lgl-grid">
    ${toc.length > 1 ? html`<nav class="lgl-toc" aria-label="${german ? "Inhalt" : t("Inhalt")}"${german ? raw(' lang="de" dir="ltr"') : ""}>
      <details data-lgl-toc>
        <summary class="lgl-toc-h"><span>${german ? "Inhalt" : t("Inhalt")}</span>${icon("down")}</summary>
        <ol>${toc.map(([a, text]) => html`<li><a href="#${a}">${raw(text.replace(/^\s*\d+\.\s*/, ""))}</a></li>`)}</ol>
      </details>
    </nav>` : ""}
    <article class="prose lgl-doc"${german ? raw(' lang="de" dir="ltr"') : ""}>${article}</article>
  </div>
  <p class="lgl-print"><button class="btn btn-s" type="button" data-lgl-print hidden>${t("Drucken")}</button></p>
</div>`;
    return page(ctx, {
      path: "/" + id, title: t(name) + " | instantcodes", description: t(description), body, cls: "p-legal", modules: ["hilfe.js"],
      jsonld: [breadcrumbLd(trail)],
    });
  };
}

export const agb = view("agb");
export const widerruf = view("widerruf");
export const datenschutz = view("datenschutz");
export const preise = view("preise");
export const impressum = view("impressum");
