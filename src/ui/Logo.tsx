const SERIF_ZH =
  '"Songti SC", "STSong", "Noto Serif SC", "Source Han Serif SC", serif';

/** 印章字标：赤陶方印 + 细内框 + 宋体「雅」。 */
export function Mark({ size = 28 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      aria-hidden="true"
      className="mark"
    >
      <rect
        x="0.8"
        y="0.8"
        width="30.4"
        height="30.4"
        rx="8.4"
        fill="var(--terra)"
      />
      <rect
        x="3.4"
        y="3.4"
        width="25.2"
        height="25.2"
        rx="6.2"
        fill="none"
        stroke="var(--paper)"
        strokeWidth="1"
        opacity=".62"
      />
      <text
        x="16"
        y="22.4"
        textAnchor="middle"
        fontFamily={SERIF_ZH}
        fontSize="16.4"
        fontWeight="700"
        fill="var(--paper)"
        style={{ letterSpacing: "-0.02em" }}
      >
        雅
      </text>
    </svg>
  );
}

/** 字标里的四角星，呼应词汇星图。 */
function Star() {
  return (
    <svg className="logo-star" viewBox="0 0 10 10" aria-hidden="true">
      <path d="M5 0 6.05 3.95 10 5 6.05 6.05 5 10 3.95 6.05 0 5 3.95 3.95Z" />
    </svg>
  );
}

export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <span className="logo">
      <Mark />
      <span className="logo-text">
        <b>
          雅词
          <Star />
        </b>
        {!compact && <small>Folio</small>}
      </span>
    </span>
  );
}
