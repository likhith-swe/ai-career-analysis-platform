import { randomUUID } from "node:crypto";
import { desc, eq, or } from "drizzle-orm";
import { db } from "@/db";
import { mockSessions } from "@/db/schema";
import { requireApiAuth } from "@/lib/auth";
import { errorResponse } from "@/lib/http";
import { createQuestions } from "@/lib/interview";
import { readProfile } from "@/lib/profile";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const identity = await requireApiAuth();
    const history = await db.select().from(mockSessions).where(or(eq(mockSessions.ownerKey, identity.ownerKey), eq(mockSessions.userId, identity.userId))).orderBy(desc(mockSessions.createdAt)).limit(20);
    return Response.json({ history });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const identity = await requireApiAuth();
    const body = await request.json() as { targetRole?: string; difficulty?: string; count?: number };
    const targetRole = body.targetRole?.trim().slice(0, 160) ?? "";
    if (targetRole.length < 2) throw new Error("A target role is required.");
    const profile = await readProfile(identity.ownerKey);
    const questions = createQuestions(targetRole, profile.skills, body.difficulty ?? "intermediate", body.count ?? 6);
    const id = randomUUID();
    await db.insert(mockSessions).values({ id, ownerKey: identity.ownerKey, userId: identity.userId, targetRole, difficulty: body.difficulty ?? "intermediate", questions, answers: [] });
    return Response.json({ session: { id, targetRole, difficulty: body.difficulty ?? "intermediate", status: "in_progress", questions, answers: [], report: null } });
  } catch (error) {
    return errorResponse(error);
  }
}
