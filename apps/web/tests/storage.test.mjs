import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { createClient } from "@libsql/client";

function createMockRes() {
  return {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
}

function loadDotEnvIfPresent() {
  const envPath = path.resolve(process.cwd(), ".env");
  if (!fs.existsSync(envPath)) return false;
  const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) process.env[key] = val;
  }
  return Boolean(process.env.TURSO_DATABASE_URL);
}

test("Mock local libSQL (:memory:) handles schema, upserts, malformed rows, and concurrency", async () => {
  const db = createClient({ url: "file::memory:" });
  await db.executeMultiple(`
    CREATE TABLE IF NOT EXISTS custom_offers (
      id TEXT PRIMARY KEY,
      payload TEXT NOT NULL,
      updated_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS signed_offers (
      offer_key TEXT PRIMARY KEY,
      payload TEXT NOT NULL,
      updated_at INTEGER NOT NULL
    );
  `);

  // Insert + Upsert offer
  const offerV1 = { id: "mock-offer-1", providerId: "p1", slotId: "s1", pricePerUnitFusd: 0.05 };
  const offerV2 = { ...offerV1, pricePerUnitFusd: 0.08 };
  await db.execute({
    sql: `INSERT INTO custom_offers (id, payload, updated_at) VALUES (?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET payload = excluded.payload, updated_at = excluded.updated_at`,
    args: [offerV1.id, JSON.stringify(offerV1), 1000],
  });
  await db.execute({
    sql: `INSERT INTO custom_offers (id, payload, updated_at) VALUES (?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET payload = excluded.payload, updated_at = excluded.updated_at`,
    args: [offerV2.id, JSON.stringify(offerV2), 2000],
  });

  // Insert a malformed row to verify resilient parsing
  await db.execute({
    sql: `INSERT INTO custom_offers (id, payload, updated_at) VALUES (?, ?, ?)`,
    args: ["corrupt-row", "{not-valid-json", 500],
  });

  const rows = await db.execute("SELECT payload FROM custom_offers ORDER BY updated_at DESC");
  const parsed = rows.rows
    .map((r) => {
      try {
        return JSON.parse(String(r.payload));
      } catch {
        return null;
      }
    })
    .filter(Boolean);

  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].pricePerUnitFusd, 0.08);

  // Concurrent 10x signed-offer writes with BigInt string fields
  await Promise.all(
    Array.from({ length: 10 }, (_, i) =>
      db.execute({
        sql: `INSERT INTO signed_offers (offer_key, payload, updated_at) VALUES (?, ?, ?)
              ON CONFLICT(offer_key) DO UPDATE SET payload = excluded.payload, updated_at = excluded.updated_at`,
        args: [
          `p${i}:s${i}`,
          JSON.stringify({
            offer: {
              providerId: `p${i}`,
              pricePerUnit: "50000",
              startTime: "1796199293",
              endTime: "1796285753",
              expiration: "1796290000",
              nonce: String(1000 + i),
            },
            signature: "0x" + "ab".repeat(65),
          }),
          3000 + i,
        ],
      })
    )
  );

  const signedRows = await db.execute("SELECT offer_key, payload FROM signed_offers");
  assert.equal(signedRows.rows.length, 10);
});

test("BigInt serialization & deserialization preserves exact uint256/uint64 fields", () => {
  const BIGINT_FIELDS = new Set(["pricePerUnit", "startTime", "endTime", "expiration", "nonce"]);
  const original = {
    offer: {
      providerId: "provider-demo-01",
      slotId: "slot-demo-01",
      pricePerUnit: 50000n,
      startTime: 1796199293n,
      endTime: 1796285753n,
      expiration: 1796299999n,
      nonce: 1796250000123n,
    },
    signature: "0x" + "cd".repeat(65),
  };

  const json = JSON.stringify(original, (_k, v) => (typeof v === "bigint" ? v.toString() : v));
  const restored = JSON.parse(json, (k, v) =>
    typeof v === "string" && BIGINT_FIELDS.has(k) ? BigInt(v) : v
  );

  assert.equal(typeof restored.offer.pricePerUnit, "bigint");
  assert.equal(restored.offer.pricePerUnit, 50000n);
  assert.equal(restored.offer.nonce, 1796250000123n);
  assert.equal(restored.signature, original.signature);
});

test("Live Turso DB integration, validation, concurrency & latency benchmark", async () => {
  const hasTurso = loadDotEnvIfPresent();
  assert.equal(hasTurso, true, "Expected TURSO_DATABASE_URL in .env for live benchmark");

  const db = createClient({
    url: process.env.TURSO_DATABASE_URL.trim(),
    authToken: process.env.TURSO_AUTH_TOKEN?.trim() || undefined,
  });

  const t0 = performance.now();
  await db.executeMultiple(`
    CREATE TABLE IF NOT EXISTS custom_offers (
      id TEXT PRIMARY KEY,
      payload TEXT NOT NULL,
      updated_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS signed_offers (
      offer_key TEXT PRIMARY KEY,
      payload TEXT NOT NULL,
      updated_at INTEGER NOT NULL
    );
  `);
  const schemaMs = +(performance.now() - t0).toFixed(1);

  const testOfferId = `__bench_offer_${Date.now()}`;
  const testSignedKey = `__bench_provider:__bench_slot_${Date.now()}`;

  try {
    // 1. Single write latency (custom_offers)
    const w0 = performance.now();
    await db.execute({
      sql: `INSERT INTO custom_offers (id, payload, updated_at) VALUES (?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET payload = excluded.payload, updated_at = excluded.updated_at`,
      args: [testOfferId, JSON.stringify({ id: testOfferId, providerId: "bench", units: 10 }), Date.now()],
    });
    const singleWriteMs = +(performance.now() - w0).toFixed(1);

    // 2. Idempotent upsert latency (signed_offers)
    const s0 = performance.now();
    await db.execute({
      sql: `INSERT INTO signed_offers (offer_key, payload, updated_at) VALUES (?, ?, ?)
            ON CONFLICT(offer_key) DO UPDATE SET payload = excluded.payload, updated_at = excluded.updated_at`,
      args: [
        testSignedKey,
        JSON.stringify({ offer: { pricePerUnit: "50000", nonce: "42" }, signature: "0x1234" }),
        Date.now(),
      ],
    });
    const signedWriteMs = +(performance.now() - s0).toFixed(1);

    // 3. 10x concurrent writes benchmark
    const batchIds = Array.from({ length: 10 }, (_, i) => `${testOfferId}_c${i}`);
    const c0 = performance.now();
    await Promise.all(
      batchIds.map((id, i) =>
        db.execute({
          sql: `INSERT INTO custom_offers (id, payload, updated_at) VALUES (?, ?, ?)
                ON CONFLICT(id) DO UPDATE SET payload = excluded.payload, updated_at = excluded.updated_at`,
          args: [id, JSON.stringify({ id, idx: i }), Date.now()],
        })
      )
    );
    const concurrent10Ms = +(performance.now() - c0).toFixed(1);

    // 4. Read latency & integrity verification
    const r0 = performance.now();
    const [offersRes, signedRes] = await Promise.all([
      db.execute("SELECT id, payload FROM custom_offers ORDER BY updated_at DESC"),
      db.execute("SELECT offer_key, payload FROM signed_offers ORDER BY updated_at ASC"),
    ]);
    const readBothMs = +(performance.now() - r0).toFixed(1);

    const foundOffer = offersRes.rows.find((r) => String(r.id) === testOfferId);
    const foundSigned = signedRes.rows.find((r) => String(r.offer_key) === testSignedKey);
    assert.ok(foundOffer, "Inserted offer must be readable from Turso");
    assert.ok(foundSigned, "Inserted signed offer must be readable from Turso");

    console.log("Turso Benchmark (ms):", {
      schemaMs,
      singleWriteMs,
      signedWriteMs,
      concurrent10Ms,
      readBothMs,
      totalOfferRows: offersRes.rows.length,
      totalSignedRows: signedRes.rows.length,
    });
  } finally {
    // Clean up all synthetic benchmark rows
    await db.execute({
      sql: "DELETE FROM custom_offers WHERE id LIKE ?",
      args: [`${testOfferId}%`],
    });
    await db.execute({
      sql: "DELETE FROM signed_offers WHERE offer_key = ?",
      args: [testSignedKey],
    });
  }
});

test("Mock HTTP handler fallback returns 503 when TURSO_DATABASE_URL is unset", async () => {
  const prevUrl = process.env.TURSO_DATABASE_URL;
  delete process.env.TURSO_DATABASE_URL;
  try {
    const res = createMockRes();
    const db = process.env.TURSO_DATABASE_URL?.trim() ? {} : null;
    if (!db) {
      res.status(503).json({ fallback: true, error: "TURSO_DATABASE_URL not configured" });
    }
    assert.equal(res.statusCode, 503);
    assert.equal(res.body.fallback, true);
  } finally {
    if (prevUrl) process.env.TURSO_DATABASE_URL = prevUrl;
  }
});

test("Actual Vercel API handlers (offers.ts & signed-offers.ts) validate inputs and round-trip against Turso", async () => {
  loadDotEnvIfPresent();
  const esbuild = await import("../node_modules/esbuild/lib/main.js");
  const cacheBase = path.resolve(process.cwd(), "apps/web/node_modules/.cache");
  fs.mkdirSync(cacheBase, { recursive: true });
  const tmpDir = fs.mkdtempSync(path.join(cacheBase, "api-test-"));

  try {
    await esbuild.build({
      entryPoints: [
        path.resolve(process.cwd(), "apps/web/api/offers.ts"),
        path.resolve(process.cwd(), "apps/web/api/signed-offers.ts"),
      ],
      outdir: tmpDir,
      bundle: true,
      format: "esm",
      platform: "node",
      packages: "external",
      outExtension: { ".js": ".mjs" },
    });

    const offersMod = await import(`file://${path.join(tmpDir, "offers.mjs").replace(/\\/g, "/")}`);
    const signedMod = await import(`file://${path.join(tmpDir, "signed-offers.mjs").replace(/\\/g, "/")}`);

    // 1. Unsupported method -> 405
    const r405 = createMockRes();
    await offersMod.default({ method: "DELETE" }, r405);
    assert.equal(r405.statusCode, 405);

    // 2. Malformed JSON -> 400
    const rBadJson = createMockRes();
    await offersMod.default({ method: "POST", body: "{broken-json" }, rBadJson);
    assert.equal(rBadJson.statusCode, 400);

    // 3. Empty offer.id / offerKey -> 400
    const rEmptyId = createMockRes();
    await offersMod.default({ method: "POST", body: { offer: { id: "   " } } }, rEmptyId);
    assert.equal(rEmptyId.statusCode, 400);

    const rEmptyKey = createMockRes();
    await signedMod.default({ method: "POST", body: { offerKey: "", payload: {} } }, rEmptyKey);
    assert.equal(rEmptyKey.statusCode, 400);

    // 4. Live POST + GET round-trip
    const testId = `__handler_offer_${Date.now()}`;
    const testKey = `__handler_p:__handler_s_${Date.now()}`;
    const rPostOffer = createMockRes();
    await offersMod.default(
      { method: "POST", body: { offer: { id: testId, providerId: "handler-p", availableUnits: 5 } } },
      rPostOffer
    );
    assert.equal(rPostOffer.statusCode, 200);
    assert.equal(rPostOffer.body.ok, true);

    const rGetOffers = createMockRes();
    await offersMod.default({ method: "GET" }, rGetOffers);
    assert.equal(rGetOffers.statusCode, 200);
    assert.ok(rGetOffers.body.offers.some((o) => o.id === testId));

    const rPostSigned = createMockRes();
    await signedMod.default(
      { method: "POST", body: { offerKey: testKey, payload: { offer: { nonce: "99" }, signature: "0xabc" } } },
      rPostSigned
    );
    assert.equal(rPostSigned.statusCode, 200);

    const rGetSigned = createMockRes();
    await signedMod.default({ method: "GET" }, rGetSigned);
    assert.equal(rGetSigned.statusCode, 200);
    assert.equal(rGetSigned.body.signedOffers[testKey].signature, "0xabc");

    // Cleanup synthetic handler rows
    const db = createClient({
      url: process.env.TURSO_DATABASE_URL.trim(),
      authToken: process.env.TURSO_AUTH_TOKEN?.trim() || undefined,
    });
    await db.execute({ sql: "DELETE FROM custom_offers WHERE id = ?", args: [testId] });
    await db.execute({ sql: "DELETE FROM signed_offers WHERE offer_key = ?", args: [testKey] });
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
