"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Database, Download, Loader2, Lock, RefreshCw, ShieldAlert, ShieldCheck, UserCheck } from "lucide-react";
import { authClient } from "@/lib/auth-client";
import type { AdminLoginRow, AdminOtpLog, AdminReportDelivery, AdminStudentReport, AdminUserSummary } from "@/lib/admin";

interface AdminOverviewResponse {
  storage: { database: string; tables: string[] };
  stats: {
    totalUsers: number;
    totalLogins: number;
    activeSessions: number;
    totalAssessments: number;
  };
  users: AdminUserSummary[];
  logins: AdminLoginRow[];
  otpLogs?: AdminOtpLog[];
  reports?: AdminStudentReport[];
  deliveries?: AdminReportDelivery[];
}

export function AdminPortal() {
  const router = useRouter();
  const [status, setStatus] = useState<"loading" | "unauthenticated" | "forbidden" | "authorized">("loading");
  const [currentEmail, setCurrentEmail] = useState("");
  const [data, setData] = useState<AdminOverviewResponse | null>(null);
  const [query, setQuery] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [roleBusyId, setRoleBusyId] = useState<string | null>(null);
  const [evalId, setEvalId] = useState<string | null>(null);
  const [evalStatus, setEvalStatus] = useState<string>("qualified");
  const [evalRec, setEvalRec] = useState<string>("Shortlisted");
  const [evalRemarks, setEvalRemarks] = useState<string>("");
  const [evalBusy, setEvalBusy] = useState(false);
  const [evalMessage, setEvalMessage] = useState("");
  const [error, setError] = useState("");

  const loadOverview = useCallback(async () => {
    setError("");
    try {
      const [meRes, adminRes] = await Promise.all([
        fetch("/api/auth/me", { cache: "no-store" }),
        fetch("/api/admin/logins", { cache: "no-store" }),
      ]);
      const me = (await meRes.json()) as { user?: { email?: string } | null };
      setCurrentEmail(me.user?.email ?? "");
      if (adminRes.status === 401) {
        setData(null);
        setStatus("unauthenticated");
        return;
      }
      if (adminRes.status === 403) {
        setData(null);
        setStatus("forbidden");
        return;
      }
      if (!adminRes.ok) {
        const body = (await adminRes.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error ?? "Failed to load admin records.");
      }
      const overview = (await adminRes.json()) as AdminOverviewResponse;
      setData(overview);
      setStatus("authorized");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load admin portal.");
      setStatus("unauthenticated");
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadOverview();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadOverview]);

  async function signInAdmin(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const result = await authClient.signIn.email({
        email: email.trim().toLowerCase(),
        password,
        callbackURL: "/admin",
      });
      if (result.error) {
        throw new Error(result.error.message ?? "Invalid email or password.");
      }
      await loadOverview();
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Admin sign-in failed.");
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    setBusy(true);
    await authClient.signOut().catch(() => undefined);
    setData(null);
    setStatus("unauthenticated");
    setCurrentEmail("");
    setBusy(false);
    router.refresh();
  }

  async function toggleAdminRole(target: AdminUserSummary) {
    setRoleBusyId(target.id);
    setError("");
    try {
      const nextRole = target.isAdmin ? "user" : "admin";
      const response = await fetch("/api/admin/logins", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targetUserId: target.id, role: nextRole }),
      });
      const payload = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(payload.error ?? "Could not update user role.");
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update user role.");
    } finally {
      setRoleBusyId(null);
    }
  }

  function openEvalEditor(rep: AdminStudentReport) {
    if (evalId === rep.id) {
      setEvalId(null);
      return;
    }
    setEvalId(rep.id);
    setEvalStatus(rep.qualificationStatus ?? "qualified");
    setEvalRec(rep.recommendation ?? "Shortlisted");
    setEvalRemarks(rep.evaluatorRemarks ?? "");
    setEvalMessage("");
    setError("");
  }

  async function saveEvaluation(reportId: string, resendEmail: boolean) {
    setEvalBusy(true);
    setEvalMessage("");
    setError("");
    try {
      const response = await fetch(`/api/admin/video/${reportId}/evaluate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          qualificationStatus: evalStatus,
          recommendation: evalRec,
          evaluatorRemarks: evalRemarks,
          resendEmail,
        }),
      });
      const payload = (await response.json()) as {
        error?: string;
        emailDelivery?: { status: string; recipientSummary: string } | null;
      };
      if (!response.ok) throw new Error(payload.error ?? "Could not save evaluation.");
      setEvalMessage(
        resendEmail && payload.emailDelivery
          ? `Saved remarks and emailed updated DOCX (${payload.emailDelivery.status}: ${payload.emailDelivery.recipientSummary}).`
          : "Saved faculty evaluation remarks to PostgreSQL.",
      );
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save evaluation.");
    } finally {
      setEvalBusy(false);
    }
  }

  const normalizedQuery = query.trim().toLowerCase();
  const filteredUsers = useMemo(() => {
    if (!data) return [];
    if (!normalizedQuery) return data.users;
    return data.users.filter(
      (u) =>
        u.name.toLowerCase().includes(normalizedQuery) ||
        u.email.toLowerCase().includes(normalizedQuery) ||
        u.targetRole.toLowerCase().includes(normalizedQuery) ||
        u.providers.some((p) => p.toLowerCase().includes(normalizedQuery)),
    );
  }, [data, normalizedQuery]);

  const filteredLogins = useMemo(() => {
    if (!data) return [];
    if (!normalizedQuery) return data.logins;
    return data.logins.filter(
      (row) =>
        row.name.toLowerCase().includes(normalizedQuery) ||
        row.email.toLowerCase().includes(normalizedQuery) ||
        row.provider.toLowerCase().includes(normalizedQuery) ||
        row.targetRole.toLowerCase().includes(normalizedQuery),
    );
  }, [data, normalizedQuery]);

  const csvHref = `/api/admin/logins?format=csv${normalizedQuery ? `&q=${encodeURIComponent(normalizedQuery)}` : ""}`;
  const reportsCsvHref = `/api/admin/logins?format=reports-csv${normalizedQuery ? `&q=${encodeURIComponent(normalizedQuery)}` : ""}`;

  if (status === "loading") {
    return (
      <div className="page-pad" style={{ paddingTop: 64, paddingBottom: 80 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <Loader2 size={18} className="animate-spin" color="var(--orange)" />
          <span className="eyebrow">Verifying administrator session…</span>
        </div>
      </div>
    );
  }

  if (status === "unauthenticated") {
    return (
      <div className="page-pad" style={{ maxWidth: 640, paddingTop: 56, paddingBottom: 80 }}>
        <span className="eyebrow" style={{ color: "var(--orange)" }}>§ Restricted · Administrator Access Only</span>
        <h1 className="page-title" style={{ marginTop: 14 }}>
          Admin <em>login</em>
        </h1>
        <p className="page-copy" style={{ marginBottom: 28 }}>
          Sign in with an administrator account to inspect registered users, login timestamps stored in Neon PostgreSQL, and download the logins CSV report.
        </p>

        <form onSubmit={signInAdmin} style={{ padding: 26, border: "1px solid var(--ink)", background: "rgba(25,25,22,.025)" }}>
          <div className="field">
            <label className="field-label" htmlFor="admin-email">Administrator email</label>
            <input
              id="admin-email"
              className="input"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@domain.com"
              disabled={busy}
            />
          </div>
          <div className="field">
            <label className="field-label" htmlFor="admin-password">Password</label>
            <input
              id="admin-password"
              className="input"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              disabled={busy}
            />
          </div>
          {error && <p className="notice error" role="alert" style={{ marginBottom: 16 }}>{error}</p>}
          <button type="submit" className="btn btn-dark" style={{ width: "100%" }} disabled={busy}>
            {busy ? <Loader2 size={15} className="animate-spin" /> : <Lock size={15} />}
            {busy ? "Signing in…" : "Sign in to admin portal"}
            <ArrowRight size={15} />
          </button>
        </form>
      </div>
    );
  }

  if (status === "forbidden") {
    return (
      <div className="page-pad" style={{ maxWidth: 680, paddingTop: 56, paddingBottom: 80 }}>
        <span className="eyebrow" style={{ color: "var(--red)" }}>§ Access Denied · Admin Only</span>
        <h1 className="page-title" style={{ marginTop: 14 }}>
          Restricted <em>portal</em>
        </h1>
        <div className="notice error" role="alert" style={{ marginTop: 20, marginBottom: 24 }}>
          <ShieldAlert size={16} style={{ display: "inline", marginRight: 8 }} />
          Signed in as <strong>{currentEmail || "non-admin account"}</strong>, which does not have administrator permissions. Only admin accounts can view login telemetry and export user CSV files.
        </div>
        <button type="button" className="btn btn-dark" onClick={() => void signOut()} disabled={busy}>
          Sign out &amp; switch to admin account
        </button>
      </div>
    );
  }

  return (
    <>
      <div className="page-pad page-intro">
        <div>
          <span className="eyebrow" style={{ color: "var(--green)" }}>
            <ShieldCheck size={12} style={{ display: "inline", marginRight: 6 }} />
            Admin portal · {currentEmail}
          </span>
          <h1 className="page-title">
            Login <em>registry</em>
          </h1>
        </div>
        <div>
          <p className="page-copy">
            All accounts and sign-in events are persisted in <strong>{data?.storage.database ?? "Neon PostgreSQL"}</strong> across{" "}
            <code>{data?.storage.tables.join(", ")}</code>.
          </p>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 18 }}>
            <a href={csvHref} download className="btn btn-orange">
              <Download size={15} /> Export logins CSV
            </a>
            <a href={reportsCsvHref} download className="btn btn-dark">
              <Download size={15} /> Export student reports CSV
            </a>
            <button type="button" className="btn" onClick={() => void loadOverview()} disabled={busy}>
              <RefreshCw size={14} /> Refresh
            </button>
            <button type="button" className="btn btn-quiet" onClick={() => void signOut()} disabled={busy}>
              Sign out
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div className="page-pad" style={{ paddingTop: 16 }}>
          <p className="notice error" role="alert">{error}</p>
        </div>
      )}

      {data && (
        <div className="page-pad" style={{ paddingTop: 32, paddingBottom: 70 }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 16, marginBottom: 34 }}>
            {[
              ["Total accounts", data.stats.totalUsers],
              ["Logins recorded till date", data.stats.totalLogins],
              ["Active sessions", data.stats.activeSessions],
              ["Assessments run", data.stats.totalAssessments],
            ].map(([label, value]) => (
              <div key={String(label)} style={{ padding: 20, border: "1px solid var(--ink)", background: "rgba(25,25,22,.025)" }}>
                <span className="micro">{label}</span>
                <strong style={{ display: "block", fontSize: 34, lineHeight: 1.1, marginTop: 8 }}>{value}</strong>
              </div>
            ))}
          </div>

          <div className="notice" style={{ marginBottom: 28, display: "flex", alignItems: "center", gap: 12 }}>
            <Database size={16} />
            <span>
              <strong>Storage location:</strong> PostgreSQL database (<code>user</code>, <code>session</code>, <code>account</code>, and permanent audit table <code>login_events</code>). Historical accounts + sessions and every new sign-in are included in both tables and the CSV download.
            </span>
          </div>

          <div className="field" style={{ maxWidth: 420, marginBottom: 28 }}>
            <label className="field-label" htmlFor="admin-search">Filter accounts &amp; logins</label>
            <input
              id="admin-search"
              className="input"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search name, email, provider, or role…"
            />
          </div>

          <section style={{ marginBottom: 48 }}>
            <span className="section-label">01 · Accounts till now ({filteredUsers.length})</span>
            <div style={{ overflowX: "auto", marginTop: 14 }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13, textAlign: "left" }}>
                <thead>
                  <tr style={{ borderBottom: "1px solid var(--ink)" }}>
                    <th style={{ padding: "12px 10px 12px 0" }}>Name &amp; Email</th>
                    <th style={{ padding: 10 }}>Role</th>
                    <th style={{ padding: 10 }}>Verified</th>
                    <th style={{ padding: 10 }}>Providers</th>
                    <th style={{ padding: 10 }}>Target Role</th>
                    <th style={{ padding: 10 }}>Scans / Mocks / Video</th>
                    <th style={{ padding: 10 }}>Scores (R / M / V)</th>
                    <th style={{ padding: 10 }}>Logins</th>
                    <th style={{ padding: 10 }}>Last Login</th>
                    <th style={{ padding: "10px 0 10px 10px" }}>Access</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredUsers.map((item) => (
                    <tr key={item.id} style={{ borderBottom: "1px solid var(--line)" }}>
                      <td style={{ padding: "14px 10px 14px 0" }}>
                        <strong>{item.name}</strong>
                        <span className="micro" style={{ display: "block" }}>{item.email}</span>
                      </td>
                      <td style={{ padding: 10 }}>
                        <span className="micro" style={{ color: item.isAdmin ? "var(--orange)" : "var(--ink)", fontWeight: 700 }}>
                          {item.isAdmin ? "ADMIN" : "USER"}
                        </span>
                      </td>
                      <td style={{ padding: 10 }}>
                        <span
                          className="micro"
                          style={{
                            color: item.otpVerified
                              ? "var(--green)"
                              : item.verificationLabel === "Legacy Admin"
                                ? "var(--ink)"
                                : "var(--orange)",
                            fontWeight: item.otpVerified ? 700 : 500,
                          }}
                        >
                          {item.verificationLabel}
                        </span>
                      </td>
                      <td style={{ padding: 10 }}>{item.providers.join(", ")}</td>
                      <td style={{ padding: 10 }}>{item.targetRole || "—"}</td>
                      <td style={{ padding: 10 }}>
                        {item.scansCount} / {item.mocksCount} / {item.videosCount}
                      </td>
                      <td style={{ padding: 10, whiteSpace: "nowrap" }}>
                        {item.latestResumeScore ?? "—"} / {item.latestMockScore ?? "—"} / {item.latestVideoScore ?? "—"}
                      </td>
                      <td style={{ padding: 10 }}>{item.loginCount}</td>
                      <td style={{ padding: 10 }}>
                        {new Date(item.lastLoginAt).toLocaleString()}
                      </td>
                      <td style={{ padding: "10px 0 10px 10px" }}>
                        <button
                          type="button"
                          className="btn btn-small"
                          disabled={roleBusyId === item.id}
                          onClick={() => void toggleAdminRole(item)}
                        >
                          <UserCheck size={12} /> {item.isAdmin ? "Set User" : "Make Admin"}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section style={{ marginBottom: 48 }}>
            <span className="section-label">02 · Login activity till date ({filteredLogins.length})</span>
            <div style={{ overflowX: "auto", marginTop: 14 }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13, textAlign: "left" }}>
                <thead>
                  <tr style={{ borderBottom: "1px solid var(--ink)" }}>
                    <th style={{ padding: "12px 10px 12px 0" }}>Logged In At</th>
                    <th style={{ padding: 10 }}>Type</th>
                    <th style={{ padding: 10 }}>Name &amp; Email</th>
                    <th style={{ padding: 10 }}>Provider</th>
                    <th style={{ padding: 10 }}>IP</th>
                    <th style={{ padding: "10px 0 10px 10px" }}>Browser / Agent</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredLogins.map((row) => (
                    <tr key={row.id} style={{ borderBottom: "1px solid var(--line)" }}>
                      <td style={{ padding: "12px 10px 12px 0", whiteSpace: "nowrap" }}>
                        {new Date(row.loggedInAt).toLocaleString()}
                      </td>
                      <td style={{ padding: 10 }}>
                        <span className="micro">{row.recordType}</span>
                      </td>
                      <td style={{ padding: 10 }}>
                        <strong>{row.name || row.email}</strong>
                        <span className="micro" style={{ display: "block" }}>{row.email}</span>
                      </td>
                      <td style={{ padding: 10 }}>{row.provider}</td>
                      <td style={{ padding: 10 }}>{row.ipAddress || "—"}</td>
                      <td style={{ padding: "12px 0 12px 10px", maxWidth: 260, overflowWrap: "anywhere" }}>
                        <span className="micro">{row.userAgent ? row.userAgent.slice(0, 90) : "—"}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section>
            <span className="section-label">03 · Email OTP audit log ({data.otpLogs?.length ?? 0})</span>
            {data.otpLogs && data.otpLogs.length > 0 ? (
              <div style={{ overflowX: "auto", marginTop: 14 }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13, textAlign: "left" }}>
                  <thead>
                    <tr style={{ borderBottom: "1px solid var(--ink)" }}>
                      <th style={{ padding: "12px 10px 12px 0" }}>Sent At</th>
                      <th style={{ padding: 10 }}>Email</th>
                      <th style={{ padding: 10 }}>Purpose</th>
                      <th style={{ padding: 10 }}>Status</th>
                      <th style={{ padding: 10 }}>Delivery</th>
                      <th style={{ padding: "10px 0 10px 10px" }}>Verified At / Note</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.otpLogs.map((otp) => (
                      <tr key={otp.id} style={{ borderBottom: "1px solid var(--line)" }}>
                        <td style={{ padding: "12px 10px 12px 0", whiteSpace: "nowrap" }}>
                          {new Date(otp.createdAt).toLocaleString()}
                        </td>
                        <td style={{ padding: 10 }}>{otp.email}</td>
                        <td style={{ padding: 10 }}>{otp.purpose}</td>
                        <td style={{ padding: 10 }}>
                          <span
                            className="micro"
                            style={{
                              color:
                                otp.status === "verified"
                                  ? "var(--green)"
                                  : otp.status === "failed"
                                    ? "var(--red)"
                                    : "var(--orange)",
                            }}
                          >
                            {otp.status.toUpperCase()}
                          </span>
                        </td>
                        <td style={{ padding: 10 }}>{otp.deliveryProvider}</td>
                        <td style={{ padding: "12px 0 12px 10px" }}>
                          {otp.verifiedAt ? new Date(otp.verifiedAt).toLocaleString() : otp.errorMessage || "Awaiting code"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="prose-line" style={{ marginTop: 14 }}>
                No Email OTP events recorded yet. OTP verification logs are persisted in PostgreSQL (`email_otp_logs`).
              </p>
            )}
          </section>

          <section style={{ marginTop: 48 }}>
            <span className="section-label">04 · Complete student reports ({data.reports?.length ?? 0})</span>
            {data.reports && data.reports.length > 0 ? (
              <div style={{ overflowX: "auto", marginTop: 14 }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13, textAlign: "left" }}>
                  <thead>
                    <tr style={{ borderBottom: "1px solid var(--ink)" }}>
                      <th style={{ padding: "12px 10px 12px 0" }}>Submitted</th>
                      <th style={{ padding: 10 }}>Student</th>
                      <th style={{ padding: 10 }}>Type</th>
                      <th style={{ padding: 10 }}>Target Role</th>
                      <th style={{ padding: 10 }}>Score &amp; Status</th>
                      <th style={{ padding: 10 }}>Summary &amp; Details</th>
                      <th style={{ padding: "10px 0 10px 10px" }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.reports.map((rep) => (
                      <tr key={rep.id} style={{ borderBottom: "1px solid var(--line)" }}>
                        <td style={{ padding: "12px 10px 12px 0", whiteSpace: "nowrap" }}>
                          {new Date(rep.createdAt).toLocaleString()}
                        </td>
                        <td style={{ padding: 10 }}>
                          <strong>{rep.studentName}</strong>
                          <span className="micro" style={{ display: "block" }}>{rep.studentEmail}</span>
                        </td>
                        <td style={{ padding: 10 }}>{rep.reportType}</td>
                        <td style={{ padding: 10 }}>{rep.targetRole}</td>
                        <td style={{ padding: 10 }}>
                          <strong style={{ color: rep.score !== null && rep.score >= 70 ? "var(--green)" : "var(--orange)" }}>
                            {rep.score === null ? "N/M" : `${rep.score}/100`}
                          </strong>
                          {rep.recommendation && (
                            <span className="micro" style={{ display: "block", marginTop: 4 }}>{rep.recommendation}</span>
                          )}
                        </td>
                        <td style={{ padding: "12px 10px", maxWidth: 340 }}>
                          <div>{rep.summary}</div>
                          <span className="micro" style={{ display: "block", marginTop: 4 }}>{rep.details}</span>
                          {rep.evaluatorRemarks && (
                            <span className="micro" style={{ display: "block", marginTop: 4, color: "var(--green)" }}>
                              Remarks: {rep.evaluatorRemarks}
                            </span>
                          )}
                        </td>
                        <td style={{ padding: "12px 0 12px 10px", whiteSpace: "nowrap" }}>
                          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                            {rep.docxUrl && (
                              <a href={rep.docxUrl} className="btn btn-small">
                                <Download size={12} /> DOCX
                              </a>
                            )}
                            {rep.reportType === "Video Assessment" && (
                              <button type="button" className="btn btn-small" onClick={() => openEvalEditor(rep)}>
                                {evalId === rep.id ? "Close" : "Evaluate"}
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {evalId && (
                  <div style={{ marginTop: 18, padding: 18, border: "1px solid var(--ink)", background: "rgba(25,25,22,.025)" }}>
                    <span className="section-label">Faculty Evaluator Remarks &amp; Resend DOCX</span>
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginTop: 12 }}>
                      <div className="field">
                        <label className="field-label" htmlFor="eval-status">Qualification Status</label>
                        <select id="eval-status" className="select" value={evalStatus} onChange={(e) => setEvalStatus(e.target.value)} disabled={evalBusy}>
                          <option value="qualified">Qualified</option>
                          <option value="needs_reassessment">Needs Reassessment</option>
                          <option value="not_qualified">Not Qualified</option>
                        </select>
                      </div>
                      <div className="field">
                        <label className="field-label" htmlFor="eval-rec">Interview Recommendation</label>
                        <select id="eval-rec" className="select" value={evalRec} onChange={(e) => setEvalRec(e.target.value)} disabled={evalBusy}>
                          <option value="Shortlisted">Shortlisted</option>
                          <option value="Needs Improvement">Needs Improvement</option>
                          <option value="Recommended for Reassessment">Recommended for Reassessment</option>
                        </select>
                      </div>
                    </div>
                    <div className="field">
                      <label className="field-label" htmlFor="eval-remarks">Evaluator Remarks (printed on Section 4 of the DOCX)</label>
                      <textarea id="eval-remarks" className="textarea" style={{ minHeight: 80 }} value={evalRemarks} onChange={(e) => setEvalRemarks(e.target.value)} placeholder="Add faculty remarks, technical observations, or next-round guidance..." disabled={evalBusy} />
                    </div>
                    {evalMessage && <p className="notice success" style={{ marginBottom: 12 }}>{evalMessage}</p>}
                    <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                      <button type="button" className="btn btn-small" disabled={evalBusy} onClick={() => void saveEvaluation(evalId, false)}>
                        {evalBusy ? "Saving…" : "Save Remarks"}
                      </button>
                      <button type="button" className="btn btn-dark btn-small" disabled={evalBusy} onClick={() => void saveEvaluation(evalId, true)}>
                        {evalBusy ? "Sending…" : "Save & Email Updated DOCX (To Student + CC Sridhar Sir)"}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <p className="prose-line" style={{ marginTop: 14 }}>
                No student resume, mock interview, or video reports recorded yet.
              </p>
            )}
          </section>

          <section style={{ marginTop: 48 }}>
            <span className="section-label">05 · Professor email copies — Sridhar Sir ({data.deliveries?.length ?? 0})</span>
            {data.deliveries && data.deliveries.length > 0 ? (
              <div style={{ overflowX: "auto", marginTop: 14 }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13, textAlign: "left" }}>
                  <thead>
                    <tr style={{ borderBottom: "1px solid var(--ink)" }}>
                      <th style={{ padding: "12px 10px 12px 0" }}>Time</th>
                      <th style={{ padding: 10 }}>Student</th>
                      <th style={{ padding: 10 }}>Assessment</th>
                      <th style={{ padding: 10 }}>Recipient</th>
                      <th style={{ padding: 10 }}>Status</th>
                      <th style={{ padding: "10px 0 10px 10px" }}>Note</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.deliveries.map((del) => (
                      <tr key={del.id} style={{ borderBottom: "1px solid var(--line)" }}>
                        <td style={{ padding: "12px 10px 12px 0", whiteSpace: "nowrap" }}>
                          {new Date(del.createdAt).toLocaleString()}
                        </td>
                        <td style={{ padding: 10 }}>
                          <strong>{del.studentName}</strong>
                          <span className="micro" style={{ display: "block" }}>{del.studentEmail}</span>
                        </td>
                        <td style={{ padding: 10 }}>
                          {del.reportType} ({del.score === null ? "N/M" : `${del.score}/100`})
                        </td>
                        <td style={{ padding: 10 }}>{del.recipientEmail}</td>
                        <td style={{ padding: 10 }}>
                          <span
                            className="micro"
                            style={{
                              color:
                                del.status === "sent"
                                  ? "var(--green)"
                                  : del.status === "failed"
                                    ? "var(--red)"
                                    : "var(--orange)",
                            }}
                          >
                            {del.status.toUpperCase()}
                          </span>
                        </td>
                        <td style={{ padding: "12px 0 12px 10px" }}>{del.errorMessage || "Delivered"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="prose-line" style={{ marginTop: 14 }}>
                No professor report emails triggered yet. Set <code>PROFESSOR_REPORT_EMAIL</code> to send automatic copies to Sridhar sir.
              </p>
            )}
          </section>
        </div>
      )}
    </>
  );
}
