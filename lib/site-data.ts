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
 *  - Time limits, as a safety net for changes that don't call it: a page
 *    is rebuilt after 300 seconds (the `revalidate` literal in
 *    app/sites/[host]/layout.tsx), and the data it is
 *    rebuilt from is at most DATA_REVALIDATE_SECONDS old. So an un-purged
 *    edit shows within about six minutes.
 *
 * Every cached query is tagged with the host it was read for, so a purge
 * for one site never touches another site's cache.
 */
export const DATA_REVALIDATE_SECONDS = 60;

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

// Retries and the time limit live in lib/supabase.ts (fetchWithDeadline):
// one quick retry for a failed connection, at most 4 s per query. Only
// then does failIfTransient throw.

function cached<A extends unknown[], R>(host: string, key: string, fn: (...args: A) => Promise<R>) {
  return unstable_cache(fn, [key, host], {
    revalidate: DATA_REVALIDATE_SECONDS,
    tags: [hostTag(host)],
  });
}

// After a failed load, the same host fails fast for a few seconds instead
// of waiting on Supabase again (Next can render a failing page twice, and a
// visitor shouldn't wait twice). Cleared on the next success.
const FAIL_FAST_MS = 5_000;
const recentFailures = new Map<string, number>();

async function loadBundle(host: string): Promise<SiteBundle | null> {
  const failedAt = recentFailures.get(host);
  if (failedAt && Date.now() - failedAt < FAIL_FAST_MS) {
    throw new Error("Supabase unavailable: failed moments ago");
  }
  try {
    const bundle = await loadBundleNow(host);
    recentFailures.delete(host);
    return bundle;
  } catch (e) {
    recentFailures.set(host, Date.now());
    throw e;
  }
}

async function loadBundleNow(host: string): Promise<SiteBundle | null> {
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
