import { all } from "@/lib/db";
import { claudeEnabled } from "@/lib/claude";
import { PageHeader } from "@/components/ui";
import HookLab from "@/components/HookLab";

export const dynamic = "force-dynamic";

export default async function HooksPage() {
  const refs = await all<{ id: string; page_name: string; body: string; title: string; thumb_url: string | null }>(
    `SELECT ads.id, ads.page_name, ads.body, ads.title, ads.thumb_url FROM saved JOIN ads ON ads.id = saved.ad_id ORDER BY saved.saved_at DESC LIMIT 40`,
  );
  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader title="Hook & Brief Lab" sub="Turn winning competitor ads into fresh hooks and ready-to-shoot briefs for your brand. Pick ads from your swipe file as inspiration." />
      <HookLab refs={refs} enabled={claudeEnabled()} />
    </div>
  );
}
