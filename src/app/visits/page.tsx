import { redirect } from "next/navigation";
import { PageHeader, Empty } from "@/components/ui";
import { isAdmin } from "@/lib/role";
import { recentVisits } from "@/lib/visits";
import VisitList from "@/components/VisitList";

export const dynamic = "force-dynamic";

export default async function VisitsPage() {
  if (!(await isAdmin())) redirect("/");
  const visits = await recentVisits(150);
  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title="Client visits" sub="Every time the client opens Argus with the view-only password. Pages opened within 3 hours count as one visit. Your own visits never show here." />
      {visits.length ? <VisitList visits={visits} /> : <Empty title="No client visits yet">When the client opens Argus, the visit shows up here and the bell in the sidebar gets a red dot.</Empty>}
    </div>
  );
}
