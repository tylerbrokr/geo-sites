import { createClient } from "@supabase/supabase-js";

// A query (including any retries) gives up after this long, so a Supabase
// outage holds a visitor a few seconds, not 15.
const QUERY_DEADLINE_MS = 4_000;
// One quick retry for a request that failed to connect.
const NETWORK_RETRY_MS = 250;

function abortError(cause: unknown): Error {
  const e = new Error(cause instanceof Error ? cause.message : String(cause));
  e.name = "AbortError";
  return e;
}

/**
 * fetch with a deadline per client (one client is made per query).
 *
 * supabase-js retries a failed connection itself, three times, 1 s, 2 s
 * and 4 s apart. That is too slow for a page a visitor is waiting on, so
 * here a failed connection gets one retry after 250 ms, and every failure
 * is passed on as an AbortError, which supabase-js does not retry. The
 * query then comes back with an error that failIfTransient throws.
 */
function fetchWithDeadline(): typeof fetch {
  const deadline = new AbortController();
  // Left to fire: aborting after the response has been read does nothing,
  // and a client can make more than one request (getAreaFacts).
  setTimeout(() => deadline.abort(), QUERY_DEADLINE_MS);
  const signalFor = (init?: RequestInit) =>
    init?.signal ? AbortSignal.any([init.signal, deadline.signal]) : deadline.signal;

  return async (input, init) => {
    try {
      try {
        return await fetch(input, { ...init, signal: signalFor(init) });
      } catch (e) {
        if (deadline.signal.aborted) throw e;
        await new Promise((r) => setTimeout(r, NETWORK_RETRY_MS));
        return await fetch(input, { ...init, signal: signalFor(init) });
      }
    } catch (e) {
      throw abortError(e);
    }
  };
}

// Public, read-only client used in Server Components + middleware.
// Always anon key — never service role.
export const supabasePublic = () =>
  createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { "x-client-info": "geo-sites" }, fetch: fetchWithDeadline() },
    }
  );

/**
 * Pages are cached (ISR), so a query that failed because Supabase was briefly
 * unreachable must not be cached as "no data": that would turn a live site
 * into a 404 until the next refresh. A connection or timeout error throws
 * instead (see fetchWithDeadline for retries and the time limit). If so: during a
 * timed refresh Next keeps serving the last good page; right after a purge,
 * or for a page never cached, this one request gets the "briefly
 * unavailable" error page (pages/500.tsx; app/global-error.tsx and
 * app/sites/[host]/error.tsx cover errors during in-page navigation).
 * Nothing bad is cached, and the next visit tries again.
 *
 * Everything else (a missing view or column, no row) still comes back as
 * empty, exactly as before, so a site never fails to render over it.
 */
export function failIfTransient(error: { code?: string; message?: string } | null | undefined): void {
  if (!error) return;
  const code = error.code ?? "";
  // No code: the request never reached the database (network failure, or a
  // non-JSON 5xx from the gateway). 08 connection, 53 resources, 57 timeout
  // or shutdown, 58 system error. PGRST000-003: PostgREST can't reach Postgres.
  if (!code || /^(08|53|57|58)/.test(code) || /^PGRST00[0-3]$/.test(code)) {
    throw new Error(`Supabase unavailable: ${code || "no code"} ${error.message ?? ""}`.trim());
  }
}
