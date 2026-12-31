import { ORGANIZATION_DESCRIPTION } from "@/lib/seo";
import { siteUrl } from "@/lib/config";

/*
 * Machine-readable descriptions (schema.org) for pages that only had the
 * site-wide one. They repeat what the page itself says and carry no prices,
 * so they are the same on the website and in the Android app.
 *
 * Dates come from the history of each page. Change `updated` only when the
 * content of the page really changes.
 */
export const PAGE_DATES = {
  compatibility: { published: "2026-11-23", updated: "2026-12-11" },
  guides: { published: "2026-11-23", updated: "2026-11-27" },
} as const;

const ORGANIZATION = {
  "@type": "Organization",
  "@id": `${siteUrl.replace(/\/+$/, "")}/#organization`,
  name: "ESIMPROVE",
  url: siteUrl,
  description: ORGANIZATION_DESCRIPTION,
};

export interface ListedPage {
  name: string;
  url: string;
}

function itemList(items: ListedPage[]) {
  return {
    "@type": "ItemList",
    numberOfItems: items.length,
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      url: item.url,
    })),
  };
}

export function articleSchema(input: {
  title: string;
  description: string;
  url: string;
  locale: string;
  published: string;
  updated: string;
  /** Guides this page introduces. */
  parts?: ListedPage[];
}) {
  return {
    "@context": "https://schema.org",
    "@type": "Article",
    "@id": `${input.url}#article`,
    headline: input.title,
    description: input.description,
    url: input.url,
    mainEntityOfPage: input.url,
    inLanguage: input.locale,
    image: [`${siteUrl}/og.png`],
    datePublished: `${input.published}T00:00:00Z`,
    dateModified: `${input.updated}T00:00:00Z`,
    author: ORGANIZATION,
    publisher: ORGANIZATION,
    ...(input.parts?.length
      ? { hasPart: input.parts.map((part) => ({ "@type": "Article", headline: part.name, url: part.url })) }
      : {}),
  };
}

export function collectionSchema(input: { title: string; description: string; url: string; locale: string; items: ListedPage[] }) {
  return {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    "@id": `${input.url}#collection`,
    name: input.title,
    description: input.description,
    url: input.url,
    inLanguage: input.locale,
    mainEntity: itemList(input.items),
  };
}

export function faqSchema(url: string, items: Array<{ question: string; answer: string }>) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    "@id": `${url}#faq`,
    url,
    inLanguage: "en",
    mainEntity: items.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: { "@type": "Answer", text: item.answer },
    })),
  };
}
