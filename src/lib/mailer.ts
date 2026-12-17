import { randomUUID } from "node:crypto";
import { and, desc, eq } from "drizzle-orm";
import nodemailer from "nodemailer";
import { db } from "@/db";
import { emailOtpLogs, reportDeliveries } from "@/db/schema";

export type EmailDeliveryStatus = {
  configured: boolean;
  provider: "resend" | "smtp" | null;
  label: string;
};

function resolveSmtpConfig() {
  const user = process.env.SMTP_USER?.trim() ?? "";
  const pass = process.env.SMTP_PASS?.trim() ?? "";
  if (!user || !pass) return null;

  const lower = user.toLowerCase();
  const isOutlook =
    lower.endsWith("@outlook.com") ||
    lower.endsWith("@hotmail.com") ||
    lower.endsWith("@live.com") ||
    lower.endsWith("@office365.com") ||
    lower.endsWith(".edu.in");

  const defaultHost = isOutlook ? "smtp.office365.com" : "smtp.gmail.com";
  const defaultPort = isOutlook ? 587 : 465;

  const host = process.env.SMTP_HOST?.trim() || defaultHost;
  const port = Number(process.env.SMTP_PORT || defaultPort);
  const secure = port === 465;
  const from = process.env.SMTP_FROM?.trim() || `ATS Lab <${user}>`;
  return { user, pass, host, port, secure, isOutlook, from };
}

export function getEmailDeliveryStatus(): EmailDeliveryStatus {
  if (process.env.RESEND_API_KEY?.trim()) {
    return { configured: true, provider: "resend", label: "Resend API" };
  }
  const smtp = resolveSmtpConfig();
  if (smtp) {
    return {
      configured: true,
      provider: "smtp",
      label: smtp.isOutlook ? "Outlook / Office 365 SMTP" : "SMTP (Gmail / Custom)",
    };
  }
  return {
    configured: false,
    provider: null,
    label: "Requires SMTP_USER + SMTP_PASS (Outlook/Gmail) or RESEND_API_KEY",
  };
}

type MailAttachment = { filename: string; content: Buffer; contentType: string };

async function sendMailMessage({
  to,
  cc,
  subject,
  text,
  html,
  attachments,
}: {
  to: string[];
  cc?: string[];
  subject: string;
  text: string;
  html: string;
  attachments?: MailAttachment[];
}) {
  const status = getEmailDeliveryStatus();
  if (!status.configured || !status.provider) {
    throw new Error(
      "Email delivery is not configured yet. Add SMTP_USER + SMTP_PASS (Outlook/Gmail) or RESEND_API_KEY in .env.local and Vercel environment variables.",
    );
  }

  if (status.provider === "resend") {
    const apiKey = process.env.RESEND_API_KEY!.trim();
    const from = process.env.RESEND_FROM?.trim() || "ATS Lab <onboarding@resend.dev>";
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to,
        ...(cc?.length ? { cc } : {}),
        subject,
        text,
        html,
        ...(attachments?.length
          ? { attachments: attachments.map((file) => ({ filename: file.filename, content: file.content.toString("base64") })) }
          : {}),
      }),
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) {
      const body = await res.text();
      throw new Error(`Resend API error (${res.status}): ${body.slice(0, 180)}`);
    }
    return status.provider;
  }

  const smtp = resolveSmtpConfig()!;
  const transporter = nodemailer.createTransport({
    host: smtp.host,
    port: smtp.port,
    secure: smtp.secure,
    requireTLS: !smtp.secure,
    auth: { user: smtp.user, pass: smtp.pass },
    connectionTimeout: 15_000,
    greetingTimeout: 15_000,
    socketTimeout: 20_000,
  });
  await transporter.sendMail({
    from: smtp.from,
    to: to.join(", "),
    ...(cc?.length ? { cc: cc.join(", ") } : {}),
    subject,
    text,
    html,
    ...(attachments?.length
      ? { attachments: attachments.map((file) => ({ filename: file.filename, content: file.content, contentType: file.contentType })) }
      : {}),
  });
  return status.provider;
}

function buildOtpHtml(otp: string, purpose: string) {
  const title =
    purpose === "email-verification"
      ? "Verify your ATS·LAB college email"
      : purpose === "forget-password"
        ? "Reset your ATS·LAB password"
        : "Your ATS·LAB sign-in code";
  return `
    <div style="font-family: Arial, sans-serif; max-width: 480px; margin: 0 auto; padding: 24px; background: #f1efe7; color: #191916; border: 1px solid #191916;">
      <p style="font-size: 11px; letter-spacing: 0.14em; text-transform: uppercase; color: #ff4b1f; margin: 0 0 12px;">ATS·LAB VERIFICATION</p>
      <h2 style="margin: 0 0 14px; font-size: 22px;">${title}</h2>
      <p style="margin: 0 0 18px; font-size: 14px; line-height: 1.5;">
        Enter this 6-digit verification code to confirm your email and unlock access. It expires in 5 minutes.
      </p>
      <div style="font-family: monospace; font-size: 32px; font-weight: 700; letter-spacing: 0.25em; padding: 16px 20px; background: #191916; color: #f1efe7; text-align: center; margin-bottom: 18px;">
        ${otp}
      </div>
      <p style="margin: 0; font-size: 12px; color: #74736b;">
        If you did not request this code, you can safely ignore this message.
      </p>
    </div>
  `;
}

export async function sendVerificationOtpEmail({
  email,
  otp,
  type,
}: {
  email: string;
  otp: string;
  type: "sign-in" | "email-verification" | "forget-password" | "change-email";
}) {
  const normalizedEmail = email.trim().toLowerCase();
  const status = getEmailDeliveryStatus();
  const logId = randomUUID();
  const subject =
    type === "email-verification"
      ? `Verify your email: ${otp} — ATS·LAB`
      : type === "forget-password"
        ? `Password reset OTP: ${otp} — ATS·LAB`
        : `Your ATS·LAB login OTP: ${otp}`;
  const text = `Your ATS·LAB 6-digit verification OTP is ${otp}. It expires in 5 minutes.`;
  const html = buildOtpHtml(otp, type);

  try {
    const provider = await sendMailMessage({ to: [normalizedEmail], subject, text, html });
    await db.insert(emailOtpLogs).values({
      id: logId,
      email: normalizedEmail,
      purpose: type,
      status: "sent",
      deliveryProvider: provider,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to deliver OTP email.";
    await db.insert(emailOtpLogs).values({
      id: logId,
      email: normalizedEmail,
      purpose: type,
      status: "failed",
      deliveryProvider: status.provider ?? "unconfigured",
      errorMessage: message.slice(0, 300),
    });
    throw error;
  }
}

export async function markOtpLogVerified(email: string) {
  const normalized = email.trim().toLowerCase();
  if (!normalized) return;
  try {
    const latestSent = await db
      .select({ id: emailOtpLogs.id })
      .from(emailOtpLogs)
      .where(and(eq(emailOtpLogs.email, normalized), eq(emailOtpLogs.status, "sent")))
      .orderBy(desc(emailOtpLogs.createdAt))
      .limit(1);
    if (latestSent[0]) {
      await db
        .update(emailOtpLogs)
        .set({ status: "verified", verifiedAt: new Date() })
        .where(eq(emailOtpLogs.id, latestSent[0].id));
    }
  } catch {
    // Non-blocking audit update.
  }
}

export async function sendProfessorReportEmail({
  reportType,
  reportId,
  studentName,
  studentEmail,
  targetRole,
  score,
  summary,
  highlights,
  attachment,
  statusLabel,
  recommendationLabel,
  modeLabel,
}: {
  reportType: "resume_scan" | "mock_interview" | "video_assessment";
  reportId: string;
  studentName: string;
  studentEmail: string;
  targetRole: string;
  score: number | null;
  summary: string;
  highlights: string[];
  attachment?: MailAttachment;
  statusLabel?: string;
  recommendationLabel?: string;
  modeLabel?: string;
}): Promise<{ status: "sent" | "failed"; recipientSummary: string }> {
  const recipientsRaw = process.env.PROFESSOR_REPORT_EMAIL?.trim() || "sridhar.devarajan@alliance.edu.in";
  const facultyRecipients = recipientsRaw
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);

  const hasValidStudentEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(studentEmail.trim());
  const toList = hasValidStudentEmail ? [studentEmail.trim()] : facultyRecipients;
  const ccList = hasValidStudentEmail
    ? facultyRecipients.filter((email) => email.toLowerCase() !== studentEmail.trim().toLowerCase())
    : [];
  const recipientSummary = ccList.length ? `${toList.join(", ")} (CC: ${ccList.join(", ")})` : toList.join(", ");

  const label =
    reportType === "resume_scan"
      ? "ATS Resume Scan"
      : reportType === "mock_interview"
        ? "Mock Interview"
        : modeLabel || "Live Video Assessment";

  const deliveryId = randomUUID();
  const scoreText = score === null ? "N/M" : `${score}/100`;
  const subject = `[ATS·LAB] ${label}: ${studentName} (${scoreText})${recommendationLabel ? ` · ${recommendationLabel}` : ""} — ${targetRole}`;
  const textLines = [
    `Student: ${studentName} (${studentEmail})`,
    `Assessment: ${label}`,
    `Target Role: ${targetRole}`,
    `Overall Score: ${scoreText}`,
    ...(statusLabel ? [`Qualification Status: ${statusLabel}`] : []),
    ...(recommendationLabel ? [`Recommendation: ${recommendationLabel}`] : []),
    "",
    summary,
    "",
    ...highlights.map((h) => `- ${h}`),
    ...(attachment ? ["", `Attached report: ${attachment.filename}`] : []),
  ];
  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 640px; margin: 0 auto; padding: 24px; background: #f1efe7; color: #191916; border: 1px solid #191916;">
      <p style="font-size: 11px; letter-spacing: 0.14em; text-transform: uppercase; color: #ff4b1f; margin: 0 0 10px;">ATS·LAB PLACEMENT READINESS REPORT</p>
      <h2 style="margin: 0 0 12px; font-size: 22px;">${label} — ${studentName}</h2>
      <p style="margin: 0 0 6px; font-size: 14px;"><strong>Student Email:</strong> ${studentEmail}</p>
      <p style="margin: 0 0 6px; font-size: 14px;"><strong>Target Role:</strong> ${targetRole}</p>
      <p style="margin: 0 0 6px; font-size: 18px;"><strong>Score:</strong> <span style="color: #ff4b1f;">${scoreText}</span></p>
      ${statusLabel ? `<p style="margin: 0 0 6px; font-size: 14px;"><strong>Status:</strong> ${statusLabel}</p>` : ""}
      ${recommendationLabel ? `<p style="margin: 0 0 14px; font-size: 14px;"><strong>Recommendation:</strong> ${recommendationLabel}</p>` : ""}
      <p style="margin: 0 0 16px; font-size: 14px; line-height: 1.55;">${summary}</p>
      ${highlights.length ? `<ul style="margin: 0 0 16px; padding-left: 18px; font-size: 13px; line-height: 1.55;">${highlights.map((h) => `<li>${h}</li>`).join("")}</ul>` : ""}
      ${attachment ? `<p style="margin: 0 0 12px; font-size: 13px;"><strong>Attached Read-Only PDF Report:</strong> ${attachment.filename}</p>` : ""}
      <p style="margin: 0; font-size: 12px; color: #74736b;">CC: ${ccList.join(", ") || facultyRecipients.join(", ")} · Report ID: ${reportId}</p>
    </div>
  `;

  try {
    await sendMailMessage({
      to: toList,
      cc: ccList,
      subject,
      text: textLines.join("\n"),
      html,
      attachments: attachment ? [attachment] : undefined,
    });
    await db
      .insert(reportDeliveries)
      .values({
        id: deliveryId,
        reportType,
        reportId,
        studentName,
        studentEmail,
        targetRole,
        score,
        recipientEmail: recipientSummary,
        status: "sent",
      })
      .catch(() => undefined);
    return { status: "sent", recipientSummary };
  } catch (error) {
    await db
      .insert(reportDeliveries)
      .values({
        id: deliveryId,
        reportType,
        reportId,
        studentName,
        studentEmail,
        targetRole,
        score,
        recipientEmail: recipientSummary,
        status: "failed",
        errorMessage: error instanceof Error ? error.message.slice(0, 300) : "Mail failed",
      })
      .catch(() => undefined);
    return { status: "failed", recipientSummary };
  }
}
