// Vertragsseite eines Abos: Codes kopieren; solange die Zahlung bestätigt oder eine Lieferung geprüft wird,
// holt die Seite ihren Inhalt von selbst neu. Der Schlüssel aus der Adresse wird auf diesem Gerät gemerkt.
import { t } from "./shop.js";
import { cart, toast } from "./cart.js";
import { copyText } from "./ui.js";

const id = (location.pathname.match(/^\/abo\/(AB-[A-Za-z0-9]+)$/) || [])[1];
const qs = new URLSearchParams(location.search);
const key = qs.get("k") || ((cart.state().aboKeys || {})[id] || "");
if (id && qs.get("k")) cart.patch({ aboKeys: { ...(cart.state().aboKeys || {}), [id]: qs.get("k") } });

document.addEventListener("click", async e => {
  const b = e.target.closest("[data-copy]");
  if (!b) return;
  if (await copyText(b.dataset.copy)) return toast(t("Code kopiert"));
  const val = b.closest(".code")?.querySelector(".code-val"), sel = getSelection();
  if (val && sel) { const r = document.createRange(); r.selectNodeContents(val); sel.removeAllRanges(); sel.addRange(r); }
  toast(val ? t("Kopieren hat nicht geklappt. Der Code ist markiert: lange drücken und „Kopieren“ wählen.") : t("Kopieren hat nicht geklappt. Bitte markier den Code und kopier ihn von Hand."));
});

let tries = 0, timer = 0;
async function refresh() {
  const box = document.querySelector("[data-vertrag]");
  if (!box || document.hidden) return plan();
  try {
    const r = await fetch(`/abo/${id}?teil=1${key ? "&k=" + encodeURIComponent(key) : ""}${qs.get("neu") === "1" ? "&neu=1" : ""}`, { headers: { accept: "text/html" }, credentials: "same-origin" });
    if (r.ok) {
      const tpl = document.createElement("template");
      tpl.innerHTML = await r.text(); // vom eigenen Server gerendertes HTML
      const next = tpl.content.querySelector("[data-vertrag]");
      if (next && next.dataset.sig !== box.dataset.sig) {
        const open = [...box.querySelectorAll(".ab-month")].map(d => d.open);
        next.querySelectorAll(".ab-month").forEach((d, i) => { if (open[i] != null) d.open = open[i]; });
        box.replaceWith(next);
      } else if (next) box.dataset.wait = next.dataset.wait;
    }
  } catch {}
  plan();
}
function plan() {
  clearTimeout(timer);
  const box = document.querySelector("[data-vertrag]"), wait = box ? +box.dataset.wait || 0 : 0;
  if (wait && tries++ < 200) timer = setTimeout(refresh, wait);
}
if (id) {
  // Ohne Schlüssel in der Adresse, aber mit gemerktem Schlüssel: einmal mit Schlüssel laden (z. B. Link aus dem Konto).
  if (!document.querySelector("[data-vertrag]") && key && !qs.get("k")) location.replace(`/abo/${id}?k=${encodeURIComponent(key)}`);
  else plan();
  document.addEventListener("visibilitychange", () => { if (!document.hidden) { tries = 0; refresh(); } });
}
