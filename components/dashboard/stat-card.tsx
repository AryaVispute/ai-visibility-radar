import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

interface StatCardProps {
  label: string;
  value: ReactNode;
  detail?: ReactNode;
  className?: string;
}

/** One headline figure: small label, large mono number, one line of context. */
export function StatCard({ label, value, detail, className }: StatCardProps) {
  return (
    <div className={cn("flex flex-col justify-between gap-6 rounded-lg border p-5", className)}>
      <p className="text-sm text-muted-foreground">{label}</p>
      <div className="space-y-1.5">
        <p className="num text-4xl font-medium leading-none tracking-tight md:text-[2.75rem]">{value}</p>
        {detail ? <p className="min-h-10 text-sm text-muted-foreground">{detail}</p> : null}
      </div>
    </div>
  );
}
