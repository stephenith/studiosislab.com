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
      <svg viewBox="0 0 72 52" className="h-full w-full" focusable="false">
        <defs>
          <linearGradient id="festive-hat-red" x1="16" y1="2" x2="34" y2="40" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#FF6161" />
            <stop offset="0.48" stopColor="#E1061C" />
            <stop offset="1" stopColor="#B10E22" />
          </linearGradient>
          <linearGradient id="festive-hat-brim" x1="28" y1="30" x2="28" y2="49" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#FFFFFF" />
            <stop offset="0.62" stopColor="#F5F5F7" />
            <stop offset="1" stopColor="#D0D0D8" />
          </linearGradient>
          <radialGradient id="festive-hat-pom" cx="34%" cy="30%" r="72%">
            <stop offset="0" stopColor="#FFFFFF" />
            <stop offset="0.62" stopColor="#F3F3F6" />
            <stop offset="1" stopColor="#C6C6D0" />
          </radialGradient>
        </defs>
        <path
          d="M8 35C10 18 24 4 40 5C52 6 60 2 66 13C69 18 63 23 56 21C50 19 46 24 40 28C30 34 16 36 8 35Z"
          fill="url(#festive-hat-red)"
        />
        <path
          d="M18 24C26 13 38 9 50 12"
          fill="none"
          stroke="#FFB4B4"
          strokeWidth="2.2"
          strokeLinecap="round"
          opacity="0.7"
        />
        <path
          d="M6 39C6 33.4 12.2 31 22 31H36C45.8 31 52 33.4 52 39C52 45.2 45.8 49 36 49H22C12.2 49 6 45.2 6 39Z"
          fill="#C6C6D0"
        />
        <path
          d="M7 37.2C7 32.2 12.8 30 22 30H36C45.2 30 51 32.2 51 37.2C51 42.8 45.2 46.4 36 46.4H22C12.8 46.4 7 42.8 7 37.2Z"
          fill="url(#festive-hat-brim)"
          stroke="#A9A9B6"
          strokeWidth="0.9"
        />
        <circle cx="63.2" cy="15.4" r="7.3" fill="#C6C6D0" />
        <circle cx="62.5" cy="14.6" r="6.6" fill="url(#festive-hat-pom)" stroke="#A9A9B6" strokeWidth="0.8" />
      </svg>
    </span>
  );
}
