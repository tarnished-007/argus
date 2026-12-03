"use client";
import { Bookmark, BookmarkCheck } from "lucide-react";
import { useState, useTransition } from "react";
import { toggleSave } from "@/app/actions";
import clsx from "clsx";

export default function SaveButton({ adId, saved, compact }: { adId: string; saved: boolean; compact?: boolean }) {
  const [on, setOn] = useState(saved);
  const [pending, start] = useTransition();
  return (
    <button
      disabled={pending}
      onClick={() => start(async () => { setOn(!on); await toggleSave(adId); })}
      className={clsx(compact ? "grid h-8 w-8 shrink-0 place-items-center rounded-lg border" : "btn", on ? "border-brand bg-brand-soft text-brand" : "border-line bg-white text-muted hover:text-ink", !compact && "border")}
      title={on ? "Saved to swipe file" : "Save to swipe file"}
    >
      {on ? <BookmarkCheck size={16} /> : <Bookmark size={16} />}
      {!compact && (on ? "Saved" : "Save to swipe file")}
    </button>
  );
}
