import { and, eq, or } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { mockSessions, user } from "@/db/schema";
import { requireApiAuth } from "@/lib/auth";
import { errorResponse } from "@/lib/http";
import { buildDocxFilename, buildMockReportDocx } from "@/lib/report-docx";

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
      ? eq(mockSessions.id, id)
      : and(eq(mockSessions.id, id), or(eq(mockSessions.ownerKey, identity.ownerKey), eq(mockSessions.userId, identity.userId)));

    const rows = await db.select().from(mockSessions).where(condition).limit(1);
    const session = rows[0];
    if (!session || !session.report) {
      return NextResponse.json({ error: "Completed mock interview report not found." }, { status: 404 });
    }

    let studentName = identity.user.name;
    let studentEmail = identity.user.email;
    if (session.userId && session.userId !== identity.userId) {
      const ownerRows = await db.select({ name: user.name, email: user.email }).from(user).where(eq(user.id, session.userId)).limit(1);
      if (ownerRows[0]) {
        studentName = ownerRows[0].name;
        studentEmail = ownerRows[0].email;
      }
    }

    const buffer = await buildMockReportDocx({
      studentName,
      studentEmail,
      targetRole: session.targetRole,
      questions: session.questions,
      answers: session.answers,
      report: session.report,
      createdAt: session.updatedAt ?? session.createdAt,
    });

    const filename = buildDocxFilename("mock_text", studentEmail.split("@")[0]);
    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "private, no-store, max-age=0",
      },
    });
  } catch (error) {
    return errorResponse(error, "Could not generate mock interview DOCX report.");
  }
}
