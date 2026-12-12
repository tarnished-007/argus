"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell } from "lucide-react";
import clsx from "clsx";

/** Bell with a red dot when the client opened Argus since you last looked. Admin only. */
export default function VisitBell({ onClick }: { onClick?: () => void }) {
  const path = usePathname();
  const [unseen, setUnseen] = useState(0);
  useEffect(() => {
    let alive = true;
    const load = () => fetch("/api/visits", { cache: "no-store" }).then((r) => r.json()).then((d) => alive && setUnseen(Number(d.unseen) || 0)).catch(() => {});
    load();
    const t = setInterval(load, 60000);
    const cleared = () => setUnseen(0);
    window.addEventListener("argus:visits-seen", cleared);
    return () => { alive = false; clearInterval(t); window.removeEventListener("argus:visits-seen", cleared); };
  }, [path]);
  const label = unseen ? `${unseen} new client ${unseen === 1 ? "visit" : "visits"}` : "Client visits";
  return (
    <Link href="/visits" onClick={onClick} title={label} aria-label={label}
      className={clsx("relative grid h-9 w-9 shrink-0 place-items-center rounded-xl transition", path.startsWith("/visits") ? "bg-lime text-lime-ink" : "text-sub hover:bg-white/[0.06] hover:text-fg")}>
      <Bell size={18} strokeWidth={2} />
      {unseen > 0 && <span className="absolute right-1.5 top-1.5 h-2.5 w-2.5 rounded-full bg-rose-500 ring-2 ring-[#151513]" />}
    </Link>
  );
}
