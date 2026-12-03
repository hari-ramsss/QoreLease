import { createClient, type Client } from "@libsql/client";

let cachedClient: Client | null = null;
let schemaReady = false;

export async function getTursoDb(): Promise<Client | null> {
  const url = process.env.TURSO_DATABASE_URL?.trim();
  if (!url) return null;

  if (!cachedClient) {
    cachedClient = createClient({
      url,
      authToken: process.env.TURSO_AUTH_TOKEN?.trim() || undefined,
    });
  }

  if (!schemaReady) {
    await cachedClient.executeMultiple(`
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
    schemaReady = true;
  }

  return cachedClient;
}
