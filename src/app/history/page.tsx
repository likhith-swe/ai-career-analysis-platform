import type { Metadata } from "next";
import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { ArrowUpRight } from "lucide-react";
import { db } from "@/db";
import { mockSessions, savedRoles, scans, videoAnalyses } from "@/db/schema";
import { getIdentity } from "@/lib/auth";
import { readProfile } from "@/lib/profile";

export const metadata: Metadata = { title: "Your Evidence File" };
export const dynamic = "force-dynamic";

export default async function HistoryPage() {
  const identity = await getIdentity();
  const pending = identity.ownerKey === "guest:pending";
  const [profile, resumeHistory, videoHistory, mockHistory, roleHistory] = pending ? [null, [], [], [], []] : await Promise.all([
    readProfile(identity.ownerKey),
    db.select().from(scans).where(eq(scans.ownerKey, identity.ownerKey)).orderBy(desc(scans.createdAt)).limit(20),
    db.select().from(videoAnalyses).where(eq(videoAnalyses.ownerKey, identity.ownerKey)).orderBy(desc(videoAnalyses.createdAt)).limit(20),
    db.select().from(mockSessions).where(eq(mockSessions.ownerKey, identity.ownerKey)).orderBy(desc(mockSessions.createdAt)).limit(20),
    db.select().from(savedRoles).where(eq(savedRoles.ownerKey, identity.ownerKey)).orderBy(desc(savedRoles.createdAt)).limit(20),
  ]);
  const average = resumeHistory.length ? Math.round(resumeHistory.reduce((sum, item) => sum + item.score, 0) / resumeHistory.length) : null;
  return <>
    <div className="page-pad page-intro"><div><span className="eyebrow">§ Evidence file — Persistent work</span><h1 className="page-title">Your <em>record</em></h1></div><div><p className="page-copy">{identity.user ? `${identity.user.name} · ${identity.user.email}` : "Guest evidence file stored against this browser’s HTTP-only profile token. Create an account to carry it across devices."}</p>{!identity.user && <Link href="/signup" className="text-link" style={{ marginTop: 15 }}>Claim this work with an account <ArrowUpRight size={13} /></Link>}</div></div>
    <div className="page-pad" style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", borderBottom: "1px solid var(--ink)", paddingTop: 30, paddingBottom: 30 }}>{[[resumeHistory.length, "Resume scans"], [average === null ? "N/M" : average, "Average ATS score"], [mockHistory.length, "Mock interviews"], [videoHistory.length, "Video reviews"]].map(([value, label]) => <div key={label}><strong style={{ fontSize: 46, letterSpacing: "-.05em" }}>{value}</strong><span className="micro" style={{ display: "block" }}>{label}</span></div>)}</div>
    {profile && <div className="page-pad" style={{ paddingTop: 25, paddingBottom: 25, borderBottom: "1px solid var(--line)" }}><span className="eyebrow">Current target: {profile.targetRole || "not set"}</span><div style={{ marginTop: 12 }}>{profile.skills.length ? profile.skills.map((skill) => <span className="tag tag-held" key={skill}>{skill}</span>) : <span className="prose-line">No skills selected yet. Run Checker or use Market.</span>}</div></div>}
    <div className="page-pad" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "5vw", paddingTop: 40, paddingBottom: 65 }}>
      <section><span className="section-label">01 · Resume reports</span>{resumeHistory.length ? resumeHistory.map((item) => <Link href={`/checker?report=${item.id}`} key={item.id} style={{ display: "grid", gridTemplateColumns: "1fr auto", gap: 20, borderBottom: "1px solid var(--line)", padding: "20px 0" }}><div><strong>{item.targetRole}</strong><span className="micro" style={{ display: "block" }}>{new Date(item.createdAt).toLocaleString()} · {item.fileName}</span></div><span style={{ fontSize: 25 }}>{item.score}/100</span></Link>) : <Empty text="No resume scans filed yet." href="/checker" cta="Run your first scan" />}</section>
      <section><span className="section-label">02 · Mock interviews</span>{mockHistory.length ? mockHistory.map((item) => <Link href="/interview" key={item.id} style={{ display: "grid", gridTemplateColumns: "1fr auto", gap: 20, borderBottom: "1px solid var(--line)", padding: "20px 0" }}><div><strong>{item.targetRole}</strong><span className="micro" style={{ display: "block" }}>{item.questions.length} questions · {item.status.replace("_", " ")}</span></div><span>{item.report ? `${item.report.readiness}/100` : "Resume →"}</span></Link>) : <Empty text="No mock interviews filed yet." href="/interview" cta="Enter the mock room" />}</section>
      <section><span className="section-label">03 · Video reviews</span>{videoHistory.length ? videoHistory.map((item) => <Link href="/video" key={item.id} style={{ display: "grid", gridTemplateColumns: "1fr auto", gap: 20, borderBottom: "1px solid var(--line)", padding: "20px 0" }}><div><strong>{item.targetRole}</strong><span className="micro" style={{ display: "block" }}>{item.fileName} · {item.provider}</span></div><span>{item.report.readiness ?? "N/M"}</span></Link>) : <Empty text="No video reports filed yet." href="/video" cta="Analyse an answer" />}</section>
      <section><span className="section-label">04 · Saved Unstop roles</span>{roleHistory.length ? roleHistory.map((item) => <a href={item.payload.url} target="_blank" rel="noreferrer" key={item.id} style={{ display: "grid", gridTemplateColumns: "1fr auto", gap: 20, borderBottom: "1px solid var(--line)", padding: "20px 0" }}><div><strong>{item.payload.title}</strong><span className="micro" style={{ display: "block" }}>{item.payload.company} · {item.payload.location}</span></div><ArrowUpRight size={16} /></a>) : <Empty text="No roles saved yet." href="/market" cta="Rank live roles" />}</section>
    </div>
    <style>{`@media(max-width:800px){.site-main>.page-pad:has(>section){grid-template-columns:1fr!important}}`}</style>
  </>;
}

function Empty({ text, href, cta }: { text: string; href: string; cta: string }) {
  return <div style={{ padding: "25px 0" }}><p className="prose-line">{text}</p><Link className="text-link" href={href}>{cta} <ArrowUpRight size={13} /></Link></div>;
}
