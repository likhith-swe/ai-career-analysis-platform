"use client";

import { FormEvent, useState } from "react";
import { KeyRound } from "lucide-react";

export function PasswordSettingsCard({ email }: { email: string }) {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setMessage("");
    setError("");
    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    if (password !== confirm) {
      setError("Passwords do not match.");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/auth/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const data = (await res.json()) as { ok?: boolean; message?: string; error?: string };
      if (!res.ok || !data.ok) {
        throw new Error(data.error ?? "Could not save password.");
      }
      setPassword("");
      setConfirm("");
      setMessage(data.message ?? "Password saved.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save password.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={{ borderTop: "1px solid var(--ink)", marginTop: 20, paddingTop: 25, marginBottom: 34 }}>
      <span className="section-label">Account password · {email}</span>
      <h2 style={{ fontSize: 28, letterSpacing: "-.04em", margin: "16px 0 10px" }}>Set or update login password</h2>
      <p className="prose-line" style={{ marginBottom: 18 }}>
        Once a password is saved to your PostgreSQL account, you can sign in with either Email + Password or 6-digit Email OTP.
      </p>
      <form onSubmit={onSubmit}>
        <div className="field">
          <label className="field-label" htmlFor="new-password">New password (min 8 chars)</label>
          <input
            id="new-password"
            className="input"
            type="password"
            minLength={8}
            required
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
          />
        </div>
        <div className="field">
          <label className="field-label" htmlFor="confirm-password">Confirm password</label>
          <input
            id="confirm-password"
            className="input"
            type="password"
            minLength={8}
            required
            autoComplete="new-password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            placeholder="••••••••"
          />
        </div>
        {message && <p className="notice success" role="status">{message}</p>}
        {error && <p className="notice error" role="alert">{error}</p>}
        <button className="btn btn-dark" type="submit" disabled={busy} style={{ marginTop: 12 }}>
          <KeyRound size={15} /> {busy ? "Saving…" : "Save login password"}
        </button>
      </form>
    </div>
  );
}
