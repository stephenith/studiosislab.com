import { NextRequest, NextResponse } from "next/server";
import { deleteOwnedProject, isUser, requireUser } from "@/lib/institutionProjects/server";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  const user = await requireUser(req);
  if (!isUser(user)) return user;
  const body = (await req.json().catch(() => ({}))) as { projectId?: string };
  const result = await deleteOwnedProject(user, String(body.projectId || ""));
  if ("error" in result && result.error) {
    return NextResponse.json({ ok: false, error: result.error }, { status: result.status || 400 });
  }
  return NextResponse.json({ ok: true, ...result });
}
