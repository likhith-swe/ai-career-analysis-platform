"use client";

import { Check, Loader2, TriangleAlert } from "lucide-react";
import { Shell } from "./Shell";

const STEPS = [
  "Reading your recording, frame by frame",
  "Measuring voice level, pace and pauses",
  "AI is listening to every word you said",
  "Scoring each answer and writing your report",
];

export function AnalyzingScreen({
  step,
  stage,
  progress,
  error,
  onRetry,
  onBack,
}: {
  step: number;
  stage: string;
  progress: number;
  error: string;
  onRetry: () => void;
  onBack: () => void;
}) {
  return (
    <Shell tone={error ? "idle" : "rec"} railText="Analysing your interview" right={<span className="chip">{error ? "Needs attention" : "Analysing"}</span>}>
      <div className="analysing">
        <div className="analysing-card">
          {error ? (
            <>
              <span className="eyebrow red">§ Analysis stopped</span>
              <h1 className="page-title" style={{ fontSize: "clamp(32px, 4vw, 54px)" }}>
                Something <em>went wrong</em>
              </h1>
              <p className="notice bad" style={{ marginTop: 20 }} role="alert">
                {error}
              </p>
              <div style={{ display: "flex", gap: 10, marginTop: 22, flexWrap: "wrap" }}>
                <button type="button" className="btn btn-orange" onClick={onRetry}>
                  <TriangleAlert size={14} /> Try analysing again
                </button>
                <button type="button" className="btn" onClick={onBack}>
                  Back to lobby
                </button>
              </div>
            </>
          ) : (
            <>
              <span className="eyebrow orange">§ Interview complete — thank you</span>
              <h1 className="page-title" style={{ fontSize: "clamp(34px, 4.4vw, 62px)" }}>
                Reviewing your <em>answers</em>
              </h1>
              <p className="page-copy" style={{ marginTop: 14 }}>
                Hang tight. Your interviewer is going through the recording and the transcript to see how prepared you are.
              </p>
              <div className={`load-bar ${step >= 2 ? "indeterminate" : ""}`} aria-hidden="true">
                {step < 2 && <span style={{ width: `${Math.round(progress * 100)}%` }} />}
                {step >= 2 && <span />}
              </div>
              <ul className="stage-list">
                {STEPS.map((label, index) => {
                  const state = index < step ? "done" : index === step ? "now" : "";
                  return (
                    <li key={label} className={state}>
                      <span style={{ width: 20, display: "grid", placeItems: "center" }}>
                        {index < step ? <Check size={15} color="#19764e" /> : index === step ? <Loader2 size={15} className="animate-spin" color="#ff4b1f" /> : <span style={{ width: 7, height: 7, background: "var(--line-dark)", display: "block" }} />}
                      </span>
                      {label}
                    </li>
                  );
                })}
              </ul>
              <p className="micro" style={{ marginTop: 18 }}>
                {stage || "Starting…"} {step >= 2 ? "· this can take up to a minute" : ""}
              </p>
            </>
          )}
        </div>
      </div>
    </Shell>
  );
}
