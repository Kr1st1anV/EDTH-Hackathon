import type { LatLng } from "@/lib/types";

export type AuditAction =
  | "ai-proposal-approved"
  | "ai-proposal-dismissed"
  | "bus-dispatch"
  | "bus-requisition"
  | "hub-created"
  | "alert-broadcast"
  | "case-opened"
  | "case-closed"
  | "scenario-activated"
  | "auto-assist-toggle";

export interface AuditDataSnapshot {
  region?: string;
  online?: boolean;
  proposalKind?: string;
  proposalName?: string;
  proposalReason?: string;
  proposalPos?: LatLng;
  busCallsign?: string;
  targetName?: string;
  affectedCount?: number;
  priorityScore?: number;
  [key: string]: unknown;
}

export interface AuditEntry {
  id: string;
  ts: number;
  action: AuditAction;
  commanderId: string;
  proposalId?: string;
  decision: "approved" | "dismissed" | "executed" | "toggled";
  overrideReason?: string;
  dataSnapshot: AuditDataSnapshot;
  aiSummary?: string;
}

export function makeAuditId(): string {
  return `aud-${Date.now()}-${Math.round(Math.random() * 9999)}`;
}

export function auditSummary(e: AuditEntry): string {
  const snap = e.dataSnapshot;
  switch (e.action) {
    case "ai-proposal-approved":
      return `Approved AI ${snap.proposalKind ?? "proposal"}: ${snap.proposalName ?? "—"}`;
    case "ai-proposal-dismissed":
      return `Dismissed AI ${snap.proposalKind ?? "proposal"}: ${snap.proposalName ?? "—"}`;
    case "bus-dispatch":
      return `Dispatched ${snap.busCallsign ?? "bus"} → ${snap.targetName ?? "target"}`;
    case "bus-requisition":
      return `Requisitioned line bus as ${snap.busCallsign ?? "care bus"}`;
    case "auto-assist-toggle":
      return e.decision === "toggled" ? `Auto-Assist ${snap.enabled ? "ON" : "OFF"}` : "Auto-Assist changed";
    default:
      return e.action.replace(/-/g, " ");
  }
}
