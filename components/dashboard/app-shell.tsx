import { Suspense, type ReactNode } from "react";
import { AdminStatus, AdminStatusFallback } from "@/components/dashboard/admin-status";
import { NoticesProvider } from "@/components/dashboard/notices-provider";
import { MobileNav } from "@/components/dashboard/mobile-nav";
import { SidebarNav, SidebarNavLinks } from "@/components/dashboard/sidebar-nav";
import { Logo } from "@/components/shared/logo";
import { ThemeToggle } from "@/components/shared/theme-toggle";

/** Sidebar shell shared by /dashboard and /actions. */
export function AppShell({ children }: { children: ReactNode }) {
  const adminStatus = (
    <Suspense fallback={<AdminStatusFallback />}>
      <AdminStatus />
    </Suspense>
  );
  return (
    <NoticesProvider>
      <div className="min-h-screen lg:grid lg:grid-cols-[15rem_1fr]">
        <aside className="sticky top-0 hidden h-screen flex-col gap-8 border-r p-5 lg:flex">
          <Logo />
          <Suspense fallback={<SidebarNavLinks pathname="" footer={adminStatus} />}>
            <SidebarNav footer={adminStatus} />
          </Suspense>
        </aside>
        <div className="min-w-0">
          <div className="sticky top-0 z-30 flex h-14 items-center justify-between border-b bg-background px-4 md:px-8">
            <div className="flex items-center gap-2">
              <MobileNav footer={adminStatus} />
              <Logo className="lg:hidden" />
            </div>
            <ThemeToggle className="ml-auto" />
          </div>
          <main id="main" className="mx-auto w-full max-w-[1280px] px-4 py-8 md:px-8">
            {children}
          </main>
        </div>
      </div>
    </NoticesProvider>
  );
}
