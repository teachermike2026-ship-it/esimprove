import { beforeEach, describe, expect, it, vi } from "vitest";

// requireUser cannot see the URL's query, so the proxy passes the app flag as a
// request header; the login redirect must then keep ?source=android-app.
const state = vi.hoisted(() => ({ header: null as string | null }));

vi.mock("next/headers", () => ({
  headers: async () => new Headers(state.header ? { "x-android-app-source": state.header } : {}),
}));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT:${url}`);
  },
}));
vi.mock("@/lib/auth/session", () => ({
  getCurrentUser: async () => null,
  getCurrentSession: async () => null,
}));
vi.mock("@/lib/i18n/server", () => ({
  getI18n: async () => ({ href: (path: string) => `/fr${path === "/" ? "" : path}` }),
}));

describe("requireUser login redirect", () => {
  beforeEach(() => {
    state.header = null;
  });

  it("keeps the app flag when the app opened the page", async () => {
    state.header = "1";
    const { requireUser } = await import("@/lib/auth/guards");
    await expect(requireUser("/portal")).rejects.toThrow(
      "REDIRECT:/fr/login?next=%2Ffr%2Fportal&source=android-app",
    );
  });

  it("adds nothing in a normal browser", async () => {
    const { requireUser } = await import("@/lib/auth/guards");
    await expect(requireUser("/portal")).rejects.toThrow("REDIRECT:/fr/login?next=%2Ffr%2Fportal");
    await expect(requireUser("/portal")).rejects.not.toThrow("source=android-app");
  });
});
