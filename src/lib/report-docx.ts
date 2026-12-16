import { AlignmentType, BorderStyle, Document, HeadingLevel, Packer, Paragraph, Table, TableCell, TableRow, TextRun, WidthType } from "docx";
import { EVALUATION_AXES, evaluateMockSessionSummary, evaluateVideoRubric } from "./interview-evaluation";
import type { MockAnswer, MockQuestion, MockReport, VideoEvaluationSummary, VideoMetrics, VideoReport } from "./types";

const text = (value: string, options: { bold?: boolean; size?: number; color?: string } = {}) =>
  new TextRun({ text: value || "Not supplied", bold: options.bold, size: options.size ?? 20, color: options.color, font: "Arial" });

const para = (value: string, options: { bold?: boolean; spacing?: number } = {}) =>
  new Paragraph({ children: [text(value, { bold: options.bold })], spacing: { after: options.spacing ?? 100 } });

const cell = (value: string, bold = false) =>
  new TableCell({
    children: [new Paragraph({ children: [text(value, { bold })] })],
    margins: { top: 80, bottom: 80, left: 100, right: 100 },
  });

export function buildDocxFilename(mode: "jd_based" | "student_based" | "mock_text", registrationNo?: string): string {
  const prefix =
    mode === "student_based"
      ? "Student_Based_Video_Mock_Interview_Report"
      : mode === "mock_text"
        ? "JD_Based_Text_Mock_Interview_Report"
        : "JD_Based_Video_Mock_Interview_Report";
  const cleanReg = (registrationNo ?? "").trim().replace(/[^A-Za-z0-9_-]+/g, "_");
  return `${prefix}_${cleanReg || "Student"}.docx`;
}

function buildInstitutionalDocx({
  title,
  studentName,
  studentEmail,
  targetRole,
  durationMinutes,
  modeLabel,
  createdAt,
  evaluation,
  verdictSummary,
  strengths,
  improvements,
  recommendations,
  resourcesText,
  limitations,
  appendixParagraphs,
}: {
  title: string;
  studentName: string;
  studentEmail: string;
  targetRole: string;
  durationMinutes: number;
  modeLabel: string;
  createdAt: Date;
  evaluation: VideoEvaluationSummary;
  verdictSummary: string;
  strengths: string[];
  improvements: string[];
  recommendations: string[];
  resourcesText: string;
  limitations: string[];
  appendixParagraphs: Paragraph[];
}): Promise<Buffer> {
  const dateStr = createdAt.toISOString().slice(0, 10);
  const regNo = evaluation.registrationNo || studentEmail.split("@")[0];
  const deptSem = [evaluation.department || "Alliance University", evaluation.semester].filter(Boolean).join(" / ");
  const requiredSkillsText = evaluation.requiredSkills?.length
    ? evaluation.requiredSkills.join(", ")
    : targetRole || "Declared student skill profile";
  const jdGapsText = evaluation.jdSkillGaps?.length
    ? evaluation.jdSkillGaps.join(", ")
    : "No required-skill gap detected by lexical evidence review; verify depth manually.";

  const infoTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({ children: [cell(`Student Name: ${studentName}`), cell(`Reg.No: ${regNo}`)] }),
      new TableRow({ children: [cell(`Department / Semester: ${deptSem}`), cell(`Interview Date: ${dateStr}`)] }),
      new TableRow({ children: [cell(`Company / Job Role: ${targetRole}`), cell(`Duration / Mode: ${durationMinutes} min / ${modeLabel}`)] }),
      new TableRow({ children: [cell(`Required JD Skills: ${requiredSkillsText}`), cell(`Student Email: ${studentEmail}`)] }),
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

  const placementRecLine = [
    check(evaluation.scoreGuideLabel === "Strongly Recommended", "Strongly Recommended"),
    check(evaluation.scoreGuideLabel === "Recommended", "Recommended"),
    check(evaluation.scoreGuideLabel === "Additional Mock Interviews", "Needs Improvement"),
    check(evaluation.scoreGuideLabel === "Further Training", "Further Training"),
  ].join("   ");

  const interviewDecisionLine = [
    check(evaluation.recommendation === "Shortlisted", "Shortlisted"),
    check(evaluation.recommendation === "Needs Improvement", "Needs Improvement"),
    check(evaluation.recommendation === "Recommended for Reassessment", "Recommended for Reassessment"),
  ].join("   ");

  const remarks = evaluation.evaluatorRemarks?.trim() || verdictSummary;
  const evaluatorName = evaluation.evaluatorName?.trim() || "Sridhar Devarajan (Faculty Evaluator)";
  const evalDate = (evaluation.evaluatedAt ?? createdAt.toISOString()).slice(0, 10);

  const document = new Document({
    creator: "ATS·LAB Placement Readiness",
    title: `${title} - ${regNo}`,
    description: "Student placement readiness assessment report",
    sections: [
      {
        properties: { page: { margin: { top: 720, right: 720, bottom: 720, left: 720 } } },
        children: [
          new Paragraph({
            alignment: AlignmentType.CENTER,
            heading: HeadingLevel.TITLE,
            children: [text(title, { bold: true, size: 32, color: "173F4F" })],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            children: [text("ROLEREADY INTERVIEW STUDIO · STUDENT PLACEMENT READINESS ASSESSMENT", { bold: true, size: 22, color: "36555D" })],
            spacing: { after: 240 },
          }),
          new Paragraph({ heading: HeadingLevel.HEADING_1, children: [text("1  STUDENT & INTERVIEW INFORMATION", { bold: true, color: "173F4F" })] }),
          infoTable,
          new Paragraph({ heading: HeadingLevel.HEADING_1, children: [text("2  PERFORMANCE EVALUATION", { bold: true, color: "173F4F" })], spacing: { before: 180 } }),
          scoreTable,
          para(
            `Status: ${evaluation.qualificationStatus.replaceAll("_", " ").toUpperCase()}  |  Interview Recommendation: ${evaluation.recommendation}`,
            { bold: true, spacing: 180 },
          ),
          new Paragraph({ heading: HeadingLevel.HEADING_1, children: [text("3  INTERVIEW FEEDBACK", { bold: true, color: "173F4F" })] }),
          para(`Key Strengths: ${strengths.join(" | ") || "See detailed review."}`),
          para(`Areas for Improvement: ${improvements.join(" | ") || "See detailed review."}`),
          para(`JD Skill Gaps Identified: ${jdGapsText}`),
          para(`Specific Improvement Recommendations: ${recommendations.join(" | ") || "Practice structured STAR answers."}`),
          para(`Suggested Learning Resources / Practice: ${resourcesText || "Review core concepts in ATS·LAB Market."}`, { spacing: 180 }),
          new Paragraph({
            heading: HeadingLevel.HEADING_1,
            children: [text("4  FINAL INTERVIEW READINESS & PLACEMENT RECOMMENDATION", { bold: true, color: "173F4F" })],
          }),
          para(`Readiness Level: ${readinessLine}`, { bold: true }),
          para(`Recommendation: ${placementRecLine}`, { bold: true }),
          para(`Interview Decision: ${interviewDecisionLine}`, { bold: true }),
          para("Score guide: <50 Further Training | 50-69 Additional Mock Interviews | 70-84 Recommended | 85-100 Strongly Recommended"),
          para(`Evaluator Remarks: ${remarks}`),
          para(`Evaluator Name: ${evaluatorName}    Signature: ____________________    Date: ${evalDate}`, { spacing: 140 }),
          para(
            "Note: JD skill alignment and specific improvement recommendations are mandatory. Placement recommendation also requires satisfactory JD alignment; score bands guide institutional assessment, not hiring decisions.",
            { spacing: 140 },
          ),
          ...limitations.map((item) => para(`Limitation: ${item}`)),
          ...appendixParagraphs,
        ],
      },
    ],
  });

  return Packer.toBuffer(document);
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
      targetRole,
      transcript,
    });

  const fullTranscript = report.fullTranscript?.trim() || transcript.trim();
  const appendixParagraphs: Paragraph[] = [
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
  ];

  return buildInstitutionalDocx({
    title: evaluation.mode === "jd_based" ? "JD-BASED VIDEO MOCK INTERVIEW REPORT" : "STUDENT-BASED VIDEO MOCK INTERVIEW REPORT",
    studentName,
    studentEmail,
    targetRole,
    durationMinutes: Math.max(1, Math.round(metrics.durationSeconds / 60)),
    modeLabel: evaluation.mode === "jd_based" ? "JD-Based Video Interview" : "Student-Based Video Interview",
    createdAt,
    evaluation,
    verdictSummary: `${report.verdict} — ${report.summary}`,
    strengths: report.strengths,
    improvements: report.flaws,
    recommendations: report.actions,
    resourcesText: report.resources.map((item) => `${item.label} (${item.url})`).join(" | "),
    limitations: report.limitations,
    appendixParagraphs,
  });
}

export async function buildMockReportDocx({
  studentName,
  studentEmail,
  targetRole,
  questions,
  answers,
  report,
  createdAt,
}: {
  studentName: string;
  studentEmail: string;
  targetRole: string;
  questions: MockQuestion[];
  answers: MockAnswer[];
  report: MockReport;
  createdAt: Date;
}): Promise<Buffer> {
  const evaluation = evaluateMockSessionSummary({ targetRole, questions, answers, report });
  const totalSeconds = answers.reduce((sum, a) => sum + (a.seconds || 0), 0);

  const appendixParagraphs: Paragraph[] = [
    new Paragraph({
      heading: HeadingLevel.HEADING_2,
      children: [text("QUESTION-BY-QUESTION ANSWER EVIDENCE", { bold: true, color: "173F4F" })],
    }),
    ...questions.flatMap((q, i) => {
      const ans = answers.find((a) => a.questionId === q.id);
      return [
        para(`Q${i + 1} (${q.category}) — ${q.prompt} · ${ans?.score ?? 0}/100`, { bold: true }),
        para(`Response: ${(ans?.answer || "No answer supplied.").slice(0, 800)}`),
        para(`Feedback: ${(ans?.feedback ?? []).join(" | ") || "See score summary."}`),
      ];
    }),
  ];

  return buildInstitutionalDocx({
    title: "JD-BASED TEXT MOCK INTERVIEW REPORT",
    studentName,
    studentEmail,
    targetRole,
    durationMinutes: Math.max(1, Math.round(totalSeconds / 60)),
    modeLabel: "Structured Text Mock Interview",
    createdAt,
    evaluation,
    verdictSummary: `${report.verdict} — ${report.summary}`,
    strengths: report.strengths,
    improvements: report.priorities,
    recommendations: report.priorities,
    resourcesText: report.resources.map((item) => `${item.label} (${item.url})`).join(" | "),
    limitations: ["Text mock evaluation measures written prompt relevance, STAR structure, numeric evidence, and concision; vocal delivery is N/M (0/10 on Video Quality)."],
    appendixParagraphs,
  });
}
