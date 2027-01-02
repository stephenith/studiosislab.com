import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";

const shell = readFileSync(
  path.join(__dirname, "../../components/editor/mobile/MobileEditorShell.tsx"),
  "utf8"
);
const desktopSidebar = readFileSync(
  path.join(__dirname, "../../components/editor/sidebar/EditorSidebar.tsx"),
  "utf8"
);
const framesPanel = readFileSync(
  path.join(__dirname, "../../components/editor/panels/FramesPanel.tsx"),
  "utf8"
);

const dockStart = shell.indexOf("const DOCK");
const dockEnd = shell.indexOf("];", dockStart);
assert.ok(dockStart > 0 && dockEnd > dockStart);
const dock = shell.slice(dockStart, dockEnd + 2);
assert.match(
  dock,
  /\{ id: "templates".+\n\s+\{ id: "text".+\n\s+\{ id: "shapes".+\n\s+\{ id: "upload".+\n\s+\{ id: "tables"/
);
assert.equal(/\{ id: "frames"/.test(dock), false);
assert.equal(/label: "Frames"/.test(dock), false);
assert.equal((dock.match(/\{ id: "/g) || []).length, 5);
assert.equal(/\{ id: "tables".+\n\s+\{ id: "frames".+\n\s+\{ id: "upload"/.test(shell), false);
assert.match(shell, /aria-label="Editor tools"/);
assert.match(shell, /onClick=\{\(\) => setTool\(\(current\) => \(current === item\.id \? null : item\.id\)\)\}/);
assert.match(shell, /shouldShowMobileEditorDock\(editor\.textEditing\)/);
assert.match(shell, /\{showDock \? \(/);
assert.match(shell, /tool === "frames"/);
assert.match(shell, /Square frame/);
assert.match(shell, /Circle frame/);
assert.match(shell, /editor\.addFrame\("square"\)/);
assert.match(shell, /editor\.addFrame\("circle"\)/);
assert.match(desktopSidebar, /label="Frames"/);
assert.match(desktopSidebar, /openPanel === "frames"/);
assert.match(framesPanel, /addImageFrame\?\.\("square"\)/);
assert.match(framesPanel, /addImageFrame\?\.\("circle"\)/);
assert.match(shell, /aria-label="Zoom"/);
assert.match(shell, /<Search /);
assert.match(shell, /type="range"/);
assert.match(shell, /MOBILE_ZOOM_PERCENT_MIN/);
assert.match(shell, /MOBILE_ZOOM_PERCENT_MAX/);
assert.match(shell, /editor\.setZoomPercent/);
assert.match(shell, /pointer-events-none|data-slb-canvas-control="true"/);
assert.equal(/aria-label="Zoom out"/.test(shell), false);
assert.equal(/aria-label="Zoom in"/.test(shell), false);
assert.equal(/aria-label="Fit page"/.test(shell), false);

const errorStart = shell.indexOf('className="absolute inset-0 z-30 flex items-center justify-center bg-[#ebecf0] p-6"');
const errorEnd = shell.indexOf("Back to Resume Hub", errorStart);
const errorCard = shell.slice(errorStart, errorEnd + "Back to Resume Hub".length);
assert.ok(errorStart > 0 && errorEnd > errorStart);
assert.match(errorCard, /data-slb-load-error="true"/);
assert.match(errorCard, /flex w-full flex-col gap-3/);
assert.match(errorCard, /Try again/);
assert.match(errorCard, /min-h-11 w-full/);
assert.match(errorCard, /We couldn't load this resume|editor\.loadError/);
assert.match(shell, /data-slb-active-page-outline="true"/);
assert.match(shell, /pointer-events-none absolute z-10 rounded-sm ring-2 ring-blue-500/);
assert.match(shell, /editor\.pageFrames\[editor\.pageIndex\]/);
assert.match(shell, /!editor\.loadError &&\s*editor\.pageFrames\.map/);
assert.match(shell, /!editor\.loadError \? \(/);
assert.match(shell, /href="\/resume"/);
assert.equal(shell.indexOf("editor.pageFrames.map") > shell.indexOf('data-slb-load-error="true"'), false);
const zoomGate = shell.indexOf("{!editor.loadError ? (");
const zoomLabel = shell.indexOf('aria-label="Zoom"');
assert.ok(zoomGate > 0 && zoomLabel > zoomGate);

console.log("mobileEditorChrome.verify: PASS");
