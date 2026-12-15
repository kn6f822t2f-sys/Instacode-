// Geschenk-Finder: Angaben an den Shop-Server schicken, Vorschläge als Karten zeigen, mit einem Tipp in den Warenkorb.
import { cart, toast } from "./cart.js";
import { api, t, ev } from "./shop.js";
import { busy } from "./ui.js";

const form = document.querySelector("[data-finder]"), out = document.querySelector("[data-out]");
if (form && out) {
  const err = form.querySelector("[data-error]"), likes = [...form.querySelectorAll('input[name="likes"]')];
  // Höchstens drei Vorlieben; „Weiß ich nicht“ steht für sich allein.
  form.addEventListener("change", e => {
    const el = e.target;
    if (el.name !== "likes" || !el.checked) return;
    if (el.value === "offen") likes.forEach(x => { if (x !== el) x.checked = false; });
    else {
      likes.find(x => x.value === "offen").checked = false;
      if (likes.filter(x => x.checked).length > 3) { el.checked = false; toast(t("Höchstens drei Vorlieben.")); }
    }
  });

  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  async function show(r) {
    const picks = (Array.isArray(r.picks) ? r.picks : []).filter(p => p && /^[\w-]+$/.test(p.id || "") && +p.a > 0).slice(0, 6);
    let cards = "";
    if (picks.length) {
      const res = await fetch("/_/finder/karten?i=" + picks.map(p => p.id + ":" + +p.a).join(","));
      cards = res.ok ? await res.text() : "";
    }
    const list = el("ul", "gf-list");
    list.innerHTML = cards; // vom eigenen Server gerenderte Karten; die Gründe kommen unten als Text hinein
    const items = [...list.children];
    for (const li of items) {
      const p = picks.find(x => x.id === li.dataset.id && +x.a === +li.dataset.a);
      li.querySelector("[data-why]").textContent = (p && p.why) || "";
      li.querySelector("[data-pick]").addEventListener("click", () => {
        cart.add({ id: li.dataset.id, a: +li.dataset.a, q: 1 });
        ev("add_to_cart", { id: li.dataset.id, a: +li.dataset.a, q: 1 });
        toast(t("{0} liegt im Warenkorb", li.dataset.name), ["/warenkorb", t("Ansehen")]);
      });
    }
    const head = el("h2", "sec-title", items.length === 1 ? t("Dieser Gutschein passt") : t("Diese {0} Gutscheine passen", items.length));
    head.tabIndex = -1;
    out.replaceChildren();
    if (!items.length) out.append(el("p", "msg", picks.length ? t("Die passenden Gutscheine sind gerade ausverkauft. Probier ein anderes Budget oder eine andere Vorliebe.") : r.text || t("Das hat gerade nicht geklappt. Bitte versuch es noch einmal.")));
    else {
      out.append(head);
      if (r.head) out.append(el("p", "gf-sum", r.head));
      out.append(list);
      if (r.text) out.append(el("p", "gf-tip", r.text));
      if (r.mode === "ai" || r.mode === "test") out.append(el("p", "hint gf-ki", t("Diese Antwort hat eine KI aus den Angaben des Shops formuliert. Sie kann sich irren.")));
    }
    out.hidden = false;
    (items.length ? head : out).scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    if (items.length) head.focus({ preventScroll: true });
  }

  form.addEventListener("submit", async e => {
    e.preventDefault();
    const btn = form.querySelector("[type=submit]");
    if (btn.classList.contains("is-busy")) return;
    err.textContent = "";
    const d = new FormData(form), chosen = d.getAll("likes");
    busy(btn, true);
    try { await show(await api("/ai/geschenk", { method: "POST", body: { who: d.get("who") || "freund", likes: chosen.length ? chosen : ["offen"], budget: +d.get("budget") || 25 } })); }
    catch (x) { err.textContent = x.message || t("Das hat gerade nicht geklappt. Bitte versuch es noch einmal."); err.focus(); }
    finally { busy(btn, false); }
  });
}
