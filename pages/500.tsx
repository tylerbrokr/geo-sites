// Shown when a site page can't be built at all, for example when the
// database is briefly unreachable right after the page's cache was cleared
// (Next serves this page for a failed on-demand build). Neutral styling: it
// is shared by every site and built once, so it can't carry an agent's
// brand. Nothing here is cached as the site's page.
export default function ServerError() {
  return (
    <main style={{ maxWidth: 720, margin: "0 auto", padding: "128px 24px", textAlign: "center", fontFamily: "Helvetica, Arial, sans-serif", color: "#1a1a1a" }}>
      <h1 style={{ fontSize: 32, fontWeight: 400, lineHeight: 1.2, margin: "0 0 16px" }}>This page is briefly unavailable.</h1>
      <p style={{ color: "#666", margin: 0 }}>Please try again in a minute.</p>
    </main>
  );
}
