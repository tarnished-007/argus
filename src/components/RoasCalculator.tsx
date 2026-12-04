"use client";
import { useEffect, useMemo, useState } from "react";
import clsx from "clsx";

type Inputs = {
  currency: string; price: number; vat: number; cogs: number; shipping: number; feePct: number; feeFixed: number;
  other: number; returnsPct: number; targetMargin: number; currentRoas: number; repeat: number; spend: number;
};
const DEFAULTS: Inputs = { currency: "€", price: 79, vat: 0, cogs: 18, shipping: 7, feePct: 2.9, feeFixed: 0.3, other: 2, returnsPct: 3, targetMargin: 15, currentRoas: 2.61, repeat: 1.3, spend: 10000 };

function Field({ label, value, onChange, suffix, step = 1, hint }: { label: string; value: number; onChange: (n: number) => void; suffix?: string; step?: number; hint?: string }) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      <div className="relative">
        <input type="number" step={step} value={Number.isFinite(value) ? value : ""} onChange={(e) => onChange(parseFloat(e.target.value))} className="input pr-10 tabular-nums" />
        {suffix && <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted">{suffix}</span>}
      </div>
      {hint && <span className="mt-1 block text-[11px] text-muted">{hint}</span>}
    </label>
  );
}

export default function RoasCalculator() {
  const [v, setV] = useState<Inputs>(DEFAULTS);
  useEffect(() => { try { const s = localStorage.getItem("roas-inputs"); if (s) setV({ ...DEFAULTS, ...JSON.parse(s) }); } catch {} }, []);
  useEffect(() => { try { localStorage.setItem("roas-inputs", JSON.stringify(v)); } catch {} }, [v]);
  const set = (k: keyof Inputs) => (n: number | string) => setV((p) => ({ ...p, [k]: n }));
  const c = v.currency;
  const m = (n: number) => `${n < 0 ? "-" : ""}${c}${Math.abs(n).toLocaleString(undefined, { maximumFractionDigits: n > 100 || n < -100 ? 0 : 2 })}`;

  const r = useMemo(() => {
    const net = v.price / (1 + (v.vat || 0) / 100); // revenue after VAT
    const fees = v.price * (v.feePct / 100) + v.feeFixed;
    const returns = net * (v.returnsPct / 100);
    const costs = v.cogs + v.shipping + fees + v.other + returns;
    const contribution = net - costs; // profit per order before ads
    const marginPct = net > 0 ? contribution / net : 0;
    // Meta ROAS is measured on the gross price the customer paid.
    const beRoas = contribution > 0 ? v.price / contribution : Infinity;
    const beCpa = contribution;
    const targetProfit = net * (v.targetMargin / 100);
    const targetCpa = contribution - targetProfit;
    const targetRoas = targetCpa > 0 ? v.price / targetCpa : Infinity;
    const ltvContribution = contribution * (v.repeat || 1);
    const ltvBeRoas = ltvContribution > 0 ? v.price / ltvContribution : Infinity;
    const profitAt = (roas: number) => {
      const orders = (v.spend * roas) / v.price;
      return orders * contribution - v.spend;
    };
    return { net, fees, returns, costs, contribution, marginPct, beRoas, beCpa, targetRoas, targetCpa, ltvBeRoas, profitAt, currentCpa: v.price / (v.currentRoas || 1) };
  }, [v]);

  const ladder = [1, 1.5, 2, 2.5, 3, 3.5, 4, 5];
  const curProfit = r.profitAt(v.currentRoas);

  return (
    <div className="grid gap-6 lg:grid-cols-[380px_1fr]">
      <div className="card space-y-4 p-5">
        <div className="flex items-center justify-between">
          <div className="text-sm font-semibold">Your numbers (per order)</div>
          <select className="input w-20 py-1" value={v.currency} onChange={(e) => set("currency")(e.target.value)}><option>€</option><option>£</option><option>$</option></select>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Average order value" value={v.price} onChange={set("price")} suffix={c} hint="What the customer pays" />
          <Field label="VAT included" value={v.vat} onChange={set("vat")} suffix="%" hint="UK 20, FR 20, US 0" />
          <Field label="Product cost" value={v.cogs} onChange={set("cogs")} suffix={c} step={0.5} />
          <Field label="Shipping & fulfilment" value={v.shipping} onChange={set("shipping")} suffix={c} step={0.5} />
          <Field label="Payment fee" value={v.feePct} onChange={set("feePct")} suffix="%" step={0.1} />
          <Field label="Fixed fee per order" value={v.feeFixed} onChange={set("feeFixed")} suffix={c} step={0.05} />
          <Field label="Other (packaging, apps)" value={v.other} onChange={set("other")} suffix={c} step={0.5} />
          <Field label="Returns & refunds" value={v.returnsPct} onChange={set("returnsPct")} suffix="%" step={0.5} />
        </div>
        <div className="border-t border-line pt-4 text-sm font-semibold">Goals</div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Target profit margin" value={v.targetMargin} onChange={set("targetMargin")} suffix="%" />
          <Field label="Current ROAS" value={v.currentRoas} onChange={set("currentRoas")} step={0.01} />
          <Field label="Orders per customer" value={v.repeat} onChange={set("repeat")} step={0.1} hint="Lifetime, incl. first" />
          <Field label="Monthly ad spend" value={v.spend} onChange={set("spend")} suffix={c} step={500} />
        </div>
      </div>

      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="card accent-lime p-5">
            <div className="text-xs font-medium text-lime-ink/75">Break-even ROAS</div>
            <div className="mt-1 text-4xl font-semibold tabular-nums">{Number.isFinite(r.beRoas) ? r.beRoas.toFixed(2) : "∞"}</div>
            <div className="mt-1 text-xs font-medium text-lime-ink/70">Below this, every sale loses money</div>
          </div>
          <div className="card p-5">
            <div className="text-xs text-muted">Max cost per purchase</div>
            <div className="mt-1 text-4xl font-semibold tabular-nums">{m(r.beCpa)}</div>
            <div className="mt-1 text-xs text-muted">Break-even CPA</div>
          </div>
          <div className="card p-5">
            <div className="text-xs text-muted">ROAS for {v.targetMargin}% profit</div>
            <div className="mt-1 text-4xl font-semibold tabular-nums text-lime">{Number.isFinite(r.targetRoas) ? r.targetRoas.toFixed(2) : "∞"}</div>
            <div className="mt-1 text-xs text-muted">CPA must stay under {m(Math.max(0, r.targetCpa))}</div>
          </div>
        </div>

        <div className={clsx("card p-5", curProfit >= 0 ? "border-emerald-400/30 bg-emerald-400/10" : "border-rose-400/30 bg-rose-400/10")}>
          <div className="text-sm">
            At your current ROAS of <b>{v.currentRoas}</b> (CPA ≈ {m(r.currentCpa)}), {m(v.spend)} of monthly spend makes{" "}
            <b className={curProfit >= 0 ? "text-emerald-300" : "text-rose-300"}>{m(curProfit)}</b> {curProfit >= 0 ? "profit" : "loss"} on first orders.
            {" "}With repeat buyers ({v.repeat} orders each) break-even drops to <b>{Number.isFinite(r.ltvBeRoas) ? r.ltvBeRoas.toFixed(2) : "∞"}</b>.
          </div>
        </div>

        <div className="card overflow-hidden">
          <div className="border-b border-line px-5 py-3 text-sm font-semibold">Profit ladder · {m(v.spend)} spend</div>
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-muted"><tr><th className="px-5 py-2 font-medium">ROAS</th><th className="font-medium">Revenue</th><th className="font-medium">CPA</th><th className="font-medium">Profit</th><th className="pr-5 font-medium"></th></tr></thead>
            <tbody className="divide-y divide-line">
              {ladder.map((x) => {
                const p = r.profitAt(x);
                const max = Math.max(...ladder.map((y) => Math.abs(r.profitAt(y))));
                return (
                  <tr key={x} className={clsx(Math.abs(x - r.beRoas) < 0.25 && "bg-lime/10")}>
                    <td className="px-5 py-2 font-medium tabular-nums">{x.toFixed(1)}</td>
                    <td className="tabular-nums">{m(v.spend * x)}</td>
                    <td className="tabular-nums">{m(v.price / x)}</td>
                    <td className={clsx("font-medium tabular-nums", p >= 0 ? "text-emerald-300" : "text-rose-400")}>{m(p)}</td>
                    <td className="w-1/3 pr-5"><div className="h-2 rounded-full bg-white/10"><div className={clsx("h-2 rounded-full", p >= 0 ? "bg-emerald-500" : "bg-rose-400")} style={{ width: `${(Math.abs(p) / (max || 1)) * 100}%` }} /></div></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="card p-5 text-sm">
          <div className="mb-2 font-semibold">Per-order breakdown</div>
          <dl className="grid grid-cols-2 gap-y-1.5 sm:grid-cols-3">
            <dt className="text-muted">Revenue after VAT</dt><dd className="tabular-nums sm:col-span-2">{m(r.net)}</dd>
            <dt className="text-muted">All costs before ads</dt><dd className="tabular-nums sm:col-span-2">{m(r.costs)} <span className="text-muted">(fees {m(r.fees)}, returns {m(r.returns)})</span></dd>
            <dt className="text-muted">Left to spend on ads</dt><dd className="font-medium tabular-nums sm:col-span-2">{m(r.contribution)} · {(r.marginPct * 100).toFixed(0)}% margin</dd>
          </dl>
        </div>
      </div>
    </div>
  );
}
