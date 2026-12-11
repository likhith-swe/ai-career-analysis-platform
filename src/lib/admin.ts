import { randomUUID } from "node:crypto";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { account, emailOtpLogs, loginEvents, mockSessions, profiles, scans, session, user, videoAnalyses } from "@/db/schema";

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
  providers: string[];
  targetRole: string;
  scansCount: number;
  mocksCount: number;
  videosCount: number;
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
  provider: string;
  targetRole: string;
  loggedInAt: string;
  joinedAt: string;
  loginCount: number;
  scansCount: number;
  mocksCount: number;
  videosCount: number;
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

export async function getAdminOverview() {
  const [users, accounts, sessions, events, otpRows, profileRows, scanRows, mockRows, videoRows] = await Promise.all([
    db.select().from(user).orderBy(desc(user.createdAt)),
    db.select({ userId: account.userId, providerId: account.providerId }).from(account),
    db.select().from(session).orderBy(desc(session.createdAt)),
    db.select().from(loginEvents).orderBy(desc(loginEvents.loggedInAt)),
    db.select().from(emailOtpLogs).orderBy(desc(emailOtpLogs.createdAt)).limit(100),
    db.select({ ownerKey: profiles.ownerKey, userId: profiles.userId, targetRole: profiles.targetRole }).from(profiles),
    db.select({ userId: scans.userId, ownerKey: scans.ownerKey }).from(scans),
    db.select({ userId: mockSessions.userId, ownerKey: mockSessions.ownerKey }).from(mockSessions),
    db.select({ userId: videoAnalyses.userId, ownerKey: videoAnalyses.ownerKey }).from(videoAnalyses),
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
    const summary: AdminUserSummary = {
      id: u.id,
      name: u.name,
      email: u.email,
      role: isAdmin ? "admin" : u.role,
      isAdmin,
      emailVerified: u.emailVerified,
      providers,
      targetRole: targetByUser.get(u.id) ?? "",
      scansCount: scanCounts.get(u.id) ?? 0,
      mocksCount: mockCounts.get(u.id) ?? 0,
      videosCount: videoCounts.get(u.id) ?? 0,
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
      name: ev.name,
      email: ev.email,
      role: meta?.role ?? "user",
      provider: ev.provider,
      targetRole: meta?.targetRole ?? "",
      loggedInAt: ev.loggedInAt.toISOString(),
      joinedAt: meta?.createdAt ?? ev.loggedInAt.toISOString(),
      loginCount: meta?.loginCount ?? 1,
      scansCount: meta?.scansCount ?? 0,
      mocksCount: meta?.mocksCount ?? 0,
      videosCount: meta?.videosCount ?? 0,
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
      provider: meta.providers[0] ?? "credential",
      targetRole: meta.targetRole,
      loggedInAt: sess.createdAt.toISOString(),
      joinedAt: meta.createdAt,
      loginCount: meta.loginCount,
      scansCount: meta.scansCount,
      mocksCount: meta.mocksCount,
      videosCount: meta.videosCount,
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
        provider: u.providers[0] ?? "credential",
        targetRole: u.targetRole,
        loggedInAt: u.lastLoginAt,
        joinedAt: u.createdAt,
        loginCount: u.loginCount,
        scansCount: u.scansCount,
        mocksCount: u.mocksCount,
        videosCount: u.videosCount,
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

  return {
    storage: {
      database: "Neon PostgreSQL",
      tables: ["user", "session", "account", "verification", "login_events", "email_otp_logs", "profiles", "scans", "mock_sessions", "video_analyses"],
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
    "Provider",
    "Target Role",
    "Logged In At (UTC ISO)",
    "Joined At (UTC ISO)",
    "Total Logins",
    "Resume Scans",
    "Mock Interviews",
    "Video Reviews",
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
        row.provider,
        row.targetRole,
        row.loggedInAt,
        row.joinedAt,
        row.loginCount,
        row.scansCount,
        row.mocksCount,
        row.videosCount,
        row.ipAddress,
        row.userAgent,
      ]
        .map(escapeCsvCell)
        .join(","),
    );
  }
  return lines.join("\r\n");
}
