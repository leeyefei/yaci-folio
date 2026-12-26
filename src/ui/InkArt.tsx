/**
 * 程序化水墨小图：每个词按自身散列生成一幅独一无二的山川／云水／印章构图。
 * 上万条词条不可能逐张 AI 生图，这里用确定性的 SVG 生成器保证「一词一画」，
 * 体积极小、离线可用，风格与雅思图鉴的纸本水墨一致。
 */

function hash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function rng(seed: number) {
  let s = seed || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    s >>>= 0;
    return s / 4294967296;
  };
}

const INKS = ["#3E3A34", "#4A3F36", "#3A4048", "#443A3A"];

/** 一条起伏的山脊线（0..100 坐标系）。 */
function ridge(rand: () => number, base: number, amp: number, steps = 7): string {
  const pts: [number, number][] = [];
  let y = base - rand() * amp * 0.5;
  for (let i = 0; i <= steps; i++) {
    const x = (100 / steps) * i;
    y += (rand() - 0.55) * amp;
    y = Math.min(base + amp * 0.9, Math.max(base - amp * 1.6, y));
    pts.push([x, y]);
  }
  // 平滑二次曲线
  let d = `M0,100 L0,${pts[0][1].toFixed(1)}`;
  for (let i = 1; i < pts.length; i++) {
    const [x, py] = pts[i];
    const [px, ppy] = pts[i - 1];
    const cx = (px + x) / 2;
    d += ` Q${px.toFixed(1)},${ppy.toFixed(1)} ${cx.toFixed(1)},${((ppy + py) / 2).toFixed(1)}`;
    d += ` Q${x.toFixed(1)},${py.toFixed(1)} ${x.toFixed(1)},${py.toFixed(1)}`;
  }
  d += " L100,100 Z";
  return d;
}

export function InkArt({ word, hue, className = "" }: { word: string; hue: string; className?: string }) {
  const seed = hash(word.toLowerCase());
  const rand = rng(seed);
  const ink = INKS[seed % INKS.length];
  const sky = 26 + rand() * 12;
  const sun = { x: 16 + rand() * 66, y: 18 + rand() * 26, r: 6 + rand() * 6 };
  const waterAt = 62 + rand() * 12;
  const layers = [0.1, 0.17, 0.26].map((op, i) => ({
    d: ridge(rng(seed + i * 7919), sky + 22 + i * 9, 12 + i * 5),
    op,
  }));
  const birds = seed % 3 === 0 ? 2 + (seed % 2) : 0;
  const boat = (seed >> 3) % 3 === 0;
  const pine = (seed >> 5) % 4 === 0;
  const uid = `a${(seed % 99991).toString(36)}`;

  return (
    <svg className={`ink-art ${className}`} viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <radialGradient id={`${uid}-paper`} cx="50%" cy="0%" r="110%">
          <stop offset="0%" stopColor="#f3ecdd" />
          <stop offset="60%" stopColor="#efe7d8" />
          <stop offset="100%" stopColor="#e6dccb" />
        </radialGradient>
        <linearGradient id={`${uid}-mist`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#f7f2e7" stopOpacity="0" />
          <stop offset="50%" stopColor="#f7f2e7" stopOpacity="0.85" />
          <stop offset="100%" stopColor="#f7f2e7" stopOpacity="0" />
        </linearGradient>
        <filter id={`${uid}-soft`} x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="1.1" />
        </filter>
      </defs>

      <rect width="100" height="100" fill={`url(#${uid}-paper)`} />

      {/* 日／月 */}
      <circle cx={sun.x} cy={sun.y} r={sun.r} fill={hue} opacity="0.16" />
      <circle cx={sun.x} cy={sun.y} r={sun.r * 0.55} fill={hue} opacity="0.22" />

      {/* 远山三层 */}
      {layers.map((l, i) => (
        <path key={i} d={l.d} fill={ink} opacity={l.op} filter={i === 0 ? `url(#${uid}-soft)` : undefined} />
      ))}

      {/* 云带 */}
      <rect x="-10" y={sky + 16} width="120" height="16" fill={`url(#${uid}-mist)`} />

      {/* 水波纹 */}
      <rect x="0" y={waterAt} width="100" height={100 - waterAt} fill={ink} opacity="0.05" />
      {Array.from({ length: 5 }).map((_, i) => {
        const y = waterAt + 5 + i * 6.5;
        const w = 18 + ((seed >> (i + 1)) % 26);
        const x = 8 + ((seed >> (i + 4)) % 40);
        return (
          <path
            key={i}
            d={`M${x},${y} q${w / 4},-1.6 ${w / 2},0 t${w / 2},0`}
            fill="none"
            stroke={ink}
            strokeOpacity={0.16 + i * 0.03}
            strokeWidth="0.6"
            strokeLinecap="round"
          />
        );
      })}

      {/* 飞鸟 */}
      {Array.from({ length: birds }).map((_, i) => (
        <path
          key={i}
          d={`M${22 + i * 9 + rand() * 4},${16 + i * 5} q2.4,-1.8 4.8,0 q2.4,-1.8 4.8,0`}
          fill="none"
          stroke={ink}
          strokeOpacity="0.5"
          strokeWidth="0.7"
          strokeLinecap="round"
        />
      ))}

      {/* 舟 or 松 */}
      {boat && (
        <g opacity="0.55" stroke={ink} fill="none" strokeWidth="0.7" strokeLinecap="round">
          <path d={`M${62 + rand() * 12},${waterAt - 2} q6,4 12,0`} />
          <path d={`M${68},${waterAt - 2} v-5`} />
          <path d={`M${68},${waterAt - 7} q4,2 0,4`} />
        </g>
      )}
      {pine && (
        <g opacity="0.5" stroke={ink} fill="none" strokeWidth="0.7" strokeLinecap="round">
          <path d={`M${14 + rand() * 6},${waterAt + 4} v-14`} />
          <path d={`M6,${waterAt - 10} q8,-5 16,0`} />
          <path d={`M8,${waterAt - 4} q7,-4 14,0`} />
        </g>
      )}

      {/* 印章：首字母 */}
      <g opacity="0.75">
        <rect x="80" y="80" width="12" height="12" rx="1.4" fill="none" stroke={hue} strokeWidth="0.8" />
        <text
          x="86"
          y="88.6"
          textAnchor="middle"
          fontSize="7.4"
          fontFamily="var(--serif)"
          fontStyle="italic"
          fill={hue}
        >
          {word.slice(0, 1)}
        </text>
      </g>
    </svg>
  );
}
