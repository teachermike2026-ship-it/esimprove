---
description: Write one helpful esimprove.com article for a country or keyword, with FAQ and a country page link, and save it as a draft.
argument-hint: "<country or keyword>, e.g. japan  or  \"esim for umrah\""
---

Use the **seo-agent** rules (`.claude/agents/seo-agent.md`).

Topic: `$ARGUMENTS`

1. **Check it is new.** Search the existing articles so you do not write a copy:
   - `lib/editorial/articles/`, `lib/travel-guides/articles/` (built-in guides)
   - the live `/blog` list and `sitemap.xml`
   If a close article exists, stop and suggest improving that one instead.
2. **Find the country page** `/destinations/<slug>` that fits (open it on the live site and make sure it returns 200). Read its real plan facts: prices, data amounts, validity, networks. Never guess these.
3. **Write the article** in simple English for a traveller:
   - Title (the only H1), 30–60 characters, says what the reader gets.
   - Short intro that answers the main question in the first 2 sentences.
   - 4–7 sections with H2 headings (H3 inside if needed): what to buy, how much data, how to install before you fly, coverage, costs, common problems.
   - Use the topic words naturally. No keyword stuffing, no filler, no made-up facts, no made-up numbers, no fake quotes or reviews.
   - At least one link to the country page, written as normal text (for example "see Japan eSIM plans").
   - 3–5 FAQ questions with short, true answers.
   - SEO title (about 60 characters) and meta description (about 155 characters).
   - Excerpt (1–2 sentences) and a suggested image description (alt text). Do not invent image sources.
   - Do not mention where the owner lives.
4. **Save it as a draft — never publish:**
   - **Option A (owner is signed in to the admin in the browser pane):** open `/admin/blog/new`, fill every field (FAQ, country page, language, SEO), press **Save draft** only. Do not type passwords; if a login appears, stop and ask the owner.
   - **Option B (no admin access):** write the draft to `content/drafts/<slug>.md` on the batch branch with a header block listing: title, slug, excerpt, SEO title, meta description, country page, FAQ, alt text. Then the HTML body. Commit only that file, and only if the owner says so.
5. Show the owner: title, slug, word count, the country link, the FAQ, and where the draft is saved. Ask: "Publish it?" — do nothing more until they say yes.
