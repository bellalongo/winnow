import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db, schema } from "@/db";
import { isRange } from "@/lib/ranges";
import { repairAuthorships, syncFromArxiv } from "@/lib/sync";

export const maxDuration = 300;

/**
 * Trigger a sync without the UI, e.g. from a daily cron:
 *   curl -X POST "localhost:3000/api/sync?range=today"   # or 3d, week
 * If CRON_SECRET is set (always, on a public server), send it: -H "Authorization: Bearer $CRON_SECRET".
 * Vercel Cron sends that header itself, with a GET.
 * Fetches what every account needs: all of astro-ph if anyone has no subfields selected,
 * otherwise the union of everyone's subfields.
 */
export async function POST(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (secret && request.headers.get("authorization") !== `Bearer ${secret}`) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }
  const range = new URL(request.url).searchParams.get("range");

  const [users, picks] = await Promise.all([
    db.select({ id: schema.user.id }).from(schema.user),
    db
      .select({ userId: schema.interests.userId, value: schema.interests.value })
      .from(schema.interests)
      .where(eq(schema.interests.kind, "category")),
  ]);
  const usersWithPicks = new Set(picks.map((p) => p.userId));
  const everyoneNarrowed = users.length > 0 && users.every((u) => usersWithPicks.has(u.id));
  const subfields = everyoneNarrowed ? [...new Set(picks.map((p) => p.value))] : [];

  const result = await syncFromArxiv({ range: isRange(range) ? range : "today", subfields });
  await repairAuthorships().catch((e) => console.warn("Author repair skipped:", e instanceof Error ? e.message : e));
  revalidatePath("/", "layout");
  return Response.json(result);
}

export const GET = POST;
