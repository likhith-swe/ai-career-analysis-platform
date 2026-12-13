import type { ReactNode } from "react";

export function Shell({
  children,
  fit = false,
  tone = "idle",
  railText = "Mock interview room · 01",
  right,
}: {
  children: ReactNode;
  fit?: boolean;
  tone?: "rec" | "ok" | "idle";
  railText?: string;
  right?: ReactNode;
}) {
  return (
    <div className={fit ? "analyzer-app analyzer-fullscreen" : "analyzer-app"}>
      <div className="analyzer-subbar">
        <div className="analyzer-subbar-left">
          <span className={`live-dot ${tone === "ok" ? "green" : tone === "idle" ? "grey" : ""}`} />
          <span className="micro" style={{ margin: 0 }}>{railText}</span>
        </div>
        <div className="topbar-right">{right}</div>
      </div>
      <div className={`analyzer-body${fit ? " fit" : ""}`}>{children}</div>
    </div>
  );
}
