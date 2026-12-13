import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { SiteHeader } from "@/components/SiteHeader";
import { MotionScene } from "@/components/MotionScene";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "ATS·LAB — Evidence-first career instruments", template: "%s — ATS·LAB" },
  description: "Evidence-first ATS grading, live Unstop role matching, deliberate mock interviews and measured video analysis.",
  icons: {
    icon: [{ url: "/favicon.svg", type: "image/svg+xml" }],
    shortcut: [{ url: "/favicon.svg", type: "image/svg+xml" }],
    apple: [{ url: "/favicon.svg", type: "image/svg+xml" }],
  },
  manifest: "/site.webmanifest",
};

export const viewport: Viewport = { themeColor: "#f1efe7", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="en"><body><SiteHeader /><MotionScene /><main className="site-main">{children}</main></body></html>;
}
