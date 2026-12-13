import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { user } from "@/db/schema";
import { buildLoginsCsv, buildReportsCsv, getAdminOverview, isUserAdmin } from "@/lib/admin";
import { getIdentity } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: Request) {
  const identity = await getIdentity();
  if (!identity.userId) {
    return NextResponse.json({ error: "Administrator sign-in is required." }, { status: 401 });
  }
  const allowed = await isUserAdmin(identity.userId);
  if (!allowed) {
    return NextResponse.json(
      { error: "Access denied: administrator privileges are required to view login records." },
      { status: 403 },
    );
  }

  const overview = await getAdminOverview();
  const url = new URL(request.url);
  const query = (url.searchParams.get("q") ?? "").trim().toLowerCase();
  const filteredLogins = query
    ? overview.logins.filter(
        (row) =>
          row.name.toLowerCase().includes(query) ||
          row.email.toLowerCase().includes(query) ||
          row.provider.toLowerCase().includes(query) ||
          row.targetRole.toLowerCase().includes(query),
      )
    : overview.logins;
  const filteredUsers = query
    ? overview.users.filter(
        (row) =>
          row.name.toLowerCase().includes(query) ||
          row.email.toLowerCase().includes(query) ||
          row.targetRole.toLowerCase().includes(query),
      )
    : overview.users;

  const filteredReports = query
    ? overview.reports.filter(
        (row) =>
          row.studentName.toLowerCase().includes(query) ||
          row.studentEmail.toLowerCase().includes(query) ||
          row.targetRole.toLowerCase().includes(query) ||
          row.reportType.toLowerCase().includes(query),
      )
    : overview.reports;

  if (url.searchParams.get("format") === "csv") {
    const csv = buildLoginsCsv(filteredLogins);
    const stamp = new Date().toISOString().slice(0, 10);
    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="ats-lab-logins-${stamp}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  }

  if (url.searchParams.get("format") === "reports-csv") {
    const csv = buildReportsCsv(filteredReports);
    const stamp = new Date().toISOString().slice(0, 10);
    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="ats-lab-student-reports-${stamp}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  }

  return NextResponse.json({
    ...overview,
    users: filteredUsers,
    logins: filteredLogins,
    reports: filteredReports,
  });
}

export async function PATCH(request: Request) {
  const identity = await getIdentity();
  if (!identity.userId) {
    return NextResponse.json({ error: "Administrator sign-in is required." }, { status: 401 });
  }
  const allowed = await isUserAdmin(identity.userId);
  if (!allowed) {
    return NextResponse.json({ error: "Access denied: administrator privileges are required." }, { status: 403 });
  }
  const body = (await request.json()) as { targetUserId?: string; role?: string };
  const targetUserId = (body.targetUserId ?? "").trim();
  const nextRole = body.role === "admin" ? "admin" : "user";
  if (!targetUserId) {
    return NextResponse.json({ error: "targetUserId is required." }, { status: 400 });
  }
  if (targetUserId === identity.userId && nextRole !== "admin") {
    return NextResponse.json({ error: "You cannot remove your own active admin role." }, { status: 400 });
  }
  await db.update(user).set({ role: nextRole }).where(eq(user.id, targetUserId));
  return NextResponse.json({ updated: true, targetUserId, role: nextRole });
}
