import configJson from "@/config/beacon.config.json";
import type { Lang } from "@/lib/types";

export interface BeaconConfig {
  region: string;
  locale: Lang;
  transitProvider: string;
  emergencyNumbers: {
    fire: string;
    police: string;
    civil: string;
    medical: string;
  };
  bbkConstants: {
    catchmentKm: number;
    residentsPerLighthouse: number;
    assistanceRate: number;
    waterLitersPerDay: number;
    caloriesPerDay: number;
    registrationRate: number;
  };
  integrations: {
    alerting: string;
    shelterRegistry: string;
    transitRadar: string;
    osrm: string;
    ninaFeed: string;
  };
  offline: {
    packVersion: number;
    preloadRegions: string[];
    edgeMode: boolean;
  };
  commander: {
    autoAssistDefault: boolean;
    requireApprovalForDispatch: boolean;
    auditRetentionDays: number;
  };
}

/** Deployment config — municipalities ship config/beacon.config.json per region. */
export function loadBeaconConfig(): BeaconConfig {
  return configJson as BeaconConfig;
}

export const BEACON_CONFIG = loadBeaconConfig();
