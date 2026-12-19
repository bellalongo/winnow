import "server-only";
import { sql } from "drizzle-orm";
import { headers } from "next/headers";
import { db } from "@/db";

/**
 * Counts attempts in the database (not in memory), so the limit holds across every server Vercel runs.
 * Better Auth's own limiter only covers requests to /api/auth; the login form calls it from server
 * actions, which skip that, so the form checks here first.
 */
export type Rule = { window: number; max: number };

/** Records one attempt for `key`. Returns false once `max` attempts were made within `window` seconds. */
export async function allowAttempt(key: string, { window, max }: Rule): Promise<boolean> {
  const now = Date.now();
  const windowMs = window * 1000;
  // Over the limit, the clock stops: the lockout ends `window` after the last allowed attempt,
  // so someone hammering an address can't keep its owner locked out longer than that.
  const rows = await db.all<{ count: number }>(sql`
    insert into rate_limit (id, key, count, last_request) values (${crypto.randomUUID()}, ${key}, 1, ${now})
    on conflict (key) do update set
      last_request = case
        when ${now} - last_request >= ${windowMs} then ${now}
        when count > ${max} then last_request
        else ${now} end,
      count = case
        when ${now} - last_request >= ${windowMs} then 1
        when count > ${max} then count
        else count + 1 end
    returning count`);
  return (rows[0]?.count ?? 1) <= max;
}

/** The visitor's IP address. On Vercel, x-forwarded-for is set by Vercel itself, so it can't be faked. */
export async function clientIp(): Promise<string> {
  const h = await headers();
  return (h.get("x-forwarded-for") ?? h.get("x-real-ip") ?? "local").split(",")[0].trim();
}

export const TOO_MANY = "Too many attempts. Please wait a few minutes and try again.";
