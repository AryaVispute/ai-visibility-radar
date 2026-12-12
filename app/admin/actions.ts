"use server";

import { redirect } from "next/navigation";
import { checkPassword, endAdminSession, isAdminConfigured, startAdminSession } from "@/lib/admin";
import { adminLoginSchema, firstIssue } from "@/lib/validation";

export interface LoginState {
  error: string | null;
}

export async function signIn(_prev: LoginState, formData: FormData): Promise<LoginState> {
  if (!isAdminConfigured()) return { error: "Admin access isn't set up. Add ADMIN_SECRET to .env.local and restart the server." };
  const parsed = adminLoginSchema.safeParse({ password: formData.get("password") });
  if (!parsed.success) return { error: firstIssue(parsed.error) };
  if (!checkPassword(parsed.data.password)) return { error: "That password isn't right." };
  await startAdminSession();
  redirect("/dashboard/prompts");
}

export async function signOut(): Promise<void> {
  await endAdminSession();
  redirect("/admin");
}
