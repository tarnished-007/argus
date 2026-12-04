"use client";
import { Bar, BarChart, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

const COLORS = ["#d6ff41", "#8b5cf6", "#4fd1c5", "#ff9a3d", "#6b6b66"];

export function BrandBars({ data }: { data: { name: string; active: number; winners: number }[] }) {
  return (
    <ResponsiveContainer width="100%" height={Math.max(160, data.length * 38)}>
      <BarChart data={data} layout="vertical" margin={{ left: 0, right: 16, top: 4, bottom: 4 }} barGap={2}>
        <XAxis type="number" hide />
        <YAxis type="category" dataKey="name" width={120} tick={{ fontSize: 12, fill: "#cacac4" }} axisLine={false} tickLine={false} />
        <Tooltip cursor={{ fill: "rgba(255,255,255,0.04)" }} contentStyle={{ borderRadius: 14, border: "1px solid rgba(255,255,255,0.1)", background: "rgba(22,22,20,0.9)", color: "#f0f0ec", fontSize: 12 }} itemStyle={{ color: "#f0f0ec" }} />
        <Bar dataKey="active" name="Active ads" fill="#8b5cf6" radius={[0, 6, 6, 0]} barSize={12} />
        <Bar dataKey="winners" name="Winners" fill="#d6ff41" radius={[0, 6, 6, 0]} barSize={12} />
      </BarChart>
    </ResponsiveContainer>
  );
}

export function FormatDonut({ data }: { data: { name: string; value: number }[] }) {
  const total = data.reduce((s, d) => s + d.value, 0);
  return (
    <div className="flex items-center gap-6">
      <div className="h-40 w-40 shrink-0">
        <ResponsiveContainer>
          <PieChart>
            <Pie data={data} dataKey="value" nameKey="name" innerRadius={48} outerRadius={70} paddingAngle={2} stroke="none">
              {data.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
            </Pie>
            <Tooltip contentStyle={{ borderRadius: 14, border: "1px solid rgba(255,255,255,0.1)", background: "rgba(22,22,20,0.9)", color: "#f0f0ec", fontSize: 12 }} itemStyle={{ color: "#f0f0ec" }} />
          </PieChart>
        </ResponsiveContainer>
      </div>
      <ul className="space-y-2 text-sm">
        {data.map((d, i) => (
          <li key={d.name} className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: COLORS[i % COLORS.length] }} />
            <span className="capitalize">{d.name}</span>
            <span className="text-muted tabular-nums">{total ? Math.round((d.value / total) * 100) : 0}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
