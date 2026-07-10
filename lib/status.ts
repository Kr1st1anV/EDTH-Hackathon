import type { Status, BusStatus, Urgency, SupplyCategory, Bus, CarePointStatus } from "./types";
import {
  Droplet,
  Utensils,
  Cross,
  BatteryCharging,
  Flame,
  Flashlight,
  ShowerHead,
  Radio,
  Package,
  type LucideIcon,
} from "lucide-react";

export const STATUS_HEX: Record<Status, string> = {
  ok: "#16a34a",
  warn: "#b45309",
  crit: "#b91c1c",
  info: "#71717a",
};

export const STATUS_LABEL: Record<Status, string> = {
  ok: "Operational",
  warn: "Warning",
  crit: "Critical",
  info: "Info",
};

export const BUS_STATUS: Record<BusStatus, { label: string; status: Status }> = {
  deployed: { label: "Deployed", status: "ok" },
  enroute: { label: "En route", status: "info" },
  standby: { label: "Standby", status: "info" },
  resupply: { label: "Needs resupply", status: "warn" },
  refilling: { label: "Refilling", status: "warn" },
  offline: { label: "Offline", status: "crit" },
};

export const CARE_POINT_STATUS: Record<CarePointStatus, Status> = {
  open: "crit",
  "being-served": "warn",
  served: "ok",
};

export function busStatusColor(s: BusStatus): string {
  return STATUS_HEX[BUS_STATUS[s].status];
}

export const URGENCY: Record<Urgency, { label: string; status: Status; weight: number }> = {
  low: { label: "Low", status: "info", weight: 0.35 },
  medium: { label: "Medium", status: "warn", weight: 0.65 },
  high: { label: "High", status: "crit", weight: 1 },
};

export const CATEGORY_META: Record<SupplyCategory, { label: string; icon: LucideIcon }> = {
  water: { label: "Water", icon: Droplet },
  food: { label: "Food", icon: Utensils },
  medical: { label: "Medical", icon: Cross },
  power: { label: "Power", icon: BatteryCharging },
  warmth: { label: "Warmth", icon: Flame },
  light: { label: "Light", icon: Flashlight },
  hygiene: { label: "Hygiene", icon: ShowerHead },
  comms: { label: "Comms", icon: Radio },
  other: { label: "Other", icon: Package },
};

/** occupancy ratio -> status */
export function occupancyStatus(occ: number, cap: number): Status {
  const r = cap ? occ / cap : 0;
  if (r >= 0.95) return "crit";
  if (r >= 0.8) return "warn";
  return "ok";
}

/** fuel -> status */
export function fuelStatus(pct: number): Status {
  if (pct <= 20) return "crit";
  if (pct <= 40) return "warn";
  return "ok";
}

/** Nominal "full" quantities per category — reference for the supply score. */
const FULL_QTY: Partial<Record<SupplyCategory, number>> = {
  water: 300,
  food: 200,
  medical: 10,
  power: 60,
  warmth: 80,
  light: 30,
  hygiene: 40,
  comms: 10,
  other: 20,
};

/** Internal supply score 0-10 from loadout stock + fuel/battery.
    The raw points stay internal; the UI shows a calm "Supplies: 7/10". */
export function computeSupplyScore(bus: Bus): number {
  if (bus.loadout.length === 0) return 0;
  const stock =
    bus.loadout.reduce(
      (n, it) => n + Math.min(1, it.quantity / (FULL_QTY[it.category] ?? 50)),
      0,
    ) / bus.loadout.length;
  const fuel = bus.fuelPct / 100;
  return Math.max(0, Math.min(10, Math.round((stock * 0.75 + fuel * 0.25) * 10)));
}

export function supplyScoreStatus(score: number): Status {
  if (score <= 1) return "crit";
  if (score <= 3) return "warn";
  return "ok";
}
