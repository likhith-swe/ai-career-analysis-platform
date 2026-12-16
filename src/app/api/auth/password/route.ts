import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { account } from "@/db/schema";
import { requireApiAuth, UnauthorizedError } from "@/lib/auth";
import { hashBetterAuthPassword } from "@/lib/guest-claim";
import { errorResponse } from "@/lib/http";
import { assertSameOrigin, enforceRateLimit } from "@/lib/security";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    await enforceRateLimit(request, "password_update", 10, 900);
    const identity = await requireApiAuth();
    const body = (await request.json().catch(() => ({}))) as { password?: string };
    const password = typeof body.password === "string" ? body.password : "";
    if (password.length < 8) {
      return NextResponse.json({ error: "Password must be at least 8 characters." }, { status: 400 });
    }
    if (password.length > 128) {
      return NextResponse.json({ error: "Password must be 128 characters or fewer." }, { status: 400 });
    }

    const passwordHash = await hashBetterAuthPassword(password);
    const existing = await db
      .select({ id: account.id })
      .from(account)
      .where(and(eq(account.userId, identity.userId), eq(account.providerId, "credential")))
      .limit(1);

    const now = new Date();
    if (existing[0]) {
      await db
        .update(account)
        .set({ password: passwordHash, updatedAt: now })
        .where(eq(account.id, existing[0].id));
    } else {
      await db.insert(account).values({
        id: randomUUID(),
        accountId: identity.userId,
        providerId: "credential",
        userId: identity.userId,
        password: passwordHash,
        createdAt: now,
        updatedAt: now,
      });
    }

    return NextResponse.json({ ok: true, message: "Password saved. You can now sign in with Email + Password." });
  } catch (error) {
    if (error instanceof UnauthorizedError) {
      return NextResponse.json({ error: error.message }, { status: 401 });
    }
    return errorResponse(error, "Could not update password.");
  }
}
