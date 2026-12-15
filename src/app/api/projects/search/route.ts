import { NextRequest, NextResponse } from "next/server";
import { isUser, requireUser, searchDirectory } from "@/lib/institutionProjects/server";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  const user = await requireUser(req);
  if (!isUser(user)) return user;
  const body = (await req.json().catch(() => ({}))) as { query?: string };
  const result = await searchDirectory(user, String(body.query || ""));
  if ("error" in result && result.error) {
    return NextResponse.json({ ok: false, error: result.error }, { status: result.status || 400 });
  }
  return NextResponse.json({ ok: true, results: result.results });
}
