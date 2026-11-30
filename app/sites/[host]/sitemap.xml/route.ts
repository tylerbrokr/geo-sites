import { canonicalHost } from "@/lib/resolve-host";
import { getSiteBundle } from "@/lib/site-data";
import { processPath } from "@/lib/positioning";

// Runs on each request but reads the cached site data (lib/site-data.ts), so
// it makes no database calls when warm. Not cached as a whole response like
// the pages: Next 15 doesn't clear a cached route handler when its tag is
// purged, so a purge would leave this file stale for up to five minutes.
export const dynamic = "force-dynamic";

type SitemapUrl = {
  loc: string;
  lastmod?: string;
  changefreq: string;
  priority: string;
};

export async function GET(_req: Request, { params }: { params: Promise<{ host: string }> }) {
  const { host } = await params;
  const resolved = await getSiteBundle(host);

  if (!resolved) {
    return new Response("Not found", { status: 404 });
  }

  const hostname = canonicalHost(resolved.site);
  const { posts, areas, positioning } = resolved;
  const specialty = processPath(positioning);

  const allUrls: SitemapUrl[] = [
    { loc: "/", changefreq: "weekly", priority: "1.0" },
    { loc: "/about", changefreq: "monthly", priority: "0.8" },
    ...(specialty ? [{ loc: specialty, lastmod: positioning?.updated_at ? positioning.updated_at.slice(0, 10) : undefined, changefreq: "monthly", priority: "0.9" }] : []),
    { loc: "/blog", changefreq: "weekly", priority: "0.9" },
    ...areas.map((a) => ({
      loc: "/areas/" + a.slug,
      lastmod: a.updated_at ? a.updated_at.slice(0, 10) : undefined,
      changefreq: "monthly",
      priority: "0.8",
    })),
    ...posts.map((p) => ({
      loc: "/blog/" + p.slug,
      lastmod: p.updated_at
        ? p.updated_at.slice(0, 10)
        : p.published_at
        ? p.published_at.slice(0, 10)
        : undefined,
      changefreq: "monthly",
      priority: "0.7",
    })),
  ];

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${allUrls
  .map(
    (u) => `  <url>
    <loc>https://${hostname}${u.loc}</loc>${u.lastmod ? `\n    <lastmod>${u.lastmod}</lastmod>` : ""}
    <changefreq>${u.changefreq}</changefreq>
    <priority>${u.priority}</priority>
  </url>`
  )
  .join("\n")}
</urlset>`;

  return new Response(xml, {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
