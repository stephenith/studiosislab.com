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
}): string {
  const uid = String(input.uid || "").trim() || "anonymous";
  return `${uid}:${mobileGuestDraftSource(input)}`;
}
