---
description: Audit one esimprove.com country eSIM page and list clear fixes.
argument-hint: "<country slug or full URL>, e.g. japan  or  https://esimprove.com/es/destinations/japan"
---

Use the **seo-agent** rules (`.claude/agents/seo-agent.md`). Read-only: change nothing.

Page: `$ARGUMENTS`. If it is only a slug, use `https://esimprove.com/destinations/<slug>`.

1. Run the checker: `node scripts/seo/check.mjs page <url>`.
   It reports HTTP status, title, meta description, H1, canonical, robots, hreflang, schema types, word count, images and alt text, empty boxes and broken internal links.
2. Open the page yourself and read it like a traveller:
   - Does the first screen say what the plans are, the lowest price and how delivery works?
   - Are prices, data, validity and networks shown and consistent with the plan list?
   - Is there an FAQ that answers real questions (phone number? hotspot? when does validity start? does my phone work?)
   - Is the text specific to this country, or the same template text as other countries? Compare with one other country page.
   - Links: to the region page, related guide articles, the compatibility page.
3. Check the other language versions exist and point to each other (hreflang) and that the canonical points to the page itself.
4. Give the owner a numbered list of fixes, most important first. For each: **what**, **why (one line)**, **where in the code** (file path if you know it, for example `app/destinations/[slug]/page.tsx`), and **effort** (small / medium / large).
5. Never invent search volumes or rankings. If Search Console data would help, say exactly which report to open.
6. Ask before changing anything. If the owner says yes, make the changes on the batch branch, run the tests, and do not deploy.
