interface CricketLogoProps {
  size?: number
  className?: string
}

/** Brand emblem: glossy Pink Test Cricket Leather Ball with raised white stitched seam */
export function CricketLogo({ size = 36, className = '' }: CricketLogoProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      width={size}
      height={size}
      className={className}
      aria-label="Chase It pink cricket ball logo"
    >
      <defs>
        <radialGradient id="clPink" cx="35%" cy="30%" r="68%">
          <stop offset="0%" stopColor="#ff8fbe" />
          <stop offset="32%" stopColor="#e84384" />
          <stop offset="72%" stopColor="#b91d5c" />
          <stop offset="100%" stopColor="#6b0d35" />
        </radialGradient>
        <radialGradient id="clShine" cx="32%" cy="24%" r="34%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.72" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
        </radialGradient>
        <clipPath id="clClip">
          <circle cx="32" cy="32" r="28" />
        </clipPath>
      </defs>

      <circle cx="32" cy="32" r="28" fill="url(#clPink)" stroke="#6b0d35" strokeWidth="1.5" />
      <circle cx="32" cy="32" r="28" fill="url(#clShine)" />
      <g clipPath="url(#clClip)">
        <path d="M-2 16 Q32 32 66 48" fill="none" stroke="#851342" strokeWidth="8.5" opacity="0.45" />
        <path d="M-2 12.2 Q32 28.2 66 44.2" fill="none" stroke="#ffffff" strokeWidth="2.1" strokeDasharray="3.2 2.8" strokeLinecap="round" />
        <path d="M-2 19.8 Q32 35.8 66 51.8" fill="none" stroke="#ffffff" strokeWidth="2.1" strokeDasharray="3.2 2.8" strokeLinecap="round" />
        <path d="M-2 14.2 Q32 30.2 66 46.2" fill="none" stroke="#fff6fa" strokeWidth="0.9" strokeDasharray="2.4 3.6" opacity="0.85" />
        <path d="M-2 17.8 Q32 33.8 66 49.8" fill="none" stroke="#fff6fa" strokeWidth="0.9" strokeDasharray="2.4 3.6" opacity="0.85" />
      </g>
      <circle cx="32" cy="32" r="27.2" fill="none" stroke="#ffffff" strokeWidth="0.8" opacity="0.28" />
    </svg>
  )
}
