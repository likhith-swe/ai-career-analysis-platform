import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { SiteHeader } from "@/components/SiteHeader";
import { MotionScene } from "@/components/MotionScene";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "ATS·LAB — Evidence-first career instruments", template: "%s — ATS·LAB" },
  description: "Reverse-engineered ATS grading, live Unstop role matching, deliberate mock interviews and measured video analysis.",
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/favicon-16x16.png", sizes: "16x16", type: "image/png" },
      { url: "/favicon-32x32.png", sizes: "32x32", type: "image/png" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  manifest: "/site.webmanifest",
};

export const viewport: Viewport = { themeColor: "#f1efe7", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="en"><body><SiteHeader /><MotionScene /><main className="site-main">{children}</main></body></html>;
}
