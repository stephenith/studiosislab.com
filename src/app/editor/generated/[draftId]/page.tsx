import EditorShell from "@/components/editor/EditorShell";
import { EditorAuthGate } from "@/components/editor/EditorAuthGate";
import EditorMobileGuard from "@/components/editor/EditorMobileGuard";
import { isGeneratedDraftId } from "@/lib/resumeGenerate/drafts";

export default async function GeneratedEditorPage({
  params,
}: {
  params: Promise<{ draftId: string }>;
}) {
  const { draftId } = await params;
  const normalized = String(draftId || "").trim();
  if (!isGeneratedDraftId(normalized)) {
    return (
      <main className="flex h-screen items-center justify-center bg-[#ebecf0] px-4 text-sm text-zinc-700">
        This generated resume could not be opened.
      </main>
    );
  }

  return (
    <EditorAuthGate>
      <EditorMobileGuard>
        <div className="flex h-screen flex-col">
          <EditorShell variant="generated" draftId={normalized} />
        </div>
      </EditorMobileGuard>
    </EditorAuthGate>
  );
}
