import { and, eq, or } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { user, videoAnalyses } from "@/db/schema";
import { requireApiAuth } from "@/lib/auth";
import { errorResponse } from "@/lib/http";
import { buildDocxFilename, buildVideoReportDocx } from "@/lib/report-docx";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const identity = await requireApiAuth();
    if (!identity.user.isAdmin) {
      return NextResponse.json(
        { error: "Evaluation summaries are issued as read-only PDF files. Download the PDF report instead." },
        { status: 403 },
      );
    }
    const { id } = await context.params;
    const condition = identity.user.isAdmin
      ? eq(videoAnalyses.id, id)
      : and(eq(videoAnalyses.id, id), or(eq(videoAnalyses.ownerKey, identity.ownerKey), eq(videoAnalyses.userId, identity.userId)));

    const rows = await db.select().from(videoAnalyses).where(condition).limit(1);
    const record = rows[0];
    if (!record) {
      return NextResponse.json({ error: "Video report not found." }, { status: 404 });
    }

    let studentName = identity.user.name;
    let studentEmail = identity.user.email;
    if (record.userId && record.userId !== identity.userId) {
      const ownerRows = await db.select({ name: user.name, email: user.email }).from(user).where(eq(user.id, record.userId)).limit(1);
      if (ownerRows[0]) {
        studentName = ownerRows[0].name;
        studentEmail = ownerRows[0].email;
      }
    }

    const buffer = await buildVideoReportDocx({
      studentName,
      studentEmail,
      targetRole: record.targetRole,
      metrics: record.metrics,
      report: record.report,
      transcript: record.transcript,
      createdAt: record.createdAt,
    });

    const mode = record.report.evaluation?.mode ?? "jd_based";
    const filename = buildDocxFilename(mode, record.report.evaluation?.registrationNo || studentEmail.split("@")[0]);

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "private, no-store, max-age=0",
      },
    });
  } catch (error) {
    return errorResponse(error, "Could not generate DOCX report.");
  }
}
