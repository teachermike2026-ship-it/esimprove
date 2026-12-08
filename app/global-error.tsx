"use client";

/**
 * Last-resort error page when the root layout itself fails. It replaces the
 * whole document, so it cannot use the i18n provider or global CSS. It shows
 * no error details (production messages are generic anyway) and offers a
 * retry and a way home, so the Android app never strands the user.
 */
export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: 24,
          background: "#f6f7f6",
          color: "#11182c",
          fontFamily: '"Segoe UI", system-ui, -apple-system, Roboto, Helvetica, Arial, sans-serif',
        }}
      >
        <title>Something went wrong · Esimprove</title>
        <main
          style={{
            maxWidth: 440,
            width: "100%",
            background: "#fff",
            border: "1px solid #e6e8e5",
            borderRadius: 18,
            padding: "28px 24px",
            textAlign: "center",
          }}
        >
          <h1 style={{ fontSize: "1.35rem", margin: "0 0 8px" }}>Something went wrong</h1>
          <p style={{ color: "#4f5665", margin: "0 0 16px" }}>
            The page could not be shown. Please try again. If you were paying, check your order
            status before paying again.
          </p>
          <div style={{ display: "flex", gap: 12, justifyContent: "center", flexWrap: "wrap" }}>
            <button
              type="button"
              onClick={() => retry()}
              style={{
                minHeight: 48,
                padding: "0 24px",
                borderRadius: 999,
                border: 0,
                background: "#237e38",
                color: "#fff",
                fontWeight: 700,
                fontSize: "1rem",
                cursor: "pointer",
              }}
            >
              Try again
            </button>
            {/* A full page load, not client navigation: the app shell is broken. */}
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a
              href="/"
              style={{
                minHeight: 48,
                display: "inline-flex",
                alignItems: "center",
                padding: "0 24px",
                borderRadius: 999,
                border: "1px solid #d2d7cf",
                color: "#11182c",
                fontWeight: 700,
                textDecoration: "none",
              }}
            >
              Go to home page
            </a>
          </div>
        </main>
      </body>
    </html>
  );
}
