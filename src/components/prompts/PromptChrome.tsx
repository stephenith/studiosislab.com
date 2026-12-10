import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { HOME_LOGOS_LIGHT } from "@/components/home/homeLogoAssets";

export default function PromptChrome({ children }: { children: ReactNode }) {
  return (
    <main className="min-h-dvh bg-white px-5 pt-5 text-zinc-900">
      <header className="mx-auto flex w-full max-w-5xl items-center px-1">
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
      <div className="mx-auto w-full max-w-5xl px-1 pb-16 pt-8">{children}</div>
    </main>
  );
}
