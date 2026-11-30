import { cache } from "react";
import { unstable_cache } from "next/cache";
import { resolveHost } from "./resolve-host";
import {
  getArea,
  getAreaFacts,
  getMarket,
  getPlatformSetting,
  getPositioning,
  getPost,
  getProfile,
  getSiteCopy,
  listAreas,
  listPosts,
  listPostsPage,
} from "./queries";
import type {
  PostSummary,
  PublicClientArea,
  PublicClientMarket,
  PublicClientPositioning,
  PublicClientProfile,
  PublicClientSite,
  SiteCopy,
} from "@/types/db";

/**
 * Cached data for the public sites.
 *
 * Pages are generated once and served from cache (ISR). Two things refresh
 * them:
 *  - /api/revalidate, which geo-production calls when something changes,
 *    clears every cached page and query for that site's hosts (by tag).
 *  - A time limit (SITE_REVALIDATE_SECONDS) as a safety net for changes
 *    that don't call /api/revalidate.
 *
 * Every cached query is tagged with the host it was read for, so a purge
 * for one site never touches another site's cache.
 *
 * Keep SITE_REVALIDATE_SECONDS equal to the `revalidate` literal in
 * app/sites/[host]/layout.tsx and the route handlers (Next requires a
 * literal there).
 */
export const SITE_REVALIDATE_SECONDS = 300;

export const hostTag = (host: string) => `host:${host}`;

// How many recent posts the bundle carries. The sitemap lists up to 100;
// every other list takes a slice of these.
const BUNDLE_POSTS = 100;

export type SiteBundle = {
  clientId: string;
  site: PublicClientSite;
  profile: PublicClientProfile | null;
  market: PublicClientMarket | null;
  copy: SiteCopy | null;
  positioning: PublicClientPositioning | null;
  areas: PublicClientArea[];
  posts: PostSummary[];
  bingCode: string | null;
};

function cached<A extends unknown[], R>(host: string, key: string, fn: (...args: A) => Promise<R>) {
  return unstable_cache(fn, [key, host], {
    revalidate: SITE_REVALIDATE_SECONDS,
    tags: [hostTag(host)],
  });
}

async function loadBundle(host: string): Promise<SiteBundle | null> {
  const resolved = await resolveHost(host);
  if (!resolved) return null;
  const id = resolved.clientId;
  const [profile, market, copy, positioning, areas, posts, bingCode] = await Promise.all([
    getProfile(id),
    getMarket(id),
    getSiteCopy(id),
    getPositioning(id),
    listAreas(id),
    listPosts(id, BUNDLE_POSTS),
    getPlatformSetting("bing_site_verification"),
  ]);
  return { clientId: id, site: resolved.site, profile, market, copy, positioning, areas, posts, bingCode };
}

/**
 * Everything most pages need for one host, in one cached read: the site,
 * profile, market, copy, positioning, areas and recent posts. React cache()
 * makes the layout, metadata and page share one call per request.
 */
export const getSiteBundle = cache((host: string) => cached(host, "site-bundle-v1", loadBundle)(host));

export const getCachedPost = cache((host: string, clientId: string, slug: string) =>
  cached(host, "post-v1", getPost)(clientId, slug),
);

export const getCachedArea = cache((host: string, clientId: string, slug: string) =>
  cached(host, "area-v1", getArea)(clientId, slug),
);

export const getCachedAreaFacts = cache((host: string, geoId: string | null | undefined) =>
  cached(host, "area-facts-v1", getAreaFacts)(geoId ?? null),
);

export const getCachedPostsPage = cache((host: string, clientId: string, from: number, to: number) =>
  cached(host, "posts-page-v1", listPostsPage)(clientId, from, to),
);
