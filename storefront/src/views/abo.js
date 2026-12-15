// Abo: /abo (Pläne und Abschluss), /abo/AB-… (Vertrag mit Lieferungen und Codes), /kuendigen (Kündigung nach § 312k BGB).
// Pläne, Verträge und Kündigungen liegen beim Shop-Server (/api/abo/…). Diese Seiten zeigen sie und schicken die
// Eingaben dorthin; bezahlt wird auf der Zahlungsseite von Stripe.

import { html, raw } from "../html.js";
import { page, crumbs, breadcrumbLd } from "./layout.js";
import { cardFace } from "./card.js";
import { icon } from "./icons.js";
import { getAboPlans, shopFetch } from "../shop.js";

const eur = (t, cents) => t.money((+cents || 0) / 100);
const eurShort = (t, cents) => eur(t, cents).replace(/[,.]00(?=\s|$)/, "");
const TZ = "Europe/Berlin";
const day = (t, ts) => ts ? new Date(ts).toLocaleDateString(t.locale, { timeZone: TZ, day: "numeric", month: "long", year: "numeric" }) : "–";
const dayTime = (t, ts) => t("{0} Uhr", new Date(ts).toLocaleString(t.locale, { timeZone: TZ, dateStyle: "long", timeStyle: "short" }));
const delivery = (cfg, t) => t((cfg.deliv && cfg.deliv.text) || "bis zu 24 Stunden");

// Laufzeit, Verlängerung und Kündigung eines Plans in Worten (months: 1, 3 oder 6).
const terms = (t, p) => {
  const n = +p.months || 1, one = n === 1;
  return {
    term: one ? t("1 Monat") : t("{0} Monate", n),
    per: one ? t("pro Monat") : t("für {0} Monate", n),
    renew: one ? t("Verlängert sich jeden Monat") : t("Verlängert sich um jeweils {0} Monate", n),
    renewLong: one ? t("Automatisch jeden Monat, bis du kündigst") : t("Automatisch um jeweils {0} Monate, bis du kündigst", n),
    cancel: one ? t("Jederzeit zum Ende des bezahlten Monats") : t("Zum Ende der ersten {0} Monate, danach jederzeit mit einem Monat Frist", n),
    charge: one ? t("Monatlich im Voraus") : t("Alle {0} Monate im Voraus", n),
  };
};
const every = (t, n) => n === 1 ? t("jeden Monat") : t("alle {0} Monate", n);
const dl = rows => html`<dl class="ab-dl">${rows.filter(Boolean).map(([k, v]) => html`<div><dt>${k}</dt><dd>${v}</dd></div>`)}</dl>`;
const faqList = list => html`<div class="faq">${list.map(([q, a]) => html`<details><summary><span>${q}</span>${icon("down")}</summary><p class="faq-a">${a}</p></details>`)}</div>`;

// E-Mail-Adresse, die der Shop-Server für diesen Besucher schon bestätigt hat (Konto oder Code an der Kasse).
async function verifiedEmail(req, res) {
  if (!req.headers.cookie) return "";
  const r = await shopFetch(req, "/api/checkout/email");
  for (const c of r.setCookie) res.append("set-cookie", c);
  return (r.data && typeof r.data.email === "string" && r.data.email) || "";
}

// ---------- /abo ----------
export async function abo(ctx, req, res) {
  const { t, cat } = ctx, cfg = cat.config;
  const data = await getAboPlans();
  const plans = ((data && data.plans) || []).filter(p => p && /^[a-z0-9-]+$/.test(p.id || "") && Array.isArray(p.items) && p.items.length);
  if (!plans.length) return null;
  const sel = plans.find(p => p.id === req.query.plan) || plans[0], T = terms(t, sel);
  const email = await verifiedEmail(req, res);
  ctx.noStore = !!email;
  const names = [...new Set(sel.items.map(i => i.name).filter(Boolean))];
  const nameList = names.length > 1 ? t("{0} und {1}", names.slice(0, -1).join(", "), names[names.length - 1]) : names[0] || "";
  const samePack = plans.every(p => JSON.stringify(p.items.map(i => [i.brand, i.a, i.every])) === JSON.stringify(sel.items.map(i => [i.brand, i.a, i.every])));
  const cards = sel.items.filter((i, n, a) => i.card && a.findIndex(x => x.brand === i.brand) === n);
  const trail = [[t("Start"), "/"], [t("Abo"), "/abo"]];
  const faq = [
    [t("Wann kommen die Codes?"), t("Das erste Paket legen wir direkt nach der Zahlung an, danach jeden Monat am selben Tag ein neues. Jede Lieferung prüfen wir kurz von Hand, damit niemand ein Abo missbrauchen kann. Das dauert {0}. Dann kommen die Codes per E-Mail und liegen zusätzlich in deinem Abo.", delivery(cfg, t))],
    [t("Wie funktioniert die Verlängerung?"), t("Jeder Plan verlängert sich automatisch um seine Laufzeit, bis du kündigst: {0}. Abgebucht wird immer zu Beginn der neuen Laufzeit, danach bekommst du eine E-Mail mit Betrag und Zeitraum.", plans.map(p => t("{0} um {1}", p.name, terms(t, p).term)).join(", "))],
    [t("Wie kann ich kündigen?"), t("Ohne Anmeldung über „Verträge hier kündigen“ oder in deinem Konto unter Abos. Ein Plan mit einem Monat Laufzeit endet zum Ende des bezahlten Monats. Pläne mit längerer Laufzeit enden frühestens nach der ersten Laufzeit. Nach einer Verlängerung kannst du jederzeit mit einem Monat Frist kündigen und bekommst nicht mehr gelieferte Monate anteilig zurück. Die Bestätigung siehst du sofort und bekommst sie per E-Mail.")],
    [t("Brauche ich ein Konto bei den Diensten?"), t("Ja. Du löst die Codes in deinem eigenen Konto beim jeweiligen Dienst ein. Das Guthaben bezahlt dort dein Abo oder deine Käufe. Amazon-Guthaben gilt für Einkäufe auf Amazon.de, nicht für die Prime-Mitgliedschaft.")],
    [t("Reicht ein Code für einen ganzen Monat beim Dienst?"), t("Das hängt von deinem Tarif beim Dienst ab. Je nach Dienst deckt ein Code einen Monat oder einen Teil davon. Restguthaben bleibt in deinem Konto beim Dienst. Was genau im Paket steckt, siehst du oben mit Betrag und Abstand.")],
    [t("Wie bezahle ich?"), t("Über Stripe mit Karte, Apple Pay, Google Pay oder Link. Der Betrag wird zu Beginn jeder Laufzeit automatisch abgebucht. Klarna und Kauf auf Rechnung gibt es für Abos nicht.")],
    [t("Kann ich das Abo widerrufen?"), t("Bis zur ersten Lieferung kannst du innerhalb von 14 Tagen widerrufen und bekommst den vollen Betrag zurück. Weil es um digitale Codes geht, erlischt das Widerrufsrecht mit der ersten Lieferung, wenn du dem beim Abschluss zugestimmt hast.")],
  ];

  const planCard = p => {
    const P = terms(t, p), on = p.id === sel.id;
    return html`<article class="ab-plan${on ? " is-on" : ""}">
    <h3 class="ab-plan-name">${p.name}</h3>
    <p class="ab-price"><b>${eurShort(t, p.price)}</b> <span>${P.per}</span></p>
    <p class="ab-eq">${p.months > 1 ? t("entspricht {0} pro Monat", eur(t, p.perMonth)) : t("monatlich kündbar")}</p>
    ${dl([
      [t("Code-Wert"), t("im Schnitt {0} pro Monat", eur(t, p.avgValue))],
      [t("Erste Laufzeit"), t("{0}, Codes im Wert von {1}", P.term, eur(t, p.termValue))],
      [t("Verlängerung"), P.renew],
      [t("Kündbar"), P.cancel],
      [t("Abbuchung"), P.charge],
    ])}
    <a class="btn${on ? "" : " btn-s"} ab-plan-btn" href="/abo?plan=${p.id}#abschluss"${on ? raw(' aria-current="true"') : ""}>${on ? t("{0} gewählt", p.name) : t("{0} wählen", p.name)}</a>
  </article>`;
  };

  const body = html`
${crumbs(t, [[t("Start"), "/"], [t("Abo")]])}
<header class="lhead">
  <h1 class="lhead-title">${t("Jeden Monat neue Codes")}</h1>
  <p class="lhead-text">${t("{0}: als Code-Paket per E-Mail. Ein fester Preis, online kündbar.", nameList)}</p>
  <ul class="facts ab-pts">
    <li>${icon("check")}<span>${t("Codes im Wert von im Schnitt {0} pro Monat", eur(t, sel.avgValue))}</span></li>
    <li>${icon("check")}<span>${t("Kündigung online, ohne Anmeldung")}</span></li>
    <li>${icon("check")}<span>${t("Keine Servicegebühr")}</span></li>
  </ul>
  <p class="ab-jump"><a class="btn btn-s" href="#plaene">${t("Pläne vergleichen")}</a></p>
</header>
${cards.length ? html`<div class="board ab-board" aria-hidden="true"><div class="row-rail">${cards.map(i => html`<span class="hang">${cardFace(i.card, { size: 148 })}</span>`)}</div></div>` : ""}

<section class="sec" id="plaene">
  <h2 class="sec-title">${t("Wähle deinen Plan")}</h2>
  <div class="ab-plans">${plans.map(planCard)}</div>
  <p class="hint ab-fine">${t("Alle Preise sind Endpreise inklusive Mehrwertsteuer, ohne Servicegebühr. Code-Wert ist der Nennwert der Codes im Paket. Abgebucht wird zu Beginn jeder Laufzeit.")}</p>
</section>

<section class="sec" id="inhalt">
  <h2 class="sec-title">${t("Das steckt drin")}</h2>
  ${samePack ? "" : html`<p class="hint">${t("Inhalt im Plan {0}", sel.name)}</p>`}
  <ul class="rows ab-items">${sel.items.map(i => html`<li class="ab-item">
    <span class="ab-item-card" aria-hidden="true">${i.card ? cardFace(i.card, { size: 56 }) : ""}</span>
    <span class="ab-item-text"><b>${i.label || i.name}</b><small>${t("{0}, Wert {1}", every(t, +i.every || 1), eur(t, i.face))}</small></span>
  </li>`)}</ul>
  <p class="hint ab-fine">${t("Du löst die Codes in deinem eigenen Konto beim jeweiligen Dienst ein. Amazon-Guthaben gilt für Einkäufe auf Amazon.de, nicht für die Prime-Mitgliedschaft. Codes mit mehreren Monaten Laufzeit kommen in passenden Abständen.")}</p>
</section>

<section class="sec">
  <h2 class="sec-title">${t("So läuft dein Abo")}</h2>
  <ol class="steps">
    <li><b>${t("Plan wählen und bezahlen")}</b><span>${t("Die Zahlung läuft über Stripe. Abgebucht wird zu Beginn jeder Laufzeit.")}</span></li>
    <li><b>${t("Jeden Monat Codes bekommen")}</b><span>${t("Wir prüfen jede Lieferung kurz und schicken dir das Paket per E-Mail. Alle Codes liegen auch in deinem Abo.")}</span></li>
    <li><b>${t("Online kündigen")}</b><span>${t("Über „Verträge hier kündigen“, ohne Anmeldung. Die Bestätigung kommt sofort.")}</span></li>
  </ol>
</section>

<section class="sec ab-co" id="abschluss" data-abo="${JSON.stringify({ plan: sel.id, email, payments: !!cfg.payments })}">
  <h2 class="sec-title">${t("Abo abschließen")}</h2>
  <nav class="chips" aria-label="${t("Plan wählen")}">${plans.map(p => html`<a class="chip" href="/abo?plan=${p.id}#abschluss"${p.id === sel.id ? raw(' aria-current="true"') : ""}>${p.name} ${eurShort(t, p.price)}</a>`)}</nav>
  <div class="bon ab-bon">
    <div class="bon-row"><span>${t("Plan")}</span><b>${sel.name}</b></div>
    <div class="bon-row"><span>${t("Preis")}</span><b>${eur(t, sel.price)}</b></div>
    <p class="bon-note">${sel.months > 1 ? t("{0}, entspricht {1} pro Monat", T.per, eur(t, sel.perMonth)) : T.per}</p>
    ${dl([
      [t("Erste Laufzeit"), t("{0} ab Zahlung", T.term)],
      [t("Verlängerung"), T.renewLong],
      [t("Kündigung"), T.cancel],
      [t("Lieferung"), t("Jeden Monat ein Code-Paket per E-Mail, nach kurzer Prüfung")],
    ])}
    <div class="bon-row bon-sum"><span>${t("Heute zu zahlen")}</span><b>${eur(t, sel.price)}</b></div>
    <p class="bon-note">${t("Endpreis inklusive Mehrwertsteuer. Keine Servicegebühr.")}</p>
  </div>

  <div class="ab-mail stack">
    <h3 class="pd-h">${t("E-Mail für dein Abo")}</h3>
    ${email ? html`<p class="msg msg-ok">${icon("check")}<span>${t("Bestätigt: {0}", email)}</span></p>` : html`
    <form class="form" data-mail novalidate>
      <div class="field">
        <label class="label" for="abMail">${t("E-Mail-Adresse")}</label>
        <input class="input" id="abMail" name="email" type="email" inputmode="email" autocomplete="email" autocapitalize="none" spellcheck="false" required aria-describedby="abMailH abMailE">
        <p class="hint" id="abMailH">${t("An diese Adresse kommen deine Codes. Wir schicken dir einen Code zur Bestätigung.")}</p>
        <p class="err" id="abMailE" role="alert"></p>
      </div>
      <button class="btn btn-s" type="submit">${t("Code senden")}</button>
    </form>
    <form class="form" data-code novalidate hidden>
      <div class="field">
        <label class="label" for="abCode">${t("Code aus der E-Mail")}</label>
        <input class="input input-code" id="abCode" name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="[0-9]{6}" required aria-describedby="abCodeH abCodeE">
        <p class="hint" id="abCodeH" data-sent></p>
        <p class="err" id="abCodeE" role="alert"></p>
      </div>
      <button class="btn btn-s" type="submit">${t("E-Mail bestätigen")}</button>
      <button class="btn-quiet" type="button" data-other>${t("Andere Adresse")}</button>
    </form>`}
  </div>

  <form class="form ab-go" data-go novalidate>
    <label class="check"><input type="checkbox" name="ok" required><span>${raw(t("Ich akzeptiere die {0} mit den Abo-Bedingungen und habe die {1} gelesen. Ich stimme zu, dass ihr vor Ablauf der Widerrufsfrist mit der Lieferung beginnt, und weiß, dass mein {2} mit der ersten Lieferung erlischt.",
      `<a href="/agb">${html`${t("AGB")}`}</a>`, `<a href="/datenschutz">${html`${t("Datenschutzerklärung")}`}</a>`, `<a href="/widerruf">${html`${t("Widerrufsrecht")}`}</a>`))}</span></label>
    <p class="err" role="alert" data-error tabindex="-1"></p>
    <button class="btn btn-go btn-wide" type="submit">${icon("lock")}<span>${t("Zahlungspflichtig abonnieren")}</span></button>
    <p class="hint">${raw(t("Weiter zur Zahlungsseite von Stripe: Karte, Apple Pay, Google Pay oder Link. Klarna gibt es für Abos nicht. Kündigen kannst du jederzeit unter {0}.", `<a href="/kuendigen">${html`${t("Verträge hier kündigen")}`}</a>`))}</p>
    <noscript><p class="msg">${icon("info")}<span>${t("Für den Abschluss braucht diese Seite JavaScript.")}</span></p></noscript>
  </form>
</section>

<section class="sec">
  <h2 class="sec-title">${t("Häufige Fragen")}</h2>
  ${faqList(faq)}
</section>`;

  return page(ctx, {
    path: "/abo", body, cls: "p-abo", modules: ["abo.js"],
    jsonld: [breadcrumbLd(trail), { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: faq.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) }],
    title: t("Abo: jeden Monat Codes für Streaming und Gaming | instantcodes"),
    description: t("Das instantcodes Abo: jeden Monat ein Paket mit Codes für {0}. Fester Preis ab {1}, online kündbar.", nameList, eurShort(t, Math.min(...plans.map(p => p.perMonth || p.price)))),
  });
}

// ---------- /abo/AB-… ----------
const SUB_STATE = { active: ["Aktiv", "pill-ok"], past_due: ["Zahlung offen", "pill-bad"], ended: ["Beendet", ""], pending: ["Zahlung wird bestätigt", "pill-wait"] };
const DELIVERY_STATE = { pending: "Wird vorbereitet", delivered: "Geliefert", skipped: "Nicht geliefert", empty: "Keine Codes" };

// Ein Vertrag mit Eckdaten und Lieferungen. Wird hier und im Konto (Reiter Abos) gezeigt.
export function subCard(ctx, s) {
  const { t } = ctx, T = terms(t, s), running = s.status === "active" || s.status === "past_due";
  const [label, cls] = s.status === "active" && s.cancel_at ? [t("Gekündigt zum {0}", day(t, s.cancel_at)), "pill-wait"] : (SUB_STATE[s.status] || [s.status, ""]).map((x, i) => (i ? x : t(x)));
  const deliveries = Array.isArray(s.deliveries) ? s.deliveries : [];
  const month = (d, open) => {
    const items = Array.isArray(d.items) ? d.items : [], n = items.length;
    const state = d.status === "delivered" && d.delivered_at ? t("geliefert am {0}", day(t, d.delivered_at)) : t(DELIVERY_STATE[d.status] || d.status);
    return html`<details class="ab-month"${open ? raw(" open") : ""}>
      <summary><span><b>${t("Monat {0}", d.month)}</b><small>${t("{0}, {1}, {2}", day(t, d.due_at), n === 1 ? t("1 Code") : t("{0} Codes", n), state)}</small></span>${icon("down")}</summary>
      ${d.status === "pending" ? html`<p class="hint">${t("Wir prüfen jede Lieferung kurz von Hand. Danach kommen die Codes per E-Mail und erscheinen hier.")}</p>` : ""}
      ${d.status === "skipped" ? html`<p class="hint">${t("Dieser Monat wurde nicht geliefert. Wir melden uns per E-Mail bei dir.")}</p>` : ""}
      <ul class="ab-codes">${items.map(i => html`<li>
        <p class="ab-code-name"><b>${i.label || i.name}</b> <small>${t("Wert {0}", eur(t, i.face))}</small></p>
        ${(Array.isArray(i.codes) ? i.codes : []).map(c => html`<div class="code"><span class="code-val">${c}</span><button class="btn btn-s" type="button" data-copy="${c}">${icon("copy")}<span>${t("Kopieren")}</span></button></div>`)}
      </li>`)}</ul>
    </details>`;
  };
  return html`<article class="ab-sub" data-status="${s.status}">
  <header class="ab-sub-head"><div><h2 class="ab-sub-name">${t("Abo {0}", s.planName || "")}</h2><p class="hint">${s.started_at ? t("seit {0}", day(t, s.started_at)) : t("neu")}</p></div><span class="pill ${cls}">${label}</span></header>
  ${s.status === "past_due" ? html`<p class="msg msg-bad">${icon("info")}<span>${t("Die letzte Abbuchung hat nicht geklappt. Bitte bezahle über den Link in unserer E-Mail. Bis dahin pausieren neue Lieferungen.")}</span></p>` : ""}
  ${dl([
    [t("Vertragsnummer"), html`<span class="ab-no">${s.id}</span>`],
    [t("Preis"), t("{0} {1}", eur(t, s.price), T.per)],
    s.next_charge && [t("Nächste Abbuchung"), t("{0}, {1}", day(t, s.next_charge), eur(t, s.price))],
    s.next_delivery && [t("Nächste Lieferung"), day(t, s.next_delivery)],
    running && !s.cancel_at && s.earliest_end && [t("Frühestens kündbar zum"), day(t, s.earliest_end)],
    s.cancel_at && s.status !== "ended" && [t("Endet am"), day(t, s.cancel_at)],
    s.status === "ended" && [t("Beendet am"), day(t, s.ended_at || s.cancel_at)],
    s.refund_due > 0 && [t("Erstattung"), t("{0} für nicht gelieferte Monate, über deine Zahlungsart", eur(t, s.refund_due))],
    s.refunded > 0 && [t("Erstattet"), eur(t, s.refunded)],
  ])}
  <h3 class="pd-h">${t("Lieferungen")}</h3>
  ${deliveries.length ? html`<div class="ab-months">${deliveries.map((d, i) => month(d, i === 0))}</div>` : html`<p class="hint">${t("Noch keine Lieferung. Das erste Paket legen wir direkt nach der Zahlung an.")}</p>`}
  ${running && !s.cancel_at ? html`<p class="ab-sub-act"><a class="btn btn-s btn-bad" href="/kuendigen?abo=${encodeURIComponent(s.id)}">${t("Abo kündigen")}</a></p>`
    : running ? html`<p class="hint">${s.cancel_requested_at ? t("Deine Kündigung ist eingegangen ({0}). Bis zum {1} läuft dein Abo normal weiter.", dayTime(t, s.cancel_requested_at), day(t, s.cancel_at)) : t("Deine Kündigung ist eingegangen. Bis zum {0} läuft dein Abo normal weiter.", day(t, s.cancel_at))}</p>` : ""}
</article>`;
}

const ABO_ID = /^AB-[A-Z0-9]{4,16}$/;
const KEY = /^[\w-]{8,64}$/;

// Kern der Vertragsseite; auch als Bruchstück abrufbar (?teil=1), damit die Seite sich selbst auffrischen kann,
// solange die Zahlung bestätigt oder eine Lieferung geprüft wird.
async function contractCore(ctx, req) {
  const { t } = ctx, id = String(req.params[0] || "").toUpperCase(), k = String(req.query.k || "");
  if (!ABO_ID.test(id)) return { status: 404 };
  const r = await shopFetch(req, `/api/abo/vertrag/${encodeURIComponent(id)}${KEY.test(k) ? "?k=" + encodeURIComponent(k) : ""}`);
  const s = r.ok && r.data && r.data.sub;
  if (!s) return { status: r.status === 404 ? 404 : 503, id };
  const email = String(r.data.email || ""), fresh = req.query.neu === "1";
  const head = s.status === "pending" ? [t("Zahlung wird bestätigt"), t("Das dauert meist nur wenige Sekunden. Bitte lass diese Seite kurz offen.")]
    : fresh && s.status === "active" ? [t("Willkommen im Abo {0}", s.planName || ""), t("Danke! Dein erstes Paket bereiten wir gerade vor. Sobald es geprüft ist, kommen die Codes an {0} und erscheinen hier.", email)]
    : [t("Dein Abo {0}", s.planName || ""), t("Alle Lieferungen und Codes an einem Ort. Die E-Mails gehen an {0}.", email)];
  const deliveries = Array.isArray(s.deliveries) ? s.deliveries : [];
  const wait = s.status === "pending" ? 2500 : deliveries.some(d => d.status === "pending") ? 20000 : 0;
  const sig = s.status + "|" + deliveries.map(d => d.status).join(",") + "|" + (s.cancel_at || "");
  const out = html`<div data-vertrag data-wait="${wait}" data-sig="${sig}">
  <header class="page ab-det-head">
    <h1 class="page-title" tabindex="-1">${head[0]}</h1>
    <p class="page-lead">${head[1]}</p>
  </header>
  <div class="page">${subCard(ctx, s)}</div>
</div>`;
  return { status: 200, id, html: out, sub: s };
}

export async function aboContract(ctx, req, res) {
  const { t } = ctx;
  ctx.noStore = true;
  res.set({ "referrer-policy": "no-referrer", "x-robots-tag": "noindex, nofollow" });
  const got = await contractCore(ctx, req);
  if (req.query.teil === "1") {
    res.set("cache-control", "no-store").status(got.status === 200 ? 200 : got.status).type("html").send(got.status === 200 ? String(got.html) : "");
    return "";
  }
  const missing = got.status !== 200;
  if (missing) ctx.status = got.status;
  const body = html`
${crumbs(t, [[t("Start"), "/"], [t("Abo"), "/abo"], [got.id || t("Vertrag")]])}
${missing ? html`<section class="page stack">
  <h1 class="page-title">${got.status === 404 ? t("Abo nicht gefunden") : t("Abo gerade nicht erreichbar")}</h1>
  <p class="page-lead">${got.status === 404 ? t("Öffne den Link aus deiner E-Mail oder melde dich an. Dann findest du dein Abo im Konto.") : t("Bitte lade die Seite gleich noch einmal.")}</p>
  <p><a class="btn btn-s" href="/konto/abos">${t("Zum Konto")}</a></p>
</section>` : got.html}
<p class="page hint">${raw(t("Fragen zum Abo? Schreib an {0}.", html`<a href="mailto:${ctx.cat.config.support || "info@instantcodes.de"}">${ctx.cat.config.support || "info@instantcodes.de"}</a>`))}</p>`;
  return page(ctx, { path: "/abo/" + (got.id || ""), body, cls: "p-abo", modules: ["abo-vertrag.js"], robots: "noindex,nofollow", title: t("Dein Abo | instantcodes"), description: t("Dein instantcodes Abo: Lieferungen, Codes und Vertragsdaten.") });
}

// ---------- /kuendigen ----------
export async function cancel(ctx, req, res) {
  const { t, cat } = ctx, support = cat.config.support || "info@instantcodes.de";
  const ref = String(req.query.abo || "").toUpperCase().replace(/[^A-Z0-9-]/g, "").slice(0, 20);
  let me = null;
  if (req.headers.cookie) { const r = await shopFetch(req, "/api/me"); for (const c of r.setCookie) res.append("set-cookie", c); me = (r.ok && r.data && r.data.user) || null; }
  ctx.noStore = !!me;
  const opt = (name, value, title, sub, on) => html`<label class="check"><input type="radio" name="${name}" value="${value}"${on ? raw(" checked") : ""}><span><b>${title}</b>${sub ? html`<br><small>${sub}</small>` : ""}</span></label>`;
  const trail = [[t("Start"), "/"], [t("Verträge hier kündigen"), "/kuendigen"]];
  const body = html`
${crumbs(t, [[t("Start"), "/"], [t("Verträge hier kündigen")]])}
<div data-kuendigen="${JSON.stringify({ via: me && ref ? "konto" : "formular", support })}">
<header class="page">
  <h1 class="page-title" tabindex="-1">${t("Verträge hier kündigen")}</h1>
  <p class="page-lead">${t("Kündige dein instantcodes Abo ohne Anmeldung. Die Bestätigung siehst du sofort hier und bekommst sie per E-Mail.")}</p>
</header>
<form class="page form stack-l" data-form novalidate>
  <fieldset class="kd-set"><legend class="pd-h">${t("Deine Angaben")}</legend>
    <div class="field"><label class="label" for="kdName">${t("Vor- und Nachname")}</label><input class="input" id="kdName" name="name" autocomplete="name" value="${(me && me.name) || ""}" required aria-describedby="kdNameE"><p class="err" id="kdNameE" role="alert"></p></div>
    <div class="field"><label class="label" for="kdMail">${t("E-Mail-Adresse")}</label><input class="input" id="kdMail" name="email" type="email" inputmode="email" autocomplete="email" autocapitalize="none" spellcheck="false" value="${(me && me.email) || ""}" required aria-describedby="kdMailH kdMailE"><p class="hint" id="kdMailH">${t("Die Adresse, mit der du das Abo abgeschlossen hast.")}</p><p class="err" id="kdMailE" role="alert"></p></div>
    <div class="field"><label class="label" for="kdRef">${t("Vertragsnummer (falls bekannt)")}</label><input class="input" id="kdRef" name="ref" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="AB-1A2B3C4D" value="${ref}" aria-describedby="kdRefH"><p class="hint" id="kdRefH">${t("Steht in jeder E-Mail zu deinem Abo.")}</p></div>
  </fieldset>
  <fieldset class="kd-set"><legend class="pd-h">${t("Art der Kündigung")}</legend>
    ${opt("kind", "ordentlich", t("Ordentliche Kündigung"), t("Zum nächstmöglichen Termin laut Vertrag."), true)}
    ${opt("kind", "ausserordentlich", t("Außerordentliche Kündigung"), t("Fristlos aus wichtigem Grund."))}
    <div class="field" data-reason hidden><label class="label" for="kdReason">${t("Grund für die außerordentliche Kündigung")}</label><textarea class="input" id="kdReason" name="reason" rows="3" maxlength="1000" aria-describedby="kdReasonE"></textarea><p class="err" id="kdReasonE" role="alert"></p></div>
  </fieldset>
  <fieldset class="kd-set"><legend class="pd-h">${t("Zeitpunkt")}</legend>
    ${opt("when", "asap", t("Zum nächstmöglichen Zeitpunkt"), "", true)}
    ${opt("when", "date", t("Zu einem bestimmten Datum"), "")}
    <div class="field" data-date hidden><label class="label" for="kdDate">${t("Datum")}</label><input class="input" id="kdDate" name="date" type="date" min="${new Date(Date.now() + 864e5).toISOString().slice(0, 10)}" aria-describedby="kdDateE"><p class="err" id="kdDateE" role="alert"></p></div>
  </fieldset>
  <div>
    <p class="err" role="alert" data-error tabindex="-1"></p>
    <button class="btn btn-go btn-wide" type="submit">${t("Jetzt kündigen")}</button>
    <p class="hint kd-fine">${t("Mit „Jetzt kündigen“ gibst du deine Kündigung ab. Du siehst die Bestätigung sofort mit Datum und Uhrzeit und bekommst sie per E-Mail.")}</p>
    <noscript><p class="msg">${icon("info")}<span>${raw(t("Ohne JavaScript erreichst du uns per E-Mail: {0}. Nenne Name, E-Mail-Adresse und Vertragsnummer.", html`<a href="mailto:${support}">${support}</a>`))}</span></p></noscript>
  </div>
</form>
<section class="page stack" data-done hidden aria-live="polite"></section>
<section class="page stack kd-info" data-info>
  <h2 class="pd-h">${t("So endet dein Abo")}</h2>
  <ul class="rows kd-rules">
    <li><b>${t("Plan mit einem Monat Laufzeit")}</b><span>${t("Zum Ende des bezahlten Monats.")}</span></li>
    <li><b>${t("Pläne mit 3 oder 6 Monaten Laufzeit")}</b><span>${t("Zum Ende der ersten Laufzeit. Nach einer Verlängerung jederzeit mit einem Monat Frist. Nicht mehr gelieferte Monate erstatten wir anteilig.")}</span></li>
    <li><b>${t("Außerordentlich")}</b><span>${t("Sofort, wenn ein wichtiger Grund vorliegt.")}</span></li>
  </ul>
  <p class="hint">${t("Bis zum Vertragsende bekommst du deine Code-Pakete wie gewohnt.")}</p>
  <p class="hint">${raw(t("Lieber per E-Mail? Schreib an {0} mit Name, E-Mail-Adresse und Vertragsnummer.", html`<a href="mailto:${support}">${support}</a>`))}</p>
</section>
</div>`;
  return page(ctx, {
    path: "/kuendigen", body, cls: "p-abo", modules: ["kuendigen.js"], jsonld: [breadcrumbLd(trail)],
    title: t("Verträge hier kündigen | instantcodes"),
    description: t("Kündige dein instantcodes Abo online und ohne Anmeldung. Die Bestätigung kommt sofort."),
  });
}
