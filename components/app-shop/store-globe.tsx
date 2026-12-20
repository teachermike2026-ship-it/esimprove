"use client";

import "./store-globe.css";
import { useEffect, useRef } from "react";

const LAND = [
  "M58 118C74 106 98 110 103 124C107 136 92 146 85 158C79 168 67 164 64 151C61 139 48 131 58 118Z",
  "M72 170C80 164 92 168 92 178C92 190 84 204 78 212C72 206 70 190 72 170Z",
  "M120 103C138 96 163 101 170 114C176 126 160 131 150 127C143 140 150 158 141 168C131 177 122 160 124 146C126 134 112 123 120 103Z",
  "M176 128C192 121 212 130 210 144C208 157 191 160 183 152C177 146 169 137 176 128Z",
  "M150 196C160 190 176 194 178 204C170 210 156 208 150 196Z",
].join("");

function Cloud({ className }: { className: string }) {
  return (
    <svg className={`es-globe-cloud ${className}`} viewBox="0 0 28 20" width="28" height="20">
      <ellipse cx="14" cy="14" rx="13" ry="5" />
      <circle cx="10" cy="10" r="6" />
      <circle cx="19" cy="8.5" r="7" />
    </svg>
  );
}

function Tree({ x, y, r }: { x: number; y: number; r: number }) {
  return (
    <g>
      <rect x={x - 0.7} y={y + 2} width="1.4" height={r + 1} fill="#6b4a2b" />
      <circle cx={x} cy={y} r={r} fill="#34b765" />
      <circle cx={x + 1.8} cy={y + 1} r={r * 0.64} fill="#23934d" />
    </g>
  );
}

/**
 * Android app only: the Store header's picture, drawn in code (no image file).
 * Every moving part is its own small layer that only changes place, so the
 * phone's graphics chip moves it and nothing is drawn again. It rests while it
 * is off the screen, and never moves when the phone asks for less motion.
 */
export function StoreGlobe() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const art = ref.current;
    if (!art || typeof IntersectionObserver !== "function") return;
    const watcher = new IntersectionObserver(([entry]) => art.toggleAttribute("data-rest", !entry!.isIntersecting));
    watcher.observe(art);
    return () => watcher.disconnect();
  }, []);
  return (
    <div ref={ref} className="es-globe" aria-hidden="true">
      <Cloud className="es-globe-cloud-1" />
      <Cloud className="es-globe-cloud-2" />
      <Cloud className="es-globe-cloud-3" />
      <svg className="es-globe-scene" viewBox="0 0 200 190" width="200" height="190">
        <defs>
          <linearGradient id="es-globe-iron">
            <stop offset="0" stopColor="#6d7d9e" />
            <stop offset="1" stopColor="#465472" />
          </linearGradient>
        </defs>
        <path d="M66 78C84 74 96 56 108 30" fill="none" stroke="var(--app-g)" strokeWidth="1.4" strokeDasharray="3 3.5" strokeLinecap="round" opacity=".7" />
        {/* Dome */}
        <path d="M58 98h24v22H58z" fill="#f4eee2" />
        <path d="M70 98h12v22H70z" fill="#ddd3c0" />
        <path d="M61 102v16M65 102v16M69 102v16M73 102v16M77 102v16" stroke="#c4b79f" />
        <path d="M61 93h18v6H61z" fill="#e8dfcc" />
        <path d="M61.5 94a8.5 10 0 0 1 17 0Z" fill="#2f9aa3" />
        <path d="M70 84a8.5 10 0 0 1 8.5 10H70Z" fill="#23757d" />
        <path d="M69 80h2v5h-2z" fill="#d6a43a" />
        {/* Pagoda */}
        <path d="M87 85h12v18H87zM88.5 72h9v10h-9zM90 61h6v8h-6z" fill="#f3e2c4" />
        <path d="M93 85h6v18h-6zM93 72h4.5v10H93z" fill="#dcc6a2" />
        <path d="M79 87Q86 86 89 81H97Q100 86 107 87ZM82 73.5Q88 72.5 90.5 68H95.5Q98 72.5 104 73.5Z" fill="#d64b3c" />
        <path d="M85 62Q90 61 91.5 57H94.5Q96 61 101 62Z" fill="#b83a2d" />
        <path d="M93 57v-7" stroke="#b83a2d" strokeWidth="1.2" />
        {/* Iron tower */}
        <path d="M112 96Q121 72 124.6 52L126.2 30 127.3 13H128.7L129.8 30 131.4 52Q135 72 144 96Z" fill="url(#es-globe-iron)" />
        <path d="M117.5 96Q128 74 138.5 96Z" fill="var(--app-card)" />
        <path d="M116 88h24M118.5 80h19M121 72h14M124 60h8M125 44h6M126.3 34h3.4M116 88l21.5-8M140 88l-21.5-8M118.5 80 135 72M137.5 80 121 72M124.6 52l6.4-8M131.4 52 125 44" fill="none" stroke="#9fb0cf" strokeWidth=".6" />
        <path d="M118 66h20v3.2h-20zM122 48.5h12v2.6h-12zM125.5 27h5v2.2h-5zM127.5 5h1v8h-1z" fill="#3a4763" />
        {/* Clock tower */}
        <path d="M158 52h14v50h-14z" fill="#efbd63" />
        <path d="M165 52h7v50h-7z" fill="#d49a42" />
        <path d="M156.5 46h17v7h-17z" fill="#dfa94e" />
        <circle cx="165" cy="60" r="4.6" fill="#fffaf0" stroke="#8a6a2e" strokeWidth=".8" />
        <path d="M165 57v3l2.2 1.2" fill="none" stroke="#3a2a10" strokeWidth=".8" strokeLinecap="round" />
        <path d="M156.5 46 165 29 173.5 46Z" fill="#46557a" />
        <path d="M165 23v6l8.5 17H165Z" fill="#33405f" />
        <path d="M161 70v6M161 82v6M169 70v6M169 82v6" stroke="#9c7330" strokeWidth="1.4" />
        <Tree x={110} y={92} r={5} />
        <Tree x={149} y={91} r={4.5} />
        <Tree x={186} y={105} r={6} />
        <Tree x={51} y={120} r={4.5} />
      </svg>
      <svg className="es-globe-plane" viewBox="-9 -8 18 16" width="27" height="24">
        <path d="M-7 0 5-1.5Q9 0 5 1.5ZM-1.5-.5-4.5-7H-2L2.5-.5ZM-1.5.5-4.5 7H-2L2.5.5ZM-6-.3-8.2-3.6H-6.6L-4.4-.3Z" fill="var(--app-g)" />
      </svg>
      <div className="es-globe-ball">
        {/* Two copies of the land side by side: after one width the picture is the same again. */}
        <svg className="es-globe-land" viewBox="42 90 352 176" width="352" height="176">
          <defs>
            <linearGradient id="es-globe-green" x2="0" y2="1">
              <stop offset="0" stopColor="#5fd97f" />
              <stop offset="1" stopColor="#22a350" />
            </linearGradient>
          </defs>
          <path d={LAND} fill="url(#es-globe-green)" />
          <path d={LAND} fill="url(#es-globe-green)" transform="translate(176)" />
        </svg>
        <i />
      </div>
    </div>
  );
}
