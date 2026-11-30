import { notFound } from "next/navigation";

// Where middleware sends an address no page can match on a live site (for
// example /a/b/c), so the visitor gets the agent's own 404 page. Rendered
// on each request and never cached, so junk addresses can't fill the page
// cache. Its data comes from the cached site bundle, so no database calls.
export const dynamic = "force-dynamic";

export default function Missing() {
  notFound();
}
