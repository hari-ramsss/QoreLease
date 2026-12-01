import { useMemo } from "react";
import { EventFeed, type FeedEvent } from "@/components/uibrik/event-feed/event-feed";
import { StatusBadge } from "@/components/uibrik/status-badge/status-badge";
import { JOB_STATUSES } from "@/data/statuses";
import type { LocalEvmDemoResult, SimJob } from "@/types/qorelease";

interface MonitorWorkspaceProps {
  jobs: SimJob[];
  localEvmDemo: LocalEvmDemoResult | null;
}

export function MonitorWorkspace({ jobs, localEvmDemo }: MonitorWorkspaceProps) {
  const feedEvents = useMemo<FeedEvent[]>(() => {
    if (!localEvmDemo) return [];
    return [
      {
        title: "Local EVM receipt verified · Anvil 31337",
        detail: "settleWithEvidence succeeded at block " + localEvmDemo.settlementBlock,
        value: localEvmDemo.settlementHash.slice(0, 12) + "…",
      },
      ...localEvmDemo.monitors.map((monitor, index) => ({
        title: "Monitor " + (index + 1) + " · local EIP-712 signature",
        detail: monitor.report.deliveredUnits + "/" + monitor.report.attemptedUnits + " delivered · p95 " + monitor.report.p95LatencyMs + " ms",
        value: monitor.monitor.slice(0, 10) + "…",
      })),
      {
        title: "Local overbooking transaction reverted",
        detail: localEvmDemo.rejectedUnits + " requested with " + localEvmDemo.availableAfterRejection + " units remaining · buyer funds unchanged",
        value: localEvmDemo.rejectedHash.slice(0, 12) + "…",
      },
    ];
  }, [localEvmDemo]);

  return (
    <div className="wrap py-10">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-6">
        <div>
          <p className="t-label text-muted-foreground">Monitor evidence</p>
          <h1 className="t-h2 mt-2 text-foreground">Signed observations and settlement receipts</h1>
          <p className="mt-2 max-w-[70ch] text-sm text-muted-foreground">
            Sample monitor identities are shown as fixtures. Only the Anvil run below produces signatures that the local EVM escrow verifies; no QoreLease contract is deployed on Diana.
          </p>
        </div>
        <StatusBadge
          status="quorum"
          statuses={{ quorum: { label: "Protocol requires 2 distinct monitors", color: "#0f52ba", icon: "dot" } }}
          size="md"
        />
      </div>

      <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12">
        <div className="flex flex-col gap-6 lg:col-span-7">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {[
              { name: "Sample monitor A", address: "0x70997970C51812dc3A010C7d01b50e0d17dc79C8" },
              { name: "Sample monitor B", address: "0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC" },
            ].map((monitor) => (
              <div key={monitor.name} className="rounded-xl border border-border bg-card p-5">
                <div className="flex items-center justify-between gap-2">
                  <span className="t-label text-muted-foreground">{monitor.name}</span>
                  <StatusBadge status="sample" statuses={{ sample: { label: "Fixture identity", color: "#d97706", icon: "dot" } }} size="sm" />
                </div>
                <p className="mt-3 break-all font-mono text-sm font-medium text-foreground">{monitor.address}</p>
                <p className="mt-2 text-[13px] text-muted-foreground">Anvil development account example. It is not shown as a signed report unless a run below provides a signature.</p>
              </div>
            ))}
          </div>

          <div className="rounded-xl border border-border bg-card p-6">
            <p className="t-label text-muted-foreground">On-chain verdict rule</p>
            <h2 className="t-h3 mt-1 text-foreground">Escrow derives the SLA breach from signed metrics</h2>
            <p className="mt-2 text-[14px] leading-relaxed text-muted-foreground">
              The Solidity contract checks two distinct authorized monitor signatures and matching job, terms, attempted units, delivered units, and result hash. It derives the breach from delivered units and the signed p95 measurements; monitors do not sign a breach boolean.
            </p>

            {localEvmDemo ? (
              <div className="mt-5 flex flex-col gap-3">
                {localEvmDemo.monitors.map((monitor, index) => (
                  <details key={monitor.monitor} className="rounded-lg border border-border bg-background p-4">
                    <summary className="cursor-pointer text-[13px] font-medium text-foreground">Locally generated EIP-712 signature {index + 1} · {monitor.monitor}</summary>
                    <p className="mt-2 break-all font-mono text-[11px] text-muted-foreground">{monitor.signature}</p>
                    <p className="mt-2 font-mono text-[12px] text-muted-foreground">job {localEvmDemo.jobId} · {monitor.report.deliveredUnits}/{monitor.report.attemptedUnits} delivered · p95 {monitor.report.p95LatencyMs} ms · result hash {monitor.report.resultsHash}</p>
                  </details>
                ))}
                <div className="rounded-lg border border-emerald-600/30 bg-emerald-500/5 p-4">
                  <p className="text-[13px] font-semibold text-foreground">Verified local EVM settlement receipt · chain 31337</p>
                  <p className="mt-1 break-all font-mono text-[12px] text-muted-foreground">{localEvmDemo.settlementHash} · block {localEvmDemo.settlementBlock}</p>
                  <p className="mt-1 text-[13px] text-muted-foreground">{localEvmDemo.providerPaid} fUSD paid to the signed provider payout; escrow balance ended at {localEvmDemo.escrowAfterSettlement}.</p>
                </div>
              </div>
            ) : (
              <div className="mt-5 rounded-lg border border-border bg-background p-4 text-[13px] text-muted-foreground">
                No locally generated signatures or settlement receipt in this session. Run the Anvil demo in Buyer workspace to create and verify them.
              </div>
            )}

            <div className="mt-4 rounded-lg border border-border bg-background p-4 text-[13px] text-muted-foreground">
              Live Diana QoreLease events: unavailable. The product registry and escrow have not been deployed on Diana, so there are no product receipts to display.
            </div>
          </div>

          {jobs.length > 0 && (
            <div className="rounded-xl border border-border bg-card p-6">
              <p className="t-label text-muted-foreground">Local UI simulation only</p>
              <div className="mt-4 flex flex-col gap-3">
                {jobs.map((job) => (
                  <div key={job.jobId} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-background p-4">
                    <div>
                      <p className="font-medium text-foreground">{job.archetype} · {job.units} units</p>
                      <p className="mt-1 font-mono text-[12px] text-muted-foreground">{job.jobId} · simulated delivered={job.deliveredUnits} · p95={job.observedP95Ms} ms</p>
                    </div>
                    <StatusBadge status={job.state} statuses={JOB_STATUSES} size="sm" />
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="flex justify-center lg:col-span-5 lg:justify-end">
          {feedEvents.length > 0 ? (
            <EventFeed title="Local execution and receipt feed" events={feedEvents} visible={5} interval={2.8} className="max-w-none" />
          ) : (
            <div className="w-full rounded-xl border border-border bg-card p-6 text-sm text-muted-foreground">
              No execution events are recorded yet. Sample values are intentionally omitted from the event feed.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
