import { notFound } from "next/navigation";

// Any address with no page of its own (for example /a/b/c) gets the site's
// 404 page, the same way /blog/<unknown> does. Without this, an unmatched
// address under /sites/<host> would get Next's bare default 404. Single
// segment addresses (/anything) are answered by ../[slug]/route.ts instead.
export async function generateStaticParams() {
  return [];
}

export default function CatchAll() {
  notFound();
}
