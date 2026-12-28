// Run with `npm test` (Node 22.6+ loads the .ts files directly).
import { test } from "node:test";
import assert from "node:assert/strict";
import { sitePath, hostKey } from "../lib/site-path.ts";

process.env.NEXT_PUBLIC_SITES_PARENT_DOMAIN = "mygeosite.com";
const { siteHostsToPurge } = await import("../lib/purge-hosts.ts");
const { canonicalHost } = await import("../lib/canonical-host.ts");

test("sitePath serves real pages from /sites/<host>", () => {
  const h = "a.mygeosite.com";
  assert.equal(sitePath(h, "/", null), `/sites/${h}`);
  for (const p of ["/about", "/blog", "/process", "/sitemap.xml", "/robots.txt", "/llms.txt", "/favicon.svg",
    "/blog/a-post", "/areas/naples", "/process/my-process", "/0123456789abcdef0123456789abcdef.txt"]) {
    assert.equal(sitePath(h, p, null), `/sites/${h}${p}`, p);
  }
});

test("sitePath pages the blog index", () => {
  assert.equal(sitePath("a.com", "/blog", "1"), "/sites/a.com/blog");
  assert.equal(sitePath("a.com", "/blog", "abc"), "/sites/a.com/blog");
  assert.equal(sitePath("a.com", "/blog", "2"), "/sites/a.com/blog-page/2");
  assert.equal(sitePath("a.com", "/blog", "50"), "/sites/a.com/blog-page/50");
  assert.equal(sitePath("a.com", "/blog", "51"), null);
});

test("sitePath returns null (plain 404) for anything no page can match", () => {
  for (const p of ["/nope", "/areas", "/a/b/c", "/blog/x/y", "/blog-page/2", "/api/other", "/sites/b.com/about",
    "/about/", "//about", "/short.txt", "/robots.txt/x", "/blog/Upper-Case", "/areas/a_b", "/blog/%20x",
    "/process/" + "a".repeat(121)]) {
    assert.equal(sitePath("a.com", p, null), null, p);
  }
  assert.equal(sitePath("a/../b", "/", null), null);
  assert.equal(sitePath("", "/", null), null);
});

test("hostKey matches resolveHost", () => {
  assert.equal(hostKey("jo.mygeosite.com", "mygeosite.com"), "sub:jo");
  assert.equal(hostKey("www.jo.mygeosite.com", "mygeosite.com"), "sub:jo");
  assert.equal(hostKey("www.example.com", "mygeosite.com"), "domain:example.com");
  assert.equal(hostKey("mygeosite.com", "mygeosite.com"), "domain:mygeosite.com");
});

test("siteHostsToPurge covers every host of the site", () => {
  assert.deepEqual(
    siteHostsToPurge("Example.com", { subdomain: "jo", custom_domain: "example.com" }, "www.example.com").sort(),
    ["example.com", "jo.mygeosite.com", "www.example.com", "www.jo.mygeosite.com"],
  );
  assert.deepEqual(siteHostsToPurge("old.mygeosite.com", null, null), ["old.mygeosite.com", "www.old.mygeosite.com"]);
  assert.deepEqual(siteHostsToPurge("https://x.com/path", null, null), ["x.com", "www.x.com"]);
});

test("canonicalHost uses a custom domain only once it is connected", () => {
  const site = { subdomain: "jo", custom_domain: "example.com" };
  assert.equal(canonicalHost({ ...site, dns_verified: true }), "www.example.com");
  assert.equal(canonicalHost({ ...site, dns_verified: false }), "jo.mygeosite.com");
  assert.equal(canonicalHost(site), "www.example.com", "an older view");
  assert.equal(canonicalHost({ subdomain: null, custom_domain: "example.com", dns_verified: false }), "www.example.com");
  assert.equal(canonicalHost({ subdomain: "jo", custom_domain: null, dns_verified: false }), "jo.mygeosite.com");
  assert.equal(canonicalHost({ subdomain: "jo", custom_domain: "homes.example.com", dns_verified: true }), "homes.example.com");
  assert.equal(canonicalHost({ subdomain: "jo", custom_domain: "www.example.com", dns_verified: true }), "www.example.com");
});
