"use client";

import { useRef, type ReactNode } from "react";
import { ArrowRight, Download, RotateCcw, Sparkles } from "lucide-react";
import { Shell } from "./Shell";
import { EVALUATION_AXES } from "@/lib/interview-evaluation";
import { formatClock, readinessBand, scoreTone } from "@/lib/readiness";
import type { VideoMetrics, VideoReport } from "@/lib/types";

const FILLER = /\b(um+|uh+|er|like|basically|actually|you know|i mean|sort of|kind of)\b/gi;

function highlightFillers(text: string): ReactNode[] {
  return text.split(FILLER).map((part, index) => (index % 2 === 1 ? <mark key={index}>{part}</mark> : part));
}

function Metric({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="metric">
      <span className="micro" style={{ margin: 0 }}>
        {label}
      </span>
      <b>{value}</b>
      {note && <small>{note}</small>}
    </div>
  );
}

function seekSeconds(time: string) {
  const [m, s] = time.split(":").map((part) => Number(part));
  return Number.isFinite(m) && Number.isFinite(s) ? m * 60 + s : null;
}

export function ReportView({
  reportId,
  emailDelivery,
  role,
  report,
  metrics,
  transcript,
  videoUrl,
  createdAt,
  onRetake,
  onBack,
}: {
  reportId?: string;
  emailDelivery?: { status: string; recipientSummary: string } | null;
  role: string;
  report: VideoReport;
  metrics: VideoMetrics;
  transcript: string;
  videoUrl: string;
  createdAt?: string;
  onRetake: () => void;
  onBack: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const band = readinessBand(report.readiness);
  const fullTranscript = report.fullTranscript?.trim() || transcript;

  function seek(time: string) {
    const target = seekSeconds(time);
    if (target === null || !videoRef.current) return;
    videoRef.current.currentTime = target;
    void videoRef.current.play().catch(() => undefined);
    videoRef.current.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  function exportReport() {
    const lines = [
      `ATS·LAB MOCK INTERVIEW REPORT — ${role}`,
      `Reviewer: ${report.provider === "gemini" ? "Gemini AI full-video review" : "Local signal analysis"}`,
      `Readiness: ${report.readiness ?? "Not measured"} / 100 — ${band.label}`,
      "",
      report.summary,
      "",
      "DIMENSIONS",
      ...report.dimensions.flatMap((item) => [`${item.name}: ${item.score ?? "Not scored"}`, `  ${item.finding}`, `  Evidence: ${item.evidence}`]),
      "",
      "QUESTION BY QUESTION",
      ...(report.questionReviews ?? []).flatMap((item, i) => [`Q${i + 1}. ${item.question} — ${item.score ?? "n/a"}`, `  ${item.feedback}`, `  Improve: ${item.improvement}`]),
      "",
      "STRENGTHS",
      ...report.strengths.map((item) => `- ${item}`),
      "",
      "TO FIX",
      ...report.flaws.map((item) => `- ${item}`),
      "",
      "NEXT ACTIONS",
      ...report.actions.map((item) => `- ${item}`),
      "",
      "TRANSCRIPT",
      fullTranscript || "(none)",
      "",
      "MEASURED SIGNALS",
      JSON.stringify(metrics, null, 2),
      "",
      "LIMITATIONS",
      ...report.limitations.map((item) => `- ${item}`),
    ];
    const url = URL.createObjectURL(new Blob([lines.join("\n")], { type: "text/plain" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "ats-lab-mock-interview-report.txt";
    anchor.click();
    URL.revokeObjectURL(url);
  }

  return (
    <Shell tone="ok" railText="Interview report · Verdict" right={
      <>
        {reportId && (
          <a href={`/api/video/${reportId}/docx`} className="btn btn-small hide-sm">
            <Download size={13} /> DOCX Report
          </a>
        )}
        <button type="button" className="btn btn-small hide-sm" onClick={exportReport}>
          <Download size={13} /> Export TXT
        </button>
        <button type="button" className="btn btn-orange btn-small" onClick={onRetake}>
          <RotateCcw size={13} /> Retake
        </button>
      </>
    }>
      <div className="report">
        <div className="report-hero">
          <div>
            <span className="eyebrow">
              § Interview report — {role}
              {createdAt ? ` · ${new Date(createdAt).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}` : ""}
            </span>
            <h1 className="page-title" style={{ marginTop: 16 }}>
              {band.headline[0]} <em>{band.headline[1]}</em>
            </h1>
            <div style={{ marginTop: 20, display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
              <span className={`verdict-banner ${band.key}`}>{band.label}</span>
              {report.evaluation && (
                <>
                  <span className={`chip ${report.evaluation.qualificationStatus === "qualified" ? "ok" : "rec"}`}>
                    {report.evaluation.qualificationStatus.replaceAll("_", " ").toUpperCase()}
                  </span>
                  <span className="chip">{report.evaluation.recommendation}</span>
                </>
              )}
              <span className="chip">
                {report.provider === "gemini" ? (
                  <>
                    <Sparkles size={12} /> Gemini full-video review
                  </>
                ) : (
                  "Local signal analysis"
                )}
              </span>
            </div>
            {emailDelivery && (
              <p className={`notice ${emailDelivery.status === "sent" ? "ok" : "warn"}`} style={{ marginTop: 14 }}>
                {emailDelivery.status === "sent"
                  ? `DOCX placement report emailed to ${emailDelivery.recipientSummary}.`
                  : `Report saved in database; email delivery status: ${emailDelivery.status} (${emailDelivery.recipientSummary}).`}
              </p>
            )}
            <p className="page-copy">{report.summary}</p>
            <p style={{ margin: "10px 0 0", fontWeight: 650, fontSize: 15 }}>{report.verdict}</p>
          </div>
          <div style={{ textAlign: "right" }}>
            <span className="micro" style={{ margin: 0 }}>
              Interview readiness
            </span>
            <div className={`score-big score-${scoreTone(report.readiness)}`} style={{ marginTop: 10 }}>
              {report.readiness ?? "—"}
            </div>
            <span className="micro">out of 100</span>
          </div>
        </div>

        <div className="report-grid">
          <div>
            <span className="sec-label">01 · Your recording</span>
            {videoUrl ? (
              <div className="playback">
                <video ref={videoRef} src={videoUrl} controls playsInline />
              </div>
            ) : (
              <p className="notice warn" style={{ margin: 0 }}>
                The recording itself is never stored — only the measurements, transcript and report are saved.
              </p>
            )}
            <div className="metric-grid">
              <Metric label="Duration" value={formatClock(metrics.durationSeconds)} note="mm:ss" />
              <Metric label="Words spoken" value={metrics.transcriptWords !== null ? String(metrics.transcriptWords) : "—"} note="from transcript" />
              <Metric label="Speaking pace" value={metrics.wordsPerMinute !== null ? `${metrics.wordsPerMinute}` : "—"} note="words / min · ideal 110–170" />
              <Metric label="Filler words" value={metrics.fillerPerHundredWords !== null ? `${metrics.fillerPerHundredWords}` : "—"} note="per 100 words" />
              <Metric label="Voice level" value={metrics.averageDbfs !== null ? `${metrics.averageDbfs}` : "—"} note="average dBFS" />
              <Metric label="Long pauses" value={metrics.pauseCount !== null ? String(metrics.pauseCount) : "—"} note={metrics.longestPauseSeconds !== null ? `longest ${metrics.longestPauseSeconds.toFixed(1)}s` : undefined} />
            </div>
          </div>

          <div>
            {report.evaluation && (
              <div style={{ marginBottom: 30 }}>
                <span className="sec-label">02 · Placement Evaluation Parameters (100-pt rubric)</span>
                <div style={{ border: "1px solid var(--line-dark)", background: "var(--paper)" }}>
                  {EVALUATION_AXES.map((axis) => {
                    const awarded = report.evaluation!.axisScores[axis.key];
                    return (
                      <div key={axis.key} style={{ display: "grid", gridTemplateColumns: "1fr auto", gap: 12, padding: "10px 14px", borderBottom: "1px solid var(--line)", fontSize: 13 }}>
                        <span>{axis.label}</span>
                        <strong>{report.evaluation!.overallScore === null ? `N/M / ${axis.max}` : `${awarded} / ${axis.max}`}</strong>
                      </div>
                    );
                  })}
                  <div style={{ display: "grid", gridTemplateColumns: "1fr auto", gap: 12, padding: "12px 14px", background: "var(--soft)", fontSize: 14, fontWeight: 700 }}>
                    <span>Overall Score · {report.evaluation.readinessLevel} ({report.evaluation.recommendation})</span>
                    <span>{report.evaluation.overallScore ?? "N/M"} / 100</span>
                  </div>
                </div>
                <div style={{ border: "1px solid var(--line)", borderTop: 0, padding: "12px 14px", fontSize: 13, lineHeight: 1.55, background: "var(--paper)" }}>
                  <div><strong>Required JD Skills:</strong> {report.evaluation.requiredSkills?.length ? report.evaluation.requiredSkills.join(", ") : role}</div>
                  <div style={{ marginTop: 6 }}><strong>JD Skill Gaps Identified:</strong> {report.evaluation.jdSkillGaps?.length ? report.evaluation.jdSkillGaps.join(", ") : "None detected lexically"}</div>
                  {report.evaluation.evaluatorRemarks && (
                    <div style={{ marginTop: 6 }}><strong>Faculty Evaluator Remarks{report.evaluation.evaluatorName ? ` (${report.evaluation.evaluatorName})` : ""}:</strong> {report.evaluation.evaluatorRemarks}</div>
                  )}
                </div>
              </div>
            )}

            <span className="sec-label">02 · How you scored</span>
            <div style={{ borderTop: "1px solid var(--line-dark)" }}>
              {report.dimensions.length === 0 && <p className="notice warn">No dimension could be scored from this recording.</p>}
              {report.dimensions.map((item) => (
                <div key={item.name} className="dim-row">
                  <div className="dim-head">
                    <b>{item.name}</b>
                    <span className={`dim-score score-${scoreTone(item.score)}`}>{item.score ?? "n/a"}</span>
                  </div>
                  <div className={`meter ${scoreTone(item.score)}`}>
                    <span style={{ width: `${item.score ?? 0}%` }} />
                  </div>
                  <p style={{ margin: "10px 0 0", fontSize: 14, lineHeight: 1.55 }}>{item.finding}</p>
                  {item.evidence && <p style={{ margin: "6px 0 0", fontSize: 12.5, lineHeight: 1.5, color: "var(--muted)" }}>Evidence: {item.evidence}</p>}
                </div>
              ))}
            </div>

            {(report.questionReviews?.length ?? 0) > 0 && (
              <div style={{ marginTop: 34 }}>
                <span className="sec-label">03 · Question by question</span>
                {report.questionReviews!.map((item, i) => (
                  <div key={i} className="qa-card">
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <span className="micro orange" style={{ margin: 0 }}>
                        Question {String(i + 1).padStart(2, "0")}
                      </span>
                      <span className={`dim-score score-${scoreTone(item.score)}`}>{item.score ?? "n/a"}</span>
                    </div>
                    <h4>{item.question}</h4>
                    <p style={{ margin: 0, fontSize: 14, lineHeight: 1.6 }}>{item.feedback}</p>
                    <p className="notice" style={{ margin: "12px 0 0", fontSize: 13 }}>
                      <b>Make it stronger:</b> {item.improvement}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="cols-3">
          <div className="col-box" style={{ ["--c" as string]: "var(--green)" }}>
            <span className="sec-label green" style={{ margin: 0 }}>
              What worked
            </span>
            <ul>
              {report.strengths.map((item, i) => (
                <li key={i}>{item}</li>
              ))}
            </ul>
          </div>
          <div className="col-box" style={{ ["--c" as string]: "var(--red)" }}>
            <span className="sec-label red" style={{ margin: 0 }}>
              What to fix
            </span>
            <ul>
              {report.flaws.map((item, i) => (
                <li key={i}>{item}</li>
              ))}
            </ul>
          </div>
          <div className="col-box" style={{ ["--c" as string]: "var(--orange)" }}>
            <span className="sec-label orange" style={{ margin: 0 }}>
              Do this next
            </span>
            <ul>
              {report.actions.map((item, i) => (
                <li key={i}>{item}</li>
              ))}
            </ul>
          </div>
        </div>

        <div className="report-grid" style={{ paddingTop: 40 }}>
          <div>
            {(report.timestamps?.length ?? 0) > 0 && (
              <>
                <span className="sec-label">04 · Moments to review</span>
                <div style={{ borderTop: "1px solid var(--line-dark)" }}>
                  {report.timestamps!.map((item, i) => (
                    <button key={i} type="button" className="ts-row" onClick={() => seek(item.time)} disabled={!videoUrl} style={{ opacity: 1, cursor: videoUrl ? "pointer" : "default" }}>
                      <span className="mono orange" style={{ fontSize: 12 }}>
                        {item.time}
                      </span>
                      <span>{item.observation}</span>
                    </button>
                  ))}
                </div>
              </>
            )}
            {report.resources.length > 0 && (
              <div style={{ marginTop: 30 }}>
                <span className="sec-label">Practice resources</span>
                <div className="link-list" style={{ borderTop: "1px solid var(--line-dark)" }}>
                  {report.resources.slice(0, 6).map((link) => (
                    <a key={link.url} href={link.url} target="_blank" rel="noreferrer">
                      <span>{link.label}</span>
                      <ArrowRight size={14} />
                    </a>
                  ))}
                </div>
              </div>
            )}
          </div>
          <div>
            <span className="sec-label">05 · Everything you said</span>
            {fullTranscript ? (
              <>
                <div className="transcript-full">{highlightFillers(fullTranscript)}</div>
                <p className="micro" style={{ marginTop: 8, textTransform: "none", letterSpacing: ".02em", fontSize: 11.5 }}>
                  Highlighted words are fillers (um, uh, like, basically…) that weaken an answer.
                </p>
              </>
            ) : (
              <p className="notice warn" style={{ margin: 0 }}>
                No transcript was captured. Use Chrome or Edge for live transcription, or add a Gemini key so the AI transcribes the audio directly.
              </p>
            )}
            <div style={{ marginTop: 26 }}>
              <span className="sec-label">Honest limits</span>
              {report.limitations.map((item, i) => (
                <p key={i} className="micro" style={{ textTransform: "none", letterSpacing: ".01em", fontSize: 12, lineHeight: 1.55, margin: "0 0 6px" }}>
                  · {item}
                </p>
              ))}
            </div>
          </div>
        </div>

        <div style={{ marginTop: 44, display: "flex", gap: 12, flexWrap: "wrap", paddingTop: 24, borderTop: "1px solid var(--line-dark)" }}>
          <button type="button" className="btn btn-orange" onClick={onRetake}>
            <RotateCcw size={14} /> Retake the interview
          </button>
          <button type="button" className="btn" onClick={exportReport}>
            <Download size={14} /> Export report
          </button>
          <button type="button" className="btn btn-quiet" onClick={onBack}>
            Back to lobby
          </button>
        </div>
      </div>
    </Shell>
  );
}
