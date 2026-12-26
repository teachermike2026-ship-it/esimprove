/**
 * More scenes for article covers, in the same style as article-art.tsx.
 * Plain shapes and function calls only (see there). The main shape stays in the
 * upper part: the social picture puts the title over the lower part.
 */
import type { CoverTheme } from "@/lib/editorial/types";

const NAVY = "#11182c";
const SLATE = "#2b3554";
const GREEN = "#22b45f";
const GREEN_DARK = "#178a4a";
const GREEN_SOFT = "#e7f6ee";
const CREAM = "#eef4ff";
const BLUE = "#9cc0ff";
const WHITE = "#ffffff";
const RED = "#d94f45";
const SAND = "#ffe8c7";
const PEACH = "#ffe1d2";
const CLAY = "#c98a5e";
const CLAY_DARK = "#a86f47";
const SEA = "#3aa6b9";

const sky = (fill: string) => <rect width={320} height={180} fill={fill} />;

function signal(x: number, y: number, color: string) {
  return (
    <g fill="none" stroke={color} strokeWidth={3} strokeLinecap="round">
      <circle cx={x} cy={y} r={4} fill={color} stroke="none" />
      <path d={`M ${x - 10} ${y - 10} A 14 14 0 0 1 ${x + 10} ${y - 10}`} />
      <path d={`M ${x - 18} ${y - 17} A 25 25 0 0 1 ${x + 18} ${y - 17}`} opacity={0.75} />
      <path d={`M ${x - 26} ${y - 24} A 36 36 0 0 1 ${x + 26} ${y - 24}`} opacity={0.5} />
    </g>
  );
}

function phone(x: number, y: number, w: number, h: number) {
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} rx={12} fill={NAVY} />
      <rect x={x + 6} y={y + 8} width={w - 12} height={h - 16} rx={6} fill={WHITE} />
    </g>
  );
}

function qr(x: number, y: number, s: number) {
  const on = ["11101", "10110", "11011", "01101", "10111"];
  return (
    <g>
      {on.flatMap((row, r) =>
        [...row].map((bit, c) => (bit === "1" ? <rect key={`${r}-${c}`} x={x + c * s} y={y + r * s} width={s - 1} height={s - 1} fill={(r + c) % 3 ? NAVY : GREEN_DARK} /> : null)),
      )}
    </g>
  );
}

function building(x: number, y: number, w: number, base: number, fill: string, light: string) {
  const windows = [];
  for (let wy = y + 8; wy < base - 8; wy += 12) for (let wx = x + 5; wx < x + w - 5; wx += 9) if ((wx * 7 + wy * 3) % 5 > 1) windows.push(<rect key={`${wx}-${wy}`} x={wx} y={wy} width={4} height={5} fill={light} />);
  return (
    <g>
      <rect x={x} y={y} width={w} height={base - y} fill={fill} />
      {windows}
    </g>
  );
}

const waves = (color = WHITE) => (
  <path d="M 20 158 H 96 M 150 164 H 262 M 70 171 H 190 M 236 173 H 304" stroke={color} strokeWidth={3} strokeLinecap="round" opacity={0.75} />
);

function palm(x: number, y: number) {
  return (
    <g>
      <path d={`M ${x} ${y} C ${x + 4} ${y - 34}, ${x + 2} ${y - 54}, ${x + 12} ${y - 72}`} stroke={CLAY_DARK} strokeWidth={6} fill="none" />
      <path
        d={`M ${x + 12} ${y - 72} C ${x - 6} ${y - 90}, ${x - 22} ${y - 84}, ${x - 28} ${y - 68} M ${x + 12} ${y - 72} C ${x} ${y - 98}, ${x - 14} ${y - 104}, ${x - 26} ${y - 98} M ${x + 12} ${y - 72} C ${x + 18} ${y - 98}, ${x + 36} ${y - 102}, ${x + 48} ${y - 92} M ${x + 12} ${y - 72} C ${x + 32} ${y - 82}, ${x + 46} ${y - 74}, ${x + 50} ${y - 60}`}
        stroke={GREEN_DARK}
        strokeWidth={7}
        fill="none"
        strokeLinecap="round"
      />
    </g>
  );
}

function plane(x: number, y: number, k: number, fill: string) {
  return (
    <g transform={`translate(${x} ${y}) rotate(-14) scale(${k})`} fill={fill}>
      <path d="M -50 0 C -50 -7, -40 -9, -30 -9 H 32 C 46 -9, 56 -4, 58 1 C 56 6, 46 8, 32 8 H -34 C -44 8, -50 6, -50 0 Z" />
      <path d="M -48 -4 L -60 -28 H -50 L -30 -8 Z" />
      <path d="M 4 4 L -26 38 H -13 L 26 4 Z" />
      <path d="M 10 -8 L -8 -28 H 1 L 24 -8 Z" opacity={0.75} />
    </g>
  );
}

export function coverScene(theme: CoverTheme) {
  switch (theme) {
    case "korea":
      return (
        <g>
          {sky(CREAM)}
          <circle cx={66} cy={52} r={24} fill={RED} />
          <polygon points="150,180 214,92 246,100 320,150 320,180" fill={GREEN} />
          <rect x={229} y={40} width={6} height={58} fill={NAVY} />
          <rect x={220} y={50} width={24} height={11} rx={3} fill={NAVY} />
          <rect x={231} y={22} width={2} height={20} fill={NAVY} />
          <path d="M 28 80 C 56 78, 66 70, 74 58 H 158 C 166 70, 176 78, 204 80 L 192 88 H 40 Z" fill={NAVY} />
          <rect x={64} y={88} width={104} height={12} fill={GREEN_DARK} />
          <path d="M 20 118 C 46 114, 56 108, 64 98 H 168 C 176 108, 186 114, 212 118 L 198 126 H 34 Z" fill={NAVY} />
          <rect x={48} y={126} width={136} height={28} fill={RED} />
          <path d="M 104 154 V 142 A 12 12 0 0 1 128 142 V 154 Z" fill={NAVY} />
          <rect y={154} width={320} height={26} fill={GREEN_DARK} />
          {signal(288, 52, NAVY)}
        </g>
      );
    case "hongkong":
      return (
        <g>
          {sky(NAVY)}
          <circle cx={48} cy={42} r={16} fill={BLUE} />
          {building(20, 82, 30, 146, SLATE, BLUE)}
          {building(56, 56, 28, 146, "#3b4566", BLUE)}
          <polygon points="104,16 120,36 120,146 88,146 88,36" fill={GREEN_DARK} />
          <path d="M 88 60 L 120 36 M 88 90 L 120 62 M 88 120 L 120 92 M 88 146 L 120 120" stroke={WHITE} strokeWidth={2} opacity={0.6} />
          {building(126, 70, 32, 146, SLATE, BLUE)}
          {building(258, 64, 30, 146, SLATE, BLUE)}
          {building(292, 90, 28, 146, "#3b4566", BLUE)}
          <rect y={146} width={320} height={34} fill="#1f5f74" />
          <path d="M 172 128 H 250 L 238 148 H 184 Z" fill={CLAY} />
          <path d="M 208 126 V 44 C 236 58, 246 90, 242 122 Z" fill={RED} />
          <path d="M 202 126 V 62 C 184 76, 176 98, 178 120 Z" fill={RED} opacity={0.8} />
          <path d="M 208 70 L 234 78 M 208 96 L 242 102 M 202 88 L 183 92" stroke={NAVY} strokeWidth={2} />
          {waves()}
          {signal(288, 48, GREEN)}
        </g>
      );
    case "payment":
      return (
        <g>
          {sky(GREEN_SOFT)}
          {phone(58, 16, 88, 150)}
          {qr(79, 40, 10)}
          <rect x={76} y={102} width={52} height={9} rx={4} fill={GREEN} />
          <rect x={84} y={118} width={36} height={7} rx={3} fill={BLUE} />
          <rect x={166} y={60} width={118} height={72} rx={10} fill={NAVY} />
          <rect x={166} y={76} width={118} height={13} fill={SLATE} />
          <rect x={178} y={102} width={26} height={18} rx={4} fill={SAND} />
          <rect x={212} y={108} width={44} height={6} rx={3} fill={BLUE} />
          <circle cx={272} cy={58} r={20} fill={GREEN} />
          <path d="M 263 58 L 270 65 L 282 51" stroke={WHITE} strokeWidth={5} fill="none" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      );
    case "northamerica":
      return (
        <g>
          {sky(CREAM)}
          <polygon points="0,150 34,58 58,92 74,70 112,150" fill={NAVY} />
          <polygon points="24,86 34,58 50,80 40,84 33,92" fill={WHITE} />
          <polygon points="86,150 100,104 114,150" fill={GREEN_DARK} />
          <polygon points="12,150 24,112 36,150" fill={GREEN_DARK} />
          {building(124, 76, 24, 150, SLATE, BLUE)}
          <polygon points="162,28 166,48 176,48 176,150 148,150 148,48 158,48" fill={GREEN} />
          {building(180, 90, 24, 150, NAVY, BLUE)}
          <polygon points="214,150 230,122 238,122 238,108 246,108 246,94 274,94 274,108 282,108 282,122 290,122 306,150" fill={CLAY} />
          <rect x={254} y={104} width={12} height={46} fill={CLAY_DARK} />
          <rect y={150} width={320} height={30} fill={GREEN_DARK} />
          <path d="M 56 34 C 86 8, 128 8, 150 24 M 176 24 C 206 10, 242 26, 258 66" stroke={RED} strokeWidth={4} strokeDasharray="2 8" strokeLinecap="round" fill="none" />
          <circle cx={56} cy={36} r={6} fill={RED} />
          <circle cx={162} cy={24} r={6} fill={RED} />
          <circle cx={260} cy={72} r={6} fill={RED} />
        </g>
      );
    case "roadtrip":
      return (
        <g>
          {sky(PEACH)}
          <circle cx={126} cy={62} r={28} fill={RED} />
          <polygon points="0,132 0,64 52,64 62,84 78,88 88,132" fill={CLAY} />
          <polygon points="222,132 232,82 250,76 256,50 300,50 320,72 320,132" fill={CLAY} />
          <path d="M 0 84 H 62 M 0 104 H 82 M 232 98 H 320 M 250 76 H 320" stroke={CLAY_DARK} strokeWidth={5} />
          <polygon points="100,132 118,104 146,104 156,132" fill={CLAY_DARK} />
          <rect y={130} width={320} height={50} fill="#e0a878" />
          <polygon points="150,130 176,130 270,180 60,180" fill={NAVY} />
          <path d="M 163 134 V 139 M 163 146 V 153 M 164 162 V 176" stroke={WHITE} strokeWidth={4} />
          <path d="M 176 118 L 184 98 H 216 L 228 116 L 244 120 V 138 H 170 V 122 Z" fill={GREEN} />
          <path d="M 184 116 L 189 104 H 199 V 116 Z M 204 116 V 104 H 213 L 221 116 Z" fill={CREAM} />
          <circle cx={186} cy={138} r={8} fill={SLATE} stroke={WHITE} strokeWidth={3} />
          <circle cx={228} cy={138} r={8} fill={SLATE} stroke={WHITE} strokeWidth={3} />
          {signal(206, 82, NAVY)}
        </g>
      );
    case "pocketwifi":
      return (
        <g>
          {sky(BLUE)}
          <rect width={160} height={180} fill={CREAM} />
          {phone(44, 18, 74, 140)}
          <rect x={62} y={48} width={38} height={46} rx={5} fill={GREEN} />
          <path d="M 88 48 L 100 60 V 48 Z" fill={WHITE} />
          <rect x={71} y={64} width={20} height={20} rx={3} fill={WHITE} />
          <rect x={60} y={108} width={42} height={8} rx={4} fill={GREEN_SOFT} />
          <rect x={60} y={122} width={28} height={8} rx={4} fill={GREEN_SOFT} />
          <rect x={196} y={76} width={94} height={62} rx={14} fill={NAVY} />
          <rect x={210} y={90} width={40} height={20} rx={4} fill={GREEN} />
          <circle cx={266} cy={100} r={5} fill={WHITE} />
          <path d="M 212 124 H 244" stroke={SLATE} strokeWidth={5} strokeLinecap="round" />
          {signal(243, 62, NAVY)}
          <circle cx={160} cy={90} r={17} fill={WHITE} stroke={NAVY} strokeWidth={4} />
          <path d="M 153 86 H 167 M 163 82 L 167 86 L 163 90 M 167 95 H 153 M 157 91 L 153 95 L 157 99" stroke={NAVY} strokeWidth={2.5} fill="none" strokeLinecap="round" />
        </g>
      );
    case "unlimited":
      return (
        <g>
          {sky(CREAM)}
          <circle cx={236} cy={58} r={28} fill={PEACH} />
          <polygon points="0,180 0,140 90,116 180,142 260,118 320,138 320,180" fill={GREEN} />
          <path d="M 34 42 C 76 50, 128 50, 170 42 L 172 54 C 128 62, 76 62, 32 54 Z" fill={RED} />
          <rect x={44} y={72} width={116} height={9} fill={RED} />
          <rect x={58} y={54} width={12} height={106} fill={RED} />
          <rect x={134} y={54} width={12} height={106} fill={RED} />
          <rect x={54} y={152} width={20} height={10} fill={NAVY} />
          <rect x={130} y={152} width={20} height={10} fill={NAVY} />
          <rect y={160} width={320} height={20} fill={NAVY} />
          <path d="M 236 80 C 222 58, 192 58, 192 80 C 192 102, 222 102, 236 80 C 250 58, 280 58, 280 80 C 280 102, 250 102, 236 80 Z" stroke={NAVY} strokeWidth={10} fill="none" strokeLinejoin="round" />
          {signal(292, 44, GREEN_DARK)}
        </g>
      );
    case "calendar":
      return (
        <g>
          {sky(SAND)}
          <rect x={66} y={26} width={148} height={126} rx={12} fill={WHITE} />
          <path d="M 66 54 V 38 A 12 12 0 0 1 78 26 H 202 A 12 12 0 0 1 214 38 V 54 Z" fill={GREEN_DARK} />
          <path d="M 96 18 V 36 M 184 18 V 36" stroke={NAVY} strokeWidth={6} strokeLinecap="round" />
          {Array.from({ length: 28 }, (_, i) => (
            <rect key={i} x={78 + (i % 7) * 18} y={64 + Math.floor(i / 7) * 20} width={13} height={13} rx={3} fill={i < 3 ? GREEN : i < 7 ? BLUE : i < 15 ? "#cfe0ff" : CREAM} />
          ))}
          <rect x={224} y={84} width={62} height={72} rx={10} fill={NAVY} />
          <path d="M 242 84 V 70 H 268 V 84" stroke={NAVY} strokeWidth={6} fill="none" />
          <path d="M 240 94 V 146 M 270 94 V 146" stroke={GREEN} strokeWidth={5} />
          <rect y={156} width={320} height={24} fill={SEA} />
          {signal(282, 50, NAVY)}
        </g>
      );
    case "airport":
      return (
        <g>
          {sky(CREAM)}
          <path d="M 30 62 H 74 M 44 74 H 100 M 214 38 H 250" stroke={BLUE} strokeWidth={7} strokeLinecap="round" />
          {plane(150, 62, 1.25, NAVY)}
          <path d="M 258 160 V 92 H 276 V 160 Z" fill={SLATE} />
          <path d="M 246 72 H 288 L 280 94 H 254 Z" fill={GREEN} />
          <rect x={264} y={58} width={6} height={14} fill={NAVY} />
          <path d="M 0 160 V 126 C 50 104, 100 104, 150 126 V 160 Z" fill={GREEN_DARK} />
          <path d="M 18 160 V 130 M 50 160 V 118 M 82 160 V 114 M 114 160 V 119" stroke={GREEN_SOFT} strokeWidth={4} />
          <rect y={156} width={320} height={24} fill={NAVY} />
          <path d="M 14 168 H 52 M 76 168 H 114 M 138 168 H 176 M 200 168 H 238 M 262 168 H 300" stroke={WHITE} strokeWidth={3} />
          <path d="M 184 98 H 212 L 226 112 V 148 H 184 Z" fill={WHITE} stroke={NAVY} strokeWidth={4} strokeLinejoin="round" />
          <rect x={193} y={120} width={24} height={18} rx={3} fill={SAND} stroke={NAVY} strokeWidth={2} />
        </g>
      );
    case "islandhop":
      return (
        <g>
          {sky(GREEN_SOFT)}
          <circle cx={162} cy={46} r={20} fill={RED} />
          <polygon points="58,34 68,56 48,56" fill={NAVY} />
          <polygon points="58,50 84,82 32,82" fill={GREEN_DARK} />
          <polygon points="58,70 102,112 14,112" fill={NAVY} />
          <rect x={30} y={112} width={56} height={26} fill={CLAY} />
          <rect x={50} y={118} width={16} height={20} fill={NAVY} />
          <path d="M 222 140 C 222 84, 236 60, 248 62 C 262 64, 268 100, 270 140 Z" fill={GREEN_DARK} />
          <path d="M 258 140 C 260 100, 274 82, 286 84 C 300 88, 306 114, 308 140 Z" fill={GREEN} />
          <rect y={138} width={320} height={42} fill={SEA} />
          <path d="M 100 100 C 128 70, 190 70, 220 98" stroke={NAVY} strokeWidth={4} strokeDasharray="2 8" strokeLinecap="round" fill="none" />
          <path d="M 116 128 C 130 146, 190 146, 214 118 L 204 148 H 130 Z" fill={CLAY_DARK} />
          <path d="M 136 134 V 112 H 176 V 136" stroke={NAVY} strokeWidth={3} fill={SAND} />
          {waves()}
          {signal(292, 46, NAVY)}
        </g>
      );
    case "phonesettings":
      return (
        <g>
          {sky(NAVY)}
          <circle cx={160} cy={84} r={86} fill={SLATE} />
          {phone(112, 10, 96, 162)}
          {[34, 60, 86].map((y, i) => (
            <g key={y}>
              <rect x={126} y={y} width={i === 1 ? 26 : 34} height={8} rx={4} fill={i === 1 ? NAVY : BLUE} />
              <rect x={170} y={y - 3} width={26} height={14} rx={7} fill={i === 2 ? "#cfd8e8" : GREEN} />
              <circle cx={i === 2 ? 177 : 189} cy={y + 4} r={5} fill={WHITE} />
            </g>
          ))}
          <rect x={126} y={110} width={68} height={40} rx={7} fill={GREEN_SOFT} />
          <rect x={134} y={118} width={18} height={24} rx={3} fill={GREEN_DARK} />
          <path d="M 162 126 H 184 M 162 136 H 178" stroke={GREEN} strokeWidth={4} strokeLinecap="round" />
          <path d="M 44 52 H 78 V 84 H 32 V 64 Z" fill={GREEN} />
          <rect x={44} y={64} width={22} height={13} rx={2} fill={WHITE} />
          <path d="M 84 70 H 102 M 95 63 L 102 70 L 95 77" stroke={BLUE} strokeWidth={4} fill="none" strokeLinecap="round" strokeLinejoin="round" />
          {signal(262, 74, GREEN)}
        </g>
      );
    case "greece":
      return (
        <g>
          {sky(CREAM)}
          <circle cx={206} cy={50} r={22} fill="#ffd9a0" />
          <polygon points="0,150 0,104 40,90 110,86 190,108 236,150" fill={CLAY} />
          <rect x={20} y={88} width={46} height={46} fill={WHITE} />
          <rect x={58} y={62} width={62} height={62} fill={WHITE} />
          <path d="M 64 62 A 25 25 0 0 1 114 62 Z" fill="#2f6fd6" />
          <rect x={116} y={86} width={48} height={42} fill="#f7f9ff" />
          <rect x={150} y={102} width={42} height={34} fill={WHITE} />
          <path d="M 80 124 V 104 A 9 9 0 0 1 98 104 V 124 Z" fill="#2f6fd6" />
          <rect x={32} y={102} width={10} height={14} fill="#2f6fd6" />
          <rect x={130} y={98} width={10} height={14} fill="#2f6fd6" />
          <rect x={166} y={112} width={9} height={12} fill="#2f6fd6" />
          <rect y={142} width={320} height={38} fill="#2b7fc4" />
          <path d="M 248 140 V 92 L 278 134 H 248 M 242 134 V 104 L 226 134 Z" fill={WHITE} stroke={NAVY} strokeWidth={2} />
          <path d="M 222 140 H 286 L 276 152 H 232 Z" fill={NAVY} />
          {waves()}
          {signal(292, 50, NAVY)}
        </g>
      );
    case "beach":
      return (
        <g>
          {sky(CREAM)}
          <circle cx={226} cy={56} r={26} fill="#ffc46b" />
          <rect y={104} width={320} height={76} fill={SEA} />
          <path d="M 170 118 H 236 M 210 130 H 290 M 180 142 H 220" stroke={WHITE} strokeWidth={3} strokeLinecap="round" opacity={0.75} />
          <path d="M 0 180 V 126 C 60 108, 130 122, 176 180 Z" fill="#f3d19c" />
          {palm(46, 134)}
          {palm(112, 146)}
          <path d="M 236 104 L 262 84 L 290 104 Z" fill={GREEN_DARK} />
          {signal(288, 48, NAVY)}
        </g>
      );
    case "city":
      return (
        <g>
          {sky(BLUE)}
          <circle cx={62} cy={44} r={20} fill={WHITE} />
          {building(14, 92, 38, 152, SLATE, CREAM)}
          {building(56, 62, 34, 152, GREEN_DARK, GREEN_SOFT)}
          {building(94, 82, 30, 152, NAVY, BLUE)}
          <polygon points="146,16 150,40 164,40 164,152 128,152 128,40 142,40" fill={NAVY} />
          {building(170, 70, 36, 152, SLATE, CREAM)}
          {building(210, 50, 30, 152, GREEN, WHITE)}
          {building(244, 88, 34, 152, NAVY, BLUE)}
          {building(282, 74, 30, 152, SLATE, CREAM)}
          <rect y={152} width={320} height={28} fill={GREEN_DARK} />
          {signal(284, 48, NAVY)}
        </g>
      );
    case "cruise":
      return (
        <g>
          {sky(PEACH)}
          <circle cx={62} cy={58} r={24} fill={RED} />
          <path d="M 48 112 H 280 L 258 150 H 74 Z" fill={NAVY} />
          <rect x={78} y={92} width={172} height={20} fill={WHITE} />
          <rect x={96} y={72} width={134} height={20} fill={CREAM} />
          <rect x={118} y={54} width={84} height={18} fill={WHITE} />
          <path d="M 136 54 L 140 32 H 158 L 156 54 Z M 172 54 L 176 32 H 194 L 192 54 Z" fill={GREEN} />
          {[86, 104, 122, 140, 158, 176, 194, 212, 230].map((x) => <rect key={x} x={x} y={98} width={9} height={7} rx={2} fill={BLUE} />)}
          {[106, 124, 142, 160, 178, 196, 214].map((x) => <rect key={x} x={x} y={78} width={9} height={7} rx={2} fill={SEA} />)}
          <path d="M 64 126 H 270" stroke={GREEN} strokeWidth={4} />
          <rect y={146} width={320} height={34} fill={SEA} />
          {waves()}
          {signal(274, 58, NAVY)}
        </g>
      );
    case "laptop":
      return (
        <g>
          {sky(GREEN_SOFT)}
          <rect x={80} y={30} width={160} height={102} rx={10} fill={NAVY} />
          <rect x={90} y={40} width={140} height={82} rx={4} fill={WHITE} />
          <rect x={102} y={52} width={58} height={40} rx={4} fill={GREEN} />
          <circle cx={131} cy={66} r={7} fill={WHITE} />
          <path d="M 117 88 C 119 74, 143 74, 145 88 Z" fill={WHITE} />
          <path d="M 172 56 H 218 M 172 68 H 206 M 102 104 H 218" stroke={BLUE} strokeWidth={6} strokeLinecap="round" />
          <path d="M 60 134 H 260 L 268 146 H 52 Z" fill={SLATE} />
          <rect y={146} width={320} height={34} fill={CLAY} />
          <path d="M 266 112 H 294 V 134 A 10 10 0 0 1 284 144 H 276 A 10 10 0 0 1 266 134 Z" fill={RED} />
          <path d="M 294 118 C 306 116, 306 134, 294 132" stroke={RED} strokeWidth={4} fill="none" />
          <path d="M 28 146 V 108 M 28 122 C 12 118, 10 104, 14 96 C 26 98, 30 108, 28 122 M 28 114 C 44 108, 48 96, 44 88 C 32 90, 26 100, 28 114" fill={GREEN_DARK} stroke={GREEN_DARK} strokeWidth={3} />
          {signal(276, 62, GREEN_DARK)}
        </g>
      );
    case "travel":
      return (
        <g>
          {sky(CREAM)}
          <circle cx={118} cy={84} r={60} fill={BLUE} />
          <path d="M 74 52 C 92 34, 122 38, 126 54 C 130 70, 104 70, 102 86 C 100 98, 80 92, 70 78 C 66 70, 68 58, 74 52 Z M 134 92 C 150 78, 172 84, 172 96 C 168 118, 150 134, 138 134 C 128 124, 124 102, 134 92 Z M 142 38 C 156 40, 166 52, 170 62 C 158 66, 142 56, 142 38 Z" fill={GREEN} />
          <path d="M 40 120 C 90 156, 190 128, 214 62" stroke={NAVY} strokeWidth={4} strokeDasharray="2 8" strokeLinecap="round" fill="none" />
          {plane(222, 46, 0.62, NAVY)}
          <rect x={212} y={92} width={66} height={64} rx={10} fill={RED} />
          <path d="M 232 92 V 78 H 258 V 92" stroke={NAVY} strokeWidth={6} fill="none" />
          <path d="M 212 114 H 278 M 212 134 H 278" stroke={WHITE} strokeWidth={4} opacity={0.7} />
          <rect y={156} width={320} height={24} fill={GREEN_DARK} />
          {signal(292, 60, GREEN_DARK)}
        </g>
      );
  }
}
