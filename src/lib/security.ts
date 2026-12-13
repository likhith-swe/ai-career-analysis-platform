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
  imageDataUrl?: string;
}

const CAPTCHA_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function buildSvgCaptcha(code: string): string {
  const width = 220;
  const height = 64;
  const lines = Array.from({ length: 4 }, () => {
    const x1 = randomInt(0, 40);
    const y1 = randomInt(8, height - 8);
    const x2 = randomInt(width - 40, width);
    const y2 = randomInt(8, height - 8);
    const color = randomInt(0, 1) === 0 ? "#191916" : "#ff4b1f";
    return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${color}" stroke-opacity="0.28" stroke-width="1.5"/>`;
  }).join("");
  const dots = Array.from({ length: 14 }, () => {
    const cx = randomInt(6, width - 6);
    const cy = randomInt(6, height - 6);
    const r = randomInt(1, 2);
    return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="#191916" fill-opacity="0.22"/>`;
  }).join("");
  const chars = code
    .split("")
    .map((ch, idx) => {
      const x = 26 + idx * 31 + randomInt(-2, 3);
      const y = 42 + randomInt(-5, 5);
      const rot = randomInt(-18, 19);
      const color = idx % 3 === 1 ? "#ff4b1f" : "#191916";
      return `<text x="${x}" y="${y}" transform="rotate(${rot} ${x} ${y})" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="28" font-weight="800" fill="${color}" letter-spacing="1">${ch}</text>`;
    })
    .join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="${width}" height="${height}" fill="#ebe8dc"/><rect x="0.5" y="0.5" width="${width - 1}" height="${height - 1}" fill="none" stroke="#191916" stroke-opacity="0.25"/>${lines}${dots}${chars}</svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg, "utf8").toString("base64")}`;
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

  let answer = "";
  for (let i = 0; i < 6; i += 1) {
    answer += CAPTCHA_ALPHABET[randomInt(0, CAPTCHA_ALPHABET.length)];
  }
  const expiresAt = Date.now() + 10 * 60 * 1000;
  const payload = `${answer}:${expiresAt}`;
  const sig = createHmac("sha256", captchaSecret()).update(payload).digest("hex");
  return {
    mode: "challenge",
    token: Buffer.from(`${payload}:${sig}`).toString("base64url"),
    question: "Type the 6 characters shown",
    imageDataUrl: buildSvgCaptcha(answer),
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
    return { ok: false, error: "The captcha is not proper. Enter the 6-character code before continuing." };
  }
  try {
    const decoded = Buffer.from(token, "base64url").toString("utf8");
    const [expectedAnswer, expiresRaw, sig] = decoded.split(":");
    if (!expectedAnswer || !expiresRaw || !sig) {
      return { ok: false, error: "The captcha is not proper. Refresh and try again." };
    }
    const expiresAt = Number(expiresRaw);
    if (!Number.isFinite(expiresAt) || Date.now() > expiresAt) {
      return { ok: false, error: "The captcha has expired. Refresh and try again." };
    }
    const payload = `${expectedAnswer}:${expiresRaw}`;
    const expectedSig = createHmac("sha256", captchaSecret()).update(payload).digest("hex");
    const sigBuf = Buffer.from(sig, "utf8");
    const expBuf = Buffer.from(expectedSig, "utf8");
    if (sigBuf.length !== expBuf.length || !timingSafeEqual(sigBuf, expBuf)) {
      return { ok: false, error: "The captcha is not proper. Refresh and try again." };
    }
    const provided = Buffer.from(answer.trim().toUpperCase(), "utf8");
    const expected = Buffer.from(expectedAnswer.toUpperCase(), "utf8");
    if (provided.length !== expected.length || !timingSafeEqual(provided, expected)) {
      return { ok: false, error: "The captcha is not proper. Please check the letters and try again." };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: "The captcha is not proper. Could not verify CAPTCHA." };
  }
}
