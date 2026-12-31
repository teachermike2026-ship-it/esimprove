import { blogMediaContentType, isBlogMediaKey, readBlogImage } from "@/lib/blog-media";

/** Serves images uploaded from the admin blog editor (see lib/blog-media.ts). */
export async function GET(_request: Request, { params }: { params: Promise<{ key: string }> }): Promise<Response> {
  const { key } = await params;
  if (!isBlogMediaKey(key)) return new Response("Not found", { status: 404 });
  const data = await readBlogImage(key);
  if (!data) return new Response("Not found", { status: 404 });
  return new Response(data, {
    headers: {
      "content-type": blogMediaContentType(key),
      // Each upload gets a new random name, so the file never changes.
      "cache-control": "public, max-age=31536000, immutable",
      "x-content-type-options": "nosniff",
      // A drawn picture opened on its own can never run anything.
      ...(key.endsWith(".svg") ? { "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox" } : {}),
    },
  });
}
