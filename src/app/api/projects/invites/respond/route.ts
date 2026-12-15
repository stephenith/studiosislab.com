import { NextRequest, NextResponse } from "next/server";
import { isUser, requireUser, respondToInvite } from "@/lib/institutionProjects/server";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  const user = await requireUser(req);
  if (!isUser(user)) return user;
  const body = (await req.json().catch(() => ({}))) as { inviteId?: string; action?: string };
  const action = body.action === "accept" ? "accept" : body.action === "decline" ? "decline" : null;
  if (!action) return NextResponse.json({ ok: false, error: "Accept or decline the invitation." }, { status: 400 });
  const result = await respondToInvite(user, String(body.inviteId || ""), action);
  if ("error" in result && result.error) {
    return NextResponse.json({ ok: false, error: result.error }, { status: result.status || 400 });
  }
  return NextResponse.json({ ok: true, ...result });
}
