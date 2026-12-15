// Kleine Helfer für Formulare und Blätter. Alle Seiten benutzen dieselben.

// Knopf während einer Anfrage sperren und Ladezeichen zeigen.
export const busy = (btn, on) => { if (!btn) return; btn.classList.toggle("is-busy", on); btn.disabled = on; btn.setAttribute("aria-busy", on ? "true" : "false"); };

// Fehlertext unter einem Feld zeigen (oder mit "" wieder entfernen). Das Feld braucht aria-describedby auf ein .err-Element.
export function fieldError(input, text) {
  const ids = (input.getAttribute("aria-describedby") || "").split(/\s+/).filter(Boolean);
  const box = ids.map(id => document.getElementById(id)).find(el => el && el.classList.contains("err")) || document.getElementById(ids[0] || "");
  if (text) input.setAttribute("aria-invalid", "true"); else input.removeAttribute("aria-invalid");
  if (box) box.textContent = text || "";
  if (text) input.focus();
}

// <dialog class="sheet"> öffnen; schließt bei Tipp auf den Hintergrund und über [data-close].
export function openSheet(dialog) {
  if (!dialog || dialog.open) return;
  if (!dialog.dataset.wired) {
    dialog.dataset.wired = "1";
    dialog.addEventListener("click", e => { if (e.target === dialog || e.target.closest("[data-close]")) dialog.close(); });
  }
  dialog.showModal();
}

// Text in die Zwischenablage legen; meldet true, wenn es geklappt hat.
export async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { return false; }
}

// Formular absenden, ohne die Seite neu zu laden: sperrt den Knopf, fängt Fehler ab und zeigt sie in [data-error].
export function onSubmit(form, handler) {
  form.addEventListener("submit", async e => {
    e.preventDefault();
    const btn = e.submitter || form.querySelector("[type=submit]"), out = form.querySelector("[data-error]");
    if (btn && btn.classList.contains("is-busy")) return;
    if (out) out.textContent = "";
    busy(btn, true);
    try { await handler(new FormData(form), e); }
    catch (err) { if (out) { out.textContent = err.message; out.focus?.(); } else throw err; }
    finally { busy(btn, false); }
  });
}
