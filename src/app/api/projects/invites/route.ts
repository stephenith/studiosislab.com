import { NextRequest, NextResponse } from "next/server";
import { cancelInvite, createInvite, isUser, requireUser } from "@/lib/institutionProjects/server";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  const user = await requireUser(req);
  if (!isUser(user)) return user;
  const body = (await req.json().catch(() => ({}))) as {
    action?: string;
    projectId?: string;
    toUid?: string;
    role?: string;
    inviteId?: string;
  };
  const result =
    body.action === "cancel"
      ? await cancelInvite(user, String(body.inviteId || ""))
      : await createInvite(user, String(body.projectId || ""), String(body.toUid || ""), String(body.role || ""));
  if ("error" in result && result.error) {
    return NextResponse.json({ ok: false, error: result.error }, { status: result.status || 400 });
  }
  return NextResponse.json({ ok: true, ...result });
}
