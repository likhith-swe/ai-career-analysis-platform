import type { Metadata } from "next";
import Link from "next/link";
import { Check, ExternalLink, X } from "lucide-react";
import { PasswordSettingsCard } from "@/components/PasswordSettingsCard";
import { requirePageAuth } from "@/lib/auth";

export const metadata: Metadata = { title: "AI Connector Settings" };
export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const identity = await requirePageAuth();
  const configured = Boolean(process.env.GEMINI_API_KEY ?? process.env.GOOGLE_API_KEY);
  const model = process.env.GEMINI_MODEL ?? "gemini-2.5-flash";
  return <>
    <div className="page-pad page-intro"><div><span className="eyebrow">§ System — Account &amp; AI connector bay</span><h1 className="page-title">Account &amp; <em>model</em></h1></div><p className="page-copy">Manage your login password for PostgreSQL authentication and inspect the server-side Gemini video connector status.</p></div>
    <div className="page-pad" style={{ display: "grid", gridTemplateColumns: ".85fr 1.15fr", gap: "6vw", paddingTop: 45, paddingBottom: 70 }}>
      <section>
        <PasswordSettingsCard email={identity.user.email} />
        <span className="section-label">01 · Current connection</span><div style={{ borderTop: "1px solid var(--ink)", marginTop: 20, paddingTop: 25 }}><p className={`status-chip ${configured ? "status-pass" : "status-fail"}`} style={{ fontSize: 12 }}>{configured ? <Check size={16} /> : <X size={16} />}{configured ? "Server key detected" : "No server key detected"}</p><h2 style={{ fontSize: 34, letterSpacing: "-.04em", margin: "22px 0" }}>{configured ? "Full-video AI is armed." : "Local evidence remains available."}</h2><p className="prose-line">{configured ? `Video uploads will use ${model}. A provider failure returns the measured local report with the error recorded in limitations.` : "Until a key is added, video analysis reports audio levels, pauses, sampled-frame properties and any transcript you provide. Readiness remains N/M without content evidence."}</p><div className="divider" /><p className="micro">Resolved model</p><p style={{ fontSize: 20 }}>{model}</p><p className="micro">Accepted server variables</p><p style={{ fontFamily: "IBM Plex Mono", fontSize: 13 }}>GEMINI_API_KEY<br />GOOGLE_API_KEY<br />GEMINI_MODEL (optional)</p></div></section>
      <section><span className="section-label">02 · Provision & data contract</span><div style={{ marginTop: 20 }}>
        {[["01", "Create a restricted server key", "Use Google AI Studio to create a Gemini API key. Keep it in the deployment environment, never in NEXT_PUBLIC_* variables, source code or browser local storage."], ["02", "Set the environment", "Add GEMINI_API_KEY to the server environment. Optionally set GEMINI_MODEL to a video-capable model available to your key, then restart the production process."], ["03", "Run a real upload", "Open Video Lab and upload a short answer. The connector uses the documented resumable File API, waits for processing, and asks for timestamped structured JSON covering audio and visuals."], ["04", "Read provenance, not theatre", "The final report names its provider. If upload, processing or generation fails, ATS·LAB says so and returns only the real local/transcript analysis—never a fabricated AI review."]].map(([number, title, copy]) => <article key={number} style={{ display: "grid", gridTemplateColumns: "45px 1fr", gap: 15, borderTop: "1px solid var(--line)", padding: "22px 0" }}><span className="micro" style={{ color: "var(--orange)" }}>{number}</span><div><h3 style={{ margin: "0 0 10px", fontSize: 21 }}>{title}</h3><p className="prose-line" style={{ margin: 0 }}>{copy}</p></div></article>)}
        <div className="notice" style={{ marginTop: 20 }}><strong>Privacy boundary.</strong> Resume scans are deterministic and are not sent to Gemini. Video bytes are transmitted only when a key is configured and you choose analysis. ATS·LAB stores the resulting metrics, transcript and report, not the video bytes. Google may apply its own retention and data-use terms.</div>
        <div className="link-list" style={{ marginTop: 25 }}><a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer">Google AI Studio keys <ExternalLink size={12} /></a><a href="https://ai.google.dev/gemini-api/docs/video-understanding" target="_blank" rel="noreferrer">Video understanding contract <ExternalLink size={12} /></a><a href="https://ai.google.dev/gemini-api/docs/files" target="_blank" rel="noreferrer">Files API reference <ExternalLink size={12} /></a><a href="https://ai.google.dev/gemini-api/docs/data-logging" target="_blank" rel="noreferrer">API data-use terms <ExternalLink size={12} /></a></div>
        <Link href="/video" className="btn btn-dark" style={{ marginTop: 30 }}>Open video lab</Link>
      </div></section>
    </div>
    <style>{`@media(max-width:800px){.site-main>.page-pad:has(.status-chip){grid-template-columns:1fr!important}}`}</style>
  </>;
}
