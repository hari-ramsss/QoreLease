import { useEffect, useState, useSyncExternalStore } from "react";
import { MotionConfig, motion, AnimatePresence } from "motion/react";
import {
  ChevronDown,
  Cpu,
  Layers,
  LogOut,
  RefreshCw,
  ShieldCheck,
  ShoppingBag,
  Users,
} from "lucide-react";
import { INITIAL_OFFERS } from "@/data/fixtures";
import type { ProviderOffer, SimJob, WorkspaceTab } from "@/types/qorelease";
import { HeroSprint } from "@/components/HeroSprint";
import { CrossVMStage } from "@/components/CrossVMStage";
import {
  EvidenceSection,
  ProblemSection,
  RolesSection,
} from "@/components/LandingSections";
import { BuyerWorkspace } from "@/components/BuyerWorkspace";
import { ProviderWorkspace } from "@/components/ProviderWorkspace";
import { MonitorWorkspace } from "@/components/MonitorWorkspace";
import { QoreLeaseLogo } from "@/components/QoreLeaseLogo";
import { ThemeSwitch } from "@/components/uibrik/theme-switch/theme-switch";
import { GrainGradient } from "@/components/uibrik/grain-gradient/grain-gradient";
import { useDianaWallet } from "@/hooks/useDianaWallet";
import { queryCosmWasmSmart, shortAddr } from "@/lib/diana";

const TABS: { id: WorkspaceTab; label: string; icon: typeof Layers }[] = [
  { id: "overview", label: "Overview", icon: Layers },
  { id: "buyer", label: "Buyer", icon: ShoppingBag },
  { id: "provider", label: "Provider", icon: Cpu },
  { id: "monitors", label: "Monitors", icon: ShieldCheck },
];

const LIGHT_SILK_COLORS = [
  "#f4f8ff",
  "#e2edfc",
  "#c6dbf8",
  "#91bbf0",
  "#3b7be0",
];

const DARK_SILK_COLORS = [
  "#050a16",
  "#0a1836",
  "#12326e",
  "#1e52b5",
  "#3898ec",
];

function subscribeTheme(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["class"],
  });
  return () => observer.disconnect();
}

function useIsDarkMode() {
  return useSyncExternalStore(
    subscribeTheme,
    () => document.documentElement.classList.contains("dark"),
    () => false
  );
}

export function App() {
  const isDark = useIsDarkMode();
  const wallet = useDianaWallet();
  const [walletMenuOpen, setWalletMenuOpen] = useState(false);
  const [refreshingWallet, setRefreshingWallet] = useState(false);
  const [tab, setTab] = useState<WorkspaceTab>("overview");
  const [offers, setOffers] = useState<ProviderOffer[]>(INITIAL_OFFERS);
  const [selectedOfferId, setSelectedOfferId] = useState<string>(
    INITIAL_OFFERS[0].id
  );
  const [jobs, setJobs] = useState<SimJob[]>([]);

  useEffect(() => {
    Promise.all([
      queryCosmWasmSmart<{
        slot: { total_units: string; reserved_units: string; consumed_units: string; terms_hash: string };
        available_units: string;
      }>({ slot: { provider_id: "provider-swift-01", slot_id: "slot-2026-12-02-a" } }),
      queryCosmWasmSmart<{
        bond: { available_uqor: string; locked_uqor: string; penalties_paid_uqor: string };
      }>({ provider_bond: { provider_id: "provider-swift-01" } }),
    ])
      .then(([slotRes, bondRes]) => {
        setOffers((prev) =>
          prev.map((o) =>
            o.providerId === "provider-swift-01"
              ? {
                  ...o,
                  availableUnits: Number(slotRes.available_units),
                  totalUnits: Number(slotRes.slot.total_units),
                  bondAvailableUqor: Number(bondRes.bond.available_uqor),
                  slotTermsHash: slotRes.slot.terms_hash,
                }
              : o
          )
        );
      })
      .catch(() => {});
  }, []);

  const handleSelectOfferFromHero = (offer: ProviderOffer) => {
    setSelectedOfferId(offer.id);
    setTab("buyer");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleExploreCrossVm = () => {
    const el = document.getElementById("cross-vm-stage");
    el?.scrollIntoView({ behavior: "smooth" });
  };

  const handleNavigate = (nextTab: WorkspaceTab) => {
    setTab(nextTab);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleReserveJob = (
    offer: ProviderOffer,
    units: number,
    minSuccessBps: number,
    maxP95Ms: number
  ) => {
    const randomHex = Array.from({ length: 8 }, () =>
      Math.floor(Math.random() * 16).toString(16)
    ).join("");
    const jobId = `0x${randomHex}${"a".repeat(56)}`;
    const bondLocked = units * offer.bondPerUnitUqor;
    const totalEscrow = Number((units * offer.pricePerUnitFusd).toFixed(2));

    setOffers((prev) =>
      prev.map((o) =>
        o.id === offer.id
          ? {
              ...o,
              availableUnits: Math.max(0, o.availableUnits - units),
              bondAvailableUqor: Math.max(0, o.bondAvailableUqor - bondLocked),
            }
          : o
      )
    );

    const newJob: SimJob = {
      executionMode: "local-ui-simulation",
      jobId,
      buyer: "Buyer Workspace (Local Sim)",
      providerId: offer.providerId,
      archetype: offer.archetype,
      slotId: offer.slotId,
      units,
      pricePerUnitFusd: offer.pricePerUnitFusd,
      totalEscrowFusd: totalEscrow,
      minSuccessBps,
      maxP95LatencyMs: maxP95Ms,
      deliveredUnits: 0,
      failedUnits: 0,
      observedP95Ms: offer.p95LatencyMs,
      slaBreached: false,
      providerPaidFusd: 0,
      buyerRefundedFusd: 0,
      bondLockedUqor: bondLocked,
      bondSlashedUqor: 0,
      state: "reserved",
      termsHash: offer.termsHash,
      createdAt: new Date().toLocaleTimeString(),
    };
    setJobs((prev) => [newJob, ...prev]);
  };

  const handleAdvanceJob = (jobId: string, simulateSlaBreach = false) => {
    setJobs((prev) =>
      prev.map((job) => {
        if (job.jobId !== jobId || job.state !== "reserved") return job;
        const delivered = simulateSlaBreach
          ? Math.max(1, Math.floor(job.units * 0.7))
          : job.units;
        const failed = job.units - delivered;
        const observedP95 = simulateSlaBreach
          ? job.maxP95LatencyMs + 340
          : Math.min(job.maxP95LatencyMs - 80, job.observedP95Ms);
        const paid = Number((delivered * job.pricePerUnitFusd).toFixed(2));
        const refunded = Number((job.totalEscrowFusd - paid).toFixed(2));
        const slashed = simulateSlaBreach
          ? Math.floor(job.bondLockedUqor * 0.25)
          : 0;
        const returnedBond = job.bondLockedUqor - slashed;

        setOffers((currOffers) =>
          currOffers.map((o) =>
            o.slotId === job.slotId
              ? { ...o, bondAvailableUqor: o.bondAvailableUqor + returnedBond }
              : o
          )
        );

        return {
          ...job,
          deliveredUnits: delivered,
          failedUnits: failed,
          observedP95Ms: observedP95,
          slaBreached: simulateSlaBreach,
          providerPaidFusd: paid,
          buyerRefundedFusd: refunded,
          bondSlashedUqor: slashed,
          state: "settled",
        };
      })
    );
  };

  const handlePublishSlot = (newOffer: ProviderOffer) => {
    setOffers((prev) => [...prev, newOffer]);
  };

  const handleResetDemo = () => {
    setOffers(INITIAL_OFFERS);
    setSelectedOfferId(INITIAL_OFFERS[0].id);
    setJobs([]);
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="relative min-h-screen text-foreground">
        {/* Persistent Uibrik GrainGradient WebGL silk backdrop */}
        <div aria-hidden className="fixed inset-0 z-0">
          <GrainGradient
            key={isDark ? "silk-dark" : "silk-light"}
            colors={isDark ? DARK_SILK_COLORS : LIGHT_SILK_COLORS}
            scale={1.1}
            warp={0.95}
            sheen={isDark ? 0.55 : 0.45}
            angle={28}
            sweep={0.72}
            vignette={isDark ? 0.45 : 0.16}
            speed={0.85}
            grain={isDark ? 0.07 : 0.045}
            grainSize={1}
            interactive
            twist={0.9}
            animate
            className="h-full w-full"
          />
        </div>

        <div className="relative z-10 flex min-h-screen flex-col">
          <header className="sticky top-0 z-40 h-16 border-b border-border bg-card/75 backdrop-blur-md">
            <div className="wrap flex h-full items-center justify-between gap-4">
              <button
                type="button"
                onClick={() => handleNavigate("overview")}
                className="flex items-center text-left cursor-pointer"
              >
                <QoreLeaseLogo size={30} showWordmark />
              </button>

              <nav
                aria-label="Workspaces"
                className="hidden items-center gap-1 rounded-lg bg-secondary/80 p-1 backdrop-blur-sm md:flex"
              >
                {TABS.map(({ id, label, icon: Icon }) => {
                  const active = tab === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => handleNavigate(id)}
                      className={`relative flex h-8 items-center gap-1.5 rounded-md px-3 text-[13px] font-medium transition-colors cursor-pointer ${
                        active
                          ? "text-foreground"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="nav-pill"
                          className="absolute inset-0 rounded-md bg-card shadow-xs"
                          transition={{ type: "spring", stiffness: 420, damping: 34 }}
                        />
                      )}
                      <Icon className="relative z-10 size-3.5" />
                      <span className="relative z-10">{label}</span>
                    </button>
                  );
                })}
              </nav>

              <div className="flex items-center gap-2">
                <span
                  title={
                    wallet.readiness.allowlisted
                      ? "CosmWasm registry allowlisted in bridge_allowed_targets"
                      : "Governance Proposal #66 (bridge_allowed_targets) in voting"
                  }
                  className="hidden h-9 items-center gap-2 rounded-lg border border-border bg-card/85 px-3 font-mono text-[12px] font-medium text-foreground backdrop-blur-sm lg:inline-flex"
                >
                  <span
                    className={`size-2 rounded-full ${
                      wallet.readiness.allowlisted
                        ? "bg-emerald-500"
                        : "bg-amber-500"
                    }`}
                  />
                  {wallet.readiness.allowlisted
                    ? "Bridge Ready"
                    : "Prop #66 Voting"}
                </span>

                {wallet.address && (
                  <span
                    title={
                      wallet.evmWindow.open
                        ? `PQC EVM window open until block ${wallet.evmWindow.expiryHeight ?? ""}`
                        : "PQC EVM window closed or unavailable"
                    }
                    className="hidden h-9 items-center gap-1.5 rounded-lg border border-border bg-card/85 px-2.5 font-mono text-[12px] text-foreground backdrop-blur-sm xl:inline-flex"
                  >
                    <span
                      className={`size-2 rounded-full ${
                        wallet.evmWindow.open ? "bg-emerald-500" : "bg-amber-500"
                      }`}
                    />
                    {wallet.evmWindow.open ? "PQC Window Open" : "PQC Window"}
                  </span>
                )}

                {!wallet.address ? (
                  <button
                    type="button"
                    onClick={wallet.connect}
                    disabled={wallet.connecting}
                    className="btn-primary h-9 px-3.5 text-[13px]"
                  >
                    {wallet.connecting ? "Connecting…" : "Connect Wallet"}
                  </button>
                ) : !wallet.isDianaChain ? (
                  <button
                    type="button"
                    onClick={wallet.switchToDiana}
                    className="btn-secondary h-9 px-3 text-[13px]"
                  >
                    Switch to Diana 9800
                  </button>
                ) : (
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setWalletMenuOpen((o) => !o)}
                      title={`${wallet.address}\n${wallet.qorAddress}`}
                      className="inline-flex h-9 items-center gap-2 rounded-lg border border-border bg-card/85 px-3 font-mono text-[12px] font-medium text-foreground backdrop-blur-sm transition-colors hover:bg-secondary cursor-pointer"
                    >
                      <span className="size-2 rounded-full bg-emerald-500" />
                      <span>{shortAddr(wallet.address)}</span>
                      <span className="hidden text-muted-foreground sm:inline">
                        · {wallet.fusdBalance} fUSD
                      </span>
                      <ChevronDown className="size-3.5 text-muted-foreground" />
                    </button>

                    {walletMenuOpen && (
                      <div className="absolute right-0 mt-2 w-64 rounded-xl border border-border bg-card p-3 shadow-lg backdrop-blur-md z-50">
                        <div className="border-b border-border pb-2.5">
                          <p className="font-mono text-[11px] text-muted-foreground">
                            Connected · Diana 9800
                          </p>
                          <p className="mt-1 font-mono text-[12px] font-medium text-foreground">
                            {shortAddr(wallet.address, 8, 6)}
                          </p>
                          <p className="mt-0.5 font-mono text-[11px] text-muted-foreground">
                            {shortAddr(wallet.qorAddress, 10, 6)}
                          </p>
                          <div className="mt-2 flex items-center justify-between font-mono text-[12px]">
                            <span className="text-foreground">{wallet.qorBalance} QOR</span>
                            <span className="text-foreground">{wallet.fusdBalance} fUSD</span>
                          </div>
                        </div>

                        <div className="mt-2 flex flex-col gap-1">
                          <button
                            type="button"
                            onClick={async () => {
                              setRefreshingWallet(true);
                              await wallet.refreshBalances();
                              setRefreshingWallet(false);
                            }}
                            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[13px] text-foreground transition-colors hover:bg-secondary cursor-pointer"
                          >
                            <RefreshCw
                              className={`size-3.5 text-muted-foreground ${
                                refreshingWallet ? "animate-spin" : ""
                              }`}
                            />
                            Refresh balances
                          </button>

                          <button
                            type="button"
                            onClick={async () => {
                              setWalletMenuOpen(false);
                              await wallet.switchAccount();
                            }}
                            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[13px] text-foreground transition-colors hover:bg-secondary cursor-pointer"
                          >
                            <Users className="size-3.5 text-muted-foreground" />
                            Switch account
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setWalletMenuOpen(false);
                              wallet.disconnect();
                            }}
                            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[13px] text-destructive transition-colors hover:bg-destructive/10 cursor-pointer"
                          >
                            <LogOut className="size-3.5" />
                            Disconnect
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                <ThemeSwitch size={36} radius={8} reveal="circle" />
              </div>
            </div>
          </header>

          {/* Mobile Nav */}
          <div className="border-b border-border bg-card/80 px-4 py-2 backdrop-blur-md md:hidden">
            <div className="flex gap-1 overflow-x-auto">
              {TABS.map(({ id, label }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => handleNavigate(id)}
                  className={`shrink-0 rounded-md px-3 py-1.5 text-[13px] font-medium ${
                    tab === id
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <main className="flex-1">
            <AnimatePresence mode="wait">
              <motion.div
                key={tab}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.16, ease: [0.23, 1, 0.32, 1] }}
              >
                {tab === "overview" && (
                  <>
                    <HeroSprint
                      offers={offers}
                      onSelectOfferForBooking={handleSelectOfferFromHero}
                      onExploreCrossVm={handleExploreCrossVm}
                    />
                    <ProblemSection />
                    <CrossVMStage />
                    <RolesSection onNavigate={handleNavigate} />
                    <EvidenceSection onNavigate={handleNavigate} />
                  </>
                )}

                {tab === "buyer" && (
                  <BuyerWorkspace
                    wallet={wallet}
                    offers={offers}
                    selectedOfferId={selectedOfferId}
                    onSelectOffer={setSelectedOfferId}
                    jobs={jobs}
                    onReserveJob={handleReserveJob}
                    onAdvanceJob={handleAdvanceJob}
                    onResetDemo={handleResetDemo}
                  />
                )}

                {tab === "provider" && (
                  <ProviderWorkspace
                    offers={offers}
                    jobs={jobs}
                    onPublishSlot={handlePublishSlot}
                  />
                )}

                {tab === "monitors" && <MonitorWorkspace wallet={wallet} jobs={jobs} />}
              </motion.div>
            </AnimatePresence>
          </main>

          <footer className="border-t border-border bg-card/60 py-8 backdrop-blur-md">
            <div className="wrap flex flex-wrap items-center justify-between gap-4 text-[13px] text-muted-foreground">
              <span>
                QoreLease · Cross-VM Capacity Reservation &amp; Verified Settlement
              </span>
              <span className="font-mono">
                Diana Testnet (9800) · EVM Escrow 0x78d87D…6938 · Native Code 870
              </span>
            </div>
          </footer>
        </div>
      </div>
    </MotionConfig>
  );
}

export default App;
