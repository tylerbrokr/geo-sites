import { canonicalHost } from "@/lib/resolve-host";
import { getSiteBundle } from "@/lib/site-data";

// Cached like the pages (see app/sites/[host]/layout.tsx). Keep equal to
// SITE_REVALIDATE_SECONDS in lib/site-data.ts.
export const dynamic = "force-static";
export const revalidate = 300;

export async function generateStaticParams() {
  return [];
}

export async function GET(_req: Request, { params }: { params: Promise<{ host: string }> }) {
  // Fall back to the request host so the Sitemap line always names THIS
  // site. It used to fall back to a fixed parent domain, which sent every
  // crawler to a sitemap that doesn't exist.
  const { host } = await params;
  const resolved = await getSiteBundle(host);
  const hostname = resolved ? canonicalHost(resolved.site) : host;

  // Search/answer bots (OAI-SearchBot, Claude-SearchBot, PerplexityBot) are
  // what surface a site in AI answers; *-User bots fetch a page a person asked
  // about; GPTBot/ClaudeBot/Google-Extended are training crawlers.
  const content = `User-agent: *
Allow: /

User-agent: OAI-SearchBot
Allow: /

User-agent: ChatGPT-User
Allow: /

User-agent: GPTBot
Allow: /

User-agent: Claude-SearchBot
Allow: /

User-agent: Claude-User
Allow: /

User-agent: ClaudeBot
Allow: /

User-agent: PerplexityBot
Allow: /

User-agent: Perplexity-User
Allow: /

User-agent: Google-Extended
Allow: /

User-agent: Applebot-Extended
Allow: /

User-agent: CCBot
Allow: /

User-agent: Bytespider
Allow: /

${hostname ? `Sitemap: https://${hostname}/sitemap.xml\n` : ""}`;

  return new Response(content, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=86400",
    },
  });
}
