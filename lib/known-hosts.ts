import { hostKey } from "./site-path";

const PARENT = (process.env.NEXT_PUBLIC_SITES_PARENT_DOMAIN || "sites.geoemployee.com").toLowerCase();

// How long a fetched list is trusted, and how often an unknown host may
// trigger a fresh look (so a flood of made-up hosts costs one small query
// per 10 seconds per server, not one per request).
const FRESH_MS = 60_000;
const UNKNOWN_RECHECK_MS = 10_000;
const FETCH_TIMEOUT_MS = 1_500;
// PostgREST returns at most this many rows; a full page means the list may
// be cut short, so it is not used to turn anyone away.
const PAGE_LIMIT = 1000;

let known: Set<string> | null = null;
let fetchedAt = 0;
let inflight: Promise<void> | null = null;

async function refresh(): Promise<void> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anon) return;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(`${url}/rest/v1/public_client_site?select=subdomain,custom_domain&limit=${PAGE_LIMIT}`, {
      headers: { apikey: anon, Authorization: `Bearer ${anon}` },
      signal: ctrl.signal,
      cache: "no-store",
    });
    if (!res.ok) return;
    const rows = (await res.json()) as { subdomain: string | null; custom_domain: string | null }[];
    if (!Array.isArray(rows) || rows.length >= PAGE_LIMIT) {
      known = null; // can't be sure the list is complete: let every host through
    } else {
      const next = new Set<string>();
      for (const r of rows) {
        if (r.subdomain) next.add(`sub:${r.subdomain.toLowerCase()}`);
        if (r.custom_domain) next.add(`domain:${r.custom_domain.toLowerCase().replace(/^www\./, "")}`);
      }
      known = next;
    }
    fetchedAt = Date.now();
  } catch {
    // Network trouble: keep whatever list we had.
  } finally {
    clearTimeout(timer);
  }
}

function refreshOnce(): Promise<void> {
  if (!inflight) inflight = refresh().finally(() => { inflight = null; });
  return inflight;
}

/**
 * Is this a live agent site? Used by middleware to answer made-up hosts
 * with a plain 404, so they never render a page or leave one in the cache.
 *
 * Errs towards letting a host through: when the list can't be loaded, every
 * host is treated as known and the page itself decides (as before). A known
 * host never waits; a stale list is refreshed in the background.
 */
export async function isKnownHost(host: string, waitUntil: (p: Promise<unknown>) => void): Promise<boolean> {
  const key = hostKey(host, PARENT);
  if (!key) return false;
  const age = Date.now() - fetchedAt;

  if (known?.has(key)) {
    if (age > FRESH_MS) waitUntil(refreshOnce());
    return true;
  }
  // Not on the list (or no list yet): look again, unless we just did.
  if (!known || age > UNKNOWN_RECHECK_MS) await refreshOnce();
  return known ? known.has(key) : true;
}
