import { Radar } from "lucide-react";
import { APP_NAME } from "@/lib/brand";

export default function Logo({ sub = true }: { sub?: boolean }) {
  return (
    <div className="flex items-center gap-3">
      <div className="grid h-9 w-9 place-items-center rounded-xl bg-white/[0.06]">
        <Radar size={20} className="text-lime" strokeWidth={2.2} />
      </div>
      <div>
        <div className="text-xl font-bold uppercase tracking-[0.18em] text-lime">{APP_NAME}</div>
        {sub && <div className="text-[11px] text-muted">Creative intelligence</div>}
      </div>
    </div>
  );
}
