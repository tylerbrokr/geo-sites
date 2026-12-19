# geo-sites: public agent sites

Next.js app that serves every agent's public site from one deployment, choosing the site by hostname. Content is written in the GEO admin, a separate repo. See `README.md` for how it works. One correction to it: the app is not purely read-only, because `middleware.ts` records some visits in the database.

## Releases

1. **This repo is public.** Never commit secrets, customer details or internal notes, and keep them out of pull requests too. Handoff notes belong in Linear.
2. **Pull request only.** Never push to `main`. Never merge or deploy without Tyler's explicit approval for that change.
3. **A merge to `main` is a live release.** Vercel deploys it to production automatically, and Cloudflare Pages also builds from it.
4. **No production database changes** without Tyler's explicit approval for that change. That includes visit records, purges and changes to hosting settings or secrets.
5. **Assume previews use the live database.** Open them in a normal browser only. Do not send crawler user agents or search and AI referrers to a preview or a live site, because those are recorded as real visits.

## Keep local runs away from production

- Setup writes a `.env.local` that points at `127.0.0.1`. Do not put live values in it, link it or copy one from another checkout.
- `npm run dev` checks the settings first and stops if they are not local. Do not work around the check or run `next dev` directly. It checks at startup only, so stop the server before changing any setting.
- Before any other local run or build, run `node scripts/local-env.mjs`. A build keeps the address it was built with, so never run one you did not just build. Leave any `.vercel` folder alone: it can hold project links and settings.
- `wrangler.toml` holds the live address. The check does not cover it. Do not run `wrangler`, `vercel env pull`, `vercel build`, `npm run pages:build` or `npm run pages:dev` without Tyler's approval.
- Do not start a local Supabase from the GEO admin's migrations unless its outgoing network access is blocked first. Some of them schedule calls to the live database.
- Public key only. Never use a service role key here.

## Code rules

- Never show an agent's street address or postal code. They are often a home address.
- Views and tables belong to the GEO admin repo. If you need a new column, change it there first.

## Check your work

Tested with Node 24 and npm 11 on macOS.

```sh
node scripts/local-env.mjs
npm run typecheck
npm run build
npm test          # if package.json defines it
```

There are no route tests on `main` yet. If you change routing, hostnames, visit logging or what is shown publicly, say exactly how you checked it. Type-checking changes `tsconfig.tsbuildinfo`, which is tracked. Leave it out of your commit.

## How work runs

This section is for Tyler's agents. Outside contributors can skip it, but their pull requests still go through the release checks in item 6.

1. **Linear first.** Every significant task has a Linear issue before work starts. Put its ID in the branch name and pull request title (for example `ENG-12`).
2. **Own worktree.** Work in an Orca worktree made for the issue, never in the main checkout or someone else's worktree.
3. **Keep Linear current.** Update the issue when you begin, pause, finish or hand off:

   | When | Status | Comment |
   |---|---|---|
   | Begin | In Progress | Your plan, if it differs from the issue |
   | Pause | Blocked if you need something from someone, otherwise leave it | What stopped you, what is needed, next step |
   | Ready for review | In Review | Decisions and why, test results, what you did not test |
   | Hand off | Leave it | The handoff note below |
   | Merged, release or live check still to do | Ready to Deploy | What still has to be released or checked |
   | Verified | Done | Each acceptance criterion and the evidence for it, plus any follow-up |

4. **Handoff note.** Give the next agent the branch and worktree, the last commit, any uncommitted files, decisions and why, test results, blockers, and the next step. They should not need your chat history.
5. **Preserve what is there.** Keep unrelated changes, other people's uncommitted work and existing project instructions. If instructions conflict, stop and ask Tyler.
6. **Before any release,** all of these must be true: the checks above pass, a different agent or person from the author has reviewed the change, their findings are resolved, and Tyler has approved that specific release. A failed or skipped check stops the release. Record the reviewer and outcome in Linear.
7. **Done means verified.** A merge alone never makes an issue Done. For a release, check the live result first. Read-only audits and documentation go straight from In Review to Done once their criteria are checked; they do not need a deployment.
8. **Nothing confidential** in Linear, GitHub or public documentation: no credentials, customer details or private data. Say where a secret is stored, never its value.
