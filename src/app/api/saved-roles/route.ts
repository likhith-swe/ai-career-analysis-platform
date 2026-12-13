import { randomUUID } from "node:crypto";
import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { savedRoles } from "@/db/schema";
import { requireApiAuth } from "@/lib/auth";
import { errorResponse } from "@/lib/http";
import type { MarketRole } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const identity = await requireApiAuth();
    const rows = await db.select().from(savedRoles).where(eq(savedRoles.ownerKey, identity.ownerKey)).orderBy(desc(savedRoles.createdAt));
    return Response.json({ saved: rows });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const identity = await requireApiAuth();
    const body = await request.json() as { role?: MarketRole };
    if (!body.role?.id || !body.role.url) throw new Error("A valid role is required.");
    await db.insert(savedRoles).values({ id: randomUUID(), ownerKey: identity.ownerKey, roleId: body.role.id, payload: body.role }).onConflictDoNothing();
    return Response.json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(request: Request) {
  try {
    const identity = await requireApiAuth();
    const roleId = new URL(request.url).searchParams.get("roleId") ?? "";
    await db.delete(savedRoles).where(and(eq(savedRoles.ownerKey, identity.ownerKey), eq(savedRoles.roleId, roleId)));
    return Response.json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
