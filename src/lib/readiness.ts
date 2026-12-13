export type ReadinessBand = {
  key: "good" | "mid" | "low" | "none";
  label: string;
  headline: [string, string];
};

/** Turns a 0-100 readiness score into the plain "prepared or not" answer shown to the student. */
export function readinessBand(score: number | null): ReadinessBand {
  if (score === null) return { key: "none", label: "Not measured", headline: ["Answers not", "measured"] };
  if (score >= 75) return { key: "good", label: "Interview-ready", headline: ["You are", "ready"] };
  if (score >= 55) return { key: "mid", label: "Almost ready", headline: ["Almost", "there"] };
  return { key: "low", label: "Not ready yet", headline: ["Not ready", "yet"] };
}

export function formatClock(totalSeconds: number) {
  const safe = Math.max(0, Math.round(totalSeconds));
  return `${Math.floor(safe / 60)}:${String(safe % 60).padStart(2, "0")}`;
}

export function scoreTone(score: number | null) {
  if (score === null) return "";
  return score >= 75 ? "good" : score >= 55 ? "mid" : "low";
}
