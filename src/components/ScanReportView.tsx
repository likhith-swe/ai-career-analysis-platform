"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, Clipboard, Download, ExternalLink, TriangleAlert, X } from "lucide-react";
import type { ScanReport } from "@/lib/types";

function reportText(report: ScanReport, targetRole: string, id?: string) {
  return [
    `ATS·LAB REPORT — ${targetRole}`,
    id ? `Report: ${id}` : "",
    `Score: ${report.score}/100`,
    report.engine,
    `Graded: ${report.gradedAt}`,
    "",
    ...report.criteria.flatMap((item) => [
      `${item.name}: ${item.score}/${item.max} [${item.status.toUpperCase()}]`,
      item.summary,
      `Fix: ${item.fix}`,
      ...item.evidence.map((line) => `Evidence: ${line}`),
      "",
    ]),
    "IMPROVEMENT PLAN",
    ...report.improvements.flatMap((item) => [`${item.priority}. ${item.title}`, item.detail, ...(item.links.map((link) => `${link.label}: ${link.url}`)), ""]),
    "This is deterministic text analysis, not a hiring decision. Add only truthful experience and verified metrics.",
  ].filter(Boolean).join("\n");
}

export function ScanReportView({ report, targetRole, reportId, onToast }: { report: ScanReport; targetRole: string; reportId?: string; onToast?: (message: string) => void }) {
  const [tab, setTab] = useState<"rubric" | "improve" | "keywords">("rubric");
  const scoreClass = report.score >= 75 ? "score-good" : report.score >= 50 ? "score-mid" : "score-low";
  function download() {
    const blob = new Blob([reportText(report, targetRole, reportId)], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `ats-lab-${targetRole.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.txt`;
    anchor.click();
    URL.revokeObjectURL(url);
    onToast?.("Report exported with criteria, evidence and links.");
  }
  async function share() {
    if (!reportId) return;
    const url = `${window.location.origin}/checker?report=${reportId}`;
    await navigator.clipboard.writeText(url);
    onToast?.("Private report link copied. It opens only for this account or guest profile.");
  }
  return <section aria-live="polite">
    <div style={{ display: "grid", gridTemplateColumns: "auto 1fr", gap: 30, alignItems: "end", borderBottom: "1px solid var(--line-dark)", paddingBottom: 28 }}>
      <div><span className={`score-big ${scoreClass}`}>{report.score}</span><span style={{ fontSize: 24, color: "var(--muted)" }}>/100</span><div className="meter" style={{ marginTop: 20, width: 160 }}><span style={{ width: `${report.score}%` }} /></div></div>
      <div><span className="eyebrow">Weighted ATS reading</span><h2 style={{ fontSize: 28, lineHeight: 1.05, letterSpacing: "-.04em", margin: "12px 0" }}>{report.score >= 75 ? "Competitive parse, refine the evidence." : report.score >= 50 ? "Readable, but points are leaking." : "Rebuild the high-weight failures first."}</h2><p className="prose-line" style={{ margin: 0 }}>{report.criteria.filter((item) => item.status === "fail").length} failing · {report.criteria.filter((item) => item.status === "warn").length} warning · {report.criteria.filter((item) => item.status === "pass").length} passing criteria</p></div>
    </div>
    <div style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", borderBottom: "1px solid var(--line)" }}>
      {[[report.stats.words, "Words"], [report.stats.bullets, "Bullets"], [report.stats.quantifiedBullets, "Measured bullets"], [report.matchedSkills.length, "Skills detected"]].map(([value, label]) => <div key={label} style={{ padding: "20px 12px 20px 0" }}><strong style={{ fontSize: 28 }}>{value}</strong><span className="micro" style={{ display: "block" }}>{label}</span></div>)}
    </div>
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 15, marginTop: 20, flexWrap: "wrap" }}>
      <div className="tab-row" style={{ margin: 0, border: 0 }}>
        {([["rubric", "Rubric"], ["improve", "Improve"], ["keywords", "Keywords"]] as const).map(([value, label]) => <button className={`tab ${tab === value ? "active" : ""}`} key={value} onClick={() => setTab(value)}>{label}</button>)}
      </div>
      <div style={{ display: "flex", gap: 8 }}><button className="btn btn-small btn-quiet" onClick={download}><Download size={13} /> Export</button>{reportId && <button className="btn btn-small btn-quiet" onClick={share}><Clipboard size={13} /> Copy link</button>}</div>
    </div>

    {tab === "rubric" && <div style={{ marginTop: 18 }}>
      {report.criteria.map((item) => <article key={item.id} style={{ borderTop: "1px solid var(--line)", padding: "22px 0" }}>
        <div style={{ display: "grid", gridTemplateColumns: "1fr auto", gap: 20, alignItems: "start" }}>
          <div><span className={`status-chip status-${item.status}`}>{item.status === "pass" ? <Check size={13} /> : item.status === "warn" ? <TriangleAlert size={13} /> : <X size={13} />}{item.status}</span><h3 style={{ margin: "10px 0 8px", fontSize: 21, letterSpacing: "-.03em" }}>{item.name}</h3></div>
          <strong style={{ fontSize: 24 }}>{item.score}<span style={{ color: "var(--muted)", fontSize: 13 }}>/{item.max}</span></strong>
        </div>
        <p className="prose-line" style={{ margin: "0 0 12px" }}>{item.summary}</p>
        <div className="meter" style={{ marginBottom: 15 }}><span style={{ width: `${item.score / item.max * 100}%`, background: item.status === "pass" ? "var(--green)" : item.status === "warn" ? "var(--amber)" : "var(--red)" }} /></div>
        {item.evidence.length > 0 && <div style={{ borderLeft: "1px solid var(--line-dark)", paddingLeft: 15, margin: "12px 0" }}>{item.evidence.map((line, index) => <p key={index} style={{ margin: "6px 0", fontSize: 12, lineHeight: 1.5, color: "#65645d" }}>“{line}”</p>)}</div>}
        <p style={{ fontSize: 13, lineHeight: 1.5, margin: "12px 0 0" }}><strong>Next edit:</strong> {item.fix}</p>
      </article>)}
    </div>}

    {tab === "improve" && <div style={{ marginTop: 18 }}>
      <p className="notice">Possible gain is the exact rubric headroom, not a promised score after editing. Bracketed text marks evidence you must supply; ATS·LAB never invents a metric or experience.</p>
      {report.improvements.map((item) => <details key={item.id} style={{ borderBottom: "1px solid var(--line)", padding: "20px 0" }}>
        <summary style={{ cursor: "pointer", display: "grid", gridTemplateColumns: "35px 1fr auto", gap: 15, alignItems: "start", listStyle: "none" }}><span className="micro" style={{ color: "var(--orange)" }}>{String(item.priority).padStart(2, "0")}</span><strong style={{ fontSize: 17 }}>{item.title}</strong>{item.possibleGain > 0 && <span className="tag">+{item.possibleGain} pts</span>}</summary>
        <div style={{ padding: "20px 0 0 50px" }}><p className="prose-line">{item.detail}</p>
          {item.before && <div style={{ marginTop: 16 }}><span className="micro">Observed line</span><p style={{ padding: 14, background: "rgba(154,65,65,.06)", color: "var(--red)", fontSize: 13, lineHeight: 1.55 }}>{item.before}</p></div>}
          {item.after && <div><span className="micro">Editing scaffold — verify brackets</span><p style={{ padding: 14, background: "rgba(25,118,78,.06)", color: "var(--green)", fontSize: 13, lineHeight: 1.55 }}>{item.after}</p></div>}
          {item.links.length > 0 && <div className="link-list">{item.links.map((link) => <a key={link.url} href={link.url} target="_blank" rel="noreferrer">{link.label} <ExternalLink size={11} style={{ display: "inline" }} /></a>)}</div>}
        </div>
      </details>)}
      <div className="notice" style={{ marginTop: 25 }}><strong>AI critique connector bay.</strong> The evidence report above works without an AI key. Provider configuration and data-handling controls live in <Link href="/settings" style={{ textDecoration: "underline" }}>AI settings</Link>; no AI-written recommendation is displayed when a provider is not configured.</div>
    </div>}

    {tab === "keywords" && <div style={{ marginTop: 24 }}>
      <div style={{ marginBottom: 28 }}><span className="eyebrow">Detected in your resume</span><div style={{ marginTop: 14 }}>{report.matchedSkills.length ? report.matchedSkills.map((skill) => <span className="tag tag-held" key={skill}>{skill}</span>) : <p className="prose-line">No indexed skill terms were detected. This does not prove you lack them; check the exact wording and evidence.</p>}</div></div>
      <div><span className="eyebrow">Posting terms not found</span><div style={{ marginTop: 14 }}>{report.missingSkills.length ? report.missingSkills.map((skill) => <span className="tag tag-gap" key={skill}>{skill}</span>) : <p className="prose-line">Every extracted posting term appears somewhere in the resume. Review whether each is supported by a concrete example.</p>}</div></div>
      <div className="divider" /><p className="prose-line">Keyword extraction uses the 27-skill graph first. If a posting contains none of those skills, the engine falls back to repeated high-signal terms from the posting and labels them here. Synonyms are matched only where defined in the open graph.</p>
      <Link href="/market" className="btn btn-dark" style={{ marginTop: 20 }}>Rank live roles with these skills</Link>
    </div>}
  </section>;
}
