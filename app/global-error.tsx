"use client";

// Shown when a site page can't be built at all, for example when the
// database is briefly unreachable right after the page's cache was cleared.
// It replaces the whole page (the agent's layout couldn't load either), so it
// uses plain neutral styling. Nothing here is cached.
export default function GlobalError() {
  return (
    <html lang="en">
      <body style={{ margin: 0, background: "#fff", color: "#1a1a1a", fontFamily: "Helvetica, Arial, sans-serif" }}>
        <main style={{ maxWidth: 720, margin: "0 auto", padding: "128px 24px", textAlign: "center" }}>
          <h1 style={{ fontSize: 32, fontWeight: 400, lineHeight: 1.2, margin: "0 0 16px" }}>
            This page is briefly unavailable.
          </h1>
          <p style={{ color: "#666", margin: 0 }}>Please try again in a minute.</p>
        </main>
      </body>
    </html>
  );
}
