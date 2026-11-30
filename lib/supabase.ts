import { createClient } from "@supabase/supabase-js";

// Public, read-only client used in Server Components + middleware.
// Always anon key — never service role.
export const supabasePublic = () =>
  createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { "x-client-info": "geo-sites" } },
    }
  );

/**
 * Pages are cached (ISR), so a query that failed because Supabase was briefly
 * unreachable must not be cached as "no data": that would turn a live site
 * into a 404 until the next refresh. A connection or timeout error throws
 * instead, after supabase-js's own three retries. If it still fails: during a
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
