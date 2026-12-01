export interface DianaMetric<T> {
  value: T | null;
  status: "live" | "stale" | "unavailable";
  observedAt: string | null;
  endpoint: string;
  error: string | null;
}

export interface DianaTelemetry {
  checkedAt: string;
  network: string;
  restBase: string;
  evmRpc: string;
  metrics: Record<string, DianaMetric<unknown>>;
}

export function getDianaTelemetry(options?: {
  restBase?: string;
  evmRpc?: string;
  escrowAddress?: string;
  fetchImpl?: typeof fetch;
}): Promise<{
  telemetry: DianaTelemetry;
  raw: {
    crossvmParams: Record<string, unknown> | null;
    wasmParams: Record<string, unknown> | null;
    resources: Map<string, unknown>;
    blockHeader: Record<string, unknown> | null;
  };
}>;
