"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ExternalLink } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { NAV_GROUPS } from "./nav-items";

function isActive(pathname: string, href: string) {
  return href === "/dashboard" || href === "/actions" ? pathname === href : pathname.startsWith(href);
}

interface SidebarNavProps {
  onNavigate?: () => void;
  /** Rendered above the footer links, e.g. the admin status. */
  footer?: ReactNode;
}

/** Reads the current path to mark the active item. Wrap in Suspense. */
export function SidebarNav(props: SidebarNavProps) {
  return <SidebarNavLinks pathname={usePathname()} {...props} />;
}

/** Static nav used as the Suspense fallback while the path streams in. */
export function SidebarNavLinks({ pathname, onNavigate, footer }: SidebarNavProps & { pathname: string }) {
  return (
    <nav aria-label="Dashboard" className="flex flex-1 flex-col gap-6">
      {NAV_GROUPS.map((group) => (
        <div key={group.label ?? "main"} className="space-y-1.5">
          {group.label ? <p className="px-2.5 text-xs text-muted-foreground">{group.label}</p> : null}
          <ul className="space-y-0.5">
            {group.items.map(({ href, label, icon: Icon }) => {
              const active = isActive(pathname, href);
              return (
                <li key={href}>
                  <Link
                    href={href}
                    onClick={onNavigate}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm transition-colors",
                      active ? "bg-foreground font-medium text-background" : "text-muted-foreground hover:bg-hover hover:text-foreground",
                    )}
                  >
                    <Icon aria-hidden className="size-4" strokeWidth={1.75} />
                    {label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
      <div className="mt-auto space-y-2 border-t pt-4">
        {footer}
        <Link
          href="/report"
          onClick={onNavigate}
          className="flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm text-muted-foreground transition-colors hover:bg-hover hover:text-foreground"
        >
          <ExternalLink aria-hidden className="size-4" strokeWidth={1.75} />
          Public report
        </Link>
      </div>
    </nav>
  );
}
