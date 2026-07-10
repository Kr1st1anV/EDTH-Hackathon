"use client";

import dynamic from "next/dynamic";

const MapView = dynamic(() => import("./MapView"), {
  ssr: false,
  loading: () => (
    <div className="grid h-full w-full place-items-center bg-bg2">
      <div className="flex items-center gap-3 text-muted text-sm">
        <span className="h-2 w-2 rounded-full bg-fg pulse" />
        Acquiring satellite imagery
      </div>
    </div>
  ),
});

export default function MapPanel() {
  return <MapView />;
}
