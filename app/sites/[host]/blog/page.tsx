import type { Metadata } from "next";
import { BlogIndex, blogIndexMetadata } from "@/app/components/BlogIndex";

type Props = { params: Promise<{ host: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { host } = await params;
  return blogIndexMetadata(host);
}

export default async function BlogIndexPage({ params }: Props) {
  const { host } = await params;
  return <BlogIndex host={host} page={1} />;
}
