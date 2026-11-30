import { getSiteBundle } from "@/lib/site-data";
import { initials, readableOnWhite, readableForeground } from "@/lib/utils";

// Cached like the pages (see app/sites/[host]/layout.tsx). Keep equal to
// SITE_REVALIDATE_SECONDS in lib/site-data.ts.
export const dynamic = "force-static";
export const revalidate = 300;

export async function generateStaticParams() {
  return [];
}

// The browser-tab icon: the agent's initials on their brand color. Generated
// per site so every agent gets their own icon with no upload step.
export async function GET(_req: Request, { params }: { params: Promise<{ host: string }> }) {
  const { host } = await params;
  const resolved = await getSiteBundle(host);

  let bg = "#1a1a1a";
  let letters = "";
  if (resolved) {
    const profile = resolved.profile;
    if (profile?.primary_color) bg = readableOnWhite(profile.primary_color);
    letters = initials(resolved.site.agent_display_name || profile?.business_name || "");
  }
  const fg = readableForeground(bg);
  const size = letters.length > 1 ? 30 : 38;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="${bg}"/>${
    letters
      ? `<text x="32" y="33" text-anchor="middle" dominant-baseline="central" font-family="Helvetica, Arial, sans-serif" font-weight="700" font-size="${size}" fill="${fg}">${letters}</text>`
      : ""
  }</svg>`;

  return new Response(svg, {
    headers: {
      "Content-Type": "image/svg+xml",
      "Cache-Control": "public, max-age=3600, s-maxage=86400",
    },
  });
}
