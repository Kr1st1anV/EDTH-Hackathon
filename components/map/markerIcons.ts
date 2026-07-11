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

/** Care point: unmistakably a HOUSE — blue badge with a white house glyph.
    Pulsing ring says what's happening (red = waiting for a bus, amber =
    being served); served points turn green. Hubs are bigger and carry a
    flame dot (heated, networked bus camp). */
export function carePointHtml(
  status: "open" | "being-served" | "served",
  isHub = false,
  scale = 1,
  crew = 0,
  ready = false,
): string {
  const size = Math.round((isHub ? 44 : 32) * scale);
  const inner = Math.round((isHub ? 30 : 22) * scale);
  const ring = status === "open" ? "#b91c1c" : "#b45309";
  const bg = status === "served" ? "#16a34a" : "#2563eb";
  // fully crewed hub: solid green "ready" ring instead of the pulsing
  // alert ring, plus the crew counter — three buses standing, camp is live
  const crewCap = isHub ? 3 : 2;
  const counter =
    isHub || crew > 0
      ? `<span style="position:absolute;left:-4px;bottom:-3px;display:inline-flex;align-items:center;padding:1px 5px;border-radius:999px;background:${ready ? "#16a34a" : "#18181b"};border:1.4px solid #ffffff;box-shadow:0 1px 3px rgba(0,0,0,.4);font:700 9px/1.4 system-ui;color:#ffffff;white-space:nowrap;">${crew}/${crewCap}</span>`
      : "";
  const house = `<svg width="${Math.round(inner * 0.68)}" height="${Math.round(inner * 0.68)}" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/><path d="M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>`;
  const flame = isHub
    ? `<span style="position:absolute;right:-3px;top:-3px;display:grid;place-items:center;width:${Math.round(size * 0.4)}px;height:${Math.round(size * 0.4)}px;border-radius:50%;background:#b45309;border:1.6px solid #ffffff;box-shadow:0 1px 3px rgba(0,0,0,.4);"><svg width="${Math.round(size * 0.24)}" height="${Math.round(size * 0.24)}" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/></svg></span>`
    : "";
  const ringHtml = ready
    ? `<span style="position:absolute;width:${size - 4}px;height:${size - 4}px;border-radius:50%;border:2.4px solid #16a34a;"></span>`
    : status !== "served"
      ? `<span class="ping-ring" style="position:absolute;width:${size - 4}px;height:${size - 4}px;border-radius:50%;border:2.2px solid ${ring};"></span>`
      : "";
  return `
    <div style="position:relative;display:grid;place-items:center;width:${size}px;height:${size}px;">
      ${ringHtml}
      <span style="position:relative;display:grid;place-items:center;width:${inner}px;height:${inner}px;border-radius:${Math.round(inner * 0.3)}px;background:${bg};border:2px solid #ffffff;box-shadow:0 1px 5px rgba(0,0,0,.45);">
        ${house}
        ${flame}
        ${counter}
      </span>
    </div>`;
}

/** Black spot: immobile people (care home / hospital / dialysis) — the
    patrol comes to THEM. Dark badge, red ring while a visit is overdue. */
export function blackSpotSvg(kind: string, s = 26, overdue = false): string {
  const glyph =
    kind === "hospital"
      ? `<path d="M12 6v12M6 12h12" stroke="#ffffff" stroke-width="2.6" stroke-linecap="round"/>`
      : kind === "dialysis"
        ? `<path d="M12 4c3.5 4.2 5.5 6.9 5.5 9.5a5.5 5.5 0 1 1-11 0C6.5 10.9 8.5 8.2 12 4z" fill="#ffffff"/>`
        : kind === "station"
          ? `<text x="12" y="16.5" font-size="12" font-weight="800" fill="#ffffff" text-anchor="middle" font-family="system-ui,sans-serif">U</text>`
          : `<path d="M3 18v-6a2 2 0 0 1 2-2h8a4 4 0 0 1 4 4v4M3 18h18M7 10V7" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`;
  return `
  <span style="position:relative;display:grid;place-items:center;width:${s}px;height:${s}px;">
    ${overdue ? `<span class="ping-ring" style="position:absolute;width:${s - 2}px;height:${s - 2}px;border-radius:9px;border:2px solid #b91c1c;"></span>` : ""}
    <svg width="${Math.round(s * 0.82)}" height="${Math.round(s * 0.82)}" viewBox="0 0 24 24" fill="none">
      <rect x="1.5" y="1.5" width="21" height="21" rx="6" fill="#334155" stroke="#ffffff" stroke-width="1.6"/>
      ${glyph}
    </svg>
  </span>`;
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

/** "I am here": waving person on a white halo disc — marks the citizen's
    own position after they place themselves on the map. */
export function personWaveHtml(size = 40): string {
  return `
  <div style="position:relative;width:${size}px;height:${size}px;">
    <span style="position:absolute;inset:0;border-radius:50%;background:#ffffff;border:2px solid ${CIVIL_BLUE};box-shadow:0 1px 6px rgba(0,0,0,.4);"></span>
    <svg style="position:absolute;inset:0;" width="${size}" height="${size}" viewBox="0 0 40 40" fill="none">
      <circle cx="20" cy="11.5" r="4.4" fill="${CIVIL_BLUE}"/>
      <path d="M20 16.5 V26.5 M20 19.5 L14.5 23.5 M20 26.5 L15.5 33.5 M20 26.5 L24.5 33.5"
        stroke="${CIVIL_BLUE}" stroke-width="2.6" stroke-linecap="round"/>
      <path d="M20 19.5 L26 14.5" stroke="${CIVIL_BLUE}" stroke-width="2.6" stroke-linecap="round">
        <animateTransform attributeName="transform" type="rotate" values="0 20 19.5; 26 20 19.5; 0 20 19.5" dur="1.1s" repeatCount="indefinite"/>
      </path>
    </svg>
  </div>`;
}

/** Critical-infrastructure badges: hospital (red cross), waterworks
    (blue droplet), fuel station (dark pump). Own map layer, default off. */
export function kritisBadgeSvg(kind: "hospital" | "water" | "fuel", s = 24): string {
  const shell = (fill: string, glyph: string) => `
  <svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none">
    <rect x="1.5" y="1.5" width="21" height="21" rx="5" fill="${fill}" stroke="#ffffff" stroke-width="1.5"/>
    ${glyph}
  </svg>`;
  if (kind === "hospital") {
    return shell(
      "#b91c1c",
      `<path d="M12 6.5 V17.5 M6.5 12 H17.5" stroke="#ffffff" stroke-width="2.6" stroke-linecap="round"/>`,
    );
  }
  if (kind === "water") {
    return shell(
      "#0369a1",
      `<path d="M12 5.5 C12 5.5 6.8 11 6.8 14.2 A5.2 5.2 0 0 0 17.2 14.2 C17.2 11 12 5.5 12 5.5 Z" fill="#ffffff"/>`,
    );
  }
  return shell(
    "#3f3f46",
    `<path d="M7 18 V7 A1.5 1.5 0 0 1 8.5 5.5 H12.5 A1.5 1.5 0 0 1 14 7 V18 M6 18 H15 M14 10 H16 A1.5 1.5 0 0 1 17.5 11.5 V15 A1.2 1.2 0 0 0 20 15 V9.5 L17.8 7.3" stroke="#ffffff" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
     <path d="M9 8 H12" stroke="#ffffff" stroke-width="1.7" stroke-linecap="round"/>`,
  );
}
