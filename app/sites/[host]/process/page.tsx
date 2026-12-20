import { notFound, permanentRedirect } from "next/navigation";
import { getSiteBundle } from "@/lib/site-data";
import { processPath } from "@/lib/positioning";

// /process always points at the agent's one specialty page.
export default async function ProcessIndex({ params }: { params: Promise<{ host: string }> }) {
  const { host } = await params;
  const resolved = await getSiteBundle(host);
  if (!resolved) notFound();
  const path = processPath(resolved.positioning);
  if (!path) notFound();
  permanentRedirect(path);
}
