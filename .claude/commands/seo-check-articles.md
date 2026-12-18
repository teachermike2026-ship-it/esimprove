---
description: Check every published blog article on esimprove.com and report the problems as a table.
argument-hint: "[site URL, default https://esimprove.com]"
---

Use the **seo-agent** rules (`.claude/agents/seo-agent.md`). Read-only: change nothing on the site.

Site to check: `$ARGUMENTS` (if empty, use `https://esimprove.com`).

Steps:

1. Run the checker and keep its full output:
   `node scripts/seo/check.mjs articles --site <site>`
   It reads `sitemap.xml` and the `/blog` list, then opens every article.
2. For each article it reports: title length, number of H1 headings, meta description length, FAQ schema, Article schema, empty boxes (empty paragraphs, headings, list items), broken internal links, a link to a country page (`/destinations/…`), and whether the article is in `sitemap.xml`.
3. Show the owner **one table**, worst problems first, with these columns:
   `Article | Problem | Why it matters (one line) | Fix`
   Use simple words. Group repeated problems (for example "12 articles have no country link").
4. Rules for judging:
   - Title over 60 characters, or under 30: suggest a shorter or clearer title.
   - Not exactly one H1: must fix.
   - Meta description missing, under 70 or over 160 characters: suggest one (write it).
   - No FAQ schema: suggest 3 real questions a traveller asks, only if the article answers them.
   - Empty boxes or broken links: must fix; list each one.
   - No country link: name the best country page to link (check it exists).
   - Not in sitemap: must fix (is it really published? is it a draft?).
5. Do not invent traffic or ranking numbers. If you think an article is "weak", say why from what you measured (for example word count or missing answers).
6. End with: what you checked, what you could not check (for example links to other websites are not opened), and the 3 fixes you would do first. Ask before changing anything.
