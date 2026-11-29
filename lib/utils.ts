/**
 * Pick black or white text for legibility on a colored background.
 * Uses sRGB relative luminance.
 */
export function readableForeground(hex: string | null | undefined): string {
  if (!hex) return "#fff";
  const h = hex.replace("#", "");
  if (h.length !== 6) return "#fff";
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  return lum > 0.55 ? "#000" : "#fff";
}

/**
 * Format an E.164 phone number as a US-readable string.
 * "+16125551234" => "(612) 555-1234"
 */
export function formatPhoneUs(e164: string | null | undefined): string {
  if (!e164) return "";
  const digits = e164.replace(/\D/g, "");
  const local = digits.startsWith("1") ? digits.slice(1) : digits;
  if (local.length !== 10) return e164;
  return `(${local.slice(0, 3)}) ${local.slice(3, 6)}-${local.slice(6)}`;
}

/**
 * Auto-link the first occurrence of each area name in an HTML body string.
 * Safe: only replaces text nodes (won't corrupt tags or attributes).
 */
export function linkAreasInHtml(
  html: string,
  areas: Array<{ name: string; slug: string }>,
  hostname: string
): string {
  let result = html;
  for (const area of areas) {
    const escaped = area.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const pattern = new RegExp(`(?<!["/=>])\\b(${escaped})\\b`, "i");
    const linked = `<a href="https://${hostname}/areas/${area.slug}" class="underline decoration-brand-primary/40 hover:decoration-brand-primary">$1</a>`;
    result = result.replace(pattern, linked);
  }
  return result;
}

/**
 * Strip markdown syntax and return plain text.
 * Used to populate JSON-LD articleBody so LLMs get a clean extraction target.
 */
export function stripMarkdown(md: string): string {
  return md
    .replace(/^#{1,6}\s+/gm, "")         // headings
    .replace(/\*\*(.+?)\*\*/g, "$1")     // bold
    .replace(/\*(.+?)\*/g, "$1")         // italic
    .replace(/\[(.+?)\]\(.+?\)/g, "$1")  // links
    .replace(/`(.+?)`/g, "$1")           // inline code
    .replace(/^>\s+/gm, "")              // blockquotes
    .replace(/^[-*+]\s+/gm, "")          // unordered list markers
    .replace(/^\d+\.\s+/gm, "")          // ordered list markers
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/**
 * Auto-link the first occurrence of each area name in a markdown body string.
 * Injects a markdown link [Area Name](/areas/slug) so it renders correctly
 * inside react-markdown (unlike the HTML version which would show raw <a> tags).
 * Skips occurrences already inside a markdown link [...](...).
 */
export function linkAreasInMarkdown(
  markdown: string,
  areas: Array<{ name: string; slug: string }>
): string {
  let result = markdown;
  for (const area of areas) {
    const escaped = area.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    // Negative lookbehind: skip if already inside a markdown link bracket
    const pattern = new RegExp(`(?<!\\[)\\b(${escaped})\\b(?![^\\[]*\\])`, "i");
    result = result.replace(pattern, `[$1](/areas/${area.slug})`);
  }
  return result;
}

// Intake stores experience as a phrase that already says "year"
// ("1–3 years", "10+ years", "Less than 1 year"); older rows may hold a
// bare number ("12"). Never print "years years".
export function formatExperience(raw: string | null | undefined): string | null {
  const v = (raw ?? "").trim();
  if (!v) return null;
  return /\byears?\b/i.test(v) ? `${v} in real estate` : `${v} years in real estate`;
}

// The agent's public contact email, only when it looks like an address.
export function publicEmail(raw: string | null | undefined): string | null {
  const v = (raw ?? "").trim();
  return /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]{2,}$/.test(v) ? v : null;
}

// WCAG relative luminance of a #rrggbb color (0 = black, 1 = white).
function luminance(hex: string): number {
  const h = hex.replace("#", "");
  const ch = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  const lin = ch.map((c) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)));
  return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
}

/** Contrast ratio of a color against white (1 to 21). */
export function contrastOnWhite(hex: string): number {
  return 1.05 / (luminance(hex) + 0.05);
}

/**
 * A brand color used as TEXT on the white page must stay readable. If it is
 * too light (below 4.5:1 against white, the WCAG minimum), darken it step by
 * step, keeping its hue, until it passes. A near-white accent becomes a dark
 * gray instead of disappearing. Bad input falls back to `fallback`.
 */
export function readableOnWhite(hex: string | null | undefined, fallback = "#1a1a1a"): string {
  const raw = (hex ?? "").trim();
  let h = raw.replace("#", "");
  if (/^[0-9a-f]{3}$/i.test(h)) h = h.split("").map((c) => c + c).join("");
  if (!/^[0-9a-f]{6}$/i.test(h)) return fallback;
  let rgb = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  const toHex = (c: number[]) => "#" + c.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
  let out = toHex(rgb);
  for (let i = 0; i < 40 && contrastOnWhite(out) < 4.5; i++) {
    rgb = rgb.map((v) => v * 0.92);
    out = toHex(rgb);
  }
  return out;
}

/** Up to two initials from a display name, for the browser-tab icon. */
export function initials(name: string | null | undefined): string {
  const words = (name ?? "")
    .replace(/[^\p{L}\p{N}\s'-]/gu, " ")
    .split(/\s+/)
    .filter((w) => /^[\p{L}\p{N}]/u.test(w) && !/^(pa|llc|inc|realtor|team|group|the)$/i.test(w));
  if (!words.length) return "";
  const first = words[0][0];
  const last = words.length > 1 ? words[words.length - 1][0] : "";
  return (first + last).toUpperCase();
}
