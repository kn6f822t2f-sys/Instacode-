// Abo abschließen: E-Mail-Adresse mit einem Code bestätigen, Zustimmung prüfen, dann weiter zur Zahlungsseite von Stripe.
import { api, t, ev } from "./shop.js";
import { cart, toast } from "./cart.js";
import { busy, fieldError, onSubmit } from "./ui.js";

const box = document.querySelector("[data-abo]");
if (box) {
  let D = {};
  try { D = JSON.parse(box.dataset.abo); } catch {}
  if (new URLSearchParams(location.search).get("abgebrochen")) setTimeout(() => toast(t("Abschluss abgebrochen. Es wurde nichts abgebucht.")), 350);

  // ---- E-Mail bestätigen (nur wenn der Shop noch keine bestätigte Adresse kennt) ----
  const mailForm = box.querySelector("[data-mail]"), codeForm = box.querySelector("[data-code]");
  let address = "";
  if (mailForm && codeForm) {
    const mail = mailForm.elements.email, code = codeForm.elements.code;
    mailForm.addEventListener("submit", async e => {
      e.preventDefault();
      const btn = mailForm.querySelector("[type=submit]"), m = mail.value.trim().toLowerCase();
      if (btn.classList.contains("is-busy")) return;
      if (!/^\S+@\S+\.\S+$/.test(m)) return fieldError(mail, t("Bitte gib eine gültige E-Mail-Adresse ein."));
      fieldError(mail, "");
      busy(btn, true);
      try {
        await api("/checkout/email/send", { method: "POST", body: { email: m } });
        address = m;
        codeForm.querySelector("[data-sent]").textContent = t("Wir haben einen Code an {0} geschickt. Er gilt 15 Minuten.", m);
        mailForm.hidden = true; codeForm.hidden = false; code.value = ""; code.focus();
      } catch (x) { fieldError(mail, x.message); }
      finally { busy(btn, false); }
    });
    code.addEventListener("input", () => { code.value = code.value.replace(/\D/g, "").slice(0, 6); });
    codeForm.addEventListener("submit", async e => {
      e.preventDefault();
      const btn = codeForm.querySelector("[type=submit]"), c = code.value.replace(/\D/g, "");
      if (btn.classList.contains("is-busy")) return;
      if (c.length !== 6) return fieldError(code, t("Bitte gib den 6-stelligen Code ein."));
      fieldError(code, "");
      busy(btn, true);
      try {
        await api("/checkout/email/verify", { method: "POST", body: { email: address, code: c } });
        // Die Seite neu laden: Der Shop kennt die Adresse jetzt und zeigt sie als bestätigt.
        location.replace(`/abo?plan=${encodeURIComponent(D.plan)}#abschluss`); location.reload();
      } catch (x) { fieldError(code, x.message); busy(btn, false); }
    });
    codeForm.querySelector("[data-other]").addEventListener("click", () => { codeForm.hidden = true; mailForm.hidden = false; mail.focus(); });
  }

  // ---- Abschluss ----
  const go = box.querySelector("[data-go]");
  if (go) onSubmit(go, async () => {
    const fail = (text, el) => { if (el) el.focus(); throw new Error(text); };
    if (!D.email) fail(t("Bitte bestätige zuerst deine E-Mail-Adresse mit dem Code."), mailForm && !mailForm.hidden ? mailForm.elements.email : codeForm && codeForm.elements.code);
    if (!go.elements.ok.checked) fail(t("Bitte bestätige die AGB und den Beginn der Lieferung."), go.elements.ok);
    if (!D.payments) fail(t("Zahlungen sind noch nicht eingerichtet. Bitte versuch es später erneut."));
    let j;
    try { j = await api("/abo/checkout", { method: "POST", body: { plan: D.plan, consent: true } }); }
    catch (x) { throw new Error(x.status === 409 ? x.message + " " + t("Du findest es im Konto unter Abos.") : x.message); }
    if (!j || !/^https:\/\//.test(j.url || "")) throw new Error(t("Das hat gerade nicht geklappt. Bitte versuch es noch einmal."));
    // Schlüssel zum Vertrag auf diesem Gerät merken, damit die Vertragsseite auch ohne Anmeldung aufgeht.
    if (j.id && j.key) cart.patch({ aboKeys: { ...(cart.state().aboKeys || {}), [j.id]: j.key } });
    ev("begin_checkout", { abo: D.plan });
    location.href = j.url;
    await new Promise(() => {}); // Knopf bleibt gesperrt, bis die Zahlungsseite da ist
  });
}
