export const PROMPT_CATEGORY_IDS = ["jobs", "images", "documents", "writing", "learning"] as const;

export type PromptCategoryId = (typeof PROMPT_CATEGORY_IDS)[number];

export type PromptOutput = "text" | "image-instructions";

export type PromptCategory = {
  id: PromptCategoryId;
  title: string;
  description: string;
  tint: string;
};

export type PromptEntry = {
  id: string;
  slug: string;
  categoryId: PromptCategoryId;
  subcategory: string;
  title: string;
  purpose: string;
  prompt: string;
  placeholders: string[];
  output: PromptOutput;
  privacy: string;
  verification: string;
};

export const PROMPT_PRIVACY =
  "Remove sensitive personal, account, health, or employer information before you paste anything into an external AI assistant.";

export const PROMPT_VERIFICATION =
  "Review the result and change anything that is not accurate or does not sound like you. An assistant can miss context or state something that is not true.";
