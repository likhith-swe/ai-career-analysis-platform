"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Camera, Check, Download, Play } from "lucide-react";
import { JOB_POST_PRESETS } from "@/lib/job-presets";
import type { MockAnswer, MockQuestion, MockReport } from "@/lib/types";

type Session = { id: string; targetRole: string; difficulty: string; status: string; questions: MockQuestion[]; answers: MockAnswer[]; report: MockReport | null; createdAt?: string };
type AnswerInput = { answer: string; seconds: number };

export function InterviewWorkspace() {
  const [targetRole, setTargetRole] = useState("");
  const [difficulty, setDifficulty] = useState("intermediate");
  const [count, setCount] = useState(5);
  const [session, setSession] = useState<Session | null>(null);
  const [history, setHistory] = useState<Session[]>([]);
  const [index, setIndex] = useState(0);
  const [inputs, setInputs] = useState<Record<string, AnswerInput>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");

  useEffect(() => {
    fetch("/api/profile").then((response) => response.json()).then((data: { profile: { targetRole: string } }) => setTargetRole(data.profile.targetRole)).catch(() => undefined);
    fetch("/api/interview").then((response) => response.json()).then((data: { history: Session[] }) => setHistory(data.history ?? [])).catch(() => undefined);
  }, []);
  const question = session?.questions[index];
  const active = session?.status === "in_progress" && question;
  useEffect(() => {
    if (!active || !question) return;
    const timer = window.setInterval(() => setInputs((current) => ({ ...current, [question.id]: { answer: current[question.id]?.answer ?? "", seconds: (current[question.id]?.seconds ?? 0) + 1 } })), 1000);
    return () => window.clearInterval(timer);
  }, [active, question?.id]);
  useEffect(() => { if (!toast) return; const timer = setTimeout(() => setToast(""), 3500); return () => clearTimeout(timer); }, [toast]);

  function hydrate(loaded: Session) {
    setSession(loaded);
    const nextInputs: Record<string, AnswerInput> = {};
    for (const answer of loaded.answers) nextInputs[answer.questionId] = { answer: answer.answer, seconds: answer.seconds };
    setInputs(nextInputs);
    const firstBlank = loaded.questions.findIndex((item) => !nextInputs[item.id]?.answer);
    setIndex(loaded.status === "completed" ? 0 : firstBlank >= 0 ? firstBlank : 0);
  }
  async function start() {
    if (targetRole.trim().length < 2) { setError("Name a target role first."); return; }
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/interview", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ targetRole, difficulty, count }) });
      const data = await response.json() as { session?: Session; error?: string };
      if (!response.ok || !data.session) throw new Error(data.error ?? "Mock could not be created.");
      hydrate(data.session);
    } catch (startError) { setError(startError instanceof Error ? startError.message : "Mock could not be created."); }
    finally { setBusy(false); }
  }
  function answerPayload(questionId: string) { return { questionId, answer: inputs[questionId]?.answer ?? "", seconds: inputs[questionId]?.seconds ?? 0 }; }
  async function persist(questionIds: string[], finish = false) {
    if (!session) return null;
    const response = await fetch(`/api/interview/${session.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ answers: questionIds.map(answerPayload), finish }) });
    const data = await response.json() as { session?: Session; error?: string };
    if (!response.ok || !data.session) throw new Error(data.error ?? "Answer could not be saved.");
    setSession(data.session);
    return data.session;
  }
  async function navigate(direction: number) {
    if (!session || !question) return;
    setBusy(true);
    try { await persist([question.id]); setIndex((value) => Math.max(0, Math.min(session.questions.length - 1, value + direction))); }
    catch (navError) { setError(navError instanceof Error ? navError.message : "Answer could not be saved."); }
    finally { setBusy(false); }
  }
  async function finish() {
    if (!session) return;
    setBusy(true); setError("");
    try {
      const completed = await persist(session.questions.map((item) => item.id), true);
      if (completed) { setToast("Mock completed and filed. Every answer now has its own evidence score."); const response = await fetch("/api/interview"); const data = await response.json() as { history: Session[] }; setHistory(data.history ?? []); }
    } catch (finishError) { setError(finishError instanceof Error ? finishError.message : "Mock could not be completed."); }
    finally { setBusy(false); }
  }
  function exportReport() {
    if (!session?.report) return;
    const lines = [`ATS·LAB MOCK — ${session.targetRole}`, `Readiness: ${session.report.readiness}/100`, session.report.summary, "", ...session.questions.flatMap((item) => { const answer = session.answers.find((entry) => entry.questionId === item.id); return [item.prompt, `Score: ${answer?.score ?? 0}/100 · ${answer?.seconds ?? 0}s`, answer?.answer ?? "No answer", ...(answer?.feedback ?? []), ""]; }), ...session.report.resources.map((link) => `${link.label}: ${link.url}`)];
    const url = URL.createObjectURL(new Blob([lines.join("\n")], { type: "text/plain" }));
    const anchor = document.createElement("a"); anchor.href = url; anchor.download = "ats-lab-mock-interview.txt"; anchor.click(); URL.revokeObjectURL(url);
  }
  const currentAnswer = question ? inputs[question.id] : undefined;
  const wordCount = useMemo(() => currentAnswer?.answer.match(/[\p{L}\p{N}'-]+/gu)?.length ?? 0, [currentAnswer?.answer]);

  return <>
    <div className="page-pad page-intro"><div><span className="eyebrow">§ Mock room — Deliberate practice</span><h1 className="page-title">Prove it <em>aloud</em></h1></div><p className="page-copy">A role-aware sequence of technical, behavioural and situational prompts. Answers are timed and saved individually; scoring measures text evidence, not personality or hiring potential. Move to Video when you want delivery signals.</p></div>

    {!session && <div className="page-pad" style={{ display: "grid", gridTemplateColumns: ".8fr 1.2fr", gap: "6vw", paddingTop: 45, paddingBottom: 70 }}>
      <section><span className="section-label">01 · Configure the room</span><div style={{ marginTop: 30 }}><div className="field"><label className="field-label" htmlFor="mock-job-preset">Fresher job post preset</label><select id="mock-job-preset" className="select" value={JOB_POST_PRESETS.find((job) => `${job.title} — ${job.org}` === targetRole)?.id ?? ""} onChange={(event) => { const selected = JOB_POST_PRESETS.find((job) => job.id === event.target.value); if (selected) setTargetRole(`${selected.title} — ${selected.org}`); }}><option value="">Custom fresher role (type below)</option>{JOB_POST_PRESETS.map((job) => <option key={job.id} value={job.id}>{job.title} — {job.org} ({job.type} · {job.ctc})</option>)}</select></div><div className="field"><label className="field-label" htmlFor="mock-role">Target fresher role</label><input id="mock-role" className="input" value={targetRole} onChange={(event) => setTargetRole(event.target.value)} placeholder="e.g. Junior Data Analyst (Fresher)" /></div><div className="field"><label className="field-label" htmlFor="difficulty">Probe depth</label><select id="difficulty" className="select" value={difficulty} onChange={(event) => setDifficulty(event.target.value)}><option value="foundation">Foundation — guided probes</option><option value="intermediate">Intermediate — standard loop</option><option value="advanced">Advanced — trade-offs & failure modes</option></select></div><div className="field"><label className="field-label" htmlFor="question-count">Questions</label><select id="question-count" className="select" value={count} onChange={(event) => setCount(Number(event.target.value))}><option value={4}>4 questions</option><option value={5}>5 questions</option><option value={6}>6 questions</option><option value={8}>8 questions</option></select></div>{error && <p className="notice error">{error}</p>}<button className="btn btn-dark" style={{ width: "100%" }} onClick={start} disabled={busy}>{busy ? "Building question set…" : "Start mock"}<Play size={15} /></button></div></section>
      <section><span className="section-label">02 · Your rehearsal file</span>{history.length ? <div style={{ marginTop: 20 }}>{history.map((item) => <button key={item.id} onClick={() => hydrate(item)} style={{ display: "grid", gridTemplateColumns: "1fr auto", width: "100%", textAlign: "left", gap: 15, padding: "20px 0", border: 0, borderBottom: "1px solid var(--line)", background: "none" }}><div><strong>{item.targetRole}</strong><span className="micro" style={{ display: "block" }}>{item.questions.length} questions · {item.difficulty} · {item.status.replace("_", " ")}</span></div><span>{item.report ? `${item.report.readiness}/100` : "Resume →"}</span></button>)}</div> : <div style={{ marginTop: 25 }} className="empty-grid" />}<p className="prose-line" style={{ marginTop: 25 }}>Questions use the target role plus skills already detected by Checker or selected in Market. The sequence is saved before you answer, so reloading never silently changes the prompt.</p></section>
    </div>}

    {session && session.status === "in_progress" && question && <div className="page-pad" style={{ paddingTop: 35, paddingBottom: 65 }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 20, alignItems: "center", borderBottom: "1px solid var(--line)", paddingBottom: 18 }}><button className="text-link" style={{ background: "none", borderTop: 0, borderLeft: 0, borderRight: 0 }} onClick={() => setSession(null)}><ArrowLeft size={13} /> Rehearsal file</button><span className="eyebrow">{session.targetRole} · {session.difficulty}</span><span className="eyebrow">{String(index + 1).padStart(2, "0")}/{String(session.questions.length).padStart(2, "0")}</span></div>
      <div style={{ display: "grid", gridTemplateColumns: "minmax(280px,.75fr) minmax(400px,1.25fr)", gap: "5vw", paddingTop: 40 }}>
        <section><span className="section-label">{question.category} · {question.difficulty}</span><h2 style={{ fontSize: "clamp(31px,3.4vw,53px)", lineHeight: 1.02, letterSpacing: "-.05em", margin: "25px 0" }}>{question.prompt}</h2><div style={{ borderTop: "1px solid var(--line)", paddingTop: 18 }}><span className="micro">Interviewer probes</span>{question.probes.map((probe) => <p key={probe} style={{ fontSize: 14, margin: "13px 0" }}>— {probe}</p>)}</div><Link href={`/video?role=${encodeURIComponent(session.targetRole)}&question=${encodeURIComponent(question.prompt)}`} className="btn" style={{ marginTop: 20 }}><Camera size={15} /> Record this answer</Link></section>
        <section><div className="field-label"><span>Your answer · saved on navigation</span><span>{Math.floor((currentAnswer?.seconds ?? 0) / 60)}:{String((currentAnswer?.seconds ?? 0) % 60).padStart(2, "0")} · {wordCount} words</span></div><textarea autoFocus className="textarea" style={{ minHeight: 430, fontSize: 18 }} value={currentAnswer?.answer ?? ""} onChange={(event) => setInputs((current) => ({ ...current, [question.id]: { answer: event.target.value, seconds: current[question.id]?.seconds ?? 0 } }))} placeholder="Answer as you would in the room. Include context, your own action, trade-offs and a verifiable result." />
          <div style={{ display: "flex", justifyContent: "space-between", gap: 12, marginTop: 20, flexWrap: "wrap" }}><button className="btn" disabled={index === 0 || busy} onClick={() => void navigate(-1)}><ArrowLeft size={14} /> Previous</button>{index < session.questions.length - 1 ? <button className="btn btn-dark" disabled={busy} onClick={() => void navigate(1)}>Save & next <ArrowRight size={14} /></button> : <button className="btn btn-orange" disabled={busy} onClick={() => void finish()}>{busy ? "Grading every answer…" : "Finish & grade"}<Check size={15} /></button>}</div>
          <div style={{ display: "flex", gap: 5, marginTop: 25 }}>{session.questions.map((item, itemIndex) => <button key={item.id} aria-label={`Go to question ${itemIndex + 1}`} onClick={() => { setBusy(true); void persist([question.id]).then(() => setIndex(itemIndex)).catch((saveError: unknown) => setError(saveError instanceof Error ? saveError.message : "Answer could not be saved.")).finally(() => setBusy(false)); }} style={{ flex: 1, height: 6, border: 0, background: itemIndex === index ? "var(--orange)" : inputs[item.id]?.answer ? "var(--green)" : "var(--line)" }} />)}</div>
          {error && <p className="notice error" style={{ marginTop: 20 }}>{error}</p>}<p className="micro" style={{ marginTop: 20 }}>Unanswered questions score zero when you finish. Text scoring checks prompt relevance, four STAR signals, ownership, numeric evidence, length and filler. It cannot judge factual correctness or vocal delivery.</p>
        </section>
      </div>
    </div>}

    {session?.status === "completed" && session.report && <div className="page-pad" style={{ paddingTop: 40, paddingBottom: 70 }}>
      <div style={{ display: "grid", gridTemplateColumns: "auto 1fr auto", alignItems: "end", gap: 35, borderBottom: "1px solid var(--ink)", paddingBottom: 30 }}><div><span className={`score-big ${session.report.readiness >= 75 ? "score-good" : session.report.readiness >= 50 ? "score-mid" : "score-low"}`}>{session.report.readiness}</span><span style={{ color: "var(--muted)" }}>/100</span></div><div><span className="eyebrow">Final rehearsal reading</span><h2 style={{ fontSize: 36, margin: "12px 0", letterSpacing: "-.04em" }}>{session.report.verdict}</h2><p className="prose-line" style={{ margin: 0 }}>{session.report.summary}</p></div><div style={{ display: "flex", gap: 8 }}><a href={`/api/interview/${session.id}/docx`} className="btn btn-small"><Download size={13} /> DOCX Report</a><button className="btn btn-small" onClick={exportReport}><Download size={13} /> Export TXT</button><button className="btn btn-small btn-dark" onClick={() => setSession(null)}>New mock</button></div></div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "5vw", padding: "35px 0" }}><section><span className="section-label">What held up</span>{session.report.strengths.map((item) => <p className="prose-line" key={item}>— {item}</p>)}</section><section><span className="section-label">Priority edits</span>{session.report.priorities.map((item) => <p className="prose-line" key={item}>— {item}</p>)}<div className="link-list">{session.report.resources.map((link) => <a key={link.url} href={link.url} target="_blank" rel="noreferrer">{link.label} ↗</a>)}</div></section></div>
      {session.questions.map((item, itemIndex) => { const answer = session.answers.find((entry) => entry.questionId === item.id); return <details key={item.id} style={{ borderTop: "1px solid var(--line)", padding: "22px 0" }}><summary style={{ cursor: "pointer", display: "grid", gridTemplateColumns: "40px 1fr auto", gap: 18 }}><span className="micro" style={{ color: "var(--orange)" }}>{String(itemIndex + 1).padStart(2, "0")}</span><strong>{item.prompt}</strong><span>{answer?.score ?? 0}/100</span></summary><div style={{ padding: "20px 0 0 58px" }}><p className="prose-line" style={{ whiteSpace: "pre-wrap" }}>{answer?.answer || "No answer supplied."}</p>{answer?.feedback.map((feedback) => <p key={feedback} style={{ fontSize: 13, borderLeft: "1px solid var(--orange)", paddingLeft: 14 }}>{feedback}</p>)}</div></details>; })}
    </div>}
    {toast && <div className="toast">{toast}</div>}
    <style>{`@media(max-width:900px){.site-main .page-pad:has(textarea[autofocus])>div[style*="grid-template-columns"]{grid-template-columns:1fr!important}.site-main .page-pad:has(form){grid-template-columns:1fr!important}}`}</style>
  </>;
}
