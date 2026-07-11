"use client";

import { useRef, useState } from "react";
import { useAppStore } from "@/store/useAppStore";
import { PanelHeader, PanelBody } from "@/components/panels/shared/PanelShell";
import { Card, SectionTitle, Btn, Meter } from "@/components/ui/primitives";
import { CATEGORY_META } from "@/lib/status";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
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
  ListChecks,
  RotateCcw,
  ChevronDown,
  MessageSquare,
  Send,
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
  // primitive selector (a filtered array would re-create on every snapshot)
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
  const [suppliesOpen, setSuppliesOpen] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [summary, setSummary] = useState<string | null>(null);
  const [advice, setAdvice] = useState<string | null>(null);
  const [adviceLoading, setAdviceLoading] = useState(false);

  // ---- photo -> AI inventory ----
  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setScanning(true);
    setSummary(null);
    setAdvice(null);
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
    } catch {
      setSummary(t("sup.scanFail"));
    } finally {
      setScanning(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function getAdvice() {
    setAdviceLoading(true);
    try {
      const res = await fetch("/api/recommend", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ inventory: me.inventory, householdSize: me.householdSize, safeDays: me.safeDays, lang }),
      });
      const data = await res.json();
      setAdvice(data.text);
    } finally {
      setAdviceLoading(false);
    }
  }

  return (
    <>
      <PanelHeader title={t("ask.title")} sub={t("ask.sub")} icon={<HandHelping className="h-4 w-4 text-muted" />} />
      <PanelBody>
        {/* HELP ASK — the phone app's primary action, big tap targets */}
        <AskSupply
          openCount={myOpenCount}
          onAskHere={(category, label, urgency) =>
            addDemand({ pos: me.pos, category, label, urgency, citizenId: me.id })
          }
          onReset={() => clearMyDemand(me.id)}
        />


        {/* MY SUPPLIES — collapsible, safe-days always visible in the header */}
        <Card>
          <button
            onClick={() => setSuppliesOpen((o) => !o)}
            className="flex w-full items-center justify-between"
          >
            <span className="flex items-center gap-2.5">
              <span className="grid h-8 w-8 place-items-center rounded-lg border border-line bg-bg2">
                <Package className="h-4 w-4 text-muted" />
              </span>
              <span className="text-sm font-semibold text-fg">{t("sup.title")}</span>
            </span>
            <span className="flex items-center gap-2">
              <span
                className="tabular text-xs font-semibold text-fg"
                style={safeStatus === "crit" ? { color: "#b91c1c" } : safeStatus === "warn" ? { color: "#b45309" } : undefined}
              >
                {safe.toFixed(1)} {t("sup.days")}
              </span>
              <ChevronDown
                className={cn("h-4 w-4 text-dim transition-transform", suppliesOpen && "rotate-180")}
              />
            </span>
          </button>
          {suppliesOpen && (
          <div className="mt-3 space-y-3">
          <div>
          <div className="text-[11px] uppercase tracking-wider text-dim">{t("sup.coveredFor")}</div>
          <div
            className="tabular mt-1 text-3xl font-semibold text-fg"
            style={safeStatus === "crit" ? { color: "#b91c1c" } : safeStatus === "warn" ? { color: "#b45309" } : undefined}
          >
            {safe.toFixed(1)} <span className="text-base font-normal text-muted">{t("sup.days")}</span>
          </div>
          <div className="mt-2">
            <Meter value={Math.min(safe, 10)} max={10} status={safeStatus} label={t("sup.vsTarget")} right={`${Math.round((safe / 10) * 100)}%`} />
          </div>
          {/* at-a-glance chips: what I actually have, without scrolling */}
          {me.inventory.length > 0 && (
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {me.inventory.slice(0, 6).map((it, i) => {
                const Icon = CATEGORY_META[it.category]?.icon ?? Package;
                return (
                  <span
                    key={i}
                    className="inline-flex items-center gap-1 rounded-md bg-elev px-2 py-1 text-[11px] tabular text-fg"
                  >
                    <Icon className="h-3 w-3 text-dim" /> {it.quantity} {it.unit}
                  </span>
                );
              })}
              {me.inventory.length > 6 && (
                <span className="inline-flex items-center rounded-md bg-elev px-2 py-1 text-[11px] text-dim">
                  +{me.inventory.length - 6}
                </span>
              )}
            </div>
          )}
          {safe < 1 && (
            <div className="mt-2 rounded-lg border border-crit/30 bg-critdim p-2 text-[11px] text-crit">
              {t("sup.low")}
            </div>
          )}
          </div>

          <div className="border-t border-line pt-3">
          <SectionTitle right={<span className="text-[11px] text-dim">{me.inventory.length}</span>}>
            {t("sup.items")}
          </SectionTitle>
          <div className="mt-2 space-y-2">
            {me.inventory.length === 0 && (
              <div className="rounded-lg border border-dashed border-line py-6 text-center text-xs text-dim">
                {t("sup.empty")}
              </div>
            )}
            {me.inventory.map((it, i) => {
              const Icon = CATEGORY_META[it.category]?.icon ?? Package;
              return (
                <div key={i} className="flex items-center justify-between text-sm">
                  <span className="flex items-center gap-2.5 text-fg">
                    <Icon className="h-4 w-4 text-dim" />
                    {it.label}
                  </span>
                  <span className="tabular text-muted">
                    {it.quantity} {it.unit}
                    {it.daysCoverage != null && (
                      <span className="ml-2 text-dim">~{it.daysCoverage}d</span>
                    )}
                  </span>
                </div>
              );
            })}
          </div>

          <input ref={fileRef} type="file" accept="image/*" capture="environment" hidden onChange={onFile} />
          <Btn variant="primary" className="mt-3 w-full" onClick={() => fileRef.current?.click()} disabled={scanning}>
            {scanning ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />}
            {scanning ? t("sup.scanning") : t("sup.scan")}
          </Btn>
          <AddItem
            onAdd={(item) =>
              setCitizenInventory(me.id, [...me.inventory, item], me.safeDays)
            }
          />
          {summary && (
            <div className="mt-2 rounded-lg border border-line bg-bg2 p-2.5 text-xs leading-relaxed text-fg">
              {summary}
            </div>
          )}
          {me.inventory.length > 0 && (
            <>
              <Btn className="mt-2 w-full" onClick={getAdvice} disabled={adviceLoading}>
                {adviceLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ListChecks className="h-4 w-4 text-muted" />}
                {t("sup.stockUp")}
              </Btn>
              {advice && (
                <div className="mt-2 whitespace-pre-wrap rounded-lg border border-line bg-bg2 p-2.5 text-xs leading-relaxed text-fg">
                  {advice}
                </div>
              )}
            </>
          )}
          </div>
          </div>
          )}
        </Card>

        {/* HELP CREATE */}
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

        {/* free-text note straight to command — collapsed by default */}
        <NoteToCommand
          onSend={(text) =>
            addDemand({ pos: me.pos, category: "other", label: text, urgency: "medium", citizenId: me.id })
          }
        />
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

  // when a point was picked, show the form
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
        <Btn variant="primary" className="mt-3 w-full" onClick={onStart}>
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

/** The phone app's core: pick what you need on big tiles, hit send.
    No urgency jargon — medical is automatically treated as urgent. */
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
    <Card>
      <div className="text-center text-base font-semibold text-fg">{t("ask.need")}</div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        {ASK_OPTIONS.map((o, i) => {
          const Icon = CATEGORY_META[o.category].icon;
          return (
            <button
              key={o.key}
              onClick={() => setSel(i)}
              className={cn(
                "flex flex-col items-center gap-1.5 rounded-xl border px-2 py-3 text-xs font-medium transition-colors",
                sel === i ? "border-fg bg-fg text-white" : "border-line bg-bg text-muted hover:bg-bg2",
              )}
            >
              <Icon className="h-5 w-5" /> {t(o.key)}
            </button>
          );
        })}
      </div>
      <Btn
        variant="primary"
        className="mt-3 w-full py-2.5"
        onClick={() => {
          const o = ASK_OPTIONS[sel];
          onAskHere(o.category, t(o.key), o.category === "medical" ? "high" : "medium");
          setSent(true);
          setTimeout(() => setSent(false), 2500);
        }}
      >
        {sent && <Check className="h-4 w-4" />}
        {sent ? t("ask.sent") : t("ask.send")}
      </Btn>
      {openCount > 0 && (
        <div className="mt-2 flex items-center justify-between text-[11px] text-muted">
          <span>{t("ask.mine", { n: openCount })}</span>
          <button
            onClick={onReset}
            className="inline-flex items-center gap-1 rounded-md border border-line px-2 py-1 font-medium text-muted transition-colors hover:bg-elev hover:text-fg"
          >
            <RotateCcw className="h-3 w-3" /> {t("ask.reset")}
          </button>
        </div>
      )}
    </Card>
  );
}

/** Free-text note to command ("3rd floor, 2 elderly, need insulin"). */
function NoteToCommand({ onSend }: { onSend: (text: string) => void }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [sent, setSent] = useState(false);
  return (
    <Card>
      <button onClick={() => setOpen((o) => !o)} className="flex w-full items-center justify-between">
        <span className="flex items-center gap-2.5">
          <span className="grid h-8 w-8 place-items-center rounded-lg border border-line bg-bg2">
            <MessageSquare className="h-4 w-4 text-muted" />
          </span>
          <span className="text-left">
            <span className="block text-sm font-semibold text-fg">{t("note.title")}</span>
            <span className="block text-[11px] text-muted">{t("note.sub")}</span>
          </span>
        </span>
        <ChevronDown className={cn("h-4 w-4 shrink-0 text-dim transition-transform", open && "rotate-180")} />
      </button>
      {open && (
      <>
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={3}
        placeholder={t("note.placeholder")}
        className="mt-3 w-full resize-none rounded-lg border border-line bg-bg px-3 py-2 text-sm text-fg outline-none placeholder:text-dim focus:border-fg/40"
      />
      <Btn
        variant="primary"
        className="mt-2 w-full"
        disabled={!text.trim()}
        onClick={() => {
          onSend(text.trim().slice(0, 120));
          setText("");
          setSent(true);
          setTimeout(() => setSent(false), 2500);
        }}
      >
        {sent ? <Check className="h-4 w-4" /> : <Send className="h-4 w-4" />}
        {sent ? t("ask.sent") : t("note.send")}
      </Btn>
      </>
      )}
    </Card>
  );
}
