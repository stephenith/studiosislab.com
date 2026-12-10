/**
 * Static checks for the AI Prompt Library catalog.
 * Run: npx tsx src/lib/prompts/prompts.verify.ts
 */
import assert from "node:assert/strict";
import { CATEGORY_ICONS, PROMPT_ICONS } from "../../components/prompts/promptIcons";
import { PROMPT_CATEGORIES, PROMPTS, getPrompt, promptsInCategory } from "./catalog";
import { PROMPT_CATEGORY_IDS } from "./types";

assert.equal(PROMPT_CATEGORIES.length, 5);
assert.deepEqual(
  PROMPT_CATEGORIES.map((category) => category.id),
  [...PROMPT_CATEGORY_IDS]
);

const ids = new Set<string>();
const paths = new Set<string>();
for (const category of PROMPT_CATEGORIES) {
  const prompts = promptsInCategory(category.id);
  assert.equal(prompts.length, 4, `${category.id} should have four prompts`);
  assert.ok(category.title.length > 0);
  assert.equal(typeof CATEGORY_ICONS[category.id]?.icon, "object", `${category.id} needs an icon`);
  assert.equal(category.title.includes("ChatGPT"), false);
  assert.equal(category.title.includes("GPT"), false);
  for (const prompt of prompts) {
    assert.equal(ids.has(prompt.id), false, prompt.id);
    ids.add(prompt.id);
    const path = `${prompt.categoryId}/${prompt.slug}`;
    assert.equal(paths.has(path), false, path);
    paths.add(path);
    assert.equal(getPrompt(prompt.categoryId, prompt.slug)?.id, prompt.id);
    assert.equal(typeof PROMPT_ICONS[prompt.id], "object", `${prompt.id} needs an icon`);
    assert.equal(prompt.title.includes("ChatGPT"), false);
    assert.equal(prompt.title.includes("GPT"), false);
    assert.match(prompt.purpose, /\S/);
    assert.match(prompt.privacy, /sensitive/i);
    assert.match(prompt.verification, /Review/);
    for (const placeholder of prompt.placeholders) {
      assert.match(placeholder, /^\[[A-Z0-9 ]+\]$/);
      assert.ok(prompt.prompt.includes(placeholder), `${prompt.id} missing ${placeholder}`);
    }
    assert.equal(/will pass ATS|will get (an )?interview|perfect PDF/i.test(prompt.prompt), false, prompt.id);
    if (prompt.categoryId === "jobs") {
      assert.match(prompt.prompt, /Do not invent employers/);
    }
    if (prompt.categoryId === "documents") {
      assert.match(prompt.prompt, /PDF/);
      assert.equal(/creates a PDF|downloadable PDF file ready/i.test(prompt.prompt), false);
    }
    if (prompt.output === "image-instructions") {
      assert.match(prompt.prompt, /Do not copy|Do not imitate|Do not add a brand|Do not depict a real person/);
    }
  }
}

assert.equal(PROMPTS.length, 20);
console.log("prompts.verify: ok");
