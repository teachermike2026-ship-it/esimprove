/** Form fields of the guest checkout's robot check (components/guest-bot-check.tsx). */
export const BOT_CHECK_FIELDS = {
  trap: "website",
  shownAt: "formShownAt",
  automated: "browserAutomated",
  captcha: "captchaToken",
} as const;

/** Nobody reads the page, ticks two boxes and presses the button faster than this. */
export const MIN_FORM_MS = 1_500;

/** Server time when the form is made, so a wrong clock on the phone does not matter. */
export function formShownAt(): number {
  return Date.now();
}

const ROBOT_USER_AGENT =
  /(?<!cu)bot\b|crawl|spider|headless|phantomjs|selenium|puppeteer|playwright|curl\/|wget\/|python-|aiohttp|scrapy|go-http-client|okhttp|axios\/|node-fetch|libwww/i;

export type RobotSign = "trap" | "automated" | "user_agent" | "too_fast";

/** What gives a robot away, or null. A missing signal is never held against a visitor. */
export function robotSign(formData: FormData, userAgent: string | null, now = Date.now()): RobotSign | null {
  const field = (name: string) => {
    const value = formData.get(name);
    return typeof value === "string" ? value.trim() : "";
  };
  if (field(BOT_CHECK_FIELDS.trap) !== "") return "trap";
  if (field(BOT_CHECK_FIELDS.automated) === "1") return "automated";
  if (userAgent && ROBOT_USER_AGENT.test(userAgent)) return "user_agent";
  const shownAt = Number(field(BOT_CHECK_FIELDS.shownAt));
  if (shownAt > 0 && now - shownAt < MIN_FORM_MS) return "too_fast";
  return null;
}
