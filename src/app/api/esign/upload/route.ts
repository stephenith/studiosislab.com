import { NextResponse } from "next/server";

export const runtime = "nodejs";

/**
 * Disabled. No application caller remains.
 * New agreements use /api/esign/init-upload, a signed upload, and
 * /api/esign/finalize-upload, which already require a Google ID token.
 * This route no longer accepts a file or writes to Storage.
 */
export async function POST() {
  return NextResponse.json(
    {
      ok: false,
      error: "This upload route is disabled. Use the signed upload flow.",
    },
    { status: 410 }
  );
}
