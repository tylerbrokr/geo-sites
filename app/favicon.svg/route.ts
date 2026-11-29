import { headers } from "next/headers";
import { resolveHost } from "@/lib/resolve-host";
import { getProfile } from "@/lib/queries";
import { initials, readableOnWhite, readableForeground } from "@/lib/utils";

export const runtime = "edge";

// The browser-tab icon: the agent's initials on their brand color. Generated
// per site so every agent gets their own icon with no upload step.
export async function GET() {
  const h = await headers();
  const host = h.get("x-resolved-host") || h.get("x-forwarded-host") || h.get("host");
  const resolved = await resolveHost(host);

  let bg = "#1a1a1a";
  let letters = "";
  if (resolved) {
    const profile = await getProfile(resolved.clientId);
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
