// Cookie-Fenster: kurz, ehrlich, „Nur notwendige“ und „Alle erlauben“ gleich gewichtet, nichts vorausgewählt.
// „Auswahl anpassen“ zeigt die einzelnen Zwecke. Genannt werden nur Werkzeuge, die wirklich eingetragen sind.
// Wortlaut und Logik wie im bisherigen Shop; gespeichert wird in track.js (choose), im selben Format wie bisher.
import { t } from "./shop.js";
import { ckStat, ckMkt, ckAsk, tools, choose } from "./track.js";

let box = null, from = null;

const el = (tag, props = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) if (v != null && v !== false) k === "text" ? (e.textContent = v) : k === "cls" ? (e.className = v) : e.setAttribute(k, v === true ? "" : v);
  e.append(...kids.filter(Boolean));
  return e;
};
const opt = (name, title, text, on, fixed) => el("label", { cls: "check st-ck-o" },
  el("input", { type: "checkbox", name, checked: on || fixed, disabled: fixed }),
  el("span", {}, el("b", { text: title }), el("small", { text })));

function build() {
  const st = ckStat(), mm = ckMkt(), cur = !ckAsk(), tl = tools(), mk = tl.mkt.length > 0;
  const opts = el("fieldset", { cls: "st-ck-opts", id: "stCkO", hidden: true },
    el("legend", { cls: "vh", text: t("Auswahl anpassen") }),
    opt(null, t("Notwendig"), t("Anmeldung, Warenkorb, Zahlung, Schutz vor Betrug"), true, true),
    opt("s", t("Statistik"), [t("eigene Auswertung ohne Namen"), ...tl.stat].join(", "), st),
    mk && opt("m", t("Marketing"), t("{0}: Erfolg unserer Werbung messen", tl.mkt.join(", ")), mm));
  const now = mm ? t("Statistik und Marketing erlaubt") : st ? t("Statistik erlaubt") : t("nur notwendige");
  return el("section", { cls: "st-ck", role: "dialog", "aria-labelledby": "stCkH", "aria-describedby": "stCkP", tabindex: "-1" },
    el("h2", { cls: "st-ck-h", id: "stCkH", text: t("Deine Privatsphäre") }),
    el("p", { cls: "st-ck-p", id: "stCkP", text: t("Notwendiges läuft immer: Anmeldung, Warenkorb, sichere Zahlung.") + " " +
      (mk ? t("Mit deiner Erlaubnis werten wir aus, wie der Shop genutzt wird, und messen, welche Werbung zu Käufen führt.") : t("Mit deiner Erlaubnis werten wir aus, wie der Shop genutzt wird.")) }),
    el("p", { cls: "st-ck-links" },
      el("a", { cls: "st-lnk", href: "/datenschutz", text: t("Details") }),
      el("button", { cls: "st-lnk", type: "button", "data-more": true, "aria-expanded": "false", "aria-controls": "stCkO", text: t("Auswahl anpassen") })),
    opts,
    cur && el("p", { cls: "st-ck-now", text: t("Aktuell: {0}", now) }),
    el("div", { cls: "st-ck-btns" },
      el("button", { cls: "btn btn-s", type: "button", "data-v": "min", text: t("Nur notwendige") }),
      el("button", { cls: "btn btn-s", type: "button", "data-v": "all", text: t("Alle erlauben") })));
}

// Platz unter dem Fenster freihalten, damit das Ende der Seite erreichbar bleibt.
const fit = () => { if (box) document.documentElement.style.setProperty("--st-ck", box.offsetHeight + "px"); };

function hide() {
  if (!box) return;
  const back = from;
  box.remove(); box = null; from = null;
  document.documentElement.classList.remove("st-ck-on");
  removeEventListener("resize", fit);
  if (back && document.contains(back)) back.focus({ preventScroll: true });
}

export function show(focus) {
  if (box) { if (focus) box.focus(); return; }
  from = focus ? document.activeElement : null;
  box = build();
  const skip = document.querySelector(".skip");
  // Früh in der Tab-Reihenfolge (gleich nach „Zum Inhalt springen“), sichtbar am unteren Rand.
  if (skip) skip.after(box); else document.body.prepend(box);
  document.documentElement.classList.add("st-ck-on");
  fit(); addEventListener("resize", fit);
  box.addEventListener("click", e => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.hasAttribute("data-more")) {
      const o = box.querySelector("#stCkO");
      o.hidden = false; b.setAttribute("aria-expanded", "true");
      if (!box.querySelector('[data-v="pick"]')) box.querySelector(".st-ck-btns").prepend(el("button", { cls: "btn btn-s st-ck-save", type: "button", "data-v": "pick", text: t("Auswahl speichern") }));
      fit();
      o.querySelector('input[name="s"]').focus();
    } else if (b.dataset.v) {
      const on = n => { const i = box.querySelector(`input[name="${n}"]`); return !!(i && i.checked); };
      choose(b.dataset.v, { s: on("s"), m: on("m") });
      hide();
    }
  });
  // Wer schon gewählt hat, kann das Fenster mit Esc ohne Änderung schließen.
  box.addEventListener("keydown", e => { if (e.key === "Escape" && !ckAsk()) { e.preventDefault(); hide(); } });
  if (focus) box.focus();
}

// Am Handy verdeckt das Fenster beim Tippen sonst das Feld: solange ein Feld außerhalb den Fokus hat, tritt es zurück.
document.addEventListener("focusin", e => {
  if (!box) return;
  const typing = e.target.matches && e.target.matches("input:not([type=checkbox]):not([type=radio]),select,textarea") && !box.contains(e.target);
  box.classList.toggle("is-away", typing && innerWidth < 800);
});
document.addEventListener("focusout", () => { if (box) box.classList.remove("is-away"); });
