import { supabasePublic, failIfTransient } from "./supabase";
import type { PublicClientSite } from "@/types/db";

export { canonicalHost } from "./canonical-host";

const PARENT = (process.env.NEXT_PUBLIC_SITES_PARENT_DOMAIN || "sites.geoemployee.com").toLowerCase();

/**
 * Resolve the incoming Host header to a client_id.
 *
 * Order:
 *  1. Strip port, lowercase, drop leading "www.".
 *  2. If host ends with the wildcard parent (e.g. "agent.sites.geoemployee.com"),
 *     pull the leftmost label as the subdomain and look it up in public_client_site.
 *  3. Otherwise treat the full host as a custom_domain lookup.
 *
 * The view (public_client_site) holds sites with a subdomain or a connected
 * custom domain. A custom domain in it may not be connected (dns_verified):
 * it still finds its site, but isn't the main address (canonicalHost).
 */
export async function resolveHost(rawHost: string | null): Promise<{
  clientId: string;
  site: PublicClientSite;
} | null> {
  if (!rawHost) return null;

  const host = rawHost.split(":")[0].toLowerCase().replace(/^www\./, "");
  if (!host) return null;

  const sb = supabasePublic();

  // Subdomain on the parent
  if (host.endsWith(`.${PARENT}`)) {
    const sub = host.slice(0, -1 - PARENT.length);
    if (!sub) return null;

    const { data, error } = await sb
      .from("public_client_site")
      .select("*")
      .eq("subdomain", sub)
      .maybeSingle<PublicClientSite>();
    failIfTransient(error);

    return data ? { clientId: data.client_id, site: data } : null;
  }

  // Custom domain
  const { data, error } = await sb
    .from("public_client_site")
    .select("*")
    .eq("custom_domain", host)
    .maybeSingle<PublicClientSite>();
  failIfTransient(error);

  return data ? { clientId: data.client_id, site: data } : null;
}
