import { HomeCtaLink } from "@/components/analytics/HomeCtaLink";

const RESUME_ILLUSTRATION_SRC = "/illustrations/resume-workflow.webp";

const ILLUSTRATION_FRAME =
  "relative h-[min(40vh,460px)] w-full max-w-3xl shrink-0 bg-[#F0ECE8]";

const CTA_CLASS =
  "inline-flex shrink-0 items-center justify-center rounded-xl bg-blue-100 px-5 py-2.5 text-sm font-medium text-blue-700 shadow-sm transition-colors duration-200 hover:bg-blue-200";

export default function HomeSectionResume() {
  return (
    <div className="flex w-full max-w-4xl flex-col items-center gap-5 px-4 text-center sm:gap-6">
      <div className={ILLUSTRATION_FRAME}>
        <img
          src={RESUME_ILLUSTRATION_SRC}
          alt="Illustration of a resume page"
          draggable={false}
          loading="lazy"
          decoding="async"
          className="absolute left-1/2 top-1/2 h-[92%] w-auto max-w-[92%] object-contain"
          style={{ transform: "translate(-50%, -50%) scale(0.9) translateZ(0)" }}
        />
      </div>
      <HomeCtaLink href="/resume" surface="home_resume" className={CTA_CLASS}>
        Browse templates
      </HomeCtaLink>
      <div className="flex w-full max-w-xl flex-col items-center">
        <h2 className="text-2xl font-semibold font-heading tracking-tight text-zinc-900 md:text-3xl">
          Resume builder
        </h2>
        <p className="mt-3 text-sm leading-relaxed text-zinc-600 md:text-base">
          Choose from 80+ ATS-conscious Resume Templates or start a new resume and type your details. You can also import text from a your old resume as PDF in this browser. Edit on a phone or a computer then download as PDF or PNG. Sign in with Google to save the resume to your account. You can keep editing without an account.
        </p>
      </div>
    </div>
  );
}
