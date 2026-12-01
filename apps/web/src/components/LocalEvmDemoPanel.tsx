import type { LocalEvmDemoResult } from "@/types/qorelease";

interface LocalEvmDemoPanelProps {
  result: LocalEvmDemoResult | null;
  error: string | null;
  running: boolean;
  onRun: () => void;
}

export function LocalEvmDemoPanel({ result, error, running, onRun }: LocalEvmDemoPanelProps) {
  return (
    <section aria-label="Local EVM integration run" data-testid="local-evm-demo" className="mt-6 rounded-xl border border-primary/30 bg-card p-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="t-label text-muted-foreground">Local EVM mock transaction · Anvil chain 31337</p>
          <h2 className="t-h3 mt-1 text-foreground">Signed offer, booking rollback, workload, and settlement</h2>
          <p className="mt-1 max-w-[72ch] text-[13px] text-muted-foreground">
            Uses local MockFUSD and MockNativeTarget contracts, a provider EIP-712 offer, the invoice workload, and two locally generated monitor signatures. This is not a Diana transaction.
          </p>
        </div>
        <button type="button" className="btn-primary" onClick={onRun} disabled={running}>
          {running ? "Running local contracts…" : "Run local EVM demo"}
        </button>
      </div>
      {error && <p role="alert" className="mt-3 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-[13px] text-destructive">{error}</p>}
      {result && (
        <div className="mt-5 grid gap-4 border-t border-border pt-4 lg:grid-cols-2">
          <div>
            <p className="text-sm font-semibold text-foreground">Provider authorization accepted by local EVM contract</p>
            <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-2 text-[13px]">
              <dt className="text-muted-foreground">Provider / slot</dt><dd className="font-mono text-foreground">{result.providerAuthorization.providerId} / {result.providerAuthorization.slotId}</dd>
              <dt className="text-muted-foreground">Authorized payout</dt><dd className="break-all font-mono text-foreground">{result.providerAuthorization.providerPayout}</dd>
              <dt className="text-muted-foreground">Price / accepted units</dt><dd className="font-mono text-foreground">{result.providerAuthorization.pricePerUnit} fUSD · {result.providerAuthorization.acceptedUnits}/{result.providerAuthorization.maxUnits}</dd>
              <dt className="text-muted-foreground">Terms hash</dt><dd className="break-all font-mono text-foreground">{result.providerAuthorization.termsHash}</dd>
              <dt className="text-muted-foreground">Slot terms hash</dt><dd className="break-all font-mono text-foreground">{result.providerAuthorization.slotTermsHash}</dd>
              <dt className="text-muted-foreground">EIP-712 domain</dt><dd className="break-all font-mono text-foreground">chain {result.providerAuthorization.domainChainId} · {result.providerAuthorization.verifyingContract}</dd>
            </dl>
            <details className="mt-3 rounded-lg border border-border bg-background p-3">
              <summary className="cursor-pointer text-[13px] font-medium text-foreground">Inspect signature and offer bounds</summary>
              <p className="mt-2 break-all font-mono text-[11px] text-muted-foreground">{result.providerAuthorization.signature}</p>
              <p className="mt-2 text-[12px] text-muted-foreground">Expiry {result.providerAuthorization.expiration} · nonce {result.providerAuthorization.nonce} · minimum success {result.providerAuthorization.minSuccessBps} bps · max p95 {result.providerAuthorization.maxP95LatencyMs} ms</p>
            </details>
          </div>
          <div>
            <p className="text-sm font-semibold text-foreground">Receipts and financial result · local chain only</p>
            <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-[13px]">
              <dt className="text-muted-foreground">Capacity</dt><dd className="font-mono text-foreground">{result.reserved}/{result.capacity} reserved · {result.availableAfterRejection} remain after rejected {result.rejectedUnits}-unit request</dd>
              <dt className="text-muted-foreground">Rejected buyer</dt><dd className="font-mono text-foreground">{result.buyerBefore} → {result.buyerAfter} fUSD · allowance unchanged: {String(result.allowanceUnchanged)}</dd>
              <dt className="text-muted-foreground">Paid / escrow left</dt><dd className="font-mono text-foreground">{result.providerPaid} / {result.escrowAfterSettlement} fUSD</dd>
              <dt className="text-muted-foreground">Booking receipt</dt><dd className="break-all font-mono text-foreground">{result.bookingHash}</dd>
              <dt className="text-muted-foreground">Overbook receipt · reverted</dt><dd className="break-all font-mono text-foreground">{result.rejectedHash}</dd>
              <dt className="text-muted-foreground">Settlement receipt</dt><dd className="break-all font-mono text-foreground">{result.settlementHash} · block {result.settlementBlock}</dd>
            </dl>
            <div className="mt-3 flex flex-col gap-2">
              {result.monitors.map((monitor, index) => (
                <details key={monitor.monitor} className="rounded-lg border border-border bg-background p-3">
                  <summary className="cursor-pointer text-[13px] font-medium text-foreground">Monitor {index + 1} · locally generated EIP-712 signature · {monitor.monitor}</summary>
                  <p className="mt-2 break-all font-mono text-[11px] text-muted-foreground">{monitor.signature}</p>
                  <p className="mt-2 font-mono text-[12px] text-muted-foreground">{monitor.report.deliveredUnits}/{monitor.report.attemptedUnits} delivered · p95 {monitor.report.p95LatencyMs} ms · results {monitor.report.resultsHash}</p>
                </details>
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
