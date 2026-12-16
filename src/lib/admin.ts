import { randomUUID } from "node:crypto";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { account, emailOtpLogs, loginEvents, mockSessions, profiles, reportDeliveries, scans, session, user, videoAnalyses } from "@/db/schema";

function configuredAdminEmails(): Set<string> {
  const raw = process.env.ADMIN_EMAILS ?? "";
  return new Set(
    raw
      .split(",")
      .map((entry) => entry.trim().toLowerCase())
      .filter(Boolean),
  );
}

/** Checks whether the given user ID holds administrator privileges via DB role or ADMIN_EMAILS. */
export async function isUserAdmin(userId: string): Promise<boolean> {
  const rows = await db
    .select({ role: user.role, email: user.email })
    .from(user)
    .where(eq(user.id, userId))
    .limit(1);
  const record = rows[0];
  if (!record) return false;
  if (record.role === "admin") return true;
  return configuredAdminEmails().has(record.email.toLowerCase());
}

/** Appends a durable login audit event whenever Better Auth creates a session. */
export async function recordLoginEvent(userId: string, ipAddress?: string | null, userAgent?: string | null) {
  try {
    const [foundUser, linkedAccount] = await Promise.all([
      db.select({ name: user.name, email: user.email }).from(user).where(eq(user.id, userId)).limit(1),
      db.select({ providerId: account.providerId }).from(account).where(eq(account.userId, userId)).orderBy(desc(account.createdAt)).limit(1),
    ]);
    const accountUser = foundUser[0];
    if (!accountUser) return;
    await db.insert(loginEvents).values({
      id: randomUUID(),
      userId,
      name: accountUser.name,
      email: accountUser.email,
      provider: linkedAccount[0]?.providerId ?? "email-otp",
      ipAddress: ipAddress ?? null,
      userAgent: userAgent ?? null,
    });
  } catch {
    // Never block sign-in/sign-up if audit logging encounters a transient DB error.
  }
}

export interface AdminUserSummary {
  id: string;
  name: string;
  email: string;
  role: string;
  isAdmin: boolean;
  emailVerified: boolean;
  otpVerified: boolean;
  verificationLabel: string;
  providers: string[];
  targetRole: string;
  scansCount: number;
  mocksCount: number;
  videosCount: number;
  latestResumeScore: number | null;
  latestMockScore: number | null;
  latestVideoScore: number | null;
  latestSummary: string;
  loginCount: number;
  activeSessions: number;
  createdAt: string;
  lastLoginAt: string;
}

export interface AdminLoginRow {
  id: string;
  recordType: "Login Event" | "Historical Session" | "Account Created";
  userId: string;
  name: string;
  email: string;
  role: string;
  verificationLabel: string;
  otpVerified: boolean;
  provider: string;
  targetRole: string;
  loggedInAt: string;
  joinedAt: string;
  loginCount: number;
  scansCount: number;
  mocksCount: number;
  videosCount: number;
  latestResumeScore: number | null;
  latestMockScore: number | null;
  latestVideoScore: number | null;
  latestSummary: string;
  ipAddress: string;
  userAgent: string;
}

export interface AdminOtpLog {
  id: string;
  email: string;
  purpose: string;
  status: string;
  deliveryProvider: string;
  errorMessage: string;
  createdAt: string;
  verifiedAt: string | null;
}

export interface AdminStudentReport {
  id: string;
  reportType: "Resume Scan" | "Mock Interview" | "Video Assessment";
  studentName: string;
  studentEmail: string;
  targetRole: string;
  score: number | null;
  summary: string;
  details: string;
  qualificationStatus?: string;
  recommendation?: string;
  evaluatorRemarks?: string;
  docxUrl?: string;
  createdAt: string;
}

export interface AdminReportDelivery {
  id: string;
  reportType: string;
  reportId: string;
  studentName: string;
  studentEmail: string;
  targetRole: string;
  score: number | null;
  recipientEmail: string;
  status: string;
  errorMessage: string;
  createdAt: string;
}

export async function getAdminOverview() {
  const [users, accounts, sessions, events, otpRows, deliveryRows, profileRows, scanRows, mockRows, videoRows] = await Promise.all([
    db.select().from(user).orderBy(desc(user.createdAt)),
    db.select({ userId: account.userId, providerId: account.providerId }).from(account),
    db.select().from(session).orderBy(desc(session.createdAt)),
    db.select().from(loginEvents).orderBy(desc(loginEvents.loggedInAt)),
    db.select().from(emailOtpLogs).orderBy(desc(emailOtpLogs.createdAt)).limit(5000),
    db.select().from(reportDeliveries).orderBy(desc(reportDeliveries.createdAt)).limit(5000),
    db.select({ ownerKey: profiles.ownerKey, userId: profiles.userId, targetRole: profiles.targetRole }).from(profiles),
    db.select().from(scans).orderBy(desc(scans.createdAt)).limit(5000),
    db.select().from(mockSessions).orderBy(desc(mockSessions.createdAt)).limit(5000),
    db.select().from(videoAnalyses).orderBy(desc(videoAnalyses.createdAt)).limit(5000),
  ]);

  const adminEmails = configuredAdminEmails();
  const providersByUser = new Map<string, Set<string>>();
  for (const acc of accounts) {
    const set = providersByUser.get(acc.userId) ?? new Set<string>();
    set.add(acc.providerId);
    providersByUser.set(acc.userId, set);
  }

  const targetByUser = new Map<string, string>();
  for (const prof of profileRows) {
    const uid = prof.userId ?? (prof.ownerKey.startsWith("user:") ? prof.ownerKey.slice(5) : "");
    if (uid && prof.targetRole) targetByUser.set(uid, prof.targetRole);
  }

  const countByUser = (rows: Array<{ userId: string | null; ownerKey: string }>) => {
    const map = new Map<string, number>();
    for (const row of rows) {
      const uid = row.userId ?? (row.ownerKey.startsWith("user:") ? row.ownerKey.slice(5) : "");
      if (uid) map.set(uid, (map.get(uid) ?? 0) + 1);
    }
    return map;
  };

  const scanCounts = countByUser(scanRows);
  const mockCounts = countByUser(mockRows);
  const videoCounts = countByUser(videoRows);

  const verifiedOtpEmails = new Set<string>();
  for (const row of otpRows) {
    if (row.status === "verified" && row.email) {
      verifiedOtpEmails.add(row.email.toLowerCase());
    }
  }

  const resolveUid = (userId: string | null, ownerKey: string) =>
    userId ?? (ownerKey.startsWith("user:") ? ownerKey.slice(5) : "");

  const latestScanByUser = new Map<string, { score: number; summary: string; at: number }>();
  for (const s of scanRows) {
    const uid = resolveUid(s.userId, s.ownerKey);
    if (uid && !latestScanByUser.has(uid)) {
      latestScanByUser.set(uid, {
        score: s.score,
        summary: `Resume (${s.score}/100): ${s.fileName}`,
        at: s.createdAt.getTime(),
      });
    }
  }

  const latestMockByUser = new Map<string, { score: number | null; summary: string; at: number }>();
  for (const m of mockRows) {
    const uid = resolveUid(m.userId, m.ownerKey);
    if (uid && !latestMockByUser.has(uid)) {
      const score = m.report?.readiness ?? null;
      latestMockByUser.set(uid, {
        score,
        summary: m.report?.summary
          ? `Mock (${score ?? "—"}/100): ${m.report.summary}`
          : `Mock (${m.status})`,
        at: m.createdAt.getTime(),
      });
    }
  }

  const latestVideoByUser = new Map<string, { score: number | null; summary: string; at: number }>();
  for (const v of videoRows) {
    const uid = resolveUid(v.userId, v.ownerKey);
    if (uid && !latestVideoByUser.has(uid)) {
      latestVideoByUser.set(uid, {
        score: v.report.readiness,
        summary: `Video (${v.report.readiness}/100): ${v.report.verdict} — ${v.report.summary}`,
        at: v.createdAt.getTime(),
      });
    }
  }

  const now = Date.now();
  const activeSessionCounts = new Map<string, number>();
  const sessionsByUser = new Map<string, typeof sessions>();
  for (const sess of sessions) {
    if (sess.expiresAt.getTime() > now) {
      activeSessionCounts.set(sess.userId, (activeSessionCounts.get(sess.userId) ?? 0) + 1);
    }
    const list = sessionsByUser.get(sess.userId) ?? [];
    list.push(sess);
    sessionsByUser.set(sess.userId, list);
  }

  const eventsByUser = new Map<string, typeof events>();
  for (const ev of events) {
    const list = eventsByUser.get(ev.userId) ?? [];
    list.push(ev);
    eventsByUser.set(ev.userId, list);
  }

  const userMap = new Map<string, AdminUserSummary>();
  const userSummaries: AdminUserSummary[] = users.map((u) => {
    const providers = Array.from(providersByUser.get(u.id) ?? ["email-otp"]);
    const userEvents = eventsByUser.get(u.id) ?? [];
    const userSessions = sessionsByUser.get(u.id) ?? [];
    const timestamps = [
      u.createdAt.getTime(),
      ...userEvents.map((e) => e.loggedInAt.getTime()),
      ...userSessions.map((s) => s.createdAt.getTime()),
    ];
    const lastLoginMs = Math.max(...timestamps);
    const loginCount = Math.max(userEvents.length, userSessions.length, 1);
    const isAdmin = u.role === "admin" || adminEmails.has(u.email.toLowerCase());
    const otpVerified = verifiedOtpEmails.has(u.email.toLowerCase());
    const verificationLabel = otpVerified
      ? "OTP Verified"
      : isAdmin && u.emailVerified
        ? "Legacy Admin"
        : "Not OTP Verified";

    const latestScan = latestScanByUser.get(u.id);
    const latestMock = latestMockByUser.get(u.id);
    const latestVideo = latestVideoByUser.get(u.id);
    const candidates = [latestVideo, latestMock, latestScan].filter(
      (item): item is NonNullable<typeof item> => Boolean(item),
    );
    candidates.sort((a, b) => b.at - a.at);

    const summary: AdminUserSummary = {
      id: u.id,
      name: u.name,
      email: u.email,
      role: isAdmin ? "admin" : u.role,
      isAdmin,
      emailVerified: u.emailVerified,
      otpVerified,
      verificationLabel,
      providers,
      targetRole: targetByUser.get(u.id) ?? "",
      scansCount: scanCounts.get(u.id) ?? 0,
      mocksCount: mockCounts.get(u.id) ?? 0,
      videosCount: videoCounts.get(u.id) ?? 0,
      latestResumeScore: latestScan?.score ?? null,
      latestMockScore: latestMock?.score ?? null,
      latestVideoScore: latestVideo?.score ?? null,
      latestSummary: candidates[0]?.summary ?? "",
      loginCount,
      activeSessions: activeSessionCounts.get(u.id) ?? 0,
      createdAt: u.createdAt.toISOString(),
      lastLoginAt: new Date(lastLoginMs).toISOString(),
    };
    userMap.set(u.id, summary);
    return summary;
  });

  // Merge durable loginEvents + historical sessions not yet covered + initial user registration records
  const timeline: AdminLoginRow[] = [];
  const seenKeys = new Set<string>();

  for (const ev of events) {
    const meta = userMap.get(ev.userId);
    const key = `${ev.userId}:${Math.floor(ev.loggedInAt.getTime() / 5000)}`;
    seenKeys.add(key);
    timeline.push({
      id: ev.id,
      recordType: "Login Event",
      userId: ev.userId,
      name: meta?.name || ev.name || ev.email,
      email: ev.email,
      role: meta?.role ?? "user",
      verificationLabel: meta?.verificationLabel ?? "Not OTP Verified",
      otpVerified: meta?.otpVerified ?? false,
      provider: ev.provider,
      targetRole: meta?.targetRole ?? "",
      loggedInAt: ev.loggedInAt.toISOString(),
      joinedAt: meta?.createdAt ?? ev.loggedInAt.toISOString(),
      loginCount: meta?.loginCount ?? 1,
      scansCount: meta?.scansCount ?? 0,
      mocksCount: meta?.mocksCount ?? 0,
      videosCount: meta?.videosCount ?? 0,
      latestResumeScore: meta?.latestResumeScore ?? null,
      latestMockScore: meta?.latestMockScore ?? null,
      latestVideoScore: meta?.latestVideoScore ?? null,
      latestSummary: meta?.latestSummary ?? "",
      ipAddress: ev.ipAddress ?? "",
      userAgent: ev.userAgent ?? "",
    });
  }

  for (const sess of sessions) {
    const meta = userMap.get(sess.userId);
    if (!meta) continue;
    const key = `${sess.userId}:${Math.floor(sess.createdAt.getTime() / 5000)}`;
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);
    timeline.push({
      id: sess.id,
      recordType: "Historical Session",
      userId: sess.userId,
      name: meta.name,
      email: meta.email,
      role: meta.role,
      verificationLabel: meta.verificationLabel,
      otpVerified: meta.otpVerified,
      provider: meta.providers[0] ?? "credential",
      targetRole: meta.targetRole,
      loggedInAt: sess.createdAt.toISOString(),
      joinedAt: meta.createdAt,
      loginCount: meta.loginCount,
      scansCount: meta.scansCount,
      mocksCount: meta.mocksCount,
      videosCount: meta.videosCount,
      latestResumeScore: meta.latestResumeScore,
      latestMockScore: meta.latestMockScore,
      latestVideoScore: meta.latestVideoScore,
      latestSummary: meta.latestSummary,
      ipAddress: sess.ipAddress ?? "",
      userAgent: sess.userAgent ?? "",
    });
  }

  for (const u of userSummaries) {
    const hasEntry = timeline.some((row) => row.userId === u.id);
    if (!hasEntry) {
      timeline.push({
        id: `acct-${u.id}`,
        recordType: "Account Created",
        userId: u.id,
        name: u.name,
        email: u.email,
        role: u.role,
        verificationLabel: u.verificationLabel,
        otpVerified: u.otpVerified,
        provider: u.providers[0] ?? "credential",
        targetRole: u.targetRole,
        loggedInAt: u.lastLoginAt,
        joinedAt: u.createdAt,
        loginCount: u.loginCount,
        scansCount: u.scansCount,
        mocksCount: u.mocksCount,
        videosCount: u.videosCount,
        latestResumeScore: u.latestResumeScore,
        latestMockScore: u.latestMockScore,
        latestVideoScore: u.latestVideoScore,
        latestSummary: u.latestSummary,
        ipAddress: "",
        userAgent: "",
      });
    }
  }

  timeline.sort((a, b) => new Date(b.loggedInAt).getTime() - new Date(a.loggedInAt).getTime());

  const otpLogs: AdminOtpLog[] = otpRows.map((row) => ({
    id: row.id,
    email: row.email,
    purpose: row.purpose,
    status: row.status,
    deliveryProvider: row.deliveryProvider,
    errorMessage: row.errorMessage ?? "",
    createdAt: row.createdAt.toISOString(),
    verifiedAt: row.verifiedAt ? row.verifiedAt.toISOString() : null,
  }));

  const resolveStudent = (uid: string | null, ownerKey: string) => {
    const id = uid ?? (ownerKey.startsWith("user:") ? ownerKey.slice(5) : "");
    const found = id ? userMap.get(id) : undefined;
    return {
      name: found?.name ?? "Guest Student",
      email: found?.email ?? ownerKey,
    };
  };

  const reports: AdminStudentReport[] = [
    ...scanRows.map((s) => {
      const student = resolveStudent(s.userId, s.ownerKey);
      return {
        id: s.id,
        reportType: "Resume Scan" as const,
        studentName: student.name,
        studentEmail: student.email,
        targetRole: s.targetRole,
        score: s.score,
        summary: `${s.fileName} · Matched: ${s.skills.slice(0, 6).join(", ") || "None"}`,
        details: s.report.improvements.slice(0, 2).map((i) => i.title).join(" | "),
        createdAt: s.createdAt.toISOString(),
      };
    }),
    ...mockRows.map((m) => {
      const student = resolveStudent(m.userId, m.ownerKey);
      return {
        id: m.id,
        reportType: "Mock Interview" as const,
        studentName: student.name,
        studentEmail: student.email,
        targetRole: m.targetRole,
        score: m.report?.readiness ?? null,
        summary: m.report?.summary ?? `Status: ${m.status} (${m.answers.length}/${m.questions.length} answered)`,
        details: `${m.difficulty} · ${m.questions.length} questions`,
        docxUrl: m.report ? `/api/interview/${m.id}/docx` : undefined,
        createdAt: m.createdAt.toISOString(),
      };
    }),
    ...videoRows.map((v) => {
      const student = resolveStudent(v.userId, v.ownerKey);
      const evaluation = v.report.evaluation;
      return {
        id: v.id,
        reportType: "Video Assessment" as const,
        studentName: student.name,
        studentEmail: student.email,
        targetRole: v.targetRole,
        score: v.report.readiness,
        summary: `${v.report.verdict} — ${v.report.summary}`,
        details: `${v.metrics.durationSeconds.toFixed(1)}s · ${v.fileName} · ${v.provider}`,
        qualificationStatus: evaluation?.qualificationStatus,
        recommendation: evaluation?.recommendation,
        evaluatorRemarks: evaluation?.evaluatorRemarks,
        docxUrl: `/api/video/${v.id}/docx`,
        createdAt: v.createdAt.toISOString(),
      };
    }),
  ].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  const deliveries: AdminReportDelivery[] = deliveryRows.map((d) => ({
    id: d.id,
    reportType: d.reportType,
    reportId: d.reportId,
    studentName: d.studentName,
    studentEmail: d.studentEmail,
    targetRole: d.targetRole,
    score: d.score,
    recipientEmail: d.recipientEmail,
    status: d.status,
    errorMessage: d.errorMessage ?? "",
    createdAt: d.createdAt.toISOString(),
  }));

  return {
    storage: {
      database: "Neon PostgreSQL",
      tables: ["user", "session", "account", "verification", "login_events", "email_otp_logs", "report_deliveries", "profiles", "scans", "mock_sessions", "video_analyses"],
    },
    stats: {
      totalUsers: userSummaries.length,
      totalLogins: timeline.length,
      activeSessions: sessions.filter((s) => s.expiresAt.getTime() > now).length,
      totalAssessments: scanRows.length + mockRows.length + videoRows.length,
    },
    users: userSummaries,
    logins: timeline,
    otpLogs,
    reports,
    deliveries,
  };
}

function escapeCsvCell(value: unknown): string {
  const raw = String(value ?? "");
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function buildLoginsCsv(rows: AdminLoginRow[]): string {
  const headers = [
    "Record ID",
    "Record Type",
    "User ID",
    "Name",
    "Email",
    "Role",
    "Verification Status",
    "Provider",
    "Target Role",
    "Logged In At (UTC ISO)",
    "Joined At (UTC ISO)",
    "Total Logins",
    "Resume Scans",
    "Mock Interviews",
    "Video Reviews",
    "Resume Score (/100)",
    "Mock Score (/100)",
    "Video Score (/100)",
    "Latest Assessment Summary",
    "IP Address",
    "User Agent",
  ];
  const lines = [headers.map(escapeCsvCell).join(",")];
  for (const row of rows) {
    lines.push(
      [
        row.id,
        row.recordType,
        row.userId,
        row.name,
        row.email,
        row.role,
        row.verificationLabel,
        row.provider,
        row.targetRole,
        row.loggedInAt,
        row.joinedAt,
        row.loginCount,
        row.scansCount,
        row.mocksCount,
        row.videosCount,
        row.latestResumeScore ?? "",
        row.latestMockScore ?? "",
        row.latestVideoScore ?? "",
        row.latestSummary,
        row.ipAddress,
        row.userAgent,
      ]
        .map(escapeCsvCell)
        .join(","),
    );
  }
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}

export function buildReportsCsv(rows: AdminStudentReport[]): string {
  const headers = [
    "Report ID",
    "Assessment Type",
    "Student Name",
    "Student Email",
    "Target Role",
    "Score (/100)",
    "Summary / Verdict",
    "Details",
    "Submitted At (UTC ISO)",
  ];
  const lines = [headers.map(escapeCsvCell).join(",")];
  for (const row of rows) {
    lines.push(
      [
        row.id,
        row.reportType,
        row.studentName,
        row.studentEmail,
        row.targetRole,
        row.score ?? "N/M",
        row.summary,
        row.details,
        row.createdAt,
      ]
        .map(escapeCsvCell)
        .join(","),
    );
  }
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}
