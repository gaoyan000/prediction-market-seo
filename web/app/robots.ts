import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  // Private until data rights are confirmed: set ALLOW_INDEXING=1 to open the site to crawlers.
  if (process.env.ALLOW_INDEXING !== "1") return { rules: { userAgent: "*", disallow: "/" } };
  return { rules: { userAgent: "*", allow: "/", disallow: "/search" }, sitemap: `${process.env.SITE_URL ?? ""}/sitemap.xml` };
}
