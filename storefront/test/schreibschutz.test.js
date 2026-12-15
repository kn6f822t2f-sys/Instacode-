// Entwicklungsmodus: Mit SHOP_READONLY=1 erreicht keine schreibende Anfrage den Shop-Server.

import { test } from "node:test";
import assert from "node:assert/strict";
import { startShop, startSite } from "./helfer/attrappe.js";

test("SHOP_READONLY=1 sperrt schreibende Anfragen", async () => {
  const shop = await startShop(), site = await startSite(shop.url, { SHOP_READONLY: "1" });
  try {
    const r = await site.get("/api/checkout", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
    assert.equal(r.status, 403);
    assert.ok(!shop.seen.some(x => x.method !== "GET"), "nichts Schreibendes beim Shop-Server");
    assert.equal((await site.get("/")).status, 200);
  } finally { await site.stop(); await shop.stop(); }
});
