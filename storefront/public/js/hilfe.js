// Hilfe: Fragen beim Tippen filtern (ohne Skript filtert der Server über ?q=). Rechtstexte: Drucken, Sprung im
// Inhaltsverzeichnis mit Fokus auf die Überschrift, Knopf „Cookie-Einstellungen“.
import { t } from "./shop.js";

// Gleiche Faltung wie auf dem Server (src/views/help.js): klein, ohne Akzente, Leerraum zusammengefasst
const fold = s => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim();
const count = n => n === 1 ? t("1 Frage") : n ? t("{0} Fragen", n) : t("Keine Treffer");

const form = document.querySelector("[data-hp-search]");
if (form) {
  const input = form.querySelector("input[name=q]"), clear = form.querySelector("[data-hp-clear]"), out = form.querySelector("[data-hp-n]");
  const items = [...document.querySelectorAll("[data-hp-q]")], groups = [...document.querySelectorAll("[data-hp-group]")];
  const none = document.querySelector("[data-hp-none]"), topics = document.querySelector("[data-hp-topics]");
  let timer = 0, last = null;
  const run = () => {
    const v = fold(input.value);
    if (v === last) return;
    last = v;
    let n = 0, first = null;
    for (const d of items) {
      const hit = !v || d.dataset.hpQ.includes(v);
      d.hidden = !hit;
      if (hit) { n++; first ||= d; }
      if (!v) d.open = false;
    }
    // Beim Suchen die beste (erste) Antwort gleich aufklappen, wie im bisherigen Shop
    if (v && first) { items.forEach(d => { if (d !== first) d.open = false; }); first.open = true; }
    groups.forEach(g => { g.hidden = !g.querySelector("[data-hp-q]:not([hidden])"); });
    if (none) none.hidden = n > 0;
    if (topics) topics.hidden = !!v;
    if (clear) clear.hidden = !input.value;
    // Zähler erst kurz nach dem Tippen ansagen, damit Screenreader nicht jede Taste vorlesen
    clearTimeout(timer);
    timer = setTimeout(() => { out.textContent = count(n); }, 350);
    const u = new URL(location.href);
    if (v) u.searchParams.set("q", input.value.trim()); else u.searchParams.delete("q");
    history.replaceState(history.state, "", u.pathname + u.search + u.hash);
  };
  input.addEventListener("input", run);
  form.addEventListener("submit", e => { e.preventDefault(); run(); input.blur(); });
  clear?.addEventListener("click", e => { e.preventDefault(); input.value = ""; run(); input.focus(); });
  document.querySelector("[data-hp-reset]")?.addEventListener("click", e => { e.preventDefault(); input.value = ""; run(); input.focus(); });
  last = fold(input.value);
}

// Rechtstexte drucken: der Knopf erscheint nur mit Skript
const print = document.querySelector("[data-lgl-print]");
if (print) { print.hidden = false; print.addEventListener("click", () => window.print()); }

// Inhaltsverzeichnis: auf dem Handy zugeklappt (spart einen Bildschirm), ab 900 px offen als Spalte daneben
const tocBox = document.querySelector("[data-lgl-toc]");
if (tocBox && matchMedia("(min-width: 900px)").matches) tocBox.open = true;

// Sprung im Inhaltsverzeichnis: Fokus auf die Überschrift, damit Tastatur und Screenreader dort weitermachen
document.querySelector(".lgl-toc")?.addEventListener("click", e => {
  const a = e.target.closest("a[href^='#']"), h = a && document.getElementById(a.hash.slice(1));
  if (!h) return;
  e.preventDefault();
  history.replaceState(history.state, "", a.hash);
  h.focus({ preventScroll: true });
  h.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
});

// „Cookie-Einstellungen“ in der Datenschutzerklärung: öffnet die Einwilligungs-Auswahl (die bietet das Statistik-Paket an)
document.querySelectorAll("[data-consent-open]").forEach(b => b.addEventListener("click", () => dispatchEvent(new CustomEvent("ic:consent-open"))));
