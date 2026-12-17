import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { EVALUATION_AXES, evaluateMockSessionSummary, evaluateVideoRubric } from "./interview-evaluation";
import type { MockAnswer, MockQuestion, MockReport, VideoEvaluationSummary, VideoMetrics, VideoReport } from "./types";

const PAGE_W = 595.28; // A4 width in pt
const PAGE_H = 841.89; // A4 height in pt
const MARGIN_X = 42;
const MARGIN_TOP = 46;
const MARGIN_BOTTOM = 46;
const CONTENT_W = PAGE_W - MARGIN_X * 2;

const NAVY = rgb(23 / 255, 63 / 255, 79 / 255);
const SLATE = rgb(54 / 255, 85 / 255, 93 / 255);
const INK = rgb(25 / 255, 25 / 255, 22 / 255);
const MUTED = rgb(100 / 255, 102 / 255, 96 / 255);
const BORDER = rgb(185 / 255, 198 / 255, 202 / 255);
const TINT = rgb(241 / 255, 245 / 255, 246 / 255);
const HEADER_FILL = rgb(23 / 255, 63 / 255, 79 / 255);
const WHITE = rgb(1, 1, 1);

function sanitizeWinAnsi(raw: string): string {
  return (raw || "")
    .replace(/\u2014|\u2013/g, "-")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2026/g, "...")
    .replace(/\u00B7|\u2022/g, "|")
    .replace(/\u2192/g, "->")
    .replace(/\r\n/g, "\n")
    .replace(/[^\x20-\x7E\xA0-\xFF\n]/g, " ")
    .replace(/[ \t]+/g, " ")
    .trim();
}

function wrapLines(value: string, font: PDFFont, fontSize: number, maxWidth: number): string[] {
  const safe = sanitizeWinAnsi(value) || "Not supplied";
  const paragraphs = safe.split("\n");
  const output: string[] = [];

  for (const para of paragraphs) {
    const trimmed = para.trim();
    if (!trimmed) {
      output.push("");
      continue;
    }
    const words = trimmed.split(/\s+/);
    let current = "";
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidth) {
        current = candidate;
      } else if (!current) {
        // Hard-break an extra-long token (e.g. a URL) so it stays inside the box.
        let slice = "";
        for (const ch of word) {
          const next = slice + ch;
          if (font.widthOfTextAtSize(next, fontSize) > maxWidth && slice) {
            output.push(slice);
            slice = ch;
          } else {
            slice = next;
          }
        }
        current = slice;
      } else {
        output.push(current);
        current = word;
      }
    }
    if (current) output.push(current);
  }
  return output.length ? output : ["Not supplied"];
}

class PdfWriter {
  readonly doc: PDFDocument;
  readonly regular: PDFFont;
  readonly bold: PDFFont;
  page: PDFPage;
  y: number;
  pages: PDFPage[] = [];

  constructor(doc: PDFDocument, regular: PDFFont, bold: PDFFont) {
    this.doc = doc;
    this.regular = regular;
    this.bold = bold;
    this.page = doc.addPage([PAGE_W, PAGE_H]);
    this.pages.push(this.page);
    this.y = PAGE_H - MARGIN_TOP;
  }

  private ensureSpace(heightNeeded: number) {
    if (this.y - heightNeeded < MARGIN_BOTTOM) {
      this.page = this.doc.addPage([PAGE_W, PAGE_H]);
      this.pages.push(this.page);
      this.y = PAGE_H - MARGIN_TOP;
    }
  }

  drawBanner(title: string, subtitle: string) {
    const bannerH = 54;
    this.ensureSpace(bannerH + 14);
    const topY = this.y;
    this.page.drawRectangle({
      x: MARGIN_X,
      y: topY - bannerH,
      width: CONTENT_W,
      height: bannerH,
      color: HEADER_FILL,
    });
    const cleanTitle = sanitizeWinAnsi(title);
    const titleSize = 14;
    const titleW = this.bold.widthOfTextAtSize(cleanTitle, titleSize);
    this.page.drawText(cleanTitle, {
      x: MARGIN_X + Math.max(12, (CONTENT_W - titleW) / 2),
      y: topY - 23,
      size: titleSize,
      font: this.bold,
      color: WHITE,
    });
    const cleanSub = sanitizeWinAnsi(subtitle);
    const subSize = 8.5;
    const subW = this.regular.widthOfTextAtSize(cleanSub, subSize);
    this.page.drawText(cleanSub, {
      x: MARGIN_X + Math.max(12, (CONTENT_W - subW) / 2),
      y: topY - 40,
      size: subSize,
      font: this.regular,
      color: WHITE,
    });
    this.y = topY - bannerH - 14;
  }

  drawSectionHeading(heading: string) {
    this.ensureSpace(26);
    this.y -= 6;
    const clean = sanitizeWinAnsi(heading);
    this.page.drawText(clean, {
      x: MARGIN_X,
      y: this.y - 11,
      size: 10.5,
      font: this.bold,
      color: NAVY,
    });
    this.page.drawLine({
      start: { x: MARGIN_X, y: this.y - 16 },
      end: { x: MARGIN_X + CONTENT_W, y: this.y - 16 },
      thickness: 0.9,
      color: BORDER,
    });
    this.y -= 23;
  }

  drawParagraph(value: string, options: { bold?: boolean; size?: number; color?: ReturnType<typeof rgb>; after?: number } = {}) {
    const fontSize = options.size ?? 9.2;
    const font = options.bold ? this.bold : this.regular;
    const lineH = fontSize + 3.6;
    const lines = wrapLines(value, font, fontSize, CONTENT_W);

    for (const line of lines) {
      this.ensureSpace(lineH);
      if (line) {
        this.page.drawText(line, {
          x: MARGIN_X,
          y: this.y - fontSize,
          size: fontSize,
          font,
          color: options.color ?? INK,
        });
      }
      this.y -= lineH;
    }
    this.y -= options.after ?? 4;
  }

  drawLabeledParagraph(label: string, value: string, after = 5) {
    this.drawParagraph(`${label}: ${sanitizeWinAnsi(value) || "Not supplied"}`, { size: 9.2, after });
  }

  drawTable(rows: Array<{ cells: string[]; header?: boolean; highlight?: boolean }>, colWidths: number[]) {
    const fontSize = 8.8;
    const lineH = 12;
    const padX = 7;
    const padY = 5.5;

    for (const row of rows) {
      const font = row.header || row.highlight ? this.bold : this.regular;
      const wrappedCols = row.cells.map((cellText, idx) =>
        wrapLines(cellText, font, fontSize, Math.max(24, colWidths[idx] - padX * 2)),
      );
      const maxLines = Math.max(1, ...wrappedCols.map((lines) => lines.length));
      const rowH = maxLines * lineH + padY * 2;
      this.ensureSpace(rowH);

      const topY = this.y;
      let cursorX = MARGIN_X;
      for (let idx = 0; idx < row.cells.length; idx++) {
        const w = colWidths[idx];
        this.page.drawRectangle({
          x: cursorX,
          y: topY - rowH,
          width: w,
          height: rowH,
          color: row.header ? NAVY : row.highlight ? TINT : WHITE,
          borderColor: BORDER,
          borderWidth: 0.7,
        });
        const lines = wrappedCols[idx];
        let textY = topY - padY - fontSize;
        for (const line of lines) {
          if (line) {
            this.page.drawText(line, {
              x: cursorX + padX,
              y: textY,
              size: fontSize,
              font,
              color: row.header ? WHITE : INK,
            });
          }
          textY -= lineH;
        }
        cursorX += w;
      }
      this.y = topY - rowH;
    }
    this.y -= 8;
  }

  stampFooters(footerPrefix: string) {
    const total = this.pages.length;
    for (let i = 0; i < total; i++) {
      const p = this.pages[i];
      const footer = sanitizeWinAnsi(`${footerPrefix} | Page ${i + 1} of ${total}`);
      p.drawLine({
        start: { x: MARGIN_X, y: MARGIN_BOTTOM - 12 },
        end: { x: MARGIN_X + CONTENT_W, y: MARGIN_BOTTOM - 12 },
        thickness: 0.5,
        color: BORDER,
      });
      p.drawText(footer, {
        x: MARGIN_X,
        y: MARGIN_BOTTOM - 23,
        size: 7.8,
        font: this.regular,
        color: MUTED,
      });
    }
  }
}

export function buildPdfFilename(mode: "jd_based" | "student_based" | "mock_text", registrationNo?: string): string {
  const prefix =
    mode === "student_based"
      ? "Student_Based_Video_Mock_Interview_Report"
      : mode === "mock_text"
        ? "JD_Based_Text_Mock_Interview_Report"
        : "JD_Based_Video_Mock_Interview_Report";
  const cleanReg = (registrationNo ?? "").trim().replace(/[^A-Za-z0-9_-]+/g, "_");
  return `${prefix}_${cleanReg || "Student"}.pdf`;
}

async function buildInstitutionalPdf({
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
  appendixSections,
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
  appendixSections: Array<{ heading: string; paragraphs: Array<{ text: string; bold?: boolean }> }>;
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

  const doc = await PDFDocument.create();
  doc.setTitle(sanitizeWinAnsi(`${title} - ${regNo}`));
  doc.setSubject("Official Read-Only Student Placement Assessment Report");
  doc.setAuthor("ATS-LAB | Alliance University Placement Readiness");
  doc.setCreator("ATS-LAB Institutional Report Generator");
  doc.setProducer("ATS-LAB Read-Only PDF (pdf-lib)");
  doc.setCreationDate(createdAt);
  doc.setModificationDate(new Date());

  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const pdf = new PdfWriter(doc, regular, bold);

  pdf.drawBanner(title, "ROLEREADY INTERVIEW STUDIO | OFFICIAL STUDENT PLACEMENT READINESS REPORT");

  pdf.drawSectionHeading("1  STUDENT & INTERVIEW INFORMATION");
  pdf.drawTable(
    [
      { cells: [`Student Name: ${studentName}`, `Reg. No: ${regNo}`] },
      { cells: [`Department / Semester: ${deptSem}`, `Interview Date: ${dateStr}`] },
      { cells: [`Company / Job Role: ${targetRole}`, `Duration / Mode: ${durationMinutes} min / ${modeLabel}`] },
      { cells: [`Required JD Skills: ${requiredSkillsText}`, `Student Email: ${studentEmail}`] },
    ],
    [CONTENT_W * 0.52, CONTENT_W * 0.48],
  );

  pdf.drawSectionHeading("2  PERFORMANCE EVALUATION");
  pdf.drawTable(
    [
      { cells: ["Evaluation Parameter", "Maximum", "Awarded"], header: true },
      ...EVALUATION_AXES.map((axis) => ({
        cells: [
          axis.label,
          String(axis.max),
          evaluation.overallScore === null ? "N/M" : `${evaluation.axisScores[axis.key]} / ${axis.max}`,
        ],
      })),
      {
        cells: [
          "OVERALL SCORE",
          "100",
          evaluation.overallScore === null ? "Not Measured" : `${evaluation.overallScore} / 100`,
        ],
        highlight: true,
      },
    ],
    [CONTENT_W * 0.68, CONTENT_W * 0.14, CONTENT_W * 0.18],
  );

  pdf.drawParagraph(
    `Status: ${evaluation.qualificationStatus.replaceAll("_", " ").toUpperCase()}   |   Interview Recommendation: ${evaluation.recommendation}`,
    { bold: true, size: 9.8, color: NAVY, after: 8 },
  );

  pdf.drawSectionHeading("3  INTERVIEW FEEDBACK");
  pdf.drawLabeledParagraph("Key Strengths", (strengths ?? []).join(" | ") || "See detailed review.");
  pdf.drawLabeledParagraph("Areas for Improvement", (improvements ?? []).join(" | ") || "See detailed review.");
  pdf.drawLabeledParagraph("JD Skill Gaps Identified", jdGapsText);
  pdf.drawLabeledParagraph(
    "Specific Improvement Recommendations",
    (recommendations ?? []).join(" | ") || "Practice structured STAR answers.",
  );
  pdf.drawLabeledParagraph(
    "Suggested Learning Resources / Practice",
    resourcesText || "Review core concepts in ATS-LAB Market.",
    8,
  );

  const check = (active: boolean, label: string) => `${active ? "[X]" : "[ ]"} ${label}`;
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

  pdf.drawSectionHeading("4  FINAL INTERVIEW READINESS & PLACEMENT RECOMMENDATION");
  pdf.drawParagraph(`Readiness Level: ${readinessLine}`, { bold: true, size: 9, after: 4 });
  pdf.drawParagraph(`Recommendation: ${placementRecLine}`, { bold: true, size: 9, after: 4 });
  pdf.drawParagraph(`Interview Decision: ${interviewDecisionLine}`, { bold: true, size: 9, after: 4 });
  pdf.drawParagraph(
    "Score guide: <50 Further Training | 50-69 Additional Mock Interviews | 70-84 Recommended | 85-100 Strongly Recommended",
    { size: 8.6, color: SLATE, after: 6 },
  );
  pdf.drawLabeledParagraph("Evaluator Remarks", remarks, 6);
  pdf.drawParagraph(`Evaluator Name: ${evaluatorName}    Signature: ____________________    Date: ${evalDate}`, {
    bold: true,
    size: 9,
    after: 6,
  });
  pdf.drawParagraph(
    "Note: JD skill alignment and specific improvement recommendations are mandatory. Placement recommendation also requires satisfactory JD alignment; score bands guide institutional assessment, not hiring decisions.",
    { size: 8.4, color: MUTED, after: 8 },
  );

  for (const item of limitations ?? []) {
    pdf.drawParagraph(`Limitation: ${item}`, { size: 8.6, color: MUTED, after: 3 });
  }

  for (const section of appendixSections) {
    pdf.drawSectionHeading(section.heading);
    for (const entry of section.paragraphs) {
      pdf.drawParagraph(entry.text, { bold: entry.bold, size: 8.9, after: entry.bold ? 2 : 5 });
    }
  }

  pdf.stampFooters(`ATS-LAB Official Read-Only Evaluation Report | ${regNo} | Issued ${dateStr}`);
  const bytes = await doc.save({ useObjectStreams: false });
  return Buffer.from(bytes);
}

export async function buildVideoReportPdf({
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
  const appendixSections: Array<{ heading: string; paragraphs: Array<{ text: string; bold?: boolean }> }> = [];

  if (report.questionReviews?.length) {
    appendixSections.push({
      heading: "QUESTION-BY-QUESTION BREAKDOWN",
      paragraphs: report.questionReviews.flatMap((q, i) => [
        { text: `Q${i + 1}. ${q.question} - ${q.score ?? "N/M"}/100`, bold: true },
        { text: `Feedback: ${q.feedback}` },
        { text: `Improve: ${q.improvement}` },
      ]),
    });
  }
  if (fullTranscript) {
    appendixSections.push({
      heading: "INTERVIEW TRANSCRIPT",
      paragraphs: [{ text: fullTranscript.slice(0, 12_000) }],
    });
  }

  return buildInstitutionalPdf({
    title: evaluation.mode === "jd_based" ? "JD-BASED VIDEO MOCK INTERVIEW REPORT" : "STUDENT-BASED VIDEO MOCK INTERVIEW REPORT",
    studentName,
    studentEmail,
    targetRole,
    durationMinutes: Math.max(1, Math.round(metrics.durationSeconds / 60)),
    modeLabel: evaluation.mode === "jd_based" ? "JD-Based Video Interview" : "Student-Based Video Interview",
    createdAt,
    evaluation,
    verdictSummary: `${report.verdict} - ${report.summary}`,
    strengths: report.strengths,
    improvements: report.flaws,
    recommendations: report.actions,
    resourcesText: report.resources.map((item) => `${item.label} (${item.url})`).join(" | "),
    limitations: report.limitations,
    appendixSections,
  });
}

export async function buildMockReportPdf({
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

  return buildInstitutionalPdf({
    title: "JD-BASED TEXT MOCK INTERVIEW REPORT",
    studentName,
    studentEmail,
    targetRole,
    durationMinutes: Math.max(1, Math.round(totalSeconds / 60)),
    modeLabel: "Structured Text Mock Interview",
    createdAt,
    evaluation,
    verdictSummary: `${report.verdict} - ${report.summary}`,
    strengths: report.strengths ?? [],
    improvements: report.priorities ?? [],
    recommendations: report.priorities ?? [],
    resourcesText: (report.resources ?? []).map((item) => `${item.label} (${item.url})`).join(" | "),
    limitations: [
      "Text mock evaluation measures written prompt relevance, STAR structure, numeric evidence, and concision; vocal delivery is N/M (0/10 on Video Presentation & Quality).",
    ],
    appendixSections: [
      {
        heading: "QUESTION-BY-QUESTION ANSWER EVIDENCE",
        paragraphs: questions.flatMap((q, i) => {
          const ans = answers.find((a) => a.questionId === q.id);
          return [
            { text: `Q${i + 1} (${q.category}) - ${q.prompt} | ${ans?.score ?? 0}/100`, bold: true },
            { text: `Response: ${(ans?.answer || "No answer supplied.").slice(0, 800)}` },
            { text: `Feedback: ${(ans?.feedback ?? []).join(" | ") || "See score summary."}` },
          ];
        }),
      },
    ],
  });
}
