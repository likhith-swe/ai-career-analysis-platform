import { APIError, betterAuth, type BetterAuthOptions } from "better-auth";
import { createAuthMiddleware } from "better-auth/api";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { emailOTP } from "better-auth/plugins";
import { cookies } from "next/headers";
import { db } from "@/db";
import { authSchema } from "@/db/auth-schema";
import { recordLoginEvent } from "./admin";
import { getEmailDeliveryStatus, markOtpLogVerified, sendVerificationOtpEmail } from "./mailer";
import { getAllowedEmailDomains, isCollegeEmailAllowed, enforceRateLimit, RateLimitError, verifyCaptchaChallenge } from "./security";
import {
  claimGuestDataForId,
  extractCookieValue,
  GUEST_COOKIE,
  hashBetterAuthPassword,
  verifyLegacyOrBetterAuthPassword,
} from "./guest-claim";

export type SocialProviderId = "google" | "github" | "linkedin" | "vercel" | "discord";

export type SocialProviderStatus = {
  id: SocialProviderId;
  label: string;
  configured: boolean;
  idEnv: string;
  secretEnv: string;
  docsUrl: string;
};

export const SOCIAL_PROVIDER_CATALOG: Array<Omit<SocialProviderStatus, "configured">> = [
  { id: "google", label: "Google", idEnv: "GOOGLE_CLIENT_ID", secretEnv: "GOOGLE_CLIENT_SECRET", docsUrl: "https://console.cloud.google.com/apis/credentials" },
  { id: "github", label: "GitHub", idEnv: "GITHUB_CLIENT_ID", secretEnv: "GITHUB_CLIENT_SECRET", docsUrl: "https://github.com/settings/developers" },
  { id: "linkedin", label: "LinkedIn", idEnv: "LINKEDIN_CLIENT_ID", secretEnv: "LINKEDIN_CLIENT_SECRET", docsUrl: "https://www.linkedin.com/developers/apps" },
  { id: "vercel", label: "Vercel", idEnv: "VERCEL_CLIENT_ID", secretEnv: "VERCEL_CLIENT_SECRET", docsUrl: "https://vercel.com/docs/sign-in-with-vercel/getting-started" },
  { id: "discord", label: "Discord", idEnv: "DISCORD_CLIENT_ID", secretEnv: "DISCORD_CLIENT_SECRET", docsUrl: "https://discord.com/developers/applications" },
];

function buildSocialProviders(): NonNullable<BetterAuthOptions["socialProviders"]> {
  const providers: Record<string, { clientId: string; clientSecret: string }> = {};
  for (const item of SOCIAL_PROVIDER_CATALOG) {
    const clientId = process.env[item.idEnv]?.trim();
    const clientSecret = process.env[item.secretEnv]?.trim();
    if (clientId && clientSecret) {
      providers[item.id] = { clientId, clientSecret };
    }
  }
  return providers as NonNullable<BetterAuthOptions["socialProviders"]>;
}

/** Returns public configuration status (never secret values) for supported social providers. */
export function getSocialProviderStatuses(): SocialProviderStatus[] {
  return SOCIAL_PROVIDER_CATALOG.map((item) => ({
    ...item,
    configured: Boolean(process.env[item.idEnv]?.trim() && process.env[item.secretEnv]?.trim()),
  }));
}

async function resolveGuestIdFromContext(context: { headers?: Headers | null } | null) {
  const headerGuest = extractCookieValue(context?.headers?.get("cookie"), GUEST_COOKIE);
  if (headerGuest) return headerGuest;
  try {
    const jar = await cookies();
    return jar.get(GUEST_COOKIE)?.value ?? null;
  } catch {
    return null;
  }
}

export const auth = betterAuth({
  appName: "ATS·LAB",
  baseURL: {
    allowedHosts: [
      "ats.nexvra.in",
      "*.nexvra.in",
      "ats.nexra.in",
      "*.nexra.in",
      "ai-career-analysis-platform.vercel.app",
      "ai-career-analysis-platform-*.vercel.app",
      "localhost:3000",
      "127.0.0.1:3000",
    ],
    fallback: "https://ats.nexvra.in",
    protocol: "auto",
  },
  trustedOrigins: [
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    "https://ats.nexvra.in",
    "https://*.nexvra.in",
    "https://ats.nexra.in",
    "https://*.nexra.in",
    "https://ai-career-analysis-platform.vercel.app",
    "https://*.vercel.app",
  ],
  database: drizzleAdapter(db, { provider: "pg", schema: authSchema }),
  user: {
    additionalFields: {
      role: {
        type: "string",
        defaultValue: "user",
        input: false,
      },
    },
  },
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    requireEmailVerification: true,
    password: {
      hash: hashBetterAuthPassword,
      verify: verifyLegacyOrBetterAuthPassword,
    },
  },
  emailVerification: {
    sendOnSignUp: true,
    sendOnSignIn: true,
    autoSignInAfterVerification: true,
  },
  socialProviders: buildSocialProviders(),
  session: {
    expiresIn: 60 * 60 * 12,
    updateAge: 60 * 60,
    cookieCache: {
      enabled: true,
      maxAge: 60,
    },
  },
  account: {
    accountLinking: {
      enabled: true,
      trustedProviders: ["google", "github", "linkedin", "vercel", "discord"],
    },
  },
  databaseHooks: {
    session: {
      create: {
        after: async (createdSession, context) => {
          await recordLoginEvent(createdSession.userId, createdSession.ipAddress ?? null, createdSession.userAgent ?? null);
          const guestId = await resolveGuestIdFromContext(context);
          if (guestId) {
            await claimGuestDataForId(createdSession.userId, guestId);
          }
        },
      },
    },
  },
  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      const restrictedPaths = new Set([
        "/email-otp/send-verification-otp",
        "/sign-up/email",
        "/sign-in/email",
        "/sign-in/email-otp",
      ]);
      if (restrictedPaths.has(ctx.path)) {
        if (ctx.headers) {
          try {
            if (ctx.path === "/email-otp/send-verification-otp") {
              await enforceRateLimit(ctx.headers, "auth_otp_send", 6, 600);
            } else {
              await enforceRateLimit(ctx.headers, "auth_attempt", 15, 600);
            }
          } catch (err) {
            if (err instanceof RateLimitError) {
              throw new APIError("TOO_MANY_REQUESTS", { message: err.message });
            }
            throw err;
          }
        }
        const body = ctx.body as { email?: string } | undefined;
        const email = body?.email?.trim().toLowerCase() ?? "";
        if (email && !isCollegeEmailAllowed(email)) {
          const domains = getAllowedEmailDomains().map((d) => `@${d}`).join(", ");
          throw new APIError("FORBIDDEN", {
            message: `Only Alliance University college emails (${domains}) are permitted.`,
          });
        }
      }
      if (ctx.path === "/email-otp/send-verification-otp" || ctx.path === "/sign-up/email") {
        const captchaToken = ctx.headers?.get("x-captcha-token") ?? "";
        const captchaAnswer = ctx.headers?.get("x-captcha-answer") ?? "";
        const verified = await verifyCaptchaChallenge(captchaToken, captchaAnswer);
        if (!verified.ok) {
          throw new APIError("BAD_REQUEST", {
            message: verified.error ?? "CAPTCHA verification failed.",
          });
        }
      }
      if (ctx.path === "/email-otp/send-verification-otp" && !getEmailDeliveryStatus().configured) {
        throw new APIError("SERVICE_UNAVAILABLE", {
          message:
            "Email OTP delivery is not configured yet. Add SMTP_USER + SMTP_PASS (Outlook/Gmail) or RESEND_API_KEY on the server.",
        });
      }
    }),
    after: createAuthMiddleware(async (ctx) => {
      if (ctx.path === "/sign-in/email-otp" || ctx.path === "/email-otp/verify-email") {
        const body = ctx.body as { email?: string } | undefined;
        const email = body?.email;
        if (email && ctx.context.returned && !(ctx.context.returned instanceof Error)) {
          await markOtpLogVerified(email);
        }
      }
    }),
  },
  plugins: [
    emailOTP({
      otpLength: 6,
      expiresIn: 300,
      allowedAttempts: 5,
      storeOTP: "hashed",
      sendVerificationOnSignUp: true,
      overrideDefaultEmailVerification: true,
      sendVerificationOTP: async ({ email, otp, type }) => {
        await sendVerificationOtpEmail({ email, otp, type });
      },
    }),
    nextCookies(),
  ],
});
