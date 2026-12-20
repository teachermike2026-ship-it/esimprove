/**
 * Admin articles in the Android app.
 *
 * The app sells through Google Play and must not show website prices. The
 * built-in guides mark their price sentences and tables with [data-app-price]
 * (components/blog/travel-guide-page.tsx). Articles written in the admin editor
 * are stored HTML, so this adds the same mark when the page is rendered. Only
 * app/android-app.css reads the mark: the website looks exactly the same.
 *
 * The input is already sanitized (lib/sanitize.ts), so its tags are simple.
 */
type HtmlNode = { text: string } | { tag: string; attrs: string; children: HtmlNode[] };

const MARK = ' data-app-price=""';
const VOID_TAGS = new Set(["br", "hr", "img"]);
const INLINE_TAGS = new Set(["a", "strong", "b", "em", "i", "u", "s", "strike", "del", "ins", "code", "span", "small", "sup", "sub", "br", "img"]);
const HEADING = /^h[1-6]$/;
const SENTENCE_END = /[.!?]["')\]]*\s+$/;

/** A website price in text, such as "$3.09", "3.09 $" or "USD 3". */
export function hasPriceText(text: string): boolean {
  return /(?:US)?\$\s?\d|\d\s?\$|\bUSD\s?\d|\d\s?USD\b/.test(text);
}

function parse(html: string): HtmlNode[] | null {
  const root: HtmlNode[] = [];
  const stack: { tag: string; children: HtmlNode[] }[] = [{ tag: "", children: root }];
  for (const [token] of html.matchAll(/<[^>]*>|[^<]+|</g)) {
    const top = stack[stack.length - 1];
    const tag = /^<(\/?)([a-z][a-z0-9]*)((?:\s[^>]*)?)>$/i.exec(token);
    if (!tag) {
      top.children.push({ text: token });
      continue;
    }
    const name = tag[2].toLowerCase();
    if (tag[1]) {
      if (VOID_TAGS.has(name)) continue;
      if (top.tag !== name) return null;
      stack.pop();
      continue;
    }
    const node = { tag: name, attrs: tag[3], children: [] as HtmlNode[] };
    top.children.push(node);
    if (!VOID_TAGS.has(name) && !tag[3].trimEnd().endsWith("/")) stack.push(node);
  }
  return stack.length === 1 ? root : null;
}

function textOf(node: HtmlNode): string {
  return "text" in node ? node.text : node.children.map(textOf).join("");
}

function render(node: HtmlNode, mark = false): string {
  if ("text" in node) return node.text;
  const open = `<${node.tag}${node.attrs}${mark ? MARK : ""}>`;
  return VOID_TAGS.has(node.tag) ? open : `${open}${node.children.map((child) => render(child)).join("")}</${node.tag}>`;
}

const priced = (nodes: HtmlNode[]) => hasPriceText(nodes.map(textOf).join(""));

/** Marks only the sentences with a price, so the rest of the paragraph stays readable in the app. */
function markSentences(nodes: HtmlNode[]): string {
  const sentences: HtmlNode[][] = [[]];
  for (const node of nodes) {
    const parts = "text" in node ? node.text.split(/(?<=[.!?]["')\]]*\s+)(?=[A-Z0-9“"])/).map((text): HtmlNode => ({ text })) : [node];
    for (const part of parts) {
      const current = sentences[sentences.length - 1];
      const before = current.map(textOf).join("");
      // A bold block that ends its own sentence also closes it: "<strong>One.</strong> Two."
      const closed = SENTENCE_END.test(before) || (/[.!?]$/.test(before) && /^\s/.test(textOf(part)));
      if (current.length > 0 && closed) sentences.push([part]);
      else current.push(part);
    }
  }
  return sentences
    .map((sentence) => {
      if (!priced(sentence)) return sentence.map((node) => render(node)).join("");
      const [only] = sentence;
      if (sentence.length === 1 && "tag" in only && only.tag !== "a" && SENTENCE_END.test(`${textOf(only)} `) && /[.!?]\s+[A-Z0-9]/.test(textOf(only))) {
        return `<${only.tag}${only.attrs}>${markSentences(only.children)}</${only.tag}>`;
      }
      return `<span${MARK}>${sentence.map((node) => render(node)).join("")}</span>`;
    })
    .join("");
}

interface Block {
  node: HtmlNode;
  /** Nothing of this block is left in the app. */
  hidden: boolean;
  html: string;
}

function markBlock(node: HtmlNode): Block {
  if ("text" in node) return { node, hidden: false, html: hasPriceText(node.text) ? `<span${MARK}>${node.text}</span>` : node.text };
  if (!priced(node.children)) return { node, hidden: false, html: render(node) };
  const { tag, attrs, children } = node;
  const open = `<${tag}${attrs}>`;
  if (tag === "ul" || tag === "ol") {
    const items = children.map((child) => ({ html: render(child, priced([child])), hidden: priced([child]), blank: !textOf(child).trim() }));
    if (items.every((item) => item.hidden || item.blank)) return { node, hidden: true, html: render(node, true) };
    return { node, hidden: false, html: `${open}${items.map((item) => item.html).join("")}</${tag}>` };
  }
  if (tag === "p" || (INLINE_TAGS.has(tag) && tag !== "a")) {
    const html = markSentences(children);
    const rest = html.startsWith(`<span${MARK}>`) && html.indexOf("</span>") === html.length - 7;
    return rest ? { node, hidden: true, html: render(node, true) } : { node, hidden: false, html: `${open}${html}</${tag}>` };
  }
  const holdsTable = (nodes: HtmlNode[]): boolean => nodes.some((child) => "tag" in child && (child.tag === "table" || holdsTable(child.children)));
  if ((tag === "div" && !holdsTable(children)) || tag === "blockquote") {
    return { node, hidden: false, html: `${open}${markBlocks(children)}</${tag}>` };
  }
  if (tag === "div" && !/\bblog-table-scroll\b/.test(attrs)) return { node, hidden: false, html: `${open}${markBlocks(children)}</${tag}>` };
  // Tables, headings, figures and links go as a whole.
  return { node, hidden: true, html: render(node, true) };
}

function markBlocks(nodes: HtmlNode[]): string {
  const blocks = nodes.map(markBlock);
  const blank = (block: Block) => "text" in block.node && !block.node.text.trim();
  const hide = (block: Block) => {
    block.hidden = true;
    block.html = render(block.node, true);
  };
  for (let i = blocks.length - 1; i >= 0; i -= 1) {
    const block = blocks[i];
    if (blank(block) || block.hidden || !("tag" in block.node)) continue;
    const after = blocks.slice(i + 1).filter((next) => !blank(next));
    // "Here is an example:" goes with the price list it introduces.
    if (block.node.tag === "p" && after[0]?.hidden && /:\s*$/.test(textOf(block.node))) hide(block);
    if (HEADING.test(block.node.tag)) {
      // A heading with nothing left under it goes too.
      const level = block.node.tag;
      const end = after.findIndex((next) => "tag" in next.node && HEADING.test(next.node.tag) && next.node.tag <= level);
      const section = end === -1 ? after : after.slice(0, end);
      if (section.length > 0 && section.every((next) => next.hidden)) hide(block);
    }
  }
  return blocks.map((block) => block.html).join("");
}

/** Adds [data-app-price] to every website price in an admin article's HTML. */
export function markAppPrices(html: string): string {
  if (!hasPriceText(html.replace(/<[^>]*>/g, ""))) return html;
  const nodes = parse(html);
  // Markup that does not add up: hide the text in the app rather than risk showing a price there.
  return nodes ? markBlocks(nodes) : `<div${MARK}>${html}</div>`;
}
