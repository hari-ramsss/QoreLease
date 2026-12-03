import { getTursoDb } from "./_db.js";

export default async function handler(req: any, res: any) {
  try {
    const db = await getTursoDb();
    if (!db) {
      return res.status(503).json({ fallback: true, error: "TURSO_DATABASE_URL not configured" });
    }

    if (req.method === "GET") {
      const result = await db.execute(
        "SELECT offer_key, payload FROM signed_offers ORDER BY updated_at ASC"
      );
      const signedOffers: Record<string, unknown> = {};
      for (const row of result.rows) {
        try {
          signedOffers[String(row.offer_key)] = JSON.parse(String(row.payload));
        } catch {
          // Ignore malformed row
        }
      }
      return res.status(200).json({ signedOffers });
    }

    if (req.method === "POST") {
      let body: any;
      try {
        body = typeof req.body === "string" ? JSON.parse(req.body) : req.body;
      } catch {
        return res.status(400).json({ error: "Invalid JSON body" });
      }
      const offerKey = body?.offerKey;
      const payload = body?.payload;
      if (typeof offerKey !== "string" || !offerKey.trim() || !payload || typeof payload !== "object") {
        return res.status(400).json({ error: "Invalid signed offer payload" });
      }
      await db.execute({
        sql: `INSERT INTO signed_offers (offer_key, payload, updated_at)
              VALUES (?, ?, ?)
              ON CONFLICT(offer_key) DO UPDATE SET payload = excluded.payload, updated_at = excluded.updated_at`,
        args: [offerKey, JSON.stringify(payload), Date.now()],
      });
      return res.status(200).json({ ok: true, offerKey });
    }

    return res.status(405).json({ error: "Method not allowed" });
  } catch (err) {
    return res.status(500).json({
      fallback: true,
      error: err instanceof Error ? err.message : "Database error",
    });
  }
}
