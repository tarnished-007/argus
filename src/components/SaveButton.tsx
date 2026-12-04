"use client";
import { Bookmark, BookmarkCheck } from "lucide-react";
import { useState, useTransition } from "react";
import { toggleSave } from "@/app/actions";
import clsx from "clsx";
import { useIsAdmin } from "./RoleProvider";

export default function SaveButton({ adId, saved, compact }: { adId: string; saved: boolean; compact?: boolean }) {
  const [on, setOn] = useState(saved);
  const [pending, start] = useTransition();
  const admin = useIsAdmin();
  if (!admin) return null;
  return (
    <button
      disabled={pending}
      onClick={() => start(async () => { setOn(!on); await toggleSave(adId); })}
      className={clsx(compact ? "grid h-8 w-8 shrink-0 place-items-center rounded-lg border" : "btn", on ? "border-lime/50 bg-lime/15 text-lime" : "border-line bg-white/5 text-muted hover:text-fg", !compact && "border")}
      title={on ? "Saved to swipe file" : "Save to swipe file"}
    >
      {on ? <BookmarkCheck size={16} /> : <Bookmark size={16} />}
      {!compact && (on ? "Saved" : "Save to swipe file")}
    </button>
  );
}
