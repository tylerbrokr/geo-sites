import { hostKey } from "./site-path";

const PARENT = (process.env.NEXT_PUBLIC_SITES_PARENT_DOMAIN || "sites.geoemployee.com").toLowerCase();

// How long a fetched list is trusted, and how often an unknown host may
// trigger a fresh look (so a flood of made-up hosts costs one small query
// per 10 seconds per server, not one per request).
const FRESH_MS = 60_000;
const UNKNOWN_RECHECK_MS = 10_000;
const FETCH_TIMEOUT_MS = 1_500;
// The list is read in pages of this size (PostgREST's usual row cap), up to
// MAX_PAGES pages. More sites than that: every host is let through.
const PAGE_SIZE = 1000;
const MAX_PAGES = 20;

let known: Set<string> | null = null;
// When the list couldn't be loaded (or was too big), every host is let
// through until a retry is due.
let failOpen = false;
let fetchedAt = 0;
let inflight: Promise<void> | null = null;

type Row = { subdomain: string | null; custom_domain: string | null };

async function loadAll(url: string, anon: string, signal: AbortSignal): Promise<Set<string> | null> {
  const next = new Set<string>();
  for (let page = 0; page < MAX_PAGES; page++) {
    const from = page * PAGE_SIZE;
    const res = await fetch(`${url}/rest/v1/public_client_site?select=subdomain,custom_domain&order=client_id`, {
      headers: { apikey: anon, Authorization: `Bearer ${anon}`, Range: `${from}-${from + PAGE_SIZE - 1}` },
      signal,
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`site list ${res.status}`);
    const rows = (await res.json()) as Row[];
    if (!Array.isArray(rows)) throw new Error("site list not an array");
    for (const r of rows) {
      if (r.subdomain) next.add(`sub:${r.subdomain.toLowerCase()}`);
      if (r.custom_domain) next.add(`domain:${r.custom_domain.toLowerCase().replace(/^www\./, "")}`);
    }
    if (rows.length < PAGE_SIZE) return next;
  }
  return null; // more than MAX_PAGES pages: too many to check here
}

async function refresh(): Promise<void> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anon) {
    failOpen = true;
    fetchedAt = Date.now();
    return;
  }
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT_MS);
  try {
    const list = await loadAll(url, anon, ctrl.signal);
    known = list;
    failOpen = list === null;
  } catch {
    // Network trouble: let every host through for a while (the page itself
    // still decides), and keep the last good list for when it comes back.
    failOpen = true;
  } finally {
    clearTimeout(timer);
    fetchedAt = Date.now();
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
 * A live host never waits: with no list yet, a stale list, or a failed
 * load, it goes straight through and the list is refreshed in the
 * background. Only a host that is NOT on a loaded list may wait for one
 * fresh look (at most once per 10 seconds) before getting its 404. When the
 * list can't be loaded, every host is let through, as before this check.
 */
export async function isKnownHost(host: string, waitUntil: (p: Promise<unknown>) => void): Promise<boolean> {
  const key = hostKey(host, PARENT);
  if (!key) return false;
  const age = Date.now() - fetchedAt;

  if (failOpen && age < UNKNOWN_RECHECK_MS) return true;
  if (!known || failOpen) {
    // Cold server, or a retry is due after a failure: don't make anyone wait.
    waitUntil(refreshOnce());
    return true;
  }
  if (known.has(key)) {
    if (age > FRESH_MS) waitUntil(refreshOnce());
    return true;
  }
  // Not on the list: look again, unless we just did.
  if (age > UNKNOWN_RECHECK_MS) {
    await refreshOnce();
    if (failOpen || !known) return true;
  }
  return known.has(key);
}
