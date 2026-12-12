"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { LayoutDashboard, Search, Building2, Bookmark, Store, Newspaper, Calculator, Sparkles, Settings, Menu, X, Activity } from "lucide-react";
import { useIsAdmin } from "./RoleProvider";
import clsx from "clsx";
import Logo from "./Logo";
import VisitBell from "./VisitBell";

const NAV = [
  { section: "Overview" },
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { section: "Research" },
  { href: "/ads", label: "Ads Finder", icon: Search },
  { href: "/brands", label: "Competitors", icon: Building2 },
  { href: "/activity", label: "Activity Feed", icon: Activity },
  { href: "/native", label: "Native Ads", icon: Newspaper },
  { href: "/stores", label: "Store Spy", icon: Store },
  { section: "Create" },
  { href: "/swipe", label: "Swipe File", icon: Bookmark },
  { href: "/tools/hooks", label: "Hook & Brief Lab", icon: Sparkles },
  { href: "/tools/roas", label: "ROAS Calculator", icon: Calculator },
  { section: "System" },
  { href: "/settings", label: "Settings", icon: Settings },
] as const;

export default function Sidebar() {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const admin = useIsAdmin();
  if (path === "/login" || path.startsWith("/oauth")) return null;
  const nav = (
    <nav className="flex flex-col gap-1">
      {NAV.filter((n) => admin || !("href" in n && n.href === "/settings") && !("section" in n && n.section === "System")).map((n, i) =>
        "section" in n ? (
          <div key={i} className="mb-1 mt-5 px-3 text-[11px] font-medium text-muted first:mt-0">{n.section}</div>
        ) : (
          <Link
            key={n.href}
            href={n.href}
            onClick={() => setOpen(false)}
            className={clsx(
              "flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-[15px] font-medium transition",
              (n.href === "/" ? path === "/" : path.startsWith(n.href))
                ? "bg-lime font-semibold text-lime-ink shadow-[0_4px_14px_-6px_rgba(214,255,65,0.55),inset_0_1px_0_rgba(255,255,255,0.35)]"
                : "text-sub hover:bg-white/[0.06] hover:text-fg",
            )}
          >
            <n.icon size={18} strokeWidth={2} />
            {n.label}
          </Link>
        ),
      )}
    </nav>
  );
  return (
    <>
      <aside className="glass sticky top-3 my-3 ml-3 hidden h-[calc(100vh-24px)] w-60 shrink-0 flex-col gap-8 overflow-y-auto rounded-3xl p-5 md:flex">
        <div className="flex items-center justify-between gap-2 px-1"><Logo sub={false} />{admin && <VisitBell />}</div>
        {nav}
        <div className="mt-auto flex items-center gap-2 px-2 text-xs text-muted"><span className="h-2 w-2 rounded-full bg-lime shadow-[0_0_8px_#d6ff41]" /> {admin ? "Tracking daily" : "View only"}</div>
      </aside>
      <div className="glass fixed inset-x-3 top-3 z-30 flex items-center justify-between rounded-2xl px-4 py-2.5 md:hidden">
        <Logo sub={false} />
        <div className="flex items-center gap-2">
          {admin && <VisitBell onClick={() => setOpen(false)} />}
          <button onClick={() => setOpen(!open)} className="text-fg" aria-label="Menu">{open ? <X /> : <Menu />}</button>
        </div>
      </div>
      {open && <div className="fixed inset-0 z-20 overflow-y-auto bg-canvas/95 px-4 pb-8 pt-24 backdrop-blur-xl md:hidden">{nav}</div>}
    </>
  );
}
