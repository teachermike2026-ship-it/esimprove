import { getI18n } from "@/lib/i18n/server";

/**
 * The 30-second Esimprove brand video. `preload="metadata"` plus the `#t=2`
 * fragment shows one still frame (the file is fast-start, so only its index
 * and the first frames are fetched); the full 4K file downloads only when the
 * visitor presses play, which keeps the home page fast.
 */
export async function IntroVideo() {
  const { t } = await getI18n();
  return (
    <figure className="es-intro-video">
      <video
        className="es-intro-video-player"
        src="/videos/esimprove-intro.mp4#t=2"
        controls
        playsInline
        preload="metadata"
        width={3840}
        height={2160}
        aria-label={t("video.label")}
      />
      <figcaption className="small muted">{t("video.caption")}</figcaption>
    </figure>
  );
}
