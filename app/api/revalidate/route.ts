import { NextRequest, NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { resolveHost, canonicalHost } from "@/lib/resolve-host";
import { hostTag } from "@/lib/site-data";
import { siteHostsToPurge } from "@/lib/purge-hosts";

/**
 * On-demand revalidation webhook.
 *
 * Called by geo-production's purge-site-cache sweep (which drains the
 * site_cache_purges table) with the shared REVALIDATE_SECRET in
 * x-revalidate-secret. Body shape, unchanged:
 *
 *   { hostname: "agent.mygeosite.com", paths: ["/", "/blog/foo"] }
 *
 * hostname is the site's custom domain (no www) or its subdomain host.
 *
 * Pages are cached per host (app/sites/[host]/...), and one site answers on
 * several hosts (subdomain, custom domain, www and not). So a purge clears
 * EVERY cached page and query for all of that site's hosts, whatever paths
 * were sent: a post title shows on the home page, the blog, the footer of
 * every page, the sitemap and llms.txt, so purging only the listed paths
 * would leave stale copies everywhere else. `paths` is accepted and echoed
 * back for compatibility; an empty or missing list also purges the site.
 */
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const secret = req.headers.get("x-revalidate-secret");
  if (!secret || secret !== process.env.REVALIDATE_SECRET) {
    return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
  }

  let body: { hostname?: string; paths?: string[] };
  try {
    body = (await req.json()) ?? {};
  } catch {
    return NextResponse.json({ ok: false, error: "invalid json" }, { status: 400 });
  }

  const paths = Array.isArray(body.paths) && body.paths.length > 0 ? body.paths : ["/"];
  const hostname = typeof body.hostname === "string" ? body.hostname.trim() : "";
  if (!hostname) {
    return NextResponse.json({ ok: false, error: "hostname required" }, { status: 400 });
  }

  // Look the site up fresh (not from cache) to find its other hosts. A host
  // that no longer resolves (a renamed subdomain) still has its own cached
  // pages cleared.
  let site = null;
  try {
    site = (await resolveHost(hostname))?.site ?? null;
  } catch {
    // Supabase unreachable: still clear the host we were given.
  }
  const hosts = siteHostsToPurge(hostname, site, site ? canonicalHost(site) : null);

  // Every cached query is tagged host:<host>, and a page built from them
  // carries the same tag, so this clears the data and the pages together.
  for (const h of hosts) {
    revalidateTag(hostTag(h));
  }

  return NextResponse.json({ ok: true, revalidated: paths, hosts });
}
