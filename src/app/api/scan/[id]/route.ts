import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { scans } from "@/db/schema";
import { ensureIdentity } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const identity = await ensureIdentity();
  const { id } = await context.params;
  const rows = await db.select().from(scans).where(and(eq(scans.id, id), eq(scans.ownerKey, identity.ownerKey))).limit(1);
  if (!rows[0]) return Response.json({ error: "Report not found." }, { status: 404 });
  return Response.json({ scan: rows[0] });
}
