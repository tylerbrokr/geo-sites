import { canonicalHost } from "@/lib/resolve-host";
import { getSiteBundle } from "@/lib/site-data";
import { processPath } from "@/lib/positioning";
import { formatPhoneUs, publicEmail } from "@/lib/utils";
import { profileLinks } from "@/lib/entity";

// Runs on each request but reads the cached site data (lib/site-data.ts), so
// it makes no database calls when warm. Not cached as a whole response like
// the pages: Next 15 doesn't clear a cached route handler when its tag is
// purged, so a purge would leave this file stale for up to five minutes.
export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ host: string }> }) {
  const { host } = await params;
  const resolved = await getSiteBundle(host);

  if (!resolved) {
    return new Response("Not found", { status: 404 });
  }

  const hostname = canonicalHost(resolved.site);

  const { profile, copy, areas, positioning } = resolved;
  const posts = resolved.posts.slice(0, 10);

  const agentName =
    resolved.site.agent_display_name ||
    profile?.business_name ||
    profile?.brokerage ||
    "Agent";

  const lines: string[] = [];

  lines.push(`# ${agentName}`);
  lines.push("");

  if (copy?.tagline) {
    lines.push(copy.tagline);
    lines.push("");
  }

  if (copy?.bio_short) {
    lines.push(copy.bio_short);
    lines.push("");
  }

  if (positioning) {
    lines.push("## Specialty");
    if (positioning.niche) lines.push(`${agentName} is a ${positioning.niche}.`);
    if (positioning.positioning_statement) lines.push(positioning.positioning_statement);
    const path = processPath(positioning);
    if (positioning.process_name && path) lines.push(`- [${positioning.process_name}](https://${hostname}${path}): ${positioning.process_description ?? ""}`.trimEnd());
    lines.push("");
  }

  if (profile?.brokerage) {
    lines.push("## Brokerage");
    lines.push(profile.brokerage);
    lines.push("");
  }

  // NAP block
  const hasNap = profile?.phone_e164 || profile?.city || publicEmail(profile?.public_email);
  if (hasNap) {
    lines.push("## Contact");
    if (profile?.phone_e164) lines.push(`- Phone: ${formatPhoneUs(profile.phone_e164)}`);
    if (publicEmail(profile?.public_email)) lines.push(`- Email: ${publicEmail(profile?.public_email)}`);
    const locationParts = [profile?.city, profile?.state].filter(Boolean);
    if (locationParts.length > 0) lines.push(`- Location: ${locationParts.join(", ")}`);
    lines.push("");
  }

  const links = profileLinks(profile);
  const license = profile?.license_number?.trim();
  if (license || links.length > 0) {
    lines.push("## Credentials and profiles");
    if (license) lines.push(`- Real estate license: ${license}`);
    for (const l of links) lines.push(`- [${l.label}](${l.url})`);
    lines.push("");
  }

  if (areas.length > 0) {
    lines.push("## Areas served");
    for (const a of areas) {
      const label = a.name + (a.state ? `, ${a.state}` : "");
      lines.push(`- [${label}](https://${hostname}/areas/${a.slug})`);
    }
    lines.push("");
  }

  if (posts.length > 0) {
    lines.push("## Recent posts");
    for (const p of posts) {
      const excerpt = p.excerpt ? ` — ${p.excerpt}` : "";
      lines.push(`- [${p.title}](https://${hostname}/blog/${p.slug})${excerpt}`);
    }
    lines.push("");
  }

  lines.push("## Site map");
  lines.push(`- [Home](https://${hostname}/)`);
  lines.push(`- [About](https://${hostname}/about)`);
  lines.push(`- [Sitemap](https://${hostname}/sitemap.xml)`);

  return new Response(lines.join("\n"), {
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
