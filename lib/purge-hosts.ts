import type { PublicClientSite } from "@/types/db";

const PARENT = (process.env.NEXT_PUBLIC_SITES_PARENT_DOMAIN || "sites.geoemployee.com").toLowerCase();
const VALID_HOST = /^[a-z0-9.-]{1,253}$/;

function clean(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/[/?#].*$/, "")
    .replace(/:\d+$/, "")
    .replace(/\.$/, "");
}

function withAndWithoutWww(host: string): string[] {
  const bare = host.replace(/^www\./, "");
  return [bare, `www.${bare}`];
}

/**
 * Every host a site's pages can be cached under, for a purge. Pages are
 * cached per request host, and one site answers on its subdomain, its custom
 * domain, and the www form of each. The hostname geo-production sends is
 * always included, even when it no longer belongs to a site (a renamed
 * subdomain), so its old pages are cleared too.
 *
 * Pure, so it can be unit-tested.
 */
export function siteHostsToPurge(
  hostname: string,
  site: Pick<PublicClientSite, "subdomain" | "custom_domain"> | null,
  canonical: string | null,
): string[] {
  const hosts = new Set<string>();
  const given = clean(hostname);
  if (given) withAndWithoutWww(given).forEach((h) => hosts.add(h));
  if (site?.custom_domain) withAndWithoutWww(clean(site.custom_domain)).forEach((h) => hosts.add(h));
  if (site?.subdomain) withAndWithoutWww(`${clean(site.subdomain)}.${PARENT}`).forEach((h) => hosts.add(h));
  if (canonical) hosts.add(clean(canonical));
  return [...hosts].filter((h) => VALID_HOST.test(h) && h.includes("."));
}
