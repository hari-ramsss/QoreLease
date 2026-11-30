import { createHash } from "node:crypto";
import type { Job, NativeClient, Reservation, Slot } from "./types.ts";

/** Public Cosmos REST smart queries against the configured Native registry. */
export class CosmWasmNativeClient implements NativeClient {
  private readonly contractUrl: string;
  private readonly request: typeof fetch;

  constructor(restUrl: string, registryAddress: string, request: typeof fetch = fetch) {
    if (!/^qor1[0-9a-z]+$/.test(registryAddress)) throw new Error("invalid Native registry address");
    this.contractUrl = new URL(`/cosmwasm/wasm/v1/contract/${registryAddress}/smart/`, restUrl).href;
    this.request = request;
  }

  private async query(message: object): Promise<unknown> {
    const encoded = encodeURIComponent(Buffer.from(JSON.stringify(message)).toString("base64"));
    const response = await this.request(this.contractUrl + encoded, { signal: AbortSignal.timeout(10_000) });
    if (response.status === 404) return null;
    if (!response.ok) throw new Error(`Native registry query failed (HTTP ${response.status})`);
    return record(await response.json()).data;
  }

  async queryReservation(jobId: string): Promise<Reservation | null> {
    const data = await this.query({ reservation: { job_id: jobId } });
    if (data === null) return null;
    const row = record(data);
    const status = text(row.status).toUpperCase();
    if (status !== "ACTIVE" && status !== "FINALIZED" && status !== "RELEASED") {
      throw new Error("invalid Native reservation status");
    }
    return {
      jobId: text(row.job_id),
      providerId: text(row.provider_id),
      slotId: text(row.slot_id),
      termsHash: text(row.terms_hash),
      units: integer(row.units),
      status,
      expiresAt: integer(row.expires_at),
    };
  }

  async querySlot(providerId: string, slotId: string): Promise<Slot | null> {
    const data = await this.query({ slot: { provider_id: providerId, slot_id: slotId } });
    if (data === null) return null;
    const row = record(record(data).slot);
    if (typeof row.active !== "boolean") throw new Error("invalid Native slot status");
    return {
      providerId: text(row.provider_id),
      slotId: text(row.slot_id),
      serviceType: text(row.service_type),
      totalUnits: integer(row.total_units),
      reservedUnits: integer(row.reserved_units),
      consumedUnits: integer(row.consumed_units),
      termsHash: text(row.terms_hash),
      startTime: integer(row.start_time),
      endTime: integer(row.end_time),
      active: row.active,
    };
  }

  async queryAvailableCapacity(providerId: string, slotId: string): Promise<number> {
    return integer(await this.query({ available_capacity: { provider_id: providerId, slot_id: slotId } }));
  }

  now(): number {
    return Math.floor(Date.now() / 1000);
  }
}

function record(value: unknown): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error("invalid Native registry response object");
  }
  return value as Record<string, unknown>;
}

function text(value: unknown): string {
  if (typeof value !== "string" || value.length === 0) throw new Error("invalid Native registry string");
  return value;
}

function integer(value: unknown): number {
  const number = typeof value === "string" && /^\d+$/.test(value) ? Number(value) : value;
  if (typeof number !== "number" || !Number.isSafeInteger(number) || number < 0) {
    throw new Error("invalid or unsafe Native registry integer");
  }
  return number;
}

/**
 * Local in-memory stand-in for Native contract queries. It mirrors the query
 * surface of `qorelease-registry` (reservation / slot / available_capacity).
 * It is NOT a Diana client: live queries must use the deployed contract address
 * and a verified QoreChain SDK/RPC path.
 */
export class InMemoryNativeClient implements NativeClient {
  private reservations = new Map<string, Reservation>();
  private slots = new Map<string, Slot>();
  private clockSeconds: number;

  constructor(nowSeconds = Math.floor(Date.now() / 1000)) {
    this.clockSeconds = nowSeconds;
  }

  setClock(nowSeconds: number): void {
    this.clockSeconds = nowSeconds;
  }

  seedReservation(reservation: Reservation): void {
    this.reservations.set(reservation.jobId, { ...reservation });
  }

  seedSlot(slot: Slot): void {
    this.slots.set(`${slot.providerId}/${slot.slotId}`, { ...slot });
  }

  async queryReservation(jobId: string): Promise<Reservation | null> {
    return this.reservations.get(jobId) ?? null;
  }

  async querySlot(providerId: string, slotId: string): Promise<Slot | null> {
    return this.slots.get(`${providerId}/${slotId}`) ?? null;
  }

  async queryAvailableCapacity(providerId: string, slotId: string): Promise<number> {
    const slot = await this.querySlot(providerId, slotId);
    if (!slot || !slot.active || this.clockSeconds >= slot.endTime) return 0;
    return Math.max(0, slot.totalUnits - slot.reservedUnits - slot.consumedUnits);
  }

  now(): number {
    return this.clockSeconds;
  }
}

/** Deterministic identifiers used by the local demo and tests. */
export function fixtureJob(overrides: Partial<Job> = {}): Job {
  return {
    jobId: "0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    providerId: "provider-a",
    slotId: "slot-1",
    termsHash: "0x1111111111111111111111111111111111111111111111111111111111111111",
    serviceType: "inference-api",
    requestedUnits: 70,
    permittedUnits: 70,
    deadline: 1_800_000_000,
    ...overrides,
  };
}

export function fixtureReservation(job: Job, overrides: Partial<Reservation> = {}): Reservation {
  return {
    jobId: job.jobId,
    providerId: job.providerId,
    slotId: job.slotId,
    termsHash: job.termsHash,
    units: job.permittedUnits,
    status: "ACTIVE",
    expiresAt: job.deadline,
    ...overrides,
  };
}

export function fixtureSlot(job: Job, overrides: Partial<Slot> = {}): Slot {
  return {
    providerId: job.providerId,
    slotId: job.slotId,
    serviceType: job.serviceType,
    totalUnits: 100,
    reservedUnits: job.permittedUnits,
    consumedUnits: 0,
    termsHash: job.slotTermsHash ?? job.termsHash,
    startTime: 1_700_000_000,
    endTime: job.deadline,
    active: true,
    ...overrides,
  };
}

export function stableHash(value: unknown): string {
  return createHash("sha256").update(canonicalJson(value)).digest("hex");
}

export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record).sort();
  return `{${keys.map((key) => `${JSON.stringify(key)}:${canonicalJson(record[key])}`).join(",")}}`;
}
