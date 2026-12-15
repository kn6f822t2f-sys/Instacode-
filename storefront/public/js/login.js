// Anmelden: E-Mail → Code aus der E-Mail → angemeldet. Dazu Passkey (wenn der Browser es kann), Passwort als zweiter Weg
// und „Passwort vergessen?“. Neues Passwort auf /passwort. Alles läuft über die Schnittstelle des Shop-Servers.
import { api, t, ev } from "./shop.js";
import { cart } from "./cart.js";
import { busy } from "./ui.js";
import { pkCan, pkLabel, pkLogin, pkMsg } from "./passkey.js";

const MAIL = /^\S+@\S+\.\S+$/, WAIT = 30; // neuer Code frühestens nach 30 Sekunden (wie im Shop)
const VALID = 15 * 60e3; // so lange gilt ein Code (Shop-Server)
// Meldungen des Shop-Servers sind deutsch; gibt es eine Übersetzung, nimmt t() sie.
const msgOf = x => t((x && x.message) || "Das hat nicht geklappt. Bitte versuch es noch einmal.");
const $ = (sel, el = document) => el.querySelector(sel);
// Fehler unter dem Feld zeigen. Wie fieldError() aus ui.js, aber aria-describedby darf mehrere Kennungen haben (Hinweis und Fehler).
function fieldError(input, text) {
  const box = (input.getAttribute("aria-describedby") || "").split(/\s+/).map(id => document.getElementById(id)).find(el => el && el.classList.contains("err"));
  if (text) input.setAttribute("aria-invalid", "true"); else input.removeAttribute("aria-invalid");
  if (box) box.textContent = text || "";
  if (text) input.focus();
}

const root = $("[data-login]");
if (root) {
  const C = JSON.parse(root.dataset.login);
  const mailF = $('[data-step="mail"]', root), codeF = $('[data-step="code"]', root);
  const mail = $("#acMail", mailF), pw = $("#acPw", mailF), name = $("#acName", mailF), code = $("#acCode", codeF);
  const goBtn = $("[data-mail-go]", mailF), resend = $("[data-resend]", codeF), mailMsg = $("[data-mail-msg]", mailF);
  let email = "", sentAt = 0, via = "code", pwMode = false, timer = 0;

  // Angemeldet: Merker wie im Shop (dieses Gerät kennt ein Konto), Ereignis, weiter zum Ziel.
  function done(u, method) {
    cart.patch({ pendingEmail: null, pendingAt: null, pendingVia: null, acct: 1 });
    ev(C.mode === "reg" ? "sign_up" : "login", { method });
    location.assign(u && u.needsEmail ? "/konto/email?r=" + encodeURIComponent(C.next) : C.next);
  }

  // Knopf „Code erneut senden“ zählt die Wartezeit sichtbar herunter.
  function tick() {
    clearTimeout(timer);
    const w = WAIT - Math.floor((Date.now() - sentAt) / 1000);
    if (w > 0) { resend.disabled = true; resend.textContent = t("Neuer Code in {0} s", w); timer = setTimeout(tick, 1000); }
    else { resend.disabled = false; resend.textContent = t("Code erneut senden"); }
  }
  // Im Code-Schritt nur das Code-Feld: Passkey und Anbieter treten zurück.
  const side = [...root.querySelectorAll("[data-quick], .ac-prov, [data-or]")];
  const sideShow = on => side.forEach(el => { el.classList.toggle("ac-off", !on); });
  function showCode(text) {
    mailF.hidden = true; codeF.hidden = false; sideShow(false);
    $("[data-sent]", codeF).textContent = text || t("Code an {0} geschickt.", email);
    code.value = ""; fieldError(code, "");
    tick();
    code.focus();
  }
  async function send(m, again) {
    // Nach Registrierung mit Passwort (unbestätigtes Konto) nur nachschicken: /auth/code würde das Passwort verwerfen.
    await api(again && via === "verify" ? "/auth/resend" : "/auth/code", { method: "POST", body: { email: m } });
    email = m; sentAt = Date.now();
    remember();
  }
  // Offenen Code merken: Lädt das Handy die Seite nach dem Blick in die Mail-App neu, geht es im Code-Schritt weiter
  // (ein neuer Code würde den eben erhaltenen ungültig machen).
  const remember = () => cart.patch({ pendingEmail: email, pendingAt: sentAt, pendingVia: via });

  // ---- Schritt 1: E-Mail (oder E-Mail und Passwort) ----
  const st = cart.state(), pending = st.pendingEmail, at = +st.pendingAt || 0;
  if (typeof pending === "string" && MAIL.test(pending)) {
    mail.value = pending;
    // /verifizieren: Der Code ist schon unterwegs (Registrierung oder Anmeldung im bisherigen Shop).
    if (C.mode === "verify") { email = pending; via = "verify"; sentAt = Date.now() - at < VALID ? at : 0; showCode(t("Wir haben einen Code an {0} geschickt.", email)); }
    else if (at && Date.now() - at < VALID && at <= Date.now()) {
      email = pending; sentAt = at; via = st.pendingVia === "verify" ? "verify" : "code";
      showCode(t("Wir haben einen Code an {0} geschickt.", email));
    }
  }
  mailF.addEventListener("submit", async e => {
    e.preventDefault();
    if (goBtn.disabled) return;
    const m = mail.value.trim();
    fieldError(mail, ""); if (pw) fieldError(pw, ""); mailMsg.hidden = true;
    if (!MAIL.test(m)) return fieldError(mail, t("Bitte gib deine E-Mail-Adresse ein. Wir schicken dir einen Code."));
    if (pwMode && !pw.value) return fieldError(pw, t("Bitte gib dein Passwort ein."));
    busy(goBtn, true);
    try {
      if (pwMode) {
        const j = await api("/auth/login", { method: "POST", body: { email: m, password: pw.value } });
        if (!j.verify) return done(j.user, "password");
        // Konto noch nicht bestätigt: Der Server hat einen Code geschickt.
        email = m; sentAt = Date.now(); via = "verify"; remember();
        showCode(t("Bitte bestätige zuerst deine E-Mail-Adresse. Wir haben dir einen Code an {0} geschickt.", m));
      } else {
        via = "code";
        await send(m);
        showCode();
      }
    } catch (x) { fieldError(pwMode ? pw : mail, msgOf(x)); }
    busy(goBtn, false);
  });

  // Passwort als zweiter Weg (der bisherige Shop bietet ihn weiter an)
  const pwToggle = $("[data-pw-toggle]", mailF), forgot = $("[data-forgot]", mailF);
  if (pwToggle) pwToggle.addEventListener("click", () => {
    pwMode = !pwMode;
    $("[data-pw]", mailF).hidden = !pwMode; forgot.hidden = !pwMode; mailMsg.hidden = true;
    pwToggle.setAttribute("aria-expanded", String(pwMode));
    pwToggle.textContent = pwMode ? t("Lieber mit Code per E-Mail") : t("Mit Passwort anmelden");
    goBtn.textContent = pwMode ? t("Anmelden") : t("Code senden");
    fieldError(pw, "");
    (pwMode && MAIL.test(mail.value.trim()) ? pw : mail).focus();
  });
  if (forgot) forgot.addEventListener("click", async () => {
    const m = mail.value.trim();
    fieldError(mail, ""); mailMsg.hidden = true;
    if (!MAIL.test(m)) return fieldError(mail, t("Gib zuerst deine E-Mail-Adresse ein, dann schicken wir dir einen Link."));
    busy(forgot, true);
    try {
      await api("/auth/forgot", { method: "POST", body: { email: m } });
      mailMsg.textContent = t("Falls es ein Konto mit dieser Adresse gibt, ist ein Link zum Zurücksetzen unterwegs. Er gilt 30 Minuten.");
      mailMsg.hidden = false;
    } catch (x) { fieldError(mail, msgOf(x)); }
    busy(forgot, false);
  });

  // ---- Schritt 2: Code ----
  code.addEventListener("input", () => {
    // Einfügen geht immer: Leerzeichen, Bindestriche oder „Code: …“ fallen weg; bei 6 Ziffern geht es von selbst weiter.
    const d = code.value.replace(/\D/g, "").slice(0, 6);
    if (d !== code.value) code.value = d;
    if (code.getAttribute("aria-invalid")) fieldError(code, "");
    if (d.length === 6) codeF.requestSubmit();
  });
  codeF.addEventListener("submit", async e => {
    e.preventDefault();
    const btn = $("[type=submit]", codeF);
    if (btn.disabled) return;
    const c = code.value.replace(/\D/g, "");
    if (c.length !== 6) return fieldError(code, t("Bitte gib den 6-stelligen Code ein."));
    busy(btn, true);
    try {
      const j = await api("/auth/verify", { method: "POST", body: { email, code: c } });
      const n = name && name.value.trim();
      if (n && n.length >= 2) await api("/me", { method: "PATCH", body: { name: n } }).catch(() => {});
      return done(j.user, "email_code");
    } catch (x) {
      busy(btn, false);
      fieldError(code, msgOf(x));
      code.select();
    }
  });
  resend.addEventListener("click", async () => {
    if (resend.disabled || !email) return;
    sentAt = Date.now(); tick(); // sofort sperren, auch wenn der Versand etwas dauert
    try { await send(email, true); $("[data-sent]", codeF).textContent = t("Neuer Code an {0} geschickt.", email); fieldError(code, ""); code.value = ""; code.focus(); }
    catch (x) { sentAt = 0; tick(); fieldError(code, msgOf(x)); }
  });
  $("[data-other]", codeF).addEventListener("click", () => {
    clearTimeout(timer); via = "code";
    codeF.hidden = true; mailF.hidden = false; sideShow(true);
    cart.patch({ pendingEmail: null, pendingAt: null, pendingVia: null });
    mail.focus(); mail.select();
  });

  // ---- Passkey ----
  if (pkCan(C.pk)) {
    const quick = $("[data-quick]", root), btn = $("[data-pk-login]", quick), err = $("[data-pk-err]", quick);
    quick.hidden = false; $("[data-or]", root).hidden = false;
    pkLabel().then(s => { $("[data-pk-label]", btn).textContent = s; });
    btn.addEventListener("click", async () => {
      if (btn.disabled) return;
      err.textContent = "";
      busy(btn, true);
      try { return done(await pkLogin(C.pk), "passkey"); }
      catch (x) { err.textContent = pkMsg(x, false); }
      busy(btn, false);
    });
  }
}

// ---------- /passwort: neues Passwort ----------
const reset = $("[data-reset]");
if (reset) {
  const a = $("#acNp1", reset), b = $("#acNp2", reset), out = $("[data-error]", reset);
  reset.addEventListener("submit", async e => {
    e.preventDefault();
    const btn = $("[type=submit]", reset);
    if (btn.disabled) return;
    fieldError(a, ""); fieldError(b, ""); out.textContent = "";
    if (a.value.length < 8) return fieldError(a, t("Das Passwort braucht mindestens 8 Zeichen."));
    if (a.value !== b.value) return fieldError(b, t("Die Passwörter stimmen nicht überein."));
    busy(btn, true);
    try {
      await api("/auth/reset", { method: "POST", body: { token: reset.dataset.reset, password: a.value } });
      cart.patch({ user: null });
      reset.hidden = true;
      const ok = $("[data-reset-done]"); ok.hidden = false;
      $("a", ok).focus();
    } catch (x) { out.textContent = msgOf(x); out.focus(); busy(btn, false); }
  });
}
