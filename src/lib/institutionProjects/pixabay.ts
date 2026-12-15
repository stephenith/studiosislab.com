const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

/** HTTPS URLs on the Pixabay image hosts only. Rejects other sites and embedded credentials. */
export function pixabayImageUrl(value: string): URL | null {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;
  if (url.username || url.password) return null;
  const host = url.hostname.toLowerCase();
  if (host !== "pixabay.com" && host !== "cdn.pixabay.com") return null;
  return url;
}

export function sniffImageType(bytes: Uint8Array, header: string): "image/jpeg" | "image/png" | "image/webp" | "image/gif" | null {
  const declared = header.split(";")[0]?.trim().toLowerCase() || "";
  if (declared === "image/jpg") return "image/jpeg";
  if (declared === "image/jpeg" || declared === "image/png" || declared === "image/webp" || declared === "image/gif") {
    return declared;
  }
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "image/png";
  if (bytes.length >= 6 && bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46) return "image/gif";
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "image/webp";
  }
  return null;
}

export async function downloadPixabayImage(start: string): Promise<{ bytes: Uint8Array; contentType: string }> {
  let current = pixabayImageUrl(start);
  if (!current) throw new Error("unsupported");
  for (let hop = 0; hop < 3; hop += 1) {
    const response = await fetch(current, { redirect: "manual", cache: "no-store" });
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location) throw new Error("unsupported");
      const next = pixabayImageUrl(new URL(location, current).toString());
      if (!next) throw new Error("unsupported");
      current = next;
      continue;
    }
    if (response.status === 429) throw new Error("rate_limit");
    if (!response.ok) throw new Error("unavailable");
    const advertised = Number(response.headers.get("content-length") || 0);
    if (advertised > MAX_IMAGE_BYTES) throw new Error("too-large");
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.byteLength > MAX_IMAGE_BYTES) throw new Error("too-large");
    const contentType = sniffImageType(bytes, response.headers.get("content-type") || "");
    if (!contentType) throw new Error("unsupported");
    return { bytes, contentType };
  }
  throw new Error("unsupported");
}
