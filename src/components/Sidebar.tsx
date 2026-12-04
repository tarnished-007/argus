"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { LayoutDashboard, Search, Building2, Bookmark, Store, Newspaper, Calculator, Sparkles, Settings, Menu, X, Radar } from "lucide-react";
import clsx from "clsx";
import { APP_NAME } from "@/lib/brand";

const NAV = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { section: "Research" },
  { href: "/ads", label: "Ads Finder", icon: Search },
  { href: "/brands", label: "Competitors", icon: Building2 },
  { href: "/native", label: "Native Ads", icon: Newspaper },
  { href: "/stores", label: "Store Spy", icon: Store },
  { section: "Create" },
  { href: "/swipe", label: "Swipe File", icon: Bookmark },
  { href: "/tools/hooks", label: "Hook & Brief Lab", icon: Sparkles },
  { href: "/tools/roas", label: "ROAS Calculator", icon: Calculator },
  { section: "" },
  { href: "/settings", label: "Settings", icon: Settings },
] as const;

export default function Sidebar() {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  if (path === "/login") return null;
  const nav = (
    <nav className="flex flex-col gap-0.5">
      {NAV.map((n, i) =>
        "section" in n ? (
          <div key={i} className="mt-5 mb-1 px-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-white/35">{n.section}</div>
        ) : (
          <Link
            key={n.href}
            href={n.href}
            onClick={() => setOpen(false)}
            className={clsx(
              "flex items-center gap-3 rounded-xl px-3 py-2 text-sm transition",
              (n.href === "/" ? path === "/" : path.startsWith(n.href)) ? "bg-white/10 text-white" : "text-white/60 hover:bg-white/5 hover:text-white",
            )}
          >
            <n.icon size={17} strokeWidth={1.8} />
            {n.label}
          </Link>
        ),
      )}
    </nav>
  );
  const logo = (
    <div className="flex items-center gap-2.5 px-3">
      <div className="grid h-8 w-8 place-items-center rounded-lg bg-gradient-to-br from-brand to-hot">
        <Radar size={18} className="text-white" />
      </div>
      <div>
        <div className="text-[15px] font-semibold text-white">{APP_NAME}</div>
        <div className="text-[11px] text-white/40">Creative intelligence</div>
      </div>
    </div>
  );
  return (
    <>
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col gap-6 bg-ink py-6 px-3 md:flex">{logo}{nav}</aside>
      <div className="fixed inset-x-0 top-0 z-30 flex items-center justify-between bg-ink px-4 py-3 md:hidden">
        {logo}
        <button onClick={() => setOpen(!open)} className="text-white" aria-label="Menu">{open ? <X /> : <Menu />}</button>
      </div>
      {open && <div className="fixed inset-0 z-20 bg-ink px-3 pt-20 md:hidden">{nav}</div>}
      
    </>
  );
}
