// Menü als Blatt von unten: Suche mit Vorschlägen, Kategorien, Konto, Merkliste, Hilfe, Sprache.
// Kategorien und Sprachen kommen aus der Fußzeile derselben Seite (gleiche Links, schon übersetzt), damit keine Seite
// dafür zusätzliches HTML mitschleppt. Ohne Skript bleibt der Menüknopf ein Link zu /kategorien.
import { t, ev } from "./shop.js";
import { cart } from "./cart.js";
import { openSheet } from "./ui.js";

const el = (tag, props = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) if (v != null && v !== false) k === "text" ? (e.textContent = v) : k === "cls" ? (e.className = v) : e.setAttribute(k, v === true ? "" : v);
  e.append(...kids.filter(k => k != null && k !== false));
  return e;
};
// Pfeile zeigen bei Arabisch (rechts nach links) in die Leserichtung.
const svg = name => {
  const s = document.createElementNS("http://www.w3.org/2000/svg", "svg"), u = document.createElementNS("http://www.w3.org/2000/svg", "use");
  s.setAttribute("class", name === "chev" ? "i st-fwd" : "i"); s.setAttribute("aria-hidden", "true"); u.setAttribute("href", "#i-" + name); s.append(u);
  return s;
};
const row = (href, main, sub, ico) => el("li", {}, el("a", { cls: "rowlink st-menu-row", href },
  el("span", { cls: "st-menu-ic" }, svg(ico)), el("span", { cls: "rowlink-main", text: main }), sub && el("span", { cls: "rowlink-sub", text: sub }), svg("chev")));

let dlg = null;

function build() {
  const s = cart.state(), logged = !!(s.user || s.acct), favs = Array.isArray(s.favs) ? s.favs.length : 0;
  const cats = [...document.querySelectorAll("[data-st-cats] a")];
  const langs = [...document.querySelectorAll(".foot-lang a")];
  const q = el("input", { cls: "input", id: "stMenuQ", name: "q", type: "search", placeholder: t("Marke oder Spiel suchen"), autocomplete: "off", enterkeyhint: "search", "aria-describedby": "stMenuN", "aria-controls": "stMenuHits" });
  return el("dialog", { cls: "sheet st-menu", "aria-labelledby": "stMenuT" },
    el("div", { cls: "sheet-head" },
      el("h2", { cls: "sheet-title", id: "stMenuT", text: t("Menü") }),
      el("button", { cls: "top-btn", type: "button", "data-close": true, "aria-label": t("Schließen") }, svg("close"))),
    el("div", { cls: "sheet-body st-menu-body" },
      el("form", { cls: "st-menu-q", action: "/suche", method: "get", role: "search" },
        el("label", { cls: "label", for: "stMenuQ", text: t("Suchen") }),
        el("div", { cls: "st-menu-qrow" }, q, el("button", { cls: "btn btn-s", type: "submit", text: t("Suchen") })),
        el("p", { cls: "vh", id: "stMenuN", role: "status", "aria-live": "polite" }),
        el("ul", { cls: "rows st-menu-hits", id: "stMenuHits", hidden: true })),
      cats.length > 0 && el("section", { cls: "st-menu-sec", "aria-labelledby": "stMenuK" },
        el("h3", { cls: "st-menu-h", id: "stMenuK", text: t("Kategorien") }),
        el("ul", { cls: "st-menu-cats" }, ...cats.map(a => el("li", {}, el("a", { href: a.getAttribute("href"), text: a.textContent.trim() }))))),
      el("ul", { cls: "rows st-menu-rows" },
        logged ? row("/konto", t("Mein Konto"), t("Bestellungen, Codes und Einstellungen"), "user")
          : row("/login", t("Anmelden"), t("Mit Konto findest du deine Codes jederzeit wieder."), "user"),
        row("/merkliste", favs ? `${t("Merkliste")} (${favs})` : t("Merkliste"), null, "heart"),
        row("/abo", t("Abo"), null, "clock"),
        row("/hilfe", t("Hilfe und Kontakt"), null, "info")),
      langs.length > 0 && el("section", { cls: "st-menu-sec", "aria-labelledby": "stMenuL" },
        el("h3", { cls: "st-menu-h", id: "stMenuL", text: t("Sprache") }),
        el("div", { cls: "chips" }, ...langs.map(a => el("a", { cls: "chip", href: a.getAttribute("href"), hreflang: a.getAttribute("hreflang"), lang: a.getAttribute("lang"), "aria-current": a.getAttribute("aria-current"), text: a.textContent.trim() }))))));
}

// Vorschläge beim Tippen: dieselbe Trefferliste wie die Suchseite (/suche?teil=1), hier nur Name und Preis.
function hints(d) {
  const input = d.querySelector("#stMenuQ"), list = d.querySelector("#stMenuHits"), note = d.querySelector("#stMenuN");
  let ctl = null, timer = 0, said = 0;
  const clear = () => { list.replaceChildren(); list.hidden = true; note.textContent = ""; };
  input.addEventListener("input", () => {
    clearTimeout(timer);
    // Für die Suchstatistik wie in der Schnellsuche des bisherigen Shops: 1,6 s nach dem letzten Tastendruck, mit oder ohne Treffer.
    clearTimeout(said);
    said = setTimeout(() => ev("search", { q: input.value.trim(), n: list.querySelectorAll('a[href^="/marke/"],a[href^="/kategorie/"]').length }), 1600);
    const q = input.value.trim();
    if (ctl) ctl.abort();
    if (q.length < 2) return clear();
    timer = setTimeout(async () => {
      ctl = new AbortController();
      try {
        const r = await fetch("/suche?teil=1&q=" + encodeURIComponent(q), { signal: ctl.signal });
        if (!r.ok) throw new Error(r.status);
        const doc = new DOMParser().parseFromString(await r.text(), "text/html");
        const hits = [...doc.querySelectorAll("a.hang")].filter(a => /^\/(?!\/)/.test(a.getAttribute("href") || "")).slice(0, 6);
        list.replaceChildren(...hits.map(a => el("li", {}, el("a", { cls: "rowlink", href: a.getAttribute("href") },
          el("span", { cls: "rowlink-main", text: (a.querySelector(".hang-name") || a).textContent.trim() }),
          el("span", { cls: "rowlink-sub", text: (a.querySelector(".hang-price") || {}).textContent || "" }), svg("chev")))));
        const all = "/suche?q=" + encodeURIComponent(q);
        list.append(el("li", {}, el("a", { cls: "rowlink st-menu-all", href: all }, el("span", { cls: "rowlink-main", text: hits.length ? t("Alle Ergebnisse für „{0}“", q) : t("Nichts gefunden für „{0}“. Versuch einen Marken- oder Spielnamen.", q) }), svg("chev"))));
        list.hidden = false;
        note.textContent = hits.length ? t("{0} Vorschläge", hits.length) : t("Nichts gefunden für „{0}“. Versuch einen Marken- oder Spielnamen.", q);
      } catch (e) { if (e.name !== "AbortError") clear(); }
    }, 220);
  });
}

export function open() {
  if (dlg && dlg.open) return;
  if (dlg) dlg.remove();
  dlg = build();
  document.body.append(dlg);
  hints(dlg);
  openSheet(dlg);
}
