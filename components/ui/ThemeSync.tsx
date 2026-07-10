"use client";

import { useEffect } from "react";
import { useAppStore } from "@/store/useAppStore";

/** Keeps `data-theme` on `<html>` in sync with persisted store. */
export default function ThemeSync() {
  const theme = useAppStore((s) => s.theme);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", theme === "dark" ? "#09090b" : "#fafafa");
  }, [theme]);

  return null;
}
