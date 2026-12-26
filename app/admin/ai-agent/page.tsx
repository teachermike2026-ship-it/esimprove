import type { Metadata } from "next";
import Link from "next/link";
import { inArray } from "drizzle-orm";
import { requireStaff } from "@/lib/auth/guards";
import { getDb } from "@/lib/db/client";
import { blogArticles } from "@/lib/db/schema";
import { AGENT_MODEL_NAME, AGENT_PRICES } from "@/lib/ai-agent/claude";
import { loadSiteContent } from "@/lib/ai-agent/content";
import { listRevisions, type ArticleRevision } from "@/lib/ai-agent/drafts";
import { getAgentOverview, isActive, MAX_MONTHLY_LIMIT_USD, type AiJob, type AiJobType } from "@/lib/ai-agent/jobs";
import { claudeKeyIsSet } from "@/lib/ai-agent/run";
import { JobForm, RefreshWhileRunning, SettingsForm } from "./agent-forms";

export const metadata: Metadata = {
  title: "AI Agent",
  robots: { index: false, follow: false },
};

const JOB_NAMES: Record<AiJobType, string> = {
  write: "Write article",
  improve: "Improve article",
  check: "Check articles",
  site: "Check website",
  mistakes: "Find mistakes",
  keywords: "Suggest keywords",
  promote: "Get found elsewhere",
};

const STATUS: Record<AiJob["status"], { label: string; badge: string }> = {
  queued: { label: "Waiting", badge: "badge-scheduled" },
  running: { label: "Running", badge: "badge-scheduled" },
  saving: { label: "Saving", badge: "badge-scheduled" },
  done: { label: "Done", badge: "badge-published" },
  failed: { label: "Failed", badge: "badge-danger" },
};

function usd(microUsd: number): string {
  if (microUsd > 0 && microUsd < 10_000) return "under $0.01";
  return `$${(microUsd / 1_000_000).toFixed(2)}`;
}

function when(iso: string): string {
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "UTC" }).format(new Date(iso));
}

type DraftState = { status: string; revision: ArticleRevision | undefined };

function DraftLink({ job, draft }: { job: AiJob; draft: DraftState | undefined }) {
  if (!job.result?.draftId) return null;
  if (!draft) return <p className="small muted">This draft was deleted.</p>;
  const used = draft.revision?.kind === "previous";
  return (
    <p>
      <Link className="btn btn-secondary btn-sm" href={`/admin/blog/${job.result.draftId}/edit`}>
        {used ? "Published. See the old text" : draft.status === "published" ? "Published. Open it" : "Read the draft"}
      </Link>
    </p>
  );
}

function JobResult({ job, draft }: { job: AiJob; draft: DraftState | undefined }) {
  const { result } = job;
  if (job.error) return <p className="small">{job.error}</p>;
  if (!result) return <p className="small muted">{isActive(job) ? "This can take a few minutes. You can leave the page." : ""}</p>;
  return (
    <>
      {result.draftTitle ? <p className="strong">{result.draftTitle}</p> : null}
      <DraftLink job={job} draft={draft} />
      {result.checked ? (
        <p className="small">
          Checked {result.checked.articles} articles, {result.checked.categories} categories and {result.checked.links} links.{" "}
          {result.findings?.length ? `Problems found: ${result.findings.length}.` : "No problems found."}
        </p>
      ) : null}
      {result.site ? (
        <p className="small">
          Opened {result.site.pages} pages and {result.site.links} more links.{" "}
          {result.findings?.length ? `Problems found: ${result.findings.length}.` : "No problems found."}
        </p>
      ) : null}
      {result.site?.averageMs !== undefined ? (
        <p className="small">
          Average time to open a page: {(result.site.averageMs / 1000).toFixed(1)} seconds.
          {result.site.slowest?.length ? ` Slowest: ${result.site.slowest.slice(0, 3).map((item) => `${item.path} (${(item.ms / 1000).toFixed(1)} s)`).join(", ")}.` : ""}
        </p>
      ) : null}
      {result.site?.bots?.length ? <p className="small">These crawlers can enter: {result.site.bots.join(", ")}.</p> : null}
      {result.visibility?.length ? (
        <details open>
          <summary>Is your shop in the search results?</summary>
          <ul className="small">
            {result.visibility.map((item, index) => (
              <li key={index}>
                <span className="strong">{item.words}</span>: {item.position ? `yes, number ${item.position}` : "not found"}
                <br /><span className="muted">Others: {item.others.join(", ")}</span>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
      {result.mentions ? (
        <p className="small">
          Other websites that name ESIMPROVE: {result.mentions.length ? result.mentions.map((item, index) => (
            <span key={item.url}>{index ? ", " : ""}<a className="link" href={item.url} target="_blank" rel="noopener noreferrer nofollow">{item.title || item.url}</a></span>
          )) : "none found in this search"}.
        </p>
      ) : null}
      {result.replies?.length ? (
        <details>
          <summary>Answers you can post ({result.replies.length})</summary>
          <ul className="small">
            {result.replies.map((item) => (
              <li key={item.url}>
                <a className="link" href={item.url} target="_blank" rel="noopener noreferrer nofollow">{new URL(item.url).hostname.replace(/^www\./, "")}</a>: {item.question}
                <br /><span className="muted">{item.reply}</span>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
      {result.pitches?.length ? (
        <details>
          <summary>Messages to other websites ({result.pitches.length})</summary>
          <ul className="small">
            {result.pitches.map((item, index) => (
              <li key={index}>
                <span className="strong">{item.subject}</span> (for: {item.audience})
                <br /><span className="muted">{item.text}</span>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
      {result.read ? (
        <p className="small">
          Read {result.read} articles. {result.findings?.length ? `Possible mistakes: ${result.findings.length}.` : "No mistakes found."}
        </p>
      ) : null}
      {result.changes?.length ? (
        <details>
          <summary>What changed ({result.changes.length})</summary>
          <ul className="small">{result.changes.map((item, index) => <li key={index}>{item}</li>)}</ul>
        </details>
      ) : null}
      {result.corrections ? (
        <details>
          <summary>Self-check: {result.corrections.length ? `${result.corrections.length} corrected` : "nothing to correct"}</summary>
          <ul className="small">{result.corrections.map((item, index) => <li key={index}>{item}</li>)}</ul>
        </details>
      ) : null}
      {result.findings?.length ? (
        <details>
          <summary>Show the problems</summary>
          <ul className="small">
            {result.findings.map((item, index) => (
              <li key={index}>
                <Link className="link" href={item.href} target={item.builtIn || item.source || item.area === "page" ? "_blank" : undefined}>{item.name}</Link>: {item.problem}
                {item.quote ? <><br /><span className="muted">Text: “{item.quote}”</span></> : null}
                {item.fix ? <><br /><span className="muted">Fix: {item.fix}</span></> : null}
                {item.source ? <> <Link className="link" href={`/admin/ai-agent?${new URLSearchParams({ article: item.source })}#improve`}>Let the agent fix this article</Link></> : null}
                {item.builtIn && !item.source ? <span className="muted"> (built-in article: use Improve to replace it)</span> : null}
              </li>
            ))}
          </ul>
        </details>
      ) : null}
      {result.keywords?.length ? (
        <details open>
          <summary>Ideas ({result.keywords.length})</summary>
          <ul className="small ai-ideas">
            {result.keywords.map((item, index) => (
              <li key={index}>
                <span className="strong">{item.keyword}</span>: {item.titleIdea}<br /><span className="muted">{item.why}</span>{" "}
                {item.sources?.length ? (
                  <span className="muted">
                    Seen on: {item.sources.map((url, n) => <span key={url}>{n ? ", " : ""}<a className="link" href={url} target="_blank" rel="noopener noreferrer nofollow">{new URL(url).hostname.replace(/^www\./, "")}</a></span>)}.{" "}
                  </span>
                ) : null}
                <Link
                  className="link"
                  href={`/admin/ai-agent?${new URLSearchParams({ topic: `${item.titleIdea} (search: ${item.keyword})`, country: item.countrySlug })}#write`}
                >
                  Use this idea
                </Link>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
      {result.notes?.length ? <ul className="small muted">{result.notes.map((item, index) => <li key={index}>{item}</li>)}</ul> : null}
    </>
  );
}

export default async function AiAgentPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireStaff("/admin/ai-agent", "ai_agent");
  const params = await searchParams;
  const topic = typeof params.topic === "string" ? params.topic.slice(0, 300) : "";
  const country = typeof params.country === "string" ? params.country : "";
  const article = typeof params.article === "string" ? params.article : "";
  const db = await getDb();
  const [overview, content] = await Promise.all([getAgentOverview(db), loadSiteContent(db)]);
  const { settings, jobs } = overview;
  const draftIds = jobs.flatMap((job) => job.result?.draftId ?? []);
  const [draftRows, revisions] = await Promise.all([
    draftIds.length
      ? db.select({ id: blogArticles.id, status: blogArticles.status }).from(blogArticles).where(inArray(blogArticles.id, draftIds))
      : [],
    listRevisions(db, draftIds),
  ]);
  const drafts = new Map<string, DraftState>(draftRows.map((row) => [row.id, { status: row.status, revision: revisions.get(row.id) }]));
  const connected = claudeKeyIsSet();
  const countries = [...content.destinations].sort((a, b) => a.name.localeCompare(b.name));
  const month = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date());


  return (
    <>
      <RefreshWhileRunning active={jobs.some(isActive)} />
      <div className="section-heading">
        <div>
          <p className="eyebrow">Content</p>
          <h1>AI Agent</h1>
          <p className="muted">Checks your website, finds mistakes and keywords, and writes and improves articles with {AGENT_MODEL_NAME}. Every article is saved as a draft. It goes live only when you press Publish.</p>
        </div>
        <Link href="/admin/blog?status=draft" className="btn btn-secondary">All drafts</Link>
      </div>

      {!connected ? (
        <div className="alert alert-warn" role="status">
          Claude is not connected yet. Add ANTHROPIC_API_KEY in Netlify, then deploy again. The two free checks work without it.
        </div>
      ) : null}
      {overview.limitReached ? (
        <div className="alert alert-error" role="status">
          All jobs are stopped: this month&apos;s limit of ${settings.monthlyLimitUsd.toFixed(2)} is reached.
        </div>
      ) : null}

      <div className="stat-grid">
        <div className="stat"><span>Cost in {month}</span><strong>{usd(overview.spentMicroUsd)}</strong></div>
        <div className="stat"><span>Held for running jobs</span><strong>{usd(overview.reservedMicroUsd)}</strong></div>
        <div className="stat"><span>Monthly limit</span><strong>${settings.monthlyLimitUsd.toFixed(2)}</strong></div>
        <div className="stat"><span>Daily draft</span><strong>{settings.dailyEnabled ? "On" : "Off"}</strong></div>
      </div>

      <div className="grid grid-2 section-tight">
        <section className="card ai-card" id="write">
          <h2>Write a new article</h2>
          <JobForm key={`${topic}|${country}`} type="write" button="Write draft" disabled={!connected}>
            <div className="field">
              <label htmlFor="agent-topic">Topic</label>
              <input id="agent-topic" name="topic" type="text" maxLength={300} defaultValue={topic} placeholder="Leave empty and the agent chooses" />
            </div>
            <div className="field">
              <label htmlFor="agent-country">Country page to link to</label>
              <select id="agent-country" name="countrySlug" defaultValue={countries.some((item) => item.slug === country) ? country : ""}>
                <option value="">The agent chooses</option>
                {countries.map((item) => <option key={item.slug} value={item.slug}>{item.name}</option>)}
              </select>
            </div>
          </JobForm>
        </section>

        <section className="card ai-card" id="improve">
          <h2>Improve an old article</h2>
          <JobForm key={article} type="improve" button="Write new version" disabled={!connected}>
            <div className="field">
              <label htmlFor="agent-source">Article</label>
              <select id="agent-source" name="source" required defaultValue={content.live.some((item) => item.ref === article) ? article : ""}>
                <option value="" disabled>Choose an article</option>
                {[...content.live].sort((a, b) => a.updatedAt.getTime() - b.updatedAt.getTime()).map((item) => (
                  <option key={item.ref} value={item.ref}>{item.title}</option>
                ))}
              </select>
              <p className="small muted">Oldest first. The live article stays as it is until you publish the new version. The address does not change. Mistakes from the last “Find mistakes” job are fixed too.</p>
            </div>
          </JobForm>
        </section>

        <section className="card ai-card">
          <h2>Check all articles</h2>
          <p className="small muted">Finds missing titles, broken links, missing country links and empty categories. Free: it does not use Claude.</p>
          <JobForm type="check" button="Run the check" busyLabel="Checking…" />
        </section>

        <section className="card ai-card">
          <h2>Check the whole website</h2>
          <p className="small muted">Opens every English page in the sitemap and checks titles, descriptions, headings, pictures, links, phone setting, structured data, languages, robots.txt, page speed, and whether Google, ChatGPT and other crawlers can enter. Free: it does not use Claude.</p>
          <JobForm type="site" button="Check the website" />
        </section>

        <section className="card ai-card">
          <h2>Find mistakes in the articles</h2>
          <p className="small muted">Claude reads all published articles and lists wrong facts, contradictions, promises the shop cannot prove and language mistakes. Nothing is changed.</p>
          <JobForm type="mistakes" button="Find mistakes" disabled={!connected} />
        </section>

        <section className="card ai-card">
          <h2>Find new keywords online</h2>
          <JobForm type="keywords" button="Find keywords" disabled={!connected}>
            <div className="field">
              <label htmlFor="agent-focus">Focus (optional)</label>
              <input id="agent-focus" name="topic" type="text" maxLength={300} placeholder="For example: family trips in Asia" />
            </div>
            <p className="small muted">The agent searches the web for questions travellers ask and compares them with your site. It has no search volume data.</p>
          </JobForm>
        </section>

        <section className="card ai-card">
          <h2>Get found on other websites</h2>
          <JobForm type="promote" button="Find places" disabled={!connected}>
            <div className="field">
              <label htmlFor="agent-place">Country or topic (optional)</label>
              <input id="agent-place" name="topic" type="text" maxLength={300} placeholder="For example: Japan" />
            </div>
            <p className="small muted">Searches the web for your shop and for travellers&apos; questions, and writes answers and messages for you. You post them yourself: the agent never posts or sends anything.</p>
          </JobForm>
        </section>
      </div>

      <section className="card section-tight ai-card">
        <h2>Limit and daily draft</h2>
        <SettingsForm
          key={`${settings.monthlyLimitUsd}|${settings.dailyEnabled}`}
          monthlyLimitUsd={settings.monthlyLimitUsd}
          dailyEnabled={settings.dailyEnabled}
          maxLimit={MAX_MONTHLY_LIMIT_USD}
        />
        {settings.dailyEnabled && settings.lastDailyDate ? (
          <p className="small muted">Last daily draft, {settings.lastDailyDate}: {settings.lastDailyNote}</p>
        ) : null}
      </section>

      <section className="card section-tight ai-card">
        <h2>Jobs</h2>
        <p className="small muted">
          Cost is counted from the tokens Claude reports, at ${AGENT_PRICES.input} per million tokens read and ${AGENT_PRICES.output} per million written. A web search costs $0.01 more. The balance at your key’s provider is the exact amount. Times are UTC.
        </p>
        {jobs.length === 0 ? <p className="muted">No jobs yet.</p> : null}
        <ul className="ai-jobs">
          {jobs.map((job) => (
            <li key={job.id}>
              <div className="ai-job-head">
                <span className="strong">{JOB_NAMES[job.type]}</span>
                <span className={`badge ${STATUS[job.status].badge}`}>{STATUS[job.status].label}</span>
                <span className="small muted">{when(job.createdAt)}{job.trigger === "daily" ? ", daily draft" : ""}</span>
                <span className="ai-job-cost">
                  {isActive(job) ? `up to ${usd(job.reservedMicroUsd)}` : `${usd(job.costMicroUsd)}${job.costIsMaximum ? " (maximum, exact cost unknown)" : ""}`}
                </span>
              </div>
              {job.input.topic ? <p className="small muted">{job.input.topic}</p> : null}
              <JobResult job={job} draft={job.result?.draftId ? drafts.get(job.result.draftId) : undefined} />
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
