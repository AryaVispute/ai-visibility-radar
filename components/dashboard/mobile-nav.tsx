"use client";

import { Menu } from "lucide-react";
import { Suspense, useState, type ReactNode } from "react";
import { Logo } from "@/components/shared/logo";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { SidebarNav, SidebarNavLinks } from "./sidebar-nav";

export function MobileNav({ footer }: { footer?: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Open navigation">
          <Menu aria-hidden />
        </Button>
      </SheetTrigger>
      <SheetContent side="left" className="flex w-72 flex-col gap-6 p-5">
        <SheetHeader className="p-0">
          <SheetTitle asChild>
            <div><Logo /></div>
          </SheetTitle>
          <SheetDescription className="sr-only">Dashboard navigation</SheetDescription>
        </SheetHeader>
        <Suspense fallback={<SidebarNavLinks pathname="" footer={footer} />}>
          <SidebarNav onNavigate={() => setOpen(false)} footer={footer} />
        </Suspense>
      </SheetContent>
    </Sheet>
  );
}
