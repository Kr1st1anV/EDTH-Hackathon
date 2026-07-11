"use client";

import { useEffect, useMemo, useState } from "react";
import { useAppStore } from "@/store/useAppStore";
import { Card, Btn } from "@/components/ui/primitives";
import { useT } from "@/lib/i18n";
import { HardDrive, Loader2, Check, Upload, RefreshCw } from "lucide-react";
import { loadRegionPack, listRegionPacks } from "@/lib/offlineStore";
import {
  getLastRegionPackSync,
  msUntilNextRegionPackSync,
  syncRegionPack,
} from "@/lib/syncRegionPack";
import { timeAgo } from "@/lib/utils";

function formatCountdown(ms: number): string {
  if (ms <= 0) return "—";
  const mins = Math.ceil(ms / 60_000);
  if (mins < 60) return `${mins} min`;
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  return rem > 0 ? `${hrs}h ${rem}m` : `${hrs}h`;
}

export default function OfflinePackCard() {
  const t = useT();
  const city = useAppStore((s) => s.city);
  const lighthouses = useAppStore((s) => s.lighthouses);
  const substations = useAppStore((s) => s.substations);
  const containers = useAppStore((s) => s.containers);
  const blackoutZones = useAppStore((s) => s.blackoutZones);
  const reserveSites = useAppStore((s) => s.reserveSites);
  const kritisSites = useAppStore((s) => s.kritisSites);
  const depot = useAppStore((s) => s.depot);
  const online = useAppStore((s) => s.online);
  const offlinePackReady = useAppStore((s) => s.offlinePackReady);
  const offlinePackLastSync = useAppStore((s) => s.offlinePackLastSync);
  const applyRegionPack = useAppStore((s) => s.applyRegionPack);
  const setOfflinePackReady = useAppStore((s) => s.setOfflinePackReady);
  const setOfflinePackLastSync = useAppStore((s) => s.setOfflinePackLastSync);

  const [mounted, setMounted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const [localLastSync, setLocalLastSync] = useState<number | null>(null);

  useEffect(() => {
    setMounted(true);
    setLocalLastSync(getLastRegionPackSync(city.name));
  }, [city.name]);

  useEffect(() => {
    if (!mounted) return;
    setLocalLastSync(getLastRegionPackSync(city.name));
  }, [mounted, city.name, offlinePackLastSync]);

  const lastSync = offlinePackLastSync ?? localLastSync;

  const nextSyncIn = useMemo(
    () => (mounted ? formatCountdown(msUntilNextRegionPackSync(lastSync)) : "—"),
    [mounted, lastSync, tick],
  );

  useEffect(() => {
    const id = setInterval(() => setTick((n) => n + 1), 60_000);
    return () => clearInterval(id);
  }, []);

  async function syncReadyState() {
    try {
      const list = await listRegionPacks();
      setOfflinePackReady(list.some((p) => p.region === city.name));
    } catch {
      /* IndexedDB blocked or unavailable */
    }
  }

  useEffect(() => {
    if (!mounted) return;
    void syncReadyState();
  }, [mounted, city.name]);

  async function updateNow() {
    setLoading(true);
    setStatus(null);
    try {
      const result = await syncRegionPack({
        city,
        lighthouses,
        substations,
        containers,
        blackoutZones,
        reserveSites,
        kritisSites,
        depot,
      });
      if (!result.ok) throw new Error(result.error);
      setOfflinePackReady(true);
      setOfflinePackLastSync(result.savedAt);
      setLocalLastSync(result.savedAt);
      setStatus(t("offline.saved", { region: city.name, size: Math.round(result.byteSize / 1024) }));
      await syncReadyState();
    } catch (e) {
      setStatus(e instanceof Error ? e.message : t("offline.error"));
    } finally {
      setLoading(false);
    }
  }

  async function loadLocal() {
    setLoading(true);
    setStatus(null);
    try {
      const pack = await loadRegionPack(city.name);
      if (!pack) throw new Error(t("offline.noPack"));
      applyRegionPack(pack);
      setStatus(t("offline.loaded", { region: city.name }));
    } catch (e) {
      setStatus(e instanceof Error ? e.message : t("offline.error"));
    } finally {
      setLoading(false);
    }
  }

  return (
    <Card>
      <div className="flex items-start gap-2.5">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-elev text-muted">
          <HardDrive className="h-4 w-4" />
        </span>
        <div className="min-w-0">
          <div className="text-sm font-semibold text-fg">{t("offline.title")}</div>
          <div className="text-[11px] leading-relaxed text-muted">{t("offline.sub")}</div>
        </div>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[10px]">
        <span className={`rounded-md border px-2 py-0.5 ${online ? "border-ok/40 text-ok" : "border-warn/40 text-warn"}`}>
          {online ? t("online") : t("offline.mode")}
        </span>
        {offlinePackReady && (
          <span className="rounded-md border border-ok/40 px-2 py-0.5 text-ok">{t("offline.ready")}</span>
        )}
        <span className="rounded-md border border-line px-2 py-0.5 text-muted">{t("offline.autoSync")}</span>
      </div>
      <div className="mt-2 space-y-1 text-[11px] text-muted">
        <div>
          {t("offline.lastSync")}:{" "}
          <span className="font-medium text-fg">
            {mounted && lastSync ? timeAgo(lastSync) : "—"}
          </span>
        </div>
        <div>
          {t("offline.nextSync")}: <span className="font-medium text-fg">{nextSyncIn}</span>
        </div>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-1.5">
        <Btn variant="primary" className="px-2 py-1.5 text-xs" onClick={updateNow} disabled={loading || !online}>
          {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
          {t("offline.updateNow")}
        </Btn>
        <Btn className="px-2 py-1.5 text-xs" onClick={loadLocal} disabled={loading}>
          <Upload className="h-3.5 w-3.5" /> {t("offline.load")}
        </Btn>
      </div>
      {status && (
        <div className="mt-2 flex items-start gap-1.5 rounded-lg border border-line bg-bg2 p-2 text-[11px] text-fg">
          <Check className="mt-0.5 h-3 w-3 shrink-0 text-ok" />
          {status}
        </div>
      )}
    </Card>
  );
}
