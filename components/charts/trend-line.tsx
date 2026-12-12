"use client";

import { CartesianGrid, LabelList, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { TrendPoint } from "@/lib/data";
import { formatShortDate, pct } from "@/lib/format";
import { ChartTooltipBox } from "./chart-tooltip";

/** AeroLeads share of voice (solid) and mention rate (dashed) per run. */
export function TrendLine({ data, height = 260 }: { data: TrendPoint[]; height?: number }) {
  const rows = data.map((d) => ({ ...d, label: formatShortDate(d.startedAt) }));
  const max = Math.max(...rows.map((r) => Math.max(r.share, r.mentionRate)), 0.05);

  return (
    <div>
      <div className="mb-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-2">
          <svg width="20" height="6" aria-hidden><line x1="0" y1="3" x2="20" y2="3" stroke="var(--foreground)" strokeWidth="2" /></svg>
          Share of voice
        </span>
        <span className="inline-flex items-center gap-2">
          <svg width="20" height="6" aria-hidden><line x1="0" y1="3" x2="20" y2="3" stroke="var(--chart-2)" strokeWidth="2" strokeDasharray="4 3" /></svg>
          Mention rate
        </span>
      </div>
      <div style={{ height }} role="img" aria-label={`AeroLeads share of voice by run: ${rows.map((r) => `${r.label} ${pct(r.share)}`).join(", ")}`}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={rows} margin={{ top: 24, right: 24, bottom: 4, left: 0 }}>
            <CartesianGrid stroke="var(--chart-grid)" vertical={false} />
            <XAxis dataKey="label" tickLine={false} axisLine={{ stroke: "var(--border)" }} tick={{ fill: "var(--muted-foreground)", fontSize: 12, fontFamily: "var(--font-mono)" }} padding={{ left: 16, right: 16 }} />
            <YAxis
              domain={[0, Math.ceil(max * 10 + 0.5) / 10]}
              tickFormatter={(v: number) => pct(v, 0)}
              tickLine={false}
              axisLine={false}
              width={44}
              tick={{ fill: "var(--muted-foreground)", fontSize: 12, fontFamily: "var(--font-mono)" }}
            />
            <Tooltip
              cursor={{ stroke: "var(--border)" }}
              content={({ active, payload }) => {
                const row = payload?.[0]?.payload as (TrendPoint & { label: string }) | undefined;
                if (!active || !row) return null;
                return (
                  <ChartTooltipBox title={`Run of ${row.label}`}>
                    <p>{pct(row.share)} share of voice</p>
                    <p>{pct(row.mentionRate)} mention rate</p>
                  </ChartTooltipBox>
                );
              }}
            />
            <Line type="linear" dataKey="mentionRate" stroke="var(--chart-2)" strokeWidth={1.5} strokeDasharray="4 3" dot={{ r: 3, fill: "var(--background)", stroke: "var(--chart-2)" }} isAnimationActive={false} />
            <Line type="linear" dataKey="share" stroke="var(--foreground)" strokeWidth={2} dot={{ r: 3.5, fill: "var(--foreground)", stroke: "var(--foreground)" }} isAnimationActive={false}>
              <LabelList dataKey="share" position="top" offset={10} formatter={(v: unknown) => pct(Number(v))} style={{ fill: "var(--foreground)", fontFamily: "var(--font-mono)", fontSize: 12 }} />
            </Line>
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
