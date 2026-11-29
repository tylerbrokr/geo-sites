import "@/styles/globals.css";
import type { Metadata } from "next";
import type { CSSProperties, ReactNode } from "react";
import { headers } from "next/headers";
import { resolveHost } from "@/lib/resolve-host";
import { getPlatformSetting, getProfile, getSiteCopy, listAreas, listPosts, getPositioning } from "@/lib/queries";
import { processPath } from "@/lib/positioning";
import { readableForeground, readableOnWhite } from "@/lib/utils";
import SiteHeader from "@/app/components/SiteHeader";
import SiteFooter from "@/app/components/SiteFooter";

export const runtime = "edge";
export const revalidate = 3600;

export async function generateMetadata(): Promise<Metadata> {
  const host = (await headers()).get("x-resolved-host");
  const resolved = await resolveHost(host);
  if (!resolved) return { title: "Site not found" };

  const [profile, copy, bingCode] = await Promise.all([
    getProfile(resolved.clientId),
    getSiteCopy(resolved.clientId),
    getPlatformSetting("bing_site_verification"),
  ]);

  // Search engine ownership proofs. Google issues one token per site (stored
  // on the site row by register-search-engines); Bing uses one code for the
  // whole Webmaster account. Rendering them is what lets registration finish
  // without anyone touching DNS.
  const googleToken = resolved.site.google_verification_token || undefined;
  const verification: Metadata["verification"] | undefined =
    googleToken || bingCode
      ? { google: googleToken, other: bingCode ? { "msvalidate.01": bingCode } : undefined }
      : undefined;

  const siteName =
    resolved.site.agent_display_name ||
    profile?.business_name ||
    profile?.brokerage ||
    "Real estate";

  const ogImage = copy?.og_image_url || profile?.headshot_url || profile?.logo_url;

  return {
    title: { default: copy?.meta_title || siteName, template: `%s · ${siteName}` },
    description: copy?.meta_description || copy?.tagline || undefined,
    openGraph: { siteName, images: ogImage ? [ogImage] : undefined },
    twitter: { card: "summary_large_image" },
    icons: { icon: [{ url: "/favicon.svg", type: "image/svg+xml" }] },
    verification,
  };
}

export default async function RootLayout({ children }: { children: ReactNode }) {
  const host = (await headers()).get("x-resolved-host");
  const resolved = await resolveHost(host);

  let brandPrimary = "#1a1a1a";
  // Accent and primary are printed as text on the white page (labels, the
  // header phone number, hover links), so both are passed through
  // readableOnWhite: a color that is too light is darkened until it reads.
  let brandAccent = readableOnWhite("#c9a96e");
  let brandOnPrimary = "#fff";

  let profile = null;
  let areas: Awaited<ReturnType<typeof listAreas>> = [];
  let recentPosts: Awaited<ReturnType<typeof listPosts>> = [];
  let processLink: { href: string; label: string } | null = null;

  if (resolved) {
    let positioning: Awaited<ReturnType<typeof getPositioning>> = null;
    [profile, areas, recentPosts, positioning] = await Promise.all([
      getProfile(resolved.clientId),
      listAreas(resolved.clientId),
      listPosts(resolved.clientId, 5),
      getPositioning(resolved.clientId),
    ]);
    const href = processPath(positioning);
    if (href && positioning?.process_name) processLink = { href, label: positioning.process_name.trim() };
    if (profile?.primary_color) {
      brandPrimary = readableOnWhite(profile.primary_color);
      brandOnPrimary = readableForeground(brandPrimary);
    }
    if (profile?.accent_color) brandAccent = readableOnWhite(profile.accent_color, brandAccent);
  }

  return (
    <html
      lang="en"
      style={
        {
          "--brand-primary": brandPrimary,
          "--brand-accent": brandAccent,
          "--brand-on-primary": brandOnPrimary,
        } as CSSProperties
      }
    >
      <body className="font-sans bg-canvas text-ink flex flex-col min-h-screen">
        {resolved && (
          <SiteHeader site={resolved.site} profile={profile} processLink={processLink} />
        )}
        <div className="flex-1">{children}</div>
        {resolved && (
          <SiteFooter
            site={resolved.site}
            profile={profile}
            areas={areas}
            recentPosts={recentPosts}
          />
        )}
      </body>
    </html>
  );
}
