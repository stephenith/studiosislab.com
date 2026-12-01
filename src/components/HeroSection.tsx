"use client";

import Image from "next/image";
import { HOME_LOGOS_LIGHT } from "@/components/home/homeLogoAssets";
import NamasteWorld from "@/components/home/NamasteWorld";
import dynamic from "next/dynamic";

/** Reserves dock layout space before the client-only dock chunk hydrates (reduces CLS). */
function DockPlaceholder() {
  return (
    <div
      className="mx-auto w-max max-w-full min-h-[5.75rem] sm:min-h-[6.25rem]"
      aria-hidden
    />
  );
}

const Dock = dynamic(() => import("./Dock"), {
  ssr: false,
  loading: DockPlaceholder,
});

export default function HeroSection() {
  return (
    <div className="flex min-h-0 flex-1 flex-col items-center justify-center px-4 py-10">
      <div className="flex flex-col items-center text-center">
        <div className="mb-6 flex h-48 w-full max-w-[336px] shrink-0 items-center justify-center">
          <Image
            src={HOME_LOGOS_LIGHT.heroLab}
            alt="StudiosisLab"
            width={1042}
            height={1042}
            priority
            fetchPriority="high"
            quality={70}
            className="h-full w-auto max-h-48 object-contain object-center"
            sizes="(max-width: 768px) 90vw, 336px"
          />
        </div>

        <NamasteWorld />

        <div className="mt-1 flex flex-col items-center text-center">
          <h1 className="flex max-w-[min(100%,22rem)] flex-col gap-1.5 font-heading text-xl font-medium leading-[1.08] tracking-tight text-zinc-900 sm:max-w-none sm:text-2xl md:text-3xl lg:text-4xl">
            <span className="block">
              <span className="text-violet-600">Create</span>, Edit & Manage
            </span>

            <span className="block">
              your <span className="text-violet-600">documents</span> for FREE.
            </span>
          </h1>

          <p className="mt-4 max-w-lg text-xs sm:text-sm text-zinc-500">
            Build a resume, sign a PDF & create invoice. Sign in with Google to save your resume and use the E-sign workspace. Invoices do not require an account and are saved in this browser. All the tools on this website are completely for free.
          </p>
        </div>
      </div>

      <div className="mt-10 flex w-full justify-center">
        <Dock />
      </div>
    </div>
  );
}