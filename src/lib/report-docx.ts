import { AlignmentType, BorderStyle, Document, HeadingLevel, Packer, Paragraph, Table, TableCell, TableRow, TextRun, WidthType } from "docx";
import { EVALUATION_AXES, evaluateVideoRubric } from "./interview-evaluation";
import type { VideoMetrics, VideoReport } from "./types";

const text = (value: string, options: { bold?: boolean; size?: number; color?: string } = {}) =>
  new TextRun({ text: value || "Not supplied", bold: options.bold, size: options.size ?? 20, color: options.color, font: "Arial" });

const para = (value: string, options: { bold?: boolean; spacing?: number } = {}) =>
  new Paragraph({ children: [text(value, { bold: options.bold })], spacing: { after: options.spacing ?? 100 } });

const cell = (value: string, bold = false) =>
  new TableCell({
    children: [new Paragraph({ children: [text(value, { bold })] })],
    margins: { top: 80, bottom: 80, left: 100, right: 100 },
  });

export function buildDocxFilename(mode: "jd_based" | "student_based", registrationNo?: string): string {
  const prefix = mode === "jd_based" ? "JD_Based_Video_Mock_Interview_Report" : "Student_Based_Video_Mock_Interview_Report";
  const cleanReg = (registrationNo ?? "").trim().replace(/[^A-Za-z0-9_-]+/g, "_");
  return `${prefix}_${cleanReg || "Student"}.docx`;
}

export async function buildVideoReportDocx({
  studentName,
  studentEmail,
  targetRole,
  metrics,
  report,
  transcript,
  createdAt,
}: {
  studentName: string;
  studentEmail: string;
  targetRole: string;
  metrics: VideoMetrics;
  report: VideoReport;
  transcript: string;
  createdAt: Date;
}): Promise<Buffer> {
  const evaluation =
    report.evaluation ??
    evaluateVideoRubric({
      report,
      metrics,
      mode: "jd_based",
    });

  const dateStr = createdAt.toISOString().slice(0, 10);
  const durationMin = Math.max(1, Math.round(metrics.durationSeconds / 60));
  const modeText = evaluation.mode === "jd_based" ? "JD-Based Video Interview" : "Student-Based Video Interview";
  const regNo = evaluation.registrationNo || studentEmail.split("@")[0];
  const deptSem = [evaluation.department || "Alliance University", evaluation.semester].filter(Boolean).join(" / ");

  const infoTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({ children: [cell(`Student Name: ${studentName}`), cell(`Reg.No: ${regNo}`)] }),
      new TableRow({ children: [cell(`Department / Semester: ${deptSem}`), cell(`Interview Date: ${dateStr}`)] }),
      new TableRow({ children: [cell(`Company / Job Role: ${targetRole}`), cell(`Duration / Mode: ${durationMin} min / ${modeText}`)] }),
    ],
  });

  const scoreRows = EVALUATION_AXES.map(
    (axis) =>
      new TableRow({
        children: [
          cell(axis.label),
          cell(String(axis.max)),
          cell(evaluation.overallScore === null ? "N/M" : `${evaluation.axisScores[axis.key]} / ${axis.max}`),
        ],
      }),
  );

  const scoreTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: {
      top: { style: BorderStyle.SINGLE, size: 2, color: "B9C6CA" },
      bottom: { style: BorderStyle.SINGLE, size: 2, color: "B9C6CA" },
      left: { style: BorderStyle.SINGLE, size: 2, color: "B9C6CA" },
      right: { style: BorderStyle.SINGLE, size: 2, color: "B9C6CA" },
      insideHorizontal: { style: BorderStyle.SINGLE, size: 1, color: "D9E1E3" },
      insideVertical: { style: BorderStyle.SINGLE, size: 1, color: "D9E1E3" },
    },
    rows: [
      new TableRow({ tableHeader: true, children: [cell("Evaluation Parameter", true), cell("Maximum", true), cell("Awarded", true)] }),
      ...scoreRows,
      new TableRow({
        children: [
          cell("OVERALL SCORE", true),
          cell("100", true),
          cell(evaluation.overallScore === null ? "Not Measured" : `${evaluation.overallScore} / 100`, true),
        ],
      }),
    ],
  });

  const check = (active: boolean, label: string) => `${active ? "[x]" : "[ ]"} ${label}`;
  const readinessLine = [
    check(evaluation.readinessLevel === "Beginner", "Beginner (<50)"),
    check(evaluation.readinessLevel === "Developing", "Developing (50-69)"),
    check(evaluation.readinessLevel === "Interview Ready", "Interview Ready (70-84)"),
    check(evaluation.readinessLevel === "Highly Ready", "Highly Ready (85-100)"),
  ].join("   ");

  const recLine = [
    check(evaluation.recommendation === "Shortlisted", "Shortlisted"),
    check(evaluation.recommendation === "Needs Improvement", "Needs Improvement"),
    check(evaluation.recommendation === "Recommended for Reassessment", "Recommended for Reassessment"),
  ].join("   ");

  const fullTranscript = report.fullTranscript?.trim() || transcript.trim();

  const document = new Document({
    creator: "ATS·LAB Placement Readiness",
    title: `${modeText} Report - ${regNo}`,
    description: "Student placement readiness assessment report",
    sections: [
      {
        properties: { page: { margin: { top: 720, right: 720, bottom: 720, left: 720 } } },
        children: [
          new Paragraph({
            alignment: AlignmentType.CENTER,
            heading: HeadingLevel.TITLE,
            children: [
              text(
                evaluation.mode === "jd_based" ? "JD-BASED VIDEO MOCK INTERVIEW REPORT" : "STUDENT-BASED VIDEO MOCK INTERVIEW REPORT",
                { bold: true, size: 32, color: "173F4F" },
              ),
            ],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            children: [text("ROLEREADY INTERVIEW STUDIO · STUDENT PLACEMENT READINESS ASSESSMENT", { bold: true, size: 22, color: "36555D" })],
            spacing: { after: 240 },
          }),
          new Paragraph({ heading: HeadingLevel.HEADING_1, children: [text("1  STUDENT & INTERVIEW INFORMATION", { bold: true, color: "173F4F" })] }),
          infoTable,
          para(`Student Email: ${studentEmail}`, { spacing: 180 }),
          new Paragraph({ heading: HeadingLevel.HEADING_1, children: [text("2  PERFORMANCE EVALUATION", { bold: true, color: "173F4F" })] }),
          scoreTable,
          para(
            `Status: ${evaluation.qualificationStatus.replaceAll("_", " ").toUpperCase()}  |  Recommendation: ${evaluation.recommendation}`,
            { bold: true, spacing: 180 },
          ),
          new Paragraph({ heading: HeadingLevel.HEADING_1, children: [text("3  INTERVIEW FEEDBACK", { bold: true, color: "173F4F" })] }),
          para(`Summary Verdict: ${report.verdict} — ${report.summary}`),
          para(`Key Strengths: ${report.strengths.join(" | ") || "See detailed review."}`),
          para(`Areas for Improvement: ${report.flaws.join(" | ") || "See detailed review."}`),
          para(`Specific Improvement Recommendations: ${report.actions.join(" | ") || "Practice structured STAR answers."}`),
          para(
            `Suggested Learning Resources / Practice: ${report.resources.map((item) => `${item.label} (${item.url})`).join(" | ") || "Review core concepts in ATS·LAB Market."}`,
            { spacing: 180 },
          ),
          new Paragraph({
            heading: HeadingLevel.HEADING_1,
            children: [text("4  FINAL INTERVIEW READINESS & PLACEMENT RECOMMENDATION", { bold: true, color: "173F4F" })],
          }),
          para(`Readiness Level: ${readinessLine}`, { bold: true }),
          para(`Interview Recommendation: ${recLine}`, { bold: true }),
          para(`Score Guide: ${evaluation.scoreGuideLabel} (<50 Further Training | 50-69 Additional Mock Interviews | 70-84 Recommended | 85-100 Strongly Recommended)`),
          para(`Evaluator / Faculty CC: Sridhar Devarajan (sridhar.devarajan@alliance.edu.in)    Date: ${dateStr}`, { spacing: 160 }),
          ...report.limitations.map((item) => para(`Limitation: ${item}`)),
          ...(report.questionReviews?.length
            ? [
                new Paragraph({
                  heading: HeadingLevel.HEADING_2,
                  children: [text("QUESTION-BY-QUESTION BREAKDOWN", { bold: true, color: "173F4F" })],
                }),
                ...report.questionReviews.flatMap((q, i) => [
                  para(`Q${i + 1}. ${q.question} — ${q.score ?? "N/M"}/100`, { bold: true }),
                  para(`Feedback: ${q.feedback}`),
                  para(`Improve: ${q.improvement}`),
                ]),
              ]
            : []),
          ...(fullTranscript
            ? [
                new Paragraph({
                  heading: HeadingLevel.HEADING_2,
                  children: [text("TRANSCRIPT", { bold: true, color: "173F4F" })],
                }),
                para(fullTranscript.slice(0, 12_000)),
              ]
            : []),
        ],
      },
    ],
  });

  return Packer.toBuffer(document);
}
