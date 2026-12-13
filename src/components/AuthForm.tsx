"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, ArrowUpRight, KeyRound, Mail, RefreshCw, ShieldCheck } from "lucide-react";
import { authClient } from "@/lib/auth-client";
import type { SocialProviderId, SocialProviderStatus } from "@/lib/better-auth";
import type { EmailDeliveryStatus } from "@/lib/mailer";

export function AuthForm({
  mode,
  providers,
  emailDelivery,
  allowedDomains = ["alliance.edu.in"],
  initialError = "",
}: {
  mode: "signin" | "signup";
  providers: SocialProviderStatus[];
  emailDelivery: EmailDeliveryStatus;
  allowedDomains?: string[];
  initialError?: string;
}) {
  const router = useRouter();
  const [authMethod, setAuthMethod] = useState<"otp" | "password">("otp");
  const [otpStage, setOtpStage] = useState<"request" | "verify">("request");
  const [otpPurpose, setOtpPurpose] = useState<"sign-in" | "email-verification">("sign-in");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [captchaToken, setCaptchaToken] = useState("");
  const [captchaQuestion, setCaptchaQuestion] = useState("Loading challenge…");
  const [captchaAnswer, setCaptchaAnswer] = useState("");
  const [busy, setBusy] = useState(false);
  const [oauthBusy, setOauthBusy] = useState<SocialProviderId | null>(null);
  const [statusMessage, setStatusMessage] = useState("");
  const [error, setError] = useState(initialError);

  const loadCaptcha = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/captcha", { cache: "no-store" });
      const data = (await res.json()) as { token?: string; question?: string };
      setCaptchaToken(data.token ?? "");
      setCaptchaQuestion(data.question ?? "Refresh challenge");
      setCaptchaAnswer("");
    } catch {
      setCaptchaQuestion("Challenge unavailable — click refresh");
    }
  }, []);

  useEffect(() => {
    queueMicrotask(() => {
      void loadCaptcha();
    });
  }, [loadCaptcha]);

  async function requestOtp(purpose: "sign-in" | "email-verification") {
    const normalizedEmail = email.trim().toLowerCase();
    const res = await authClient.emailOtp.sendVerificationOtp({
      email: normalizedEmail,
      type: purpose,
      fetchOptions: {
        headers: {
          "x-captcha-token": captchaToken,
          "x-captcha-answer": captchaAnswer.trim(),
        },
      },
    });
    if (res.error) {
      void loadCaptcha();
      throw new Error(res.error.message ?? "Could not send verification OTP.");
    }
    setOtpPurpose(purpose);
    setOtpStage("verify");
    setOtpCode("");
    setStatusMessage(`A 6-digit verification OTP has been sent to ${normalizedEmail}. Enter it below to unlock access.`);
  }

  async function submitOtpFlow(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setStatusMessage("");
    try {
      const normalizedEmail = email.trim().toLowerCase();
      if (otpStage === "request") {
        await requestOtp("sign-in");
      } else {
        const cleanOtp = otpCode.trim();
        if (cleanOtp.length < 6) {
          throw new Error("Enter the 6-digit verification OTP sent to your email.");
        }
        if (otpPurpose === "email-verification") {
          const verified = await authClient.emailOtp.verifyEmail({
            email: normalizedEmail,
            otp: cleanOtp,
          });
          if (verified.error) {
            throw new Error(verified.error.message ?? "Invalid or expired OTP code.");
          }
        } else {
          const signedIn = await authClient.signIn.emailOtp({
            email: normalizedEmail,
            otp: cleanOtp,
            ...(name.trim().length >= 2 ? { name: name.trim() } : {}),
          });
          if (signedIn.error) {
            throw new Error(signedIn.error.message ?? "Invalid or expired OTP code.");
          }
        }
        router.push("/history");
        router.refresh();
        return;
      }
    } catch (authError) {
      setError(authError instanceof Error ? authError.message : "Email OTP verification failed.");
    } finally {
      setBusy(false);
    }
  }

  async function submitPasswordFlow(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setStatusMessage("");
    try {
      const normalizedEmail = email.trim().toLowerCase();
      if (mode === "signup") {
        const result = await authClient.signUp.email({
          name: name.trim(),
          email: normalizedEmail,
          password,
          callbackURL: "/history",
          fetchOptions: {
            headers: {
              "x-captcha-token": captchaToken,
              "x-captcha-answer": captchaAnswer.trim(),
            },
          },
        });
        if (result.error) {
          void loadCaptcha();
          throw new Error(result.error.message ?? "Could not create account.");
        }
        setAuthMethod("otp");
        setOtpPurpose("email-verification");
        setOtpStage("verify");
        setOtpCode("");
        setStatusMessage(`Account created for ${normalizedEmail}. Verify the 6-digit OTP sent to your email before signing in.`);
        setBusy(false);
        return;
      }

      const result = await authClient.signIn.email({
        email: normalizedEmail,
        password,
        callbackURL: "/history",
      });
      if (result.error) {
        const msg = result.error.message ?? "Invalid email or password.";
        if (msg.toLowerCase().includes("verif")) {
          setAuthMethod("otp");
          await requestOtp("email-verification");
          setBusy(false);
          return;
        }
        throw new Error(msg);
      }
      router.push("/history");
      router.refresh();
    } catch (authError) {
      setError(authError instanceof Error ? authError.message : "Authentication failed.");
      setBusy(false);
    }
  }

  async function signInWithProvider(provider: SocialProviderStatus) {
    if (!provider.configured) {
      setError(`${provider.label} OAuth is not configured yet. Add ${provider.idEnv} and ${provider.secretEnv} to your server environment.`);
      return;
    }
    setOauthBusy(provider.id);
    setError("");
    try {
      const result = await authClient.signIn.social({
        provider: provider.id,
        callbackURL: "/history",
        errorCallbackURL: mode === "signup" ? "/signup" : "/signin",
      });
      if (result.error) throw new Error(result.error.message ?? `${provider.label} sign-in could not start.`);
    } catch (authError) {
      setError(authError instanceof Error ? authError.message : `${provider.label} sign-in failed.`);
      setOauthBusy(null);
    }
  }

  const signup = mode === "signup";
  const pendingProviders = providers.filter((item) => !item.configured);

  return (
    <div
      className="page-pad"
      style={{
        minHeight: "calc(100svh - var(--header))",
        display: "grid",
        gridTemplateColumns: "1.15fr .85fr",
        gap: "8vw",
        alignItems: "center",
        paddingTop: 55,
        paddingBottom: 55,
      }}
    >
      <section>
        <span className="eyebrow">{signup ? "Persistent evidence file" : "Return to your evidence"}</span>
        <h1 className="page-title" style={{ fontSize: "clamp(58px,8vw,128px)" }}>
          {signup ? (
            <>
              Keep every
              <br />
              <em>point.</em>
            </>
          ) : (
            <>
              Pick up
              <br />
              the <em>thread.</em>
            </>
          )}
        </h1>
        <p className="page-copy" style={{ marginTop: 35 }}>
          {signup
            ? "Accounts verify via a 6-digit email OTP before access is granted and stored in PostgreSQL. Your ATS reports, skills, fresher roles, and mock interviews persist under your profile."
            : "Sign in with a verified 6-digit email OTP, password, or connected OAuth provider to reopen your reports and fresher role matches."}
        </p>
        <div style={{ marginTop: 38 }}>
          {[
            ["01", "Score history with quoted evidence"],
            ["02", "Fresher roles ranked by your skill graph"],
            ["03", "Email OTP verified access & PostgreSQL file"],
          ].map(([number, text]) => (
            <div key={number} style={{ display: "flex", gap: 20, borderTop: "1px solid var(--line)", padding: "16px 0" }}>
              <span className="micro" style={{ color: "var(--orange)" }}>
                {number}
              </span>
              <span>{text}</span>
            </div>
          ))}
        </div>
      </section>

      <section style={{ borderTop: "1px solid var(--ink)", paddingTop: 26 }}>
        <span className="section-label">{signup ? "Create verified account" : "Sign in"}</span>
        <h2 style={{ fontSize: 32, letterSpacing: "-.04em", margin: "20px 0 24px" }}>
          {signup ? "Verify your email, unlock your file." : "Welcome back to the lab."}
        </h2>

        <div style={{ marginBottom: 22 }}>
          <span className="field-label" style={{ marginBottom: 10 }}>
            Continue with provider
          </span>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 8 }}>
            {providers.map((provider) => {
              const isBusy = oauthBusy === provider.id;
              return (
                <button
                  key={provider.id}
                  type="button"
                  className={`btn btn-small ${provider.configured ? "" : "btn-quiet"}`}
                  style={{
                    width: "100%",
                    justifyContent: "space-between",
                    opacity: provider.configured ? 1 : 0.65,
                  }}
                  disabled={busy || oauthBusy !== null}
                  onClick={() => void signInWithProvider(provider)}
                  title={
                    provider.configured
                      ? `Continue with ${provider.label}`
                      : `Requires ${provider.idEnv} and ${provider.secretEnv}`
                  }
                >
                  <span>{isBusy ? `Opening ${provider.label}…` : provider.label}</span>
                  {provider.configured ? <ArrowUpRight size={12} /> : <span style={{ fontSize: 8 }}>Key needed</span>}
                </button>
              );
            })}
          </div>
          {pendingProviders.length > 0 && (
            <p className="micro" style={{ marginTop: 10 }}>
              Pending OAuth env keys: {pendingProviders.map((item) => item.idEnv).join(", ")}.
            </p>
          )}
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 14, margin: "20px 0" }}>
          <span style={{ flex: 1, height: 1, background: "var(--line)" }} />
          <span className="micro">Mail OTP / Password</span>
          <span style={{ flex: 1, height: 1, background: "var(--line)" }} />
        </div>

        <div className="tab-row" style={{ marginBottom: 18 }}>
          <button
            type="button"
            className={`tab ${authMethod === "otp" ? "active" : ""}`}
            onClick={() => {
              setAuthMethod("otp");
              setError("");
            }}
          >
            <Mail size={12} style={{ display: "inline", marginRight: 6 }} />
            Email OTP
          </button>
          <button
            type="button"
            className={`tab ${authMethod === "password" ? "active" : ""}`}
            onClick={() => {
              setAuthMethod("password");
              setOtpStage("request");
              setError("");
              setStatusMessage("");
            }}
          >
            <KeyRound size={12} style={{ display: "inline", marginRight: 6 }} />
            Password + OTP
          </button>
        </div>

        <p className="notice" style={{ marginBottom: 14 }}>
          <strong>College access only:</strong> Use your Alliance University email ({allowedDomains.map((d) => `@${d}`).join(", ")} or subdomains such as <code>@ced.alliance.edu.in</code>).
        </p>
        <p className={`notice ${emailDelivery.configured ? "success" : ""}`} style={{ marginBottom: 18 }}>
          {emailDelivery.configured
            ? `Email OTP delivery connected (${emailDelivery.label}). Only verified OTP logins unlock access and save to PostgreSQL.`
            : "Email OTP delivery needs SMTP_USER + SMTP_PASS (Outlook/Gmail) or RESEND_API_KEY on the server before real OTP emails can be sent."}
        </p>

        {authMethod === "otp" ? (
          <form onSubmit={submitOtpFlow}>
            {signup && otpStage === "request" && (
              <div className="field">
                <label className="field-label" htmlFor="otp-name">
                  Name
                </label>
                <input
                  id="otp-name"
                  className="input"
                  required
                  minLength={2}
                  autoComplete="name"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="Your name"
                />
              </div>
            )}
            <div className="field">
              <label className="field-label" htmlFor="otp-email">
                College Email
              </label>
              <input
                id="otp-email"
                className="input"
                required
                type="email"
                autoComplete="email"
                readOnly={otpStage === "verify"}
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="student@ced.alliance.edu.in"
              />
            </div>

            {otpStage === "request" && (
              <div className="field" style={{ padding: 14, border: "1px solid var(--line)", background: "rgba(25,25,22,.025)" }}>
                <label className="field-label" htmlFor="captcha-answer">
                  <span><ShieldCheck size={12} style={{ display: "inline", marginRight: 6 }} />CAPTCHA: {captchaQuestion}</span>
                  <button type="button" onClick={() => void loadCaptcha()} style={{ border: 0, background: "none", textDecoration: "underline", fontSize: 11, cursor: "pointer" }}>
                    Refresh
                  </button>
                </label>
                <input
                  id="captcha-answer"
                  className="input"
                  required
                  inputMode="numeric"
                  value={captchaAnswer}
                  onChange={(event) => setCaptchaAnswer(event.target.value)}
                  placeholder="Enter answer"
                />
              </div>
            )}

            {otpStage === "verify" && (
              <div className="field">
                <label className="field-label" htmlFor="otp-code">
                  <span>6-digit Email OTP</span>
                  <span>Expires in 5m</span>
                </label>
                <input
                  id="otp-code"
                  className="input"
                  required
                  inputMode="numeric"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  autoComplete="one-time-code"
                  value={otpCode}
                  onChange={(event) => setOtpCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
                  placeholder="123456"
                  style={{ letterSpacing: "0.28em", fontFamily: "IBM Plex Mono, monospace", fontSize: 22 }}
                />
              </div>
            )}

            {statusMessage && (
              <p className="notice success" role="status">
                {statusMessage}
              </p>
            )}
            {error && (
              <p className="notice error" role="alert">
                {error}
              </p>
            )}

            <button className="btn btn-dark" style={{ width: "100%", marginTop: 14 }} disabled={busy || oauthBusy !== null}>
              {busy
                ? otpStage === "request"
                  ? "Sending OTP…"
                  : "Verifying OTP…"
                : otpStage === "request"
                  ? "Send 6-digit OTP"
                  : "Verify OTP & grant access"}
              <ArrowRight size={16} />
            </button>

            {otpStage === "verify" && (
              <div style={{ display: "flex", gap: 10, marginTop: 12 }}>
                <button
                  type="button"
                  className="btn btn-small"
                  style={{ flex: 1 }}
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    setError("");
                    try {
                      await requestOtp(otpPurpose);
                    } catch (err) {
                      setError(err instanceof Error ? err.message : "Could not resend OTP.");
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  <RefreshCw size={12} /> Resend OTP
                </button>
                <button
                  type="button"
                  className="btn btn-small btn-quiet"
                  style={{ flex: 1 }}
                  disabled={busy}
                  onClick={() => {
                    setOtpStage("request");
                    setOtpCode("");
                    setStatusMessage("");
                    setError("");
                  }}
                >
                  Use different email
                </button>
              </div>
            )}
          </form>
        ) : (
          <form onSubmit={submitPasswordFlow}>
            {signup && (
              <div className="field">
                <label className="field-label" htmlFor="name">
                  Name
                </label>
                <input
                  id="name"
                  className="input"
                  required
                  minLength={2}
                  autoComplete="name"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="Your name"
                />
              </div>
            )}
            <div className="field">
              <label className="field-label" htmlFor="email">
                Email
              </label>
              <input
                id="email"
                className="input"
                required
                type="email"
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="you@example.com"
              />
            </div>
            <div className="field">
              <label className="field-label" htmlFor="password">
                Password{signup && <span>8+ characters</span>}
              </label>
              <input
                id="password"
                className="input"
                required
                minLength={8}
                type="password"
                autoComplete={signup ? "new-password" : "current-password"}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="••••••••"
              />
            </div>
            {signup && (
              <div className="field" style={{ padding: 14, border: "1px solid var(--line)", background: "rgba(25,25,22,.025)" }}>
                <label className="field-label" htmlFor="pw-captcha-answer">
                  <span><ShieldCheck size={12} style={{ display: "inline", marginRight: 6 }} />CAPTCHA: {captchaQuestion}</span>
                  <button type="button" onClick={() => void loadCaptcha()} style={{ border: 0, background: "none", textDecoration: "underline", fontSize: 11, cursor: "pointer" }}>
                    Refresh
                  </button>
                </label>
                <input
                  id="pw-captcha-answer"
                  className="input"
                  required
                  inputMode="numeric"
                  value={captchaAnswer}
                  onChange={(event) => setCaptchaAnswer(event.target.value)}
                  placeholder="Enter answer"
                />
              </div>
            )}
            {error && (
              <p className="notice error" role="alert">
                {error}
              </p>
            )}
            <button className="btn btn-dark" style={{ width: "100%", marginTop: 18 }} disabled={busy || oauthBusy !== null}>
              {busy ? "Processing…" : signup ? "Create account & send OTP" : "Sign in"}
              <ArrowRight size={16} />
            </button>
          </form>
        )}

        <p className="prose-line" style={{ marginTop: 25 }}>
          {signup ? "Already verified?" : "New to ATS·LAB?"}{" "}
          <Link href={signup ? "/signin" : "/signup"} style={{ color: "var(--orange)", borderBottom: "1px solid" }}>
            {signup ? "Sign in with OTP" : "Create & verify account"}
          </Link>
        </p>
        <p className="micro" style={{ marginTop: 25 }}>
          OTPs are stored hashed in PostgreSQL (5-minute expiry, max 5 attempts). Access and session cookies are granted only after OTP verification succeeds.
        </p>
      </section>
      <style>{`@media(max-width:800px){.site-main>.page-pad:has(form){grid-template-columns:1fr!important}}`}</style>
    </div>
  );
}
