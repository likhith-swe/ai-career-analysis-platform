"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Bookmark, BookmarkCheck, ExternalLink, RefreshCw, Search } from "lucide-react";
import { adjacency, resourcesFor, skillCategories, skillMap, skills } from "@/lib/skills";
import type { MarketRole } from "@/lib/types";

type Profile = { targetRole: string; skills: string[] };
type SavedRow = { roleId: string };

export function MarketWorkspace() {
  const [roles, setRoles] = useState<MarketRole[]>([]);
  const [profile, setProfile] = useState<Profile>({ targetRole: "", skills: [] });
  const [saved, setSaved] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [warning, setWarning] = useState("");
  const [fetchedAt, setFetchedAt] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [kind, setKind] = useState("All");
  const [view, setView] = useState<"roles" | "saved">("roles");
  const [minimumFit, setMinimumFit] = useState(0);
  const [visible, setVisible] = useState(12);
  const [toast, setToast] = useState("");
  const [targetInput, setTargetInput] = useState("");

  async function load(refresh = false) {
    if (refresh) setRefreshing(true); else setLoading(true);
    setError("");
    try {
      const response = await fetch(`/api/market${refresh ? "?refresh=1" : ""}`);
      const data = await response.json() as { roles?: MarketRole[]; profile?: Profile; fetchedAt?: string; warning?: string; error?: string };
      if (!response.ok) throw new Error(data.error ?? "Market data could not be loaded.");
      setRoles(data.roles ?? []); setProfile(data.profile ?? { targetRole: "", skills: [] }); setTargetInput(data.profile?.targetRole ?? ""); setFetchedAt(data.fetchedAt ?? null); setWarning(data.warning ?? "");
    } catch (loadError) { setError(loadError instanceof Error ? loadError.message : "Market data could not be loaded."); }
    finally { setLoading(false); setRefreshing(false); }
  }
  useEffect(() => {
    queueMicrotask(() => { void load(); });
    fetch("/api/saved-roles").then((response) => response.json()).then((data: { saved: SavedRow[] }) => setSaved(new Set(data.saved.map((item) => item.roleId)))).catch(() => undefined);
  }, []);
  useEffect(() => { if (!toast) return; const timer = setTimeout(() => setToast(""), 3500); return () => clearTimeout(timer); }, [toast]);

  async function updateSkills(next: string[]) {
    const previous = profile.skills;
    setProfile((current) => ({ ...current, skills: next }));
    const response = await fetch("/api/profile", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ skills: next }) });
    if (!response.ok) { setProfile((current) => ({ ...current, skills: previous })); setToast("Skill profile could not be saved."); return; }
    const marketResponse = await fetch("/api/market");
    const data = await marketResponse.json() as { roles: MarketRole[] };
    setRoles(data.roles ?? []);
  }
  function toggleSkill(skill: string) {
    const next = profile.skills.includes(skill) ? profile.skills.filter((item) => item !== skill) : [...profile.skills, skill];
    void updateSkills(next);
  }
  async function saveTarget() {
    const response = await fetch("/api/profile", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ targetRole: targetInput }) });
    if (response.ok) { setProfile((current) => ({ ...current, targetRole: targetInput })); setToast("Target role saved to your profile."); }
  }
  async function toggleSave(role: MarketRole) {
    const exists = saved.has(role.id);
    setSaved((current) => { const next = new Set(current); if (exists) next.delete(role.id); else next.add(role.id); return next; });
    const response = await fetch(exists ? `/api/saved-roles?roleId=${role.id}` : "/api/saved-roles", { method: exists ? "DELETE" : "POST", headers: { "Content-Type": "application/json" }, body: exists ? undefined : JSON.stringify({ role }) });
    if (!response.ok) {
      setSaved((current) => { const next = new Set(current); if (exists) next.add(role.id); else next.delete(role.id); return next; });
      setToast("Saved-role change failed. The previous state was restored.");
    } else setToast(exists ? "Role removed from your file." : "Role saved to your file.");
  }

  const demand = useMemo(() => {
    const counts = new Map(skills.map((skill) => [skill.name, roles.filter((role) => role.canonicalSkills.includes(skill.name)).length]));
    const max = Math.max(1, ...counts.values());
    return skills.map((skill) => {
      const count = counts.get(skill.name) ?? 0;
      const salaries = roles.filter((role) => role.canonicalSkills.includes(skill.name)).map((role) => {
        if (role.salaryAnnualMin && role.salaryAnnualMax) return (role.salaryAnnualMin + role.salaryAnnualMax) / 2;
        return role.salaryAnnualMin ?? role.salaryAnnualMax ?? null;
      }).filter((value): value is number => Boolean(value)).sort((a, b) => a - b);
      const median = salaries.length ? salaries.length % 2 ? salaries[(salaries.length - 1) / 2] : (salaries[salaries.length / 2 - 1] + salaries[salaries.length / 2]) / 2 : null;
      return { ...skill, count, index: Math.round(count / max * 100), median, adjacency: adjacency(skill.name, profile.skills) };
    });
  }, [roles, profile.skills]);

  const suggestions = useMemo(() => demand.filter((skill) => !profile.skills.includes(skill.name) && skill.count > 0).map((skill) => ({ ...skill, opportunity: Math.round(skill.index * .6 + skill.adjacency * .4) })).sort((a, b) => b.opportunity - a.opportunity).slice(0, 7), [demand, profile.skills]);

  const filteredRoles = useMemo(() => roles.filter((role) => {
    if (view === "saved" && !saved.has(role.id)) return false;
    if (kind !== "All" && role.kind !== kind) return false;
    if ((role.fit ?? 0) < minimumFit) return false;
    const haystack = `${role.title} ${role.company} ${role.location} ${role.skills.join(" ")}`.toLowerCase();
    return haystack.includes(search.toLowerCase());
  }), [roles, view, saved, kind, minimumFit, search]);

  return <>
    <div className="page-pad page-intro">
      <div><span className="eyebrow">§ Market — Fresher roles &amp; skill gap</span><h1 className="page-title">What to do <em>next</em></h1></div>
      <div><p className="page-copy">Live public Unstop fresher jobs (0–1 yr) and internships, ranked against the skills you actually hold. Demand is a count of this fetched set—not a forecast. Pay appears only when disclosed.</p><div style={{ display: "flex", gap: 14, alignItems: "center", marginTop: 18, flexWrap: "wrap" }}><button className="text-link" style={{ background: "none", borderTop: 0, borderLeft: 0, borderRight: 0 }} onClick={() => void load(true)} disabled={refreshing}><RefreshCw size={13} className={refreshing ? "animate-spin" : ""} />{refreshing ? "Reading Unstop fresher jobs…" : "Refresh fresher roles"}</button>{fetchedAt && <span className="micro">Fetched {new Date(fetchedAt).toLocaleString()}</span>}</div></div>
    </div>
    {warning && <div className="page-pad" style={{ paddingTop: 18 }}><p className="notice" style={{ margin: 0 }}>{warning}</p></div>}
    {error && <div className="page-pad" style={{ paddingTop: 18 }}><p className="notice error" style={{ margin: 0 }}>{error}</p></div>}

    <section className="page-pad section-grid" style={{ paddingTop: 35, paddingBottom: 50 }}>
      <aside className="section-aside"><span className="section-label">01 · Skill profile</span><h2 style={{ display: "flex", alignItems: "baseline", gap: 10 }}>{profile.skills.length}<span style={{ fontSize: 20, color: "var(--muted)" }}>/{skills.length}</span></h2><span className="eyebrow">Skills selected</span><div className="meter" style={{ margin: "24px 0" }}><span style={{ width: `${profile.skills.length / skills.length * 100}%` }} /></div><p>Saved to this profile and shared with Checker and Mock. Toggle only skills you can demonstrate.</p><button className="btn btn-small btn-quiet" onClick={() => void updateSkills([])}>Clear all</button><div style={{ marginTop: 35 }}><label className="field-label" htmlFor="market-target">Target role</label><input id="market-target" className="input" style={{ fontSize: 16 }} value={targetInput} onChange={(event) => setTargetInput(event.target.value)} placeholder="e.g. Frontend Engineer" /><button className="text-link" style={{ marginTop: 14, background: "none", borderTop: 0, borderLeft: 0, borderRight: 0 }} onClick={() => void saveTarget()}>Save target</button></div></aside>
      <div className="section-content" style={{ paddingLeft: "4vw" }}>{skillCategories.map((category) => <div key={category} style={{ marginBottom: 30 }}><span className="eyebrow">{category}</span><div style={{ borderTop: "1px solid var(--line)", paddingTop: 16, marginTop: 10 }}>{skills.filter((skill) => skill.category === category).map((skill) => <button key={skill.name} className={`tag tag-button ${profile.skills.includes(skill.name) ? "tag-dark" : ""}`} style={{ padding: "12px 15px", fontFamily: "Archivo Variable", textTransform: "none", fontSize: 15, letterSpacing: 0 }} onClick={() => toggleSkill(skill.name)}>{skill.name} <span className="micro" style={{ color: profile.skills.includes(skill.name) ? "var(--orange)" : "var(--muted)", marginLeft: 8 }}>{demand.find((item) => item.name === skill.name)?.count ?? 0}</span></button>)}</div></div>)}</div>
    </section>

    <section className="page-pad section-grid section-rule" style={{ paddingTop: 35, paddingBottom: 45 }}>
      <aside className="section-aside"><span className="section-label">02 · Next roles</span><h2>Ranked by<br />fit</h2><p>{roles.filter((role) => (role.fit ?? 0) >= 70).length} of {roles.length} readable roles sit at 70%+ match. Fit = 85% required coverage + additional and adjacent skill bonuses. Source links open the original Unstop listing.</p><div style={{ display: "flex", gap: 8, marginTop: 25 }}><button className={`btn btn-small ${view === "roles" ? "btn-dark" : ""}`} onClick={() => setView("roles")}>All roles</button><button className={`btn btn-small ${view === "saved" ? "btn-dark" : ""}`} onClick={() => setView("saved")}>Saved {saved.size}</button></div></aside>
      <div className="section-content" style={{ paddingLeft: "4vw" }}>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 170px 150px", gap: 15, marginBottom: 20 }}>
          <label style={{ position: "relative" }}><Search size={15} style={{ position: "absolute", top: 14, left: 0 }} /><input aria-label="Search roles" className="input" style={{ fontSize: 15, paddingLeft: 24 }} placeholder="Role, company, place, skill" value={search} onChange={(event) => { setSearch(event.target.value); setVisible(12); }} /></label>
          <select aria-label="Role type" className="select" value={kind} onChange={(event) => setKind(event.target.value)}><option>All</option><option>Full-time</option><option>Internship</option></select>
          <select aria-label="Minimum fit" className="select" value={minimumFit} onChange={(event) => setMinimumFit(Number(event.target.value))}><option value={0}>Any fit</option><option value={50}>50%+ fit</option><option value={70}>70%+ fit</option><option value={85}>85%+ fit</option></select>
        </div>
        <div className="table-head" style={{ gridTemplateColumns: "70px 1.25fr 1.2fr 150px", gap: 22 }}><span>Fit</span><span>Role</span><span>Required skills</span><span>Comp / source</span></div>
        {loading ? <div style={{ padding: "70px 0" }}><div className="loading-line" /><p className="eyebrow" style={{ marginTop: 20 }}>Reading public Unstop opportunities…</p></div> : filteredRoles.slice(0, visible).map((role) => <article className="data-row" key={role.id} style={{ gridTemplateColumns: "70px 1.25fr 1.2fr 150px", gap: 22, padding: "30px 0", alignItems: "start" }}>
          <div>{role.fit === undefined ? <span className="micro">Unranked</span> : <><strong className={role.fit >= 70 ? "score-good" : role.fit >= 45 ? "score-mid" : "score-low"} style={{ fontSize: 38 }}>{role.fit}</strong><span className="micro" style={{ display: "block" }}>%</span><div className="meter" style={{ width: 48, marginTop: 10 }}><span style={{ width: `${role.fit}%` }} /></div></>}</div>
          <div><h3 style={{ margin: "0 0 10px", fontSize: 23, lineHeight: 1.05, letterSpacing: "-.035em" }}>{role.title}</h3><p style={{ margin: "0 0 12px", color: "#66655e" }}>{role.company} · {role.kind}</p><p className="micro">{role.location}{role.deadline ? ` · Apply by ${new Date(role.deadline).toLocaleDateString()}` : ""}</p><p className="prose-line" style={{ fontSize: 13, maxHeight: 88, overflow: "hidden" }}>{role.description}</p></div>
          <div>{role.skills.length ? role.skills.slice(0, 9).map((skill) => <span key={skill} className={`tag ${role.covered?.includes(skill) ? "tag-held" : "tag-gap"}`}>{skill}</span>) : <span className="micro">No structured skills disclosed</span>}{role.gaps && role.gaps.length > 0 && <p className="prose-line" style={{ fontSize: 12 }}>Gap: {role.gaps.slice(0, 5).join(", ")}</p>}</div>
          <div><p style={{ margin: "0 0 18px", fontSize: 15 }}>{role.salary ?? "Not disclosed"}</p><div style={{ display: "flex", gap: 8 }}><a className="btn btn-small btn-dark" href={role.url} target="_blank" rel="noreferrer">Unstop <ExternalLink size={12} /></a><button className="btn btn-small" aria-label={saved.has(role.id) ? "Unsave role" : "Save role"} onClick={() => void toggleSave(role)}>{saved.has(role.id) ? <BookmarkCheck size={14} /> : <Bookmark size={14} />}</button></div></div>
        </article>)}
        {!loading && filteredRoles.length === 0 && <div style={{ padding: "45px 0" }}><p className="page-copy" style={{ fontSize: 18 }}>{roles.length === 0 ? "No cached fresher roles are available and the live source did not return readable data. No demonstration listings have been inserted." : "No fresher roles match these filters. Clear the search, lower the fit threshold or switch views."}</p>{roles.length === 0 && <a href="https://unstop.com/jobs?usertype=fresher" className="btn btn-dark" target="_blank" rel="noreferrer">Browse Unstop fresher jobs <ExternalLink size={14} /></a>}</div>}
        {visible < filteredRoles.length && <button className="btn" style={{ margin: "28px 0" }} onClick={() => setVisible((count) => count + 12)}>Show 12 more of {filteredRoles.length}</button>}
      </div>
    </section>

    <section className="page-pad section-grid section-rule" style={{ paddingTop: 35, paddingBottom: 50 }}>
      <aside className="section-aside"><span className="section-label">03 · Skill gap</span><h2>Learn<br /><em>this</em><br />next</h2><p>Opportunity = 60% observed demand in this listing set + 40% adjacency to skills you hold. Each row includes the official reference, guided practice and Unstop role/course searches.</p></aside>
      <div className="section-content" style={{ paddingLeft: "4vw" }}>{suggestions.length ? suggestions.map((skill, index) => <article className="data-row" key={skill.name} style={{ gridTemplateColumns: "45px 1fr 1fr", gap: 25, padding: "27px 0" }}><span className="micro" style={{ color: "var(--orange)", fontSize: 12 }}>{String(index + 1).padStart(2, "0")}</span><div><h3 style={{ margin: 0, fontSize: 25 }}>{skill.name}</h3><p className="micro">{skill.category} · {skill.count} observed listings · Adjacency {skill.adjacency}%</p><p className="prose-line" style={{ fontSize: 13 }}>{skill.outcome}</p></div><div><span className="eyebrow">Opportunity {skill.opportunity}</span><div className="meter orange" style={{ margin: "12px 0 18px" }}><span style={{ width: `${skill.opportunity}%` }} /></div><div className="link-list">{resourcesFor(skill.name).map((link) => <a key={link.url} href={link.url} target="_blank" rel="noreferrer">{link.label} ↗</a>)}</div></div></article>) : <p className="page-copy" style={{ fontSize: 18 }}>Select at least one skill and load a listing set to calculate adjacency. No generic learning recommendations are substituted.</p>}</div>
    </section>

    <section className="page-pad section-grid section-rule" style={{ paddingTop: 35, paddingBottom: 65 }}>
      <aside className="section-aside"><span className="section-label">04 · Demand ledger</span><h2>The whole<br />index</h2><p>27 skills read against the currently cached roles. Index = listings mentioning the skill ÷ the most frequent skill count × 100. Median pay uses annualised disclosed ranges only.</p></aside>
      <div className="section-content" style={{ paddingLeft: "4vw" }}><div className="table-head" style={{ gridTemplateColumns: "1fr 1.2fr 100px 140px", gap: 20 }}><span>Skill</span><span>Demand index</span><span>Listings</span><span>Median disclosed pay</span></div>{demand.map((skill) => <div className="data-row" key={skill.name} style={{ gridTemplateColumns: "1fr 1.2fr 100px 140px", gap: 20, padding: "18px 0", alignItems: "center" }}><div><strong>{skill.name}</strong>{profile.skills.includes(skill.name) && <span className="micro" style={{ color: "var(--orange)", marginLeft: 9 }}>Held</span>}</div><div style={{ display: "flex", alignItems: "center", gap: 14 }}><div className="meter" style={{ flex: 1 }}><span style={{ width: `${skill.index}%` }} /></div><span>{skill.index}</span></div><span className="micro">{skill.count}</span><span style={{ fontSize: 13 }}>{skill.median ? `₹${(skill.median / 100000).toFixed(1)} LPA` : "Not disclosed"}</span></div>)}</div>
    </section>
    {toast && <div className="toast">{toast}</div>}
    <style>{`@media(max-width:1000px){.site-main .section-content>div[style*="grid-template-columns: 1fr 170px"]{grid-template-columns:1fr!important}}`}</style>
  </>;
}
