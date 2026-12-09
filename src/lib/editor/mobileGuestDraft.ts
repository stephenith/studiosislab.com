export function mobileGuestDraftSource(input: {
  blank: boolean;
  templateId?: string | null;
}): string {
  const templateId = String(input.templateId || "").trim();
  if (input.blank || !templateId) return "blank";
  return `tpl:${templateId}`;
}

export function mobileGuestDraftKey(input: {
  uid?: string | null;
  blank: boolean;
  templateId?: string | null;
  generatedDraftId?: string | null;
}): string {
  const generated = String(input.generatedDraftId || "").trim();
  if (generated) {
    const uid = String(input.uid || "").trim() || "anonymous";
    return `${uid}:mgenerated:${generated}`;
  }
  const uid = String(input.uid || "").trim() || "anonymous";
  return `${uid}:${mobileGuestDraftSource(input)}`;
}
