import { NextRequest, NextResponse } from "next/server";
import { isUser, requireUser, setDiscoverability } from "@/lib/institutionProjects/server";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  const user = await requireUser(req);
  if (!isUser(user)) return user;
  const body = (await req.json().catch(() => ({}))) as { discoverable?: boolean; institutionLabel?: string };
  const saved = await setDiscoverability(user, Boolean(body.discoverable), String(body.institutionLabel || ""));
  return NextResponse.json({ ok: true, ...saved });
}
