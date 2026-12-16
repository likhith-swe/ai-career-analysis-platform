import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  const base = process.env.NEXT_PUBLIC_SITE_URL ?? "https://ats.nexvra.in";
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/"],
        disallow: ["/admin", "/api", "/signin", "/signup", "/checker", "/history", "/interview", "/video", "/settings", "/market"],
      },
    ],
    sitemap: `${base}/sitemap.xml`,
    host: base,
  };
}
