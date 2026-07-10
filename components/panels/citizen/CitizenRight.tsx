"use client";

import { useRef, useState } from "react";
import { useAppStore } from "@/store/useAppStore";
import { PanelHeader, PanelBody } from "@/components/panels/shared/PanelShell";
import CommentsPanel from "@/components/panels/shared/CommentsPanel";
import { Card, Btn, Meter } from "@/components/ui/primitives";
import { CATEGORY_META } from "@/lib/status";
import { useT } from "@/lib/i18n";
import type { SupplyItem, SupplyCategory, Urgency, Status } from "@/lib/types";
import {
  Camera,
  Loader2,
  Home,
  HandHelping,
  Plus,
  X,
  Check,
  Package,
  RotateCcw,
  ChevronDown,
} from "lucide-react";

export default function CitizenRight() {
  const t = useT();
  const lang = useAppStore((s) => s.lang);
  const currentId = useAppStore((s) => s.currentCitizenId);
  const citizens = useAppStore((s) => s.citizens);
  const setCitizenInventory = useAppStore((s) => s.setCitizenInventory);
  const setMapMode = useAppStore((s) => s.setMapMode);
  const mapMode = useAppStore((s) => s.mapMode);
  const pendingPoint = useAppStore((s) => s.pendingPoint);
  const setPendingPoint = useAppStore((s) => s.setPendingPoint);
  const addLighthouse = useAppStore((s) => s.addLighthouse);
  const addDemand = useAppStore((s) => s.addDemand);
  const clearMyDemand = useAppStore((s) => s.clearMyDemand);
  const myOpenCount = useAppStore((s) =>
    s.demand.reduce(
      (n, d) => (!d.resolved && d.citizenId === s.currentCitizenId ? n + (d.count ?? 1) : n),
      0,
    ),
  );

  const me = citizens.find((c) => c.id === currentId) ?? citizens[0];
  const safe = me.safeDays ?? 0;
  const safeStatus: Status = safe < 1 ? "crit" : safe < 3 ? "warn" : "ok";

  const fileRef = useRef<HTMLInputElement>(null);
  const [scanning, setScanning] = useState(false);
  const [summary, setSummary] = useState<string | null>(null);
  const [suppliesOpen, setSuppliesOpen] = useState(false);

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setScanning(true);
    setSummary(null);
    try {
      const dataUrl: string = await new Promise((res, rej) => {
        const r = new FileReader();
        r.onload = () => res(r.result as string);
        r.onerror = rej;
        r.readAsDataURL(file);
      });
      const base64 = dataUrl.split(",")[1];
      const res = await fetch("/api/inventory", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ imageBase64: base64, mediaType: file.type, householdSize: me.householdSize, lang }),
      });
      const data = await res.json();
      const items: SupplyItem[] = data.items ?? [];
      setCitizenInventory(me.id, items, data.safeDays ?? null);
      setSummary(data.summary ?? null);
      setSuppliesOpen(true);
    } catch {
      setSummary(t("sup.scanFail"));
    } finally {
      setScanning(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  return (
    <>
      <PanelHeader title={t("cit.helpNow")} icon={<HandHelping className="h-4 w-4 text-muted" />} />
      <PanelBody className="citizen-panel">
        <AskSupply
          openCount={myOpenCount}
          onAskHere={(category, label, urgency) =>
            addDemand({ pos: me.pos, category, label, urgency, citizenId: me.id })
          }
          onReset={() => clearMyDemand(me.id)}
        />
        <CommentsPanel role="citizen" />
        <button
          type="button"
          onClick={() => setSuppliesOpen((o) => !o)}
          className="flex w-full items-center justify-between rounded-xl border border-line bg-panel px-4 py-3 text-sm font-medium text-muted"
        >
          <span className="flex items-center gap-2">
            <Package className="h-4 w-4" />
            {t("cit.suppliesOptional")}
          </span>
          <ChevronDown className={`h-4 w-4 transition-transform ${suppliesOpen ? "rotate-180" : ""}`} />
        </button>
        {suppliesOpen && (
          <>
            <Card>
              <div className="text-[11px] uppercase tracking-wider text-dim">{t("sup.coveredFor")}</div>
              <div
                className="tabular mt-1 text-2xl font-semibold text-fg"
                style={safeStatus === "crit" ? { color: "#b91c1c" } : safeStatus === "warn" ? { color: "#b45309" } : undefined}
              >
                {safe.toFixed(1)} <span className="text-sm font-normal text-muted">{t("sup.days")}</span>
              </div>
              <Meter value={Math.min(safe, 10)} max={10} status={safeStatus} label={t("sup.vsTarget")} />
            </Card>
            <Card>
              <div className="mt-2 space-y-2">
                {me.inventory.length === 0 && (
                  <div className="rounded-lg border border-dashed border-line py-4 text-center text-xs text-dim">
                    {t("sup.empty")}
                  </div>
                )}
                {me.inventory.map((it, i) => {
                  const Icon = CATEGORY_META[it.category]?.icon ?? Package;
                  return (
                    <div key={i} className="flex items-center justify-between text-sm">
                      <span className="flex items-center gap-2 text-fg">
                        <Icon className="h-4 w-4 text-dim" />
                        {it.label}
                      </span>
                      <span className="tabular text-muted">
                        {it.quantity} {it.unit}
                      </span>
                    </div>
                  );
                })}
              </div>
              <input ref={fileRef} type="file" accept="image/*" capture="environment" hidden onChange={onFile} />
              <Btn className="mt-3 w-full" onClick={() => fileRef.current?.click()} disabled={scanning}>
                {scanning ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />}
                {scanning ? t("sup.scanning") : t("sup.scan")}
              </Btn>
              <AddItem onAdd={(item) => setCitizenInventory(me.id, [...me.inventory, item], me.safeDays)} />
              {summary && (
                <div className="mt-2 rounded-lg border border-line bg-bg2 p-2.5 text-xs leading-relaxed text-fg">
                  {summary}
                </div>
              )}
            </Card>
            <CreateLighthouse
              active={mapMode === "pick-lighthouse"}
              pendingPoint={mapMode === "pick-lighthouse" ? null : pendingPoint}
              onStart={() => setMapMode("pick-lighthouse")}
              onDone={(name, services) => {
                if (pendingPoint) {
                  addLighthouse({
                    name,
                    type: "citizen",
                    pos: pendingPoint,
                    status: "ok",
                    services,
                    occupancy: 0,
                    capacity: 15,
                    createdBy: me.id,
                  });
                  setPendingPoint(null);
                }
              }}
              onCancel={() => setPendingPoint(null)}
            />
          </>
        )}
      </PanelBody>
    </>
  );
}

function AddItem({ onAdd }: { onAdd: (item: SupplyItem) => void }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [label, setLabel] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [category, setCategory] = useState<SupplyCategory>("water");

  function submit() {
    const qty = Number(quantity);
    if (!label.trim() || !Number.isFinite(qty) || qty <= 0) return;
    onAdd({ category, label: label.trim(), quantity: qty, unit: "pcs" });
    setLabel("");
    setQuantity("1");
    setOpen(false);
  }

  if (!open) {
    return (
      <Btn className="mt-2 w-full" onClick={() => setOpen(true)}>
        <Plus className="h-4 w-4 text-muted" /> {t("sup.add")}
      </Btn>
    );
  }

  return (
    <div className="mt-2 space-y-2 rounded-lg border border-line bg-bg2 p-2.5">
      <div className="flex gap-2">
        <input
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          placeholder={t("sup.itemPlaceholder")}
          className="min-w-0 flex-1 rounded-lg border border-line bg-bg px-3 py-2 text-sm text-fg outline-none placeholder:text-dim focus:border-fg/40"
        />
        <input
          value={quantity}
          onChange={(e) => setQuantity(e.target.value)}
          type="number"
          min={1}
          className="w-16 rounded-lg border border-line bg-bg px-2 py-2 text-sm text-fg outline-none focus:border-fg/40"
        />
      </div>
      <div className="flex flex-wrap gap-1.5">
        {(Object.keys(CATEGORY_META) as SupplyCategory[]).map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => setCategory(c)}
            className={`rounded-md border px-2 py-1 text-xs ${category === c ? "border-fg bg-fg text-white" : "border-line bg-bg text-muted"}`}
          >
            {t(`cat.${c}`)}
          </button>
        ))}
      </div>
      <div className="flex gap-2">
        <Btn variant="primary" className="flex-1" onClick={submit}>
          {t("sup.addConfirm")}
        </Btn>
        <Btn variant="ghost" onClick={() => setOpen(false)}>
          <X className="h-4 w-4" />
        </Btn>
      </div>
    </div>
  );
}

const ALL_SERVICES = ["heat", "charging", "water", "food", "info"];

function CreateLighthouse({
  active,
  pendingPoint,
  onStart,
  onDone,
  onCancel,
}: {
  active: boolean;
  pendingPoint: [number, number] | null;
  onStart: () => void;
  onDone: (name: string, services: string[]) => void;
  onCancel: () => void;
}) {
  const t = useT();
  const [name, setName] = useState("");
  const [services, setServices] = useState<string[]>(["heat"]);
  const showForm = !!pendingPoint;

  return (
    <Card>
      <div className="flex items-center gap-2.5">
        <span className="grid h-8 w-8 place-items-center rounded-lg border border-line bg-bg2">
          <Home className="h-4 w-4 text-muted" />
        </span>
        <div>
          <div className="text-sm font-semibold text-fg">{t("space.title")}</div>
          <div className="text-[11px] text-muted">{t("space.sub")}</div>
        </div>
      </div>
      {!active && !showForm && (
        <Btn className="mt-3 w-full" onClick={onStart}>
          <Plus className="h-4 w-4" /> {t("space.place")}
        </Btn>
      )}
      {active && (
        <div className="mt-3 rounded-lg border border-line bg-bg2 p-2 text-[11px] text-muted">
          {t("space.click")}
        </div>
      )}
      {showForm && (
        <div className="mt-3 space-y-2">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t("space.namePlaceholder")}
            className="w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm text-fg outline-none placeholder:text-dim focus:border-fg/40"
          />
          <div className="flex flex-wrap gap-1.5">
            {ALL_SERVICES.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setServices((cur) => (cur.includes(s) ? cur.filter((x) => x !== s) : [...cur, s]))}
                className={`rounded-md border px-2 py-1 text-xs ${services.includes(s) ? "border-fg bg-fg text-white" : "border-line bg-bg text-muted"}`}
              >
                {s}
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            <Btn variant="primary" className="flex-1" onClick={() => { onDone(name || t("space.title"), services); setName(""); }}>
              {t("space.publish")}
            </Btn>
            <Btn variant="ghost" onClick={onCancel}>
              <X className="h-4 w-4" />
            </Btn>
          </div>
        </div>
      )}
    </Card>
  );
}

const ASK_OPTIONS: { category: SupplyCategory; key: string }[] = [
  { category: "power", key: "ask.phone" },
  { category: "water", key: "ask.water" },
  { category: "food", key: "ask.meal" },
  { category: "warmth", key: "ask.blankets" },
  { category: "medical", key: "ask.medical" },
];

function AskSupply({
  openCount,
  onAskHere,
  onReset,
}: {
  openCount: number;
  onAskHere: (c: SupplyCategory, l: string, u: Urgency) => void;
  onReset: () => void;
}) {
  const t = useT();
  const [sel, setSel] = useState(0);
  const [sent, setSent] = useState(false);

  return (
    <Card className="citizen-hero-card border-ok/30 p-4">
      <div className="text-center">
        <div className="text-lg font-bold text-fg">{t("ask.title")}</div>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
        {ASK_OPTIONS.map((o, i) => {
          const Icon = CATEGORY_META[o.category].icon;
          return (
            <button
              key={o.key}
              type="button"
              onClick={() => setSel(i)}
              className={`citizen-chip flex flex-col items-center gap-1.5 rounded-xl border px-2 py-3 text-xs font-medium ${
                sel === i ? "border-ok bg-okdim text-fg" : "border-line bg-bg text-muted"
              }`}
            >
              <Icon className="h-5 w-5" />
              {t(o.key)}
            </button>
          );
        })}
      </div>
      <Btn
        variant="primary"
        className="citizen-cta mt-4 w-full py-4 text-base"
        onClick={() => {
          onAskHere(ASK_OPTIONS[sel].category, t(ASK_OPTIONS[sel].key), "high");
          setSent(true);
          setTimeout(() => setSent(false), 2500);
        }}
      >
        {sent && <Check className="h-5 w-5" />}
        {sent ? t("ask.sentConfirm") : t("ask.send")}
      </Btn>
      {openCount > 0 && (
        <div className="mt-3 flex items-center justify-between text-xs text-muted">
          <span>{t("ask.mine", { n: openCount })}</span>
          <button type="button" onClick={onReset} className="inline-flex items-center gap-1 rounded-md border border-line px-2 py-1 font-medium">
            <RotateCcw className="h-3 w-3" /> {t("ask.reset")}
          </button>
        </div>
      )}
    </Card>
  );
}
