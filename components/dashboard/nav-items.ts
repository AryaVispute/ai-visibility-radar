import { ClipboardCheck, FileText, Gauge, Lightbulb, ListChecks, type LucideIcon } from "lucide-react";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
}

export const DASHBOARD_NAV: NavItem[] = [
  { href: "/dashboard", label: "Overview", icon: Gauge },
  { href: "/dashboard/prompts", label: "Prompts", icon: ListChecks },
  { href: "/dashboard/runs", label: "Runs", icon: FileText },
  { href: "/dashboard/insights", label: "Insights", icon: Lightbulb },
  { href: "/dashboard/review", label: "Review", icon: ClipboardCheck },
];
