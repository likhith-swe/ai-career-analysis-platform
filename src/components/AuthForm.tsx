"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { authClient } from "@/lib/auth-client";
import type { SocialProviderId, SocialProviderStatus } from "@/lib/better-auth";

export function AuthForm({
  mode,
  providers,
  initialError = "",
}: {
  mode: "signin" | "signup";
  providers: SocialProviderStatus[];
  initialError?: string;
}) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [oauthBusy, setOauthBusy] = useState<SocialProviderId | null>(null);
  const [error, setError] = useState(initialError);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const normalizedEmail = email.trim().toLowerCase();
      if (mode === "signup") {
        const result = await authClient.signUp.email({
          name: name.trim(),
          email: normalizedEmail,
          password,
          callbackURL: "/history",
        });
        if (result.error) throw new Error(result.error.message ?? "Could not create account.");
      } else {
        const result = await authClient.signIn.email({
          email: normalizedEmail,
          password,
          callbackURL: "/history",
        });
        if (result.error) throw new Error(result.error.message ?? "Invalid email or password.");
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
            ? "One account holds your ATS reports, selected skills, saved Unstop roles, interview answers and video reports. Existing guest work is claimed into the account on first entry."
            : "Sign in with email or a connected OAuth provider to reopen your reports and continue an in-progress mock. Your current guest work will be merged into this account."}
        </p>
        <div style={{ marginTop: 38 }}>
          {[
            ["01", "Score history with quoted evidence"],
            ["02", "Live roles ranked by your skill graph"],
            ["03", "Comparable interview and video rehearsals"],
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
        <span className="section-label">{signup ? "Create account" : "Sign in"}</span>
        <h2 style={{ fontSize: 32, letterSpacing: "-.04em", margin: "20px 0 28px" }}>
          {signup ? "Your career file, not another dashboard." : "Welcome back to the lab."}
        </h2>

        <div style={{ marginBottom: 24 }}>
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

        <div style={{ display: "flex", alignItems: "center", gap: 14, margin: "22px 0" }}>
          <span style={{ flex: 1, height: 1, background: "var(--line)" }} />
          <span className="micro">Or with email</span>
          <span style={{ flex: 1, height: 1, background: "var(--line)" }} />
        </div>

        <form onSubmit={submit}>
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
          {error && (
            <p className="notice error" role="alert">
              {error}
            </p>
          )}
          <button className="btn btn-dark" style={{ width: "100%", marginTop: 18 }} disabled={busy || oauthBusy !== null}>
            {busy ? "Opening your file…" : signup ? "Create account" : "Sign in"}
            <ArrowRight size={16} />
          </button>
        </form>
        <p className="prose-line" style={{ marginTop: 25 }}>
          {signup ? "Already have a file?" : "New to ATS·LAB?"}{" "}
          <Link href={signup ? "/signin" : "/signup"} style={{ color: "var(--orange)", borderBottom: "1px solid" }}>
            {signup ? "Sign in" : "Create an account"}
          </Link>
        </p>
        <p className="micro" style={{ marginTop: 25 }}>
          Passwords use salted scrypt hashing via Better Auth. OAuth providers and HTTP-only sessions are persisted in PostgreSQL.
        </p>
      </section>
      <style>{`@media(max-width:800px){.site-main>.page-pad:has(form){grid-template-columns:1fr!important}}`}</style>
    </div>
  );
}
