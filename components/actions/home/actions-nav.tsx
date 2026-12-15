"use client";

import Link from "next/link";
import { useState } from "react";
import { Logo } from "@/components/shared/logo";
import { ThemeToggle } from "@/components/shared/theme-toggle";
import {
  MobileNav,
  MobileNavHeader,
  MobileNavMenu,
  MobileNavToggle,
  NavBody,
  NavItems,
  Navbar,
} from "@/components/ui/resizable-navbar";

const LINKS = [
  { name: "Actions", link: "/actions", current: true },
  { name: "Report", link: "/report" },
  { name: "Dashboard", link: "/dashboard" },
  { name: "Growth plan", link: "/actions/growth-plan" },
  { name: "Build log", link: "/build-log" },
];

/** Full-width bar at the top; a floating pill once the page scrolls. */
export function ActionsNav() {
  const [open, setOpen] = useState(false);
  return (
    <Navbar className="print:hidden">
      <NavBody>
        <Logo className="relative z-20 px-1 text-sm" />
        <nav aria-label="Main">
          <NavItems items={LINKS} />
        </nav>
        <div className="relative z-20 flex items-center gap-1">
          <ThemeToggle />
          <Link
            href="/actions/growth-plan"
            className="rounded-full bg-foreground px-4 py-2 text-sm font-medium text-background hover:opacity-85"
          >
            Growth plan
          </Link>
        </div>
      </NavBody>
      <MobileNav>
        <MobileNavHeader>
          <Logo className="text-sm" />
          <div className="flex items-center gap-1">
            <ThemeToggle />
            <MobileNavToggle
              isOpen={open}
              onClick={() => setOpen((v) => !v)}
              controls="actions-mobile-menu"
            />
          </div>
        </MobileNavHeader>
        <MobileNavMenu isOpen={open} id="actions-mobile-menu">
          <nav aria-label="Main" className="flex w-full flex-col">
            {LINKS.map((l) => (
              <Link
                key={l.link}
                href={l.link}
                onClick={() => setOpen(false)}
                aria-current={l.current ? "page" : undefined}
                className="rounded-md px-3 py-2.5 text-sm hover:bg-hover aria-[current=page]:font-medium"
              >
                {l.name}
              </Link>
            ))}
          </nav>
        </MobileNavMenu>
      </MobileNav>
    </Navbar>
  );
}
