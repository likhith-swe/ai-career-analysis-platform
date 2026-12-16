"use client";

import { useRef } from "react";
import { ArrowRight, Camera, Check, CircleAlert, FileText, Loader2, Mic, Sparkles, TriangleAlert, Upload, Video } from "lucide-react";
import { Shell } from "./Shell";
import { SelfView } from "./SelfView";
import { JOB_POST_PRESETS } from "@/lib/job-presets";
import { INTERVIEWERS } from "@/lib/interviewers";
import { readinessBand, scoreTone } from "@/lib/readiness";
import type { HistoryItem, InterviewMode, InterviewerId } from "@/lib/types";

export type Setup = {
  mode: InterviewMode;
  presetId: string;
  role: string;
  jobDescription: string;
  registrationNo: string;
  department: string;
  semester: string;
  githubUrl: string;
  linkedinUrl: string;
  resumeFile: File | null;
};

export function Lobby({
  stream,
  camError,
  camRequesting,
  micLevel,
  dbfs,
  onRequestCamera,
  setup,
  onSetup,
  interviewerId,
  onInterviewer,
  history,
  aiConfigured,
  speechSupported,
  preparing,
  error,
  onJoin,
  onOpenHistory,
}: {
  stream: MediaStream | null;
  camError: string;
  camRequesting: boolean;
  micLevel: number;
  dbfs: number | null;
  onRequestCamera: () => void;
  setup: Setup;
  onSetup: (patch: Partial<Setup>) => void;
  interviewerId: InterviewerId;
  onInterviewer: (id: InterviewerId) => void;
  history: HistoryItem[];
  aiConfigured: boolean;
  speechSupported: boolean;
  preparing: boolean;
  error: string;
  onJoin: () => void;
  onOpenHistory: (item: HistoryItem) => void;
}) {
  const resumeInput = useRef<HTMLInputElement>(null);
  const cameraOk = Boolean(stream);
  const micOk = Boolean(stream?.getAudioTracks().length);

  return (
    <Shell tone={cameraOk ? "ok" : "idle"} railText="Pre-join lobby · Mock interview room" right={<span className="chip hide-sm">{aiConfigured ? <><Sparkles size={12} /> AI connected</> : "Local mode"}</span>}>
      <div className="lobby">
        {/* ───── left: camera check ───── */}
        <section>
          <span className="eyebrow">§ Ready to join? — Check your setup</span>
          <h1 className="page-title">
            Face the <em>interviewer</em>
          </h1>
          <p className="page-copy">
            Join a live video room with an AI interviewer. They ask you questions out loud, you answer on camera like a real interview, and every word you say is analysed to tell you if you are prepared.
          </p>

          <div className="preview-tile">
            {stream ? (
              <>
                <SelfView stream={stream} />
                <span className="pip-label" style={{ position: "absolute", left: 12, bottom: 12, background: "#fff", border: "1px solid var(--ink)", padding: "3px 9px", fontSize: 12, fontWeight: 650, display: "flex", gap: 6, alignItems: "center" }}>
                  <Mic size={12} /> You · preview
                </span>
              </>
            ) : (
              <div className="preview-empty">
                <div>
                  <div className="avatar-ring">
                    <Camera size={32} color="#6f6e66" />
                  </div>
                  <p style={{ margin: "0 0 6px", fontWeight: 700, fontSize: 18 }}>{camRequesting ? "Waiting for permission…" : "Camera is off"}</p>
                  <p style={{ margin: "0 auto 16px", color: "var(--muted)", fontSize: 14, maxWidth: 380, lineHeight: 1.5 }}>
                    {camError ? camError : "Allow camera and microphone so the interviewer can see and hear you."}
                  </p>
                  <button type="button" className="btn btn-dark btn-small" onClick={onRequestCamera} disabled={camRequesting}>
                    {camRequesting ? <Loader2 size={13} className="animate-spin" /> : <Video size={13} />} {camError ? "Try again" : "Turn on camera"}
                  </button>
                </div>
              </div>
            )}
          </div>
          <div className="check-grid">
            <div className="check-cell">
              <span className="micro" style={{ margin: 0 }}>Camera</span>
              <b>{cameraOk ? <Check size={14} color="#19764e" /> : <CircleAlert size={14} color="#b23a3a" />} {cameraOk ? "Working" : "Off"}</b>
            </div>
            <div className="check-cell">
              <span className="micro" style={{ margin: 0 }}>Microphone {dbfs !== null ? `· ${dbfs} dB` : ""}</span>
              <b>{micOk ? <Check size={14} color="#19764e" /> : <CircleAlert size={14} color="#b23a3a" />} {micOk ? "Speak to test" : "Off"}</b>
              <div className="mic-bar"><span style={{ width: `${micLevel}%` }} /></div>
            </div>
            <div className="check-cell">
              <span className="micro" style={{ margin: 0 }}>Live captions</span>
              <b>{speechSupported ? <Check size={14} color="#19764e" /> : <TriangleAlert size={14} color="#9a721b" />} {speechSupported ? "Supported" : "Use Chrome"}</b>
            </div>
            <div className="check-cell">
              <span className="micro" style={{ margin: 0 }}>Interviewer voice</span>
              <b><Check size={14} color="#19764e" /> {aiConfigured ? "AI voice" : "Browser voice"}</b>
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 0, marginTop: 28, borderTop: "1px solid var(--line-dark)" }}>
            {[
              ["01", "They ask aloud", "A friendly interviewer asks 5 questions about you and the role."],
              ["02", "You answer on camera", "Speak naturally. Press next when you finish each answer."],
              ["03", "Get your verdict", "Every word is analysed: are you ready, and what to fix."],
            ].map(([n, title, copy]) => (
              <div key={n} style={{ padding: "16px 16px 0 0" }}>
                <span className="micro orange">{n}</span>
                <p style={{ margin: "2px 0 4px", fontWeight: 700, fontSize: 15 }}>{title}</p>
                <p style={{ margin: 0, fontSize: 13, lineHeight: 1.5, color: "var(--muted)" }}>{copy}</p>
              </div>
            ))}
          </div>
        </section>

        {/* ───── right: interview setup ───── */}
        <section>
          <div className="form-card">
            <div className="field">
              <label className="field-label">
                <span>01 · Your interviewer</span>
              </label>
              <div className="interviewer-pick">
                {Object.values(INTERVIEWERS).map((person) => (
                  <button key={person.id} type="button" className={`iv-card ${interviewerId === person.id ? "active" : ""}`} onClick={() => onInterviewer(person.id)} aria-pressed={interviewerId === person.id} disabled={preparing}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={person.photo} alt="" />
                    <span>
                      <b>{person.name}</b>
                      <span>{person.title}</span>
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <div className="field">
              <label className="field-label">
                <span>02 · Assessment mode &amp; target role</span>
                <span>RoleReady Studio</span>
              </label>
              <div className="tab-row" style={{ marginBottom: 12 }}>
                <button
                  type="button"
                  className={`tab ${setup.mode === "jd_based" ? "active" : ""}`}
                  disabled={preparing}
                  onClick={() => onSetup({ mode: "jd_based" })}
                >
                  JD Precision Interview
                </button>
                <button
                  type="button"
                  className={`tab ${setup.mode === "student_based" ? "active" : ""}`}
                  disabled={preparing}
                  onClick={() => onSetup({ mode: "student_based" })}
                >
                  Student Profile Interview
                </button>
              </div>
              <select
                id="job-preset"
                className="select"
                value={setup.presetId}
                disabled={preparing}
                onChange={(event) => {
                  const selected = JOB_POST_PRESETS.find((job) => job.id === event.target.value);
                  if (selected) {
                    onSetup({ presetId: selected.id, role: `${selected.title} — ${selected.org}`, jobDescription: `${selected.blurb} Required skills: ${selected.required.join(", ")}.` });
                  } else {
                    onSetup({ presetId: "" });
                  }
                }}
              >
                <option value="">Custom role (type below)</option>
                {JOB_POST_PRESETS.map((job) => (
                  <option key={job.id} value={job.id}>
                    {job.title} — {job.org} ({job.type})
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <input className="input" aria-label="Target role" value={setup.role} onChange={(event) => onSetup({ role: event.target.value, presetId: "" })} placeholder="e.g. Junior ML Engineer — Swiggy" disabled={preparing} />
            </div>
            <div className="field">
              <label className="field-label" htmlFor="jd">
                <span>Job description</span>
                <span>Optional</span>
              </label>
              <textarea id="jd" className="textarea" style={{ minHeight: 70 }} value={setup.jobDescription} onChange={(event) => onSetup({ jobDescription: event.target.value })} placeholder="Paste key requirements, or pick a role above." disabled={preparing} />
            </div>

            <div className="field">
              <label className="field-label">
                <span>03 · Make it personal</span>
                <span>Optional</span>
              </label>
              <input ref={resumeInput} type="file" accept=".pdf,.docx,.txt,.md" hidden onChange={(event) => onSetup({ resumeFile: event.target.files?.[0] ?? null })} />
              <button type="button" className={`file-btn ${setup.resumeFile ? "has" : ""}`} onClick={() => resumeInput.current?.click()} disabled={preparing}>
                <span style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
                  {setup.resumeFile ? <FileText size={15} /> : <Upload size={15} />}
                  <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{setup.resumeFile ? setup.resumeFile.name : "Upload resume (PDF / DOCX / TXT)"}</span>
                </span>
                <span className="micro" style={{ margin: 0, flexShrink: 0 }}>{setup.resumeFile ? "Change" : "Tailors Q&A"}</span>
              </button>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginTop: 10 }}>
                <input className="input" style={{ fontSize: 14 }} aria-label="GitHub profile" value={setup.githubUrl} onChange={(event) => onSetup({ githubUrl: event.target.value })} placeholder="GitHub username / URL" disabled={preparing} />
                <input className="input" style={{ fontSize: 14 }} aria-label="LinkedIn profile" value={setup.linkedinUrl} onChange={(event) => onSetup({ linkedinUrl: event.target.value })} placeholder="LinkedIn URL" disabled={preparing} />
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 10, marginTop: 10 }}>
                <input className="input" style={{ fontSize: 14 }} aria-label="Registration Number" value={setup.registrationNo} onChange={(event) => onSetup({ registrationNo: event.target.value })} placeholder="Reg. No (optional)" disabled={preparing} />
                <input className="input" style={{ fontSize: 14 }} aria-label="Department" value={setup.department} onChange={(event) => onSetup({ department: event.target.value })} placeholder="Department (e.g. CSE)" disabled={preparing} />
                <input className="input" style={{ fontSize: 14 }} aria-label="Semester" value={setup.semester} onChange={(event) => onSetup({ semester: event.target.value })} placeholder="Semester (e.g. 5)" disabled={preparing} />
              </div>
            </div>

            {!aiConfigured && (
              <p className="notice warn" style={{ margin: "0 0 14px" }}>
                No Gemini key detected on the server. The interview still runs with built-in questions and a local-signal report; add <b>GEMINI_API_KEY</b> for full word-by-word AI analysis.
              </p>
            )}
            {error && (
              <p className="notice bad" style={{ margin: "0 0 14px" }} role="alert">
                {error}
              </p>
            )}

            <button type="button" className="btn btn-orange btn-block" onClick={onJoin} disabled={preparing || setup.role.trim().length < 2}>
              {preparing ? (
                <>
                  <Loader2 size={15} className="animate-spin" /> {INTERVIEWERS[interviewerId].name.split(" ")[0]} is preparing your questions…
                </>
              ) : (
                <>
                  Join interview <ArrowRight size={15} />
                </>
              )}
            </button>
            <p className="micro" style={{ margin: "10px 0 0", textAlign: "center" }}>
              5 questions · up to 10:00 · recorded in your browser
            </p>
          </div>

          {history.length > 0 && (
            <div style={{ marginTop: 28 }}>
              <span className="sec-label">Past sessions</span>
              <div style={{ borderTop: "1px solid var(--line-dark)" }}>
                {history.slice(0, 5).map((item) => {
                  const score = item.report.readiness;
                  return (
                    <button key={item.id} type="button" className="history-row" onClick={() => onOpenHistory(item)}>
                      <span className={`history-score score-${scoreTone(score)}`}>{score ?? "—"}</span>
                      <span style={{ minWidth: 0 }}>
                        <b style={{ display: "block", fontSize: 14, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{item.targetRole}</b>
                        <span className="micro" style={{ margin: 0 }}>
                          {new Date(item.createdAt).toLocaleDateString(undefined, { day: "numeric", month: "short" })} · {readinessBand(score).label}
                        </span>
                      </span>
                      <ArrowRight size={14} />
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      </div>
    </Shell>
  );
}
