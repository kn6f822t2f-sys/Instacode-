// Listen: Sortierung sofort anwenden, Suche beim Tippen.
document.querySelectorAll("[data-autosubmit] select").forEach(s => s.addEventListener("change", () => s.form.submit()));

const input = document.querySelector("[data-search]"), box = document.querySelector("[data-results]");
if (input && box) {
  let timer, last = input.value.trim(), ctl;
  input.addEventListener("input", () => {
    clearTimeout(timer);
    timer = setTimeout(async () => {
      const q = input.value.trim();
      if (q === last) return;
      last = q;
      ctl && ctl.abort(); ctl = new AbortController();
      try {
        const r = await fetch("/suche?teil=1&q=" + encodeURIComponent(q), { signal: ctl.signal });
        if (!r.ok) return;
        box.innerHTML = await r.text();
        history.replaceState(null, "", q ? "/suche?q=" + encodeURIComponent(q) : "/suche");
      } catch {}
    }, 180);
  });
}
