import { and, eq, or } from "drizzle-orm";
import { db } from "@/db";
import { mockSessions } from "@/db/schema";
import { requireApiAuth } from "@/lib/auth";
import { errorResponse } from "@/lib/http";
import { buildMockReport, scoreAnswer } from "@/lib/interview";
import { sendProfessorReportEmail } from "@/lib/mailer";

export const dynamic = "force-dynamic";

async function ownedSession(id: string, ownerKey: string, userId: string) {
  const rows = await db.select().from(mockSessions).where(and(eq(mockSessions.id, id), or(eq(mockSessions.ownerKey, ownerKey), eq(mockSessions.userId, userId)))).limit(1);
  return rows[0];
}

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const identity = await requireApiAuth();
    const { id } = await context.params;
    const session = await ownedSession(id, identity.ownerKey, identity.userId);
    if (!session) return Response.json({ error: "Mock interview not found." }, { status: 404 });
    return Response.json({ session });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const identity = await requireApiAuth();
    const { id } = await context.params;
    const session = await ownedSession(id, identity.ownerKey, identity.userId);
    if (!session) return Response.json({ error: "Mock interview not found." }, { status: 404 });
    const body = await request.json() as { answers?: { questionId: string; answer: string; seconds: number }[]; finish?: boolean };
    const supplied = Array.isArray(body.answers) ? body.answers : [];
    const previous = new Map(session.answers.map((answer) => [answer.questionId, answer]));
    for (const input of supplied) {
      const question = session.questions.find((item) => item.id === input.questionId);
      if (!question) continue;
      previous.set(question.id, scoreAnswer(question, String(input.answer ?? "").slice(0, 20_000), Math.max(0, Math.min(7200, Number(input.seconds) || 0))));
    }
    if (body.finish) {
      for (const question of session.questions) if (!previous.has(question.id)) previous.set(question.id, scoreAnswer(question, "", 0));
    }
    const answers = session.questions.map((question) => previous.get(question.id)).filter((answer): answer is NonNullable<typeof answer> => Boolean(answer));
    const report = body.finish ? buildMockReport(session.questions, answers, session.targetRole) : null;
    await db.update(mockSessions).set({ answers, report, status: body.finish ? "completed" : "in_progress", updatedAt: new Date() }).where(eq(mockSessions.id, id));
    if (body.finish && report) {
      await sendProfessorReportEmail({
        reportType: "mock_interview",
        reportId: id,
        studentName: identity.user?.name ?? "Guest Student",
        studentEmail: identity.user?.email ?? identity.ownerKey,
        targetRole: session.targetRole,
        score: report.readiness,
        summary: report.summary,
        highlights: session.questions.map((q) => {
          const ans = answers.find((a) => a.questionId === q.id);
          return `${q.prompt} — ${ans?.score ?? 0}/100 (${ans?.seconds ?? 0}s)`;
        }),
      });
    }
    return Response.json({ session: { ...session, answers, report, status: body.finish ? "completed" : "in_progress" } });
  } catch (error) {
    return errorResponse(error);
  }
}
