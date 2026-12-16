import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { user, videoAnalyses } from "@/db/schema";
import { isUserAdmin } from "@/lib/admin";
import { getIdentity } from "@/lib/auth";
import { errorResponse } from "@/lib/http";
import { EVALUATION_AXES, evaluateVideoRubric } from "@/lib/interview-evaluation";
import { sendProfessorReportEmail } from "@/lib/mailer";
import { buildDocxFilename, buildVideoReportDocx } from "@/lib/report-docx";
import { assertSameOrigin } from "@/lib/security";
import type { InterviewRecommendation, QualificationStatus, VideoReport } from "@/lib/types";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const VALID_STATUS = new Set<QualificationStatus>(["qualified", "not_qualified", "needs_reassessment"]);
const VALID_REC = new Set<InterviewRecommendation>(["Shortlisted", "Needs Improvement", "Recommended for Reassessment"]);

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    assertSameOrigin(request);
    const identity = await getIdentity();
    if (!identity.userId || !identity.user) {
      return NextResponse.json({ error: "Administrator sign-in is required." }, { status: 401 });
    }
    if (!(await isUserAdmin(identity.userId))) {
      return NextResponse.json({ error: "Access denied: administrator privileges are required." }, { status: 403 });
    }

    const { id } = await context.params;
    const rows = await db.select().from(videoAnalyses).where(eq(videoAnalyses.id, id)).limit(1);
    const record = rows[0];
    if (!record) {
      return NextResponse.json({ error: "Video report not found." }, { status: 404 });
    }

    const body = (await request.json().catch(() => ({}))) as {
      qualificationStatus?: string;
      recommendation?: string;
      evaluatorRemarks?: string;
      resendEmail?: boolean;
    };

    const existingEvaluation =
      record.report.evaluation ??
      evaluateVideoRubric({
        report: record.report,
        metrics: record.metrics,
        mode: "jd_based",
        targetRole: record.targetRole,
        transcript: record.transcript,
      });

    const qualificationStatus = VALID_STATUS.has(body.qualificationStatus as QualificationStatus)
      ? (body.qualificationStatus as QualificationStatus)
      : existingEvaluation.qualificationStatus;

    const recommendation = VALID_REC.has(body.recommendation as InterviewRecommendation)
      ? (body.recommendation as InterviewRecommendation)
      : existingEvaluation.recommendation;

    const evaluatorRemarks = typeof body.evaluatorRemarks === "string"
      ? body.evaluatorRemarks.trim().slice(0, 2000)
      : existingEvaluation.evaluatorRemarks ?? "";

    const updatedReport: VideoReport = {
      ...record.report,
      evaluation: {
        ...existingEvaluation,
        qualificationStatus,
        recommendation,
        evaluatorRemarks,
        evaluatorName: identity.user.name || identity.user.email,
        evaluatedAt: new Date().toISOString(),
      },
    };

    await db
      .update(videoAnalyses)
      .set({ report: updatedReport })
      .where(eq(videoAnalyses.id, id));

    let emailDelivery: { status: "sent" | "failed"; recipientSummary: string } | null = null;
    if (body.resendEmail) {
      const ownerId = record.userId ?? (record.ownerKey.startsWith("user:") ? record.ownerKey.slice(5) : "");
      const ownerRows = ownerId
        ? await db.select({ name: user.name, email: user.email }).from(user).where(eq(user.id, ownerId)).limit(1)
        : [];
      const studentName = ownerRows[0]?.name ?? "Alliance Student";
      const studentEmail = ownerRows[0]?.email ?? record.ownerKey;
      const evaluation = updatedReport.evaluation!;

      const docxBuffer = await buildVideoReportDocx({
        studentName,
        studentEmail,
        targetRole: record.targetRole,
        metrics: record.metrics,
        report: updatedReport,
        transcript: record.transcript,
        createdAt: record.createdAt,
      }).catch(() => null);

      emailDelivery = await sendProfessorReportEmail({
        reportType: "video_assessment",
        reportId: id,
        studentName,
        studentEmail,
        targetRole: record.targetRole,
        score: evaluation.overallScore ?? updatedReport.readiness,
        modeLabel: evaluation.mode === "jd_based" ? "JD-Based Video Interview (Evaluated)" : "Student-Based Video Interview (Evaluated)",
        statusLabel: qualificationStatus.replaceAll("_", " ").toUpperCase(),
        recommendationLabel: recommendation,
        summary: evaluatorRemarks ? `Faculty Remarks (${identity.user.name}): ${evaluatorRemarks}` : `${updatedReport.verdict} — ${updatedReport.summary}`,
        highlights: [
          ...EVALUATION_AXES.map((axis) => `${axis.label}: ${evaluation.overallScore === null ? "N/M" : `${evaluation.axisScores[axis.key]}/${axis.max}`}`),
          ...(updatedReport.actions.slice(0, 3).map((a) => `Next action: ${a}`)),
        ],
        attachment: docxBuffer
          ? {
              filename: buildDocxFilename(evaluation.mode, evaluation.registrationNo || studentEmail.split("@")[0]),
              content: docxBuffer,
              contentType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            }
          : undefined,
      });
    }

    return NextResponse.json({ ok: true, report: updatedReport, emailDelivery });
  } catch (error) {
    return errorResponse(error, "Could not save faculty evaluation.");
  }
}
