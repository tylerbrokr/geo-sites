import "@/styles/globals.css";
import type { Metadata } from "next";
import type { CSSProperties, ReactNode } from "react";
import { getSiteBundle } from "@/lib/site-data";
import { processPath } from "@/lib/positioning";
import { readableForeground, readableOnWhite } from "@/lib/utils";
import SiteHeader from "@/app/components/SiteHeader";
import SiteFooter from "@/app/components/SiteFooter";

// Every site page is generated on its first visit and then served from
// cache. middleware.ts rewrites each request to /sites/<host>/<path>, so the
// host is a route param here and nothing reads request headers.
//
// 300 seconds: geo-production's purge (POST /api/revalidate) refreshes a
// site straight away when it reaches us, but several edits don't send one
// yet. A page is rebuilt at most every five minutes from data at most 60
// seconds old (DATA_REVALIDATE_SECONDS in lib/site-data.ts), so those edits
// show within about six minutes while a cached page answers almost every
// visit.
export const revalidate = 300;

// No hosts are built ahead of time; each one is generated on first visit.
export async function generateStaticParams() {
  return [];
}

type LayoutProps = { children: ReactNode; params: Promise<{ host: string }> };

export async function generateMetadata({ params }: Omit<LayoutProps, "children">): Promise<Metadata> {
  const { host } = await params;
  const resolved = await getSiteBundle(host);
  if (!resolved) return { title: "Site not found" };

  const { profile, copy, bingCode } = resolved;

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

export default async function RootLayout({ children, params }: LayoutProps) {
  const { host } = await params;
  const resolved = await getSiteBundle(host);

  let brandPrimary = "#1a1a1a";
  // Accent and primary are printed as text on the white page (labels, the
  // header phone number, hover links), so both are passed through
  // readableOnWhite: a color that is too light is darkened until it reads.
  let brandAccent = readableOnWhite("#c9a96e");
  let brandOnPrimary = "#fff";

  const profile = resolved?.profile ?? null;
  const areas = resolved?.areas ?? [];
  const recentPosts = resolved?.posts.slice(0, 5) ?? [];
  let processLink: { href: string; label: string } | null = null;

  if (resolved) {
    const positioning = resolved.positioning;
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
