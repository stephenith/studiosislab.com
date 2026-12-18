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
      <img src="/home/festive-namaste-hat.webp" alt="" width={216} height={156} decoding="async" className="h-full w-full object-contain" />
    </span>
  );
}
