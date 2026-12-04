import { all } from "@/lib/db";
import { brandProfile } from "@/lib/claude";
import { daysRunning } from "@/lib/score";
import type { Ad } from "@/lib/types";
import { PageHeader } from "@/components/ui";
import HookLab from "@/components/HookLab";

export const dynamic = "force-dynamic";

export default async function HooksPage() {
  const [ads, profile] = await Promise.all([
    all<Ad>(`SELECT ads.* FROM saved JOIN ads ON ads.id = saved.ad_id ORDER BY saved.saved_at DESC LIMIT 40`),
    brandProfile(),
  ]);
  const refs = ads.map((a) => ({ id: a.id, page_name: a.page_name, body: a.body, title: a.title, thumb_url: a.thumb_url, format: a.format, versions: a.versions, days: daysRunning(a) }));
  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader title="Hook & Brief Lab" sub="Turn winning competitor ads into fresh hooks and ready-to-shoot briefs. Pick ads from your swipe file, copy the prompt and paste it into your Claude app." />
      <HookLab refs={refs} profile={profile} />
    </div>
  );
}
