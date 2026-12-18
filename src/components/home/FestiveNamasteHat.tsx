/**
 * Temporary homepage decoration. Delete this file and its use in
 * NamasteWorld after the festive season.
 */
export default function FestiveNamasteHat() {
  return (
    <span
      className="pointer-events-none absolute bottom-full left-1/2 mb-0.5 block h-[22px] w-[28px] -translate-x-1/2 sm:mb-1 sm:h-7 sm:w-9"
      aria-hidden="true"
    >
      <svg viewBox="0 0 64 48" className="h-full w-full overflow-visible" focusable="false">
        <defs>
          <linearGradient id="festive-hat-red" x1="16" y1="4" x2="40" y2="40" gradientUnits="userSpaceOnUse">
            <stop stopColor="#FF6A6A" />
            <stop offset="0.5" stopColor="#E1061C" />
            <stop offset="1" stopColor="#A30C1C" />
          </linearGradient>
          <linearGradient id="festive-hat-brim" x1="20" y1="30" x2="20" y2="46" gradientUnits="userSpaceOnUse">
            <stop stopColor="#FFFFFF" />
            <stop offset="0.55" stopColor="#F3F3F6" />
            <stop offset="1" stopColor="#BEBEC8" />
          </linearGradient>
          <radialGradient id="festive-hat-pom" cx="0.32" cy="0.3" r="0.75">
            <stop stopColor="#FFFFFF" />
            <stop offset="0.6" stopColor="#F2F2F5" />
            <stop offset="1" stopColor="#A9A9B6" />
          </radialGradient>
        </defs>
        <path
          d="M7 33C9 16 20 5 34 6C44 7 52 2 57 11C60 16 56 21 49 19C45 18 43 13 37 15C29 18 18 25 8 33Z"
          fill="url(#festive-hat-red)"
        />
        <path d="M16 26C22 16 32 11 42 12C39 17 34 18 28 20C22 22 18 24 16 26Z" fill="#FFB4B4" opacity="0.7" />
        <g fill="url(#festive-hat-brim)" stroke="#8F8F9C" strokeWidth="1.15">
          <circle cx="8" cy="34" r="5.4" />
          <circle cx="16" cy="38" r="5.6" />
          <circle cx="24.5" cy="40" r="5.5" />
          <circle cx="33" cy="38" r="5.6" />
          <circle cx="41" cy="34" r="5.4" />
        </g>
        <circle cx="55" cy="13" r="6.4" fill="url(#festive-hat-pom)" stroke="#8F8F9C" strokeWidth="1.15" />
      </svg>
    </span>
  );
}
