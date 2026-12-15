// Produktseite: Betrag und Anzahl wählen, Bon neu rechnen, in den Warenkorb legen.
import { cart, toast } from "./cart.js";
import { boot, money, feeCents, t, ev } from "./shop.js";

const root = document.querySelector("[data-product]"), form = document.querySelector("[data-buy]");
if (root && form) {
  const P = JSON.parse(root.dataset.product);
  const qty = form.querySelector("[data-qty]");
  const amount = () => { const r = form.querySelector('input[name="a"]:checked') || form.querySelector('input[name="a"][type=hidden]'); return r ? r.value : null; };
  const count = () => Math.min(10, Math.max(1, parseInt(qty.value, 10) || 1));
  const set = (key, text) => document.querySelectorAll(`[data-bon="${key}"]`).forEach(el => { el.textContent = text; });

  function render() {
    const a = amount();
    if (a == null) return;
    const q = count(), items = P.px[a] * q, fee = feeCents(items);
    set("line", `${q} × ${P.name}${P.card ? " " + P.labels[a] : ""}`);
    set("items", money(items / 100));
    set("fee", money(fee / 100));
    set("total", money((items + fee) / 100));
  }
  form.addEventListener("change", render);
  form.addEventListener("input", render);
  form.querySelectorAll("[data-step]").forEach(b => b.addEventListener("click", () => { qty.value = Math.min(10, Math.max(1, count() + +b.dataset.step)); render(); }));
  qty.addEventListener("blur", () => { qty.value = count(); });

  const put = () => { const a = amount(); if (a == null) return false; cart.add({ id: P.id, a: +a, q: count() }); ev("add_to_cart", { id: P.id, a: +a, q: count() }); return true; };
  form.addEventListener("submit", e => {
    e.preventDefault();
    if (!put()) return;
    if (e.submitter && e.submitter.hasAttribute("data-buy-now")) location.href = "/kasse";
    else toast(t("{0} liegt im Warenkorb", P.name), ["/warenkorb", t("Ansehen")]);
  });

  // Kaufleiste zeigen, wenn die Kaufknöpfe nicht im Bild sind.
  const bar = document.querySelector("[data-buybar]"), actions = form.querySelector(".buy-actions");
  if (bar && actions && "IntersectionObserver" in window) {
    new IntersectionObserver(([e]) => { bar.hidden = e.isIntersecting; document.body.classList.toggle("has-buybar", !e.isIntersecting); }).observe(actions);
    bar.querySelector("[data-buybar-go]").addEventListener("click", () => { if (put()) location.href = "/kasse"; });
  }
  render();
}
