// Läuft auf jeder Seite: Warenkorb-Zähler, Meldungen. Die Seiten funktionieren auch ohne dieses Skript.
import { cart } from "./cart.js";

const badge = () => document.querySelectorAll("[data-cart-count]").forEach(el => {
  const n = cart.count();
  el.textContent = n || "";
  el.hidden = !n;
});
badge();
addEventListener("cart:change", badge);
addEventListener("storage", badge);
addEventListener("pageshow", badge);
