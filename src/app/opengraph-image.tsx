import { ImageResponse } from "next/og";

export const runtime = "edge";
export const alt = "ATS·LAB — Evidence-first career instruments";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "72px 88px",
          background: "#F1EFE7",
          color: "#191916",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", maxWidth: 680 }}>
          <div
            style={{
              fontSize: 22,
              letterSpacing: "0.18em",
              textTransform: "uppercase",
              color: "#FF5C35",
              fontWeight: 700,
              marginBottom: 22,
            }}
          >
            ATS·LAB · ALLIANCE UNIVERSITY
          </div>
          <div
            style={{
              fontSize: 74,
              fontWeight: 800,
              lineHeight: 0.98,
              letterSpacing: "-0.04em",
              color: "#111923",
              marginBottom: 26,
            }}
          >
            Evidence in. Direction out.
          </div>
          <div
            style={{
              fontSize: 28,
              lineHeight: 1.4,
              color: "#55544d",
            }}
          >
            ATS Resume Grading · Fresher Role Market · Mock Interviews · AI Video Assessment
          </div>
          <div
            style={{
              marginTop: 34,
              fontSize: 22,
              fontWeight: 700,
              color: "#111923",
            }}
          >
            ats.nexvra.in
          </div>
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            width: 300,
            height: 300,
            borderRadius: 64,
            background: "#111923",
            boxShadow: "0 24px 60px rgba(17,25,35,0.22)",
          }}
        >
          <svg viewBox="0 0 64 64" width="240" height="240">
            <rect width="64" height="64" rx="14" fill="#111923" />
            <path d="M21 10 H38 L46 18 V51 A3 3 0 0 1 43 54 H21 A3 3 0 0 1 18 51 V13 A3 3 0 0 1 21 10 Z" fill="#F5F1E8" />
            <path d="M38 10 L46 18 H41 A3 3 0 0 1 38 15 Z" fill="#C4BCA6" />
            <rect x="23" y="20" width="14" height="4" rx="2" fill="#111923" />
            <rect x="23" y="27.5" width="19" height="4" rx="2" fill="#111923" />
            <rect x="23" y="46" width="11" height="4" rx="2" fill="#111923" />
            <rect x="12" y="34" width="40" height="7" rx="3.5" fill="#FF5C35" />
          </svg>
        </div>
      </div>
    ),
    { ...size },
  );
}
