/**
 * Scorebadge JS-free content: server-rendered copy on /, /tools, /tools/invoice.
 * Run: npx --yes tsx src/lib/jsFreePageContent.verify.ts
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();

function read(rel: string): string {
  return fs.readFileSync(path.join(root, rel), "utf8");
}

function visibleWords(source: string): string[] {
  const withoutTags = source.replace(/<[^>]+>/g, " ").replace(/&apos;/g, "'");
  return withoutTags.match(/\S+/g)?.filter((token) => /[A-Za-z0-9]/.test(token)) ?? [];
}

function copyWords(rel: string): string[] {
  const source = read(rel);
  const start = source.indexOf("return (");
  assert.ok(start >= 0, `${rel} must return JSX`);
  return visibleWords(source.slice(start)).filter(
    (token) => !["className=", "export", "default", "function"].includes(token),
  );
}

const homeWords = copyWords("src/components/content/HomeDocumentOverview.tsx");
const toolsWords = copyWords("src/components/content/ToolsHowItWorks.tsx");
const invoiceWords = copyWords("src/components/content/InvoiceHowItWorks.tsx");

assert.ok(homeWords.length >= 90, `homepage overview words ${homeWords.length}`);
assert.ok(toolsWords.length >= 125, `tools how-it-works words ${toolsWords.length}`);
assert.ok(invoiceWords.length >= 125, `invoice how-it-works words ${invoiceWords.length}`);

const homePage = read("src/app/page.tsx");
assert.match(homePage, /HomeDocumentOverview/);
assert.match(homePage, /<HeroSection \/>/);
assert.ok(
  homePage.indexOf("<HeroSection />") < homePage.indexOf("<HomeDocumentOverview />"),
  "homepage overview must sit below the hero",
);

const toolsPage = read("src/app/tools/page.tsx");
assert.match(toolsPage, /<ToolsHowItWorks \/>/);
assert.match(toolsPage, /<ToolsHubClient>/);

const toolsHub = read("src/app/tools/ToolsHubClient.tsx");
assert.match(toolsHub, /if \(!authReady \|\| !user\)/);
const unsignedBlock = toolsHub.slice(
  toolsHub.indexOf("if (!authReady || !user)"),
  toolsHub.indexOf("const selectedLabel"),
);
assert.match(unsignedBlock, /\{children\}/);

const invoicePage = read("src/app/tools/invoice/page.tsx");
assert.match(invoicePage, /<InvoiceHowItWorks \/>/);

const invoiceEditor = read("src/app/tools/invoice/InvoiceEditor.tsx");
assert.match(invoiceEditor, /if \(!invoice \|\| !totals\)/);
const emptyBlock = invoiceEditor.slice(
  invoiceEditor.indexOf("if (!invoice || !totals)"),
  invoiceEditor.indexOf("const taxType"),
);
assert.match(emptyBlock, /\{children\}/);

const forbidden = /sr-only|aria-hidden="true"|display:\s*none|hidden\s|noscript/;
assert.equal(forbidden.test(read("src/components/content/HomeDocumentOverview.tsx")), false);
assert.equal(forbidden.test(read("src/components/content/ToolsHowItWorks.tsx")), false);
assert.equal(forbidden.test(read("src/components/content/InvoiceHowItWorks.tsx")), false);

console.log(
  JSON.stringify({
    ok: true,
    homeWords: homeWords.length,
    toolsWords: toolsWords.length,
    invoiceWords: invoiceWords.length,
  }),
);
