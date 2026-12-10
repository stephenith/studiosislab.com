"use client";

import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { CategoryMark } from "@/components/prompts/promptIcons";

export type PromptSearchRecord = {
  id: string;
  title: string;
  purpose: string;
  categoryId: string;
  categoryTitle: string;
  placeholders: string[];
  href: string;
};

export type PromptCategoryCard = {
  id: string;
  title: string;
  description: string;
  tint: string;
  href: string;
};

function normalize(value: string): string {
  return value.trim().toLowerCase();
}

export default function PromptDirectory({
  categories,
  prompts,
}: {
  categories: PromptCategoryCard[];
  prompts: PromptSearchRecord[];
}) {
  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const needle = normalize(query);
  const matches = useMemo(() => {
    if (!needle) return [];
    return prompts.filter((prompt) => {
      const haystack = [prompt.title, prompt.purpose, prompt.categoryTitle, ...prompt.placeholders]
        .join(" ")
        .toLowerCase();
      return haystack.includes(needle);
    });
  }, [needle, prompts]);

  const clear = () => {
    setQuery("");
    inputRef.current?.focus();
  };

  return (
    <div>
      <form
        className="mt-6"
        onSubmit={(event) => {
          event.preventDefault();
        }}
      >
        <label htmlFor="prompt-search" className="text-sm font-medium text-zinc-800">
          Search prompts
        </label>
        <input
          ref={inputRef}
          id="prompt-search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Titles, topics, or placeholders"
          autoComplete="off"
          className="mt-2 min-h-11 w-full rounded-full border border-zinc-300 bg-white px-4 text-sm text-zinc-900 outline-none placeholder:text-zinc-400 focus-visible:border-violet-600 focus-visible:ring-2 focus-visible:ring-violet-600/30"
        />
      </form>

      {needle ? (
        <section className="mt-6" aria-labelledby="prompt-search-results">
          <h2 id="prompt-search-results" className="text-sm font-medium text-zinc-700">
            {matches.length === 1 ? "1 prompt" : `${matches.length} prompts`}
          </h2>
          {matches.length === 0 ? (
            <div className="mt-3 rounded-2xl border border-zinc-200 p-4">
              <p className="text-sm text-zinc-700">No prompts match that search.</p>
              <button
                type="button"
                className="mt-3 inline-flex min-h-11 items-center rounded-full border border-zinc-300 px-4 text-sm font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-600"
                onClick={clear}
              >
                Clear search
              </button>
            </div>
          ) : (
            <ul className="mt-3 space-y-3">
              {matches.map((prompt) => (
                <li key={prompt.id}>
                  <Link
                    href={prompt.href}
                    className="block rounded-2xl border border-zinc-200 p-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-600"
                  >
                    <span className="text-xs font-medium text-zinc-500">{prompt.categoryTitle}</span>
                    <span className="mt-1 block text-base font-medium">{prompt.title}</span>
                    <span className="mt-1 block text-sm leading-snug text-zinc-600">{prompt.purpose}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}

      <section className="mt-8" aria-labelledby="prompt-categories">
        <h2 id="prompt-categories" className="text-sm font-medium text-zinc-700">
          Categories
        </h2>
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {categories.map((category) => (
            <Link
              key={category.id}
              href={category.href}
              className={`flex min-h-24 flex-col rounded-2xl border border-black/5 p-4 shadow-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-600 ${category.tint}`}
            >
              <CategoryMark id={category.id} />
              <span className="mt-3 text-base font-medium leading-tight">{category.title}</span>
              <span className="mt-1 text-sm leading-snug text-zinc-600">{category.description}</span>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
