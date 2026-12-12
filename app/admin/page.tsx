import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { LoginForm } from "@/components/admin/login-form";
import { SiteHeader } from "@/components/marketing/site-header";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { isAdmin } from "@/lib/admin";
import { signOut } from "./actions";

export const metadata: Metadata = { title: "Admin" };

async function AdminPanel() {
  if (await isAdmin()) {
    return (
      <div className="space-y-6">
        <div className="space-y-2">
          <h1 className="text-2xl font-semibold tracking-tight">You&apos;re signed in as admin</h1>
          <p className="text-muted-foreground">You can add, edit, pause and delete prompts. The session lasts 7 days on this browser.</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Button asChild>
            <Link href="/dashboard/prompts">Go to prompts</Link>
          </Button>
          <form action={signOut}>
            <Button type="submit" variant="outline">
              Sign out
            </Button>
          </form>
        </div>
      </div>
    );
  }
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">Admin sign in</h1>
        <p className="text-muted-foreground">Viewing is open to everyone. Sign in to change the prompt bank.</p>
      </div>
      <LoginForm />
    </div>
  );
}

export default function AdminPage() {
  return (
    <>
      <SiteHeader />
      <main id="main" className="mx-auto w-full max-w-sm px-5 py-16 md:py-24">
        <Suspense
          fallback={
            <div className="space-y-4" aria-hidden>
              <Skeleton className="h-7 w-48" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          }
        >
          <AdminPanel />
        </Suspense>
      </main>
    </>
  );
}
