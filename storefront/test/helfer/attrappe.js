// Prüfhilfen: ein nachgebauter Shop-Server (liefert die Daten aus test/fixtures und merkt sich jede Anfrage) und
// die Website als eigener Prozess davor. So laufen die Prüfungen ohne Netz und ohne den echten Shop.

import http from "node:http";
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const fx = name => readFileSync(new URL(`../fixtures/${name}`, import.meta.url), "utf8");
const ROOT = fileURLToPath(new URL("../../", import.meta.url));

// extra(req, url, send, body, res): eigene Antworten einer Prüfung; gibt true zurück, wenn die Anfrage damit erledigt ist.
export async function startShop(extra = null) {
  const seen = [];
  const json = { "/api/catalog": fx("catalog.json"), "/api/config": fx("config.json"), "/api/stock": fx("stock.json"), "/api/trends": fx("trends.json") };
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, "http://shop");
    let body = "";
    req.on("data", c => { body += c; });
    req.on("end", () => {
      seen.push({ method: req.method, path: url.pathname, search: url.search, headers: req.headers, body });
      const send = (status, type, text) => { res.writeHead(status, { "content-type": type }); res.end(text); };
      if (extra && extra(req, url, send, body, res)) return;
      if (req.method !== "GET") return send(200, "application/json", JSON.stringify({ ok: true, echo: body }));
      if (json[url.pathname]) return send(200, "application/json", json[url.pathname]);
      if (url.pathname === "/api/i18n/en") return send(200, "application/json", JSON.stringify({ d: { "Start": "Home" } }));
      if (url.pathname.startsWith("/api/i18n/")) return send(200, "application/json", JSON.stringify({ d: {} }));
      if (url.pathname === "/api/thema") return url.searchParams.get("p") === "/gta-6" ? send(200, "application/json", fx("thema-gta-6.json")) : send(404, "application/json", "{}");
      if (url.pathname.startsWith("/api/")) return send(200, "application/json", "{}");
      send(200, "text/html; charset=utf-8", `<!doctype html><title>ALT</title><p>ALT:${url.pathname}</p>`);
    });
  });
  await new Promise(r => server.listen(0, "127.0.0.1", r));
  return { url: `http://127.0.0.1:${server.address().port}`, seen, stop: () => new Promise(r => { server.closeAllConnections(); server.close(r); }) };
}

const freePort = () => new Promise(r => { const s = http.createServer(); s.listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => r(p)); }); });

export async function startSite(shopUrl, env = {}) {
  const port = await freePort();
  const child = spawn(process.execPath, ["server.js"], { cwd: ROOT, env: { ...process.env, SHOP_READONLY: "", ...env, PORT: String(port), SHOP_ORIGIN: shopUrl, PUBLIC_BASE: "https://shop.example" }, stdio: ["ignore", "pipe", "pipe"] });
  let log = "";
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("Website startet nicht:\n" + log)), 15000);
    const on = c => { log += c; if (log.includes("läuft auf Port")) { clearTimeout(timer); resolve(); } };
    child.stdout.on("data", on); child.stderr.on("data", on);
    child.on("exit", code => { clearTimeout(timer); reject(new Error(`Website beendet (${code}):\n${log}`)); });
  });
  const base = `http://127.0.0.1:${port}`;
  return {
    base, log: () => log,
    get: (path, opts = {}) => fetch(base + path, { redirect: "manual", ...opts }),
    page: async (path, opts = {}) => { const r = await fetch(base + path, { redirect: "manual", ...opts }); return { status: r.status, headers: r.headers, text: await r.text() }; },
    stop: () => new Promise(r => { child.removeAllListeners("exit"); child.once("exit", r); child.kill(); }),
  };
}
