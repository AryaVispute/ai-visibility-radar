import { SampleSize } from "@/components/shared/sample-size";
import { modelName } from "@/lib/format";
import type { BrandModelMatrix } from "@/lib/data";
import { BRANDS, OWN_BRAND } from "@/lib/types";
import { cn } from "@/lib/utils";

/** Grayscale intensity cell: mixes foreground into background so it works in both themes. */
function cellStyle(rate: number) {
  const intensity = Math.round(rate * 100);
  return {
    background: `color-mix(in srgb, var(--foreground) ${intensity}%, var(--background))`,
    color: intensity >= 55 ? "var(--background)" : "var(--foreground)",
  };
}

/** Brand × model mention rates. Every value is printed; shade is a secondary cue. */
export function BrandModelHeatmap({ data }: { data: BrandModelMatrix }) {
  const lookup = new Map(data.cells.map((c) => [`${c.brand}|${c.modelId}`, c]));
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] table-fixed border-separate border-spacing-[3px] text-sm">
        <caption className="sr-only">Share of responses from each model that mention each brand</caption>
        <thead>
          <tr>
            <th scope="col" className="w-28 pb-2 text-left text-xs font-normal text-muted-foreground">
              Brand
            </th>
            {data.models.map((m) => (
              <th key={m.id} scope="col" className="pb-2 text-left align-bottom text-xs font-normal text-muted-foreground">
                <span className="block">{modelName(m)}</span>
                <SampleSize n={lookup.get(`${OWN_BRAND}|${m.id}`)?.total ?? 0} unit="answers" className="mt-1" />
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {BRANDS.map((brand) => {
            const own = brand === OWN_BRAND;
            return (
              <tr key={brand}>
                <th scope="row" className={cn("pr-3 text-left", own ? "font-bold" : "font-normal")}>
                  {brand}
                </th>
                {data.models.map((m) => {
                  const cell = lookup.get(`${brand}|${m.id}`);
                  const rate = cell?.rate ?? 0;
                  return (
                    <td
                      key={m.id}
                      style={cellStyle(rate)}
                      title={`${brand} in ${cell?.mentioned ?? 0} of ${cell?.total ?? 0} ${modelName(m)} answers`}
                      className={cn("num h-10 rounded-sm px-2 text-right text-[13px]", own && "font-semibold outline outline-1 -outline-offset-1 outline-foreground")}
                    >
                      {Math.round(rate * 100)}%
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
      <div className="mt-3 flex items-center gap-2 text-xs text-muted-foreground" aria-hidden>
        <span>0%</span>
        {[0, 0.25, 0.5, 0.75, 1].map((step) => (
          <span key={step} className="h-3 w-6 rounded-[2px] border" style={{ background: cellStyle(step).background }} />
        ))}
        <span>100%</span>
      </div>
    </div>
  );
}
