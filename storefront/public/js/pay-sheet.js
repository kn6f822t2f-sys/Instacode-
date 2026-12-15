// Bezahlen, genau entlang des bisherigen Ablaufs im Shop:
//  - Zahlungsfeld von Stripe (Payment Element) in einem Blatt von unten: Bestellung und Zahlungsabsicht legt der
//    Shop-Server an (POST /api/pay/intent), bestätigt wird hier, danach geht es zur Bestellseite.
//  - Anbieter mit eigener Seite (config.direct: Amazon Pay, Revolut Pay, PayPal): gleich weiter dorthin.
//  - Zahlungsseite von Stripe (POST /api/checkout): wenn der Shop kein Zahlungsfeld anbietet oder es nicht lädt.
// Dieses Skript kennt nur den Ablauf. Was bei einer Absage auf der Seite geschieht, entscheidet kasse.js.
import { api, boot, t } from "./shop.js";
import { busy } from "./ui.js";
import { BANK_PM, pmName } from "./pay-rechnen.js";
import { euro, rememberOrder, orderUrl } from "./pay-korb.js";

// Technische Fehler der Zahlung an das Protokoll des Shops (track.js schickt sie an /api/xlog). Hinweise an Kunden
// (Preis geändert, ausverkauft, bitte bestätigen …) sind keine Fehler und gehen nicht mit.
export const xlog = (step, w, x) => {
  if (!x || /Bitte|verfügbar|ausverkauft|nur noch|geändert/.test(String(x.message || ""))) return;
  dispatchEvent(new CustomEvent("ic:xlog", { detail: { step, w: w || "", error: x } }));
};
const XFAIL = "Die Zahlung hat nicht geklappt. Bitte versuch es noch einmal oder nimm eine andere Zahlungsart.";
// Meldungen von Stripe zur Karte sind schon für Kunden geschrieben (und übersetzt), alles andere bekommt den festen Satz.
export const payMsg = e => (e && (e.type === "card_error" || e.type === "validation_error") && e.message ? e.message : t(XFAIL));
export const NET_MSG = "Keine Verbindung. Es wurde nichts bestellt und nichts abgebucht. Bitte prüf dein Netz und versuch es noch einmal.";
// Störung beim Shop-Server (5xx): ein eigener Satz statt der rohen Meldung des Servers.
export const SRV_MSG = "Das hat gerade nicht geklappt. Es wurde nichts abgebucht. Bitte versuch es gleich noch einmal.";

// Merken, dass es gleich zu einem Anbieter geht: Kommt jemand mit „Zurück“ wieder, sagt die Kasse, wie es um die Zahlung steht.
const LEFT = "ck_left";
export const leaving = id => { try { sessionStorage.setItem(LEFT, String(id)); } catch {} };
export const takeLeft = () => { try { const v = sessionStorage.getItem(LEFT); sessionStorage.removeItem(LEFT); return v || ""; } catch { return ""; } };

// Nur zu echten Web-Adressen weitergehen (die Adresse kommt vom Shop-Server oder von Stripe).
function go(url, id) {
  let u;
  try { u = new URL(String(url), location.href); } catch { u = null; }
  if (!u || !/^https?:$/.test(u.protocol)) throw new Error(t(XFAIL));
  if (id) leaving(id);
  location.href = u.href;
}

// Stripe.js laden (einmal). Hängt das Laden, gilt es nach 12 Sekunden als gescheitert: dann geht es zur Zahlungsseite.
let stripeP = null;
export const loadStripe = pk => stripeP || (stripeP = new Promise((ok, no) => {
  if (window.Stripe) return ok(window.Stripe(pk));
  const s = document.createElement("script"), fail = m => { stripeP = null; clearTimeout(timer); no(new Error(m)); };
  const timer = setTimeout(() => fail("Stripe.js lädt nicht"), 12000);
  s.src = "https://js.stripe.com/v3/"; s.async = true;
  s.onload = () => { clearTimeout(timer); window.Stripe ? ok(window.Stripe(pk)) : fail("Stripe nicht verfügbar"); };
  s.onerror = () => fail("Stripe.js konnte nicht geladen werden");
  document.head.append(s);
}));

// ---- Zahlungsseite von Stripe ----
export async function payHosted(body) {
  const j = await api("/checkout", { method: "POST", body });
  rememberOrder(j);
  go(j.url, j.id);
}

// ---- Anbieter mit eigener Seite ----
export async function payDirect(body, pk) {
  const r = await api("/pay/intent", { method: "POST", body });
  rememberOrder(r);
  if (r.redirect) return go(r.redirect, r.id);
  const stripe = await loadStripe(pk);
  leaving(r.id);
  const { error } = await stripe.handleNextAction({ clientSecret: r.client_secret });
  if (error) throw Object.assign(new Error(payMsg(error)), { stripe: true });
  go(r.return_url, r.id);
}

// ---- Zahlungsfeld im Blatt ----
// Aussehen des Zahlungsfelds: Farben und Kanten des Shops. Die Schrift bleibt die des Geräts (eigene Schriften bräuchten
// eine Freigabe für fremde Herkunft auf dem Server).
const LOOK = {
  theme: "stripe",
  variables: { colorPrimary: "#1B1E7A", colorBackground: "#FFFFFF", colorText: "#1B1E7A", colorTextSecondary: "#4A4E9E", colorTextPlaceholder: "#7E82BC", colorDanger: "#D12B2B", colorIcon: "#1B1E7A", borderRadius: "13px", fontSizeBase: "16px", fontFamily: 'system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans", sans-serif' },
  rules: {
    ".Input": { border: "2px solid #1B1E7A", boxShadow: "none", padding: "14px" },
    ".Input:focus": { borderColor: "#1B1E7A", boxShadow: "0 0 0 4px #E6FF3F" },
    ".Input--invalid": { borderColor: "#D12B2B", boxShadow: "none" },
    ".Label": { fontWeight: "600", color: "#1B1E7A" },
    ".Tab": { border: "2px solid #1B1E7A", boxShadow: "none" },
    ".Tab--selected": { borderColor: "#1B1E7A", backgroundColor: "#E6FF3F", boxShadow: "none", color: "#1B1E7A" },
    ".Tab--selected:focus": { boxShadow: "0 0 0 4px #E6FF3F" },
  },
};

let PS = null;        // das offene Blatt
let kept = null;      // { sig, r }: Bestellung und Zahlungsabsicht zum unveränderten Inhalt (zweiter Versuch ohne zweite Bestellung)
export const sheetBusy = () => !!(PS && PS.busy);
export const sheetOpen = () => !!PS;

// Das Blatt ist ein <dialog class="sheet">, aber bewusst nicht „modal“ geöffnet: Bei einer Freigabe durch die Bank
// (3-D Secure) legt Stripe ein eigenes Fenster über die Seite. Über einem modalen Dialog wäre es nicht bedienbar.
// Stattdessen wird der Rest der Seite stillgelegt (inert) und abgedunkelt.
const REST = ".top, .foot, .skip, .ck-page, .buybar";
function show(dialog) {
  const shade = document.createElement("div");
  shade.className = "ck-shade";
  dialog.before(shade);
  document.querySelectorAll(REST).forEach(n => { n.inert = true; });
  document.documentElement.classList.add("ck-lock");
  dialog.show();
  return shade;
}
function hide(dialog, shade) {
  if (dialog.open) dialog.close();
  shade.remove();
  document.querySelectorAll(REST).forEach(n => { n.inert = false; });
  document.documentElement.classList.remove("ck-lock");
}

// Blatt schließen (nicht mitten in einer Zahlung, außer force).
export function closeSheet(force = false) {
  const st = PS;
  if (!st || (st.busy && !force)) return false;
  PS = null;
  removeEventListener("keydown", st.onKey, true);
  try { st.pe && st.pe.destroy(); } catch {}
  st.$("[data-pe]").replaceChildren();
  busy(st.$("[data-sheet-pay]"), false);
  hide(st.dialog, st.shade);
  st.opt.onClose && st.opt.onClose();
  return true;
}

// Blatt öffnen. opt: { body (Bestellung für /api/pay/intent), pk, country, onDone(r), onRefuse(Fehler), onHosted(Grund), onClose() }
export function paySheet(dialog, opt) {
  if (PS) closeSheet(true);
  const $ = sel => dialog.querySelector(sel), { body } = opt, pm = body.pm, total = euro(body.expect);
  const st = PS = { dialog, opt, $, body, busy: false, stripe: null, elements: null, pe: null, shade: null, onKey: null };
  const btn = $("[data-sheet-pay]"), err = $("[data-sheet-err]"), wait = $("[data-sheet-wait]"), box = $("[data-pe]");

  $("[data-sheet-title]").textContent = pm === "card" ? t("Zahlung") : t("Zahlung mit {0}", pmName(pm));
  $("[data-sheet-total]").textContent = total;
  $("[data-sheet-mail]").textContent = body.email;
  $("[data-sheet-paytext]").textContent = t("{0} bezahlen", total);
  $("[data-sheet-fine]").textContent = pm === "card" ? t("Deine Kartendaten gehen verschlüsselt direkt an den Zahlungsdienst Stripe. Wir sehen und speichern sie nicht.")
    : t("Du bestätigst die Zahlung bei {0} und kommst danach automatisch zurück.", BANK_PM.includes(pm) ? t("deiner Bank") : pmName(pm));
  err.textContent = "";
  wait.hidden = false;
  box.replaceChildren();
  btn.disabled = true;

  if (!dialog.dataset.wired) {
    dialog.dataset.wired = "1";
    $("[data-sheet-close]").addEventListener("click", () => closeSheet());
    btn.addEventListener("click", () => pay());
  }
  st.shade = show(dialog);
  st.shade.addEventListener("click", () => closeSheet());
  st.onKey = e => { if (e.key === "Escape" && PS === st) { e.preventDefault(); closeSheet(); } };
  addEventListener("keydown", st.onKey, true);
  $("[data-sheet-close]").focus({ preventScroll: true });
  mount(st);
}

async function mount(st) {
  const { body, opt, $ } = st, box = $("[data-pe]");
  // Lädt das Zahlungsfeld nicht, geht es wie bisher zur Zahlungsseite von Stripe.
  const hosted = why => { if (PS !== st) return; xlog("fenster-laden", body.pm, why); closeSheet(true); opt.onHosted && opt.onHosted(why); };
  try {
    const stripe = await loadStripe(opt.pk);
    if (PS !== st) return;
    const elements = stripe.elements({ mode: "payment", amount: body.expect, currency: "eur", paymentMethodTypes: [body.pm], locale: boot.lang || "de", appearance: LOOK });
    // Nur die gewählte Zahlungsart, kein Link-Angebot im Kartenfeld, Land vorbelegt (in Deutschland ohne Postleitzahl).
    const pe = elements.create("payment", {
      layout: { type: "tabs", defaultCollapsed: false }, wallets: { applePay: "auto", googlePay: "auto", link: "never" },
      fields: { billingDetails: { email: "never" } },
      defaultValues: { billingDetails: { email: body.email, address: { country: (opt.country || "DE").toUpperCase() } } },
      terms: { card: "never", applePay: "never", googlePay: "never" },
    });
    pe.on("ready", () => { if (PS !== st) return; $("[data-sheet-wait]").hidden = true; $("[data-sheet-pay]").disabled = false; });
    pe.on("loaderror", e => hosted(e && e.error));
    pe.mount(box);
    Object.assign(st, { stripe, elements, pe });
  } catch (x) { hosted(x); }
}

async function pay() {
  const st = PS;
  if (!st || st.busy || !st.elements) return;   // zweiter Tipp während der Zahlung: nichts tun
  const { $, body, opt } = st, btn = $("[data-sheet-pay]"), err = $("[data-sheet-err]");
  const fail = (text, x) => { st.busy = false; if (x) xlog("fenster", body.pm, x); if (PS !== st) return; busy(btn, false); err.textContent = text || ""; if (text) err.focus({ preventScroll: false }); };
  err.textContent = "";
  st.busy = true; busy(btn, true);
  try {
    // Unvollständige Eingaben zeigt das Zahlungsfeld selbst an.
    const { error } = await st.elements.submit();
    if (error) return fail(error.type === "validation_error" ? "" : error.message || t(XFAIL), error.type === "validation_error" ? null : error);
    // Bestellung und Zahlungsabsicht. Ein zweiter Versuch mit gleichem Inhalt nutzt dieselbe (keine doppelte Bestellung).
    const sig = JSON.stringify(body);
    let r = kept && kept.sig === sig ? kept.r : null;
    if (!r) {
      try { r = await api("/pay/intent", { method: "POST", body }); }
      catch (x) {
        // Keine Verbindung oder zu viele Versuche: hier bleiben und noch einmal versuchen können. Alles andere
        // (Preis geändert, ausverkauft, Code ungültig, E-Mail unbestätigt) betrifft die Bestellung: zurück zur Kasse.
        if (x.network) return fail(t(NET_MSG), x);
        if (x.status === 429) return fail(t(x.message));
        if (x.status >= 500) return fail(t(SRV_MSG), x);
        st.busy = false; closeSheet(true); opt.onRefuse && opt.onRefuse(x);
        return;
      }
      kept = { sig, r };
      rememberOrder(r);
    }
    if (body.pm !== "card") leaving(r.id);   // Bank oder Anbieter: gleich geht es auf deren Seite
    const res = await st.stripe.confirmPayment({
      elements: st.elements, clientSecret: r.client_secret,
      confirmParams: { return_url: r.return_url, payment_method_data: { billing_details: { email: body.email } } }, redirect: "if_required",
    });
    if (res.error) {
      if (res.error.type === "invalid_request_error") kept = null;   // diese Zahlungsabsicht ist verbraucht: nächster Versuch legt eine neue an
      return fail(payMsg(res.error), res.error);
    }
    takeLeft();
    kept = null;
    opt.onDone ? opt.onDone(r) : (location.href = orderUrl(r));
  } catch (x) { fail(t(XFAIL), x || new Error("unbekannt")); }
}
