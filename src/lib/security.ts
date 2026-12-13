import { createHmac, randomInt, timingSafeEqual } from "node:crypto";

const DEFAULT_ALLOWED_DOMAINS = ["alliance.edu.in"];

function captchaSecret() {
  return process.env.BETTER_AUTH_SECRET?.trim() || "ats-lab-dev-captcha-secret";
}

export function getAllowedEmailDomains(): string[] {
  const raw = process.env.ALLOWED_EMAIL_DOMAINS?.trim();
  if (!raw) return DEFAULT_ALLOWED_DOMAINS;
  if (raw === "*") return ["*"];
  return raw
    .split(",")
    .map((item) => item.trim().toLowerCase().replace(/^@/, ""))
    .filter(Boolean);
}

export function getAdminEmails(): Set<string> {
  const raw = process.env.ADMIN_EMAILS ?? "";
  return new Set(
    raw
      .split(",")
      .map((entry) => entry.trim().toLowerCase())
      .filter(Boolean),
  );
}

/** Checks whether an email belongs to an allowed college domain (e.g. alliance.edu.in / ced.alliance.edu.in) or an admin allowlist. */
export function isCollegeEmailAllowed(email: string): boolean {
  const normalized = email.trim().toLowerCase();
  const atIndex = normalized.lastIndexOf("@");
  if (atIndex < 1) return false;
  if (getAdminEmails().has(normalized)) return true;

  const domain = normalized.slice(atIndex + 1);
  const allowed = getAllowedEmailDomains();
  if (allowed.includes("*")) return true;
  return allowed.some((entry) => domain === entry || domain.endsWith(`.${entry}`));
}

export interface CaptchaChallenge {
  mode: "turnstile" | "challenge";
  siteKey?: string;
  token: string;
  question: string;
}

export function createCaptchaChallenge(): CaptchaChallenge {
  const turnstileSiteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim();
  const turnstileSecret = process.env.TURNSTILE_SECRET_KEY?.trim();
  if (turnstileSiteKey && turnstileSecret) {
    return {
      mode: "turnstile",
      siteKey: turnstileSiteKey,
      token: "",
      question: "Complete the Cloudflare verification below.",
    };
  }

  const left = randomInt(11, 49);
  const right = randomInt(2, 19);
  const answer = String(left + right);
  const expiresAt = Date.now() + 10 * 60 * 1000;
  const payload = `${answer}:${expiresAt}`;
  const sig = createHmac("sha256", captchaSecret()).update(payload).digest("hex");
  return {
    mode: "challenge",
    token: Buffer.from(`${payload}:${sig}`).toString("base64url"),
    question: `${left} + ${right} = ?`,
  };
}

export async function verifyCaptchaChallenge(token: string, answer: string): Promise<{ ok: boolean; error?: string }> {
  const turnstileSecret = process.env.TURNSTILE_SECRET_KEY?.trim();
  if (turnstileSecret && process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim()) {
    if (!token) return { ok: false, error: "Please complete the CAPTCHA verification first." };
    try {
      const form = new URLSearchParams();
      form.set("secret", turnstileSecret);
      form.set("response", token);
      const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
        method: "POST",
        body: form,
      });
      const data = (await res.json()) as { success?: boolean };
      return data.success ? { ok: true } : { ok: false, error: "CAPTCHA verification failed. Please try again." };
    } catch {
      return { ok: false, error: "Could not verify CAPTCHA." };
    }
  }

  if (!token || !answer.trim()) {
    return { ok: false, error: "Solve the CAPTCHA check before requesting an OTP or creating an account." };
  }
  try {
    const decoded = Buffer.from(token, "base64url").toString("utf8");
    const [expectedAnswer, expiresRaw, sig] = decoded.split(":");
    if (!expectedAnswer || !expiresRaw || !sig) {
      return { ok: false, error: "Invalid CAPTCHA token. Refresh and try again." };
    }
    const expiresAt = Number(expiresRaw);
    if (!Number.isFinite(expiresAt) || Date.now() > expiresAt) {
      return { ok: false, error: "CAPTCHA expired. Refresh the challenge and try again." };
    }
    const payload = `${expectedAnswer}:${expiresRaw}`;
    const expectedSig = createHmac("sha256", captchaSecret()).update(payload).digest("hex");
    const sigBuf = Buffer.from(sig, "utf8");
    const expBuf = Buffer.from(expectedSig, "utf8");
    if (sigBuf.length !== expBuf.length || !timingSafeEqual(sigBuf, expBuf)) {
      return { ok: false, error: "Invalid CAPTCHA signature. Refresh and try again." };
    }
    if (answer.trim() !== expectedAnswer) {
      return { ok: false, error: "Incorrect CAPTCHA answer. Please solve the math check and retry." };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: "Could not verify CAPTCHA." };
  }
}
