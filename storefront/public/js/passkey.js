// Passkeys (Face ID, Touch ID, Windows Hello) mit der WebAuthn-Schnittstelle des Browsers, ohne Zusatzpakete.
// Optionen und Antworten im Format des Shop-Servers: Binärwerte als base64url, Antwort als JSON (wie im bisherigen Shop).
import { api, t } from "./shop.js";

const b64u = buf => { const u = new Uint8Array(buf); let s = ""; for (let i = 0; i < u.length; i++) s += String.fromCharCode(u[i]); return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); };
const ub64 = s => { s = String(s || "").replace(/-/g, "+").replace(/_/g, "/"); const b = atob(s + "===".slice((s.length + 3) % 4)), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u.buffer; };

// Passkeys gehen nur, wenn der Browser sie kann, die Seite sicher geladen ist und die Adresse zur Kennung des Shops passt.
export function pkCan(rp) {
  try {
    const h = location.hostname;
    return !!(rp && window.PublicKeyCredential && navigator.credentials && window.isSecureContext && (h === rp || h.endsWith("." + rp)));
  } catch { return false; }
}

// Knopftext nach Gerät; ohne eingebaute Prüfung (Face ID …) heißt er schlicht „Passkey“.
export async function pkLabel() {
  let uv = false;
  try { uv = await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable(); } catch {}
  const ua = navigator.userAgent || "";
  if (!uv) return t("Mit Passkey anmelden");
  return /iPhone|iPad|iPod/.test(ua) ? t("Mit Face ID anmelden") : /Macintosh/.test(ua) ? t("Mit Touch ID anmelden") : /Windows/.test(ua) ? t("Mit Windows Hello anmelden") : t("Mit Passkey anmelden");
}

// Antwort des Browsers als JSON für den Server
function toJSON(c) {
  const r = c.response, o = { id: c.id, rawId: b64u(c.rawId), type: c.type, response: { clientDataJSON: b64u(r.clientDataJSON) } };
  if (r.attestationObject) {
    o.response.attestationObject = b64u(r.attestationObject);
    try { o.response.transports = r.getTransports ? r.getTransports() : []; } catch { o.response.transports = []; }
  } else {
    o.response.authenticatorData = b64u(r.authenticatorData);
    o.response.signature = b64u(r.signature);
    o.response.userHandle = r.userHandle && r.userHandle.byteLength ? b64u(r.userHandle) : null;
  }
  return o;
}

// Ein Satz für den Kunden zu jedem Fehler (Abbruch ist kein Drama: Code per E-Mail geht immer).
export function pkMsg(x, reg) {
  const n = x && x.name;
  if (n === "NotAllowedError" || n === "AbortError") return reg ? t("Kein Passkey angelegt. Du kannst es jederzeit noch einmal versuchen.") : t("Abgebrochen. Noch kein Passkey? Melde dich mit einem Code per E-Mail an und füge ihn danach im Konto hinzu.");
  if (n === "InvalidStateError") return reg ? t("Auf diesem Gerät gibt es schon einen Passkey für dein Konto.") : t("Das hat nicht geklappt. Bitte versuch es noch einmal.");
  if (n === "SecurityError") return t("Passkeys funktionieren auf dieser Adresse nicht.");
  if (n === "NotSupportedError") return t("Dieses Gerät unterstützt keine passenden Passkeys.");
  return (x && x.message && t(x.message)) || t("Das hat nicht geklappt. Bitte versuch es noch einmal.");
}

// Anmelden ohne E-Mail-Eingabe (auffindbare Passkeys). Liefert den Nutzer vom Server.
export async function pkLogin(rp) {
  const o = await api("/auth/passkey/login/options", { method: "POST" });
  const c = await navigator.credentials.get({ publicKey: { challenge: ub64(o.challenge), rpId: o.rpId, timeout: o.timeout, userVerification: o.userVerification, allowCredentials: [] } });
  if (!c) throw Object.assign(new Error(""), { name: "NotAllowedError" });
  try { return (await api("/auth/passkey/login", { method: "POST", body: toJSON(c) })).user; }
  catch (x) {
    // Bei uns gelöschter Passkey: Browser bzw. Passwort-Manager bitten, ihn nicht mehr anzubieten.
    if (x.status === 400 && /kennen wir nicht/.test(x.message) && PublicKeyCredential.signalUnknownCredential) PublicKeyCredential.signalUnknownCredential({ rpId: rp, credentialId: c.id }).catch(() => {});
    throw x;
  }
}

// Passkey für das angemeldete Konto anlegen. Liefert die neue Liste der Passkeys.
export async function pkAdd() {
  const o = await api("/auth/passkey/register/options", { method: "POST" });
  const publicKey = { ...o, challenge: ub64(o.challenge), user: { ...o.user, id: ub64(o.user.id) }, excludeCredentials: (o.excludeCredentials || []).map(x => ({ ...x, id: ub64(x.id) })) };
  const c = await navigator.credentials.create({ publicKey });
  if (!c) throw Object.assign(new Error(""), { name: "NotAllowedError" });
  return (await api("/auth/passkey/register", { method: "POST", body: toJSON(c) })).passkeys || [];
}

// Nach dem Löschen: Browser bitten, den Passkey nicht mehr anzubieten (wo es das schon gibt).
export const pkForget = (rp, id) => { try { if (window.PublicKeyCredential && PublicKeyCredential.signalUnknownCredential) PublicKeyCredential.signalUnknownCredential({ rpId: rp, credentialId: id }).catch(() => {}); } catch {} };
