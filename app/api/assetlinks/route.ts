import { assetLinksStatements } from "@/lib/android-app";

// Served at /.well-known/assetlinks.json through a rewrite in next.config.ts
// (same pattern as the Apple Pay domain association file).
export const dynamic = "force-dynamic";

export function GET() {
  const statements = assetLinksStatements();
  return new Response(JSON.stringify(statements, null, 2), {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      // Short cache: Google re-fetches after a fingerprint is added.
      "Cache-Control": "public, max-age=300",
      // Operator hint only; the JSON body is what Android verifies.
      "X-Asset-Links-Status": statements.length > 0 ? "configured" : "unconfigured",
    },
  });
}
