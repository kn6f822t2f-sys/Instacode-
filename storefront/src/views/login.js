// Anmelden: /login (E-Mail, dann Code aus der E-Mail; Passkey; Passwort nur als zweiter Weg wie im Shop),
// /verifizieren (Code für eine schon angefragte Adresse) und /passwort (neues Passwort über den Link aus der E-Mail).
// Angemeldet wird beim Shop-Server (/api/auth/…); diese Seiten zeigen nur die Formulare, public/js/login.js schickt sie ab.

import { html, raw } from "../html.js";
import { page } from "./layout.js";
import { icon } from "./icons.js";
import { shopFetch } from "../shop.js";

// Rücksprung nach der Anmeldung: nur Pfade dieser Seite (kein „//fremde.seite“, kein Backslash, keine Anmeldeseiten).
const AUTH_PATH = /^\/(login|verifizieren|passwort)(\/|\?|$)/;
export function safeNext(v) {
  const s = String(v || "");
  return /^\/(?![\/\\])[\w\-/?=&%.~+:,]*$/.test(s) && s.length <= 300 && !AUTH_PATH.test(s) ? s : "/konto";
}
// ?next= (diese Website) oder ?r= (wie bisher im Shop, z. B. von der Bestellseite und aus E-Mails)
export const nextOf = req => safeNext(req.query.next || req.query.r);

// Wer ist angemeldet? Reicht neue Cookies des Shop-Servers an den Browser weiter. null = niemand, undefined = Shop nicht erreichbar.
export async function whoami(req, res) {
  if (!req.headers.cookie) return null;
  const r = await shopFetch(req, "/api/me");
  for (const c of r.setCookie) res.append("set-cookie", c);
  if (r.status >= 500) return undefined;
  return (r.ok && r.data && r.data.user) || null;
}

// Fehlermeldung aus der Adresse (Rücksprung von einer Anbieter-Anmeldung): nur als Text, gekürzt.
const urlMsg = v => String(v || "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, 160);

const legal = t => html`<p class="hint ac-legal">${raw(t("Es gelten unsere {0}. Wie wir mit deinen Daten umgehen, steht in der {1}.", html`<a href="/agb">${t("AGB")}</a>`, html`<a href="/datenschutz">${t("Datenschutzerklärung")}</a>`))}</p>`;

function authPage(ctx, { path, title, lead, body, robotsTitle }) {
  const { t } = ctx;
  ctx.noStore = true;
  return page(ctx, {
    path, title: robotsTitle || t("{0} | instantcodes", title), description: lead, robots: "noindex,nofollow",
    cls: "p-konto p-auth", modules: ["login.js"],
    body: html`<section class="page ac-auth" aria-labelledby="acTitle">
  <header class="ac-head">
    <span class="ac-badge" aria-hidden="true">${icon("user")}</span>
    <h1 class="page-title" id="acTitle" tabindex="-1">${title}</h1>
    <p class="page-lead">${lead}</p>
  </header>
  ${body}
</section>`,
  });
}

// ---------- /login und /verifizieren ----------
export async function login(ctx, req, res) {
  const { t, cat } = ctx, a = cat.config.auth || {};
  const next = nextOf(req), verify = req.path === "/verifizieren", reg = !verify && req.query.m === "reg";
  const me = await whoami(req, res);
  if (me) { res.redirect(302, me.needsEmail ? "/konto/email?r=" + encodeURIComponent(next) : next); return ""; }
  const err = urlMsg(req.query.fehler);
  const keep = q => (q ? "?" + q : "") + (next !== "/konto" ? (q ? "&" : "?") + "next=" + encodeURIComponent(next) : "");
  // Anbieter-Anmeldungen (Apple, Google …) nur, wenn der Shop sie eingeschaltet hat. Im Shop sind sie derzeit alle aus.
  const PROV = { apple: "Apple", google: "Google", paypal: "PayPal", microsoft: "Microsoft", discord: "Discord", twitch: "Twitch", steam: "Steam", amazon: "Amazon" };
  const prov = Object.keys(PROV).filter(p => a[p] === true);
  const conf = { next, pk: typeof a.passkey === "string" ? a.passkey : "", mode: verify ? "verify" : reg ? "reg" : "login", pw: !reg };
  const title = verify ? t("E-Mail bestätigen") : reg ? t("Konto erstellen") : t("Anmelden");
  const lead = verify ? t("Gib den 6-stelligen Code aus unserer E-Mail ein. Schau auch im Spam-Ordner nach.")
    : reg ? t("Bestellungen und Codes an einem Ort. Ein Passwort brauchst du nicht: Wir schicken dir einen Code per E-Mail.")
    : t("Ohne Passwort: Wir schicken dir einen Code per E-Mail. Neu hier? Dein Konto entsteht beim ersten Anmelden.");

  const body = html`
<div class="ac-login" data-login="${JSON.stringify(conf)}">
  ${err ? html`<p class="msg msg-bad" role="alert">${icon("info")}<span>${err}</span></p>` : ""}
  ${req.query.abgemeldet === "1" ? html`<p class="msg msg-ok" role="status">${icon("check")}<span>${t("Du bist abgemeldet.")}</span></p>` : ""}
  ${req.query.geloescht === "1" ? html`<p class="msg msg-ok" role="status">${icon("check")}<span>${t("Dein Konto ist gelöscht.")}</span></p>` : ""}
  <div class="ac-quick" data-quick hidden>
    <button class="btn btn-wide ac-pk" type="button" data-pk-login>${icon("key")}<span data-pk-label>${t("Mit Passkey anmelden")}</span></button>
    <p class="err" id="acPkE" role="alert" data-pk-err></p>
  </div>
  ${prov.length ? html`<div class="ac-prov">${prov.map(p => html`<a class="btn btn-wide" href="/auth/${p}?r=${encodeURIComponent(next)}">${t("Mit {0} fortfahren", PROV[p])}</a>`)}</div>` : ""}
  <p class="ac-or" data-or hidden><span>${t("oder mit E-Mail")}</span></p>

  <form class="form" data-step="mail" novalidate>
    ${reg ? html`<div class="field">
      <label class="label" for="acName">${t("Name (freiwillig)")}</label>
      <input class="input" id="acName" name="name" autocomplete="name" maxlength="80" enterkeyhint="next">
    </div>` : ""}
    <div class="field">
      <label class="label" for="acMail">${t("E-Mail-Adresse")}</label>
      <input class="input" id="acMail" name="email" type="email" inputmode="email" autocomplete="email" autocapitalize="none" spellcheck="false" enterkeyhint="send" placeholder="${t("deine@email.de")}" required aria-describedby="acMailE">
      <p class="err" id="acMailE" role="alert"></p>
    </div>
    ${conf.pw ? html`<div class="field" data-pw hidden>
      <label class="label" for="acPw">${t("Passwort")}</label>
      <input class="input" id="acPw" name="password" type="password" autocomplete="current-password" aria-describedby="acPwE">
      <p class="err" id="acPwE" role="alert"></p>
    </div>` : ""}
    <p class="msg msg-ok" data-mail-msg role="status" hidden></p>
    <button class="btn btn-go btn-wide" type="submit" data-mail-go>${t("Code senden")}</button>
    ${conf.pw ? html`<div class="ac-alt">
      <button class="btn btn-s btn-quiet" type="button" data-pw-toggle aria-expanded="false">${t("Mit Passwort anmelden")}</button>
      <button class="btn btn-s btn-quiet" type="button" data-forgot hidden>${t("Passwort vergessen?")}</button>
    </div>` : ""}
  </form>

  <form class="form" data-step="code" novalidate hidden>
    <p class="msg msg-ok" role="status">${icon("mail")}<span data-sent></span></p>
    <div class="field">
      <label class="label" for="acCode">${t("Code aus der E-Mail")}</label>
      <input class="input input-code" id="acCode" name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="40" enterkeyhint="done" required aria-describedby="acCodeH acCodeE">
      <p class="hint" id="acCodeH">${t("6 Ziffern, 15 Minuten gültig. Schau auch im Spam-Ordner nach.")}</p>
      <p class="err" id="acCodeE" role="alert"></p>
    </div>
    <button class="btn btn-go btn-wide" type="submit">${verify ? t("Bestätigen") : t("Anmelden")}</button>
    <div class="ac-alt">
      <button class="btn btn-s btn-quiet" type="button" data-resend>${t("Code erneut senden")}</button>
      <button class="btn btn-s btn-quiet" type="button" data-other>${t("Andere E-Mail-Adresse")}</button>
    </div>
  </form>
  <noscript><p class="msg">${icon("info")}<span>${t("Zum Anmelden braucht diese Seite JavaScript.")}</span></p></noscript>
</div>
<nav class="ac-swap" aria-label="${t("Anmelden oder Konto erstellen")}">
  ${reg ? html`<p>${t("Schon ein Konto?")} <a class="link" href="/login${keep("")}">${t("Anmelden")}</a></p>`
    : html`<p>${t("Noch kein Konto?")} <a class="link" href="/login${keep("m=reg")}">${t("Konto erstellen")}</a></p>`}
</nav>
${legal(t)}`;
  return authPage(ctx, { path: verify ? "/verifizieren" : reg ? "/login?m=reg" : "/login", title, lead, body });
}

// ---------- /passwort?t=… ----------
const RESET = /^[\w-]{16,128}$/, RESET_COOKIE = "ic_pwt";
export async function password(ctx, req, res) {
  const { t } = ctx, q = req.query.t;
  // Der Schlüssel aus der E-Mail darf nicht in der Adresse bleiben: Statistik- und Werbewerkzeuge lesen sie mit.
  // Darum einmal in ein Cookie nur für diese Seite (30 Minuten, so lange gilt der Link) und ohne ?t= weiter.
  if (q != null && RESET.test(String(q))) {
    res.cookie(RESET_COOKIE, String(q), { httpOnly: true, sameSite: "lax", secure: req.secure, path: "/passwort", maxAge: 30 * 60e3 });
    const hl = /^[a-z]{2}$/.test(String(req.query.hl || "")) ? "?hl=" + req.query.hl : "";
    res.set("cache-control", "no-store").redirect(302, "/passwort" + hl);
    return "";
  }
  const c = q == null ? /(?:^|;\s*)ic_pwt=([\w-]{16,128})(?:;|$)/.exec(req.headers.cookie || "") : null;
  const token = c ? c[1] : "", ok = !!token;
  const body = ok ? html`
<form class="form" data-reset="${token}" novalidate>
  <div class="field">
    <label class="label" for="acNp1">${t("Neues Passwort")}</label>
    <input class="input" id="acNp1" name="pw" type="password" autocomplete="new-password" minlength="8" required aria-describedby="acNp1H acNp1E">
    <p class="hint" id="acNp1H">${t("Mindestens 8 Zeichen.")}</p>
    <p class="err" id="acNp1E" role="alert"></p>
  </div>
  <div class="field">
    <label class="label" for="acNp2">${t("Passwort wiederholen")}</label>
    <input class="input" id="acNp2" name="pw2" type="password" autocomplete="new-password" required aria-describedby="acNp2E">
    <p class="err" id="acNp2E" role="alert"></p>
  </div>
  <p class="err" role="alert" data-error tabindex="-1"></p>
  <button class="btn btn-go btn-wide" type="submit">${t("Passwort speichern")}</button>
  <noscript><p class="msg">${icon("info")}<span>${t("Zum Speichern braucht diese Seite JavaScript.")}</span></p></noscript>
</form>
<section class="stack" data-reset-done hidden>
  <p class="msg msg-ok" role="status">${icon("check")}<span>${t("Passwort gespeichert. Aus Sicherheitsgründen bist du jetzt überall abgemeldet.")}</span></p>
  <a class="btn btn-go btn-wide" href="/login">${t("Zur Anmeldung")}</a>
</section>`
    : html`<a class="btn btn-go btn-wide" href="/login">${t("Zur Anmeldung")}</a>`;
  return authPage(ctx, {
    path: "/passwort", body,
    title: ok ? t("Neues Passwort") : t("Link unvollständig"),
    lead: ok ? t("Lege ein neues Passwort für dein Konto fest.") : t("Diesem Link fehlt der Sicherheitsschlüssel. Fordere auf der Anmeldeseite unter „Passwort vergessen?“ einen neuen Link an."),
  });
}
