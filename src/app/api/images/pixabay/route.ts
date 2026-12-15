import { NextRequest, NextResponse } from "next/server";
import { downloadPixabayImage } from "@/lib/institutionProjects/pixabay";

export const runtime = "nodejs";

/** Copy one Pixabay image onto our side. Other hosts are rejected. */
export async function POST(req: NextRequest) {
  let url = "";
  try {
    const body = (await req.json()) as { url?: unknown };
    url = typeof body.url === "string" ? body.url : "";
  } catch {
    return NextResponse.json({ error: "unsupported" }, { status: 400 });
  }
  if (!url) return NextResponse.json({ error: "unsupported" }, { status: 400 });
  try {
    const image = await downloadPixabayImage(url);
    const dataUrl = `data:${image.contentType};base64,${Buffer.from(image.bytes).toString("base64")}`;
    return NextResponse.json({ dataUrl, contentType: image.contentType });
  } catch (error) {
    const reason = error instanceof Error ? error.message : "unavailable";
    if (reason === "rate_limit") return NextResponse.json({ error: "rate_limit" }, { status: 429 });
    if (reason === "too-large") return NextResponse.json({ error: "too-large" }, { status: 413 });
    if (reason === "unsupported") return NextResponse.json({ error: "unsupported" }, { status: 400 });
    return NextResponse.json({ error: "unavailable" }, { status: 503 });
  }
}
