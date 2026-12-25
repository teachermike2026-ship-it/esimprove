/**
 * Website home page background: line drawings of famous places on both sides of
 * the headline. Drawn in code, so there is no picture to download.
 */
const range = (count: number) => Array.from({ length: count }, (_, index) => index);

function Balloon({ x, y, scale = 1 }: { x: number; y: number; scale?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <path d="M0-34c-21 0-34 15-34 33 0 20 18 32 25 45H9c7-13 25-25 25-45C34-19 21-34 0-34z" />
      <path d="M0-34c-10 6-15 18-15 33 0 18 6 32 10 45M0-34c10 6 15 18 15 33 0 18-6 32-10 45M0-34v78M-33-7c18 7 48 7 66 0" />
      <path d="M-8 44l2 13M8 44l-2 13M-7 57H7v10H-7z" />
    </g>
  );
}

function Cloud({ x, y, scale = 1 }: { x: number; y: number; scale?: number }) {
  return (
    <path
      className="es-art-cloud"
      transform={`translate(${x} ${y}) scale(${scale})`}
      d="M10 40a14 14 0 0 1 2-28A22 22 0 0 1 53 7a17 17 0 0 1 28 9 12 12 0 0 1 5 24z"
    />
  );
}

/** Domed palace with towers, feet on y = 0. */
function Palace({ x, y, scale = 1 }: { x: number; y: number; scale?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <path d="M-74 0V-10H74V0M-46-10V-56H46V-10M-16-10V-62H16V-10" />
      <path d="M-9-10V-36Q-9-46 0-52 9-46 9-36V-10" />
      <path d="M-18-62V-70H18V-62M-18-70C-30-88-14-104 0-116 14-104 30-88 18-70M0-116V-128M-3-122H3" />
      {[-33, 33].map((cx) => (
        <g key={cx}>
          <path d={`M${cx - 9}-56V-62H${cx + 9}V-56M${cx - 9}-62C${cx - 14}-72 ${cx - 5}-79 ${cx}-84 ${cx + 5}-79 ${cx + 14}-72 ${cx + 9}-62M${cx}-84V-90`} />
          <path d={`M${cx - 6}-34V-46Q${cx}-54 ${cx + 6}-46V-34zM${cx - 6}-12V-24Q${cx}-32 ${cx + 6}-24V-12z`} />
        </g>
      ))}
      {[-66, 66].map((cx) => (
        <path
          key={cx}
          d={`M${cx - 4}-10L${cx - 3}-92H${cx + 3}L${cx + 4}-10M${cx - 6}-92H${cx + 6}M${cx - 5}-62H${cx + 5}M${cx - 5}-36H${cx + 5}M${cx - 4}-92V-99Q${cx}-109 ${cx + 4}-99V-92M${cx}-105V-112`}
        />
      ))}
    </g>
  );
}

function LeftArt() {
  return (
    <svg className="es-art es-art-left" viewBox="0 0 470 400" focusable="false">
      <Cloud x={8} y={82} scale={1.45} />
      <Cloud x={272} y={26} scale={0.78} />
      <Cloud x={70} y={236} scale={1.5} />
      <Balloon x={184} y={62} scale={0.82} />

      {/* Plane with its dashed trail and loop. */}
      <path className="es-art-trail" d="M0 214C44 218 92 204 104 178 114 154 84 140 76 160 68 184 118 202 152 212M190 236C206 206 226 186 258 170" />
      <path
        className="es-art-solid"
        transform="translate(276 160) rotate(62)"
        d="M0-17C2.5-17 3.5-13 3.5-9V-4L17 5V9L3.5 5V12L8 15.5V18L0 16-8 18V15.5L-3.5 12V5L-17 9V5L-3.5-4V-9C-3.5-13-2.5-17 0-17z"
      />

      {/* Colosseum */}
      <path d="M24 400V312C40 296 74 290 104 294V318C122 320 132 326 138 334V400M24 312C46 322 76 324 104 318M24 340C56 350 102 350 138 342M24 370C56 379 102 379 138 371M104 294V318" />
      {range(6).map((i) => (
        <path key={i} d={`M${31 + i * 18} ${397}V${388}a5.5 6 0 0 1 11 0v9M${31 + i * 18} 368v-9a5.5 6 0 0 1 11 0v9`} />
      ))}
      {range(4).map((i) => (
        <path key={i} d={`M${31 + i * 18} 338v-7a5.5 6 0 0 1 11 0v7`} />
      ))}

      {/* Eiffel Tower */}
      <path d="M182 178V160M178 184H186L188 200H176zM174 200H190V206H174zM177 206C176 250 168 292 160 322M187 206C188 250 196 292 204 322" />
      <path d="M156 322H208V330H156zM158 330C152 356 142 380 130 400H152C156 378 168 364 182 364 196 364 208 378 212 400H234C222 380 212 356 206 330" />
      <path d="M177 214L188 228 175 242 190 256 172 270 193 284 168 298 198 312 164 322M187 214L176 228 189 242 174 256 192 270 171 284 196 298 166 312 200 322" />
      <path d="M160 332L176 350 188 332M204 332L188 350 176 332M156 346L160 366 146 372 150 392M208 346L204 366 218 372 214 392M169 288H195" />

      <Palace x={316} y={400} scale={1.02} />
      <path d="M0 400H470M394 400V384H410V374H424V386H440V378H452V400M240 400V388H250" />
      <path d="M402 366a10 10 0 0 1 8-14 14 14 0 0 1 26 2 9 9 0 0 1 6 12z" />
    </svg>
  );
}

function RightArt() {
  return (
    <svg className="es-art es-art-right" viewBox="0 0 560 480" focusable="false">
      {/* Globe */}
      <g className="es-art-globe">
        <circle cx="270" cy="120" r="168" />
        <path d="M270-48C190 0 190 240 270 288M270-48C350 0 350 240 270 288M102 120H438M124 36C210 66 330 66 416 36M124 204C210 174 330 174 416 204" />
        <path
          className="es-art-land"
          d="M126 40l34-26 40-8 22 14-8 20-20 10 6 16-22 8-8 20-18 4-12-20-16-10zM178 112l26-6 30 16 12 22-14 26-10 34-18 22-10-34-14-30-8-30zM290-6l38-10 44 14 34 30 16 34-18 14-26-6-14 16-22-8-10-20-26 0-16-20 10-14-14-12zM286 74l34-6 28 14 18 26-10 20-12 32-16 24-14-28-6-30-22-8-10-22zM382 168l24-12 14 16-16 24-20-6z"
        />
      </g>
      <path className="es-art-trail" d="M20 138C120 70 260 70 330 150M330 150l-14-4M330 150l-1-14M300 20C420 0 520 80 510 250M96 20C190-16 330-10 420 40" />
      {[
        [138, 190, 7],
        [196, 252, 5],
        [452, 262, 9],
        [92, 226, 5],
        [500, 60, 5],
      ].map(([x, y, r]) => (
        <path
          key={`${x}-${y}`}
          className="es-art-spark"
          d={`M${x} ${y - r * 2}Q${x} ${y} ${x + r * 2} ${y} ${x} ${y} ${x} ${y + r * 2} ${x} ${y} ${x - r * 2} ${y} ${x} ${y} ${x} ${y - r * 2}z`}
        />
      ))}
      <Cloud x={430} y={160} scale={1.5} />
      <Cloud x={120} y={296} scale={0.9} />
      <Balloon x={378} y={98} scale={1.12} />

      {/* Pyramids */}
      <path d="M6 480L54 424 102 480M54 424L66 480M70 442L92 414 150 480M92 414L108 480M30 452H46M40 466H60M84 436H98" />

      <Palace x={198} y={480} scale={1.12} />

      {/* Statue of Liberty */}
      <path d="M312 480V456H388V480M320 456V428H380V456M326 428V416H374V428M334 456V438H346V456M354 456V438H366V456" />
      <path d="M332 416C330 380 332 344 338 318 330 308 332 296 340 290L334 262 326 232 336 230 346 260 350 284M350 284C362 286 372 294 374 310 378 344 374 380 370 416" />
      <path d="M342 416C340 380 344 346 352 316M352 416C352 384 356 354 366 326M362 416C364 392 366 372 370 350M340 290C346 300 358 304 372 302" />
      <path d="M344 284C340 272 344 260 354 260 364 260 368 272 362 284M342 264C350 256 360 256 366 264M344 260L338 248M349 257L346 243M354 256V241M360 257L364 243M365 260L372 249M350 270H352M358 270H360M352 277H358" />
      <path d="M372 304L388 312 384 342 370 338M376 312L386 316" />
      <path d="M322 232H340L336 224H326zM331 224C322 214 328 208 331 198 336 208 341 214 331 224z" />

      {/* Torii gate */}
      <path d="M410 340C450 350 500 350 542 340L538 354C500 362 452 362 414 354zM420 356V366H532V356M414 384H538V396H414zM470 366V384H482V366" />
      <path d="M432 366L426 480H440L444 366M508 366L512 480H526L520 366M422 480V470H444V480M508 480V470H530V480M432 396V384M520 396V384" />
      <path d="M0 480H560" />
    </svg>
  );
}

export function TravelArt() {
  return (
    <div className="es-travel-art" aria-hidden="true" dir="ltr">
      <LeftArt />
      <RightArt />
    </div>
  );
}
