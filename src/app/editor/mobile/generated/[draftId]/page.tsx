import MobileEditorShell from "@/components/editor/mobile/MobileEditorShell";
import { EditorAuthGate } from "@/components/editor/EditorAuthGate";
import { isResumeDocumentId } from "@/lib/editor/phoneEditorRoute";
import { isGeneratedDraftId } from "@/lib/resumeGenerate/drafts";

export default async function MobileGeneratedEditorPage({
  params,
  searchParams,
}: {
  params: Promise<{ draftId: string }>;
  searchParams: Promise<{ doc?: string | string[] }>;
}) {
  const { draftId } = await params;
  const query = await searchParams;
  const rawDoc = Array.isArray(query.doc) ? query.doc[0] : query.doc;
  const docId = isResumeDocumentId(rawDoc) ? String(rawDoc).trim() : null;
  const normalized = String(draftId || "").trim();
  if (!isGeneratedDraftId(normalized)) {
    return (
      <main className="flex h-[100dvh] items-center justify-center bg-[#ebecf0] px-4 text-sm text-zinc-700">
        This generated resume could not be opened.
      </main>
    );
  }

  return (
    <EditorAuthGate>
      <div className="flex h-[100dvh] flex-col">
        <MobileEditorShell templateId={null} docId={docId} generatedDraftId={normalized} />
      </div>
    </EditorAuthGate>
  );
}
