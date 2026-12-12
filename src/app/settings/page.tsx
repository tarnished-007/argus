import { Check, X } from "lucide-react";
import { metaStatus } from "@/lib/meta";
import { listKeys, toView } from "@/lib/apifyKeys";
import ApifyKeys from "@/components/ApifyKeys";
import ClaudeConnector from "@/components/ClaudeConnector";
import { connectorStatus } from "@/lib/oauth";
import { headers } from "next/headers";
import { brandProfile } from "@/lib/claude";
import { PageHeader } from "@/components/ui";
import { BackgroundForm, ExtendToken, ProfileForm, RefreshForm } from "@/components/SettingsForms";
import { getSetting, one } from "@/lib/db";
import { background } from "@/lib/background";

export const dynamic = "force-dynamic";

function Row({ ok, title, detail, vars, children }: { ok: boolean; title: string; detail: string; vars: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-start gap-4 p-5">
      <div className={`grid h-8 w-8 shrink-0 place-items-center rounded-full ${ok ? "bg-emerald-400/15 text-emerald-300" : "bg-white/10 text-white/40"}`}>{ok ? <Check size={16} /> : <X size={16} />}</div>
      <div className="min-w-60 flex-1">
        <div className="font-semibold">{title}</div>
        <div className="sub">{detail}</div>
        <div className="mt-1 font-mono text-[11px] text-muted">{vars}</div>
      </div>
      {children}
    </div>
  );
}

export default async function SettingsPage() {
  const meta = await metaStatus();
  const profile = await brandProfile();
  const bg = await background();
  const refreshDays = Number((await getSetting("refresh_days")) ?? 7);
  const brandCount = (await one<{ n: number }>(`SELECT COUNT(*) n FROM brands`))?.n ?? 0;
  const keys = (await listKeys()).map(toView);
  const workingKeys = keys.filter((k) => k.state !== "invalid");
  const h = await headers();
  const host = h.get("x-forwarded-host") || h.get("host") || "argus.sohaib.studio";
  const proto = h.get("x-forwarded-proto")?.split(",")[0] || (host.startsWith("localhost") ? "http" : "https");
  const connections = await connectorStatus();
  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title="Settings" sub="Most keys live in the hosting settings (Vercel → Project → Settings → Environment Variables). Apify accounts can also be added below." />
      <div className="card divide-y divide-line">
        <Row ok={meta.ok} title="Meta Ad Library API" detail={`Free. Ads shown in the EU and UK, with EU reach. ${meta.message}`} vars="META_APP_ID · META_APP_SECRET · META_ACCESS_TOKEN">
          {process.env.META_APP_ID && process.env.META_ACCESS_TOKEN ? <ExtendToken /> : null}
        </Row>
        <Row ok={workingKeys.length > 0} title="Apify Ad Library scraper" detail={`Every country incl. the US, with videos, images and the number of versions. About $0.75 per 1,000 ads. ${workingKeys.length} ${workingKeys.length === 1 ? "account" : "accounts"} connected (see Apify accounts below).`} vars="APIFY_TOKEN (optional) · APIFY_ACTOR (optional)" />
        <Row ok={!!process.env.TURSO_DATABASE_URL} title="Database" detail={process.env.TURSO_DATABASE_URL ? "Cloud database connected." : "Using a local file. Add a Turso database for the online version."} vars="TURSO_DATABASE_URL · TURSO_AUTH_TOKEN" />
        <Row ok={!!process.env.APP_PASSWORD} title="Password" detail="Keeps the app private. Your password can change everything." vars="APP_PASSWORD" />
        <Row ok={!!process.env.VIEWER_PASSWORD} title="View-only password" detail="For the client: can browse every page, can't add, edit or delete anything or open Settings." vars="VIEWER_PASSWORD" />
      </div>

      <div className="card mt-6 p-5">
        <div className="font-semibold">Claude connector</div>
        <p className="sub mb-4">Connect Argus to Claude so Claude can search ads, read competitors and stores, and save breakdowns and swipes for you. It runs on your Claude plan, no API key. Refreshes and live searches only start after you say yes in the chat.</p>
        <ClaudeConnector url={`${proto}://${host}/api/mcp`} connections={connections} />
      </div>

      <div className="card mt-6 p-5">
        <div className="font-semibold">Apify accounts</div>
        <p className="sub mb-4">Each free Apify account gives $5 of credit a month. Add several: Argus uses the first one with credit left and switches to the next when it runs out. Keys are stored in the Argus database and only your admin login can see this page.</p>
        <ApifyKeys keys={keys} />
      </div>

      <div className="card mt-6 p-5">
        <div className="font-semibold">Competitor auto-refresh</div>
        <p className="sub mb-3">How often Argus re-scrapes every competitor&apos;s ads. Apify charges per ad scraped, so less often saves credit. Store Spy is free and refreshes daily.</p>
        <RefreshForm days={refreshDays} brands={brandCount} accounts={Math.max(1, workingKeys.length)} />
      </div>

      <div className="card mt-6 p-5">
        <div className="font-semibold">Background</div>
        <p className="sub mb-4">Upload any image. It sits behind the glass panels on every page.</p>
        <BackgroundForm current={bg.url} dim={bg.dim} blur={bg.blur} />
      </div>

      <div className="card mt-6 p-5">
        <div className="font-semibold">Our brand profile</div>
        <p className="sub mb-3">Added to every Copy prompt for Claude button, so Claude knows the brand when adapting ads and writing hooks and briefs.</p>
        <ProfileForm initial={profile} />
      </div>
    </div>
  );
}
