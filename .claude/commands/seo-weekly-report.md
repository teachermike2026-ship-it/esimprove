---
description: Weekly SEO report from Search Console and Bing numbers the owner pastes in - what changed and the next 3 actions.
argument-hint: "(paste this week's Search Console and Bing numbers after the command)"
---

Use the **seo-agent** rules (`.claude/agents/seo-agent.md`).

The owner's pasted numbers: 

$ARGUMENTS

1. **Use only the pasted numbers.** If nothing was pasted, ask for:
   - Google Search Console → Performance → last 7 days vs previous 7 days: clicks, impressions, CTR, average position; top queries and top pages (export or copy the tables).
   - Google Search Console → Pages (indexing): indexed and not indexed counts with reasons.
   - Bing Webmaster Tools → Search Performance (same numbers) and Index / Sitemaps status.
   Never fill gaps with guesses. Write "not given" where a number is missing.
2. **Compare with last week.** Read the latest file in `seo-reports/` (if it exists). If there is none, say this is the first report.
3. **Write the report** in simple English, short:
   - **Summary** (3 lines): up, down or flat for clicks and impressions, Google and Bing.
   - **What changed**: a small table `Metric | Last week | This week | Change`.
   - **Winners and losers**: pages and queries that moved most (only from the pasted data).
   - **Problems**: indexing errors, pages that dropped out, sitemap errors.
   - **Next 3 actions**: concrete, small, white-hat (for example "add an FAQ to /blog/x", "rewrite the meta description of /destinations/y because CTR is 0.4% at position 6"). Say which command can help (`/seo-audit-page`, `/seo-write-article`, `/seo-check-articles`).
   - Remind: site changes go into one batch deploy, only after the owner says "deploy".
4. Save the report as `seo-reports/<YYYY-MM-DD>.md` (this folder is not committed: it stays on this computer). Show the report in chat.
5. Do not mention where the owner lives. Do not publish or deploy anything.
