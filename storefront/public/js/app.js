// Läuft auf jeder Seite: Warenkorb-Zähler, Meldungen, Menü, Newsletter in der Fußzeile, gemerkte Sprache.
// Die Seiten funktionieren auch ohne dieses Skript; Menü und Newsletter laden ihr Skript erst, wenn sie gebraucht werden.
import { cart } from "./cart.js";
import { boot, t } from "./shop.js";

const badge = () => document.querySelectorAll("[data-cart-count]").forEach(el => {
  const n = cart.count();
  el.textContent = n || "";
  el.hidden = !n;
});
badge();
addEventListener("cart:change", badge);
addEventListener("storage", badge);
addEventListener("pageshow", badge);

// Warenkorb merken, nur für Angemeldete (für die Erinnerung per E-Mail, die nur bestätigte Newsletter-Abonnenten
// bekommen). Wie bisher: höchstens 10 Artikel ohne Handy-Aufladungen, nur wenn sich etwas geändert hat.
let memT = 0;
const remember = () => {
  const s = cart.state();
  if (!s.user && !s.acct) return;
  clearTimeout(memT);
  memT = setTimeout(() => {
    const items = cart.items().filter(i => !i.phone).slice(0, 10).map(i => ({ id: i.id, a: i.a })), k = JSON.stringify(items);
    try { if (sessionStorage.getItem("ic_cartmem") === k) return; sessionStorage.setItem("ic_cartmem", k); } catch {}
    fetch("/api/cart/remember", { method: "POST", headers: { "Content-Type": "application/json", "X-IC": "1" }, body: JSON.stringify({ items }), credentials: "same-origin", keepalive: true }).catch(() => {});
  }, 4000);
};
addEventListener("cart:change", remember);
remember();

// Sprache: Der bisherige Shop merkte die Wahl im lokalen Speicher („hl“), diese Website im Cookie „hl“.
// Wer früher gewählt hat, bekommt seine Sprache weiter (einmal neu laden); eine neue Wahl gilt für beide.
const LANGS = ["de", "en", "tr", "ar", "ru", "pl", "fr", "es", "it"];
try {
  const q = new URLSearchParams(location.search).get("hl"), saved = localStorage.getItem("hl");
  if (LANGS.includes(q)) localStorage.setItem("hl", q);
  else if (LANGS.includes(saved) && !/(?:^|;\s*)hl=/.test(document.cookie)) {
    document.cookie = `hl=${saved}; max-age=31536000; path=/; samesite=lax${location.protocol === "https:" ? "; secure" : ""}`;
    if (saved !== boot.lang && /(?:^|;\s*)hl=/.test(document.cookie) && !sessionStorage.getItem("ic_hl")) {
      sessionStorage.setItem("ic_hl", "1");
      window.icReload = true;           // track.js zählt diesen Aufruf dann nicht doppelt
      location.reload();
    }
  }
} catch {}

// Menü: ohne Skript ein Link zu /kategorien, mit Skript ein Blatt von unten.
const menu = () => import("./menu.js");
document.querySelectorAll('[data-open="menu"]').forEach(a => {
  a.setAttribute("aria-haspopup", "dialog");
  a.addEventListener("pointerdown", menu, { once: true, passive: true });   // schon beim Antippen laden
  a.addEventListener("click", e => {
    if (e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    menu().then(m => m.open(a)).catch(() => { location.href = a.href; });
  });
});

// Newsletter in der Fußzeile: braucht das Skript (die Anmeldung läuft über die Schnittstelle), darum erst damit sichtbar.
document.querySelectorAll("form[data-nl]").forEach(f => {
  f.hidden = false;
  f.addEventListener("submit", e => {
    e.preventDefault();
    import("./newsletter.js").then(m => m.submit(f)).catch(() => {
      const out = f.querySelector("[data-nl-msg]");
      if (out) { out.textContent = t("Verbindung fehlgeschlagen. Bitte versuch es erneut."); out.className = "st-nl-msg is-bad"; }
    });
  });
});
