import { AppShell } from "@/components/dashboard/app-shell";

export default function ActionsLayout({ children }: LayoutProps<"/actions">) {
  return <AppShell>{children}</AppShell>;
}
