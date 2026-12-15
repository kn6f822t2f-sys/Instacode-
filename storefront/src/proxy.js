// Durchreichen an den Shop-Server: alles, was diese Website nicht selbst ausliefert (API, Kasse, Konto, Admin,
// Webhooks, Bilder). Der Datenstrom wird unverändert weitergegeben – wichtig für die Signaturprüfung der
// Stripe-Webhooks, die den rohen Inhalt braucht.

import http from "node:http";
import https from "node:https";
import { SHOP_ORIGIN, SHOP_HOST } from "./shop.js";

const target = new URL(SHOP_ORIGIN);
const lib = target.protocol === "https:" ? https : http;
const agent = new lib.Agent({ keepAlive: true, maxSockets: 64 });

// Kopfzeilen, die nur für eine einzelne Verbindung gelten und nicht weitergereicht werden.
const HOP = new Set(["connection", "keep-alive", "proxy-authenticate", "proxy-authorization", "te", "trailer", "transfer-encoding", "upgrade", "host"]);

// Entwicklung: SHOP_READONLY=1 lässt nur lesende Anfragen durch. So kann beim Ausprobieren nichts im echten Shop
// landen (keine Bestellung, keine E-Mail, kein Zähler).
const READONLY = process.env.SHOP_READONLY === "1";

export function proxy(req, res) {
  if (READONLY && req.method !== "GET" && req.method !== "HEAD") {
    res.writeHead(403, { "content-type": "application/json; charset=utf-8" });
    return res.end(JSON.stringify({ error: "Entwicklungsmodus: Schreibende Anfragen an den Shop-Server sind gesperrt (SHOP_READONLY=1)." }));
  }
  const headers = {};
  for (const [k, v] of Object.entries(req.headers)) if (!HOP.has(k)) headers[k] = v;
  headers.host = SHOP_HOST;
  // Die Besucher-Adresse bleibt, wie sie von Railway kam: Der Shop-Server zählt Versuche je Adresse
  // („trust proxy“ = 1) und darf nicht alle Besucher für denselben halten. Deshalb hier nichts anhängen.
  if (!headers["x-forwarded-for"] && req.socket.remoteAddress) headers["x-forwarded-for"] = req.socket.remoteAddress;
  headers["x-forwarded-proto"] = req.headers["x-forwarded-proto"] || "https";
  headers["x-forwarded-host"] = req.headers["x-forwarded-host"] || req.headers.host || SHOP_HOST;

  const up = lib.request({
    protocol: target.protocol, hostname: target.hostname, port: target.port || (target.protocol === "https:" ? 443 : 80),
    method: req.method, path: req.originalUrl || req.url, headers, agent, servername: target.protocol === "https:" ? SHOP_HOST : undefined,
  }, upRes => {
    const out = {};
    for (const [k, v] of Object.entries(upRes.headers)) if (!HOP.has(k)) out[k] = v;
    res.writeHead(upRes.statusCode || 502, out);
    upRes.pipe(res);
  });
  up.setTimeout(120e3, () => up.destroy(new Error("Zeitüberschreitung")));
  up.on("error", err => {
    console.error("[proxy]", req.method, String(req.url).replace(/([?&](?:k|key|token|t)=)[^&]*/gi, "$1…"), err.message);
    if (res.headersSent) return res.destroy();
    res.writeHead(502, { "content-type": "application/json; charset=utf-8" });
    res.end(JSON.stringify({ error: "Der Shop ist gerade nicht erreichbar. Bitte versuch es gleich noch einmal." }));
  });
  res.on("close", () => { if (!res.writableEnded) up.destroy(); });
  req.pipe(up);
}
