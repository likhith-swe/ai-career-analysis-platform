"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, KeyRound, Mail, RefreshCw, ShieldCheck } from "lucide-react";
import { authClient } from "@/lib/auth-client";

export function AuthForm({
  mode,
  allowedDomains = ["alliance.edu.in"],
  initialError = "",
  currentNonAdminEmail = "",
}: {
  mode: "signin" | "signup" | "admin";
  allowedDomains?: string[];
  initialError?: string;
  currentNonAdminEmail?: string;
}) {
  const router = useRouter();
  const isAdminMode = mode === "admin";
  const [authMethod, setAuthMethod] = useState<"otp" | "password">(isAdminMode ? "password" : "otp");
  const [otpStage, setOtpStage] = useState<"request" | "verify">("request");
  const [otpPurpose, setOtpPurpose] = useState<"sign-in" | "email-verification">("sign-in");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [captchaToken, setCaptchaToken] = useState("");
  const [captchaQuestion, setCaptchaQuestion] = useState("Loading CAPTCHA…");
  const [captchaImage, setCaptchaImage] = useState("");
  const [captchaAnswer, setCaptchaAnswer] = useState("");
  const [busy, setBusy] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");
  const [error, setError] = useState(initialError);

  const loadCaptcha = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/captcha", { cache: "no-store" });
      const data = (await res.json()) as { token?: string; question?: string; imageDataUrl?: string };
      setCaptchaToken(data.token ?? "");
      setCaptchaQuestion(data.question ?? "Refresh challenge");
      setCaptchaImage(data.imageDataUrl ?? "");
      setCaptchaAnswer("");
    } catch {
      setCaptchaQuestion("Challenge unavailable — click refresh");
      setCaptchaImage("");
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
        if (isAdminMode) {
          const meRes = await fetch("/api/auth/me", { cache: "no-store" });
          const me = (await meRes.json()) as { user?: { isAdmin?: boolean } | null };
          if (!me.user?.isAdmin) {
            await authClient.signOut().catch(() => undefined);
            throw new Error("This account does not have administrator privileges.");
          }
          router.push("/admin");
        } else {
          router.push("/");
        }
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
          callbackURL: "/",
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
        callbackURL: isAdminMode ? "/admin" : "/",
      });
      if (result.error) {
        const msg = result.error.message ?? "Invalid email or password.";
        if (msg.toLowerCase().includes("verif")) {
          setAuthMethod("otp");
          await requestOtp("email-verification");
          setBusy(false);
          return;
        }
        if (msg.toLowerCase().includes("invalid") || msg.toLowerCase().includes("credential") || msg.toLowerCase().includes("password")) {
          throw new Error("Invalid email or password. If you signed up with Email OTP and haven't set a password yet, sign in with Email OTP and set a password in Settings.");
        }
        throw new Error(msg);
      }
      if (isAdminMode) {
        const meRes = await fetch("/api/auth/me", { cache: "no-store" });
        const me = (await meRes.json()) as { user?: { isAdmin?: boolean } | null };
        if (!me.user?.isAdmin) {
          await authClient.signOut().catch(() => undefined);
          throw new Error("This account does not have administrator privileges.");
        }
        router.push("/admin");
      } else {
        router.push("/");
      }
      router.refresh();
    } catch (authError) {
      setError(authError instanceof Error ? authError.message : "Authentication failed.");
      setBusy(false);
    }
  }

  const signup = mode === "signup";
  const admin = mode === "admin";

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
        <span className="eyebrow">{admin ? "Restricted access" : signup ? "Persistent evidence file" : "Return to your evidence"}</span>
        <h1 className="page-title" style={{ fontSize: "clamp(58px,8vw,128px)" }}>
          {admin ? (
            <>
              Admin
              <br />
              <em>portal.</em>
            </>
          ) : signup ? (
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
          {admin
            ? "Sign in with an authorized administrator account to inspect student accounts, OTP logs, assessment scores, and CSV exports."
            : signup
              ? "Accounts verify via a 6-digit email OTP before access is granted and stored in PostgreSQL. Your ATS reports, skills, fresher roles, and mock interviews persist under your profile."
              : "Sign in with your verified 6-digit college email OTP or password to retrieve your saved scores, reports, and fresher role matches."}
        </p>
        <div style={{ marginTop: 38 }}>
          {(admin
            ? [
                ["01", "Server-enforced admin role verification"],
                ["02", "Student login audit, OTP logs & score history"],
                ["03", "Full CSV exports for logins & assessment reports"],
              ]
            : [
                ["01", "Score history with quoted evidence"],
                ["02", "Fresher roles ranked by your skill graph"],
                ["03", "Email OTP verified access & PostgreSQL file"],
              ]
          ).map(([number, text]) => (
            <div key={number} style={{ display: "flex", gap: 20, borderTop: "1px solid var(--line)", padding: "16px 0" }}>
              <span className="micro" style={{ color: "var(--orange)" }}>
                {number}
              </span>
              <span>{text}</span>
            </div>
          ))}
        </div>
      </section>

      <section style={{ paddingTop: 26 }}>
        <span className="section-label">{admin ? "Administrator sign in" : signup ? "Create verified account" : "Sign in"}</span>
        <h2 style={{ fontSize: 32, letterSpacing: "-.04em", margin: "20px 0 24px" }}>
          {admin ? "Authenticate as administrator." : signup ? "Verify your email, unlock your file." : "Welcome back to the lab."}
        </h2>

        {admin && currentNonAdminEmail && (
          <p className="notice error" style={{ marginBottom: 18 }}>
            Currently signed in as <strong>{currentNonAdminEmail}</strong> (student role). Sign in with an administrator account to access <code>/admin</code>.
          </p>
        )}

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
            {signup ? "Password + OTP" : "Password"}
          </button>
        </div>

        <p className="notice" style={{ marginBottom: 18 }}>
          {admin ? (
            <><strong>Admin allowlist only:</strong> Sign in with your registered administrator email and password or 6-digit Email OTP.</>
          ) : (
            <><strong>College access only:</strong> Use your Alliance University email ({allowedDomains.map((d) => `@${d}`).join(", ")} or subdomains such as <code>@ced.alliance.edu.in</code>).</>
          )}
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
                {captchaImage && (
                  <div style={{ marginBottom: 10 }}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={captchaImage} alt="Letter CAPTCHA challenge" style={{ display: "block", width: 220, height: 64, border: "1px solid var(--line)" }} />
                  </div>
                )}
                <input
                  id="captcha-answer"
                  className="input"
                  required
                  type="text"
                  autoCapitalize="characters"
                  autoComplete="off"
                  maxLength={6}
                  value={captchaAnswer}
                  onChange={(event) => setCaptchaAnswer(event.target.value.toUpperCase())}
                  placeholder="Enter the 6-character code"
                  style={{ letterSpacing: "0.2em", fontFamily: "IBM Plex Mono, monospace" }}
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

            <button className="btn btn-dark" style={{ width: "100%", marginTop: 14 }} disabled={busy}>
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
                placeholder="student@ced.alliance.edu.in"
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
                {captchaImage && (
                  <div style={{ marginBottom: 10 }}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={captchaImage} alt="Letter CAPTCHA challenge" style={{ display: "block", width: 220, height: 64, border: "1px solid var(--line)" }} />
                  </div>
                )}
                <input
                  id="pw-captcha-answer"
                  className="input"
                  required
                  type="text"
                  autoCapitalize="characters"
                  autoComplete="off"
                  maxLength={6}
                  value={captchaAnswer}
                  onChange={(event) => setCaptchaAnswer(event.target.value.toUpperCase())}
                  placeholder="Enter the 6-character code"
                  style={{ letterSpacing: "0.2em", fontFamily: "IBM Plex Mono, monospace" }}
                />
              </div>
            )}
            {error && (
              <p className="notice error" role="alert">
                {error}
              </p>
            )}
            <button className="btn btn-dark" style={{ width: "100%", marginTop: 18 }} disabled={busy}>
              {busy ? "Processing…" : signup ? "Create account & send OTP" : "Sign in"}
              <ArrowRight size={16} />
            </button>
          </form>
        )}

        <p className="prose-line" style={{ marginTop: 25 }}>
          {admin ? (
            <>
              Student sign in?{" "}
              <Link href="/signin" style={{ color: "var(--orange)", borderBottom: "1px solid" }}>
                Go to student sign in
              </Link>
            </>
          ) : (
            <>
              {signup ? "Already verified?" : "New to ATS·LAB?"}{" "}
              <Link href={signup ? "/signin" : "/signup"} style={{ color: "var(--orange)", borderBottom: "1px solid" }}>
                {signup ? "Sign in with OTP or password" : "Create & verify account"}
              </Link>
            </>
          )}
        </p>
        <p className="micro" style={{ marginTop: 25 }}>
          OTPs are stored hashed in PostgreSQL (5-minute expiry, max 5 attempts). Access and session cookies are granted only after OTP verification succeeds.
        </p>
      </section>
      <style>{`@media(max-width:800px){.site-main>.page-pad:has(form){grid-template-columns:1fr!important}}`}</style>
    </div>
  );
}
