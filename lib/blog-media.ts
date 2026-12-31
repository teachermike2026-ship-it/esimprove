import { randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

/**
 * Blog image uploads.
 *
 * On Netlify the files go to Netlify Blobs (store "blog-media"): free, kept
 * across deploys, and needs no keys (Netlify provides the access itself).
 * Anywhere else (local development) they go to the `.blog-media/` folder.
 * SVG is only for pictures the site draws itself (lib/ai-agent/pictures.ts); uploads refuse it.
 * Images are served by app/media/blog/[key]/route.ts at /media/blog/<key>.
 */
export const BLOG_MEDIA_MAX_BYTES = 5 * 1024 * 1024;
const STORE = "blog-media";
const KEY = /^[a-f0-9-]{36}\.(jpg|png|webp|gif|avif|svg)$/;

const TYPES: Record<string, { ext: string; magic: (b: Uint8Array) => boolean }> = {
  "image/jpeg": { ext: "jpg", magic: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  "image/png": { ext: "png", magic: (b) => b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 },
  "image/gif": { ext: "gif", magic: (b) => b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46 },
  "image/webp": {
    ext: "webp",
    magic: (b) => String.fromCharCode(...b.slice(0, 4)) === "RIFF" && String.fromCharCode(...b.slice(8, 12)) === "WEBP",
  },
  "image/avif": { ext: "avif", magic: (b) => String.fromCharCode(...b.slice(4, 12)).startsWith("ftypavi") },
};
const EXT_TYPE: Record<string, string> = { jpg: "image/jpeg", png: "image/png", gif: "image/gif", webp: "image/webp", avif: "image/avif", svg: "image/svg+xml" };

export function isBlogMediaKey(key: string): boolean {
  return KEY.test(key);
}

export function blogMediaContentType(key: string): string {
  return EXT_TYPE[key.split(".").pop() ?? ""] ?? "application/octet-stream";
}

/** Checks size and real file type (from its first bytes, not its name). */
export function checkBlogImage(bytes: Uint8Array, declaredType: string): { ok: true; ext: string } | { ok: false; error: string } {
  if (bytes.byteLength === 0) return { ok: false, error: "The file is empty." };
  if (bytes.byteLength > BLOG_MEDIA_MAX_BYTES) return { ok: false, error: "Images can be up to 5 MB." };
  const type = TYPES[declaredType];
  if (!type || !type.magic(bytes)) return { ok: false, error: "Use a JPG, PNG, WebP, GIF or AVIF image." };
  return { ok: true, ext: type.ext };
}

function onNetlify(): boolean {
  // Netlify gives every function this context; @netlify/blobs reads it.
  return Boolean((globalThis as { netlifyBlobsContext?: unknown }).netlifyBlobsContext || process.env.NETLIFY_BLOBS_CONTEXT || process.env.NETLIFY);
}

const localDir = () => path.join(process.cwd(), ".blog-media");

async function netlifyStore() {
  const { getStore } = await import("@netlify/blobs");
  return getStore({ name: STORE, consistency: "strong" });
}

export async function saveBlogImage(bytes: Uint8Array, ext: string): Promise<string> {
  const key = `${randomUUID()}.${ext}`;
  if (onNetlify()) {
    const store = await netlifyStore();
    await store.set(key, new Blob([bytes as BlobPart], { type: EXT_TYPE[ext] }));
  } else {
    await mkdir(localDir(), { recursive: true });
    await writeFile(path.join(localDir(), key), bytes);
  }
  return `/media/blog/${key}`;
}

export async function readBlogImage(key: string): Promise<ArrayBuffer | null> {
  if (!isBlogMediaKey(key)) return null;
  if (onNetlify()) {
    const store = await netlifyStore();
    return (await store.get(key, { type: "arrayBuffer" })) ?? null;
  }
  try {
    const data = await readFile(path.join(localDir(), key));
    return data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer;
  } catch {
    return null;
  }
}
