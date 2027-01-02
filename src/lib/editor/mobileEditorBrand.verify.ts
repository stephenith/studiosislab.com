import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

const root = path.join(__dirname, "../../..");
const read = (rel: string) => readFileSync(path.join(root, rel), "utf8");

const whitePath = path.join(root, "public/branding/editor/studiosislab-editor-white.webp");
const blackPath = path.join(root, "public/branding/editor/studiosislab-editor-black.webp");
assert.equal(existsSync(whitePath), true);
assert.equal(existsSync(blackPath), true);
assert.ok(statSync(whitePath).size > 0);
assert.ok(statSync(blackPath).size > 0);
assert.equal(readFileSync(whitePath).subarray(0, 4).toString("ascii"), "RIFF");
assert.equal(readFileSync(blackPath).subarray(0, 4).toString("ascii"), "RIFF");
assert.equal(readFileSync(whitePath).subarray(8, 12).toString("ascii"), "WEBP");
assert.equal(readFileSync(blackPath).subarray(8, 12).toString("ascii"), "WEBP");

const assets = read("src/components/home/homeLogoAssets.ts");
assert.match(assets, /HOME_LOGOS_LIGHT = \{\s*header: "\/Studiosis\.Lab%20Black%20logo\.png"/);
assert.match(assets, /HOME_LOGOS_DARK = \{\s*header: "\/Studiosis\.Lab%20White%20logo\.png"/);
assert.match(assets, /EDITOR_WORDMARK_WHITE = "\/branding\/editor\/studiosislab-editor-white\.webp"/);
assert.match(assets, /EDITOR_WORDMARK_BLACK = "\/branding\/editor\/studiosislab-editor-black\.webp"/);
assert.match(assets, /LOADER_LAB_MARK = "\/LAB-black-logo\.webp"/);
assert.match(assets, /heroLab: "\/LAB-black-logo\.webp"/);

const mobileResume = read("src/components/editor/mobile/MobileEditorShell.tsx");
assert.match(mobileResume, /EDITOR_WORDMARK_WHITE/);
assert.match(mobileResume, /h-7 w-auto max-w-\[46vw\]/);
assert.equal(mobileResume.includes("HOME_LOGOS_DARK.header"), false);
assert.match(mobileResume, /href="\/resume"/);
assert.match(mobileResume, /Download/);

const desktopResume = read("src/components/editor/EditorShell.tsx");
assert.match(desktopResume, /HOME_LOGOS_DARK\.header/);
assert.equal(desktopResume.includes("EDITOR_WORDMARK_"), false);

const esignViewer = read("src/app/tools/esign/[documentId]/EsignViewerClient.tsx");
assert.match(esignViewer, /phoneLayout \? EDITOR_WORDMARK_WHITE : HOME_LOGOS_DARK\.header/);
assert.match(esignViewer, /HOME_LOGOS_DARK\.header/);

const mobileSign = read("src/app/tools/esign/mobile-sign/[sessionId]/MobileSignClient.tsx");
assert.match(mobileSign, /EDITOR_WORDMARK_WHITE/);
assert.equal(mobileSign.includes("HOME_LOGOS_DARK.header"), false);

const invoicePhone = read("src/app/tools/invoice/InvoicePhoneShell.tsx");
assert.match(invoicePhone, /EDITOR_WORDMARK_BLACK/);
assert.equal(invoicePhone.includes("HOME_LOGOS_LIGHT.header"), false);

const invoiceChrome = read("src/app/tools/invoice/InvoiceChrome.tsx");
assert.match(invoiceChrome, /HOME_LOGOS_LIGHT\.header/);
assert.equal(invoiceChrome.includes("EDITOR_WORDMARK_"), false);

const projectShell = read("src/components/institutionProjects/ProjectShell.tsx");
assert.match(projectShell, /editorWordmark \? EDITOR_WORDMARK_BLACK : HOME_LOGOS_LIGHT\.header/);
assert.match(projectShell, /editorWordmark = false/);

const projectEditor = read("src/components/institutionProjects/ProjectEditor.tsx");
assert.match(projectEditor, /editorWordmark=\{mobileEditorWordmark\}/);
assert.match(projectEditor, /max-width: 1023px/);

const dashboard = read("src/components/institutionProjects/ProjectsDashboard.tsx");
assert.match(dashboard, /<ProjectShell>/);
assert.equal(dashboard.includes("editorWordmark"), false);

const homepage = read("src/app/page.tsx");
assert.match(homepage, /HOME_LOGOS_LIGHT\.header/);
assert.equal(homepage.includes("EDITOR_WORDMARK_"), false);

const loading = read("src/components/brand/BrandLoadMark.tsx");
assert.match(loading, /LOADER_LAB_MARK/);
assert.match(loading, /HOME_LOGOS_DARK/);
assert.equal(loading.includes("HOME_LOGOS_LIGHT"), false);
assert.equal(loading.includes("EDITOR_WORDMARK_"), false);
assert.equal(loading.includes("Studiosis.Lab"), false);

const toolsHub = read("src/app/tools/ToolsHubClient.tsx");
assert.match(toolsHub, /HOME_LOGOS_LIGHT\.header/);
assert.equal(toolsHub.includes("EDITOR_WORDMARK_"), false);

console.log("mobileEditorBrand.verify: PASS");
