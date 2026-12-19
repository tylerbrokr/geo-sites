// Keeps local runs away from the live database.
//   node scripts/local-env.mjs --init   create a safe .env.local if there is none, then check
//   node scripts/local-env.mjs          check only (`npm run dev` does this first)
// Fails unless the Supabase address Next.js would really use is on this machine.
// It checks settings at that moment only. It does not check Wrangler or Vercel settings.
import { spawnSync } from "node:child_process";
import { lstatSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import nextEnv from "@next/env";

const FILE = ".env.local";
const URL_NAME = "NEXT_PUBLIC_SUPABASE_URL";
const LOCAL_HOSTS = new Set(["127.0.0.1", "localhost", "[::1]"]);
const SAFE = [
  `${URL_NAME}=http://127.0.0.1:54321`,
  "NEXT_PUBLIC_SUPABASE_ANON_KEY=local-placeholder",
  "NEXT_PUBLIC_SITES_PARENT_DOMAIN=sites.localhost",
  "REVALIDATE_SECRET=local-only",
  "",
].join("\n");

const stop = (why) => {
  console.error(`Stopped: ${why}\nSee "Keep local runs away from production" in AGENTS.md.`);
  process.exit(1);
};

// Ask Next.js itself, so shell variables and every .env file count in the right order.
function checkMode(mode) {
  const quiet = { info() {}, error: console.error };
  const { combinedEnv, loadedEnvFiles } = nextEnv.loadEnvConfig(process.cwd(), mode === "development", quiet);
  // An address built from other variables can change between this check and the real run.
  const assigned = new RegExp(`^\\s*(?:export\\s+)?${URL_NAME}\\s*[=:].*\\$`, "m");
  for (const file of loadedEnvFiles) {
    if (assigned.test(file.contents)) stop(`${URL_NAME} in ${file.path} uses a variable. Write the address out in full.`);
  }
  const value = combinedEnv[URL_NAME];
  if (!value) stop(`${URL_NAME} is not set for ${mode}.`);
  let url;
  try { url = new URL(value); } catch { stop(`${URL_NAME} is not a valid address for ${mode}.`); }
  if (!/^https?:$/.test(url.protocol) || !LOCAL_HOSTS.has(url.hostname)) {
    stop(`${URL_NAME} does not point at this machine for ${mode}. Check your shell and .env files.`);
  }
}

const child = process.argv.indexOf("--mode");
if (child !== -1) {
  checkMode(process.argv[child + 1]);
} else {
  const stat = lstatSync(FILE, { throwIfNoEntry: false });
  if (stat && (!stat.isFile() || stat.nlink > 1)) {
    stop(`${FILE} is a link or not a normal file, so it may be shared with another checkout.`);
  }
  if (!stat && process.argv.includes("--init")) writeFileSync(FILE, SAFE, { flag: "wx", mode: 0o600 });

  // A separate process for each mode, started with the defaults the Next.js command sets.
  for (const mode of ["development", "production"]) {
    const env = { ...process.env, NODE_ENV: process.env.NODE_ENV || mode, NEXT_RUNTIME: "nodejs" };
    const result = spawnSync(process.execPath, [fileURLToPath(import.meta.url), "--mode", mode], { env, stdio: "inherit" });
    if (result.status !== 0) process.exit(1);
  }
  console.log("Local settings are safe: the Supabase address is on this machine.");
}
