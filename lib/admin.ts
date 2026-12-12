import "server-only";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { io } from "next/cache";
import { cookies } from "next/headers";
import { isDemoData } from "./config";

/**
 * Admin access: a signed, expiring token in an httpOnly cookie. The cookie
 * never contains ADMIN_SECRET; changing the secret invalidates every session.
 */
export const ADMIN_COOKIE = "radar_admin";
const SESSION_SECONDS = 60 * 60 * 24 * 7;

function secret(): string | null {
  return process.env.ADMIN_SECRET || null;
}

function sign(expiresAt: number, key: string): string {
  return createHmac("sha256", key).update(`admin:${expiresAt}`).digest("base64url");
}

/** Constant-time comparison of two strings of any length. */
function safeEqual(a: string, b: string): boolean {
  const ha = createHash("sha256").update(a).digest();
  const hb = createHash("sha256").update(b).digest();
  return timingSafeEqual(ha, hb);
}

export function isAdminConfigured(): boolean {
  return secret() !== null;
}

export function checkPassword(candidate: string): boolean {
  const key = secret();
  return key !== null && safeEqual(candidate, key);
}

function verifyToken(token: string | undefined, now: number): boolean {
  const key = secret();
  if (!key || !token) return false;
  const [exp, sig] = token.split(".");
  const expiresAt = Number(exp);
  if (!Number.isFinite(expiresAt) || expiresAt < now || !sig) return false;
  return safeEqual(sig, sign(expiresAt, key));
}

/** True when the request carries a valid admin cookie. */
export async function isAdmin(): Promise<boolean> {
  const token = (await cookies()).get(ADMIN_COOKIE)?.value;
  await io(); // the expiry check reads the clock: request time, never prerendered
  return verifyToken(token, Math.floor(Date.now() / 1000));
}

/** Sets the admin cookie. Call only from a server action after checkPassword. */
export async function startAdminSession(): Promise<void> {
  const key = secret();
  if (!key) throw new Error("ADMIN_SECRET is not set.");
  await io();
  const expiresAt = Math.floor(Date.now() / 1000) + SESSION_SECONDS;
  (await cookies()).set(ADMIN_COOKIE, `${expiresAt}.${sign(expiresAt, key)}`, {
    httpOnly: true,
    secure: true,
    sameSite: "strict",
    path: "/",
    maxAge: SESSION_SECONDS,
  });
}

export async function endAdminSession(): Promise<void> {
  (await cookies()).delete(ADMIN_COOKIE);
}

/** Why run controls are disabled for this visitor, or null when they can run models. */
export async function runBlocker(): Promise<string | null> {
  if (isDemoData()) return "Runs need DATA_SOURCE=supabase. Demo data is never sent to models.";
  return (await isAdmin()) ? null : "View only. Sign in as admin to run models.";
}
