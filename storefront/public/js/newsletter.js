// Newsletter in der Fußzeile mit Double-Opt-in: POST /api/newsletter schickt eine Bestätigungsmail, eingetragen ist man
// erst nach dem Klick auf den Link darin. Der Server antwortet immer gleich (niemand kann testen, wer schon eingetragen ist).
import { api, t } from "./shop.js";
import { busy } from "./ui.js";

export async function submit(form) {
  const input = form.querySelector("input[type=email]"), out = form.querySelector("[data-nl-msg]"), btn = form.querySelector("[type=submit]");
  if (!input || !out || (btn && btn.classList.contains("is-busy"))) return;
  const say = (text, ok) => { out.textContent = text; out.className = "st-nl-msg " + (ok ? "is-ok" : "is-bad"); };
  const mail = input.value.trim();
  if (!/^\S+@\S+\.\S+$/.test(mail)) {
    say(t("Bitte gib eine gültige E-Mail-Adresse ein."), false);
    input.setAttribute("aria-invalid", "true");
    input.focus();
    return;
  }
  input.removeAttribute("aria-invalid");
  out.textContent = "";
  busy(btn, true);
  try {
    const j = await api("/newsletter", { method: "POST", body: { email: mail, source: "fusszeile" } });
    say(j.msg ? t(j.msg) : t("Fast geschafft! Wir haben dir eine E-Mail geschickt. Bitte bestätige darin deine Anmeldung – erst dann bist du eingetragen."), true);
    input.value = "";
  } catch (x) {
    say(x.message, false);
  } finally {
    busy(btn, false);
  }
}

// Fehlerhinweis verschwindet, sobald korrigiert wird.
document.addEventListener("input", e => {
  const f = e.target.closest && e.target.closest("form[data-nl]");
  if (f && e.target.getAttribute("aria-invalid")) { e.target.removeAttribute("aria-invalid"); const out = f.querySelector("[data-nl-msg]"); if (out && out.classList.contains("is-bad")) out.textContent = ""; }
});
