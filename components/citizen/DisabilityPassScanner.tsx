"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, Check, IdCard, Loader2, ScanLine, X } from "lucide-react";
import { useT } from "@/lib/i18n";
import type { VerifiedDisabilityPass } from "@/lib/disabilityPass";

declare global {
  interface Window {
    BarcodeDetector?: new (opts?: { formats?: string[] }) => {
      detect: (source: ImageBitmapSource) => Promise<{ rawValue: string }[]>;
    };
  }
}

export default function DisabilityPassScanner({
  verified,
  passId,
  issuer,
  entitlements,
  onVerified,
  onRemove,
}: {
  verified: boolean;
  passId?: string;
  issuer?: string;
  entitlements?: { mobility: boolean; sensory: boolean; cognitive: boolean };
  onVerified: (v: VerifiedDisabilityPass) => void;
  onRemove: () => void;
}) {
  const t = useT();
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [scanning, setScanning] = useState(false);
  const [manual, setManual] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cameraOk, setCameraOk] = useState(false);

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((tr) => tr.stop());
    streamRef.current = null;
    setScanning(false);
  }, []);

  useEffect(() => () => stopCamera(), [stopCamera]);

  async function submitCode(code: string) {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/disability-verify", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ passCode: code }),
      });
      const data = (await res.json()) as {
        ok: boolean;
        verification?: VerifiedDisabilityPass;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.verification) {
        setError(t("edc.error"));
        return;
      }
      stopCamera();
      onVerified(data.verification);
    } catch {
      setError(t("edc.error"));
    } finally {
      setLoading(false);
    }
  }

  async function startCamera() {
    setError(null);
    if (!window.BarcodeDetector) {
      setError(t("edc.cameraUnavailable"));
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setScanning(true);
      setCameraOk(true);
      const detector = new window.BarcodeDetector!({ formats: ["qr_code"] });
      const tick = async () => {
        if (!videoRef.current || !streamRef.current) return;
        try {
          const codes = await detector.detect(videoRef.current);
          const val = codes[0]?.rawValue;
          if (val) {
            await submitCode(val);
            return;
          }
        } catch {
          /* frame not ready */
        }
        if (streamRef.current) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    } catch {
      setError(t("edc.cameraDenied"));
    }
  }

  if (verified) {
    return (
      <div className="space-y-3">
        <div className="rounded-[var(--radius-sm)] border border-line bg-panel2 px-4 py-3">
          <div className="flex items-start gap-3">
            <div className="grid h-10 w-10 shrink-0 place-items-center rounded-[var(--radius-sm)] bg-elev text-fg">
              <Check className="h-5 w-5" strokeWidth={2} />
            </div>
            <div className="min-w-0 flex-1">
              <div className="font-medium text-fg">{t("edc.verified")}</div>
              <div className="mt-0.5 truncate text-xs text-muted">{passId}</div>
              {issuer && <div className="text-xs text-dim">{issuer}</div>}
            </div>
          </div>
          {entitlements && (
            <ul className="mt-3 space-y-1 text-sm text-muted">
              {entitlements.mobility && <li>• {t("cit.disabilityMobility")}</li>}
              {entitlements.sensory && <li>• {t("cit.disabilitySensory")}</li>}
              {entitlements.cognitive && <li>• {t("cit.disabilityCognitive")}</li>}
            </ul>
          )}
        </div>
        <button
          type="button"
          className="app-cta-secondary flex w-full items-center justify-center gap-2 rounded-[var(--radius-sm)] py-2.5 text-sm"
          onClick={onRemove}
        >
          <X className="h-4 w-4" /> {t("edc.remove")}
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted">{t("edc.hint")}</p>

      {scanning ? (
        <div className="overflow-hidden rounded-[var(--radius-sm)] border border-line bg-black">
          <video ref={videoRef} className="aspect-[4/3] w-full object-cover" playsInline muted />
          <div className="flex items-center justify-between gap-2 px-3 py-2 text-xs text-muted">
            <span className="flex items-center gap-1.5">
              <ScanLine className="h-3.5 w-3.5 animate-pulse" /> {t("edc.scanning")}
            </span>
            <button type="button" className="text-fg underline" onClick={stopCamera}>
              {t("edc.cancelScan")}
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          className="app-cta flex w-full items-center justify-center gap-2 py-3"
          onClick={() => void startCamera()}
          disabled={loading}
        >
          <Camera className="h-4 w-4" /> {t("edc.scanQr")}
        </button>
      )}

      <div className="relative py-2 text-center text-xs text-dim">
        <span className="bg-panel px-2">{t("edc.orManual")}</span>
        <div className="absolute inset-x-0 top-1/2 -z-10 h-px bg-line" />
      </div>

      <label className="block text-sm text-muted" htmlFor="edc-manual">{t("edc.manualLabel")}</label>
      <div className="flex gap-2">
        <input
          id="edc-manual"
          className="input-field flex-1 font-mono text-sm"
          value={manual}
          onChange={(e) => setManual(e.target.value.toUpperCase())}
          placeholder="EU-DC-DE-12345678"
          autoComplete="off"
        />
        <button
          type="button"
          className="pill-btn-fill shrink-0 px-4"
          disabled={loading || !manual.trim()}
          onClick={() => void submitCode(manual.trim())}
        >
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <IdCard className="h-4 w-4" />}
        </button>
      </div>

      <p className="text-[11px] text-dim">{t("edc.demoHint")}</p>

      {error && (
        <div className="rounded-[var(--radius-sm)] border border-line bg-panel2 px-3 py-2 text-sm text-fg">
          {error}
        </div>
      )}
      {cameraOk && !scanning && !error && (
        <p className="text-xs text-dim">{t("edc.cameraUnavailable")}</p>
      )}
    </div>
  );
}
