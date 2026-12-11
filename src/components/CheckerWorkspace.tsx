"use client";

import { ChangeEvent, DragEvent, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, FileText, History, RotateCcw, Upload, X } from "lucide-react";
import { ScanReportView } from "./ScanReportView";
import type { ScanReport } from "@/lib/types";

type HistoryItem = { id: string; targetRole: string; fileName: string; score: number; createdAt: string };
type SavedScan = { id: string; targetRole: string; fileName: string; resumeText: string; jobText: string; report: ScanReport };

export function CheckerWorkspace() {
  const [targetRole, setTargetRole] = useState("");
  const [resumeText, setResumeText] = useState("");
  const [jobText, setJobText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [mode, setMode] = useState<"upload" | "paste">("upload");
  const [report, setReport] = useState<ScanReport | null>(null);
  const [reportId, setReportId] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [dragging, setDragging] = useState(false);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [historyOpen, setHistoryOpen] = useState(false);
  const resultRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetch("/api/profile").then((response) => response.json()).then((data: { profile: { targetRole: string } }) => { if (data.profile.targetRole) setTargetRole(data.profile.targetRole); }).catch(() => undefined);
    fetch("/api/scan").then((response) => response.json()).then((data: { history: HistoryItem[] }) => setHistory(data.history ?? [])).catch(() => undefined);
    const id = new URLSearchParams(window.location.search).get("report");
    if (id) void loadReport(id);
  }, []);

  useEffect(() => { if (!toast) return; const timer = setTimeout(() => setToast(""), 4200); return () => clearTimeout(timer); }, [toast]);

  function chooseFile(event: ChangeEvent<HTMLInputElement>) {
    const selected = event.target.files?.[0] ?? null;
    setFile(selected); setError("");
  }
  function drop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault(); setDragging(false);
    const selected = event.dataTransfer.files?.[0];
    if (selected) { setFile(selected); setMode("upload"); setError(""); }
  }
  async function loadReport(id: string) {
    setBusy(true); setError("");
    try {
      const response = await fetch(`/api/scan/${id}`);
      const data = await response.json() as { scan?: SavedScan; error?: string };
      if (!response.ok || !data.scan) throw new Error(data.error ?? "Report could not be loaded.");
      setTargetRole(data.scan.targetRole); setResumeText(data.scan.resumeText); setJobText(data.scan.jobText);
      setReport(data.scan.report); setReportId(data.scan.id); setFile(null); setMode("paste"); setHistoryOpen(false);
    } catch (loadError) { setError(loadError instanceof Error ? loadError.message : "Report could not be loaded."); }
    finally { setBusy(false); }
  }
  async function scan() {
    setError("");
    if (!targetRole.trim()) { setError("Name the role you are targeting."); return; }
    if (mode === "upload" && !file) { setError("Choose a PDF, DOCX, TXT or MD resume, or switch to paste text."); return; }
    if (mode === "paste" && resumeText.trim().length < 80) { setError("Paste at least 80 characters of resume text."); return; }
    if (jobText.trim().length < 10) { setError("Paste the job posting (at least 10 characters) so the keyword rubric has evidence."); return; }
    setBusy(true);
    try {
      const form = new FormData();
      form.set("targetRole", targetRole);
      form.set("jobText", jobText);
      if (mode === "upload" && file) form.set("resumeFile", file); else form.set("resumeText", resumeText);
      const response = await fetch("/api/scan", { method: "POST", body: form });
      const data = await response.json() as { id?: string; report?: ScanReport; resumeText?: string; error?: string };
      if (!response.ok || !data.report || !data.id) throw new Error(data.error ?? "The scan did not complete.");
      setReport(data.report); setReportId(data.id); setResumeText(data.resumeText ?? resumeText); setFile(null);
      setToast("Graded and filed to your profile. Matched skills now drive Market and Mock.");
      const historyResponse = await fetch("/api/scan");
      const historyData = await historyResponse.json() as { history: HistoryItem[] };
      setHistory(historyData.history ?? []);
      setTimeout(() => resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 120);
    } catch (scanError) { setError(scanError instanceof Error ? scanError.message : "The scan did not complete."); }
    finally { setBusy(false); }
  }
  function clear() {
    setReport(null); setReportId(undefined); setResumeText(""); setJobText(""); setFile(null); setError("");
  }

  return <>
    <div className="page-pad page-intro">
      <div><span className="eyebrow">§ Instrument — Live grading</span><h1 className="page-title">The <em>instrument</em></h1></div>
      <div><p className="page-copy">Both documents are required. Grading runs server-side and files the full evidence report to this profile. No sample score, no hidden upload on the index.</p><button className="text-link" style={{ background: "none", borderTop: 0, borderLeft: 0, borderRight: 0, marginTop: 16 }} onClick={() => setHistoryOpen((value) => !value)}><History size={14} /> {history.length} saved reports</button></div>
    </div>

    {historyOpen && <div className="page-pad" style={{ borderBottom: "1px solid var(--line)", paddingTop: 20, paddingBottom: 20, background: "rgba(255,255,255,.2)" }}>
      {history.length ? <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(240px,1fr))", gap: 12 }}>{history.map((item) => <button key={item.id} onClick={() => void loadReport(item.id)} style={{ textAlign: "left", border: "1px solid var(--line)", background: "transparent", padding: 16 }}><span className="micro">{new Date(item.createdAt).toLocaleDateString()} · {item.fileName}</span><strong style={{ display: "block", margin: "8px 0" }}>{item.targetRole}</strong><span className={item.score >= 75 ? "score-good" : item.score >= 50 ? "score-mid" : "score-low"}>{item.score}/100 →</span></button>)}</div> : <p className="prose-line" style={{ margin: 0 }}>No scans filed for this profile yet.</p>}
    </div>}

    <div className="page-pad" style={{ display: "grid", gridTemplateColumns: "minmax(340px,.9fr) minmax(400px,1.1fr)", gap: "5vw", paddingTop: 38, paddingBottom: 75 }}>
      <div>
        <div className="field"><label className="field-label" htmlFor="target-role"><span>01 · Target fresher role</span><span>{targetRole.length}/160</span></label><input id="target-role" className="input" maxLength={160} value={targetRole} onChange={(event) => setTargetRole(event.target.value)} placeholder="e.g. Data Analyst Intern / Junior SDE (Fresher)" /></div>
        <div className="field">
          <div className="field-label"><span>02 · Resume</span><span>{mode === "paste" ? `${resumeText.length} chars` : "PDF / DOCX / TXT / MD · 8 MB"}</span></div>
          <div className="tab-row"><button className={`tab ${mode === "upload" ? "active" : ""}`} onClick={() => setMode("upload")}><Upload size={12} style={{ display: "inline", marginRight: 7 }} />Upload file</button><button className={`tab ${mode === "paste" ? "active" : ""}`} onClick={() => setMode("paste")}><FileText size={12} style={{ display: "inline", marginRight: 7 }} />Paste text</button></div>
          {mode === "upload" ? <>
            <div className={`dropzone ${dragging ? "dragging" : ""}`} onDragOver={(event) => { event.preventDefault(); setDragging(true); }} onDragLeave={() => setDragging(false)} onDrop={drop}>
              <input aria-label="Upload resume" type="file" accept=".pdf,.docx,.txt,.md,application/pdf,text/plain" onChange={chooseFile} />
              <div><Upload size={25} strokeWidth={1.3} style={{ margin: "0 auto 12px" }} /><strong style={{ display: "block", fontSize: 18 }}>Drop your resume here</strong><span className="micro">or choose a text-based file</span></div>
            </div>
            {file && <div className="file-chip"><span><FileText size={14} style={{ display: "inline", marginRight: 8 }} />{file.name} · {(file.size / 1024).toFixed(0)} KB</span><button aria-label="Remove file" onClick={() => setFile(null)} style={{ border: 0, background: "none" }}><X size={15} /></button></div>}
            <p className="micro" style={{ marginTop: 12 }}>Scanned PDFs need OCR first. Extraction errors stop the scan rather than producing an invented score.</p>
          </> : <textarea className="textarea" style={{ minHeight: 260 }} value={resumeText} onChange={(event) => setResumeText(event.target.value)} placeholder="Paste the exact text of your resume — headings, bullets and all." />}
        </div>
        <div className="field"><label className="field-label" htmlFor="job-posting"><span>03 · Job posting</span><span>{jobText.length} chars · min 10</span></label><textarea id="job-posting" className="textarea" style={{ minHeight: 260 }} value={jobText} onChange={(event) => setJobText(event.target.value)} placeholder="Paste the full posting — responsibilities, must-haves, good-to-haves and required skills (min 10 chars)." /></div>
        {error && <p className="notice error" role="alert">{error}</p>}
        <div style={{ display: "flex", gap: 10, marginTop: 22, flexWrap: "wrap" }}><button className="btn btn-dark" style={{ flex: 1 }} onClick={scan} disabled={busy}>{busy ? "Extracting & grading…" : "Run scan"}<ArrowRight size={16} />100 pts</button><button className="btn btn-quiet" onClick={clear} disabled={busy}><RotateCcw size={14} /> Clear</button></div>
        {busy && <div className="loading-line" style={{ marginTop: 16 }} />}
        <p className="micro" style={{ marginTop: 18 }}>Privacy: resume and posting text are stored so your report can be reopened. They are not sent to an AI provider by this scan. Video files follow a separate policy.</p>
      </div>

      <div ref={resultRef} style={{ scrollMarginTop: 100 }}>
        {report ? <ScanReportView report={report} targetRole={targetRole} reportId={reportId} onToast={setToast} /> : <div style={{ minHeight: 620, display: "flex", flexDirection: "column", justifyContent: "center" }}><span className="eyebrow" style={{ marginBottom: 28 }}>{busy ? "Grading evidence" : "Awaiting input"}</span><div className="empty-grid" /> <p className="page-copy" style={{ marginTop: 28, fontSize: 17 }}>{busy ? "The server is extracting the file and applying all eight rules. The report appears only after every criterion has completed." : "Nothing graded yet. Upload your resume and paste the actual posting. The output will include the score arithmetic, quoted evidence, improvement headroom and a learning link for every gap."}</p></div>}
      </div>
    </div>
    {toast && <div className="toast" role="status">{toast}</div>}
    <style>{`@media(max-width:1000px){.site-main:has(.page-title) .page-pad:has(>.field){grid-template-columns:1fr!important}}`}</style>
  </>;
}
