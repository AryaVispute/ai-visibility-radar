"use client";

import { Bar, BarChart, Cell, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { ShareOfVoiceRow } from "@/lib/metrics";
import { OWN_BRAND } from "@/lib/types";
import { pct } from "@/lib/format";
import { ChartTooltipBox } from "./chart-tooltip";

const GRAYS = ["var(--chart-1)", "var(--chart-2)", "var(--chart-3)", "var(--chart-4)", "var(--chart-5)"];

interface TickProps {
  x?: number | string;
  y?: number | string;
  payload?: { value: string };
}

function BrandTick({ x = 0, y = 0, payload }: TickProps) {
  const own = payload?.value === OWN_BRAND;
  return (
    <text x={Number(x) - 8} y={Number(y)} dy={4} textAnchor="end" fill="var(--foreground)" fontSize={13} fontWeight={own ? 700 : 400}>
      {payload?.value}
    </text>
  );
}

/** Horizontal bars, AeroLeads solid foreground, competitors in grays. Values labelled directly. */
export function ShareOfVoiceBar({ data, height }: { data: ShareOfVoiceRow[]; height?: number }) {
  let competitorIndex = 0;
  const rows = data.map((d) => ({
    ...d,
    fill: d.brand === OWN_BRAND ? "var(--foreground)" : GRAYS[Math.min(competitorIndex++, GRAYS.length - 1)],
  }));
  const max = Math.max(...rows.map((r) => r.share), 0.01);

  return (
    <div style={{ height: height ?? rows.length * 40 + 16 }} role="img" aria-label={`Share of voice: ${rows.map((r) => `${r.brand} ${pct(r.share)}`).join(", ")}`}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} layout="vertical" margin={{ top: 4, right: 56, bottom: 4, left: 8 }} barCategoryGap={10}>
          <XAxis type="number" hide domain={[0, max * 1.05]} />
          <YAxis type="category" dataKey="brand" width={96} tickLine={false} axisLine={false} tick={<BrandTick />} interval={0} />
          <Tooltip
            cursor={{ fill: "var(--hover)" }}
            content={({ active, payload }) => {
              const row = payload?.[0]?.payload as (ShareOfVoiceRow & { fill: string }) | undefined;
              if (!active || !row) return null;
              return (
                <ChartTooltipBox title={row.brand}>
                  <p>{pct(row.share)} share of voice</p>
                  <p>
                    {row.recommended} of {row.n} recommendations
                  </p>
                </ChartTooltipBox>
              );
            }}
          />
          <Bar dataKey="share" radius={[0, 2, 2, 0]} isAnimationActive={false}>
            {rows.map((r) => (
              <Cell key={r.brand} fill={r.fill} stroke={r.brand === OWN_BRAND ? "var(--foreground)" : "none"} />
            ))}
            <LabelList
              dataKey="share"
              position="right"
              formatter={(v: unknown) => pct(Number(v))}
              style={{ fill: "var(--foreground)", fontFamily: "var(--font-mono)", fontSize: 12 }}
            />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
