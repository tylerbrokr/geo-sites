// Pure helpers for middleware.ts: which internal page a request is served
// from, and how a host is looked up. No imports, so `npm test` can load this
// file directly.

// Single-segment addresses that have a page or file of their own.
const TOP_LEVEL = new Set(["about", "blog", "process", "sitemap.xml", "robots.txt", "llms.txt", "favicon.svg"]);
// Sections whose pages are /<section>/<slug>.
const SECTIONS = new Set(["blog", "areas", "process"]);
// IndexNow key file: /<key>.txt, key is 8-128 letters, digits or dashes.
const INDEXNOW_FILE = /^[A-Za-z0-9-]{8,128}\.txt$/;
// The blog index never has this many pages (20 posts each); anything higher
// is a 404 without rendering, so random page numbers can't fill the cache.
const MAX_BLOG_PAGE = 50;
// Post, area and process slugs are made of lowercase letters, digits and
// dashes (the longest live one is 80 characters). Anything else can't be a
// page, so it is a 404 without rendering.
const SLUG = /^[a-z0-9-]{1,120}$/;

export const VALID_HOST = /^[a-z0-9.-]{1,253}$/;

/**
 * The internal path (/sites/<host>/...) a request is served from, or null
 * when no page can match. Null is answered with a plain 404 straight from
 * middleware, so junk addresses never render or leave a cached page behind.
 */
export function sitePath(host: string, pathname: string, pageParam: string | null): string | null {
  if (!VALID_HOST.test(host)) return null;
  const base = `/sites/${host}`;
  if (pathname === "/") return base;

  const parts = pathname.slice(1).split("/");
  if (parts.some((p) => p === "")) return null;

  if (parts.length === 1) {
    const [first] = parts;
    // The blog index is paged with ?page=N. Page 1 is /blog; later pages are
    // served from /blog-page/N so each can be cached on its own.
    if (first === "blog") {
      const page = Math.max(1, parseInt(pageParam ?? "1", 10) || 1);
      if (page === 1) return `${base}/blog`;
      return page <= MAX_BLOG_PAGE ? `${base}/blog-page/${page}` : null;
    }
    return TOP_LEVEL.has(first) || INDEXNOW_FILE.test(first) ? base + pathname : null;
  }

  if (parts.length === 2 && SECTIONS.has(parts[0]) && SLUG.test(parts[1])) return base + pathname;
  return null;
}

/**
 * The lookup key for a host, matching lib/resolve-host.ts: "www." is
 * dropped, a host under the parent domain is a subdomain, anything else is
 * a custom domain.
 */
export function hostKey(host: string, parent: string): string | null {
  const h = host.replace(/^www\./, "");
  if (!h) return null;
  if (h.endsWith(`.${parent}`)) {
    const sub = h.slice(0, -1 - parent.length);
    return sub ? `sub:${sub}` : null;
  }
  return `domain:${h}`;
}
