// Handy aufladen: Nummer prüfen, Anbieter an der Vorwahl vorschlagen, Beträge des Anbieters zeigen, Bon rechnen,
// Aufladung in den Warenkorb legen. Gemerkte Nummern liegen wie bisher nur auf diesem Gerät (state.numbers).
import { cart, toast } from "./cart.js";
import { money, feeCents, t, ev } from "./shop.js";
import { fieldError } from "./ui.js";

const form = document.querySelector("[data-topup]");
if (form) {
  const D = JSON.parse(form.dataset.topup);
  const num = form.querySelector("#tuN"), hint = form.querySelector("[data-hint]"), none = form.querySelector("[data-none]");
  const opErr = form.querySelector("#tuOpErr"), aErr = form.querySelector("#tuAErr"), keep = form.querySelector("[data-keep]");
  const groups = [...form.querySelectorAll("[data-for]")];
  const digits = () => num.value.replace(/\D/g, "").replace(/^0+/, "").slice(0, 12);
  const pretty = n => (n.length > 3 ? n.slice(0, 3) + " " + n.slice(3) : n);
  const op = () => form.querySelector('input[name="op"]:checked')?.value || "";
  const amount = () => +(form.querySelector('input[name="a"]:checked:not(:disabled)')?.value || 0);
  const set = (key, text) => form.querySelectorAll(`[data-bon="${key}"]`).forEach(el => { el.textContent = text; });
  let auto = false;

  // Beträge des gewählten Anbieters einblenden; passt der bisherige Betrag nicht, gilt der übliche des Anbieters.
  function showAmounts() {
    const id = op(), before = amount();
    for (const g of groups) { const on = g.dataset.for === id; g.hidden = !on; g.disabled = !on; }
    none.hidden = !!id;
    if (!id) return;
    const g = groups.find(x => x.dataset.for === id), radios = [...g.querySelectorAll('input[name="a"]')];
    const want = radios.find(r => +r.value === before) || radios.find(r => +r.value === D.ops[id].first) || radios[0];
    radios.forEach(r => { r.checked = r === want; });
  }

  function render() {
    const n = digits(), id = op(), a = amount(), o = D.ops[id];
    set("num", n ? `${D.dial} ${pretty(n)}` : "–");
    set("op", o ? o.name : "–");
    const items = o && a ? o.px[a] : 0, fee = feeCents(items);
    set("items", items ? money(items / 100) : "–");
    set("fee", items ? money(fee / 100) : "–");
    set("total", items ? money((items + fee) / 100) : "–");
    hint.textContent = auto && o ? t("Automatisch erkannt: {0}. Stimmt das nicht? Wähle einen anderen Anbieter.", o.name)
      : o ? t("Wähle einen anderen Anbieter, falls die Nummer woanders ist.") : t("Wähle den Mobilfunkanbieter der Nummer.");
  }

  const choose = (id, byPrefix) => {
    const r = form.querySelector(`input[name="op"][value="${CSS.escape(id)}"]`);
    if (!r) return;
    r.checked = true; auto = byPrefix; opErr.textContent = "";
    showAmounts();
  };
  const guess = n => (n.length < 3 ? "" : Object.keys(D.detect).find(id => D.detect[id].includes(n.slice(0, 3))) || "");

  num.addEventListener("input", () => {
    fieldError(num, "");
    const g = guess(digits());
    if (g && g !== op()) choose(g, true);
    render();
  });
  num.addEventListener("blur", () => { const n = digits(); if (n) num.value = pretty(n); });
  form.addEventListener("change", e => {
    if (e.target.name === "op") { auto = false; opErr.textContent = ""; showAmounts(); }
    if (e.target.name === "a") aErr.textContent = "";
    render();
  });

  // Gemerkte Nummern dieses Geräts für das gewählte Land
  const saved = form.querySelector("[data-saved]");
  const numbers = () => (Array.isArray(cart.state().numbers) ? cart.state().numbers : []);
  const mine = numbers().filter(x => x && x.c === D.c && /^\d{6,12}$/.test(x.n || ""));
  if (mine.length) {
    const label = document.createElement("span"); label.className = "label"; label.textContent = t("Gemerkte Nummern");
    const row = document.createElement("div"); row.className = "chips";
    for (const x of mine.slice(0, 6)) {
      const b = document.createElement("button"); b.type = "button"; b.className = "chip"; b.dir = "ltr"; b.textContent = `${D.dial} ${pretty(x.n)}`;
      b.addEventListener("click", () => { num.value = pretty(x.n); fieldError(num, ""); if (D.ops[x.op]) choose(x.op, false); render(); });
      row.append(b);
    }
    saved.append(label, row); saved.hidden = false;
  }

  form.addEventListener("submit", e => {
    e.preventDefault();
    const n = digits(), id = op(), a = amount();
    if (n.length < 6 || n.length > 12) return fieldError(num, t("Bitte gib eine gültige Handynummer ein."));
    if (!id) { opErr.textContent = t("Bitte wähle den Anbieter der Nummer."); form.querySelector('input[name="op"]').focus(); return; }
    if (!a) { aErr.textContent = t("Bitte wähle einen Betrag."); return; }
    if (keep.checked && !numbers().some(x => x.n === n && x.c === D.c)) cart.patch({ numbers: [...numbers(), { n, c: D.c, op: id }] });
    cart.add({ id, a, q: 1, type: "topup", phone: `${D.dial} ${n}` });
    ev("add_to_cart", { id, a, q: 1 });
    if (e.submitter && e.submitter.hasAttribute("data-buy-now")) location.href = "/kasse";
    else toast(t("Aufladung für {0} liegt im Warenkorb", `${D.dial} ${pretty(n)}`), ["/warenkorb", t("Ansehen")]);
  });

  // Vorschlag aus einer vorausgefüllten Nummer (?n=) übernehmen, dann den Stand zeigen.
  if (!op()) { const g = guess(digits()); if (g) choose(g, true); } else showAmounts();
  render();
}
