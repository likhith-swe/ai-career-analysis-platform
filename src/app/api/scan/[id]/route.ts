import { and, eq, or } from "drizzle-orm";
import { db } from "@/db";
import { scans } from "@/db/schema";
import { requireApiAuth } from "@/lib/auth";
import { errorResponse } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const identity = await requireApiAuth();
    const { id } = await context.params;
    const rows = await db.select().from(scans).where(and(eq(scans.id, id), or(eq(scans.ownerKey, identity.ownerKey), eq(scans.userId, identity.userId)))).limit(1);
    if (!rows[0]) return Response.json({ error: "Report not found." }, { status: 404 });
    return Response.json({ scan: rows[0] });
  } catch (error) {
    return errorResponse(error);
  }
}
