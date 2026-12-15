// „Verträge hier kündigen“ (§ 312k BGB): Angaben prüfen, an den Shop schicken, Bestätigung mit Datum und Uhrzeit zeigen.
import { api, t, boot, money } from "./shop.js";
import { toast } from "./cart.js";
import { fieldError, onSubmit } from "./ui.js";

const root = document.querySelector("[data-kuendigen]");
if (root) {
  let D = {};
  try { D = JSON.parse(root.dataset.kuendigen); } catch {}
  const form = root.querySelector("[data-form]"), done = root.querySelector("[data-done]"), info = root.querySelector("[data-info]");
  const f = form.elements, reason = form.querySelector("[data-reason]"), date = form.querySelector("[data-date]");
  const sync = () => { reason.hidden = f.kind.value !== "ausserordentlich"; date.hidden = f.when.value !== "date"; };
  form.addEventListener("change", sync); sync();

  const loc = boot.locale || "de-DE", TZ = "Europe/Berlin";
  const day = ts => ts ? new Date(ts).toLocaleDateString(loc, { timeZone: TZ, day: "numeric", month: "long", year: "numeric" }) : "–";
  const dayTime = ts => t("{0} Uhr", new Date(ts).toLocaleString(loc, { timeZone: TZ, dateStyle: "long", timeStyle: "short" }));
  const kindName = k => k === "ausserordentlich" ? t("Außerordentliche Kündigung") : t("Ordentliche Kündigung");
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };

  const rows = c => [
    [t("Eingangsnummer"), c.id], [t("Eingegangen am"), dayTime(c.received_at)], [t("Name"), c.name], [t("E-Mail"), c.email],
    [t("Vertragsnummer"), c.ref || t("nicht angegeben")], [t("Art"), kindName(c.kind)],
    ...(c.reason ? [[t("Grund"), c.reason]] : []),
    [t("Gewünschter Zeitpunkt"), c.wish === "date" && c.wish_date ? t("zum {0}", day(c.wish_date)) : t("zum nächstmöglichen Zeitpunkt")],
    ...(c.results || []).map(x => [t("Vertragsende {0}", x.sub), day(x.end)]),
  ];
  const outcome = x => (x.already ? t("Dieser Vertrag war bereits zu diesem Termin gekündigt.")
    : x.adjusted ? t("Der gewünschte Termin liegt vor dem frühestmöglichen Ende. Deine Kündigung gilt deshalb zum {0}.", day(x.end))
    : t("Bis dahin bekommst du deine Code-Pakete wie gewohnt, danach buchen wir nichts mehr ab."))
    + (x.refund > 0 ? " " + t("Für Monate, die nicht mehr geliefert werden, erstatten wir dir anteilig {0}.", money(x.refund / 100)) : "");

  function show(c) {
    const results = Array.isArray(c.results) ? c.results : [];
    const head = el("h1", "page-title", t("Deine Kündigung ist eingegangen")); head.tabIndex = -1;
    const lead = el("p", "page-lead", t("Eingegangen am {0}. Die Bestätigung ist unterwegs an {1}.", dayTime(c.received_at), c.email));
    done.replaceChildren(head, lead);
    if (results.length) for (const x of results) {
      const box = el("div", "kd-res");
      box.append(el("p", "hint", t("Abo {0}, Vertrag {1}", x.planName || "", x.sub)), el("p", "kd-end", t("Endet am {0}", day(x.end))), el("p", "", outcome(x)));
      done.append(box);
    } else {
      const box = el("div", "kd-res");
      box.append(el("p", "kd-end", t("Wir ordnen deine Kündigung zu")), el("p", "", t("Zu diesen Angaben haben wir noch keinen laufenden Vertrag gefunden. Wir prüfen deine Kündigung von Hand und melden uns bei dir. Du musst nichts weiter tun.")));
      done.append(box);
    }
    const rec = el("div", "bon kd-rec"), list = el("dl", "ab-dl");
    rec.append(el("h2", "pd-h", t("Deine Kündigungserklärung")));
    for (const [k, v] of rows(c)) { const r = el("div"); r.append(el("dt", "", k), el("dd", "", v)); list.append(r); }
    rec.append(list);
    const acts = el("p", "kd-acts"), save = el("button", "btn btn-s", t("Bestätigung speichern")), print = el("button", "btn btn-s", t("Drucken"));
    save.type = print.type = "button";
    save.addEventListener("click", () => {
      const text = `${t("Kündigungsbestätigung")} instantcodes\n${"=".repeat(36)}\n\n${rows(c).map(r => `${r[0]}: ${r[1]}`).join("\n")}\n\n`
        + (results.length ? results.map(x => `${t("Abo {0}, Vertrag {1}", x.planName || "", x.sub)}: ${t("Endet am {0}", day(x.end))}. ${outcome(x)}`).join("\n")
          : t("Zu diesen Angaben haben wir noch keinen laufenden Vertrag gefunden. Wir prüfen deine Kündigung von Hand und melden uns bei dir. Du musst nichts weiter tun."))
        + `\n\n${t("Fragen")}: ${D.support || ""}\n${location.origin}/kuendigen\n`;
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
      a.download = `Kuendigung-${String(c.id).replace(/[^\w-]/g, "")}.txt`;
      document.body.append(a); a.click();
      setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 800);
      toast(t("Bestätigung gespeichert"));
    });
    print.addEventListener("click", () => print.blur() || window.print());
    acts.append(save, print); rec.append(acts);
    done.append(rec, el("p", "hint", t("Fragen? Schreib an {0} und nenne die Eingangsnummer {1}.", D.support || "", c.id)));
    form.hidden = true; if (info) info.hidden = true;
    const top = root.querySelector("header.page"); if (top) top.hidden = true;
    done.hidden = false;
    scrollTo({ top: 0, left: 0, behavior: "instant" });
    head.focus({ preventScroll: true });
  }

  onSubmit(form, async () => {
    for (const x of [f.name, f.email, f.reason, f.date]) fieldError(x, "");
    const d = { name: f.name.value.replace(/\s+/g, " ").trim(), email: f.email.value.trim().toLowerCase(), ref: f.ref.value.trim().toUpperCase(), kind: f.kind.value || "ordentlich", reason: f.reason.value.trim(), when: f.when.value || "asap", date: f.date.value };
    const stop = (input, text) => { fieldError(input, text); return true; };
    if (d.name.length < 2 && stop(f.name, t("Bitte gib deinen Namen an."))) return;
    if (!/^\S+@\S+\.\S+$/.test(d.email) && stop(f.email, t("Bitte gib die E-Mail-Adresse an, mit der du das Abo abgeschlossen hast."))) return;
    if (d.kind === "ausserordentlich" && d.reason.length < 3 && stop(f.reason, t("Bitte nenne den Grund für die außerordentliche Kündigung."))) return;
    if (d.when === "date" && !d.date && stop(f.date, t("Bitte wähle das Datum, zu dem du kündigen möchtest."))) return;
    const j = await api("/abo/kuendigen", { method: "POST", body: { ...d, via: D.via === "konto" && d.ref ? "konto" : "formular" } });
    if (!j || !j.cancel) throw new Error(t("Das hat gerade nicht geklappt. Bitte versuch es noch einmal."));
    show(j.cancel);
  });
}
