import { FileText, Gauge, PenLine, LayoutGrid, Lightbulb, ListChecks, Map, Megaphone, MessagesSquare, SearchCheck, type LucideIcon } from "lucide-react";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
}

export interface NavGroup {
  /** Shown above the group; the first group has none. */
  label: string | null;
  items: NavItem[];
}

export const NAV_GROUPS: NavGroup[] = [
  {
    label: null,
    items: [
      { href: "/dashboard", label: "Overview", icon: Gauge },
      { href: "/dashboard/prompts", label: "Prompts", icon: ListChecks },
      { href: "/dashboard/runs", label: "Runs", icon: FileText },
      { href: "/dashboard/insights", label: "Insights", icon: Lightbulb },
    ],
  },
  {
    label: "Radar actions",
    items: [
      { href: "/actions", label: "All actions", icon: LayoutGrid },
      { href: "/actions/index-health", label: "Index health", icon: SearchCheck },
      { href: "/actions/mention-gaps", label: "Mention gaps", icon: Megaphone },
      { href: "/actions/community", label: "Community", icon: MessagesSquare },
      { href: "/actions/content", label: "Content", icon: PenLine },
      { href: "/actions/growth-plan", label: "Growth plan", icon: Map },
    ],
  },
];
