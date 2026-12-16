import { randomUUID } from "node:crypto";
import { desc, eq, or } from "drizzle-orm";
import { db } from "@/db";
import { videoAnalyses } from "@/db/schema";
import { requireApiAuth } from "@/lib/auth";
import { analyseWholeVideo } from "@/lib/gemini-video";
import { cleanText, errorResponse } from "@/lib/http";
import { EVALUATION_AXES, evaluateVideoRubric } from "@/lib/interview-evaluation";
import { sendProfessorReportEmail } from "@/lib/mailer";
import { readProfile } from "@/lib/profile";
import { buildDocxFilename, buildVideoReportDocx } from "@/lib/report-docx";
import { buildLocalVideoReport, transcriptSignals } from "@/lib/video-analysis";
import type { InterviewMode, QuestionMark, VideoMetrics, VideoReport } from "@/lib/types";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 300;

const supported = new Set(["video/mp4", "video/webm", "video/quicktime", "video/mpeg", "video/avi", "video/x-msvideo", "video/3gpp", "video/wmv"]);
const numberOrNull = (value: unknown) => typeof value === "number" && Number.isFinite(value) ? value : null;

export async function GET() {
  try {
    const identity = await requireApiAuth();
    const history = await db.select().from(videoAnalyses).where(or(eq(videoAnalyses.ownerKey, identity.ownerKey), eq(videoAnalyses.userId, identity.userId))).orderBy(desc(videoAnalyses.createdAt)).limit(20);
    return Response.json({ history, aiConfigured: Boolean(process.env.GEMINI_API_KEY ?? process.env.GOOGLE_API_KEY) });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const identity = await requireApiAuth();
    const form = await request.formData();
    const file = form.get("video");
    const metricsOnly = String(form.get("metricsOnly") ?? "") === "true";
    let mimeType = "video/webm";
    let fileName = cleanText(form.get("fileName"), 180) || "live-recording.webm";
    let fileBytes = Math.max(0, Math.round(Number(form.get("fileBytes")) || 0));

    if (!metricsOnly) {
      if (!(file instanceof File) || file.size === 0) throw new Error("A video file is required.");
      if (file.size > 200 * 1024 * 1024) throw new Error("Video files must be 200 MB or smaller.");
      mimeType = file.type.split(";")[0].toLowerCase();
      if (!supported.has(mimeType)) throw new Error("Use MP4, WebM, MOV, MPEG, AVI, WMV or 3GPP video.");
      fileName = file.name;
      fileBytes = file.size;
    } else {
      const providedMime = cleanText(form.get("mimeType"), 80).split(";")[0].toLowerCase();
      if (supported.has(providedMime)) mimeType = providedMime;
    }
    const targetRole = cleanText(form.get("targetRole"), 160) || "General interview";
    const mode: InterviewMode = form.get("mode") === "student_based" ? "student_based" : "jd_based";
    const jobDescription = cleanText(form.get("jobDescription"), 8000);
    const registrationNo = cleanText(form.get("registrationNo"), 48);
    const department = cleanText(form.get("department"), 80);
    const semester = cleanText(form.get("semester"), 40);
    const transcript = cleanText(form.get("transcript"), 80_000);
    let marks: QuestionMark[] = [];
    try {
      const parsed = JSON.parse(cleanText(form.get("marks"), 20_000) || "[]") as QuestionMark[];
      marks = Array.isArray(parsed)
        ? parsed.slice(0, 10).map((mark, index) => ({
            index: Number.isFinite(mark.index) ? mark.index : index,
            question: String(mark.question ?? "").slice(0, 600),
            startSeconds: Math.max(0, Number(mark.startSeconds) || 0),
          }))
        : [];
    } catch {
      marks = [];
    }
    const question = marks.map((mark) => `Q${mark.index + 1}. ${mark.question}`).join("\n") || cleanText(form.get("question"), 4000);
    let input: Partial<VideoMetrics> = {};
    try { input = JSON.parse(cleanText(form.get("metrics"), 20_000) || "{}") as Partial<VideoMetrics>; } catch { input = {}; }
    const durationSeconds = Math.max(0.1, Math.min(60 * 60 * 3, Number(input.durationSeconds) || 0.1));
    const signals = transcriptSignals(transcript, durationSeconds);
    const metrics: VideoMetrics = {
      durationSeconds,
      width: Math.max(0, Math.round(Number(input.width) || 0)),
      height: Math.max(0, Math.round(Number(input.height) || 0)),
      fileBytes,
      audioAvailable: Boolean(input.audioAvailable),
      averageDbfs: numberOrNull(input.averageDbfs),
      activeAudioRatio: numberOrNull(input.activeAudioRatio),
      pauseCount: numberOrNull(input.pauseCount),
      longestPauseSeconds: numberOrNull(input.longestPauseSeconds),
      averageLuminance: numberOrNull(input.averageLuminance),
      luminanceVariation: numberOrNull(input.luminanceVariation),
      visualChangeRatio: numberOrNull(input.visualChangeRatio),
      sampledFrames: Math.max(0, Math.round(Number(input.sampledFrames) || 0)),
      transcriptWords: transcript ? signals.words : null,
      wordsPerMinute: transcript ? signals.wordsPerMinute : null,
      fillerPerHundredWords: transcript ? signals.fillerPerHundred : null,
    };
    let report: VideoReport;
    const aiConfigured = Boolean(process.env.GEMINI_API_KEY ?? process.env.GOOGLE_API_KEY);
    if (aiConfigured && file instanceof File && !metricsOnly) {
      try {
        report = await analyseWholeVideo(file, targetRole, marks, question, metrics);
      } catch (error) {
        const message = error instanceof Error ? error.message : "Unknown Gemini error";
        report = buildLocalVideoReport(metrics, transcript, targetRole, [`AI full-video review was unavailable: ${message}`]);
      }
    } else if (metricsOnly) {
      report = buildLocalVideoReport(metrics, transcript, targetRole, ["Recording exceeded Vercel's 4.5 MB upload limit, so this report reflects full local media signals and any captured transcript."]);
    } else {
      report = buildLocalVideoReport(metrics, transcript, targetRole, ["GEMINI_API_KEY is not configured. The video was not sent to an AI provider and no visual/content understanding is claimed."]);
    }
    const profile = await readProfile(identity.ownerKey);
    const evaluation = evaluateVideoRubric({
      report,
      metrics,
      mode,
      registrationNo,
      department,
      semester,
      targetRole,
      jobDescription,
      transcript,
      profileSkills: profile.skills,
    });
    report.evaluation = evaluation;
    if (evaluation.overallScore !== null) {
      report.readiness = evaluation.overallScore;
    }

    const id = randomUUID();
    const createdAt = new Date();
    await db.insert(videoAnalyses).values({ id, ownerKey: identity.ownerKey, userId: identity.userId, targetRole, question, fileName, mimeType, provider: report.provider, metrics, report, transcript, createdAt });

    const docxBuffer = await buildVideoReportDocx({
      studentName: identity.user.name,
      studentEmail: identity.user.email,
      targetRole,
      metrics,
      report,
      transcript,
      createdAt,
    }).catch(() => null);

    const emailDelivery = await sendProfessorReportEmail({
      reportType: "video_assessment",
      reportId: id,
      studentName: identity.user.name,
      studentEmail: identity.user.email,
      targetRole,
      score: evaluation.overallScore ?? report.readiness,
      modeLabel: mode === "jd_based" ? "JD-Based Video Interview" : "Student-Based Video Interview",
      statusLabel: evaluation.qualificationStatus.replaceAll("_", " ").toUpperCase(),
      recommendationLabel: evaluation.recommendation,
      summary: `${report.verdict} — ${report.summary}`,
      highlights: [
        ...EVALUATION_AXES.map((axis) => `${axis.label}: ${evaluation.overallScore === null ? "N/M" : `${evaluation.axisScores[axis.key]}/${axis.max}`}`),
        `Duration: ${metrics.durationSeconds.toFixed(1)}s · Audio: ${metrics.averageDbfs ?? "N/M"} dBFS · WPM: ${metrics.wordsPerMinute ?? "N/M"}`,
        ...report.flaws.slice(0, 3).map((f) => `Area to improve: ${f}`),
        ...report.actions.slice(0, 3).map((a) => `Next action: ${a}`),
      ],
      attachment: docxBuffer
        ? {
            filename: buildDocxFilename(mode, registrationNo || identity.user.email.split("@")[0]),
            content: docxBuffer,
            contentType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
          }
        : undefined,
    });
    return Response.json({ id, metrics, report, aiConfigured, emailDelivery });
  } catch (error) {
    return errorResponse(error, "The video could not be analysed.");
  }
}
