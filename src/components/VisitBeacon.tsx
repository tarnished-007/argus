"use client";
import { useEffect } from "react";
import { usePathname } from "next/navigation";

/** Tells Argus which page the client opened (only mounted for the view-only login). */
export default function VisitBeacon() {
  const path = usePathname();
  useEffect(() => {
    if (!path || path === "/login" || path.startsWith("/oauth")) return;
    fetch("/api/visit", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ path }), keepalive: true }).catch(() => {});
  }, [path]);
  return null;
}
