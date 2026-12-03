import type { SignedProviderOfferPayload } from "@/lib/escrowAbi";
import type { ProviderOffer } from "@/types/qorelease";

const CUSTOM_OFFERS_KEY = "qorelease.customOffers";
const SIGNED_OFFERS_KEY = "qorelease.preSignedOffers";
const BIGINT_FIELDS = new Set(["pricePerUnit", "startTime", "endTime", "expiration", "nonce"]);

const API_BASE =
  (import.meta as { env?: { VITE_STATE_API_URL?: string } }).env?.VITE_STATE_API_URL?.replace(
    /\/$/,
    ""
  ) ?? "";

export function parseSignedOffersJson(
  raw: string
): Record<string, SignedProviderOfferPayload> {
  return JSON.parse(raw, (key, val) =>
    typeof val === "string" && BIGINT_FIELDS.has(key) ? BigInt(val) : val
  ) as Record<string, SignedProviderOfferPayload>;
}

export function serializeWithBigInt(value: unknown): string {
  return JSON.stringify(value, (_k, val) => (typeof val === "bigint" ? val.toString() : val));
}

export function readLocalCustomOffers(): ProviderOffer[] {
  try {
    const raw = localStorage.getItem(CUSTOM_OFFERS_KEY);
    return raw ? (JSON.parse(raw) as ProviderOffer[]) : [];
  } catch {
    return [];
  }
}

export function writeLocalCustomOffers(offers: ProviderOffer[]): void {
  try {
    localStorage.setItem(CUSTOM_OFFERS_KEY, JSON.stringify(offers));
  } catch {
    // Ignore storage quota errors
  }
}

export function readLocalSignedOffers(): Record<string, SignedProviderOfferPayload> {
  try {
    const raw = localStorage.getItem(SIGNED_OFFERS_KEY);
    return raw ? parseSignedOffersJson(raw) : {};
  } catch {
    return {};
  }
}

export function writeLocalSignedOffers(
  signedOffers: Record<string, SignedProviderOfferPayload>
): void {
  try {
    localStorage.setItem(SIGNED_OFFERS_KEY, serializeWithBigInt(signedOffers));
  } catch {
    // Ignore storage quota errors
  }
}

export async function fetchRemoteCustomOffers(): Promise<ProviderOffer[] | null> {
  try {
    const res = await fetch(`${API_BASE}/api/offers`, { cache: "no-store" });
    if (!res.ok) return null;
    const data = (await res.json()) as { offers?: ProviderOffer[] };
    return Array.isArray(data.offers) ? data.offers : null;
  } catch {
    return null;
  }
}

export async function pushRemoteCustomOffer(offer: ProviderOffer): Promise<void> {
  try {
    await fetch(`${API_BASE}/api/offers`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ offer }),
    });
  } catch {
    // Graceful fallback: localStorage already persisted the update
  }
}

export async function fetchRemoteSignedOffers(): Promise<
  Record<string, SignedProviderOfferPayload> | null
> {
  try {
    const res = await fetch(`${API_BASE}/api/signed-offers`, { cache: "no-store" });
    if (!res.ok) return null;
    const text = await res.text();
    const parsed = parseSignedOffersJson(text) as unknown as {
      signedOffers?: Record<string, SignedProviderOfferPayload>;
    };
    return parsed?.signedOffers ?? null;
  } catch {
    return null;
  }
}

export async function pushRemoteSignedOffer(
  offerKey: string,
  payload: SignedProviderOfferPayload
): Promise<void> {
  try {
    await fetch(`${API_BASE}/api/signed-offers`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: serializeWithBigInt({ offerKey, payload }),
    });
  } catch {
    // Graceful fallback: localStorage already persisted the update
  }
}
