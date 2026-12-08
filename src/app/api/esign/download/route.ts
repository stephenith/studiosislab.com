import { NextRequest, NextResponse } from "next/server";
import { adminAuth } from "@/lib/firebaseAdmin";
import {
  bearerTokenFromHeader,
  decideEsignReadAccess,
  inviteSecretFromSearchParams,
} from "@/lib/esignAccess";
import { loadEsignAgreementAccess, readEsignFinalPdf, readEsignOriginalFile } from "@/lib/esignDocumentBytes";

export const runtime = "nodejs";

async function callerUid(req: NextRequest): Promise<{ uid: string } | NextResponse> {
  const idToken = bearerTokenFromHeader(
    req.headers.get("authorization") || req.headers.get("Authorization")
  );
  if (!idToken) {
    return NextResponse.json(
      { ok: false, error: "Missing Authorization header" },
      { status: 401 }
    );
  }
  try {
    const decoded = await adminAuth.verifyIdToken(idToken);
    return { uid: decoded.uid };
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid or expired auth token" },
      { status: 401 }
    );
  }
}

export async function GET(req: NextRequest) {
  try {
    const caller = await callerUid(req);
    if (caller instanceof NextResponse) return caller;

    const { searchParams } = new URL(req.url);
    const documentId = searchParams.get("documentId")?.trim() || "";
    if (!documentId) {
      return NextResponse.json(
        { ok: false, error: "Missing documentId" },
        { status: 400 }
      );
    }

    const agreement = await loadEsignAgreementAccess(documentId);
    if (!agreement.ok) {
      return NextResponse.json(
        { ok: false, error: agreement.error },
        { status: agreement.status }
      );
    }

    const decision = decideEsignReadAccess({
      callerUid: caller.uid,
      ownerUid: agreement.ownerUid,
      inviteSecret: inviteSecretFromSearchParams(searchParams),
      invites: agreement.invites,
      now: new Date(),
    });
    if (!decision.ok) {
      return NextResponse.json(
        { ok: false, error: decision.error },
        { status: decision.status }
      );
    }

    if (searchParams.get("final") === "1") {
      const finalPdf = await readEsignFinalPdf(documentId);
      if (!finalPdf.ok) {
        return NextResponse.json(
          { ok: false, error: finalPdf.error },
          { status: finalPdf.status }
        );
      }
      return new NextResponse(Buffer.from(finalPdf.bytes), {
        status: 200,
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `inline; filename="esign-final-${documentId}.pdf"`,
        },
      });
    }

    const original = await readEsignOriginalFile(documentId);
    if (!original.ok) {
      return NextResponse.json(
        { ok: false, error: original.error },
        { status: original.status }
      );
    }
    const extension = original.contentType.includes("pdf")
      ? ".pdf"
      : original.contentType.includes("openxmlformats")
        ? ".docx"
        : ".doc";
    return new NextResponse(Buffer.from(original.bytes), {
      status: 200,
      headers: {
        "Content-Type": original.contentType,
        "Content-Disposition": `inline; filename="esign-${documentId}${extension}"`,
      },
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Failed to download file";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
