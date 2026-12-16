import { and, eq, or } from "drizzle-orm";
import { db } from "@/db";
import { mockSessions } from "@/db/schema";
import { requireApiAuth } from "@/lib/auth";
import { errorResponse } from "@/lib/http";
import { buildMockReport, scoreAnswer } from "@/lib/interview";
import { EVALUATION_AXES, evaluateMockSessionSummary } from "@/lib/interview-evaluation";
import { sendProfessorReportEmail } from "@/lib/mailer";
import { buildDocxFilename, buildMockReportDocx } from "@/lib/report-docx";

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
      const completedAt = new Date();
      const evaluation = evaluateMockSessionSummary({
        targetRole: session.targetRole,
        questions: session.questions,
        answers,
        report,
      });
      const docxBuffer = await buildMockReportDocx({
        studentName: identity.user.name,
        studentEmail: identity.user.email,
        targetRole: session.targetRole,
        questions: session.questions,
        answers,
        report,
        createdAt: completedAt,
      }).catch(() => null);

      await sendProfessorReportEmail({
        reportType: "mock_interview",
        reportId: id,
        studentName: identity.user.name,
        studentEmail: identity.user.email,
        targetRole: session.targetRole,
        score: evaluation.overallScore ?? report.readiness,
        modeLabel: "Structured Text Mock Interview",
        statusLabel: evaluation.qualificationStatus.replaceAll("_", " ").toUpperCase(),
        recommendationLabel: evaluation.recommendation,
        summary: report.summary,
        highlights: [
          ...EVALUATION_AXES.map((axis) => `${axis.label}: ${evaluation.axisScores[axis.key]}/${axis.max}`),
          ...session.questions.map((q) => {
            const ans = answers.find((a) => a.questionId === q.id);
            return `${q.prompt} — ${ans?.score ?? 0}/100 (${ans?.seconds ?? 0}s)`;
          }),
        ],
        attachment: docxBuffer
          ? {
              filename: buildDocxFilename("mock_text", identity.user.email.split("@")[0]),
              content: docxBuffer,
              contentType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            }
          : undefined,
      });
    }
    return Response.json({ session: { ...session, answers, report, status: body.finish ? "completed" : "in_progress" } });
  } catch (error) {
    return errorResponse(error);
  }
}
