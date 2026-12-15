import { AppShell } from "@/components/dashboard/app-shell";

export default function ActionsLayout({ children }: { children: React.ReactNode }) {
  return <AppShell>{children}</AppShell>;
}
