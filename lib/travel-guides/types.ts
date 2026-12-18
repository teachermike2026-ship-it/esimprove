import type { ArtTheme, ArticleFaq } from "@/lib/editorial/types";

/** Inline text supports `[label](/path)` and `**bold**`, as in lib/editorial. */
export type TravelGuideBlock =
  | string
  /** Short answer right under a question heading (also read by voice assistants). */
  | { direct: string }
  | { h2: string; id: string }
  | { ul: string[] }
  | { ol: string[] }
  | { table: { head: string[]; rows: string[][] } }
  /** The guide's shop button. */
  | { button: true };

export interface TravelGuide {
  slug: string;
  /** Visible H1. */
  title: string;
  /** Complete <title>, brand included. */
  seoTitle: string;
  description: string;
  /** Card text, without prices because cards also show in the Android app. */
  excerpt: string;
  category: string;
  keywords: string[];
  /** ISO date (YYYY-MM-DD). Prices in the text were checked on `updatedAt`. */
  publishedAt: string;
  updatedAt: string;
  art: { theme: ArtTheme; alt: string };
  /** Destination page this guide sells into, if it is about one country. */
  destination: string | null;
  quickAnswer: string;
  cta: { href: string; label: string; closing: string };
  keyFacts: string[][];
  body: TravelGuideBlock[];
  faq: ArticleFaq[];
  howTo: { name: string; totalTime: string; steps: string[] } | null;
  related: string[];
  note: string;
}
