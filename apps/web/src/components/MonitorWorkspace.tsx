import { useMemo } from "react";
import { EventFeed, type FeedEvent } from "@/components/uibrik/event-feed/event-feed";
import { StatusBadge } from "@/components/uibrik/status-badge/status-badge";
import { JOB_STATUSES } from "@/data/statuses";
import type { SimJob } from "@/types/qorelease";

interface MonitorWorkspaceProps {
  jobs: SimJob[];
}

const BASELINE_EVENTS: FeedEvent[] = [
  {
    title: "Monitor A · EIP-712 Signed",
    detail: "invoice-extraction-v1 · 70/70 delivered · p95 310 ms",
    value: "23.80 fUSD",
  },
  {
    title: "Monitor B · EIP-712 Signed",
    detail: "Quorum 2/2 matched · slaBreached = false",
    value: "Quorum OK",
  },
  {
    title: "0x0901 Bridge Settlement",
    detail: "CosmWasm SettleReservation · 70,000 uQOR released",
    value: "+70k uQOR",
  },
  {
    title: "Overbook Guard Triggered",
    detail: "50u request against 30u free · EVM reverted",
    value: "0.00 fUSD",
  },
];

export function MonitorWorkspace({ jobs }: MonitorWorkspaceProps) {
  const feedEvents = useMemo<FeedEvent[]>(() => {
    if (jobs.length === 0) return BASELINE_EVENTS;
    const jobEvents: FeedEvent[] = [];
    for (const j of jobs) {
      if (j.state === "settled") {
        jobEvents.push({
          title: `${j.archetype} · ${j.slaBreached ? "SLA Breach Settled" : "Clean Settlement"}`,
          detail: `${j.deliveredUnits}/${j.units} units · p95 ${j.observedP95Ms} ms`,
          value: `${j.providerPaidFusd.toFixed(2)} fUSD`,
        });
      } else {
        jobEvents.push({
          title: `${j.archetype} · Reserved via 0x0901`,
          detail: `${j.units} units · ${j.bondLockedUqor.toLocaleString()} uQOR bonded`,
          value: `${j.totalEscrowFusd.toFixed(2)} fUSD`,
        });
      }
    }
    return [...jobEvents, ...BASELINE_EVENTS];
  }, [jobs]);

  return (
    <div className="wrap py-10">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-6">
        <div>
          <p className="t-label text-muted-foreground">
            Dual-Monitor Attestation
          </p>
          <h1 className="t-h2 mt-2 text-foreground">
            Independent EIP-712 observers &amp; settlement feed
          </h1>
        </div>
        <StatusBadge
          status="quorum"
          statuses={{
            quorum: {
              label: "2-of-2 Quorum Required",
              color: "#0f52ba",
              icon: "dot",
            },
          }}
          size="md"
        />
      </div>

      <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Left: Monitor Nodes & Derived SLA Rule */}
        <div className="flex flex-col gap-6 lg:col-span-7">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-border bg-card p-5">
              <div className="flex items-center justify-between">
                <span className="t-label text-muted-foreground">Monitor A</span>
                <StatusBadge
                  status="active"
                  statuses={{
                    active: { label: "Signer Ready", color: "#16a35a", icon: "dot" },
                  }}
                  size="sm"
                />
              </div>
              <p className="mt-3 font-mono text-sm font-medium text-foreground">
                0x70997970C51812dc3A010C7d01b50e0d17dc79C8
              </p>
              <p className="mt-2 text-[13px] text-muted-foreground">
                Measures HTTP 200 extraction accuracy and p95 latency across the
                provider adapter endpoint.
              </p>
            </div>

            <div className="rounded-xl border border-border bg-card p-5">
              <div className="flex items-center justify-between">
                <span className="t-label text-muted-foreground">Monitor B</span>
                <StatusBadge
                  status="active"
                  statuses={{
                    active: { label: "Signer Ready", color: "#16a35a", icon: "dot" },
                  }}
                  size="sm"
                />
              </div>
              <p className="mt-3 font-mono text-sm font-medium text-foreground">
                0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC
              </p>
              <p className="mt-2 text-[13px] text-muted-foreground">
                Independently verifies identical report tuple and signs EIP-712
                digest before on-chain submission.
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-border bg-card p-6">
            <p className="t-label text-muted-foreground">
              On-Chain Verdict Derivation
            </p>
            <h2 className="t-h3 mt-1 text-foreground">
              QoreLeaseEscrow derives slaBreached directly from signed metrics
            </h2>
            <p className="mt-2 text-[14px] leading-relaxed text-muted-foreground">
              Monitors never submit a self-reported breach boolean. Instead,
              they attest to raw counters (`deliveredUnits`, `failedUnits`,
              `observedP95Ms`, `reportHash`). The Solidity contract checks
              whether success rate meets `minSuccessBps` and latency stays under
              `maxP95LatencyMs`.
            </p>

            <div className="mt-5 flex flex-col gap-3">
              {jobs.length === 0 ? (
                <div className="rounded-lg border border-border bg-background p-4 text-[13px] text-muted-foreground">
                  Reserve and settle a job in the Buyer workspace to inspect its
                  live attestation payload here.
                </div>
              ) : (
                jobs.map((job) => (
                  <div
                    key={job.jobId}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-background p-4"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-foreground">
                          {job.archetype} · {job.units}u
                        </span>
                        <span className="font-mono text-[13px] text-muted-foreground">
                          {job.jobId.slice(0, 10)}...
                        </span>
                      </div>
                      <p className="mt-1 font-mono text-[13px] text-muted-foreground">
                        delivered={job.deliveredUnits} · failed={job.failedUnits} · p95={job.observedP95Ms}ms · breached={String(job.slaBreached)}
                      </p>
                    </div>
                    <StatusBadge
                      status={job.state}
                      statuses={JOB_STATUSES}
                      size="sm"
                    />
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Right: Uibrik EventFeed */}
        <div className="flex justify-center lg:col-span-5 lg:justify-end">
          <EventFeed
            title="Protocol & Monitor Stream"
            events={feedEvents}
            visible={5}
            interval={2.8}
            className="max-w-none"
          />
        </div>
      </div>
    </div>
  );
}
