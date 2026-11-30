import { NextFetchEvent, NextRequest, NextResponse } from "next/server";
import { classifyVisit } from "./lib/visit-log";

const PARENT = (process.env.NEXT_PUBLIC_SITES_PARENT_DOMAIN || "sites.geoemployee.com").toLowerCase();

/**
 * Edge middleware. Two jobs:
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
 *
 * 3. Proof log. A request from an AI crawler, a search crawler, or a person
 *    an AI assistant or search engine sent here is recorded in site_visits
 *    (host, path, kind, agent only; no IP, no raw user agent). Fire and
 *    forget: the response never waits on it.
 */
export function middleware(req: NextRequest, event: NextFetchEvent) {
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
    url.pathname.startsWith("/api/revalidate")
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

  const target = req.nextUrl.clone();
  target.pathname = sitePath(host, url.pathname, url.searchParams.get("page"));
  const res = NextResponse.rewrite(target);
  res.headers.set("x-resolved-host", host);
  return res;
}

// Hostnames are letters, digits, dots and dashes. Anything else (or none)
// goes to a host that never resolves, so it gets the normal 404.
const UNKNOWN_HOST = "unknown-host.invalid";

/** The internal path a request is served from. Exported for tests. */
export function sitePath(host: string, pathname: string, pageParam: string | null): string {
  const safeHost = /^[a-z0-9.-]{1,253}$/.test(host) ? host : UNKNOWN_HOST;
  const base = `/sites/${safeHost}`;

  // The blog index is paged with ?page=N. Page 1 is /blog; later pages are
  // served from /blog-page/N so each can be cached on its own. The internal
  // /blog-page address itself is not public: asking for it is a 404.
  if (pathname === "/blog") {
    const page = Math.max(1, parseInt(pageParam ?? "1", 10) || 1);
    return page >= 2 ? `${base}/blog-page/${page}` : `${base}/blog`;
  }
  if (pathname === "/blog-page" || pathname.startsWith("/blog-page/")) {
    return `${base}/blog-page/0`;
  }

  return pathname === "/" ? base : base + pathname;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image).*)"],
};
