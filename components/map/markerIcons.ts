// ============================================================
// Shared SVG builders for map markers + legend swatches.
// Official sites use the international civil-protection emblem
// (blue triangle on orange circle, cf. BBK Katastrophenleuchtturm).
// ============================================================

export const CIVIL_ORANGE = "#f97316";
export const CIVIL_BLUE = "#1d4ed8";

/** Official lighthouse: friendly orange map pin (civil-protection emblem:
    blue triangle on a white disc), thin dark outline for satellite contrast. */
export function officialPinSvg(h = 38, statusHex?: string): string {
  const w = Math.round((30 / 38) * h);
  return `
  <svg width="${w}" height="${h}" viewBox="0 0 30 38" fill="none">
    <path d="M15 37C15 37 27.5 22.8 27.5 13.2A12.5 12.5 0 1 0 2.5 13.2C2.5 22.8 15 37 15 37Z" fill="${CIVIL_ORANGE}" stroke="#3f3f46" stroke-width="1.2"/>
    <circle cx="15" cy="13.2" r="8.6" fill="#ffffff"/>
    <path d="M15 7.9 L20.1 16.7 H9.9 Z" fill="${CIVIL_BLUE}"/>
    ${statusHex ? `<circle cx="25" cy="5" r="4" fill="${statusHex}" stroke="#ffffff" stroke-width="1.4"/>` : ""}
  </svg>`;
}

/** Citizen safe space: smaller white pin with a dark house glyph (private variant). */
export function citizenPinSvg(h = 30): string {
  const w = Math.round((24 / 30) * h);
  return `
  <svg width="${w}" height="${h}" viewBox="0 0 24 30" fill="none">
    <path d="M12 29C12 29 21.5 17.6 21.5 10.3A9.5 9.5 0 1 0 2.5 10.3C2.5 17.6 12 29 12 29Z" fill="#ffffff" stroke="#52525b" stroke-width="1.5"/>
    <path d="M7.6 10.4 L12 6.6 L16.4 10.4 M9 9.6 V14.4 H15 V9.6" stroke="#18181b" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
  </svg>`;
}

/** Shelter / bunker: dark concrete square badge with a clear white shield. */
export function shelterBadgeSvg(s = 30): string {
  return `
  <svg width="${s}" height="${s}" viewBox="0 0 30 30" fill="none">
    <rect x="1.5" y="1.5" width="27" height="27" rx="6" fill="#3f3f46" stroke="#ffffff" stroke-width="1.5"/>
    <svg x="6.5" y="6" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
      <path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/>
    </svg>
  </svg>`;
}

/** Conterbase container module: orange container-shaped badge (corner posts,
    corrugation, charging bolt) — same civil-protection family, clearly not a bus. */
export function containerBadgeSvg(w = 34, statusHex?: string): string {
  const h = Math.round((26 / 34) * w);
  return `
  <svg width="${w}" height="${h}" viewBox="0 0 34 26" fill="none">
    <path d="M4.5 20.5v3M29.5 20.5v3" stroke="#3f3f46" stroke-width="2"/>
    <rect x="1.5" y="2.5" width="31" height="18.5" rx="3" fill="${CIVIL_ORANGE}" stroke="#ffffff" stroke-width="1.6"/>
    <path d="M8.5 5v13.5M25.5 5v13.5" stroke="rgba(255,255,255,.45)" stroke-width="1.4"/>
    <svg x="11" y="4.5" width="12" height="14.5" viewBox="0 0 24 24" fill="#ffffff">
      <path d="M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z"/>
    </svg>
    ${statusHex ? `<circle cx="30" cy="4" r="3.6" fill="${statusHex}" stroke="#ffffff" stroke-width="1.3"/>` : ""}
  </svg>`;
}

/** AI-proposed site: neutral dark pin with a plus glyph (used inside a dashed ring). */
export function proposalPinSvg(h = 36): string {
  const w = Math.round((30 / 38) * h);
  return `
  <svg width="${w}" height="${h}" viewBox="0 0 30 38" fill="none">
    <path d="M15 37C15 37 27.5 22.8 27.5 13.2A12.5 12.5 0 1 0 2.5 13.2C2.5 22.8 15 37 15 37Z" fill="#18181b" stroke="#ffffff" stroke-width="1.5"/>
    <path d="M15 8.6 V17.8 M10.4 13.2 H19.6" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round"/>
  </svg>`;
}

// front-facing bus (lucide "bus-front"): instantly reads as a bus
const BUS_GLYPH = (s: number) => `
  <svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="#18181b" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <path d="M4 6 2 7"/><path d="M10 6h4"/><path d="m22 7-2-1"/>
    <rect width="16" height="16" x="4" y="3" rx="2"/>
    <path d="M4 11h16"/><path d="M8 15h.01"/><path d="M16 15h.01"/>
    <path d="M6 19v2"/><path d="M18 19v2"/>
  </svg>`;

/** Care bus: white card badge with a clear status ring; optional deployed pulse ring. */
export function busBadgeHtml(color: string, size = 34, pulse = false, pad = 10): string {
  const box = size + pad;
  return `
    <div style="position:relative;display:grid;place-items:center;width:${box}px;height:${box}px;">
      ${pulse ? `<span style="position:absolute;width:${size + 8}px;height:${size + 8}px;border-radius:12px;border:1.5px solid ${color};" class="ping-ring"></span>` : ""}
      <div style="width:${size}px;height:${size}px;border-radius:10px;background:#ffffff;display:grid;place-items:center;box-shadow:0 2px 8px rgba(0,0,0,.35);border:2.5px solid ${color};">
        ${BUS_GLYPH(Math.round(size * 0.55))}
      </div>
    </div>`;
}

/** Population cluster: neutral count badge (people per area). */
export function clusterBadgeHtml(count: number): string {
  return `
    <div style="display:flex;justify-content:center;width:52px;">
      <div style="display:flex;align-items:center;gap:3.5px;padding:2px 7px;border-radius:999px;background:#ffffff;border:1px solid #d4d4d8;box-shadow:0 1px 4px rgba(0,0,0,.3);color:#18181b;font-size:11px;font-weight:600;line-height:1.4;white-space:nowrap;">
        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#52525b" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></svg>
        ${count}
      </div>
    </div>`;
}

/** Side-view bus for close zoom ("3D" feel: body highlight, road shadow,
    spinning wheels + gentle bob while driving). Flip for westbound headings. */
export function busSideSvg(bodyColor: string, size = 52, driving = false): string {
  const h = Math.round((30 / 52) * size);
  return `
  <svg width="${size}" height="${h}" viewBox="0 0 52 30" fill="none" class="bus3d${driving ? " driving" : ""}">
    <ellipse cx="26" cy="27" rx="21" ry="2.6" fill="rgba(0,0,0,.28)"/>
    <g class="bus-body">
      <rect x="3" y="4" width="46" height="18" rx="4" fill="${bodyColor}" stroke="#ffffff" stroke-width="1.4"/>
      <rect x="3" y="4" width="46" height="6.5" rx="4" fill="rgba(255,255,255,.28)"/>
      <rect x="7" y="8" width="7.5" height="6.5" rx="1.2" fill="#dbeafe"/>
      <rect x="16.5" y="8" width="7.5" height="6.5" rx="1.2" fill="#dbeafe"/>
      <rect x="26" y="8" width="7.5" height="6.5" rx="1.2" fill="#dbeafe"/>
      <rect x="37" y="8" width="8" height="12.5" rx="1.2" fill="#bfdbfe"/>
      <rect x="5.5" y="17.5" width="29" height="2.2" rx="1.1" fill="rgba(255,255,255,.5)"/>
    </g>
    <g class="wheel"><circle cx="13" cy="23.5" r="4" fill="#18181b" stroke="#ffffff" stroke-width="1.2"/><path d="M13 20.6v5.8M10.1 23.5h5.8" stroke="#71717a" stroke-width="1.1"/></g>
    <g class="wheel"><circle cx="38" cy="23.5" r="4" fill="#18181b" stroke="#ffffff" stroke-width="1.2"/><path d="M38 20.6v5.8M35.1 23.5h5.8" stroke="#71717a" stroke-width="1.1"/></g>
  </svg>`;
}

/** Close-zoom fleet/live bus: side bus + name chip underneath. */
export function bus3dHtml(opts: {
  color: string;
  name: string;
  driving: boolean;
  flip: boolean;
  size?: number;
}): string {
  const { color, name, driving, flip, size = 52 } = opts;
  return `
    <div style="display:flex;flex-direction:column;align-items:center;gap:1px;">
      <div style="${flip ? "transform:scaleX(-1);" : ""}">${busSideSvg(color, size, driving)}</div>
      <span style="font-size:9.5px;font-weight:700;line-height:1.3;color:#ffffff;background:${color};border-radius:4px;padding:0 4px;box-shadow:0 1px 2px rgba(0,0,0,.3);white-space:nowrap;">${name}</span>
    </div>`;
}

/** Mid-zoom bus: compact badge + name chip (line number stays readable). */
export function busLabeledHtml(color: string, name: string): string {
  return `
    <div style="display:flex;flex-direction:column;align-items:center;gap:1px;">
      ${busBadgeHtml(color, 26, false, 4)}
      <span style="font-size:9px;font-weight:700;line-height:1.3;color:#ffffff;background:${color};border-radius:4px;padding:0 3.5px;box-shadow:0 1px 2px rgba(0,0,0,.3);white-space:nowrap;">${name}</span>
    </div>`;
}

/** Far-zoom bus: small status-coloured dot. */
export function busDotHtml(color: string): string {
  return `<span style="display:block;width:10px;height:10px;border-radius:50%;background:${color};border:1.5px solid #ffffff;box-shadow:0 1px 3px rgba(0,0,0,.4);"></span>`;
}

/** Aggregated demand: one red-family point that grows with the request count. */
export function demandHtml(color: string, count: number): string {
  const size = Math.min(22 + (count - 1) * 5, 46);
  const dot = Math.min(9 + (count - 1) * 3.5, 26);
  return `
    <div style="position:relative;display:grid;place-items:center;width:${size}px;height:${size}px;">
      <span style="position:absolute;width:${size}px;height:${size}px;border-radius:50%;border:1.5px solid ${color};" class="ping-ring"></span>
      <div style="display:grid;place-items:center;width:${dot}px;height:${dot}px;border-radius:50%;background:${color};border:1.5px solid #ffffff;color:#ffffff;font-size:10px;font-weight:700;">${count > 1 ? count : ""}</div>
    </div>`;
}

/** Care point: white circled dot. Pulsing ring while open, amber ring while
    being served, subtle check when served. Hubs are larger with a heat glyph. */
export function carePointHtml(
  status: "open" | "being-served" | "served",
  isHub = false,
  scale = 1,
): string {
  const size = Math.round((isHub ? 40 : 28) * scale);
  const inner = Math.round((isHub ? 26 : 17) * scale);
  const ring = status === "open" ? "#b91c1c" : status === "being-served" ? "#b45309" : "#16a34a";
  const glyph =
    status === "served"
      ? `<svg width="${Math.round(inner * 0.62)}" height="${Math.round(inner * 0.62)}" viewBox="0 0 24 24" fill="none" stroke="#16a34a" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>`
      : isHub
        ? `<svg width="${Math.round(inner * 0.66)}" height="${Math.round(inner * 0.66)}" viewBox="0 0 24 24" fill="none" stroke="#b45309" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/></svg>`
        : `<span style="display:block;width:${Math.round(inner * 0.42)}px;height:${Math.round(inner * 0.42)}px;border-radius:50%;background:#18181b;"></span>`;
  return `
    <div style="position:relative;display:grid;place-items:center;width:${size}px;height:${size}px;">
      ${status !== "served" ? `<span class="ping-ring" style="position:absolute;width:${size - 4}px;height:${size - 4}px;border-radius:50%;border:2px solid ${ring};"></span>` : ""}
      <span style="display:grid;place-items:center;width:${inner}px;height:${inner}px;border-radius:50%;background:#ffffff;border:2px solid ${status === "served" ? "#16a34a" : "#18181b"};box-shadow:0 1px 4px rgba(0,0,0,.4);">
        ${glyph}
      </span>
    </div>`;
}

/** Grid substation: small neutral square badge with a bolt (infrastructure layer). */
export function substationSvg(s = 22, failed = false): string {
  const fill = failed ? "#b91c1c" : "#52525b";
  return `
  <svg width="${s}" height="${s}" viewBox="0 0 22 22" fill="none" class="substation-glyph">
    <rect x="1.5" y="1.5" width="19" height="19" rx="4.5" fill="${fill}" stroke="#ffffff" stroke-width="1.5"/>
    <path d="M12.4 3.8 6.2 12h4l-1 6.2L15.8 10h-4z" fill="#ffffff"/>
  </svg>`;
}

/** HQ depot: dark warehouse badge (where care buses refill). */
export function depotSvg(s = 30): string {
  return `
  <svg width="${s}" height="${s}" viewBox="0 0 30 30" fill="none">
    <rect x="1.5" y="1.5" width="27" height="27" rx="6" fill="#18181b" stroke="#ffffff" stroke-width="1.5"/>
    <svg x="6" y="6" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
      <path d="M22 8.35V20a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8.35A2 2 0 0 1 3.26 6.5l8-3.2a2 2 0 0 1 1.48 0l8 3.2A2 2 0 0 1 22 8.35Z"/>
      <path d="M6 18h12"/><path d="M6 14h12"/><rect width="12" height="12" x="6" y="10"/>
    </svg>
  </svg>`;
}

/** Legend swatch: dashed ring like the AI-proposal marker base. */
export function proposalRingSvg(s = 16): string {
  return `
  <svg width="${s}" height="${s}" viewBox="0 0 16 16" fill="none">
    <circle cx="8" cy="8" r="6.5" stroke="#18181b" stroke-width="1.5" stroke-dasharray="3 2.5"/>
    <path d="M8 5.4 V10.6 M5.4 8 H10.6" stroke="#18181b" stroke-width="1.5" stroke-linecap="round"/>
  </svg>`;
}
