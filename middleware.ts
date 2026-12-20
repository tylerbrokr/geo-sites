import { NextFetchEvent, NextRequest, NextResponse } from "next/server";
import { classifyVisit } from "./lib/visit-log";
import { sitePath, VALID_HOST } from "./lib/site-path";
import { isKnownHost } from "./lib/known-hosts";

const PARENT = (process.env.NEXT_PUBLIC_SITES_PARENT_DOMAIN || "sites.geoemployee.com").toLowerCase();

/**
 * Edge middleware:
 *
 * 1. www-first canonicalization for custom domains. Apex (`example.com`) 301s
 *    to `www.example.com`. Subdomains on the parent are left alone.
 *
 * 2. Rewrite every request to /sites/<host><path> (app/sites/[host]/...), so
 *    the host is part of the route and each page can be generated once and
 *    served from cache. Visitors keep their own address; /sites never shows.
 *    Because EVERY request is rewritten, a visitor asking for /sites/<other
 *    host>/... directly lands on /sites/<their host>/sites/... and gets a
 *    404: one site can never be served on another site's host.
 *    Hosts that aren't a live site get a plain 404 here without rendering.
 *    Addresses no page can match go to the site's 404 page, which is never
 *    cached. Either way junk requests never fill the page cache.
 *
 * 3. Proof log. A request from an AI crawler, a search crawler, or a person
 *    an AI assistant or search engine sent here is recorded in site_visits
 *    (host, path, kind, agent only; no IP, no raw user agent). Fire and
 *    forget: the response never waits on it.
 */
export async function middleware(req: NextRequest, event: NextFetchEvent) {
  const url = req.nextUrl;
  const host = (req.headers.get("x-forwarded-host") || req.headers.get("host") || "").split(":")[0].toLowerCase();

  // Browsers ask for /favicon.ico on their own. Send them to the generated
  // per-agent icon (app/favicon.svg) instead of a 404.
  if (url.pathname === "/favicon.ico") {
    return NextResponse.redirect(new URL("/favicon.svg", req.url), 308);
  }

  // Skip Next internals + the revalidate webhook.
  if (
    url.pathname.startsWith("/_next") ||
    url.pathname === "/api/revalidate"
  ) {
    return NextResponse.next();
  }

  const isParentSubdomain = host.endsWith(`.${PARENT}`) || host === PARENT;
  const isApexCustom = !isParentSubdomain && !host.startsWith("www.") && host.split(".").length === 2;

  if (isApexCustom) {
    const redirectUrl = new URL(url.pathname + url.search, `https://www.${host}`);
    return NextResponse.redirect(redirectUrl, 301);
  }

  const visit = classifyVisit(req.headers.get("user-agent"), req.headers.get("referer"));
  if (visit && process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    event.waitUntil(
      fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/site_visits`, {
        method: "POST",
        headers: { "Content-Type": "application/json", apikey: anon, Authorization: `Bearer ${anon}`, Prefer: "return=minimal" },
        body: JSON.stringify({ host, path: url.pathname.slice(0, 512), kind: visit.kind, agent: visit.agent }),
      }).catch(() => {}),
    );
  }

  // A host that isn't a live site: plain 404, nothing rendered.
  if (!VALID_HOST.test(host) || !(await isKnownHost(host, (p) => event.waitUntil(p)))) {
    return new NextResponse("Not found", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  }

  // An address no page can match: the site's own 404 page, rendered fresh
  // and never cached (app/sites/[host]/missing).
  const path = sitePath(host, url.pathname, url.searchParams.get("page")) ?? `/sites/${host}/missing`;

  const target = req.nextUrl.clone();
  target.pathname = path;
  const res = NextResponse.rewrite(target);
  res.headers.set("x-resolved-host", host);
  return res;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image).*)"],
};
