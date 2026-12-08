"use client";

import type { ReactNode } from "react";
import { useAuth } from "@/lib/useAuth";
import BrandLoadMark from "@/components/brand/BrandLoadMark";

export function EditorAuthGate({ children }: { children: ReactNode }) {
  const { authReady } = useAuth();

  if (!authReady) {
    return (
      <div className="flex h-screen items-center justify-center bg-[#ebecf0]">
        <BrandLoadMark label="Opening editor" />
      </div>
    );
  }

  return <>{children}</>;
}
