// Warenkorb im Browser. Format und Speicherort sind dieselben wie bisher (localStorage „instacode_v1“),
// damit vorhandene Warenkörbe erhalten bleiben: cart = [{k, id, a (Betrag), q (Anzahl), phone?, gift?}].
const KEY = "instacode_v1";

const read = () => { try { const v = JSON.parse(localStorage.getItem(KEY)); return v && typeof v === "object" && !Array.isArray(v) ? v : {}; } catch { return {}; } };
const rows = s => (Array.isArray(s.cart) ? s.cart.filter(i => i && typeof i === "object") : []);
const write = s => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch {} dispatchEvent(new Event("cart:change")); };

export const cart = {
  state: read,
  // Nur echte Zeilen: Ein beschädigter Speicher (null, Zahlen) darf keine Seite zum Absturz bringen.
  items: () => rows(read()),
  count() { return this.items().reduce((n, i) => n + (+i.q || 0), 0); },
  add(item) {
    const s = read(), list = rows(s);
    const same = !item.gift && list.find(x => x.id === item.id && x.a === item.a && (x.phone || "") === (item.phone || "") && !x.gift);
    if (same) same.q = Math.min(10, (+same.q || 0) + (+item.q || 1));
    else list.push({ k: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), q: 1, ...item });
    s.cart = list; write(s);
  },
  setQty(k, q) {
    const s = read(), list = rows(s);
    const it = list.find(x => x.k === k);
    if (!it) return;
    if (q <= 0) s.cart = list.filter(x => x.k !== k); else it.q = Math.min(10, q);
    write(s);
  },
  remove(k) { this.setQty(k, 0); },
  clear() { const s = read(); s.cart = []; write(s); },
  patch(obj) { write({ ...read(), ...obj }); },
  // Ganze Liste ersetzen (Aufräumen: Artikel, die es nicht mehr gibt).
  replace(list) { const s = read(); s.cart = list; write(s); },
};

// Gutschein-Link wie bisher: /marke/…?code=CODE trägt den Code selbst ein. Nur auf Seiten des Sortiments und der Kasse,
// damit Seiten mit eigenem ?code= (Anmeldung) unberührt bleiben. Das Skript dafür lädt nur, wenn ein Code in der Adresse steht.
if (/[?&]code=/.test(location.search) && /^\/($|marke\/|kategorie|marken|neu|suche|aufladen|warenkorb|kasse)/.test(location.pathname)) import("./pay-code.js").then(m => m.codeFromLink()).catch(() => {});

export const toast = (text, link) => {
  const el = document.getElementById("toast");
  if (!el) return;
  el.replaceChildren(document.createTextNode(text));
  if (link) { const a = document.createElement("a"); a.href = link[0]; a.textContent = link[1]; a.className = "link"; el.append(a); }
  el.classList.add("is-on");
  clearTimeout(toast.t);
  toast.t = setTimeout(() => el.classList.remove("is-on"), 3200);
};
