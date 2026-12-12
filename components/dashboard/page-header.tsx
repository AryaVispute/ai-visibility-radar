import type { ReactNode } from "react";
import { DemoBadge } from "@/components/shared/demo-badge";

interface PageHeaderProps {
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
  demo?: boolean;
}

export function PageHeader({ title, description, actions, demo = true }: PageHeaderProps) {
  return (
    <header className="flex flex-col gap-4 border-b pb-6 md:flex-row md:items-end md:justify-between">
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
          {demo ? <DemoBadge /> : null}
        </div>
        {description ? <p className="max-w-[70ch] text-sm text-muted-foreground">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </header>
  );
}
