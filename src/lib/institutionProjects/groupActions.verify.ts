/**
 * Group delete and duplicate for Institution Projects.
 * Run: npx --yes tsx src/lib/institutionProjects/groupActions.verify.ts
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { deleteSelectedBlocks, duplicateSelectedBlocks, GROUP_NUDGE_MM, groupNudge, type GroupFrame } from "./groupActions";
import { layoutReport } from "./layout";
import { selectionGroupIds } from "../selection/session";
import { DEFAULT_MARGINS_MM, emptyCover, type InstitutionReport, type ReportBlock } from "./types";

const root = process.cwd();
function read(rel: string) {
  return fs.readFileSync(path.join(root, rel), "utf8");
}

function report(blocks: ReportBlock[]): InstitutionReport {
  return {
    title: "Group check",
    pageSize: "A4",
    marginsMm: { ...DEFAULT_MARGINS_MM },
    cover: emptyCover(),
    coverHidden: true,
    blocks,
  };
}

function text(id: string, value: string, extra: Partial<ReportBlock> = {}): ReportBlock {
  return { id, kind: "paragraph", text: value, align: "left", fontSizePt: 11, ...extra };
}

function framesOf(source: InstitutionReport, ids: string[]): GroupFrame[] {
  const page = layoutReport(source).pages[0];
  return ids.flatMap((id) => {
    const lines = page.lines.filter((line) => line.blockId === id && line.selectKey === `block:${id}`);
    if (lines.length) {
      const wrap = Math.max(...lines.map((item) => item.wrapWidthMm || item.frameWidthMm || item.widthMm));
      const left = Math.min(...lines.map((item) => {
        if (item.align === "center") return item.x - (wrap - item.widthMm) / 2;
        if (item.align === "right") return item.x + item.widthMm - wrap;
        return item.x;
      }));
      const top = Math.min(...lines.map((item) => item.y - item.fontSizePt * (25.4 / 72)));
      const height = lines.reduce((sum, item) => sum + item.fontSizePt * (25.4 / 72) * (item.lineSpacing || 1.35), 0);
      return [{ id, x: left, y: top, width: Math.max(8, wrap), height: Math.max(4, height) }];
    }
    const image = page.images.find((item) => item.blockId === id);
    return image ? [{ id, x: image.x, y: image.y, width: image.widthMm, height: image.heightMm }] : [];
  });
}

const base = report([
  text("a", "Alpha note", { bold: true, color: "#2244aa", fontSizePt: 16 }),
  text("b", "Beta note", { italic: true, align: "center" }),
  text("tail", "Tail stays"),
]);
const before = layoutReport(base);
assert.equal(before.pages.length, 1);
const alphaBefore = before.pages[0].lines.find((line) => line.blockId === "a");
const betaBefore = before.pages[0].lines.find((line) => line.blockId === "b");
const tailBefore = before.pages[0].lines.find((line) => line.blockId === "tail");
assert.ok(alphaBefore && betaBefore && tailBefore);

const removed = deleteSelectedBlocks(base, ["a", "b"]);
assert.deepEqual(removed.blocks.map((block) => block.id), ["tail"]);
assert.equal(base.blocks.length, 3);
assert.equal(layoutReport(removed).pages.length, 1);
assert.equal(layoutReport(removed).pages[0].lines.some((line) => line.text.includes("Tail stays")), true);

const emptied = deleteSelectedBlocks(report([text("a", "Alpha"), text("b", "Beta")]), ["a", "b"]);
assert.equal(emptied.blocks.length, 1);
assert.equal(emptied.blocks[0].kind, "paragraph");
assert.equal(emptied.blocks[0].text, "");
assert.notEqual(emptied.blocks[0].id, "a");

const keptImage = deleteSelectedBlocks(
  report([
    text("a", "Alpha"),
    { id: "pic", kind: "image", text: "", image: { src: "data:image/png;base64,aaaa", storagePath: "projects/p/images/pic", widthMm: 40, heightMm: 20, alt: "Plot" } },
  ]),
  ["a", "pic"],
);
assert.equal(keptImage.blocks.filter((block) => block.kind === "image").length, 0);
assert.equal(keptImage.blocks.some((block) => block.kind === "paragraph" && block.text === ""), true);

const frames = framesOf(base, ["a", "b"]);
const nudge = groupNudge(frames);
assert.equal(nudge.x, GROUP_NUDGE_MM);
assert.equal(nudge.y, GROUP_NUDGE_MM);
const duplicated = duplicateSelectedBlocks(base, frames, 0);
assert.ok(duplicated);
assert.equal(duplicated.ids.length, 2);
assert.deepEqual(base.blocks.map((block) => block.id), ["a", "b", "tail"]);
const copies = duplicated.ids.map((id) => duplicated.report.blocks.find((block) => block.id === id));
assert.equal(copies[0]?.text, "Alpha note");
assert.equal(copies[0]?.bold, true);
assert.equal(copies[0]?.color, "#2244aa");
assert.equal(copies[1]?.italic, true);
assert.equal(copies[1]?.align, "center");
assert.equal(copies[0]?.placement?.xMm, frames[0].x + GROUP_NUDGE_MM);
assert.equal(copies[1]?.placement?.xMm, frames[1].x + GROUP_NUDGE_MM);
assert.ok(Math.abs((copies[1]?.placement?.yMm || 0) - (copies[0]?.placement?.yMm || 0) - (frames[1].y - frames[0].y)) < 0.01);
const laidCopies = layoutReport(duplicated.report);
assert.equal(laidCopies.pages.length, 1);
const alphaCopy = laidCopies.pages[0].lines.find((line) => line.blockId === duplicated.ids[0]);
const betaCopy = laidCopies.pages[0].lines.find((line) => line.blockId === duplicated.ids[1]);
const alphaStill = laidCopies.pages[0].lines.find((line) => line.blockId === "a");
const tailStill = laidCopies.pages[0].lines.find((line) => line.blockId === "tail");
assert.ok(alphaCopy && betaCopy && alphaStill && tailStill);
assert.equal(alphaStill.y, alphaBefore.y);
assert.ok(Math.abs(alphaCopy.y - (alphaBefore.y + GROUP_NUDGE_MM)) < 0.2);
assert.ok(Math.abs((betaCopy.y - alphaCopy.y) - (betaBefore.y - alphaBefore.y)) < 0.2);
assert.equal(tailStill.text.includes("Tail stays"), true);
assert.equal(duplicateSelectedBlocks(base, frames.slice(0, 1), 0), null);

const mixed = report([
  text("a", "Caption"),
  {
    id: "pic",
    kind: "image",
    text: "",
    image: {
      src: "data:image/png;base64,aaaa",
      storagePath: "projects/p/images/pic",
      widthMm: 40,
      heightMm: 30,
      alt: "Plot",
      opacity: 0.8,
      crop: { x: 0.1, y: 0.2, width: 0.5, height: 0.4 },
    },
  },
]);
const mixedFrames = framesOf(mixed, ["a", "pic"]);
assert.equal(mixedFrames.length, 2);
const mixedCopy = duplicateSelectedBlocks(mixed, mixedFrames, 0);
assert.ok(mixedCopy);
const picture = mixedCopy.report.blocks.find((block) => block.id === mixedCopy.ids[1]);
assert.equal(picture?.kind, "image");
assert.equal(picture?.image?.storagePath, "projects/p/images/pic");
assert.equal(picture?.image?.opacity, 0.8);
assert.deepEqual(picture?.image?.crop, { x: 0.1, y: 0.2, width: 0.5, height: 0.4 });
assert.notEqual(picture?.image, mixed.blocks[1].image);
assert.equal(picture?.placement?.heightMm, mixedFrames[1].height);
assert.equal(layoutReport(mixedCopy.report).pages.length, 1);
const crowded = groupNudge([{ id: "edge", x: 200, y: 290, width: 8, height: 6 }]);
assert.deepEqual(crowded, { x: 0, y: 0 });

assert.equal(selectionGroupIds(null), null);
assert.equal(selectionGroupIds({ type: "textbox", selectionId: "a" } as never), null);
assert.equal(selectionGroupIds({ type: "activeselection", isEditing: true, getObjects: () => [{ selectionId: "a" }, { selectionId: "b" }] }), null);
assert.equal(selectionGroupIds({ type: "activeselection", getObjects: () => [{ selectionId: "a", isEditing: true }, { selectionId: "b" }] }), null);
assert.deepEqual(selectionGroupIds({ type: "activeselection", getObjects: () => [{ selectionId: "a" }, { selectionId: "b" }] }), ["a", "b"]);
assert.equal(selectionGroupIds({ type: "activeselection", getObjects: () => [{ selectionId: "only" }] }), null);

const editor = read("src/components/institutionProjects/ProjectEditor.tsx");
const session = read("src/lib/selection/session.ts");
const surface = read("src/components/selection/ProjectSelectionSurface.tsx");
const toolbar = read("src/components/selection/SharedSelectionToolbar.tsx");
assert.match(editor, /function deleteGroup\(ids: string\[\]\) \{\s*if \(!canEdit \|\| !report \|\| ids\.length < 2\) return;/);
assert.match(editor, /function duplicateGroup\(ids: string\[\]\) \{\s*if \(!canEdit \|\| !report \|\| ids\.length < 2\) return;/);
assert.match(editor, /groupIds: ids/);
assert.match(editor, /const \{ placement: _ignored, \.\.\.rest \} = active;/);
assert.match(editor, /blocks\.filter\(\(block\) => block\.id !== id\)/);
assert.match(surface, /Duplicate selection/);
assert.match(surface, /Delete selection/);
assert.match(session, /onSelectionCreated\?\.\(\)/);
assert.doesNotMatch(session, /keydown|Backspace/);
assert.doesNotMatch(read("src/lib/institutionProjects/groupActions.ts"), /keydown|Backspace|Delete/);
assert.doesNotMatch(toolbar, /onSelectIds|Duplicate selection/);
assert.match(read("src/components/editor/FloatingSelectionToolbar.tsx"), /SelectionToolbarActions/);
assert.match(read("src/components/institutionProjects/ReportCanvas.tsx"), /sessionOn = selected && canEdit && page\.kind === "body"/);

console.log("group actions: pass");
