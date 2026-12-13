import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { marketMeta, marketRoles } from "@/db/schema";
import { requireApiAuth } from "@/lib/auth";
import { errorResponse } from "@/lib/http";
import { fetchUnstopRoles, isFresherRole, rankRole } from "@/lib/market";
import { readProfile } from "@/lib/profile";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function GET(request: Request) {
  try {
    const identity = await requireApiAuth();
    const profile = await readProfile(identity.ownerKey);
  const force = new URL(request.url).searchParams.get("refresh") === "1";
  const meta = await db.select().from(marketMeta).where(eq(marketMeta.key, "last_fresher_success")).limit(1);
  const lastSuccess = meta[0] ? new Date(meta[0].value) : null;
  const fresh = lastSuccess && Date.now() - lastSuccess.getTime() < 30 * 60 * 1000;
  let warning: string | null = null;
  let liveFetch = false;

  if (force || !fresh) {
    try {
      const roles = await fetchUnstopRoles();
      if (!roles.length) throw new Error("Unstop returned no readable fresher roles.");
      await db.delete(marketRoles);
      for (const role of roles) {
        await db.insert(marketRoles).values({ id: role.id, payload: role, fetchedAt: new Date(role.fetchedAt) }).onConflictDoUpdate({
          target: marketRoles.id,
          set: { payload: role, fetchedAt: new Date(role.fetchedAt) },
        });
      }
      await db.insert(marketMeta).values({ key: "last_fresher_success", value: new Date().toISOString(), updatedAt: new Date() }).onConflictDoUpdate({
        target: marketMeta.key,
        set: { value: new Date().toISOString(), updatedAt: new Date() },
      });
      liveFetch = true;
    } catch (error) {
      warning = error instanceof Error ? `${error.message} Showing the most recent cached fresher listings, if any.` : "Unstop could not be reached. Showing cached fresher listings, if any.";
    }
  }

  const cached = await db.select().from(marketRoles).orderBy(desc(marketRoles.fetchedAt)).limit(100);
  const roles = cached
    .filter((row) => isFresherRole(row.payload))
    .map((row) => rankRole(row.payload, profile.skills))
    .sort((a, b) => (b.fit ?? -1) - (a.fit ?? -1));
  const fetchedAt = cached[0]?.fetchedAt.toISOString() ?? null;
  return Response.json({
    roles,
    profile,
    fetchedAt,
    liveFetch,
    stale: Boolean(warning),
    warning,
    source: { label: "Unstop public fresher opportunities", url: "https://unstop.com/jobs?usertype=fresher" },
    methodology: "Fit = 85% required-skill coverage + up to 10 points for additional listing skills + up to 5 points for adjacent held skills. Demand is counted from the cached listing set; no growth or salary values are inferred.",
  });
  } catch (error) {
    return errorResponse(error);
  }
}
