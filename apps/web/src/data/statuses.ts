import type { StatusDef } from "@/components/uibrik/status-badge/status-badge";
import type { JobStep } from "@/types/qorelease";

export const JOB_STATUSES: Record<JobStep, StatusDef> = {
  idle: { label: "Draft", color: "#5c6270", icon: "dot" },
  created: { label: "Escrow Created", color: "#0f52ba", icon: "dot" },
  funded: { label: "fUSD Funded", color: "#0f52ba", icon: "spinner" },
  reserved: { label: "UI Sim · Reserved", color: "#0d9488", icon: "pulse" },
  executing: { label: "UI Sim · Executing", color: "#0f52ba", icon: "spinner" },
  evidenced: { label: "UI Sim · Evidence", color: "#0d9488", icon: "dot" },
  settled: { label: "UI Sim · Settled", color: "#16a35a", icon: "dot" },
  rolled_back: { label: "UI Sim · Rolled Back", color: "#dc2626", icon: "dot", shake: true },
};

export const GATE_STATUSES: Record<"NOT_VERIFIED" | "BLOCKED_ON_GOV", StatusDef> = {
  NOT_VERIFIED: { label: "Not Verified on Diana", color: "#d97706", icon: "dot" },
  BLOCKED_ON_GOV: { label: "Blocked on Governance", color: "#dc2626", icon: "dot" },
};
