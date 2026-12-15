import { NextRequest, NextResponse } from "next/server";
import { changeMember, isUser, requireUser } from "@/lib/institutionProjects/server";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  const user = await requireUser(req);
  if (!isUser(user)) return user;
  const body = (await req.json().catch(() => ({}))) as { projectId?: string; targetUid?: string; role?: string | null };
  const role = body.role === null ? null : String(body.role || "");
  const result = await changeMember(user, String(body.projectId || ""), String(body.targetUid || ""), role);
  if ("error" in result && result.error) {
    return NextResponse.json({ ok: false, error: result.error }, { status: result.status || 400 });
  }
  return NextResponse.json({ ok: true, ...result });
}
