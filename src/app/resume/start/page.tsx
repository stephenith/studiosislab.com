import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { HOME_LOGOS_LIGHT } from "@/components/home/homeLogoAssets";

export const metadata: Metadata = {
  title: "Start a resume | StudiosisLab",
  description: "Generate a resume or choose a template to edit.",
  robots: { index: false, follow: false },
};

const choiceClass =
  "flex min-h-14 w-full max-w-full items-center justify-center whitespace-normal rounded-2xl border px-5 py-4 text-balance text-center text-base font-semibold uppercase leading-snug transition active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-2";

export default function ResumeStartPage() {
  return (
    <main className="min-h-dvh bg-white px-5 py-10 text-zinc-900 sm:px-8">
      <header className="mx-auto flex w-full max-w-3xl items-center">
        <Link href="/" className="relative block h-11 w-[min(100%,280px)] shrink-0">
          <Image
            src={HOME_LOGOS_LIGHT.header}
            alt="StudiosisLab — home"
            fill
            className="object-contain object-left"
            sizes="280px"
            priority
          />
        </Link>
      </header>
      <div className="mx-auto mt-16 w-full max-w-xl">
        <h1 className="font-heading text-3xl font-medium tracking-tight">Resume</h1>
        <p className="mt-3 text-sm text-zinc-600">Choose a template or generate a new resume. You can type your details or import PDF text, then edit and download a PDF or PNG without an account.</p>
        <div className="mt-8 flex flex-col gap-4">
          <Link
            href="/resume"
            className={`${choiceClass} border-[#2A720D] bg-[#338D11] text-white hover:border-[#215A0A] hover:bg-[#2C7A0E] active:bg-[#245F0B]`}
          >
            Select from template gallery
          </Link>
          <Link
            href="/resume/generate"
            className={`${choiceClass} border-[#D46810] bg-[#F67C1A] text-zinc-950 hover:border-[#C45E0C] hover:bg-[#FF8A2E] active:bg-[#E06D10]`}
          >
            Generate a new resume
          </Link>
        </div>
      </div>
    </main>
  );
}
