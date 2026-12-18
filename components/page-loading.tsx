import { getI18n } from "@/lib/i18n/server";

/**
 * Grey placeholder while a signed-in page loads. Only for account and admin
 * pages: on public pages it would hide the text from crawlers that do not run
 * JavaScript, and it turns "not found" pages into "200 OK" (soft 404s).
 */
export async function PageLoading() {
  const { t } = await getI18n();
  return (
    <div className="stack" aria-busy="true" aria-label={t("common.loadingPage")}>
      <div className="skeleton skeleton-title" />
      <div className="skeleton skeleton-line" />
      <div className="skeleton skeleton-line" />
      <div className="grid grid-3">
        <div className="skeleton skeleton-card" />
        <div className="skeleton skeleton-card" />
        <div className="skeleton skeleton-card" />
      </div>
    </div>
  );
}
