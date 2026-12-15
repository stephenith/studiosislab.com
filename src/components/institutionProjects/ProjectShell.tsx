import type { ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import NoiseBackground from "@/components/home/NoiseBackground";
import { HOME_LOGOS_LIGHT } from "@/components/home/homeLogoAssets";
import HomeHeaderAuth from "@/components/HomeHeaderAuth";

export default function ProjectShell({ children, wide = false }: { children: ReactNode; wide?: boolean }) {
  return (
    <main className="relative min-h-dvh bg-white">
      <NoiseBackground />
      <div className={`relative z-10 mx-auto flex min-h-dvh w-full flex-col px-4 pt-5 sm:px-6 ${wide ? "max-w-[90rem]" : "max-w-6xl"}`}>
        <header className="flex min-w-0 items-center justify-between gap-3 pb-4">
          <Link href="/" className="relative block h-11 w-[min(100%,168px)] min-w-0 shrink sm:w-[min(100%,280px)]">
            <Image
              src={HOME_LOGOS_LIGHT.header}
              alt="StudiosisLab — home"
              fill
              className="object-contain object-left"
              sizes="280px"
              priority
            />
          </Link>
          <HomeHeaderAuth />
        </header>
        {children}
      </div>
    </main>
  );
}
