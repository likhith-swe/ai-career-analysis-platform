import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(self), microphone=(self), geolocation=(), payment=(), usb=(), browsing-topics=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
  { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
  {
    key: "Content-Security-Policy",
    value:
      "default-src 'self'; base-uri 'self'; object-src 'none'; frame-ancestors 'none'; form-action 'self'; script-src 'self' 'unsafe-inline' https://challenges.cloudflare.com; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'self' https://challenges.cloudflare.com; font-src 'self' data:; worker-src 'self' blob:; frame-src https://challenges.cloudflare.com; upgrade-insecure-requests",
  },
  ...(process.env.NODE_ENV === "production"
    ? [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" }]
    : []),
];

const noIndexHeaders = [{ key: "X-Robots-Tag", value: "noindex, nofollow, noarchive, nosnippet" }];
const privateNoStoreHeaders = [
  { key: "Cache-Control", value: "private, no-store, max-age=0" },
  ...noIndexHeaders,
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async headers() {
    return [
      { source: "/(.*)", headers: securityHeaders },
      { source: "/api/:path*", headers: privateNoStoreHeaders },
      { source: "/admin/:path*", headers: privateNoStoreHeaders },
      { source: "/signin", headers: noIndexHeaders },
      { source: "/signup", headers: noIndexHeaders },
      { source: "/history", headers: privateNoStoreHeaders },
      { source: "/settings", headers: privateNoStoreHeaders },
      { source: "/checker", headers: noIndexHeaders },
      { source: "/interview", headers: noIndexHeaders },
      { source: "/video", headers: noIndexHeaders },
      { source: "/market", headers: noIndexHeaders },
    ];
  },
};

export default nextConfig;
