// Builds the Play phone screenshots v2 (1080x1920 PNG, 9:16) in en, es, fr and ar.
//
// Usage: node build-screenshots-v2.mjs <repo-root> [node_modules root that has sharp]
//
// Everything except the logo and the app screenshots is drawn here as vector shapes
// (sky, clouds, plane, globe, skyline, phone frame). No photos, no third-party logos.
// The logo is the repo's own public/brand/esimprove-mark.svg.
//
// Real app screenshots go in source/<locale>/<NN>.png (for example source/en/01.png).
// When one is missing, the frame shows a grey "screenshot goes here" placeholder so the
// draft is never mistaken for a real screen.
import { createRequire } from "node:module";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import path from "node:path";

const repo = process.argv[2];
const require = createRequire(path.join(process.argv[3] || repo, "package.json"));
const sharp = require("sharp");

const here = path.join(repo, "docs/android/PLAY_LISTING/graphics/screenshots-v2");
const mark = readFileSync(path.join(repo, "public/brand/esimprove-mark.svg"));

const W = 1080;
const H = 1920;
const MARGIN = 84;
const FONT = "Segoe UI, Arial, sans-serif";
const INK = "#0f1b3d";
const SUB = "#3d4a66";
const BLUE = "#1a64f0";

// Headline: lines of segments; a segment marked hl is drawn in the brand blue.
// The text is our own copy: no prices, no destination counts, nothing the app cannot do.
const SLIDES = [
  { id: "01", slug: "home", icon: "logo", deco: "plane", screen: "Home" },
  { id: "02", slug: "destinations", icon: "globe", deco: "globe", screen: "Destinations" },
  { id: "03", slug: "compare-plans", icon: "compare", deco: "clouds", screen: "Plan details" },
  { id: "04", slug: "google-play", icon: "card", deco: "plane", screen: "Google Play checkout" },
  { id: "05", slug: "install", icon: "qr", deco: "clouds", screen: "eSIM & install guide" },
  { id: "06", slug: "compatibility", icon: "phone", deco: "globe", screen: "Compatibility checker" },
];

const COPY = {
  en: [
    { h: [["Stay Online"], ["Instantly"], ["with ", ["eSIM"]]], s: "Travel eSIMs, QR codes and install guides in one place" },
    { h: [[["Popular"]], ["Destinations"]], s: "Find a data plan for your next trip" },
    { h: [["Compare"], [["Plans"]]], s: "See data, validity and coverage before you choose" },
    { h: [["Pay with"], [["Google Play"]]], s: "Check out with your Google Play account, inside the app" },
    { h: [["Your ", ["eSIM"], ","], ["Ready to Install"]], s: "QR code and a step-by-step install guide" },
    { h: [["Check Device"], [["Compatibility"]]], s: "Make sure your phone supports eSIM before you buy" },
  ],
  es: [
    { h: [["Conéctate"], ["al instante"], ["con ", ["eSIM"]]], s: "eSIM de viaje, códigos QR y guías de instalación en un solo lugar" },
    { h: [[["Destinos"]], ["populares"]], s: "Encuentra un plan de datos para tu próximo viaje" },
    { h: [["Compara"], [["planes"]]], s: "Consulta datos, validez y cobertura antes de elegir" },
    { h: [["Paga con"], [["Google Play"]]], s: "Paga con tu cuenta de Google Play, dentro de la app" },
    { h: [["Tu ", ["eSIM"], ","], ["lista para instalar"]], s: "Código QR y guía de instalación paso a paso" },
    { h: [["Comprueba la"], [["compatibilidad"]]], s: "Asegúrate de que tu teléfono admite eSIM antes de comprar" },
  ],
  fr: [
    { h: [["Restez connecté"], ["instantanément"], ["avec l’", ["eSIM"]]], s: "eSIM de voyage, QR codes et guides d’installation au même endroit" },
    { h: [[["Destinations"]], ["populaires"]], s: "Trouvez un forfait data pour votre prochain voyage" },
    { h: [["Comparez"], ["les ", ["forfaits"]]], s: "Données, validité et couverture avant de choisir" },
    { h: [["Payez avec"], [["Google Play"]]], s: "Payez avec votre compte Google Play, dans l’app" },
    { h: [["Votre ", ["eSIM"], ","], ["prête à installer"]], s: "QR code et guide d’installation pas à pas" },
    { h: [["Vérifiez la"], [["compatibilité"]]], s: "Assurez-vous que votre téléphone prend en charge l’eSIM avant d’acheter" },
  ],
  ar: [
    { h: [["ابقَ متصلاً"], ["فوراً مع ", ["eSIM"]]], s: "شرائح eSIM للسفر ورموز QR وأدلة التثبيت في مكان واحد" },
    { h: [[["وجهات"]], ["شائعة"]], s: "اعثر على خطة بيانات لرحلتك القادمة" },
    { h: [["قارن"], [["الخطط"]]], s: "اطّلع على البيانات والصلاحية والتغطية قبل الاختيار" },
    { h: [["ادفع عبر"], [["Google Play"]]], s: "ادفع بحساب Google Play داخل التطبيق" },
    { h: [["شريحة ", ["eSIM"]], ["جاهزة للتثبيت"]], s: "رمز QR ودليل تثبيت خطوة بخطوة" },
    { h: [["تحقّق من"], [["توافق جهازك"]]], s: "تأكد من أن هاتفك يدعم eSIM قبل الشراء" },
  ],
};

const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

// Ink width of a text run, measured by rendering it and trimming the transparent edges.
async function textWidth(text, size, weight = 700, rtl = false) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="3200" height="${Math.ceil(size * 2)}">
    <text x="${rtl ? 3180 : 20}" y="${size * 1.3}" font-family="${FONT}" font-weight="${weight}" font-size="${size}"${rtl ? ' direction="rtl" unicode-bidi="embed"' : ""} fill="#000">${esc(text)}</text></svg>`;
  const { info } = await sharp(Buffer.from(svg)).trim().toBuffer({ resolveWithObject: true });
  return info.width;
}

const flat = (line) => line.map((seg) => (Array.isArray(seg) ? seg[0] : seg)).join("");

async function fitHeadline(lines, rtl) {
  for (let size = 132; size >= 72; size -= 4) {
    let ok = true;
    for (const l of lines) if ((await textWidth(flat(l), size, 800, rtl)) > W - 2 * MARGIN) ok = false;
    if (ok) return size;
  }
  return 72;
}

async function wrap(text, size, max, rtl) {
  const words = text.split(" ");
  const out = [];
  let cur = "";
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (cur && (await textWidth(next, size, 400, rtl)) > max) {
      out.push(cur);
      cur = w;
    } else cur = next;
  }
  if (cur) out.push(cur);
  return out;
}

// ---------- vector artwork ----------
const cloud = (x, y, s, o = 0.9) => `<g transform="translate(${x} ${y}) scale(${s})" opacity="${o}" filter="url(#soft)">
  <ellipse cx="0" cy="0" rx="120" ry="46" fill="#fff"/><circle cx="-40" cy="-28" r="46" fill="#fff"/>
  <circle cx="30" cy="-40" r="60" fill="#fff"/><circle cx="85" cy="-10" r="40" fill="#fff"/></g>`;

const plane = (x, y, s, rot) => `<g transform="translate(${x} ${y}) rotate(${rot}) scale(${s})">
  <path d="M-520 0 L-10 0" stroke="url(#trail)" stroke-width="10" stroke-linecap="round"/>
  <path d="M-520 22 L-40 22" stroke="url(#trail)" stroke-width="6" stroke-linecap="round" opacity=".6"/>
  <path d="M-520 -22 L-40 -22" stroke="url(#trail)" stroke-width="6" stroke-linecap="round" opacity=".6"/>
  <g filter="url(#drop)">
    <path d="M112 -9 L62 -108 L42 -108 L66 -9 Z M112 9 L62 108 L42 108 L66 9 Z" fill="#e3ebf7" stroke="#b9c9e2" stroke-width="2"/>
    <ellipse cx="80" cy="-52" rx="16" ry="7" fill="#cdd9ec"/><ellipse cx="80" cy="52" rx="16" ry="7" fill="#cdd9ec"/>
    <path d="M24 -8 L6 -46 L-4 -46 L4 -8 Z M24 8 L6 46 L-4 46 L4 8 Z" fill="#e3ebf7" stroke="#b9c9e2" stroke-width="2"/>
    <path d="M6 -11 L176 -11 Q214 -11 222 0 Q214 11 176 11 L6 11 Q-6 11 -6 0 Q-6 -11 6 -11 Z" fill="#fff" stroke="#b9c9e2" stroke-width="2"/>
    <path d="M196 -6 Q210 -5 214 0 Q210 5 196 6 Z" fill="#9fb6d8"/>
    <path d="M30 0 L170 0" stroke="${BLUE}" stroke-width="3" opacity=".55"/>
  </g></g>`;

const globe = (cx, cy, r, o) => {
  let g = `<g opacity="${o}" fill="none" stroke="#fff" stroke-width="5"><circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#globeFill)"/>`;
  for (const k of [0.35, 0.7]) g += `<ellipse cx="${cx}" cy="${cy}" rx="${r * k}" ry="${r}"/>`;
  g += `<line x1="${cx}" y1="${cy - r}" x2="${cx}" y2="${cy + r}"/>`;
  for (const t of [-0.55, 0, 0.55]) {
    const yy = cy + r * t;
    const hw = Math.sqrt(1 - t * t) * r;
    g += `<line x1="${cx - hw}" y1="${yy}" x2="${cx + hw}" y2="${yy}"/>`;
  }
  return `${g}</g>`;
};

// Generic skyline: plain blocks, a lattice-style spire, a dome and a clock tower. No landmarks copied.
const skyline = (x, base, s, flip) => `<g transform="translate(${x} ${base}) scale(${flip ? -s : s} ${s})" fill="#a9c7f0" opacity=".55">
  <rect x="0" y="-180" width="70" height="180"/><rect x="80" y="-260" width="60" height="260"/>
  <path d="M170 0 L200 -230 L208 -330 L216 -230 L246 0 Z"/><rect x="186" y="-120" width="44" height="8" fill="#c4d9f6"/>
  <rect x="260" y="-150" width="110" height="150"/><path d="M270 -150 A45 45 0 0 1 360 -150 Z"/><rect x="312" y="-215" width="6" height="30"/>
  <rect x="390" y="-300" width="62" height="300"/><path d="M386 -300 L421 -360 L456 -300 Z"/><circle cx="421" cy="-262" r="18" fill="#c4d9f6"/>
  <rect x="470" y="-120" width="90" height="120"/></g>`;

const ICONS = {
  globe: `<circle cx="0" cy="0" r="30" fill="none" stroke="${BLUE}" stroke-width="6"/><ellipse cx="0" cy="0" rx="13" ry="30" fill="none" stroke="${BLUE}" stroke-width="5"/><line x1="-30" y1="0" x2="30" y2="0" stroke="${BLUE}" stroke-width="5"/>`,
  compare: `<rect x="-30" y="-26" width="26" height="52" rx="6" fill="none" stroke="${BLUE}" stroke-width="6"/><rect x="6" y="-26" width="26" height="52" rx="6" fill="none" stroke="${BLUE}" stroke-width="6"/><line x1="-22" y1="-8" x2="-12" y2="-8" stroke="${BLUE}" stroke-width="5"/><line x1="14" y1="-8" x2="24" y2="-8" stroke="${BLUE}" stroke-width="5"/>`,
  card: `<rect x="-34" y="-24" width="68" height="48" rx="8" fill="none" stroke="${BLUE}" stroke-width="6"/><line x1="-34" y1="-8" x2="34" y2="-8" stroke="${BLUE}" stroke-width="7"/><line x1="-22" y1="12" x2="-4" y2="12" stroke="${BLUE}" stroke-width="5"/>`,
  qr: `<g fill="${BLUE}"><rect x="-30" y="-30" width="24" height="24" rx="3"/><rect x="6" y="-30" width="24" height="24" rx="3"/><rect x="-30" y="6" width="24" height="24" rx="3"/><rect x="8" y="8" width="9" height="9"/><rect x="21" y="21" width="9" height="9"/><rect x="21" y="8" width="9" height="9" opacity=".5"/></g>`,
  phone: `<rect x="-20" y="-32" width="40" height="64" rx="8" fill="none" stroke="${BLUE}" stroke-width="6"/><path d="M-9 2 L-2 9 L11 -6" fill="none" stroke="${BLUE}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>`,
};

// Phone: plain Android-style slab, even bezels, no notch, no camera, two side keys.
const PH = { x: 150, y: 790, w: 780, bezel: 20, r: 92 };
PH.sx = PH.x + PH.bezel;
PH.sy = PH.y + PH.bezel;
PH.sw = PH.w - 2 * PH.bezel;
PH.sh = H - PH.sy + 120; // runs off the bottom edge, like the reference

function phoneBody(flip) {
  const keyX = flip ? PH.x - 8 : PH.x + PH.w - 2;
  return `<rect x="${PH.x + 18}" y="${PH.y + 40}" width="${PH.w}" height="1400" rx="${PH.r}" fill="#0b2a66" opacity=".28" filter="url(#shadow)"/>
  <rect x="${keyX}" y="${PH.y + 230}" width="10" height="150" rx="4" fill="#2a2f3a"/>
  <rect x="${keyX}" y="${PH.y + 420}" width="10" height="90" rx="4" fill="#2a2f3a"/>
  <rect x="${PH.x}" y="${PH.y}" width="${PH.w}" height="1400" rx="${PH.r}" fill="#1b1e25"/>
  <rect x="${PH.x + 3}" y="${PH.y + 3}" width="${PH.w - 6}" height="1394" rx="${PH.r - 3}" fill="none" stroke="#454b57" stroke-width="3"/>`;
}

function placeholder(label, rtl) {
  const cx = PH.sx + PH.sw / 2;
  return `<rect x="${PH.sx}" y="${PH.sy}" width="${PH.sw}" height="${PH.sh}" rx="${PH.r - PH.bezel}" fill="#eef2f8"/>
  <rect x="${PH.sx + 40}" y="${PH.sy + 40}" width="${PH.sw - 80}" height="${H - PH.sy - 80}" rx="36" fill="none" stroke="#9aa8c0" stroke-width="4" stroke-dasharray="18 14"/>
  <text x="${cx}" y="${PH.sy + 420}" text-anchor="middle" font-family="${FONT}" font-size="40" font-weight="700" fill="#5b6a86">REAL APP SCREENSHOT</text>
  <text x="${cx}" y="${PH.sy + 480}" text-anchor="middle" font-family="${FONT}" font-size="36" fill="#5b6a86"${rtl ? ' direction="ltr"' : ""}>${esc(label)}</text>
  <text x="${cx}" y="${PH.sy + 540}" text-anchor="middle" font-family="${FONT}" font-size="30" fill="#8492ab">goes here after the deploy</text>`;
}

async function slideSvg(slide, copy, locale) {
  const rtl = locale === "ar";
  const right = W - MARGIN;
  const ax = rtl ? right : MARGIN;
  const anchor = rtl ? "end" : "start";
  // With direction="rtl", "start" is the right-hand edge, so RTL text anchors at start.
  const tAnchor = "start";
  const dir = rtl ? ' direction="rtl" unicode-bidi="embed"' : "";

  // Header: logo (slide 1) or a round topic badge.
  let header;
  if (slide.icon === "logo") {
    const word = `<text x="${rtl ? right - 120 : MARGIN + 120}" y="186" text-anchor="${anchor}" font-family="${FONT}" font-weight="700" font-size="64" fill="#11182c" direction="ltr">Esim<tspan fill="#237e38">prove</tspan></text>`;
    header = word;
  } else {
    const bx = rtl ? right - 62 : MARGIN + 62;
    header = `<circle cx="${bx}" cy="160" r="62" fill="#ffffff" opacity=".85"/><circle cx="${bx}" cy="160" r="62" fill="none" stroke="#d6e4fa" stroke-width="3"/><g transform="translate(${bx} 160)">${ICONS[slide.icon]}</g>`;
  }

  const subSize = 44;
  const subLines = await wrap(copy.s, subSize, W - 2 * MARGIN, rtl);
  const TOP = 300;
  const n = copy.h.length;
  let size = await fitHeadline(copy.h, rtl);
  // Also fit vertically: the text block must end above the phone.
  while (size > 64 && TOP + size * 0.8 + (n - 1) * size * 1.08 + size * 0.3 + 64 + 58 * (subLines.length - 1) > PH.y - 50) size -= 4;
  const lh = Math.round(size * 1.08);
  let y = TOP + size * 0.8;
  let head = "";
  let underline = "";
  for (const line of copy.h) {
    const spans = line
      .map((seg) => (Array.isArray(seg) ? `<tspan fill="url(#hl)">${esc(seg[0])}</tspan>` : esc(seg)))
      .join("");
    head += `<text x="${ax}" y="${y}" text-anchor="${tAnchor}" font-family="${FONT}" font-weight="800" font-size="${size}" fill="${INK}"${dir}>${spans}</text>`;
    // Swoosh under the highlighted words (LTR only: bidi measurement is not reliable).
    if (!rtl) {
      let before = "";
      for (const seg of line) {
        if (Array.isArray(seg)) {
          const x0 = MARGIN + (before ? await textWidth(before + "x", size, 800) - (await textWidth("x", size, 800)) : 0);
          const w = await textWidth(seg[0], size, 800);
          underline = `<path d="M${x0 + 4} ${y + size * 0.2} Q${x0 + w / 2} ${y + size * 0.12} ${x0 + w - 4} ${y + size * 0.22}" fill="none" stroke="url(#hl)" stroke-width="${Math.max(7, size / 14)}" stroke-linecap="round"/>`;
          break;
        }
        before += seg;
      }
    }
    y += lh;
  }

  let sub = "";
  let sy = y - lh + size * 0.3 + 64;
  for (const l of subLines) {
    sub += `<text x="${ax}" y="${sy}" text-anchor="${tAnchor}" font-family="${FONT}" font-size="${subSize}" fill="${SUB}"${dir}>${esc(l)}</text>`;
    sy += 58;
  }
  if (sy - 58 > PH.y - 30) throw new Error(`${locale} ${slide.id}: text runs into the phone (ends at ${sy})`);

  // Decorations (mirrored in RTL so the eye still starts at the text).
  let deco = cloud(860, 700, 1.1) + cloud(140, 1180, 0.9, 0.75) + cloud(980, 1350, 0.8, 0.7);
  if (slide.deco === "plane") deco += plane(rtl ? 240 : 840, 300, 0.8, rtl ? 200 : -20);
  if (slide.deco === "globe") deco += globe(rtl ? 110 : 970, 250, 230, 0.55);
  const sky = skyline(-330, H - 250, 1, false) + skyline(W + 330, H - 230, 1, true);

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d4e7ff"/><stop offset=".45" stop-color="#eaf3ff"/><stop offset="1" stop-color="#cfe2ff"/></linearGradient>
    <radialGradient id="glow" cx=".8" cy=".1" r=".7"><stop offset="0" stop-color="#ffffff" stop-opacity=".9"/><stop offset="1" stop-color="#ffffff" stop-opacity="0"/></radialGradient>
    <linearGradient id="hl" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#1a64f0"/><stop offset="1" stop-color="#1fa4e8"/></linearGradient>
    <linearGradient id="trail" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#fff" stop-opacity=".95"/></linearGradient>
    <radialGradient id="globeFill" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#bcd7fb"/><stop offset="1" stop-color="#7fb0f2"/></radialGradient>
    <linearGradient id="wave" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#1a64f0"/><stop offset="1" stop-color="#3b8df5"/></linearGradient>
    <filter id="soft" x="-30%" y="-60%" width="160%" height="220%"><feGaussianBlur stdDeviation="6"/></filter>
    <filter id="shadow" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="28"/></filter>
    <filter id="drop" x="-20%" y="-60%" width="140%" height="220%"><feGaussianBlur in="SourceAlpha" stdDeviation="5"/><feOffset dx="6" dy="10"/><feComponentTransfer><feFuncA type="linear" slope=".25"/></feComponentTransfer><feMerge><feMergeNode/><feMergeNode in="SourceGraphic"/></feMerge></filter>
  </defs>
  <rect width="${W}" height="${H}" fill="url(#bg)"/><rect width="${W}" height="${H}" fill="url(#glow)"/>
  ${deco}
  ${sky}
  <path d="M0 ${H - 300} C 300 ${H - 380}, 700 ${H - 200}, ${W} ${H - 330} L ${W} ${H} L 0 ${H} Z" fill="url(#wave)" opacity=".9"/>
  ${header}
  ${head}${underline}
  ${sub}
  ${phoneBody(rtl)}
  </svg>`;
}

async function buildOne(slide, locale, idx) {
  const copy = COPY[locale][idx];
  const rtl = locale === "ar";
  const svg = await slideSvg(slide, copy, locale);
  const layers = [];

  const src = path.join(here, "source", locale, `${slide.id}.png`);
  const visibleH = H - PH.sy;
  if (existsSync(src)) {
    // Cover the visible screen area: scale so both width and visible height are filled,
    // keep the top of the screenshot, centre it horizontally.
    const m0 = await sharp(src).metadata();
    const scale = Math.max(PH.sw / m0.width, visibleH / m0.height);
    const rw = Math.round(m0.width * scale);
    const rh = Math.round(m0.height * scale);
    const shot = await sharp(src).resize(rw, rh, { kernel: "lanczos3" }).toBuffer();
    const cropped = await sharp(shot).extract({ left: Math.floor((rw - PH.sw) / 2), top: 0, width: PH.sw, height: Math.min(visibleH, rh) }).toBuffer();
    const cm = await sharp(cropped).metadata();
    const mask = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${PH.sw}" height="${cm.height}"><rect width="${PH.sw}" height="${cm.height + 200}" rx="${PH.r - PH.bezel}" fill="#fff"/></svg>`);
    const rounded = await sharp(cropped).ensureAlpha().composite([{ input: mask, blend: "dest-in" }]).png().toBuffer();
    layers.push({ input: rounded, left: PH.sx, top: PH.sy });
  } else {
    const ph = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">${placeholder(`${slide.id} · ${slide.screen}`, rtl)}</svg>`);
    layers.push({ input: ph, left: 0, top: 0 });
  }

  if (slide.icon === "logo") {
    const logo = await sharp(mark, { density: 1200 }).resize(104, 104, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();
    layers.push({ input: logo, left: rtl ? W - MARGIN - 104 : MARGIN, top: 106 });
  }

  const outDir = path.join(here, locale);
  mkdirSync(outDir, { recursive: true });
  const file = path.join(outDir, `${slide.id}-${locale}-${slide.slug}.png`);
  await sharp(Buffer.from(svg)).composite(layers).flatten({ background: "#ffffff" }).removeAlpha().png().toFile(file);
  return file;
}

const locales = (process.env.LOCALES || "en,es,fr,ar").split(",");
const built = [];
for (const locale of locales) {
  for (let i = 0; i < SLIDES.length; i++) built.push(await buildOne(SLIDES[i], locale, i));
}

// Contact sheet: one row per locale, 6 thumbnails per row.
const TW = 270;
const TH = 480;
const GAP = 24;
const LABEL = 60;
const sheetW = GAP + SLIDES.length * (TW + GAP);
const sheetH = locales.length * (TH + LABEL + GAP) + GAP;
const thumbs = [];
for (let r = 0; r < locales.length; r++) {
  for (let c = 0; c < SLIDES.length; c++) {
    const f = built[r * SLIDES.length + c];
    thumbs.push({ input: await sharp(f).resize(TW, TH).png().toBuffer(), left: GAP + c * (TW + GAP), top: GAP + r * (TH + LABEL + GAP) + LABEL });
  }
}
const labels = locales
  .map((l, r) => `<text x="${GAP}" y="${GAP + r * (TH + LABEL + GAP) + 42}" font-family="${FONT}" font-size="34" font-weight="700" fill="#11182c">${l.toUpperCase()}</text>`)
  .join("");
await sharp({ create: { width: sheetW, height: sheetH, channels: 3, background: "#f4f6fa" } })
  .composite([{ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${sheetW}" height="${sheetH}">${labels}</svg>`), left: 0, top: 0 }, ...thumbs])
  .png()
  .toFile(path.join(here, "contact-sheet.png"));

for (const f of built) {
  const m = await sharp(f).metadata();
  console.log(path.relative(here, f), m.width, m.height, m.hasAlpha ? "alpha" : "opaque");
}
console.log("contact-sheet.png");
