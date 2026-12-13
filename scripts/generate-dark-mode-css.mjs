#!/usr/bin/env node
/**
 * Writes app/dark-mode.generated.css: dark-theme overrides for the colours that
 * the site's CSS sets directly (not through the variables in :root).
 *
 *   node scripts/generate-dark-mode-css.mjs
 *
 * Every rule is copied under html[data-theme="dark"], so it only applies in
 * dark mode, and only the colour declarations are kept:
 *   - light, low-colour backgrounds (white, cream, pale grey) become dark surfaces;
 *   - dark text becomes light text, keeping its hue (green links stay green);
 *   - light borders become dark lines; shadows get darker;
 *   - brand accents (green and yellow buttons, blue) and dark sections stay as they are,
 *     and a rule that keeps such a background keeps its text colour too.
 * Hand-made fixes and the dark values of the :root variables live in app/dark-mode.css,
 * which is loaded after this file. Re-run after changing the site's CSS.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import postcss from "postcss";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const SOURCES = [
  "app/globals.css",
  "app/touch.css",
  "app/android-app.css",
  "app/android-app-check.css",
  "app/android-app-legal.css",
  "app/android-app-home.css",
  "app/android-app-simple.css",
  "app/destination-search.css",
  "app/header-controls.css",
];
const DARK = 'html[data-theme="dark"]';

const TEXT_PROPS = new Set(["color", "caret-color", "-webkit-text-fill-color", "text-decoration-color"]);
const SURFACE_PROPS = new Set(["background", "background-color", "background-image"]);
const LINE_PROPS = /^(border(-(top|right|bottom|left|block|inline)(-(start|end))?)?(-color)?|outline(-color)?|column-rule(-color)?)$/;
const SHADOW_PROPS = new Set(["box-shadow", "text-shadow", "filter"]);
const SVG_PROPS = new Set(["fill", "stroke"]);

/** Blue text variables: fine on white, too dark on the dark theme. Fills keep the variables. */
const TEXT_VARS = {
  "--brand-blue": "#7ea6ff",
  "--brand-blue-dark": "#7ea6ff",
  "--brand-blue-ink": "#a9c2ff",
  "--es-cta": "#7ea6ff",
  "--es-cta-dark": "#7ea6ff",
  "--brand-green-ink": "#4cd486",
};
const TEXT_VAR_RE = new RegExp(`var\\((${Object.keys(TEXT_VARS).join("|")})\\)`, "g");

const COLOR_RE = /#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\)|\b(?:white|black)\b/g;

function parse(token) {
  if (token === "white") return { r: 255, g: 255, b: 255, a: 1 };
  if (token === "black") return { r: 0, g: 0, b: 0, a: 1 };
  if (token.startsWith("#")) {
    let h = token.slice(1);
    if (h.length === 3 || h.length === 4) h = [...h].map((c) => c + c).join("");
    if (h.length !== 6 && h.length !== 8) return null;
    return {
      r: parseInt(h.slice(0, 2), 16),
      g: parseInt(h.slice(2, 4), 16),
      b: parseInt(h.slice(4, 6), 16),
      a: h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1,
    };
  }
  const parts = token.replace(/rgba?\(|\)/g, "").split(/[\s,/]+/).filter(Boolean);
  if (parts.length < 3 || parts.some((p, i) => i < 3 && p.includes("%"))) return null;
  const alpha = parts[3] === undefined ? 1 : parts[3].endsWith("%") ? parseFloat(parts[3]) / 100 : parseFloat(parts[3]);
  return { r: +parts[0], g: +parts[1], b: +parts[2], a: alpha };
}

function toHsl({ r, g, b }) {
  const [R, G, B] = [r / 255, g / 255, b / 255];
  const max = Math.max(R, G, B), min = Math.min(R, G, B);
  const l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l };
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === R ? (G - B) / d + (G < B ? 6 : 0) : max === G ? (B - R) / d + 2 : (R - G) / d + 4;
  return { h: h * 60, s, l };
}

function fromHsl(h, s, l, a) {
  const k = (n) => (n + h / 30) % 12;
  const f = (n) => l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  const [r, g, b] = [f(0), f(8), f(4)].map((v) => Math.round(v * 255));
  const hex = (v) => v.toString(16).padStart(2, "0");
  return a >= 1 ? `#${hex(r)}${hex(g)}${hex(b)}` : `rgba(${r}, ${g}, ${b}, ${Math.round(a * 1000) / 1000})`;
}

/** Light, low-colour backgrounds: white, cream, pale grey, pale tints. */
const isLightSurface = ({ s, l }) => l >= 0.86 || (l >= 0.78 && s < 0.45);
/** Brand / accent fills that stay as they are in dark mode. */
const isAccent = ({ s, l }) => s >= 0.45 && l > 0.25 && l < 0.86;

const NAVY_HUE = 222;
function darkSurface(c, hsl) {
  // White (#fff) -> about #141b2b; paler tints keep a little of their hue.
  const l = 0.1 + (1 - hsl.l) * 0.9;
  const hue = hsl.s < 0.08 ? NAVY_HUE : hsl.h;
  const s = hsl.s < 0.08 ? 0.33 : Math.min(hsl.s, 0.4);
  return fromHsl(hue, s, Math.min(l, 0.24), c.a);
}

function lightText(c, hsl) {
  const hue = hsl.s < 0.08 ? NAVY_HUE : hsl.h;
  const s = hsl.s < 0.08 ? 0.12 : Math.min(hsl.s, 0.7);
  const l = Math.max(0.72, 1 - hsl.l * 0.75);
  return fromHsl(hue, s, Math.min(l, 0.93), c.a);
}

function mapColor(token, kind) {
  const c = parse(token);
  if (!c) return token;
  const hsl = toHsl(c);
  if (kind === "surface") {
    if (c.a < 0.5 && hsl.l > 0.9) return token; // glass overlays on dark areas
    return isLightSurface(hsl) ? darkSurface(c, hsl) : token;
  }
  if (kind === "line") {
    if (hsl.l < 0.7 || isAccent(hsl)) return token;
    return fromHsl(hsl.s < 0.08 ? NAVY_HUE : hsl.h, Math.min(hsl.s, 0.3) || 0.22, 0.27, c.a);
  }
  if (kind === "text") {
    if (hsl.l >= 0.6) return token;
    return lightText(c, hsl);
  }
  if (kind === "shadow") {
    if (hsl.l > 0.6) return token;
    return `rgba(0, 0, 0, ${Math.min(0.6, Math.round(c.a * 2.6 * 1000) / 1000)})`;
  }
  return token;
}

function kindOf(prop) {
  if (TEXT_PROPS.has(prop)) return "text";
  if (SURFACE_PROPS.has(prop)) return "surface";
  if (LINE_PROPS.test(prop)) return "line";
  if (SHADOW_PROPS.has(prop)) return "shadow";
  if (SVG_PROPS.has(prop)) return "text";
  return null;
}

/** True when the rule keeps a coloured (accent) background, so its text keeps its colour. */
function keepsAccentBackground(rule) {
  let keeps = false;
  rule.walkDecls((decl) => {
    if (!SURFACE_PROPS.has(decl.prop)) return;
    // A background from a variable (brand yellow, blue...) is unknown here: keep the text as is.
    if (/var\(--(?!paper|surface|es-soft|es-cream|surface-soft|teal-100|es-green-soft|brand-blue-soft)/.test(decl.value)) keeps = true;
    for (const token of decl.value.match(COLOR_RE) ?? []) {
      const c = parse(token);
      if (c && c.a >= 0.5) {
        const hsl = toHsl(c);
        if (isAccent(hsl) || hsl.l <= 0.25) keeps = true;
      }
    }
  });
  return keeps;
}

function darkSelector(selector) {
  const s = selector.trim();
  if (/^:root\b/.test(s)) return s.replace(/^:root/, `:root[data-theme="dark"]`);
  if (/^html\b/.test(s)) return s.replace(/^html/, DARK);
  if (/^\[dir=/.test(s)) return `${DARK}${s}`;
  return `${DARK} ${s}`;
}

const out = postcss.root();
let rules = 0;
let declarations = 0;
for (const file of SOURCES) {
  const css = postcss.parse(readFileSync(join(root, file), "utf8"), { from: file });
  css.walkRules((rule) => {
    if (rule.parent?.type === "atrule" && /keyframes$/i.test(rule.parent.name)) return;
    if (rule.selectors.some((sel) => sel.includes('data-theme="dark"') || sel.includes("data-admin-theme"))) return;
    const keepText = keepsAccentBackground(rule);
    const decls = [];
    rule.each((node) => {
      if (node.type !== "decl" || node.prop.startsWith("--")) return;
      const kind = kindOf(node.prop);
      if (!kind || (kind === "text" && keepText)) return;
      let value = node.value.replace(COLOR_RE, (token) => mapColor(token, kind));
      if (kind === "text" && !SVG_PROPS.has(node.prop)) value = value.replace(TEXT_VAR_RE, (_, name) => TEXT_VARS[name]);
      if (value !== node.value) decls.push(postcss.decl({ prop: node.prop, value, important: node.important }));
    });
    if (decls.length === 0) return;
    const copy = postcss.rule({ selectors: rule.selectors.map(darkSelector) });
    copy.append(decls);
    // Keep the @media / @supports the rule sits in.
    let target = copy;
    for (let parent = rule.parent; parent && parent.type === "atrule"; parent = parent.parent) {
      target = postcss.atRule({ name: parent.name, params: parent.params }).append(target);
    }
    out.append(target);
    rules += 1;
    declarations += decls.length;
  });
}

const header = `/* Generated by scripts/generate-dark-mode-css.mjs from the site's CSS. Do not edit:\n   hand-made dark-mode fixes go in app/dark-mode.css. ${rules} rules, ${declarations} declarations. */\n`;
writeFileSync(join(root, "app/dark-mode.generated.css"), header + out.toString() + "\n");
console.log(`Wrote app/dark-mode.generated.css: ${rules} rules, ${declarations} declarations.`);
