interface CricketLogoProps {
  className?: string
  size?: number
}

/**
 * Brand emblem featuring a willow cricket bat & stitched red leather cricket ball
 * inside a floodlit stadium turf shield — mirrors public/favicon.svg.
 */
export function CricketLogo({ className = '', size = 38 }: CricketLogoProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      width={size}
      height={size}
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="ci-bg" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#124a2e" />
          <stop offset="1" stopColor="#05130c" />
        </linearGradient>
        <linearGradient id="ci-willow" x1="16" y1="20" x2="40" y2="52" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#f7d794" />
          <stop offset="0.55" stopColor="#e3ad5b" />
          <stop offset="1" stopColor="#c48735" />
        </linearGradient>
        <radialGradient id="ci-ball" cx="35%" cy="32%" r="68%">
          <stop offset="0" stopColor="#ff5a52" />
          <stop offset="0.55" stopColor="#d62828" />
          <stop offset="1" stopColor="#7f1010" />
        </radialGradient>
      </defs>

      <rect x="2" y="2" width="60" height="60" rx="15" fill="url(#ci-bg)" stroke="#f5b935" strokeWidth="2.5" />
      <path d="M12 49 Q32 58 52 49" stroke="#22c55e" strokeWidth="1.8" strokeLinecap="round" opacity="0.6" />

      <g transform="rotate(-38 30 34)">
        <rect x="26.5" y="5" width="6" height="17" rx="3" fill="#0f172a" stroke="#f5b935" strokeWidth="0.9" />
        <line x1="26.7" y1="9" x2="32.3" y2="9" stroke="#f5b935" strokeWidth="1.1" />
        <line x1="26.7" y1="13" x2="32.3" y2="13" stroke="#f5b935" strokeWidth="1.1" />
        <line x1="26.7" y1="17" x2="32.3" y2="17" stroke="#f5b935" strokeWidth="1.1" />
        <path
          d="M25.5 22 L33.5 22 L36.5 26.5 L36.5 52 C36.5 54.5 34.5 56 32 56 L27 56 C24.5 56 22.5 54.5 22.5 52 L22.5 26.5 Z"
          fill="url(#ci-willow)"
          stroke="#6e4314"
          strokeWidth="1.4"
        />
        <line x1="29.5" y1="22.5" x2="29.5" y2="51.5" stroke="#fff3cd" strokeWidth="1.4" opacity="0.75" />
        <rect x="23" y="51.5" width="13" height="2.8" rx="1" fill="#22c55e" opacity="0.88" />
      </g>

      <g>
        <circle cx="44" cy="21" r="12.5" fill="url(#ci-ball)" stroke="#ffffff" strokeWidth="1.6" />
        <path
          d="M35.5 13.5 Q44 21 35.5 28.5"
          fill="none"
          stroke="#ffffff"
          strokeWidth="1.6"
          strokeDasharray="2.4 1.9"
          strokeLinecap="round"
        />
        <path
          d="M52.5 13.5 Q44 21 52.5 28.5"
          fill="none"
          stroke="#ffffff"
          strokeWidth="1.6"
          strokeDasharray="2.4 1.9"
          strokeLinecap="round"
        />
        <ellipse cx="40.5" cy="15.5" rx="3" ry="1.8" transform="rotate(-30 40.5 15.5)" fill="#ffffff" opacity="0.5" />
      </g>
    </svg>
  )
}
