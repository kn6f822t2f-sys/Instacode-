// Kasse: E-Mail, Zahlungsart, Bestellung prüfen, „Zahlungspflichtig bestellen“. Bestellt und bezahlt wird über die
// API des Shop-Servers wie im bisherigen Shop (siehe pay-sheet.js). Hier steht, was die Seite prüft, bevor es losgeht,
// und was sie sagt, wenn etwas nicht klappt. Jede Meldung nennt den nächsten Schritt.
import { cart, toast } from "./cart.js";
import { api, ev, t } from "./shop.js";
import { EMAIL_RE, klarnaOk, normEmail, orderItems, pmFine, promoCode } from "./pay-rechnen.js";
import { fetchQuote, fieldBad, fieldClear, lastOrder, note, orderUrl, paintBon, sumsOf, syncCart } from "./pay-korb.js";
import { removeCode } from "./pay-code.js";
import { busy } from "./ui.js";
import { NET_MSG, SRV_MSG, closeSheet, payDirect, payHosted, paySheet, sheetOpen, takeLeft, xlog } from "./pay-sheet.js";

const root = document.querySelector("[data-kasse]");
if (root) {
  const $ = (sel, from = root) => from.querySelector(sel);
  const D = (() => { try { return JSON.parse($("#ckData").textContent); } catch { return {}; } })();
  const form = $("[data-form]"), notes = $("[data-notes]"), bon = $("[data-bon]"), errBox = $("[data-error]"), payBtn = $("[data-pay]");
  const mailIn = $("#ckMail"), codeIn = $("#ckEvCode"), okBox = $("#ckOk"), dialog = $("[data-sheet]");
  const first = $("#ckFirst"), last = $("#ckLast"), land = $("#ckLand");

  let lines = [], quote = null, forced = null, block = "", klarna = D.klarna, timer = 0, quoting = Promise.resolve();
  let fixed = D.email || "";          // Adresse, die feststeht: Konto oder schon bestätigt
  let verified = D.email || "";       // Adresse, die der Shop-Server als bestätigt kennt
  let needVerify = !!D.evreq;         // Bestätigung per Code nötig (Einstellung des Shops, oder der Server verlangt sie)
  let sending = false, began = false;
  const told = new Set();

  const state = name => { root.dataset.state = name; root.querySelectorAll("[data-when]").forEach(n => { n.hidden = n.dataset.when !== name; }); };

  // ---- Meldung über dem Bestellknopf ----
  function fail(text, { link, at } = {}) {
    errBox.replaceChildren(...(text ? [document.createTextNode(text)] : []));
    if (text && link) { const a = document.createElement("a"); a.className = "link"; a.href = link[0]; a.textContent = link[1]; errBox.append(" ", a); }
    if (!text) return;
    (at || errBox).scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion:reduce)").matches ? "auto" : "smooth" });
    errBox.focus({ preventScroll: true });
  }

  // ---- E-Mail ----
  const typed = () => normEmail(mailIn.value);
  const mailNow = () => fixed || (EMAIL_RE.test(typed()) ? typed() : "");
  function drawMail() {
    $("[data-mail-fixed]").hidden = !fixed;
    $("[data-mail-edit]").hidden = !!fixed;
    $("[data-mail-show]").textContent = fixed;
    $("[data-mail-change]").hidden = !!D.user;   // die Adresse des Kontos steht fest
    const ask = !fixed && needVerify && !(EMAIL_RE.test(typed()) && typed() === verified);
    $("[data-ev]").hidden = !ask;
    $("[data-bon-mail]").textContent = mailNow() || t("deine E-Mail-Adresse");
  }
  $("[data-mail-change]").addEventListener("click", () => {
    mailIn.value = fixed; fixed = "";
    drawMail();
    mailIn.focus(); mailIn.select();
  });
  mailIn.addEventListener("input", () => {
    fieldClear(mailIn);
    $("[data-ev-code]").hidden = true;   // ein gesendeter Code galt der alten Adresse
    drawMail();
  });
  mailIn.addEventListener("change", () => {
    const m = typed();
    if (!EMAIL_RE.test(m)) return;
    cart.patch({ lastEmail: m });        // wie bisher: fürs nächste Mal merken
    requote();
  });
  // Bestätigung per Code (nur wenn der Shop sie verlangt)
  async function evSend(btn) {
    const m = typed();
    if (!EMAIL_RE.test(m)) return fieldBad(mailIn, t("Bitte gib eine gültige E-Mail-Adresse ein."));
    if (btn.classList.contains("is-busy")) return;
    fieldClear(mailIn);
    busy(btn, true);
    try {
      await api("/checkout/email/send", { method: "POST", body: { email: m } });
      cart.patch({ lastEmail: m });
      $("[data-ev-code]").hidden = false;
      toast(t("Code an {0} geschickt", m));
      codeIn.value = ""; codeIn.focus();
    } catch (x) { fieldBad(mailIn, x.network ? t(NET_MSG) : t(x.message)); }
    busy(btn, false);
  }
  async function evCheck() {
    const m = typed(), code = codeIn.value.replace(/\D/g, ""), btn = $("[data-ev-ok]");
    if (code.length !== 6) return fieldBad(codeIn, t("Bitte gib den 6-stelligen Code ein."));
    if (btn.classList.contains("is-busy")) return;
    fieldClear(codeIn);
    busy(btn, true);
    try {
      const r = await api("/checkout/email/verify", { method: "POST", body: { email: m, code } });
      fixed = verified = r.email || m;
      if (r.user) D.user = true;
      $("[data-ev-code]").hidden = true; codeIn.value = "";
      toast(t("E-Mail bestätigt"));
      drawMail(); requote();
      $("[data-mail-fixed]").scrollIntoView({ block: "center" });
    } catch (x) { fieldBad(codeIn, x.network ? t(NET_MSG) : t(x.message)); }
    busy(btn, false);
  }
  $("[data-ev-send]").addEventListener("click", e => evSend(e.currentTarget));
  $("[data-ev-again]").addEventListener("click", e => evSend(e.currentTarget));
  $("[data-ev-ok]").addEventListener("click", evCheck);
  codeIn.addEventListener("input", () => {
    codeIn.value = codeIn.value.replace(/\D/g, "").slice(0, 6);
    fieldClear(codeIn);
    if (codeIn.value.length === 6) evCheck();
  });

  // ---- Angaben für die Rechnung (freiwillig, wie bisher im Zustand des Geräts gemerkt) ----
  // Leerraum zusammenziehen und auf 40 Zeichen kürzen, genau wie der bisherige Shop die Namen merkt.
  const nameOf = n => n.value.replace(/\s+/g, " ").trim().slice(0, 40);
  const who = () => ({ first: nameOf(first), last: nameOf(last), country: land.value });
  [first, last, land].forEach(n => n.addEventListener("change", () => cart.patch({ ckWho: who() })));

  // ---- Zahlungsart ----
  const pmInputs = () => [...form.querySelectorAll('input[name="pm"]')].filter(i => !i.closest("[hidden]"));
  const pmNow = () => (pmInputs().find(i => i.checked) || {}).value || "card";
  function drawPm() {
    const kl = $("[data-klarna]");
    if (kl) {
      kl.hidden = !klarnaOk({ klarna }, lines.map(l => l.x.cat));
      if (kl.hidden && kl.querySelector("input").checked) { const c = pmInputs()[0]; if (c) c.checked = true; }
    }
    if (!pmInputs().some(i => i.checked)) { const c = pmInputs()[0]; if (c) c.checked = true; }
    $("[data-fine]").textContent = t(...pmFine(D, pmNow()));
  }
  $("[data-pms]").addEventListener("change", () => { cart.patch({ pm: pmNow() }); drawPm(); });

  // ---- Summen ----
  const sums = () => sumsOf(lines, quote, forced);
  const paint = () => paintBon(bon, lines, sums(), { detail: true });
  function requote() {
    clearTimeout(timer);
    quote = null; block = "";
    quoting = new Promise(done => {
      timer = setTimeout(async () => {
        const r = await fetchQuote(lines, mailNow());
        if (!r.stale && lines.length) { quote = r.quote || null; block = r.block || ""; paint(); }
        done();
      }, 200);
    });
  }
  // Was eine Bestellung gerade ausschließt: ausverkaufte Artikel oder eine Absage des Shop-Servers zu diesem Warenkorb.
  function blocker() {
    const sold = lines.filter(l => l.x.sold);
    if (sold.length) return sold.length === 1 ? t("{0} ist gerade ausverkauft. Bitte nimm den Artikel aus dem Warenkorb.", `${sold[0].x.name} ${sold[0].x.label}`.trim()) : t("{0} Artikel sind gerade ausverkauft. Bitte nimm sie aus dem Warenkorb.", sold.length);
    return block ? t(block) : "";
  }

  // Warenkorb mit dem Sortiment abgleichen. Leer → zurück zum Warenkorb.
  async function refresh() {
    if (!cart.items().length) { location.replace("/warenkorb"); return false; }
    let r;
    try { r = await syncCart(); }
    catch {
      note(notes, "load", t("Die Kasse lädt gerade nicht. Dein Warenkorb ist noch da. Bitte lade die Seite neu."), { kind: "bad", link: [location.pathname, t("Neu laden")] });
      state("fail");
      return false;
    }
    note(notes, "load", "");
    if (r.dropped) { try { sessionStorage.setItem("ck_gone", String(r.dropped)); } catch {} }
    if (!r.lines.length) { location.replace("/warenkorb"); return false; }
    if (r.dropped) {
      try { sessionStorage.removeItem("ck_gone"); } catch {}
      note(notes, "gone", r.dropped === 1 ? t("Ein Artikel ist nicht mehr im Sortiment. Wir haben ihn aus dem Warenkorb genommen.") : t("{0} Artikel sind nicht mehr im Sortiment. Wir haben sie aus dem Warenkorb genommen.", r.dropped));
    }
    lines = r.lines;
    if (r.klarna) klarna = r.klarna;
    state("full");
    // Neuer Inhalt: alte Auskunft und ein früher vom Server genannter Betrag gelten nicht mehr.
    forced = null;
    drawMail(); drawPm(); requote(); paint();
    return true;
  }

  // ---- Rückkehr: Zurück-Taste, Rückkehr von einem Anbieter, zweiter Besuch ----
  // Liefert true, wenn es zur Bestellseite weitergeht.
  async function returned() {
    const left = takeLeft(), o = await lastOrder();
    if (!o) return false;
    // Bezahlt und nichts Neues im Warenkorb: weiter zur Bestellung. Kam danach etwas dazu, geht es hier damit weiter.
    if (o.paid && !o.rest) { location.replace(o.url); return true; }
    if (o.paid) { note(notes, "last", t("Deine Bestellung {0} ist bezahlt.", o.id), { kind: "ok", link: [o.url, t("Bestellung ansehen")] }); return false; }
    const see = [o.url, t("Bestellung ansehen")];
    if (o.status === "payment_pending") note(notes, "last", t("Für deine Bestellung {0} läuft schon eine Zahlung. Bitte bestell nicht noch einmal, bevor du dort nachgesehen hast.", o.id), { link: see });
    else if (o.fail) note(notes, "last", t("Die Zahlung für Bestellung {0} hat nicht geklappt. Es wurde nichts abgebucht. Du kannst es hier noch einmal versuchen oder eine andere Zahlungsart nehmen.", o.id), { kind: "bad" });
    else if (left && left === o.id) note(notes, "last", t("Die Zahlung für Bestellung {0} ist bei uns noch nicht angekommen. Hast du sie abgebrochen, wurde nichts abgebucht und du kannst hier neu bestellen. Hast du sie gerade freigegeben, sieh bitte erst nach.", o.id), { link: see });
    return false;
  }

  // ---- Bestellen ----
  // Absage des Shop-Servers einordnen und sagen, wie es weitergeht.
  function refused(x) {
    const msg = (x && x.message) || "", d = (x && x.data) || {};
    if (x && x.network) return fail(t(NET_MSG));
    if (x && x.stripe) return fail(msg);
    if (x && x.status >= 500) return fail(t(SRV_MSG));
    if (x && (x.status === 409 || /geändert|angepasst/.test(msg))) {
      // Preis oder Nachlass stimmen nicht mehr: Der Server nennt den Betrag, der jetzt gilt. Den zeigen, dann neu bestellen.
      if (/Rabattcode/.test(msg)) removeCode();
      forced = typeof d.total === "number" && d.total > 0 ? d.total : null;
      quote = null; requote(); paint();
      return fail(t(msg), { at: bon });
    }
    if (x && x.status === 403 && /bestätige/.test(msg)) {
      // Der Shop verlangt eine bestätigte Adresse: Code per E-Mail, dann geht es weiter.
      needVerify = true;
      if (fixed) { mailIn.value = fixed; fixed = ""; }
      verified = "";
      drawMail();
      return fail(t(msg), { at: $("[data-ev]") });
    }
    // Abgelaufene Anmeldung oder Konto verlangt: anmelden und zurück in die Kasse.
    if (x && x.status === 401) return fail(t(msg || "Bitte melde dich an."), { link: ["/login?r=%2Fkasse", t("Anmelden")] });
    if (x && x.status === 400 && /ausverkauft|nur noch|gibt es nicht mehr|Ungültiger Betrag/.test(msg)) {
      refresh();
      return fail(t(msg), { link: ["/warenkorb", t("Warenkorb ändern")] });
    }
    fail(t(msg || "Die Zahlung hat nicht geklappt. Bitte versuch es noch einmal oder nimm eine andere Zahlungsart."));
  }
  const unlock = () => { sending = false; busy(payBtn, false); };

  async function order() {
    if (sending || sheetOpen()) return;   // zweiter Tipp: nichts tun
    fail("");
    $("[data-consent-row]").classList.remove("is-bad");
    if (!fixed) {
      const m = typed();
      if (!EMAIL_RE.test(m)) return fieldBad(mailIn, t("Bitte gib eine gültige E-Mail-Adresse ein."));
      if (needVerify && m !== verified) return fail(t("Bitte bestätige zuerst deine E-Mail-Adresse mit dem Code."), { at: $("[data-ev]") });
    }
    if (!okBox.checked) { $("[data-consent-row]").classList.add("is-bad"); return fail(t("Bitte setz den Haken bei AGB und sofortiger Lieferung."), { at: $("[data-consent-row]") }); }
    let why = blocker();
    if (why) return fail(why, { link: ["/warenkorb", t("Warenkorb ändern")] });
    if (!D.payments) return fail(t("Zahlungen sind noch nicht eingerichtet. Bitte versuch es später erneut."));

    sending = true; busy(payBtn, true);
    // Die Summe des Shop-Servers abwarten (höchstens kurz), damit der Betrag gleich stimmt.
    await Promise.race([quoting, new Promise(done => setTimeout(done, 2500))]);
    why = blocker();
    if (why) { unlock(); return fail(why, { link: ["/warenkorb", t("Warenkorb ändern")] }); }

    const email = mailNow(), pm = pmNow(), w = who(), total = sums().total;
    cart.patch({ lastEmail: email, pm, ckWho: w });
    const body = { items: orderItems(lines), email, promo: promoCode(cart.state()), consent: true, pm, expect: total, name: [w.first, w.last].filter(Boolean).join(" ") || undefined, country: w.country || undefined };
    if (!told.has(pm)) { told.add(pm); ev("add_payment_info", { method: pm, value: total / 100, currency: "EUR" }); }

    const hosted = async () => { try { await payHosted(body); } catch (x) { unlock(); xlog("kasse-einfach", pm, x); refused(x); } };
    if (!D.sheet) return hosted();
    if ((D.direct || []).includes(pm)) {
      try { await payDirect(body, D.pk); } catch (x) { unlock(); xlog("kasse-direkt", pm, x); refused(x); }
      return;
    }
    paySheet(dialog, {
      body, pk: D.pk, country: w.country,
      onClose: () => { unlock(); payBtn.focus({ preventScroll: true }); },
      onRefuse: refused,
      onHosted: () => { toast(t("Das Zahlungsfeld lädt gerade nicht. Es geht zur sicheren Zahlungsseite.")); sending = true; busy(payBtn, true); hosted(); },
      onDone: r => { location.href = orderUrl(r); },
    });
    busy(payBtn, false);   // das Blatt ist offen: Der Knopf dahinter wartet nicht mehr
  }
  form.addEventListener("submit", e => { e.preventDefault(); order(); });
  okBox.addEventListener("change", () => { if (okBox.checked) { $("[data-consent-row]").classList.remove("is-bad"); if (errBox.textContent) fail(""); } });

  // ---- Start ----
  (async () => {
    const s = cart.state();
    if (!fixed && EMAIL_RE.test(normEmail(s.lastEmail))) mailIn.value = normEmail(s.lastEmail);
    const w = s.ckWho && typeof s.ckWho === "object" ? s.ckWho : {};
    // Noch nichts gemerkt und angemeldet: Name des Kontos als Vorschlag, letztes Wort ist der Nachname (wie bisher).
    const nm = String(D.name || "").trim().split(/\s+/).filter(Boolean);
    first.value = String(w.first != null ? w.first : nm.length > 1 ? nm.slice(0, -1).join(" ") : nm[0] || "");
    last.value = String(w.last != null ? w.last : nm.length > 1 ? nm[nm.length - 1] : "");
    if ([...land.options].some(o => o.value === w.country)) land.value = w.country;
    if (first.value || last.value || w.country) $("[data-who]").open = true;
    const want = form.querySelector(`input[name="pm"][value="${CSS.escape(String(s.pm || ""))}"]`);
    if (want) want.checked = true;

    if (await returned()) return;
    if (!(await refresh())) return;
    if (!began) {
      began = true;
      ev("begin_checkout", { value: sums().total / 100, currency: "EUR", items: lines.map(l => ({ id: l.id, name: l.x.name, a: l.a, q: l.q, price: l.x.unit / 100 })) });
    }
  })();

  addEventListener("storage", e => { if (e.key === "instacode_v1" && !sending && !sheetOpen()) refresh(); });
  // Code aus dem Link (?code=) ist eingetragen: Summe mit Nachlass zeigen, sonst ginge ein anderer Betrag an den Server.
  addEventListener("cart:code", () => { if (!lines.length) return; forced = null; requote(); paint(); });
  // Aus dem Verlauf zurück (zum Beispiel von der Seite eines Zahlungsanbieters): Knopf entsperren, Stand der Zahlung klären.
  addEventListener("pageshow", async e => {
    if (!e.persisted) return;
    closeSheet(true); unlock();
    if (await returned()) return;
    refresh();
  });
}
