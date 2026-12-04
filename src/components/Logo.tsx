import { APP_NAME } from "@/lib/brand";

export default function Logo({ sub = true }: { sub?: boolean }) {
  return (
    <div className="flex items-center gap-3">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/argus-mark.svg" alt="" width={38} height={38} className="h-[38px] w-[38px] shrink-0 drop-shadow-[0_0_10px_rgba(214,255,65,0.25)]" />
      <div>
        <div className="text-xl font-bold uppercase tracking-[0.18em] text-lime">{APP_NAME}</div>
        {sub && <div className="text-[11px] text-muted">Creative intelligence</div>}
      </div>
    </div>
  );
}
