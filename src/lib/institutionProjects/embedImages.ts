import type { InstitutionReport } from "./types";

async function toDataUrl(src: string): Promise<string> {
  if (!src || src.startsWith("data:")) return src;
  const response = await fetch(src);
  if (!response.ok) return src;
  const blob = await response.blob();
  return await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || src));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

export async function embedReportImages(report: InstitutionReport): Promise<InstitutionReport> {
  const logoSrc = report.cover.logoSrc ? await toDataUrl(report.cover.logoSrc).catch(() => report.cover.logoSrc) : null;
  const blocks = [];
  for (const block of report.blocks) {
    if (!block.image?.src) {
      blocks.push(block);
      continue;
    }
    const src = await toDataUrl(block.image.src).catch(() => block.image?.src || "");
    blocks.push({ ...block, image: { ...block.image, src } });
  }
  return { ...report, cover: { ...report.cover, logoSrc }, blocks };
}
