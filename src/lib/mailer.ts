import { randomUUID } from "node:crypto";
import { and, desc, eq } from "drizzle-orm";
import nodemailer from "nodemailer";
import { db } from "@/db";
import { emailOtpLogs } from "@/db/schema";

export type EmailDeliveryStatus = {
  configured: boolean;
  provider: "resend" | "smtp" | null;
  label: string;
};

export function getEmailDeliveryStatus(): EmailDeliveryStatus {
  if (process.env.RESEND_API_KEY?.trim()) {
    return { configured: true, provider: "resend", label: "Resend API" };
  }
  if (process.env.SMTP_USER?.trim() && process.env.SMTP_PASS?.trim()) {
    return { configured: true, provider: "smtp", label: "SMTP (Email)" };
  }
  return {
    configured: false,
    provider: null,
    label: "Requires RESEND_API_KEY or SMTP_USER + SMTP_PASS",
  };
}

function buildOtpHtml(otp: string, purpose: string) {
  const title =
    purpose === "email-verification"
      ? "Verify your ATS·LAB email"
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

  if (!status.configured || !status.provider) {
    const errMsg =
      "Email OTP delivery is not configured yet. Add RESEND_API_KEY or SMTP_USER + SMTP_PASS (Gmail App Password) in server environment variables.";
    await db.insert(emailOtpLogs).values({
      id: logId,
      email: normalizedEmail,
      purpose: type,
      status: "failed",
      deliveryProvider: "unconfigured",
      errorMessage: errMsg,
    });
    throw new Error(errMsg);
  }

  try {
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
          to: [normalizedEmail],
          subject,
          text,
          html,
        }),
      });
      if (!res.ok) {
        const body = await res.text();
        throw new Error(`Resend API error (${res.status}): ${body.slice(0, 180)}`);
      }
    } else {
      const user = process.env.SMTP_USER!.trim();
      const pass = process.env.SMTP_PASS!.trim();
      const host = process.env.SMTP_HOST?.trim() || "smtp.gmail.com";
      const port = Number(process.env.SMTP_PORT || 465);
      const from = process.env.SMTP_FROM?.trim() || `ATS Lab <${user}>`;
      const transporter = nodemailer.createTransport({
        host,
        port,
        secure: port === 465,
        auth: { user, pass },
      });
      await transporter.sendMail({
        from,
        to: normalizedEmail,
        subject,
        text,
        html,
      });
    }

    await db.insert(emailOtpLogs).values({
      id: logId,
      email: normalizedEmail,
      purpose: type,
      status: "sent",
      deliveryProvider: status.provider,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to deliver OTP email.";
    await db.insert(emailOtpLogs).values({
      id: logId,
      email: normalizedEmail,
      purpose: type,
      status: "failed",
      deliveryProvider: status.provider,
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
