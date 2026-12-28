import type { PublicClientSite } from "@/types/db";

const PARENT = (process.env.NEXT_PUBLIC_SITES_PARENT_DOMAIN || "sites.geoemployee.com").toLowerCase();

/**
 * The main address of a site, used for canonical links, the
 * sitemap, robots.txt and llms.txt.
 *
 * A custom domain counts only once it is connected. Until then it may show
 * nothing, or someone else's website. Without `dns_verified` (an older version
 * of the view) a custom domain counts, as it did before.
 */
export function canonicalHost(site: Pick<PublicClientSite, "subdomain" | "custom_domain" | "dns_verified">): string {
  const connected = site.dns_verified ?? true;
  if (site.custom_domain && (connected || !site.subdomain)) {
    // example.com is served on www (middleware.ts sends visitors there).
    // homes.example.com is only registered as it is.
    return site.custom_domain.split(".").length === 2 ? `www.${site.custom_domain}` : site.custom_domain;
  }
  if (site.subdomain) return `${site.subdomain}.${PARENT}`;
  return PARENT;
}
