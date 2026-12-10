"use client";

import { useEffect } from "react";
import { trackEvent } from "@/lib/analytics";

export default function PromptViewEvent({
  categoryId,
  promptId,
}: {
  categoryId: string;
  promptId?: string;
}) {
  useEffect(() => {
    if (promptId) {
      trackEvent("prompt_open", { category_id: categoryId, prompt_id: promptId });
      return;
    }
    trackEvent("prompt_category_open", { category_id: categoryId });
  }, [categoryId, promptId]);

  return null;
}
