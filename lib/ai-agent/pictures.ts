/**
 * Pictures inside the agent's articles. Claude only chooses the kind, the words
 * and the icons; this file draws them, so the text always fits and every
 * picture has the shop's colours. Free, no image service.
 *
 * No app imports (`@/…`): the Netlify worker uses the schema.
 */
import { z } from "zod";

export const pictureSchema = z.object({
  /** steps, compare or checklist. Checked in code, so one odd word does not lose a paid article. */
  kind: z.string(),
  afterHeading: z.string(),
  title: z.string(),
  items: z.array(z.object({ icon: z.string(), title: z.string(), text: z.string() })),
});
export type AgentPicture = z.infer<typeof pictureSchema>;

export const MAX_PICTURES = 2;
const KINDS: Record<string, { min: number; max: number }> = {
  steps: { min: 2, max: 5 },
  compare: { min: 2, max: 3 },
  checklist: { min: 3, max: 6 },
};
const MAX_TITLE = 70;
const MAX_ITEM_TITLE = 45;
const MAX_ITEM_TEXT = 130;

/** Line drawings in a 48 × 48 box. */
const ICONS = {
  phone: '<rect x="14" y="5" width="20" height="38" rx="4"/><path d="M21 37h6"/>',
  sim: '<path d="M12 5h16l8 9v29H12z"/><rect x="18" y="22" width="12" height="13" rx="2"/><path d="M24 22v13M18 28.5h12"/>',
  qr: '<rect x="7" y="7" width="13" height="13"/><rect x="28" y="7" width="13" height="13"/><rect x="7" y="28" width="13" height="13"/><path d="M28 28h5v5M41 28v6M28 41h6M40 40h1"/>',
  wifi: '<path d="M6 19c10-10 26-10 36 0M12 26c7-7 17-7 24 0M18 33c3.5-3.5 8.5-3.5 12 0"/><circle cx="24" cy="39" r="1.5"/>',
  plane: '<path d="M43 6 5 21l14 6 6 15z"/><path d="M43 6 19 27"/>',
  map: '<path d="M6 11l12-5 12 5 12-5v31l-12 5-12-5-12 5z"/><path d="M18 6v31M30 11v31"/>',
  pin: '<path d="M24 43S9 29 9 19a15 15 0 0 1 30 0c0 10-15 24-15 24z"/><circle cx="24" cy="19" r="5"/>',
  chat: '<path d="M6 8h36v25H22l-9 8v-8H6z"/><path d="M14 17h20M14 24h13"/>',
  data: '<path d="M16 40V8M8 16l8-8 8 8M32 8v32M24 32l8 8 8-8"/>',
  calendar: '<rect x="6" y="9" width="36" height="33" rx="4"/><path d="M6 19h36M15 5v8M33 5v8M15 28h4M29 28h4"/>',
  globe: '<circle cx="24" cy="24" r="18"/><path d="M6 24h36M24 6c-11 11-11 25 0 36M24 6c11 11 11 25 0 36"/>',
  battery: '<rect x="5" y="14" width="34" height="20" rx="4"/><path d="M43 21v6M12 21v6M19 21v6"/>',
  train: '<rect x="11" y="5" width="26" height="30" rx="6"/><path d="M11 21h26M17 28h1M30 28h1M17 35l-6 8M31 35l6 8"/>',
  ship: '<path d="M6 28h36l-6 13H12zM13 28V16h22v12M24 16V6"/>',
  hotel: '<path d="M8 42V8h22v34M30 20h10v22M4 42h40M15 16h2M22 16h2M15 25h2M22 25h2M19 42v-8"/>',
  shield: '<path d="M24 5l16 6v12c0 10-7 16-16 20C15 39 8 33 8 23V11z"/><path d="M17 24l5 5 9-10"/>',
  settings: '<path d="M6 13h22M36 13h6M6 24h6M20 24h22M6 35h20M34 35h8"/><circle cx="32" cy="13" r="4"/><circle cx="16" cy="24" r="4"/><circle cx="30" cy="35" r="4"/>',
  shop: '<path d="M7 20v22h34V20M4 20l5-13h30l5 13zM19 42V30h10v12"/>',
  warning: '<path d="M24 6l20 35H4z"/><path d="M24 19v10M24 35v.5"/>',
  check: '<circle cx="24" cy="24" r="18"/><path d="M15 25l6 6 12-13"/>',
} as const;
export const PICTURE_ICONS = Object.keys(ICONS) as (keyof typeof ICONS)[];

const COLOURS = [
  { soft: "#eef4ff", strong: "#2857b8" },
  { soft: "#e7f6ee", strong: "#178a4a" },
  { soft: "#fff4e5", strong: "#a85a00" },
] as const;
const INK = "#11182c";
const WIDTH = 720;

const escapeXml = (value: string) => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const tidy = (value: string) => value.replace(/<[^>]*>/g, " ").replace(/\p{Cc}/gu, " ").replace(/\s+/g, " ").trim();

/** A careful guess of the width: wide letters count more, so a line never leaves its box. */
function textWidth(text: string, size: number, bold: boolean): number {
  let units = 0;
  for (const letter of text) units += /[MWmw@%—]/.test(letter) ? 0.92 : /[A-Z0-9]/.test(letter) ? 0.68 : /[ilj.,:;'’|! ftr()]/.test(letter) ? 0.38 : 0.58;
  return units * size * (bold ? 1.06 : 1);
}

function wrap(text: string, size: number, width: number, bold = false): string[] {
  const lines: string[] = [];
  for (const word of text.split(" ")) {
    const last = lines.at(-1);
    if (last !== undefined && textWidth(`${last} ${word}`, size, bold) <= width) lines[lines.length - 1] = `${last} ${word}`;
    else lines.push(word);
  }
  return lines;
}

/** The words of a usable picture, or null when it cannot be drawn well. */
export function readPicture(picture: AgentPicture): AgentPicture | null {
  const kind = picture.kind.trim().toLowerCase();
  const limit = Object.hasOwn(KINDS, kind) ? KINDS[kind]! : null;
  const title = tidy(picture.title);
  const items = picture.items.map((item) => ({ icon: item.icon.trim().toLowerCase(), title: tidy(item.title), text: tidy(item.text) }));
  if (!limit || items.length < limit.min || items.length > limit.max || !title || title.length > MAX_TITLE) return null;
  if (items.some((item) => !item.title || item.title.length > MAX_ITEM_TITLE || item.text.length > MAX_ITEM_TEXT)) return null;
  // One very long word would leave its box.
  if ([title, ...items.flatMap((item) => [item.title, item.text])].some((text) => text.split(" ").some((word) => word.length > 20))) return null;
  return { kind, afterHeading: tidy(picture.afterHeading), title, items };
}

/** All words in the picture, for people who cannot see it. */
export function pictureAlt(picture: AgentPicture): string {
  const items = picture.items.map((item, index) => `${picture.kind === "steps" ? `${index + 1}. ` : ""}${item.title}${item.text ? `: ${item.text}` : ""}`);
  return `${picture.title}. ${items.map((item) => (/[.!?؟]$/.test(item) ? item : `${item}.`)).join(" ")}`;
}

/** Draws a picture that passed readPicture(). */
export function drawPicture(picture: AgentPicture, rtl = false): { svg: string; width: number; height: number } {
  // Everything is laid out from the left; for Arabic the positions are mirrored.
  const boxX = (x: number, width: number) => (rtl ? WIDTH - x - width : x);
  const at = (x: number) => (rtl ? WIDTH - x : x);
  const direction = rtl ? ' direction="rtl"' : "";
  const lines = (list: string[], x: number, y: number, size: number, step: number, fill: string, bold = false) =>
    list.map((line, index) => `<text x="${at(x)}" y="${y + index * step}" font-size="${size}" font-weight="${bold ? 700 : 400}" fill="${fill}"${direction}>${escapeXml(line)}</text>`).join("");
  const icon = (name: string, cx: number, cy: number, size: number, stroke: string, extra = "") =>
    `<g transform="translate(${at(cx) - size / 2} ${cy - size / 2}) scale(${size / 48})" fill="none" stroke="${stroke}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"${extra}>${Object.hasOwn(ICONS, name) ? ICONS[name as keyof typeof ICONS] : ICONS.globe}</g>`;
  const badge = (label: string, cx: number, cy: number, r: number, fill: string) =>
    `<circle cx="${at(cx)}" cy="${cy}" r="${r}" fill="${fill}"/><text x="${at(cx)}" y="${cy + r * 0.36}" font-size="${r}" font-weight="700" fill="#fff" text-anchor="middle">${label}</text>`;

  const heading = wrap(picture.title, 34, 500, true);
  const top = 56 + heading.length * 42;
  const round = Math.min(60, top / 2 - 10);
  let art = `<rect width="${WIDTH}" height="${top}" fill="#12306e"/><circle cx="${at(636)}" cy="${top / 2}" r="${round}" fill="#2857b8"/>`;
  art += icon(picture.items[0]!.icon, 636, top / 2, round * 1.1, "#fff") + lines(heading, 32, 61, 34, 42, "#fff", true);
  let y = top + 24;

  if (picture.kind === "compare" && picture.items.length === 2) {
    const cards = picture.items.map((item) => ({ item, title: wrap(item.title, 28, 268, true), text: item.text ? wrap(item.text, 25, 268) : [] }));
    const height = Math.max(...cards.map((card) => 148 + card.title.length * 34 + card.text.length * 34)) + 12;
    cards.forEach(({ item, title, text }, index) => {
      const colour = COLOURS[index]!;
      const x = 24 + index * 344;
      art += `<rect x="${boxX(x, 328)}" y="${y}" width="328" height="${height}" rx="22" fill="${colour.soft}"/><circle cx="${at(x + 68)}" cy="${y + 68}" r="40" fill="${colour.strong}"/>`;
      art += icon(item.icon, x + 68, y + 68, 44, "#fff");
      art += lines(title, x + 28, y + 148, 28, 34, INK, true) + lines(text, x + 28, y + 152 + title.length * 34, 25, 34, INK);
    });
    y += height + 24;
  } else {
    const start = y;
    let rows = "";
    let lastCentre = 0;
    picture.items.forEach((item, index) => {
      const colour = picture.kind === "checklist" ? COLOURS[1] : COLOURS[index % COLOURS.length]!;
      const title = wrap(item.title, 28, 440, true);
      const text = item.text ? wrap(item.text, 25, 440) : [];
      const height = Math.max(108, 44 + title.length * 34 + text.length * 33);
      const middle = y + height / 2;
      const first = middle - (title.length * 34 + text.length * 33) / 2 + 26;
      rows += `<rect x="24" y="${y}" width="672" height="${height}" rx="22" fill="${colour.soft}"/>`;
      if (picture.kind === "steps") rows += badge(String(index + 1), 78, middle, 30, colour.strong);
      else if (picture.kind === "checklist") rows += `<circle cx="${at(78)}" cy="${middle}" r="28" fill="${colour.strong}"/><path d="M${at(78) - 12} ${middle + 1}l8 9 16-19" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`;
      else rows += badge("ABC"[index]!, 78, middle, 30, colour.strong);
      rows += icon(item.icon, 636, middle, 56, colour.strong);
      rows += lines(title, 132, first, 28, 34, INK, true) + lines(text, 132, first + title.length * 34 - 1, 25, 33, INK);
      lastCentre = middle;
      y += height + 16;
    });
    if (picture.kind === "steps") art += `<path d="M${at(78)} ${start + 54}V${lastCentre}" stroke="#b9c6e4" stroke-width="6"/>`;
    art += rows;
    y += 8;
  }
  const height = Math.ceil(y);
  return {
    width: WIDTH,
    height,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WIDTH} ${height}" width="${WIDTH}" height="${height}" font-family="Inter, Arial, Helvetica, sans-serif"><rect width="${WIDTH}" height="${height}" fill="#fff"/>${art}</svg>`,
  };
}

const sameWords = (value: string) => value.replace(/<[^>]*>|&[a-z#0-9]+;/gi, " ").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");

/** Puts a figure at the end of the section with that heading (or of the first section that has no picture yet). */
export function placeFigure(html: string, heading: string, figure: string): string {
  const parts = html.split(/(?=<h2\b)/i);
  const sections = parts.map((part, index) => ({ index, heading: /^<h2\b[^>]*>([\s\S]*?)<\/h2>/i.exec(part)?.[1], free: !/<figure\b/i.test(part) }));
  const chosen =
    sections.find((section) => section.free && section.heading !== undefined && sameWords(section.heading) === sameWords(heading)) ??
    sections.find((section) => section.free && section.heading !== undefined);
  if (!chosen) return html + figure;
  parts[chosen.index] += figure;
  return parts.join("");
}
