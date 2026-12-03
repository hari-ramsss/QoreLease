import { getTursoDb } from "./_db.js";

export default async function handler(req: any, res: any) {
  try {
    const db = await getTursoDb();
    if (!db) {
      return res.status(503).json({ fallback: true, error: "TURSO_DATABASE_URL not configured" });
    }

    if (req.method === "GET") {
      const result = await db.execute(
        "SELECT payload FROM custom_offers ORDER BY updated_at DESC"
      );
      const offers = result.rows
        .map((row) => {
          try {
            return JSON.parse(String(row.payload));
          } catch {
            return null;
          }
        })
        .filter(Boolean);
      return res.status(200).json({ offers });
    }

    if (req.method === "POST") {
      let body: any;
      try {
        body = typeof req.body === "string" ? JSON.parse(req.body) : req.body;
      } catch {
        return res.status(400).json({ error: "Invalid JSON body" });
      }
      const offer = body?.offer;
      if (!offer || typeof offer.id !== "string" || !offer.id.trim()) {
        return res.status(400).json({ error: "Invalid offer payload" });
      }
      await db.execute({
        sql: `INSERT INTO custom_offers (id, payload, updated_at)
              VALUES (?, ?, ?)
              ON CONFLICT(id) DO UPDATE SET payload = excluded.payload, updated_at = excluded.updated_at`,
        args: [offer.id, JSON.stringify(offer), Date.now()],
      });
      return res.status(200).json({ ok: true, id: offer.id });
    }

    return res.status(405).json({ error: "Method not allowed" });
  } catch (err) {
    return res.status(500).json({
      fallback: true,
      error: err instanceof Error ? err.message : "Database error",
    });
  }
}
