import { PageHeader } from "@/components/ui";
import RoasCalculator from "@/components/RoasCalculator";

export default function RoasPage() {
  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader title="ROAS Calculator" sub="Find the ROAS where ads stop losing money, the most you can pay per customer, and what each ROAS level means in real profit." />
      <RoasCalculator />
    </div>
  );
}
