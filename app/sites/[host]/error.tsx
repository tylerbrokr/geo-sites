"use client";

// Shown inside the agent's header and footer when one page can't be built
// (for example the database is briefly unreachable). Nothing here is cached.
export default function SiteError() {
  return (
    <main className="mx-auto max-w-[720px] px-6 py-32 text-center">
      <h1 className="font-display text-5xl leading-[1.05] mb-6">This page is briefly unavailable.</h1>
      <p className="text-ink-60">Please try again in a minute.</p>
    </main>
  );
}
