/**
 * Hard rule for the Android app: the only payment it shows is Google Play.
 *
 * This test crawls the running site the way the app opens it (phone viewport,
 * started at /?source=android-app, saved language en/fr/es/ar), follows every
 * same-site link, then signs up a throwaway local account and crawls the
 * account pages too. It FAILS if any page shows, in visible text, link text,
 * button text, labels or placeholders, a payment method other than Google Play
 * (Whop, USDT, crypto, BNB, BEP-20, Binance, card payments, Visa, Mastercard,
 * Apple Pay, Google Pay, wallets...), or if a page loses app mode.
 *
 * It drives a real headless Chrome/Edge over the DevTools protocol (Node
 * built-ins only, including the global WebSocket). It needs a running server and is skipped otherwise:
 *
 *   APP_CRAWL_BASE_URL=http://localhost:3217 npx vitest run tests/app-mode-payment-crawl.test.ts
 *
 * Optional: APP_CRAWL_BROWSER (path to Chrome/Edge), APP_CRAWL_MAX_PAGES
 * (per language and phase, default 600). The server must run with
 * ANDROID_APP_PURCHASE_MODE=play_billing and demo data. The crawl never pays,
 * never submits a form other than the local sign-up, and never signs out.
 */
import { spawn, type ChildProcess } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const BASE = (process.env.APP_CRAWL_BASE_URL ?? "").replace(/\/$/, "");
const MAX_PAGES = Number(process.env.APP_CRAWL_MAX_PAGES ?? "600");
const LOCALES = ["en", "fr", "es", "ar"] as const;
type Loc = (typeof LOCALES)[number];

/** Payment methods other than Google Play, in English, French, Spanish and Arabic. */
export const FORBIDDEN =
  /\bwhop\b|\busdt\b|\busdc\b|tether|crypto|cripto|bitcoin|ethereum|stablecoin|\bbnb\b|bep-?20|binance|blockchain|block ?chain|\bvisa\b|master ?card|american express|\bamex\b|apple ?pay|google ?pay\b|\bg ?pay\b|paypal|stripe|wallet|portefeuille|monedero|billetera|\bcards?\b|\bcartes?\b|tarjetas?|bank transfer|virement|transferencia bancaria|بطاق|محفظ|مشفّ?رة|كريبتو|بلوك ?تشين|البلوكتشين|بيتكوين|فيزا|ماستركارد|آبل باي|أبل باي|جوجل باي|غوغل باي/gi;

/** Not payment wording: an eSIM is a "SIM card"; French "carte" also means map. */
const ALLOWED = [
  /\bSIM cards?\b/gi,
  // The blog compares eSIMs with plastic SIM cards.
  /\b(plastic|prepaid|physical) cards?\b/gi,
  /\bswap(ping)? (a )?cards?\b/gi,
  /\bcartes? SIM\b/gi,
  /\btarjetas? SIM\b/gi,
  /بطاقات? SIM/gi,
  /بطاقة الـ?SIM/gi,
  /\bcartes? (de couverture|du réseau|des pays)\b/gi,
  // Encrypted passwords and connections are security wording, not crypto payments.
  /مشفّ?رة بـ ?scrypt/gi,
  /الاتصالات المشفّ?رة/gi,
  /كلمات المرور مشفّ?رة/gi,
];

function forbiddenHits(text: string): string[] {
  let cleaned = text;
  for (const pattern of ALLOWED) cleaned = cleaned.replace(pattern, " ");
  return [...cleaned.matchAll(FORBIDDEN)].map((m) =>
    `${m[0]} … "${cleaned.slice(Math.max(0, m.index - 40), m.index + m[0].length + 40).replace(/\s+/g, " ").trim()}"`,
  );
}

/* ---------------------------------------------------------------- browser */

function findBrowser(): string | null {
  const candidates = [
    process.env.APP_CRAWL_BROWSER,
    "/usr/bin/google-chrome",
    "/usr/bin/google-chrome-stable",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
  ];
  return candidates.find((c): c is string => Boolean(c) && existsSync(c!)) ?? null;
}

type Pending = { resolve: (v: unknown) => void; reject: (e: Error) => void };
type Message = { id?: number; method?: string; sessionId?: string; params?: unknown; result?: unknown; error?: { message: string } };

/** A headless Chrome/Edge driven over the DevTools protocol (WebSocket, Node built-ins only). */
class Browser {
  private proc!: ChildProcess;
  private ws!: WebSocket;
  private nextId = 1;
  private pending = new Map<number, Pending>();
  private listeners: Array<(msg: Message) => void> = [];
  private profile = mkdtempSync(path.join(tmpdir(), "app-crawl-"));

  async launch(executable: string) {
    this.proc = spawn(
      executable,
      [
        "--headless=new",
        "--remote-debugging-port=0",
        "--no-first-run",
        "--no-default-browser-check",
        "--disable-gpu",
        "--disable-extensions",
        "--disable-sync",
        "--mute-audio",
        ...(process.platform === "linux" ? ["--no-sandbox"] : []),
        `--user-data-dir=${this.profile}`,
        "about:blank",
      ],
      { stdio: "ignore" },
    );
    // Some launchers hand over to the real browser and exit; the port file is the signal.
    const portFile = path.join(this.profile, "DevToolsActivePort");
    for (let i = 0; i < 300 && !existsSync(portFile); i++) await new Promise((r) => setTimeout(r, 100));
    const [port, wsPath] = readFileSync(portFile, "utf8").trim().split("\n");
    this.ws = new WebSocket(`ws://127.0.0.1:${port}${wsPath}`);
    await new Promise<void>((resolve, reject) => {
      this.ws.onopen = () => resolve();
      this.ws.onerror = () => reject(new Error("could not connect to the browser"));
    });
    this.ws.onmessage = (event) => {
      const msg = JSON.parse(String(event.data)) as Message;
      if (msg.id && this.pending.has(msg.id)) {
        const p = this.pending.get(msg.id)!;
        this.pending.delete(msg.id);
        if (msg.error) p.reject(new Error(msg.error.message));
        else p.resolve(msg.result);
      } else for (const l of this.listeners) l(msg);
    };
  }

  send<T = Record<string, unknown>>(method: string, params: object = {}, sessionId?: string): Promise<T> {
    const id = this.nextId++;
    this.ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
    return new Promise<T>((resolve, reject) => {
      this.pending.set(id, { resolve: resolve as (v: unknown) => void, reject });
      setTimeout(() => {
        if (this.pending.delete(id)) reject(new Error(`timeout: ${method}`));
      }, 60_000);
    });
  }

  waitFor(method: string, sessionId: string, timeoutMs: number): Promise<void> {
    return new Promise((resolve) => {
      const done = () => {
        clearTimeout(timer);
        this.listeners = this.listeners.filter((l) => l !== listener);
        resolve();
      };
      const listener = (msg: Message) => {
        if (msg.method === method && msg.sessionId === sessionId) done();
      };
      const timer = setTimeout(done, timeoutMs);
      this.listeners.push(listener);
    });
  }

  async close() {
    try {
      await Promise.race([this.send("Browser.close"), new Promise((r) => setTimeout(r, 5000))]);
    } catch {
      /* already closed */
    }
    try {
      this.ws?.close();
      this.proc?.kill();
    } catch {
      /* already gone */
    }
    await new Promise((r) => setTimeout(r, 500));
    try {
      rmSync(this.profile, { recursive: true, force: true });
    } catch {
      /* Windows may keep the profile locked for a moment */
    }
  }
}

class Tab {
  constructor(
    private browser: Browser,
    readonly sessionId: string,
  ) {}

  static async open(browser: Browser): Promise<Tab> {
    const { targetId } = await browser.send<{ targetId: string }>("Target.createTarget", { url: "about:blank" });
    const { sessionId } = await browser.send<{ sessionId: string }>("Target.attachToTarget", { targetId, flatten: true });
    const tab = new Tab(browser, sessionId);
    await browser.send("Page.enable", {}, sessionId);
    await browser.send("Runtime.enable", {}, sessionId);
    await browser.send("Network.enable", {}, sessionId);
    // The app runs on phones.
    await browser.send(
      "Emulation.setDeviceMetricsOverride",
      { width: 412, height: 915, deviceScaleFactor: 2, mobile: true },
      sessionId,
    );
    return tab;
  }

  async goto(url: string) {
    const loaded = this.browser.waitFor("Page.loadEventFired", this.sessionId, 30_000);
    await this.browser.send("Page.navigate", { url }, this.sessionId);
    await loaded;
    // Client components and the app-mode boot script settle after load.
    await new Promise((r) => setTimeout(r, 900));
  }

  async eval<T>(expression: string): Promise<T> {
    const res = await this.browser.send<{ result: { value: T }; exceptionDetails?: { text: string } }>(
      "Runtime.evaluate",
      { expression, awaitPromise: true, returnByValue: true },
      this.sessionId,
    );
    if (res.exceptionDetails) throw new Error(res.exceptionDetails.text);
    return res.result.value;
  }
}

/** Everything a person can read on the page, plus the links to follow. */
const READ_PAGE = `(async () => {
  // Menus and accordions: what a tap would reveal counts too.
  for (const d of document.querySelectorAll("details")) d.open = true;
  await new Promise((r) => setTimeout(r, 150));
  const visible = (e) => (e.checkVisibility ? e.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) : true);
  const parts = [document.body ? document.body.innerText : ""];
  for (const e of document.querySelectorAll("a, button, input, textarea, select, option, label, summary, [role=button], [aria-label], img[alt]")) {
    if (!visible(e) && e.tagName !== "OPTION") continue;
    for (const attr of ["aria-label", "placeholder", "title", "alt"]) {
      const v = e.getAttribute(attr);
      if (v) parts.push(v);
    }
    if (e.tagName === "INPUT" && /^(submit|button)$/i.test(e.type)) parts.push(e.value);
    if (e.tagName === "OPTION") parts.push(e.textContent || "");
  }
  return {
    path: location.pathname + location.search,
    app: document.documentElement.getAttribute("data-android-app"),
    text: parts.join("\\n"),
    links: [...document.querySelectorAll("a[href]")].map((a) => a.href),
  };
})()`;

type PageRead = { path: string; app: string | null; text: string; links: string[] };
type Finding = { locale: Loc; page: string; problem: string };

const SKIP = /^\/(api|admin|_next|sentry-tunnel|og|fonts)(\/|$)|logout|sign-?out|\/unsubscribe|\.(xml|txt|json|png|jpe?g|svg|webp|ico|pdf|zip)$/i;

function localeOf(pathname: string): Loc {
  const m = pathname.match(/^\/(fr|es|ar)(\/|$)/);
  return (m?.[1] as Loc) ?? "en";
}

async function crawl(
  tab: Tab,
  locale: Loc,
  seeds: string[],
  scope: (pathname: string) => boolean,
  findings: Finding[],
): Promise<string[]> {
  const prefix = locale === "en" ? "" : `/${locale}`;
  const queue = seeds.map((s) => (prefix + s || "/").replace(/\/$/, "") || "/");
  const seen = new Set<string>(queue);
  const visited: string[] = [];
  while (queue.length && visited.length < MAX_PAGES) {
    const target = queue.shift()!;
    await tab.goto(BASE + target);
    const page = await tab.eval<PageRead>(READ_PAGE);
    visited.push(page.path);
    if (page.app !== "1") findings.push({ locale, page: page.path, problem: "app mode lost (no data-android-app)" });
    for (const hit of forbiddenHits(page.text)) findings.push({ locale, page: page.path, problem: hit });
    for (const href of page.links) {
      let url: URL;
      try {
        url = new URL(href);
      } catch {
        continue;
      }
      if (url.origin !== new URL(BASE).origin) continue;
      const p = url.pathname.replace(/\/$/, "") || "/";
      const key = p + (p.startsWith(`${prefix}/search`) || p === "/search" ? url.search : "");
      if (SKIP.test(p) || localeOf(p) !== locale || !scope(p) || seen.has(key)) continue;
      seen.add(key);
      queue.push(key);
    }
  }
  return visited;
}

const SEEDS = [
  "",
  "/plans",
  "/destinations",
  "/regions",
  "/cart",
  "/checkout",
  "/compatibility",
  "/about",
  "/contact",
  "/guides",
  "/blog",
  "/search?q=france",
  "/login",
  "/login/forgot",
  "/register",
  "/privacy/request",
  "/verify-email",
  "/legal/terms",
  "/legal/refunds",
  "/legal/payments",
  "/legal/esim-service",
  "/legal/privacy",
  "/legal/cookies",
  "/legal/notice",
  "/legal/accessibility",
  "/legal/faq",
];

const ACCOUNT_SEEDS = ["", "/portal", "/portal/orders", "/portal/esims", "/portal/profile", "/portal/support", "/orders", "/delete-account", "/privacy/request"];
const ACCOUNT_SCOPE = /^(\/(fr|es|ar))?\/(portal|orders|delete-account|privacy|verify-email)(\/|$)|^(\/(fr|es|ar))?$/;

const browserPath = findBrowser();

describe.skipIf(!BASE || !browserPath)("Android app: no payment method other than Google Play, on any page", () => {
  let browser: Browser;
  const findings: Finding[] = [];
  const visited: Record<string, number> = {};

  beforeAll(async () => {
    browser = new Browser();
    await browser.launch(browserPath!);
  });
  afterAll(async () => {
    await browser?.close();
  });

  /** Account phase: open the app straight on the language's own URL (the saved-language start is checked above). */
  async function startAppTabAt(locale: Loc): Promise<Tab> {
    const tab = await Tab.open(browser);
    await tab.goto(`${BASE}${locale === "en" ? "/" : `/${locale}`}?source=android-app`);
    const start = await tab.eval<PageRead>(READ_PAGE);
    expect(start.app, `${locale}: the app start must switch on app mode`).toBe("1");
    return tab;
  }

  async function startAppTab(locale: Loc): Promise<Tab> {
    const tab = await Tab.open(browser);
    // The saved language is a cookie the app shares with Chrome.
    if (locale === "en") await browser.send("Network.deleteCookies", { name: "esimprove_locale", url: BASE }, tab.sessionId);
    else {
      await browser.send("Network.deleteCookies", { name: "esimprove_locale", url: BASE }, tab.sessionId);
      await browser.send("Network.setCookie", { name: "esimprove_locale", value: locale, url: BASE, path: "/" }, tab.sessionId);
    }
    // A fresh tab has fresh sessionStorage: the app's launch URL sets app mode.
    await tab.goto(`${BASE}/?source=android-app`);
    const start = await tab.eval<PageRead>(READ_PAGE);
    expect(start.app, `${locale}: the app start must switch on app mode`).toBe("1");
    expect(localeOf(new URL(BASE + start.path).pathname)).toBe(locale);
    return tab;
  }

  it(
    "public pages, in en, fr, es and ar",
    async () => {
      for (const locale of LOCALES) {
        const tab = await startAppTab(locale);
        const pages = await crawl(tab, locale, SEEDS, () => true, findings);
        visited[`${locale} public`] = pages.length;
      }
    },
    60 * 60_000,
  );

  it(
    "account pages after signing up a local test account, in en, fr, es and ar",
    async () => {
      const tab = await startAppTab("en");
      await tab.goto(`${BASE}/register`);
      const password = `Crawl-${randomBytes(12).toString("base64url")}!9`;
      const email = `app-crawl-${randomBytes(6).toString("hex")}@example.test`;
      const values = JSON.stringify({ name: "App Crawl", email, password, confirmPassword: password });
      await tab.eval(`(() => {
        const v = ${values};
        const form = document.querySelector('form input[name="confirmPassword"]').form;
        const set = (el, value) => {
          const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), "value").set;
          setter.call(el, value);
          el.dispatchEvent(new Event("input", { bubbles: true }));
        };
        for (const [name, value] of Object.entries(v)) set(form.querySelector('[name="' + name + '"]'), value);
        for (const name of ["terms", "privacy", "age"]) { const c = form.querySelector('[name="' + name + '"]'); if (!c.checked) c.click(); }
        form.requestSubmit();
        return true;
      })()`);
      await new Promise((r) => setTimeout(r, 6000));
      const after = await tab.eval<PageRead>(READ_PAGE);
      expect(after.path, "sign-up should leave the register page").not.toMatch(/\/register$/);
      for (const locale of LOCALES) {
        const appTab = locale === "en" ? tab : await startAppTabAt(locale);
        const pages = await crawl(appTab, locale, ACCOUNT_SEEDS, (p) => ACCOUNT_SCOPE.test(p), findings);
        visited[`${locale} account`] = pages.length;
      }
    },
    30 * 60_000,
  );

  it("found nothing", () => {
    console.info("pages visited:", visited);
    const report = findings.map((f) => `${f.locale} ${f.page}: ${f.problem}`);
    expect(report).toEqual([]);
  });
});
