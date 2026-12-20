import Link from "next/link";
import { Fragment, type ReactNode } from "react";
import type { LegalBlock, LegalDoc, LegalProfileText } from "@/lib/legal-content/types";

/** Renders `[label](href)`, `**bold**` and `{email}` inside legal text. */
export function renderInline(text: string, email: string, href: (path: string) => string): ReactNode[] {
  const out: ReactNode[] = [];
  const pattern = /\[([^\]]+)\]\(([^)\s]+)\)|\*\*([^*]+)\*\*|\{email\}/g;
  let last = 0;
  let key = 0;
  for (const match of text.matchAll(pattern)) {
    const index = match.index ?? 0;
    if (index > last) out.push(text.slice(last, index));
    if (match[1] && match[2]) {
      const target = match[2];
      if (target.startsWith("/")) {
        out.push(
          <Link key={key++} href={href(target)}>
            {match[1]}
          </Link>,
        );
      } else if (target.startsWith("mailto:")) {
        out.push(
          <a key={key++} href={target}>
            {match[1]}
          </a>,
        );
      } else {
        out.push(
          <a key={key++} href={target} target="_blank" rel="noopener noreferrer">
            {match[1]}
          </a>,
        );
      }
    } else if (match[3]) {
      out.push(<strong key={key++}>{match[3]}</strong>);
    } else {
      out.push(
        <a key={key++} href={`mailto:${email}`} dir="ltr">
          {email}
        </a>,
      );
    }
    last = index + match[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

/**
 * App wording by "<section id>:<block>", "<section id>:<block>.<item>" or
 * "<section id>:<block>r<row>" (one string per cell); null hides it in the app.
 */
type AppVariants = Record<string, string | readonly string[] | null>;

/**
 * One paragraph or list item. Without an app variant it renders exactly as
 * before. With one, the website text gets `data-app-legal-web` (hidden inside
 * the app by app/android-app-legal.css) and the app wording follows it with
 * `data-app-legal-app` and `hidden`, so normal browsers never show it.
 */
function Passage({
  as: Tag,
  text,
  variant,
  inline,
}: {
  as: "p" | "li";
  text: string;
  variant: string | null | undefined;
  inline: (text: string) => ReactNode[];
}) {
  if (variant === undefined) return <Tag>{inline(text)}</Tag>;
  return (
    <>
      <Tag data-app-legal-web="">{inline(text)}</Tag>
      {variant === null ? null : (
        <Tag data-app-legal-app="" hidden>
          {inline(variant)}
        </Tag>
      )}
    </>
  );
}

function Block({
  block,
  email,
  href,
  variantKey,
  appVariants,
}: {
  block: LegalBlock;
  email: string;
  href: (path: string) => string;
  variantKey?: string;
  appVariants?: AppVariants;
}) {
  const inline = (text: string) => renderInline(text, email, href);
  const lookup = (key: string) => (variantKey && appVariants && key in appVariants ? appVariants[key] : undefined);
  const variant = (key: string) => {
    const value = lookup(key);
    return typeof value === "string" || value === null ? value : undefined;
  };
  if (typeof block === "string") return <Passage as="p" text={block} variant={variant(`${variantKey}`)} inline={inline} />;
  if ("h3" in block) return <h3>{inline(block.h3)}</h3>;
  if ("ul" in block) {
    return (
      <ul>
        {block.ul.map((item, i) => (
          <Passage key={i} as="li" text={item} variant={variant(`${variantKey}.${i}`)} inline={inline} />
        ))}
      </ul>
    );
  }
  if ("ol" in block) {
    return (
      <ol>
        {block.ol.map((item, i) => (
          <Passage key={i} as="li" text={item} variant={variant(`${variantKey}.${i}`)} inline={inline} />
        ))}
      </ol>
    );
  }
  if ("callout" in block) {
    return (
      <div className="callout">
        <p>{inline(block.callout)}</p>
      </div>
    );
  }
  return (
    <div className="table-scroll">
      <table>
        <caption>{inline(block.table.caption)}</caption>
        <thead>
          <tr>
            {block.table.head.map((cell, i) => (
              <th key={i} scope="col">
                {inline(cell)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {block.table.rows.map((row, r) => {
            const cells = (values: readonly string[]) => values.map((cell, c) => <td key={c}>{inline(cell)}</td>);
            const rowVariant = lookup(`${variantKey}r${r}`);
            if (rowVariant === undefined || typeof rowVariant === "string") return <tr key={r}>{cells(row)}</tr>;
            // Same rule as Passage: website row marked, app row hidden unless the app shows it.
            return (
              <Fragment key={r}>
                <tr data-app-legal-web="">{cells(row)}</tr>
                {rowVariant === null ? null : (
                  <tr data-app-legal-app="" hidden>
                    {cells(rowVariant)}
                  </tr>
                )}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function LegalBody({
  doc,
  email,
  href,
  contentsLabel,
  appVariants,
  moreAppVariants,
}: {
  doc: LegalDoc;
  email: string;
  href: (path: string) => string;
  contentsLabel: string;
  /** Android app wording for payment passages (lib/legal-content/app-variants.ts). */
  appVariants?: AppVariants;
  /** Other app wording, such as how cookie consent works in the app. */
  moreAppVariants?: AppVariants;
}) {
  const variants = moreAppVariants ? { ...appVariants, ...moreAppVariants } : appVariants;
  return (
    <>
      {doc.sections.length > 3 ? (
        <nav className="card legal-toc" aria-label={contentsLabel}>
          <p className="eyebrow">{contentsLabel}</p>
          <ol>
            {doc.sections.map((section) => (
              <li key={section.id}>
                <a href={`#${section.id}`}>{section.heading}</a>
              </li>
            ))}
          </ol>
        </nav>
      ) : null}
      <article className="card form prose legal-body">
        {doc.sections.map((section) => (
          <section key={section.id} id={section.id} aria-labelledby={`${section.id}-title`}>
            <h2 id={`${section.id}-title`}>{section.heading}</h2>
            {section.blocks.map((block, i) => (
              <Block
                key={i}
                block={block}
                email={email}
                href={href}
                variantKey={`${section.id}:${i}`}
                appVariants={variants}
              />
            ))}
          </section>
        ))}
      </article>
    </>
  );
}

export function LegalProfile({
  profile,
  email,
  href,
  appVariants,
}: {
  profile: LegalProfileText;
  email: string;
  href: (path: string) => string;
  /** Android app wording for some rows, by row index (lib/legal-content/app-variants.ts). */
  appVariants?: Record<number, string>;
}) {
  return (
    <section className="card form legal-business" aria-labelledby="business-details-title">
      <h2 id="business-details-title">{profile.heading}</h2>
      <dl className="meta-list">
        {profile.rows.map(([label, value], i) => {
          const appValue = appVariants?.[i];
          return (
            <div key={label}>
              <dt>{label}</dt>
              {appValue === undefined ? (
                <dd>{renderInline(value, email, href)}</dd>
              ) : (
                <>
                  <dd data-app-legal-web="">{renderInline(value, email, href)}</dd>
                  <dd data-app-legal-app="" hidden>
                    {renderInline(appValue, email, href)}
                  </dd>
                </>
              )}
            </div>
          );
        })}
      </dl>
      <p className="small muted">{renderInline(profile.note, email, href)}</p>
    </section>
  );
}
