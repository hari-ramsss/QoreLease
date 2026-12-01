import { useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { StatusBadge } from "@/components/uibrik/status-badge/status-badge";
import { DIANA_GATES } from "@/data/fixtures";
import { GATE_STATUSES } from "@/data/statuses";
import type { DianaLiveStatus, TelemetryMetric } from "@/types/qorelease";

const STORAGE_KEY = "qorelease.diana.telemetry.v1";
const METRIC_NAMES = [
  "nativeChainId", "latestHeight", "latestBlockTime", "evmChainId", "crossvmEnabled",
  "allowedTargets", "targetPins", "codeUploadPermission", "instantiatePermission",
  "circuitDisabledList", "proposal58", "activeEvmPrecompiles", "governanceVotingParams",
  "evmAuthorizationWindow",
] as const;

function readSavedSnapshot(): DianaLiveStatus | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as DianaLiveStatus;
    if (parsed.network !== "qorechain-diana" || !parsed.metrics || !parsed.checkedAt) return null;
    const metrics = Object.fromEntries(METRIC_NAMES.map((key) => {
      const item = parsed.metrics[key] as TelemetryMetric<unknown>;
      if (item.value !== null && item.value !== undefined) {
        return [key, { ...item, status: "stale", error: "Cached browser snapshot; refresh to query Diana." }];
      }
      return [key, { ...item, status: "unavailable" }];
    })) as DianaLiveStatus["metrics"];
    return { ...parsed, metrics };
  } catch {
    return null;
  }
}

function mergeMetric<T>(next: TelemetryMetric<T>, previous?: TelemetryMetric<T>): TelemetryMetric<T> {
  if (next.status === "live") return next;
  if (previous?.value !== null && previous?.value !== undefined) {
    const prevTime = previous.observedAt ? Date.parse(previous.observedAt) : 0;
    const nextTime = next.observedAt ? Date.parse(next.observedAt) : 0;
    const newer = prevTime >= nextTime ? previous : next;
    return { ...newer, status: "stale", error: next.error ?? "Latest refresh did not return this field." };
  }
  return next;
}

function mergeSnapshot(next: DianaLiveStatus, previous: DianaLiveStatus | null): DianaLiveStatus {
  if (!previous) return next;
  const metrics = Object.fromEntries(METRIC_NAMES.map((key) => [
    key,
    mergeMetric(
      next.metrics[key] as TelemetryMetric<unknown>,
      previous.metrics[key] as TelemetryMetric<unknown>,
    ),
  ])) as DianaLiveStatus["metrics"];
  return { ...next, metrics };
}

function valueText<T>(metric: TelemetryMetric<T>, format: (value: T) => string = (value) => String(value)) {
  if (metric.value === null) return "Unavailable";
  return format(metric.value);
}

function MetricStatus({ metric }: { metric: TelemetryMetric<unknown> }) {
  const config = {
    live: { label: "Live read", color: "#16a35a", icon: "dot" as const },
    stale: { label: "Stale snapshot", color: "#d97706", icon: "dot" as const },
    unavailable: { label: "Unavailable", color: "#dc2626", icon: "dot" as const },
  };
  return <StatusBadge status={metric.status} statuses={config} size="sm" />;
}

function MetricCard<T>({ title, metric, format }: {
  title: string;
  metric: TelemetryMetric<T>;
  format?: (value: T) => string;
}) {
  return (
    <div className="rounded-xl border border-border bg-card p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <p className="text-[13px] text-muted-foreground">{title}</p>
        <MetricStatus metric={metric as TelemetryMetric<unknown>} />
      </div>
      <p className="mt-2 break-words font-mono text-lg font-semibold text-foreground">{valueText(metric, format)}</p>
      <p className="mt-2 text-[11px] text-muted-foreground">
        {metric.observedAt ? (metric.status === "live" ? "Observed " : "Last success ") + new Date(metric.observedAt).toLocaleString() : metric.error ?? "No successful read yet."}
      </p>
      {metric.status !== "live" && metric.error && <p className="mt-1 text-[11px] text-amber-700 dark:text-amber-300">{metric.error}</p>}
    </div>
  );
}

function stringList(metric: TelemetryMetric<string[]>) {
  if (metric.value === null) return <p className="mt-3 text-sm text-muted-foreground">Unavailable</p>;
  if (metric.value.length === 0) return <p className="mt-3 text-sm text-muted-foreground">Live response is an empty list.</p>;
  return <ul className="mt-3 flex flex-col gap-2">{metric.value.map((item) => <li key={item} className="break-all rounded-md bg-background px-3 py-2 font-mono text-[12px] text-foreground">{item}</li>)}</ul>;
}

export function DianaNetworkPanel() {
  const [live, setLive] = useState<DianaLiveStatus | null>(() => readSavedSnapshot());
  const [loading, setLoading] = useState(false);
  const [attemptedAt, setAttemptedAt] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const fetchDiana = async () => {
    setLoading(true);
    setError(null);
    setAttemptedAt(new Date().toISOString());
    try {
      const response = await fetch("/api/diana", { cache: "no-store" });
      const payload = await response.json() as DianaLiveStatus | { error?: string };
      if (!response.ok || !("metrics" in payload)) {
        throw new Error("error" in payload ? payload.error ?? "Telemetry proxy failed." : "Invalid telemetry response.");
      }
      setLive((previous) => {
        const merged = mergeSnapshot(payload, previous);
        localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
        return merged;
      });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not reach the local telemetry proxy.");
      setLive((previous) => {
        if (!previous) return null;
        const metrics = Object.fromEntries(METRIC_NAMES.map((key) => {
          const item = previous.metrics[key] as TelemetryMetric<unknown>;
          return [key, item.value === null
            ? { ...item, status: "unavailable", error: "Local telemetry proxy unavailable." }
            : { ...item, status: "stale", error: "Local telemetry proxy unavailable; showing the last successful read." }];
        })) as DianaLiveStatus["metrics"];
        return { ...previous, metrics };
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void fetchDiana(); }, []);

  const m = live?.metrics;
  const allowedCount = m?.allowedTargets.value?.length;
  const allowedSummary = m?.allowedTargets.value === null || !m
    ? "Unavailable"
    : String(allowedCount) + " allowed targets in latest response";
  const proposal = m?.proposal58.value;
  const pins = m?.targetPins.value;
  const gov = m?.governanceVotingParams.value;

  return (
    <div className="wrap py-10">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-6">
        <div>
          <p className="t-label text-muted-foreground">QoreChain Diana · read-only telemetry</p>
          <h1 className="t-h2 mt-2 text-foreground">Observed network state and deployment gates</h1>
          <p className="mt-2 max-w-[76ch] text-sm text-muted-foreground">
            Each field comes from the local backend proxy querying a documented public endpoint. Live reads are separate from local EVM and Native tests; cached values are always marked stale.
          </p>
        </div>
        <button type="button" className="btn-secondary" onClick={() => void fetchDiana()} disabled={loading}>
          <RefreshCw className={`size-4 ${loading ? "animate-spin" : ""}`} />
          {loading ? "Refreshing…" : "Refresh Diana"}
        </button>
      </div>

      {error && <div role="alert" className="mt-4 rounded-lg border border-border bg-card px-4 py-3 text-[13px] text-muted-foreground">Local proxy error: {error}. Any displayed old values are stale.</div>}
      <p className="mt-3 text-[12px] text-muted-foreground">Latest query attempt: {attemptedAt ? new Date(attemptedAt).toLocaleString() : "Not started"} · Snapshot query time: {live?.checkedAt ?? "No successful proxy response"}</p>

      {m ? (
        <>
          <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <MetricCard title="Native chain ID" metric={m.nativeChainId} />
            <MetricCard title="Latest Native block" metric={m.latestHeight} />
            <MetricCard title="EVM chain ID" metric={m.evmChainId} />
            <MetricCard title="Latest block time" metric={m.latestBlockTime} />
            <MetricCard title="Cross-VM enabled" metric={m.crossvmEnabled} format={(value) => value ? "true" : "false"} />
            <MetricCard title="Allowlisted target count" metric={m.allowedTargets} format={(value) => String(value.length)} />
            <MetricCard title="Native code upload permission" metric={m.codeUploadPermission} />
            <MetricCard title="Native instantiate permission" metric={m.instantiatePermission} />
            <MetricCard title="Proposal #58 status" metric={m.proposal58} format={(value) => value.status} />
            <MetricCard title="Active EVM precompiles" metric={m.activeEvmPrecompiles} format={(value) => String(value.length)} />
            <MetricCard title="Authorization window for product escrow" metric={m.evmAuthorizationWindow} format={(value) => value.open === true ? "Open" : value.open === false ? "Closed" : "Response received; inspect details"} />
            <MetricCard title="Governance minimum deposit" metric={m.governanceVotingParams} format={(value) => {
              const deposit = (value.min_deposit as { amount?: string; denom?: string }[] | undefined)?.[0];
              return deposit ? deposit.amount + " " + deposit.denom : "Not returned";
            }} />
          </div>

          <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="rounded-xl border border-border bg-card p-5">
              <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="t-h3 text-foreground">Allowlisted targets</h2><MetricStatus metric={m.allowedTargets} /></div>
              <p className="mt-1 text-[12px] text-muted-foreground">{allowedSummary}. This list is live chain state, not a product deployment claim.</p>
              {stringList(m.allowedTargets)}
            </div>
            <div className="rounded-xl border border-border bg-card p-5">
              <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="t-h3 text-foreground">Cross-VM code pins</h2><MetricStatus metric={m.targetPins} /></div>
              {pins == null ? <p className="mt-3 text-sm text-muted-foreground">Unavailable</p> : <ul className="mt-3 flex flex-col gap-2">{pins.map((pin, index) => <li key={String(pin.target ?? index)} className="break-all rounded-md bg-background px-3 py-2 font-mono text-[12px] text-foreground">{String(pin.target)} · code {String(pin.code_id)} · history {String(pin.history_len)}</li>)}</ul>}
            </div>
            <div className="rounded-xl border border-border bg-card p-5">
              <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="t-h3 text-foreground">Circuit breaker disabled messages</h2><MetricStatus metric={m.circuitDisabledList} /></div>
              {stringList(m.circuitDisabledList)}
            </div>
            <div className="rounded-xl border border-border bg-card p-5">
              <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="t-h3 text-foreground">Active EVM precompiles</h2><MetricStatus metric={m.activeEvmPrecompiles} /></div>
              {stringList(m.activeEvmPrecompiles)}
              <p className="mt-3 text-[12px] text-muted-foreground">Authorization-window endpoint: <code>/qorechain/pqc/v1/evm_window/&lt;address&gt;</code>. No product escrow address is deployed/configured, so its window cannot be queried.</p>
            </div>
          </div>

          <div className="mt-6 rounded-xl border border-border bg-card p-5">
            <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="t-h3 text-foreground">Proposal #58 · historical staking-probe upload</h2><MetricStatus metric={m.proposal58} /></div>
            <p className="mt-2 text-sm text-foreground">{proposal?.status ?? "Unavailable"}{proposal?.reason ? " · " + proposal.reason : ""}</p>
            <p className="mt-1 text-[12px] text-muted-foreground">Proposal #58 concerned the preserved staking probe, not the QoreLease product registry Wasm. It was rejected; no product code was uploaded.</p>
            {gov && <details className="mt-3"><summary className="cursor-pointer text-[13px] text-muted-foreground">Inspect live governance parameters</summary><pre className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap break-all rounded-md bg-background p-3 text-[11px] text-muted-foreground">{JSON.stringify(gov, null, 2)}</pre></details>}
          </div>
        </>
      ) : (
        <div className="mt-6 rounded-xl border border-border bg-card p-6 text-sm text-muted-foreground">No network snapshot is stored. Start the provider-adapter demo server and refresh to query the official public endpoints.</div>
      )}

      <div className="mt-6 rounded-xl border border-border bg-card p-5">
        <p className="t-label text-muted-foreground">Local artifact, separate from Diana state</p>
        <p className="mt-2 font-mono text-sm font-semibold text-foreground">Product registry Wasm · 280,841 bytes · SHA-256 d51f1659939935a595b22fe06bc58d86af5c278ec99062bdf8114561fb0b9fe8</p>
        <p className="mt-1 text-[12px] text-muted-foreground">Built with pinned cosmwasm/optimizer image; this is not the historical staking-probe artifact and has not been uploaded to Diana.</p>
      </div>

      <div className="mt-8 rounded-xl border border-border bg-card p-6">
        <div className="border-b border-border pb-4"><p className="t-label text-muted-foreground">Readiness checklist</p><h2 className="t-h3 mt-1 text-foreground">Diana feasibility and deployment gates</h2></div>
        <div className="mt-4 flex flex-col gap-3">
          {DIANA_GATES.map((gate) => (
            <div key={gate.id} className="flex flex-col gap-2 rounded-lg border border-border bg-background p-4 sm:flex-row sm:items-center sm:justify-between">
              <div><div className="flex items-center gap-2.5"><span className="font-mono text-[13px] font-semibold text-foreground">{gate.id}</span><span className="font-medium text-foreground">{gate.name}</span></div><p className="mt-1 text-[13px] text-muted-foreground">{gate.summary}</p></div>
              <StatusBadge status={gate.status} statuses={GATE_STATUSES} size="sm" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
