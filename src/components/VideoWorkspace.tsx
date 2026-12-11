"use client";

import { ChangeEvent, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Briefcase, Camera, CheckCircle2, Code2, Download, ExternalLink, FileText, Loader2, Maximize2, ShieldCheck, Square, Upload, Video } from "lucide-react";
import { FullScreenVideoStudio } from "./FullScreenVideoStudio";
import { JOB_POST_PRESETS } from "@/lib/job-presets";
import { measureVideo } from "@/lib/browser-video";
import type { PreparedQuestion } from "@/app/api/video/prepare/route";
import type { VideoMetrics, VideoReport } from "@/lib/types";

const MAX_RECORD_SECONDS = 600;

type HistoryItem = { id: string; targetRole: string; question: string; fileName: string; metrics: VideoMetrics; report: VideoReport; transcript: string; createdAt: string };

export function VideoWorkspace() {
  const [file, setFile] = useState<File | null>(null);
  const [videoUrl, setVideoUrl] = useState("");
  const [targetRole, setTargetRole] = useState("General interview");
  const [question, setQuestion] = useState("");
  const [transcript, setTranscript] = useState("");
  const [metrics, setMetrics] = useState<VideoMetrics | null>(null);
  const [report, setReport] = useState<VideoReport | null>(null);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [aiConfigured, setAiConfigured] = useState(false);
  const [busy, setBusy] = useState(false);
  const [stage, setStage] = useState("");
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState("");
  const [recording, setRecording] = useState(false);
  const [studioOpen, setStudioOpen] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [githubUrl, setGithubUrl] = useState("");
  const [linkedinUrl, setLinkedinUrl] = useState("");
  const [linkedinFile, setLinkedinFile] = useState<File | null>(null);
  const [resumeFile, setResumeFile] = useState<File | null>(null);
  const [jobDescription, setJobDescription] = useState("");
  const [preparingProfiles, setPreparingProfiles] = useState(false);
  const [profilePrepared, setProfilePrepared] = useState(false);
  const [profileSummary, setProfileSummary] = useState("");
  const [preparedQuestions, setPreparedQuestions] = useState<PreparedQuestion[]>([]);
  const [prepareError, setPrepareError] = useState("");
  const previewRef = useRef<HTMLVideoElement>(null);
  const readingRef = useRef<HTMLElement>(null);
  const resumeInputRef = useRef<HTMLInputElement>(null);
  const linkedinInputRef = useRef<HTMLInputElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const roleParam = params.get("role");
    const questionParam = params.get("question");
    if (roleParam || questionParam) {
      queueMicrotask(() => {
        if (roleParam) setTargetRole(roleParam);
        if (questionParam) setQuestion(questionParam);
      });
    }
    fetch("/api/profile").then((response) => response.json()).then((data: { profile: { targetRole: string } }) => { if (!roleParam && data.profile.targetRole) setTargetRole(data.profile.targetRole); }).catch(() => undefined);
    fetch("/api/video").then((response) => response.json()).then((data: { history: HistoryItem[]; aiConfigured: boolean }) => { setHistory(data.history ?? []); setAiConfigured(data.aiConfigured); }).catch(() => undefined);
    return () => { streamRef.current?.getTracks().forEach((track) => track.stop()); };
  }, []);
  function stopRecording() { recorderRef.current?.stop(); recorderRef.current = null; setRecording(false); }
  useEffect(() => {
    if (!recording) return;
    const timer = window.setInterval(() => {
      setRecordSeconds((value) => {
        const next = value + 1;
        if (next >= MAX_RECORD_SECONDS) {
          window.setTimeout(() => stopRecording(), 0);
          return MAX_RECORD_SECONDS;
        }
        return next;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [recording]);
  useEffect(() => {
    if (recording && previewRef.current && streamRef.current) {
      previewRef.current.srcObject = streamRef.current;
      previewRef.current.muted = true;
      void previewRef.current.play().catch(() => undefined);
    }
  }, [recording]);
  useEffect(() => () => { if (videoUrl) URL.revokeObjectURL(videoUrl); }, [videoUrl]);

  function acceptFile(selected: File) {
    if (!selected.type.startsWith("video/")) { setError("Choose a video file, not an audio or image file."); return; }
    if (selected.size > 200 * 1024 * 1024) { setError("Video files must be 200 MB or smaller."); return; }
    setFile(selected); setVideoUrl(URL.createObjectURL(selected)); setMetrics(null); setReport(null); setError(""); setTranscript("");
  }
  function choose(event: ChangeEvent<HTMLInputElement>) { const selected = event.target.files?.[0]; if (selected) acceptFile(selected); }
  async function verifyProfiles(autoLaunchStudio = false) {
    setPrepareError("");
    if (targetRole.trim().length < 2) {
      setPrepareError("Target job role is mandatory before starting video assessment.");
      return;
    }
    const effectiveResume = resumeFile ?? linkedinFile;
    if (!effectiveResume) {
      setPrepareError("Uploading your resume (PDF, DOCX, or TXT) is mandatory before starting video assessment.");
      return;
    }
    if (!githubUrl.trim() || !linkedinUrl.trim()) {
      setPrepareError("Both LinkedIn profile URL and GitHub profile URL/username are mandatory before starting video.");
      return;
    }
    setPreparingProfiles(true);
    try {
      const form = new FormData();
      form.set("githubUrl", githubUrl.trim());
      form.set("linkedinUrl", linkedinUrl.trim());
      form.set("targetRole", targetRole.trim());
      if (jobDescription.trim()) form.set("jobDescription", jobDescription.trim());
      form.set("resumeFile", effectiveResume);
      if (linkedinFile && resumeFile) form.set("linkedinFile", linkedinFile);
      const response = await fetch("/api/video/prepare", { method: "POST", body: form });
      const data = (await response.json()) as {
        profileSummary?: string;
        questions?: PreparedQuestion[];
        error?: string;
      };
      if (!response.ok || !data.questions?.length) {
        throw new Error(data.error ?? "Could not inspect LinkedIn and GitHub profiles.");
      }
      setProfileSummary(data.profileSummary ?? "");
      setPreparedQuestions(data.questions);
      setQuestion(data.questions[0].question);
      setProfilePrepared(true);
      if (autoLaunchStudio) setStudioOpen(true);
    } catch (err) {
      setProfilePrepared(false);
      setPrepareError(err instanceof Error ? err.message : "Could not inspect LinkedIn and GitHub profiles.");
    } finally {
      setPreparingProfiles(false);
    }
  }

  function openStudio() {
    if (!profilePrepared) {
      setPrepareError("Complete the mandatory Resume, Job Role, LinkedIn & GitHub scan first before opening the video studio.");
      return;
    }
    setPrepareError("");
    setStudioOpen(true);
  }

  async function startRecording() {
    if (!profilePrepared) {
      setPrepareError("Complete the mandatory Resume, Job Role, LinkedIn & GitHub scan first before recording.");
      return;
    }
    setError("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 640 }, height: { ideal: 360 }, frameRate: { ideal: 15, max: 24 } }, audio: true });
      streamRef.current = stream;
      if (previewRef.current) { previewRef.current.srcObject = stream; previewRef.current.muted = true; await previewRef.current.play(); }
      const mimeType = ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"].find((type) => MediaRecorder.isTypeSupported(type)) ?? "";
      const recorder = new MediaRecorder(
        stream,
        mimeType
          ? { mimeType, videoBitsPerSecond: 120_000, audioBitsPerSecond: 32_000 }
          : { videoBitsPerSecond: 120_000, audioBitsPerSecond: 32_000 },
      );
      recorderRef.current = recorder; chunksRef.current = [];
      recorder.ondataavailable = (event) => { if (event.data.size) chunksRef.current.push(event.data); };
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || "video/webm" });
        acceptFile(new File([blob], `mock-answer-${new Date().toISOString().replace(/[:.]/g, "-")}.webm`, { type: blob.type }));
        stream.getTracks().forEach((track) => track.stop()); streamRef.current = null;
        if (previewRef.current) previewRef.current.srcObject = null;
      };
      recorder.start(1000); setRecordSeconds(0); setRecording(true); setReport(null); setMetrics(null);
    } catch (recordError) { setError(recordError instanceof Error ? `Camera/microphone access failed: ${recordError.message}` : "Camera/microphone access failed."); }
  }
  async function analyse(selectedFile = file, suppliedTranscript = transcript, durationHint?: number) {
    if (!selectedFile) { setError("Upload or record a video first."); return; }
    setBusy(true); setError(""); setProgress(0); setReport(null);
    readingRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    try {
      const measured = await measureVideo(
        selectedFile,
        (label, ratio) => { setStage(label); setProgress(ratio); },
        durationHint ?? (recordSeconds > 0 ? recordSeconds : undefined),
      );
      setMetrics(measured);
      const isHostedOversize = selectedFile.size > 4.2 * 1024 * 1024 && window.location.hostname !== "localhost" && window.location.hostname !== "127.0.0.1";
      setStage(
        isHostedOversize
          ? "Recording exceeds 4.2 MB upload limit; saving full local signal report…"
          : aiConfigured
            ? "Local measurement complete. Uploading video for Gemini AI review…"
            : "Local measurement complete. Filing signals and transcript analysis…",
      );
      setProgress(1);

      const postAnalysis = async (metricsOnly: boolean) => {
        const form = new FormData();
        if (metricsOnly) {
          form.set("metricsOnly", "true");
          form.set("fileName", selectedFile.name);
          form.set("mimeType", selectedFile.type || "video/webm");
          form.set("fileBytes", String(selectedFile.size));
        } else {
          form.set("video", selectedFile);
        }
        form.set("targetRole", targetRole);
        form.set("question", question);
        form.set("transcript", suppliedTranscript);
        form.set("metrics", JSON.stringify(measured));
        return fetch("/api/video", { method: "POST", body: form });
      };

      let response = await postAnalysis(isHostedOversize);
      if (response.status === 413 && !isHostedOversize) {
        setStage("Video payload too large for serverless proxy; generating report from local signals…");
        response = await postAnalysis(true);
      }

      const rawText = await response.text();
      let data: { report?: VideoReport; metrics?: VideoMetrics; error?: string } = {};
      try {
        data = JSON.parse(rawText) as { report?: VideoReport; metrics?: VideoMetrics; error?: string };
      } catch {
        throw new Error(`Video analysis failed (HTTP ${response.status}).`);
      }
      if (!response.ok || !data.report) throw new Error(data.error ?? "Video analysis failed.");
      setReport(data.report); setMetrics(data.metrics ?? measured); setProgress(1); setStage("Analysis filed");
      const historyResponse = await fetch("/api/video"); const historyData = await historyResponse.json() as { history: HistoryItem[] }; setHistory(historyData.history ?? []);
    } catch (analysisError) { setError(analysisError instanceof Error ? analysisError.message : "Video analysis failed."); setStage(""); }
    finally { setBusy(false); }
  }

  function handleStudioComplete(recordedFile: File, capturedTranscript: string, recordedDurationSeconds?: number) {
    if (recording) stopRecording();
    acceptFile(recordedFile);
    if (capturedTranscript) setTranscript(capturedTranscript);
    setStudioOpen(false);
    void analyse(recordedFile, capturedTranscript || transcript, recordedDurationSeconds);
  }

  const closeStudio = useCallback(() => setStudioOpen(false), []);
  function loadHistory(item: HistoryItem) { setReport(item.report); setMetrics(item.metrics); setTargetRole(item.targetRole); setQuestion(item.question); setTranscript(item.transcript); setFile(null); setVideoUrl(""); setError(""); window.scrollTo({ top: 0, behavior: "smooth" }); }
  function exportReport() {
    if (!report || !metrics) return;
    const lines = [`ATS·LAB VIDEO REVIEW — ${targetRole}`, `Provider: ${report.provider}`, `Readiness: ${report.readiness ?? "Not measured"}`, report.summary, "", "MEASURED SIGNALS", JSON.stringify(metrics, null, 2), "", "DIMENSIONS", ...report.dimensions.flatMap((item) => [`${item.name}: ${item.score ?? "Not scored"}`, item.finding, item.evidence]), "", "FLAWS", ...report.flaws, "", "ACTIONS", ...report.actions, "", "LIMITATIONS", ...report.limitations, "", "RESOURCES", ...report.resources.map((link) => `${link.label}: ${link.url}`)];
    const url = URL.createObjectURL(new Blob([lines.join("\n")], { type: "text/plain" })); const anchor = document.createElement("a"); anchor.href = url; anchor.download = "ats-lab-video-review.txt"; anchor.click(); URL.revokeObjectURL(url);
  }

  return <>
    <div className="page-pad page-intro"><div><span className="eyebrow">§ Video lab — Measured rehearsal</span><h1 className="page-title">Watch the <em>answer</em></h1></div><div><p className="page-copy">Upload or record a complete interview answer. Local code measures real media signals. A transcript unlocks deterministic content scoring; a configured Gemini key sends the whole video for audio-visual review.</p><p className={`notice ${aiConfigured ? "success" : ""}`} style={{ marginTop: 18 }}>{aiConfigured ? "Gemini connector detected. Full-video AI review will be attempted; any failure is disclosed beside the local report." : <>AI video provider not configured. <Link href="/settings" style={{ textDecoration: "underline" }}>Open connector settings</Link>. You can still measure signals and grade a supplied transcript.</>}</p></div></div>

    <div className="page-pad" style={{ display: "grid", gridTemplateColumns: "minmax(360px,.9fr) minmax(400px,1.1fr)", gap: "5vw", paddingTop: 40, paddingBottom: 70 }}>
      <section>
        <span className="section-label">01 · Source</span>
        <div style={{ marginTop: 20, padding: 18, border: "1px solid var(--ink)", background: "rgba(25,25,22,.025)" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, marginBottom: 12 }}>
            <span className="eyebrow" style={{ color: profilePrepared ? "var(--green)" : "var(--orange)" }}>
              {profilePrepared ? "✓ Resume, role & profiles verified · 5 AI questions ready" : "Required before video · Resume, Job Role, LinkedIn & GitHub"}
            </span>
            <span className="micro">10:00 max limit</span>
          </div>
          <div className="field" style={{ marginBottom: 12 }}>
            <label className="field-label" htmlFor="video-job-preset">Fresher job post preset</label>
            <select
              id="video-job-preset"
              className="select"
              value={JOB_POST_PRESETS.find((job) => `${job.title} — ${job.org}` === targetRole)?.id ?? ""}
              onChange={(event) => {
                const selected = JOB_POST_PRESETS.find((job) => job.id === event.target.value);
                if (selected) {
                  setTargetRole(`${selected.title} — ${selected.org}`);
                  setJobDescription(`${selected.blurb} Required skills: ${selected.required.join(", ")}.`);
                  setProfilePrepared(false);
                }
              }}
              disabled={busy || recording || preparingProfiles}
            >
              <option value="">Custom fresher role (type below)</option>
              {JOB_POST_PRESETS.map((job) => (
                <option key={job.id} value={job.id}>
                  {job.title} — {job.org} ({job.type} · {job.ctc})
                </option>
              ))}
            </select>
          </div>
          <div className="field" style={{ marginBottom: 12 }}>
            <label className="field-label" htmlFor="video-role">Target fresher role (mandatory)</label>
            <input id="video-role" className="input" style={{ fontSize: 16 }} value={targetRole} onChange={(event) => { setTargetRole(event.target.value); setProfilePrepared(false); }} placeholder="e.g. Junior ML Engineer (Fresher) — Swiggy" disabled={busy || recording || preparingProfiles} />
          </div>
          <div className="field" style={{ marginBottom: 12 }}>
            <label className="field-label" htmlFor="video-jd">Job description / JD (optional · auto-filled by preset)</label>
            <textarea id="video-jd" className="textarea" style={{ minHeight: 72 }} value={jobDescription} onChange={(event) => { setJobDescription(event.target.value); setProfilePrepared(false); }} placeholder="Paste key JD requirements or select a Job post preset above." disabled={busy || recording || preparingProfiles} />
          </div>
          <div className="field" style={{ marginBottom: 12 }}>
            <label className="field-label" htmlFor="resume-upload-file"><span><FileText size={12} style={{ display: "inline", marginRight: 6 }} />Resume upload (mandatory)</span><span>{resumeFile ? resumeFile.name : "PDF / DOCX / TXT"}</span></label>
            <input ref={resumeInputRef} id="resume-upload-file" type="file" accept=".pdf,.docx,.txt,.md" onChange={(e) => { setResumeFile(e.target.files?.[0] ?? null); setProfilePrepared(false); }} disabled={busy || recording || preparingProfiles} style={{ display: "none" }} />
            <button type="button" className="btn" style={{ width: "100%", justifyContent: "space-between", borderColor: resumeFile ? "var(--green)" : undefined }} onClick={() => resumeInputRef.current?.click()} disabled={busy || recording || preparingProfiles}>
              <span><Upload size={14} style={{ display: "inline", marginRight: 8 }} />{resumeFile ? resumeFile.name : "Upload resume (PDF / DOCX / TXT)"}</span>
              <span className="micro">{resumeFile ? `${(resumeFile.size / 1024).toFixed(0)} KB · Change` : "Required"}</span>
            </button>
          </div>
          <div className="field" style={{ marginBottom: 12 }}>
            <label className="field-label" htmlFor="linkedin-url"><span><Briefcase size={12} style={{ display: "inline", marginRight: 6 }} />LinkedIn profile URL (mandatory)</span></label>
            <input id="linkedin-url" className="input" style={{ fontSize: 15 }} value={linkedinUrl} onChange={(e) => { setLinkedinUrl(e.target.value); setProfilePrepared(false); }} placeholder="https://www.linkedin.com/in/your-handle" disabled={busy || recording || preparingProfiles} />
          </div>
          <div className="field" style={{ marginBottom: 12 }}>
            <label className="field-label" htmlFor="github-url"><span><Code2 size={12} style={{ display: "inline", marginRight: 6 }} />GitHub profile URL or username (mandatory)</span></label>
            <input id="github-url" className="input" style={{ fontSize: 15 }} value={githubUrl} onChange={(e) => { setGithubUrl(e.target.value); setProfilePrepared(false); }} placeholder="https://github.com/your-username" disabled={busy || recording || preparingProfiles} />
          </div>
          <div className="field" style={{ marginBottom: 12 }}>
            <label className="field-label" htmlFor="linkedin-pdf"><span>LinkedIn PDF export (optional · improves AI questions)</span><span>{linkedinFile ? linkedinFile.name : "PDF / DOCX / TXT"}</span></label>
            <input ref={linkedinInputRef} id="linkedin-pdf" type="file" accept=".pdf,.docx,.txt,.md" onChange={(e) => { setLinkedinFile(e.target.files?.[0] ?? null); setProfilePrepared(false); }} disabled={busy || recording || preparingProfiles} style={{ display: "none" }} />
            <button type="button" className="btn btn-small" style={{ width: "100%", justifyContent: "space-between" }} onClick={() => linkedinInputRef.current?.click()} disabled={busy || recording || preparingProfiles}>
              <span><Upload size={13} style={{ display: "inline", marginRight: 8 }} />{linkedinFile ? linkedinFile.name : "Upload LinkedIn PDF (optional)"}</span>
              <span className="micro">{linkedinFile ? "Change" : "Optional"}</span>
            </button>
          </div>
          {prepareError && <p className="notice error" role="alert" style={{ marginBottom: 12 }}>{prepareError}</p>}
          {profilePrepared && profileSummary && (
            <div className="notice success" style={{ marginBottom: 12 }}>
              <p style={{ margin: 0 }}>
                <CheckCircle2 size={14} style={{ display: "inline", marginRight: 6 }} />
                {profileSummary}
              </p>
              {preparedQuestions.length > 0 && (
                <ol style={{ margin: "10px 0 0", paddingLeft: 18, fontSize: 12, lineHeight: 1.5 }}>
                  {preparedQuestions.map((item) => (
                    <li key={item.id}>
                      <strong>{item.topic}:</strong> {item.question}
                    </li>
                  ))}
                </ol>
              )}
            </div>
          )}
          {preparingProfiles && (
            <div style={{ marginBottom: 12, padding: 14, border: "1px solid var(--ink)", background: "rgba(255,75,31,.06)" }}>
              <div className="loading-line" style={{ marginBottom: 10 }} />
              <p className="micro" style={{ margin: 0, display: "flex", alignItems: "center", gap: 8 }}>
                <Loader2 size={14} className="animate-spin" color="var(--orange)" />
                Scanning resume, job role, LinkedIn &amp; GitHub… Preparing 5 tailored questions…
              </p>
            </div>
          )}
          <button type="button" className="btn btn-dark" style={{ width: "100%" }} onClick={() => void verifyProfiles(true)} disabled={busy || recording || preparingProfiles}>
            {preparingProfiles ? <Loader2 size={14} className="animate-spin" /> : <ShieldCheck size={14} />}
            {preparingProfiles ? "Loading & scanning profiles…" : profilePrepared ? "Re-scan & start interview" : "Scan and start interview"}
          </button>
        </div>

        <div className={`dropzone ${dragging ? "dragging" : ""}`} style={{ marginTop: 18, minHeight: 110 }} onDragOver={(event) => { event.preventDefault(); setDragging(true); }} onDragLeave={() => setDragging(false)} onDrop={(event) => { event.preventDefault(); setDragging(false); const selected = event.dataTransfer.files[0]; if (selected) acceptFile(selected); }}>
          <input type="file" aria-label="Upload interview video" accept="video/mp4,video/webm,video/quicktime,video/mpeg,video/avi,video/3gpp,video/wmv" onChange={choose} disabled={busy || recording} />
          <div><Upload size={24} strokeWidth={1.3} style={{ margin: "0 auto 12px" }} /><strong>Drop an interview video</strong><span className="micro" style={{ display: "block" }}>MP4 / WebM / MOV · up to 200 MB</span></div>
        </div>
        <div style={{ display: "flex", gap: 10, margin: "12px 0 24px", flexWrap: "wrap" }}><button className={`btn ${recording ? "btn-orange" : ""}`} style={{ flex: 1, minWidth: 200 }} onClick={recording ? stopRecording : startRecording} disabled={busy}>{recording ? <><Square size={14} /> Stop · {Math.floor(recordSeconds / 60)}:{String(recordSeconds % 60).padStart(2, "0")} / 10:00</> : <><Camera size={15} /> Record camera answer</>}</button><button className="btn btn-dark" style={{ flex: 1, minWidth: 200 }} onClick={openStudio} disabled={busy || recording}><Maximize2 size={15} /> Full-screen studio</button></div>
        {(videoUrl || recording) && <video ref={previewRef} src={videoUrl || undefined} controls={!recording} playsInline muted={recording} style={{ width: "100%", maxHeight: 360, background: "#111", objectFit: "contain", marginBottom: 20 }} />}
        {file && <div className="file-chip"><span><Video size={14} style={{ display: "inline", marginRight: 8 }} />{file.name}</span><span>{(file.size / 1024 / 1024).toFixed(1)} MB</span></div>}
        <div className="field" style={{ marginTop: 28 }}><label className="field-label" htmlFor="video-question">Interview prompt</label><textarea id="video-question" className="textarea" style={{ minHeight: 100 }} value={question} onChange={(event) => setQuestion(event.target.value)} placeholder="e.g. Tell me about a time you resolved an unclear problem." /></div>
        <div className="field"><label className="field-label" htmlFor="transcript"><span>Transcript · optional, used only if supplied</span><span>{transcript.match(/[\p{L}\p{N}'-]+/gu)?.length ?? 0} words</span></label><textarea id="transcript" className="textarea" style={{ minHeight: 170 }} value={transcript} onChange={(event) => setTranscript(event.target.value)} placeholder="Paste an accurate transcript to unlock answer structure, WPM and filler analysis. Leave blank if you do not have one; no content score will be invented." /></div>
        {error && <p className="notice error" role="alert">{error}</p>}
        <button className="btn btn-dark" style={{ width: "100%", marginTop: 16 }} onClick={() => void analyse()} disabled={busy || recording || !file}>{busy ? <><Loader2 size={14} className="animate-spin" /> Loading &amp; analysing video…</> : "Measure & analyse video"}</button>
        {busy && <div style={{ marginTop: 18 }}>{progress < 1 ? <div className="meter orange"><span style={{ width: `${progress * 100}%`, transition: "width .25s" }} /></div> : <div className="loading-line" />}<p className="micro" style={{ marginTop: 10 }}>{stage}{progress < 1 ? ` · ${Math.round(progress * 100)}% of local measurement` : " · provider/server wait, duration varies"}</p></div>}
        <p className="micro" style={{ marginTop: 20 }}>Media bytes are processed for this request and are not stored in ATS·LAB. Metrics, transcript and report are stored in PostgreSQL. If Gemini is enabled, bytes are transmitted to Google under its API terms.</p>
      </section>

      <section ref={readingRef}>
        <span className="section-label">02 · Reading</span>
        {!report && !busy && <div style={{ marginTop: 20 }}><div className="empty-grid" /><p className="page-copy" style={{ fontSize: 17, marginTop: 25 }}>The report separates measured signals from coaching judgements. No transcript means no WPM, filler rate or content-readiness number. No AI key means no claim that the system watched your expression or understood your answer.</p></div>}
        {busy && (
          <div style={{ marginTop: 20, padding: 28, border: "1px solid var(--ink)", background: "rgba(25,25,22,.03)", textAlign: "center" }}>
            <Loader2 size={28} className="animate-spin" color="var(--orange)" style={{ margin: "0 auto 14px" }} />
            <p className="eyebrow" style={{ margin: "0 0 10px", color: "var(--orange)" }}>
              Loading · Generating video assessment report
            </p>
            <p className="prose-line" style={{ margin: "0 0 18px" }}>
              {stage || "Measuring audio & frames and running Gemini AI review…"}
            </p>
            {progress < 1 ? (
              <div className="meter orange"><span style={{ width: `${progress * 100}%`, transition: "width .25s" }} /></div>
            ) : (
              <div className="loading-line" />
            )}
          </div>
        )}
        {report && metrics && <div style={{ marginTop: 20 }}>
          <div style={{ display: "grid", gridTemplateColumns: "auto 1fr", gap: 28, alignItems: "end", borderBottom: "1px solid var(--ink)", paddingBottom: 25 }}><div>{report.readiness === null ? <span className="score-big" style={{ fontSize: 70 }}>N/M</span> : <><span className={`score-big ${report.readiness >= 75 ? "score-good" : report.readiness >= 50 ? "score-mid" : "score-low"}`}>{report.readiness}</span><span style={{ color: "var(--muted)" }}>/100</span></>}<span className="micro" style={{ display: "block", marginTop: 12 }}>{report.readiness === null ? "Readiness not measured" : "Interview readiness"}</span></div><div><span className="eyebrow">{report.provider === "gemini" ? "Gemini full-video review" : "Local deterministic signals"}</span><h2 style={{ fontSize: 29, lineHeight: 1.05, margin: "12px 0", letterSpacing: "-.04em" }}>{report.verdict}</h2><p className="prose-line" style={{ margin: 0 }}>{report.summary}</p></div></div>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 16 }}><span className="micro">{metrics.durationSeconds.toFixed(1)}s · {metrics.width}×{metrics.height} · {metrics.sampledFrames} frames · {(metrics.fileBytes / 1024 / 1024).toFixed(1)} MB</span><button className="btn btn-small" onClick={exportReport}><Download size={13} /> Export</button></div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", borderTop: "1px solid var(--line)", borderBottom: "1px solid var(--line)", margin: "20px 0" }}>{[[metrics.averageDbfs === null ? "N/M" : `${metrics.averageDbfs} dBFS`, "Average audio"], [metrics.pauseCount === null ? "N/M" : metrics.pauseCount, "Low-audio pauses"], [metrics.wordsPerMinute ?? "N/M", "Words / minute"], [metrics.activeAudioRatio === null ? "N/M" : `${Math.round(metrics.activeAudioRatio * 100)}%`, "Active audio"], [metrics.fillerPerHundredWords ?? "N/M", "Fillers / 100 words"], [metrics.averageLuminance ?? "N/M", "Frame luminance / 255"]].map(([value, label]) => <div key={label} style={{ padding: "18px 8px 18px 0" }}><strong style={{ fontSize: 22 }}>{value}</strong><span className="micro" style={{ display: "block" }}>{label}</span></div>)}</div>
          {report.dimensions.map((item) => <article key={item.name} style={{ borderBottom: "1px solid var(--line)", padding: "20px 0" }}><div style={{ display: "flex", justifyContent: "space-between", gap: 20 }}><h3 style={{ margin: 0, fontSize: 20 }}>{item.name}</h3><strong>{item.score === null ? "N/M" : `${item.score}/100`}</strong></div><p className="prose-line" style={{ margin: "10px 0" }}>{item.finding}</p><p className="micro" style={{ overflowWrap: "anywhere" }}>{item.evidence}</p></article>)}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 30, marginTop: 28 }}><div><span className="section-label">Strengths</span>{report.strengths.map((item) => <p className="prose-line" key={item}>— {item}</p>)}</div><div><span className="section-label">Flaws & cons</span>{report.flaws.map((item) => <p className="prose-line" key={item}>— {item}</p>)}</div></div>
          <div style={{ marginTop: 25 }}><span className="section-label">Next actions</span>{report.actions.map((item, index) => <p key={item} style={{ display: "flex", gap: 15, fontSize: 14, lineHeight: 1.5 }}><span className="micro" style={{ color: "var(--orange)" }}>{String(index + 1).padStart(2, "0")}</span>{item}</p>)}</div>
          {report.timestamps && report.timestamps.length > 0 && <div style={{ marginTop: 25 }}><span className="section-label">Timestamped observations</span>{report.timestamps.map((item, index) => <p key={`${item.time}-${index}`} style={{ fontSize: 13 }}><strong style={{ color: "var(--orange)", marginRight: 15 }}>{item.time}</strong>{item.observation}</p>)}</div>}
          {report.transcriptExcerpt && <div style={{ marginTop: 25 }}><span className="section-label">AI transcript excerpt</span><p className="prose-line" style={{ whiteSpace: "pre-wrap" }}>{report.transcriptExcerpt}</p></div>}
          <div className="notice" style={{ marginTop: 25 }}><strong>Limits & provenance</strong>{report.limitations.map((item) => <p key={item} style={{ margin: "10px 0 0" }}>— {item}</p>)}</div>
          <div className="link-list" style={{ marginTop: 22 }}>{report.resources.map((link) => <a key={link.url} href={link.url} target="_blank" rel="noreferrer">{link.label} <ExternalLink size={11} style={{ display: "inline" }} /></a>)}</div>
        </div>}
      </section>
    </div>

    <section className="page-pad section-rule" style={{ paddingTop: 35, paddingBottom: 60 }}><span className="section-label">03 · Analysis file</span>{history.length ? <div style={{ marginTop: 20 }}>{history.map((item) => <button key={item.id} onClick={() => loadHistory(item)} style={{ display: "grid", gridTemplateColumns: "1fr 1fr auto", gap: 20, width: "100%", textAlign: "left", padding: "20px 0", border: 0, borderBottom: "1px solid var(--line)", background: "none" }}><strong>{item.targetRole}<span className="micro" style={{ display: "block" }}>{item.fileName}</span></strong><span className="prose-line">{item.question || "General interview answer"}</span><span>{item.report.readiness ?? "N/M"}{item.report.readiness === null ? "" : "/100"}</span></button>)}</div> : <p className="prose-line">No video analyses filed for this profile yet.</p>}</section>
    {studioOpen && <FullScreenVideoStudio targetRole={targetRole} question={question} questions={preparedQuestions} profileSummary={profileSummary} onQuestionChange={setQuestion} onComplete={handleStudioComplete} onClose={closeStudio} />}
    <style>{`@media(max-width:1000px){.site-main .page-pad:has(.dropzone){grid-template-columns:1fr!important}}`}</style>
  </>;
}
