/**
 * Login return URL preserves the original path and copies only three ads parameters.
 * Run: npx ts-node --transpile-only src/lib/safeNextPath.verify.ts
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { getLoginRedirectUrl, isSafeInternalNextPath } from "./safeNextPath";

const here = join(process.cwd(), "src/lib");

function withLocation(pathname: string, search: string): string {
  const previous = globalThis.window;
  globalThis.window = { location: { pathname, search } } as Window & typeof globalThis;
  try {
    return getLoginRedirectUrl();
  } finally {
    if (previous === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      globalThis.window = previous;
    }
  }
}

function parsed(url: string): URLSearchParams {
  return new URL(url, "https://studiosislab.com").searchParams;
}

const adsSearch = "?gclid=AbC_x%2F1&gad_source=1&gad_campaignid=Synth99&utm_source=keep&doc=secret";
const original = `/tools${adsSearch}`;
const login = withLocation("/tools", adsSearch);
const params = parsed(login);

assert.equal(params.get("next"), original);
assert.equal(params.get("gclid"), "AbC_x/1");
assert.equal(params.get("gad_source"), "1");
assert.equal(params.get("gad_campaignid"), "Synth99");
assert.equal(params.get("utm_source"), null);
assert.equal(params.get("doc"), null);
assert.equal(params.get("GCLID"), null);
assert.deepEqual([...params.keys()], ["next", "gclid", "gad_source", "gad_campaignid"]);

const partial = parsed(withLocation("/editor/new", "?gad_source=OneOnly&gclid="));
assert.equal(partial.get("next"), "/editor/new?gad_source=OneOnly&gclid=");
assert.equal(partial.get("gad_source"), "OneOnly");
assert.equal(partial.get("gclid"), "");
assert.equal(partial.has("gad_campaignid"), false);

const plain = withLocation("/resume/recents", "");
assert.equal(parsed(plain).get("next"), "/resume/recents");
assert.equal(parsed(plain).has("gclid"), false);
assert.equal(plain.includes("gad_source"), false);

const mixedCaseName = parsed(withLocation("/tools", "?GCLID=NO&gclid=yes"));
assert.equal(mixedCaseName.get("next"), "/tools?GCLID=NO&gclid=yes");
assert.equal(mixedCaseName.get("gclid"), "yes");
assert.equal([...mixedCaseName.keys()].filter((key) => key.toLowerCase() === "gclid").length, 1);

assert.equal(withLocation("//evil.example", "?gclid=abc"), "/login");
assert.equal(withLocation("/ok", "?next=https://evil.example&gclid=abc"), "/login");
assert.equal(withLocation("/a\\b", "?gclid=abc"), "/login");
assert.equal(withLocation("/user@host", ""), "/login");

assert.equal(isSafeInternalNextPath("/tools?gclid=AbC&gad_source=1"), true);
assert.equal(isSafeInternalNextPath("//evil.example"), false);
assert.equal(isSafeInternalNextPath("/ok?next=https://evil.example"), false);

const previousWindow = globalThis.window;
delete (globalThis as { window?: unknown }).window;
assert.equal(getLoginRedirectUrl(), "/login");
if (previousWindow !== undefined) globalThis.window = previousWindow;

const editorGate = readFileSync(join(here, "../components/editor/EditorAuthGate.tsx"), "utf8");
const recents = readFileSync(join(here, "../app/resume/recents/ResumeRecentsClient.tsx"), "utf8");
const tools = readFileSync(join(here, "../app/tools/ToolsHubClient.tsx"), "utf8");
assert.doesNotMatch(editorGate, /router\.replace\(getLoginRedirectUrl\(\)\)/);
assert.doesNotMatch(editorGate, /getLoginRedirectUrl/);
assert.match(recents, /router\.replace\(getLoginRedirectUrl\(\)\)/);
assert.match(tools, /setHref\(getLoginRedirectUrl\(\)\)/);
assert.match(tools, /router\.push\(getLoginRedirectUrl\(\)\)/);
assert.doesNotMatch(tools, /router\.replace\(getLoginRedirectUrl\(\)\)/);

console.log("safeNextPath.verify: ok");
