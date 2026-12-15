// Warenkorb: Zeilen zeichnen, Anzahl ändern, entfernen, Code einlösen, Bon rechnen. Die Summe steht sofort da (eigene
// Rechnung) und wird durch die Auskunft des Shop-Servers ersetzt, sobald sie eintrifft.
import { cart, toast } from "./cart.js";
import { ev, t } from "./shop.js";
import { clampQ, parseAdd, pickAddable, promoCode, voucherOf } from "./pay-rechnen.js";
import { euro, fetchQuote, fieldBad, fieldClear, lastOrder, loadInfo, note, paintBon, subText, sumsOf, syncCart } from "./pay-korb.js";
import { applyCode, removeCode } from "./pay-code.js";
import { busy } from "./ui.js";

const root = document.querySelector("[data-cart]");
if (root) {
  const $ = (sel, from = root) => from.querySelector(sel);
  const list = $("[data-lines]"), tpl = $("[data-line-tpl]"), bon = $("[data-bon]"), err = $("[data-cart-err]");
  const notes = $("[data-notes]"), notesEmpty = $("[data-notes-empty]"), bar = document.querySelector("[data-buybar]");
  const goBtns = [...document.querySelectorAll("[data-go]")];
  let lines = [], quote = null, block = "", timer = 0, viewed = false;

  const state = name => {
    root.dataset.state = name;
    root.querySelectorAll("[data-when]").forEach(n => { n.hidden = n.dataset.when !== name; });
    if (name !== "full" && bar) { bar.hidden = true; document.body.classList.remove("has-buybar"); }
  };

  // Die Karte kommt als fertiges HTML aus der Vorlage des eigenen Servers (cardFace, dort maskiert). Es ist die einzige
  // Stelle, an der HTML vom Server eingesetzt wird – deshalb geprüft: nur die Bausteine der Karte, keine fremden Adressen.
  const TAGS = /^(SPAN|I|B|EM|SMALL|IMG)$/, ATTRS = /^(class|style|src|srcset|sizes|alt|width|height|loading|decoding|fetchpriority)$/;
  function faceNode(markup) {
    const doc = new DOMParser().parseFromString(String(markup || ""), "text/html"), n = doc.body.firstElementChild;
    if (!n || doc.body.children.length !== 1) return null;
    for (const e of [n, ...n.querySelectorAll("*")]) {
      if (!TAGS.test(e.tagName)) return null;
      for (const a of [...e.attributes]) {
        if (!ATTRS.test(a.name)) return null;
        if ((a.name === "src" || a.name === "srcset") && !a.value.split(",").every(u => /^\/(?!\/)/.test(u.trim()))) return null;
      }
    }
    return document.importNode(n, true);
  }

  function makeLine(l) {
    const li = tpl.content.firstElementChild.cloneNode(true), f = k => li.querySelector(`[data-f="${k}"]`);
    li.dataset.k = l.k;
    const card = f("card"), face = faceNode(l.x.face);
    card.href = l.x.url;
    if (face) card.append(face);
    const name = f("name");
    name.href = l.x.url; name.textContent = l.x.name;
    f("stepper").setAttribute("aria-label", t("Anzahl {0}", l.x.name));
    li.querySelector("[data-qty]").setAttribute("aria-label", t("Anzahl {0}", l.x.name));
    li.querySelector("[data-rm]").setAttribute("aria-label", t("{0} entfernen", l.x.name));
    fillLine(li, l);
    return li;
  }
  function fillLine(li, l) {
    const f = k => li.querySelector(`[data-f="${k}"]`), qty = li.querySelector("[data-qty]");
    f("sub").textContent = subText(l, { where: true });
    f("sold").hidden = !l.x.sold;
    li.classList.toggle("is-sold", !!l.x.sold);
    f("sum").textContent = euro(l.x.unit * l.q);
    if (document.activeElement !== qty) qty.value = l.q;
    li.querySelector('[data-step="-1"]').disabled = l.q <= 1;
    li.querySelector('[data-step="1"]').disabled = l.q >= 10;
  }
  const nodeOf = k => [...list.children].find(n => n.dataset.k === k);
  function drawLines() {
    const have = new Map([...list.children].map(n => [n.dataset.k, n]));
    list.replaceChildren(...lines.map(l => { const n = have.get(l.k); if (n) { fillLine(n, l); return n; } return makeLine(l); }));
  }

  function drawCode() {
    const s = cart.state(), on = !!promoCode(s);
    $("[data-code-off]").hidden = on;
    $("[data-code-on]").hidden = !on;
    if (!on) return;
    $("[data-code-name]").textContent = promoCode(s);
    $("[data-code-text]").textContent = voucherOf(s) ? t("Gutschein: {0} Nachlass", euro(+voucherOf(s).amt)) : t("5 % Rabatt auf deinen ersten Kauf");
  }

  // Was den Weg zur Kasse versperrt: ausverkaufte Zeilen und eine Absage des Shop-Servers (mit dessen Begründung).
  function blocker() {
    const sold = lines.filter(l => l.x.sold);
    if (sold.length) return sold.length === 1 ? t("{0} ist gerade ausverkauft. Bitte nimm den Artikel aus dem Warenkorb.", `${sold[0].x.name} ${sold[0].x.label}`.trim()) : t("{0} Artikel sind gerade ausverkauft. Bitte nimm sie aus dem Warenkorb.", sold.length);
    return block ? t(block) : "";
  }
  function paint() {
    const sums = sumsOf(lines, quote);
    paintBon(bon, lines, sums);
    if (bar) bar.querySelector("[data-buybar-total]").textContent = euro(sums.total);
    const why = blocker();
    err.textContent = why;
    goBtns.forEach(b => { if (why) b.setAttribute("aria-disabled", "true"); else b.removeAttribute("aria-disabled"); });
    return sums;
  }
  function requote() {
    clearTimeout(timer);
    quote = null; block = "";
    timer = setTimeout(async () => {
      const r = await fetchQuote(lines);
      if (r.stale || !lines.length) return;
      quote = r.quote || null; block = r.block || "";
      paint();
    }, 250);
  }

  function showEmpty(focus) {
    lines = []; clearTimeout(timer);
    state("empty");
    // Wie bisher: Weg zur letzten Bestellung dieses Geräts (der Schlüssel liegt im Zustand des Geräts).
    const keys = cart.state().keys || {}, last = Object.keys(keys).filter(id => /^IC-[\w-]+$/.test(id) && typeof keys[id] === "string").pop();
    $("[data-last]").hidden = !last;
    if (last) $("[data-last-a]").href = `/bestellung/${encodeURIComponent(last)}?k=${encodeURIComponent(keys[last])}`;
    if (focus) $("[data-title-empty]").focus();
  }

  // Warenkorb mit dem Sortiment abgleichen und neu zeichnen.
  async function refresh() {
    if (!cart.items().length) return showEmpty();
    let r;
    try { r = await syncCart(); }
    catch {
      // Ohne Auskunft gibt es weder Namen noch Preise: nichts entfernen, klar sagen, was zu tun ist.
      if (!lines.length) { state("full"); list.replaceChildren(); }
      note(notes, "load", t("Der Warenkorb lädt gerade nicht. Deine Artikel sind noch da. Bitte lade die Seite neu."), { kind: "bad" });
      goBtns.forEach(b => b.setAttribute("aria-disabled", "true"));
      return;
    }
    note(notes, "load", "");
    lines = r.lines;
    const gone = r.dropped ? (r.dropped === 1 ? t("Ein Artikel ist nicht mehr im Sortiment. Wir haben ihn aus dem Warenkorb genommen.") : t("{0} Artikel sind nicht mehr im Sortiment. Wir haben sie aus dem Warenkorb genommen.", r.dropped)) : "";
    if (!lines.length) { showEmpty(); note(notesEmpty, "gone", gone); return; }
    note(notes, "gone", gone);
    state("full");
    drawLines(); drawCode();
    // Erst die alte Auskunft verwerfen, dann zeichnen: Sie gehörte zu einem anderen Inhalt.
    requote();
    const sums = paint();
    if (!viewed) { viewed = true; ev("view_cart", { value: sums.total / 100, currency: "EUR", items: lines.map(l => ({ id: l.id, name: l.x.name, a: l.a, q: l.q, price: l.x.unit / 100 })) }); }
  }

  // ---- Anzahl und Entfernen ----
  function setQty(k, q) {
    const l = lines.find(x => x.k === k);
    if (!l) return;
    l.q = clampQ(q);
    cart.setQty(k, l.q);
    fillLine(nodeOf(k), l);
    requote(); paint();
  }
  list.addEventListener("click", e => {
    const li = e.target.closest(".ck-line");
    if (!li) return;
    const k = li.dataset.k, l = lines.find(x => x.k === k), step = e.target.closest("[data-step]");
    if (!l) return;
    if (step) {
      setQty(k, l.q + +step.dataset.step);
      // Ist die Grenze erreicht, wandert der Fokus auf das Zahlenfeld statt ins Leere.
      if (step.disabled) li.querySelector("[data-qty]").focus();
      return;
    }
    if (e.target.closest("[data-rm]")) {
      const at = lines.indexOf(l);
      lines = lines.filter(x => x !== l);
      cart.remove(k);
      ev("remove_from_cart", { id: l.id, a: l.a, q: l.q });
      li.remove();
      toast(t("{0} entfernt", l.x.name));
      if (!lines.length) return showEmpty(true);
      const next = list.children[Math.min(at, list.children.length - 1)];
      next?.querySelector("[data-rm]")?.focus();
      requote(); paint();
    }
  });
  list.addEventListener("change", e => {
    const qty = e.target.closest("[data-qty]");
    if (!qty) return;
    const li = qty.closest(".ck-line");
    qty.value = clampQ(qty.value);
    setQty(li.dataset.k, qty.value);
  });

  // ---- Code ----
  const codeForm = $("[data-code-form]"), codeIn = $("#ckCode");
  codeForm.addEventListener("submit", async e => {
    e.preventDefault();
    const btn = codeForm.querySelector("[type=submit]");
    if (btn.classList.contains("is-busy")) return;
    fieldClear(codeIn);
    busy(btn, true);
    const r = await applyCode(codeIn.value);
    busy(btn, false);
    if (!r.ok) return fieldBad(codeIn, r.text);
    codeIn.value = "";
    toast(r.text);
    drawCode(); requote(); paint();
    $("[data-code-rm]").focus();
  });
  $("[data-code-rm]").addEventListener("click", () => {
    removeCode();
    toast(t("Aktionscode entfernt"));
    drawCode(); requote(); paint();
    $("[data-code-off] summary").focus();
  });

  // Gesperrter Weg zur Kasse: nicht folgen, sondern sagen, warum.
  goBtns.forEach(b => b.addEventListener("click", e => {
    if (b.getAttribute("aria-disabled") !== "true") return;
    e.preventDefault();
    err.scrollIntoView({ block: "center" });
  }));

  // Leiste unten, solange der Knopf „Zur Kasse“ nicht im Bild ist.
  const main = $("[data-go]");
  if (bar && main && "IntersectionObserver" in window) {
    new IntersectionObserver(([e]) => {
      const on = !e.isIntersecting && root.dataset.state === "full";
      bar.hidden = !on; document.body.classList.toggle("has-buybar", on);
    }).observe(main);
  }

  // ---- Start ----
  (async () => {
    const params = new URLSearchParams(location.search), add = parseAdd(params);
    const toKasse = params.get("go") === "kasse", aborted = params.has("abgebrochen"), hl = params.get("hl");
    // Adresse aufräumen: Der Link soll beim Neuladen oder Teilen nichts ein zweites Mal hinzufügen.
    if (params.has("add") || aborted) { try { history.replaceState(history.state, "", "/warenkorb" + (hl ? "?hl=" + encodeURIComponent(hl) : "")); } catch {} }
    let added = 0, addFail = false;
    if (add.length) {
      try {
        const ok = pickAddable(add, (await loadInfo(add)).info);
        ok.forEach(i => cart.add(i));
        added = ok.length;
      } catch { addFail = true; }
      if (added && toKasse) return location.replace("/kasse");
    }
    // Zurück von einer Zahlung? Ist die letzte Bestellung bezahlt, ist dieser Warenkorb erledigt.
    const last = await lastOrder();
    await refresh();
    // Die Kasse hat den letzten Artikel entfernt, weil es ihn nicht mehr gibt: hier steht, warum der Warenkorb leer ist.
    let gone = 0;
    try { gone = +sessionStorage.getItem("ck_gone") || 0; sessionStorage.removeItem("ck_gone"); } catch {}
    if (gone && root.dataset.state === "empty") note(notesEmpty, "gone", gone === 1 ? t("Ein Artikel ist nicht mehr im Sortiment. Wir haben ihn aus dem Warenkorb genommen.") : t("{0} Artikel sind nicht mehr im Sortiment. Wir haben sie aus dem Warenkorb genommen.", gone));
    if (last && last.paid) note(root.dataset.state === "empty" ? notesEmpty : notes, "paid", t("Deine Bestellung {0} ist bezahlt.", last.id), { kind: "ok", link: [last.url, t("Bestellung ansehen")] });
    if (aborted) note(notes, "abort", t("Zahlung abgebrochen. Es wurde nichts abgebucht. Dein Warenkorb ist noch da."));
    if (addFail) note(root.dataset.state === "empty" ? notesEmpty : notes, "add", t("Die Artikel aus dem Link konnten gerade nicht geladen werden. Bitte öffne den Link noch einmal."), { kind: "bad" });
    else if (add.length && !added) note(root.dataset.state === "empty" ? notesEmpty : notes, "add", t("Die Artikel aus dem Link gibt es gerade nicht."));
    else if (added) toast(added === 1 ? t("Dein Artikel liegt im Warenkorb") : t("{0} Artikel liegen im Warenkorb", added));
  })();

  // Code aus dem Link (?code=) ist eingetragen: Feld und Summe nachziehen.
  addEventListener("cart:code", () => { if (root.dataset.state !== "full") return; drawCode(); requote(); paint(); });
  // Anderer Reiter hat den Warenkorb geändert, oder die Seite kommt aus dem Verlauf zurück.
  addEventListener("storage", e => { if (e.key === "instacode_v1") refresh(); });
  addEventListener("pageshow", e => { if (e.persisted) refresh(); });
}
