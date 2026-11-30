import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BlogIndex, blogIndexMetadata } from "@/app/components/BlogIndex";

// /blog?page=N for N >= 2. Visitors never see this address: middleware.ts
// rewrites /blog?page=N here, and sends a direct request for /blog-page/...
// to /blog-page/0, which is a 404.

type Props = { params: Promise<{ host: string; n: string }> };

export async function generateStaticParams() {
  return [];
}

function pageNumber(n: string): number | null {
  if (!/^\d+$/.test(n)) return null;
  const page = Number(n);
  return Number.isSafeInteger(page) && page >= 2 ? page : null;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { host, n } = await params;
  if (pageNumber(n) === null) return {};
  return blogIndexMetadata(host);
}

export default async function BlogIndexPageN({ params }: Props) {
  const { host, n } = await params;
  const page = pageNumber(n);
  if (page === null) notFound();
  return <BlogIndex host={host} page={page} />;
}
