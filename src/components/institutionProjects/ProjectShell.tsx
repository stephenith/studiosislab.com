"use client";

import type { ReactNode } from "react";
import { useEffect, useRef } from "react";
import Image from "next/image";
import Link from "next/link";
import NoiseBackground from "@/components/home/NoiseBackground";
import { EDITOR_WORDMARK_BLACK, HOME_LOGOS_LIGHT } from "@/components/home/homeLogoAssets";
import HomeHeaderAuth from "@/components/HomeHeaderAuth";

export default function ProjectShell({ children, wide = false, viewportLock = false, editorWordmark = false }: { children: ReactNode; wide?: boolean; viewportLock?: boolean; editorWordmark?: boolean }) {
  const shellRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!viewportLock) return;
    const node = shellRef.current;
    const viewport = window.visualViewport;
    if (!node || !viewport) return;
    const sync = () => {
      if (window.innerWidth >= 1024) {
        node.style.height = "";
        return;
      }
      node.style.height = `${Math.round(viewport.height)}px`;
    };
    sync();
    viewport.addEventListener("resize", sync);
    viewport.addEventListener("scroll", sync);
    window.addEventListener("resize", sync);
    return () => {
      node.style.height = "";
      viewport.removeEventListener("resize", sync);
      viewport.removeEventListener("scroll", sync);
      window.removeEventListener("resize", sync);
    };
  }, [viewportLock]);

  return (
    <main className={viewportLock ? "relative h-dvh overflow-hidden bg-white" : "relative min-h-dvh bg-white"}>
      <NoiseBackground />
      <div
        ref={shellRef}
        className={`relative z-10 mx-auto flex w-full flex-col px-4 pt-5 sm:px-6 ${viewportLock ? "h-full overflow-hidden" : "min-h-dvh"} ${wide ? "max-w-[90rem]" : "max-w-6xl"}`}
      >
        <header className="flex min-w-0 shrink-0 items-center justify-between gap-3 pb-4">
          <Link href="/" className="relative block h-11 w-[min(100%,168px)] min-w-0 shrink sm:w-[min(100%,280px)]">
            <Image
              src={editorWordmark ? EDITOR_WORDMARK_BLACK : HOME_LOGOS_LIGHT.header}
              alt="StudiosisLab — home"
              fill
              className="object-contain object-left"
              sizes="280px"
              priority
            />
          </Link>
          <HomeHeaderAuth />
        </header>
        {viewportLock ? <div className="flex min-h-0 flex-1 flex-col overflow-hidden">{children}</div> : children}
      </div>
    </main>
  );
}
