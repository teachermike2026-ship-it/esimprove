/**
 * In the Android app, links back to the home page (logo, footer, "Home",
 * breadcrumbs) do a full page load. A client-side navigation would keep the
 * previous page's Permissions-Policy (`payment=()`), and Chrome would then
 * refuse the Google Play prices of "Popular destinations".
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import {
  APP_HOME_PATHS,
  homeFullLoadUrl,
  installAppHomeFullLoad,
  isAppHomePath,
  type HomeLinkClick,
} from "@/components/app-home-full-load";

const HERE = "https://esimprove.com/plans/esim-fr-1-7";
const plain = (href: string | null, extra: Partial<HomeLinkClick> = {}): HomeLinkClick => ({
  href,
  target: null,
  download: false,
  button: 0,
  modified: false,
  defaultPrevented: false,
  ...extra,
});

describe("which paths are the home page", () => {
  it("lists the home page in the four languages", () => {
    expect([...APP_HOME_PATHS]).toEqual(["/", "/fr", "/es", "/ar"]);
  });

  it.each(["/", "/fr", "/es", "/ar", "/fr/", "/ar/"])("%s is home", (p) => {
    expect(isAppHomePath(p)).toBe(true);
  });

  it.each(["/destinations", "/fr/destinations", "/de", "/en", "/plans", "/frx", "/ar/plans/esim-fr-1-7"])(
    "%s is not home",
    (p) => {
      expect(isAppHomePath(p)).toBe(false);
    },
  );
});

describe("homeFullLoadUrl", () => {
  it.each([
    ["/", "https://esimprove.com/"],
    ["/fr", "https://esimprove.com/fr"],
    ["/es", "https://esimprove.com/es"],
    ["/ar", "https://esimprove.com/ar"],
    ["https://esimprove.com/ar", "https://esimprove.com/ar"],
    ["/#hero-search", "https://esimprove.com/#hero-search"],
  ])("in the app, a plain click on %s loads %s in full", (href, expected) => {
    expect(homeFullLoadUrl(plain(href), HERE, true)).toBe(expected);
  });

  it("does nothing on the website", () => {
    expect(homeFullLoadUrl(plain("/"), HERE, false)).toBeNull();
    expect(homeFullLoadUrl(plain("/ar"), HERE, false)).toBeNull();
  });

  it.each(["/destinations", "/fr/destinations/france", "/plans/esim-fr-1-7", "/blog"])(
    "leaves links to other pages (%s) to the normal navigation",
    (href) => {
      expect(homeFullLoadUrl(plain(href), HERE, true)).toBeNull();
    },
  );

  it("leaves other sites, new tabs, downloads, modified and non-left clicks alone", () => {
    expect(homeFullLoadUrl(plain("https://play.google.com/"), HERE, true)).toBeNull();
    expect(homeFullLoadUrl(plain("/", { target: "_blank" }), HERE, true)).toBeNull();
    expect(homeFullLoadUrl(plain("/", { download: true }), HERE, true)).toBeNull();
    expect(homeFullLoadUrl(plain("/", { modified: true }), HERE, true)).toBeNull();
    expect(homeFullLoadUrl(plain("/", { button: 1 }), HERE, true)).toBeNull();
    expect(homeFullLoadUrl(plain("/", { defaultPrevented: true }), HERE, true)).toBeNull();
    expect(homeFullLoadUrl(plain(null), HERE, true)).toBeNull();
    expect(homeFullLoadUrl(plain("/", { target: "_self" }), HERE, true)).toBe("https://esimprove.com/");
  });

  it("lets an in-page anchor on the home page scroll in place", () => {
    expect(homeFullLoadUrl(plain("#hero-search"), "https://esimprove.com/", true)).toBeNull();
    expect(homeFullLoadUrl(plain("/fr#faq"), "https://esimprove.com/fr", true)).toBeNull();
  });
});

describe("installAppHomeFullLoad", () => {
  function setup(inApp: boolean) {
    let listener: ((event: never) => void) | undefined;
    let capture: boolean | undefined;
    const win = {
      location: { href: HERE, assign: vi.fn() },
      addEventListener: vi.fn((_type: string, fn: (event: never) => void, useCapture: boolean) => {
        listener = fn;
        capture = useCapture;
      }),
      removeEventListener: vi.fn(),
    };
    const cleanup = installAppHomeFullLoad(win as never, () => inApp);
    const click = (attrs: Record<string, string>) => {
      const anchor = {
        getAttribute: (name: string) => attrs[name] ?? null,
        hasAttribute: (name: string) => name in attrs,
      };
      const event = {
        target: { closest: (selector: string) => (selector === "a[href]" && "href" in attrs ? anchor : null) },
        button: 0,
        metaKey: false,
        ctrlKey: false,
        shiftKey: false,
        altKey: false,
        defaultPrevented: false,
        preventDefault: vi.fn(),
        stopPropagation: vi.fn(),
      };
      listener!(event as never);
      return event;
    };
    return { win, cleanup, click, capture: () => capture };
  }

  it("listens on the window in the capture phase, before the Next.js <Link> handler", () => {
    const { win, capture } = setup(true);
    expect(win.addEventListener).toHaveBeenCalledWith("click", expect.any(Function), true);
    expect(capture()).toBe(true);
  });

  it("in the app, stops the client-side navigation and loads the home page in full", () => {
    const { win, click } = setup(true);
    const event = click({ href: "/ar" });
    expect(event.preventDefault).toHaveBeenCalled();
    expect(event.stopPropagation).toHaveBeenCalled();
    expect(win.location.assign).toHaveBeenCalledWith("https://esimprove.com/ar");
  });

  it("in the app, leaves links to other pages alone", () => {
    const { win, click } = setup(true);
    const event = click({ href: "/destinations/france" });
    expect(event.preventDefault).not.toHaveBeenCalled();
    expect(event.stopPropagation).not.toHaveBeenCalled();
    expect(win.location.assign).not.toHaveBeenCalled();
  });

  it("on the website, leaves home links to the normal navigation", () => {
    const { win, click } = setup(false);
    const event = click({ href: "/" });
    expect(event.preventDefault).not.toHaveBeenCalled();
    expect(win.location.assign).not.toHaveBeenCalled();
  });

  it("ignores clicks outside links", () => {
    const { win, click } = setup(true);
    const event = click({});
    expect(event.preventDefault).not.toHaveBeenCalled();
    expect(win.location.assign).not.toHaveBeenCalled();
  });

  it("removes its listener on clean-up", () => {
    const { win, cleanup } = setup(true);
    cleanup();
    expect(win.removeEventListener).toHaveBeenCalledWith("click", expect.any(Function), true);
  });
});

describe("wiring", () => {
  it("runs on every storefront page, next to the app detector", () => {
    const chrome = readFileSync(path.join(process.cwd(), "components/site-chrome.tsx"), "utf8");
    expect(chrome).toContain('import { AppHomeFullLoad } from "@/components/app-home-full-load";');
    expect(chrome).toMatch(/<AndroidAppDetector \/>\s*<AppHomeFullLoad \/>/);
  });

  it("checks app mode with the session flag, not a cookie", () => {
    const source = readFileSync(path.join(process.cwd(), "components/app-home-full-load.tsx"), "utf8");
    expect(source).toContain("isAndroidAppSession");
    expect(source).not.toMatch(/document\.cookie/);
  });
});
