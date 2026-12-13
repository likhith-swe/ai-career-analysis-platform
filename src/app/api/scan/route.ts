import { randomUUID } from "node:crypto";
import { desc, eq, or } from "drizzle-orm";
import { db } from "@/db";
import { scans } from "@/db/schema";
import { gradeResume } from "@/lib/ats";
import { requireApiAuth } from "@/lib/auth";
import { extractResumeFile } from "@/lib/extract-resume";
import { cleanText, errorResponse } from "@/lib/http";
import { sendProfessorReportEmail } from "@/lib/mailer";
import { readProfile, writeProfile } from "@/lib/profile";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

export async function GET() {
  try {
    const identity = await requireApiAuth();
    const history = await db.select({ id: scans.id, targetRole: scans.targetRole, fileName: scans.fileName, score: scans.score, createdAt: scans.createdAt })
      .from(scans).where(or(eq(scans.ownerKey, identity.ownerKey), eq(scans.userId, identity.userId))).orderBy(desc(scans.createdAt)).limit(20);
    return Response.json({ history });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const identity = await requireApiAuth();
    const form = await request.formData();
    const targetRole = cleanText(form.get("targetRole"), 160);
    const pastedResume = cleanText(form.get("resumeText"));
    const jobText = cleanText(form.get("jobText"));
    const resumeFile = form.get("resumeFile");
    if (!targetRole) throw new Error("Target role is required.");
    if (jobText.length < 10) throw new Error("Paste the job posting (at least 10 characters) so keyword matching has evidence.");
    let resumeText = pastedResume;
    let fileName = "pasted-resume.txt";
    if (resumeFile instanceof File && resumeFile.size > 0) {
      fileName = resumeFile.name;
      resumeText = await extractResumeFile(resumeFile);
    }
    if (resumeText.length < 80) throw new Error("Upload a resume or paste at least 80 characters of resume text.");
    const report = gradeResume(resumeText, jobText);
    const id = randomUUID();
    await db.insert(scans).values({ id, ownerKey: identity.ownerKey, userId: identity.userId, targetRole, fileName, resumeText, jobText, score: report.score, report, skills: report.matchedSkills });
    const current = await readProfile(identity.ownerKey);
    await writeProfile(identity.ownerKey, identity.userId, { targetRole, skills: [...current.skills, ...report.matchedSkills] });
    await sendProfessorReportEmail({
      reportType: "resume_scan",
      reportId: id,
      studentName: identity.user?.name ?? "Guest Student",
      studentEmail: identity.user?.email ?? identity.ownerKey,
      targetRole,
      score: report.score,
      summary: `Resume: ${fileName}. Matched skills: ${report.matchedSkills.join(", ") || "None"}. Missing skills: ${report.missingSkills.join(", ") || "None"}.`,
      highlights: report.criteria.map((c) => `${c.name}: ${c.score}/${c.max}`),
    });
    return Response.json({ id, report, resumeText, saved: true });
  } catch (error) {
    return errorResponse(error, "The resume could not be graded.");
  }
}
