import type { Metadata } from "next";
import Link from "next/link";
import { getDb } from "@/lib/db/client";
import { getPlans } from "@/lib/catalog";
import { PlanCard } from "@/components/plan-card";
import { SearchForm } from "@/components/search-form";
import { EmptyState } from "@/components/empty-state";
import { PlayListSwitch } from "@/components/app-play-list";
import { androidPurchaseMode } from "@/lib/android-app";
import type { PlanSummary } from "@/lib/catalog";
import { getI18n } from "@/lib/i18n/server";
import { localizedMetadata } from "@/lib/i18n/metadata";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return localizedMetadata({
    path: "/search",
    title: t("search.metaTitle"),
    description: t("search.metaDescription"),
    robots: { index: false, follow: true },
  });
}

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const { q } = await searchParams;
  const { t, href } = await getI18n();
  const query = q?.trim() ?? "";
  const db = await getDb();
  // Android app (play_billing): its own results, plans in the Google Play list only.
  const playMode = androidPurchaseMode() === "play_billing";
  const [plans, appPlans] = query
    ? await Promise.all([
        getPlans(db, { q: query, limit: 40 }),
        playMode ? getPlans(db, { q: query, limit: 40, appOnly: true }) : Promise.resolve([] as PlanSummary[]),
      ])
    : [[], []];
  const resultCount = (list: PlanSummary[]) => (
    <p className="muted" role="status">
      {list.length === 1 ? t("search.oneResult", { query }) : t("search.results", { count: list.length, query })}
    </p>
  );
  const results = (list: PlanSummary[]) => (
    <>
      {query && list.length === 0 ? (
        <EmptyState title={t("search.noResultsTitle")} action={{ href: href("/plans"), label: t("search.browseAll") }}>
          {t("search.noResultsBody")}
        </EmptyState>
      ) : null}
      {list.length > 0 ? (
        <div className="grid grid-3">
          {list.map((plan) => (
            <PlanCard key={plan.id} plan={plan} />
          ))}
        </div>
      ) : null}
    </>
  );

  return (
    <>
      <div className="section-heading">
        <div>
          <p className="eyebrow">{t("search.eyebrow")}</p>
          <h1>{t("search.title")}</h1>
          <p className="lead">{t("search.lead")}</p>
        </div>
      </div>
      <SearchForm defaultValue={query} />
      <div className="section-tight">
        {query ? (
          playMode ? (
            <PlayListSwitch web={resultCount(plans)} app={resultCount(appPlans)} />
          ) : (
            resultCount(plans)
          )
        ) : (
          <div className="pill-row">
            <span className="muted small">{t("search.try")}</span>
            {[
              { label: t("search.suggestJapan"), q: "Japan" },
              { label: t("search.suggestEurope"), q: "Europe" },
              { label: "5 GB", q: "5 GB" },
              { label: t("search.suggestUS"), q: "United States" },
              { label: t("search.suggestThailand"), q: "Thailand" },
            ].map(({ label, q: term }) => (
              <Link
                key={term}
                className="badge badge-neutral"
                href={href(`/search?q=${encodeURIComponent(term)}`)}
              >
                {label}
              </Link>
            ))}
          </div>
        )}
      </div>
      {playMode ? <PlayListSwitch web={results(plans)} app={results(appPlans)} /> : results(plans)}
    </>
  );
}
