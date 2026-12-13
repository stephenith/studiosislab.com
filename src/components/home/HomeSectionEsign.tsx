import { HomeCtaLink } from "@/components/analytics/HomeCtaLink";

const ESIGN_ILLUSTRATION_SRC = "/illustrations/esign-workflow.webp";

const ILLUSTRATION_FRAME =
  "relative h-[min(40vh,460px)] w-full max-w-3xl shrink-0 bg-[#F1EAEA]";

const CTA_CLASS =
  "inline-flex shrink-0 items-center justify-center rounded-xl bg-blue-100 px-5 py-2.5 text-sm font-medium text-blue-700 shadow-sm transition-colors duration-200 hover:bg-blue-200";

export default function HomeSectionEsign() {
  return (
    <div className="flex w-full max-w-3xl flex-col items-center gap-5 px-4 text-center sm:gap-6">
      <div className={ILLUSTRATION_FRAME}>
        <img
          src={ESIGN_ILLUSTRATION_SRC}
          alt="Illustration of a document being signed"
          draggable={false}
          loading="lazy"
          decoding="async"
          className="absolute left-1/2 top-1/2 h-[92%] w-auto max-w-[92%] object-contain"
          style={{ transform: "translate(-50%, -50%) scale(0.9) translateZ(0)" }}
        />
      </div>
      <HomeCtaLink href="/tools" surface="home_esign" className={CTA_CLASS}>
        Sign a document
      </HomeCtaLink>
      <div className="flex w-full max-w-xl flex-col items-center">
        <h2 className="text-2xl font-semibold font-heading tracking-tight text-zinc-900 md:text-3xl">
          E‑Sign
        </h2>
        <p className="mt-3 text-sm leading-relaxed text-zinc-600 md:text-base">
          Upload a PDF of up to 50 MB, place your signature and download the finished PDF. You can share a link so someone else can countersign. When that countersignature is completed, the PDF can include an audit certificate with the signer’s IP address, both email addresses and a verification ID. Google sign-in is required.
        </p>
      </div>
    </div>
  );
}
