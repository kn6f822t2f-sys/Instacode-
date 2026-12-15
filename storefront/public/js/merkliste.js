// Merkliste im Browser: dieselbe Liste wie bisher im Shop (localStorage „instacode_v1“, Feld favs, Neuestes zuerst).
// Für andere Seiten: isSaved(id), toggle(id) und heart(button, id, name) (Herz-Knopf mit aria-pressed und Meldung).
// Auf /merkliste: Karten vom eigenen Server holen, an die Lochwand hängen, einzeln entfernen.
import { cart, toast } from "./cart.js";
import { t } from "./shop.js";

const ID = /^[\w-]{1,60}$/;
export const saved = () => { const f = cart.state().favs; return Array.isArray(f) ? f.filter(x => typeof x === "string" && ID.test(x)) : []; };
export const isSaved = id => saved().includes(id);

// Merken oder entfernen (on: true/false erzwingt). Meldet „wish:change“ an alle, die mithören. Liefert den neuen Stand.
export function toggle(id, on = !isSaved(id)) {
  if (!ID.test(String(id))) return false;
  const rest = saved().filter(x => x !== id);
  cart.patch({ favs: on ? [id, ...rest] : rest });
  dispatchEvent(new CustomEvent("wish:change", { detail: { id, on } }));
  return on;
}

// Herz-Knopf verdrahten: <button type="button" aria-pressed="false">…</button>. Text oder Beschriftung pflegt der Knopf selbst.
export function heart(btn, id, name) {
  const paint = () => {
    const on = isSaved(id);
    btn.setAttribute("aria-pressed", String(on));
    btn.setAttribute("aria-label", on ? t("{0} von der Merkliste entfernen", name) : t("{0} merken", name));
  };
  paint();
  btn.addEventListener("click", () => {
    const on = toggle(id);
    toast(on ? t("Auf der Merkliste") : t("Von der Merkliste entfernt"), on ? ["/merkliste", t("Ansehen")] : null);
  });
  addEventListener("wish:change", e => { if (e.detail.id === id) paint(); });
  addEventListener("storage", paint);
}

// ---------- Seite /merkliste ----------
const box = document.querySelector("[data-wish]");
if (box) {
  const shelf = box.querySelector("[data-wish-shelf]"), wait = box.querySelector("[data-wish-wait]");
  const empty = document.querySelector("[data-wish-empty]"), lead = document.querySelector("[data-wish-lead]");
  const count = () => shelf.children.length;
  const say = n => { lead.textContent = n === 1 ? t("1 Produkt gemerkt. Die Liste liegt nur auf diesem Gerät.") : t("{0} Produkte gemerkt. Die Liste liegt nur auf diesem Gerät.", n); };
  const showEmpty = () => {
    box.hidden = true; empty.hidden = false;
    lead.textContent = t("Deine gemerkten Produkte. Die Liste liegt nur auf diesem Gerät, eine Anmeldung brauchst du nicht.");
  };

  async function render() {
    const ids = saved();
    if (!ids.length) return showEmpty();
    box.setAttribute("aria-busy", "true");
    try {
      const r = await fetch("/_/konto/merkliste?ids=" + encodeURIComponent(ids.slice(0, 100).join(",")), { headers: { accept: "text/html" } });
      if (!r.ok) throw new Error(String(r.status));
      // Karten vom eigenen Server (dort maskiert); als Knoten übernommen.
      const doc = new DOMParser().parseFromString(await r.text(), "text/html");
      const items = [...doc.body.children].filter(el => el.matches(".ac-wish-item"));
      if (!items.length) return showEmpty();
      shelf.replaceChildren(...items);
      shelf.hidden = false; wait.hidden = true; box.hidden = false; empty.hidden = true;
      say(items.length);
    } catch {
      wait.replaceChildren(document.createTextNode(t("Die Merkliste konnte gerade nicht geladen werden. Bitte lade die Seite neu.")));
    } finally {
      box.removeAttribute("aria-busy");
    }
  }

  shelf.addEventListener("click", e => {
    const rm = e.target.closest("[data-wish-rm]");
    if (!rm) return;
    e.preventDefault();
    const item = rm.closest(".ac-wish-item"), next = item.nextElementSibling || item.previousElementSibling;
    toggle(rm.dataset.wishRm, false);
    item.remove();
    toast(t("Von der Merkliste entfernt"));
    if (!count()) { showEmpty(); empty.querySelector("a").focus(); return; }
    say(count());
    // Fokus nicht verlieren: zum Entfernen-Knopf der Nachbarkarte
    next.querySelector("[data-wish-rm]").focus();
  });
  // Geändert in einem anderen Tab: neu zeichnen
  addEventListener("storage", e => { if (!e.key || e.key === "instacode_v1") render(); });
  render();
}
