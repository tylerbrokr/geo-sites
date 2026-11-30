import { notFound } from "next/navigation";
import type { Metadata } from "next";
import Link from "next/link";
import { canonicalHost } from "@/lib/resolve-host";
import { getCachedPostsPage, getSiteBundle } from "@/lib/site-data";

// The blog index, shared by /blog (page 1) and /blog?page=N. middleware.ts
// sends ?page=2 and up to app/sites/[host]/blog-page/[n] so every page can
// be cached without reading the query string. Pages past the last one 404.

const PAGE_SIZE = 20;

export async function blogIndexMetadata(host: string): Promise<Metadata> {
  const resolved = await getSiteBundle(host);
  if (!resolved) return {};
  const { profile, market } = resolved;
  const agentName =
    resolved.site.agent_display_name || profile?.business_name || profile?.brokerage || "";
  const canonical = "https://" + canonicalHost(resolved.site) + "/blog";
  return {
    title: "Writing",
    description: market?.primary_city
      ? "Recent writing from " + agentName + " on " + market.primary_city + " real estate."
      : "Recent writing from " + agentName + ".",
    alternates: { canonical },
    openGraph: { title: "Writing | " + agentName, url: canonical },
  };
}

export async function BlogIndex({ host, page }: { host: string; page: number }) {
  const from = (page - 1) * PAGE_SIZE;
  const to = from + PAGE_SIZE - 1;

  const resolved = await getSiteBundle(host);
  if (!resolved) notFound();

  const { profile, copy } = resolved;
  if (!profile) notFound();

  const agentName =
    resolved.site.agent_display_name || profile.business_name || profile.brokerage;
  const hostname = canonicalHost(resolved.site);

  const { posts, count } = await getCachedPostsPage(host, resolved.clientId, from, to);

  const totalCount = count;
  // Past the last page there is nothing to show: a 404, not an empty page.
  if (page > 1 && from >= totalCount) notFound();
  const hasPrev = page > 1;
  const hasNext = from + (posts?.length ?? 0) < totalCount;

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "CollectionPage",
        name: "Writing | " + agentName,
        url: "https://" + hostname + "/blog",
        itemListElement: (posts ?? []).map((p, i) => ({
          "@type": "ListItem",
          position: from + i + 1,
          url: "https://" + hostname + "/blog/" + p.slug,
        })),
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", item: "https://" + hostname + "/" },
          { "@type": "ListItem", position: 2, name: "Writing", item: "https://" + hostname + "/blog" },
        ],
      },
    ],
  };

  return (
    <main className="mx-auto max-w-[1100px] px-6 py-16">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <header className="border-b hairline pb-10 mb-10">
        <h1 className="font-display text-5xl md:text-6xl leading-[1.05]">Writing</h1>
        {copy?.bio_short && (
          <p className="mt-4 text-ink-60 max-w-2xl">{copy.bio_short}</p>
        )}
      </header>

      {!posts || posts.length === 0 ? (
        <p className="text-ink-60">No posts yet.</p>
      ) : (
        <ul className="divide-y divide-ink-08">
          {posts.map((p) => (
            <li key={p.id} className="py-8">
              <Link href={"/blog/" + p.slug} className="block group">
                {p.cover_image_url && (
                  <img
                    src={p.cover_image_url}
                    alt=""
                    className="w-full max-h-48 object-cover mb-4 border hairline"
                  />
                )}
                <p className="text-xs uppercase tracking-[0.2em] text-ink-60 mb-2">
                  {p.published_at
                    ? new Date(p.published_at).toLocaleDateString("en-US", {
                        year: "numeric",
                        month: "long",
                        day: "numeric",
                      })
                    : ""}
                  {p.tag && <span className="ml-3 text-[var(--brand-accent)]">{p.tag}</span>}
                </p>
                <h2 className="font-display text-2xl group-hover:text-[var(--brand-primary)] transition-colors">
                  {p.title}
                </h2>
                {p.excerpt && (
                  <p className="mt-2 text-ink-60 leading-relaxed">{p.excerpt}</p>
                )}
                {/* Read → arrow, accent on hover */}
                <span className="inline-block mt-3 text-xs text-ink-40 group-hover:text-[var(--brand-accent)] transition-colors">
                  Read →
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      {/* Pagination */}
      {(hasPrev || hasNext) && (
        <div className="flex items-center justify-between mt-12 pt-6 border-t hairline text-sm">
          {hasPrev ? (
            <Link href={"/blog?page=" + (page - 1)} className="text-ink-60 hover:text-ink transition-colors">
              ← Newer posts
            </Link>
          ) : <span />}
          {hasNext && (
            <Link href={"/blog?page=" + (page + 1)} className="text-ink-60 hover:text-ink transition-colors">
              Older posts →
            </Link>
          )}
        </div>
      )}
    </main>
  );
}
