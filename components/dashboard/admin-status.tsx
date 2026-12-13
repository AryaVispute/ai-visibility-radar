import Link from "next/link";
import { ClipboardCheck, Lock, LockOpen } from "lucide-react";
import { isAdmin } from "@/lib/admin";
import { cn } from "@/lib/utils";

/**
 * Sidebar indicator of write access, plus the admin-only Review link (visitors
 * never see the hand-check tool). Reads the admin cookie, so render inside Suspense.
 */
export async function AdminStatus() {
  const admin = await isAdmin();
  const Icon = admin ? LockOpen : Lock;
  const status = (
    <Link
      href="/admin"
      className={cn(
        "flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm transition-colors hover:bg-hover",
        admin ? "border border-foreground font-medium" : "border border-dashed text-muted-foreground",
      )}
    >
      <Icon aria-hidden className="size-4" strokeWidth={1.75} />
      <span>{admin ? "Admin" : "View only"}</span>
      <span className="sr-only">{admin ? ": you can edit prompts. Manage session" : ": sign in to edit prompts"}</span>
    </Link>
  );
  if (!admin) return status;
  return (
    <>
      <Link
        href="/dashboard/review"
        className="flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm text-muted-foreground transition-colors hover:bg-hover hover:text-foreground"
      >
        <ClipboardCheck aria-hidden className="size-4" strokeWidth={1.75} />
        Review
      </Link>
      {status}
    </>
  );
}

export function AdminStatusFallback() {
  return <div aria-hidden className="h-9 rounded-md border border-dashed" />;
}
