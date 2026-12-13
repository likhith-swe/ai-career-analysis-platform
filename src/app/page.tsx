import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { HeroField } from "@/components/HeroField";
import { getIdentity } from "@/lib/auth";
import { skills } from "@/lib/skills";

export const dynamic = "force-dynamic";

const rubric = [
  ["01", "Contactability", "Email, phone, LinkedIn URL and a city line, read from the document header.", "Any routing field missing—nothing for the recruiter to click.", "10"],
  ["02", "Required sections", "Experience, education, skills and summary headings a parser can label.", "A section with no recognisable heading is dropped from the search index.", "12"],
  ["03", "Keyword match vs posting", "Every recognised skill and high-signal term in the posting, checked against your evidence.", "Skills the posting names that never appear in your resume.", "25"],
  ["04", "Parseability", "Single column, plain glyphs, no pipe tables, no multi-column spacing, sane lines.", "Tables, column spacing and emoji shatter field extraction.", "15"],
  ["05", "Quantified impact", "Distinct figures—%, ₹, counts, durations and multipliers—inside outcome bullets.", "Claims of impact with no measured result to support them.", "12"],
  ["06", "Action-verb strength", "Strong outcome-led openers on bullets; no ‘responsible for’ duty lists.", "Passive constructions read as duties, not outcomes.", "10"],
  ["07", "Length & density", "450–850 words, six or more useful bullets and enough evidence per claim.", "Under 250 or over 1,250 words—both thin in different ways.", "8"],
  ["08", "Filler & voice", "Cliché phrases, first-person clutter and passive markers found in the final pass.", "‘Team player’ surviving into the submitted file.", "8"],
];

const procedure = [
  ["01", "Upload the two documents", "Your resume as PDF, DOCX or plain text, beside the posting you are actually applying to. Extraction failures are reported, never replaced with a sample score."],
  ["02", "Eight criteria run in order", "Contact, sections, keywords, parseability, impact, verbs, length and voice. Each returns a score, a status and the exact line it judged."],
  ["03", "Take the evidence to rehearsal", "Matched skills flow into your profile. Live Unstop fresher jobs and internships rank by fit, then a role-specific mock and video review turn the gaps into deliberate practice."],
];

export default async function HomePage() {
  const identity = await getIdentity();
  if (!identity.userId) {
    redirect("/signin");
  }
  return <>
    <section className="hero-stage page-pad">
      <HeroField />
      <div className="hero-head">
        <div style={{ display: "flex", justifyContent: "space-between", gap: 20, borderBottom: "1px solid var(--line)", paddingBottom: 14 }} className="hero-copy">
          <span className="eyebrow">ATS score checker · Fresher &amp; internship focus</span>
          <span className="eyebrow">Rubric rev 3.0 — 08 criteria / 100 pts</span>
          <span className="status-chip" style={{ color: "var(--orange)" }}><span className="live-dot" /> Ready</span>
        </div>
        <h1 className="hero-title">
          <span className="hero-line"><span>Past the</span></span>
          <span className="hero-line"><span><em>machine</em></span></span>
          <span className="hero-line"><span>that reads</span></span>
          <span className="hero-line"><span>your resume.</span></span>
        </h1>
      </div>
      <div className="hero-lower">
        <p className="hero-copy">Upload a resume and compare it with a real job posting. The same eight weighted criteria commercial ATS graders charge for run against your text—and every judgement comes back with the offending phrase quoted, so you know exactly what to change.</p>
        <div className="hero-actions" style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
          <Link href="/checker" className="btn btn-dark">Run a scan <ArrowRight size={17} /></Link>
          <a href="#rubric" className="btn">Read the rubric</a>
        </div>
      </div>
      <div className="hero-stats">
        {[["08", "Graded criteria"], ["27", "Skills in the match graph"], ["100", "Points, fully accounted for"], ["0", "Scores invented for missing evidence"]].map(([value, label]) => <div className="hero-stat" key={label}><strong>{value}</strong><span>{label}</span></div>)}
      </div>
    </section>

    <section id="rubric" className="page-pad section-grid section-rule" style={{ paddingTop: 42, paddingBottom: 70 }}>
      <aside className="section-aside" data-reveal>
        <span className="section-label">§01 — Method</span>
        <h2>The rubric,<br />reverse<br /><em>engineered.</em></h2>
        <p>We inspected how commercial graders behave, extracted the rule each one applies, and rebuilt it in the open. Inspect → collect evidence → explain the rule. No black box, no vibes-based score.</p>
        <div className="divider" />
        <p>Weighted sum, 100 points. Each criterion returns score / max, a pass·warn·fail status, and up to three quoted lines as evidence.</p>
        <Link href="/checker" className="text-link" style={{ marginTop: 24 }}>Open the instrument <ArrowRight size={14} /></Link><br />
        <a className="text-link" style={{ marginTop: 22 }} href="https://github.com/NabilRFG12/Reverse-Engineer-anything" target="_blank" rel="noreferrer">Method: Reverse-Engineer-Anything <ArrowUpRight size={13} /></a>
      </aside>
      <div className="section-content" style={{ paddingLeft: "4vw" }}>
        <div className="table-head" style={{ gridTemplateColumns: "55px 1.05fr 1.45fr 1fr 45px", gap: 20 }}><span>Nº</span><span>Criterion</span><span>What it grades</span><span>Fails when</span><span>Pts</span></div>
        {rubric.map(([number, name, grades, fails, points]) => <div className="data-row" data-reveal key={number} style={{ gridTemplateColumns: "55px 1.05fr 1.45fr 1fr 45px", gap: 20, padding: "28px 0", alignItems: "start" }}>
          <span className="micro" style={{ color: "var(--orange)", fontSize: 12 }}>{number}</span>
          <h3 style={{ margin: 0, fontSize: 23, lineHeight: 1.05, letterSpacing: "-.035em" }}>{name}</h3>
          <p className="prose-line" style={{ margin: 0 }}>{grades}</p>
          <p style={{ margin: 0, color: "var(--red)", fontSize: 14, lineHeight: 1.45 }}>{fails}</p>
          <strong style={{ fontSize: 18 }}>{points}</strong>
        </div>)}
      </div>
    </section>

    <section className="section-rule page-pad" style={{ paddingTop: 40, paddingBottom: 65 }}>
      <div style={{ display: "flex", justifyContent: "space-between" }}><span className="section-label">§02 — Procedure</span><span className="section-label">Three moves</span></div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", marginTop: 60 }} className="procedure-grid">
        {procedure.map(([number, title, copy], index) => <article key={number} data-converge={index} style={{ padding: "35px 4vw 35px 0", marginRight: index < 2 ? "4vw" : 0, borderRight: index < 2 ? "1px solid var(--line)" : 0 }}>
          <span className="micro" style={{ color: "var(--orange)", fontSize: 12 }}>{number}</span>
          <h3 style={{ fontSize: "clamp(24px,2.2vw,35px)", letterSpacing: "-.045em", lineHeight: 1.05, margin: "28px 0 20px" }}>{title}</h3>
          <p className="prose-line">{copy}</p>
        </article>)}
      </div>
    </section>

    <section className="section-rule" style={{ overflow: "hidden", padding: "24px 0" }}>
      <div className="page-pad" style={{ display: "flex", justifyContent: "space-between", marginBottom: 22 }}><span className="section-label">§03 — Live skill graph</span><Link href="/market" className="section-label">Open market ↗</Link></div>
      <div style={{ display: "flex", width: "max-content", animation: "market-scroll 55s linear infinite" }}>
        {[...skills, ...skills].map((skill, index) => <Link href={`/market?skill=${encodeURIComponent(skill.name)}`} key={`${skill.name}-${index}`} style={{ display: "flex", alignItems: "baseline", gap: 10, padding: "0 25px", whiteSpace: "nowrap" }}><strong style={{ fontSize: 20 }}>{skill.name}</strong><span className="micro" style={{ color: "var(--orange)" }}>{skill.category}</span></Link>)}
      </div>
    </section>

    <section className="page-pad section-rule" style={{ paddingTop: 55, paddingBottom: 65 }}>
      <span className="section-label">§04 — Beyond the parse</span>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 0, marginTop: 35 }} className="procedure-grid">
        {[
          ["Live market", "Rank current public Unstop jobs and internships against the skills extracted from your own resume. Demand counts come only from the fetched listing set.", "/market", "Find next roles"],
          ["Mock room", "Answer role-aware technical, behavioural and situational prompts. Every response is timed, saved and graded for relevance, STAR structure, ownership and evidence.", "/interview", "Enter mock room"],
          ["Video lab", "Upload or record an answer. Measure audio pauses, recording levels and frame quality locally; add a transcript or connect Gemini for full-video content review.", "/video", "Analyse a video"],
        ].map(([title, copy, href, cta]) => <article data-reveal key={title} style={{ borderTop: "1px solid var(--ink)", padding: "26px 3vw 10px 0", marginRight: "3vw" }}><h3 style={{ fontSize: 34, letterSpacing: "-.05em", margin: "0 0 18px" }}>{title}</h3><p className="prose-line" style={{ minHeight: 120 }}>{copy}</p><Link href={href} className="text-link">{cta} <ArrowRight size={13} /></Link></article>)}
      </div>
    </section>

    <section className="page-pad section-rule" style={{ paddingTop: 60, paddingBottom: 70 }} data-reveal>
      <span className="section-label">§05 — Start</span>
      <h2 className="display" style={{ margin: "45px 0", fontSize: "clamp(52px,8.7vw,145px)" }}>Grade it before <em>they</em> do.</h2>
      <div style={{ display: "flex", gap: 14, flexWrap: "wrap" }}><Link href="/checker" className="btn btn-orange">Run a scan <ArrowRight size={17} /></Link><Link href="/signup" className="btn">Create an account</Link></div>
    </section>

    <footer className="page-pad section-rule" style={{ paddingTop: 38, paddingBottom: 45, display: "grid", gridTemplateColumns: "1fr auto", gap: 35 }}>
      <div><p className="eyebrow">ATS LAB · REV 3.0 · BUILT ON THE OPEN WEB</p><p className="prose-line" style={{ maxWidth: 720 }}>Rubric rebuilt through evidence-first inspection, in the discipline of REA. Unstop is read as a public opportunity source with fetched timestamps. Resume grading is deterministic. AI reviews, when configured, are advisory and labelled separately; missing evidence is never replaced with fabricated numbers.</p><p className="micro" style={{ marginTop: 14 }}>Made by <strong>Likhith S</strong> · B.Tech CSE (Full-Stack &amp; AI), Alliance University, Bengaluru · <a className="text-link" href="https://github.com/likhith-swe" target="_blank" rel="noreferrer">GitHub</a> · <a className="text-link" href="https://linkedin.com/in/likhith-swe" target="_blank" rel="noreferrer">LinkedIn</a> · <a className="text-link" href="mailto:slikith660@gmail.com">slikith660@gmail.com</a></p></div>
      <div style={{ display: "flex", gap: 26, alignItems: "end", flexWrap: "wrap" }}><Link className="text-link" href="/checker">Checker</Link><Link className="text-link" href="/market">Market</Link><Link className="text-link" href="/settings">AI settings</Link><Link className="text-link" href="/admin">Admin</Link></div>
    </footer>
    <style>{`@keyframes market-scroll{to{transform:translateX(-50%)}}@media(max-width:800px){.procedure-grid{grid-template-columns:1fr!important}.procedure-grid article{border-right:0!important;border-bottom:1px solid var(--line);margin-right:0!important}.procedure-grid p{min-height:0!important}footer{grid-template-columns:1fr!important}}`}</style>
  </>;
}
