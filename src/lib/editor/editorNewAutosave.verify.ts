/**
 * /editor/new autosave: one cloud doc, honest empty-skip status.
 * Run: npx --yes tsx src/lib/editor/editorNewAutosave.verify.ts
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const src = fs.readFileSync(
  path.join(process.cwd(), "src/components/editor/useFabricEditor.ts"),
  "utf8"
);

assert.ok(src.includes('router.replace(`/editor/doc/${newDocId}`)'));
assert.ok(src.includes("if (mode === \"new\")"));
assert.ok(src.includes("cloudDocIdRef.current = newDocId"));
assert.ok(src.includes("reason: \"empty\""));
assert.ok(src.includes("reason: \"no-user\""));
assert.ok(src.includes("setAutosaveStatus(\"offlinePending\")"));

const saveStart = src.indexOf("const saveToCloud = useCallback");
const saveEnd = src.indexOf("const getAutosaveDocKey = useCallback");
assert.ok(saveStart !== -1 && saveEnd > saveStart);
const saveFn = src.slice(saveStart, saveEnd);
assert.equal(
  saveFn.includes("if (cloudDocId && !hasMeaningfulContentToSave(dataToSave))"),
  false,
  "empty skip must not require an existing cloudDocId"
);
assert.ok(saveFn.includes("if (!hasMeaningfulContentToSave(dataToSave))"));
assert.ok(saveFn.includes("createResumeDoc"));
assert.ok(saveFn.includes("router.replace"));

const syncStart = src.indexOf("const syncNow = useCallback");
const syncEnd = src.indexOf("const scheduleCloudSync = useCallback");
assert.ok(syncStart !== -1 && syncEnd > syncStart);
const syncFn = src.slice(syncStart, syncEnd);
assert.ok(syncFn.includes('if (saveResult.reason === "empty")'));
assert.ok(syncFn.includes('setAutosaveStatus(cloudDocIdRef.current ? "synced" : null)'));
assert.ok(syncFn.includes('saveResult.reason === "not-ready"'));
assert.ok(syncFn.includes("} catch {"));
const emptyBlock = syncFn.slice(
  syncFn.indexOf('if (saveResult.reason === "empty")'),
  syncFn.indexOf('if (saveResult.reason === "not-ready"')
);
assert.equal(emptyBlock.includes("offlinePending"), false);
const catchBlock = syncFn.slice(syncFn.indexOf("} catch {"));
assert.ok(catchBlock.includes("offlinePending"));

assert.equal(src.includes("0439f436-1f98-467e-af33-7942949cfb59"), false);
assert.equal(src.includes("c2d1a4dc-eec2-4745-9d30-2de884247eb5"), false);

console.log("editorNewAutosave.verify: pass");
