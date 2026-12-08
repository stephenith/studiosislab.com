import { NextRequest, NextResponse } from "next/server";
import { adminAuth, adminDb } from "@/lib/firebaseAdmin";
import {
  bearerTokenFromHeader,
  decideSendEmailAccess,
  parseEsignDocumentId,
} from "@/lib/esignAccess";
import { sendEmail } from "@/lib/mail/sendEmail";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  try {
    const idToken = bearerTokenFromHeader(
      req.headers.get("authorization") || req.headers.get("Authorization")
    );
    if (!idToken) {
      return NextResponse.json(
        { ok: false, error: "Missing Authorization header" },
        { status: 401 }
      );
    }

    let callerUid = "";
    try {
      callerUid = (await adminAuth.verifyIdToken(idToken)).uid;
    } catch {
      return NextResponse.json(
        { ok: false, error: "Invalid or expired auth token" },
        { status: 401 }
      );
    }

    const body = (await req.json().catch(() => null)) as {
      toEmail?: unknown;
      documentLink?: unknown;
    } | null;
    const toEmail = typeof body?.toEmail === "string" ? body.toEmail.trim() : "";
    const documentLink = typeof body?.documentLink === "string" ? body.documentLink.trim() : "";
    if (!toEmail || !documentLink) {
      return NextResponse.json(
        { ok: false, error: "toEmail and documentLink are required" },
        { status: 400 }
      );
    }

    const documentId = parseEsignDocumentId(documentLink);
    let ownerUid: string | null = null;
    if (documentId) {
      const snap = await adminDb.collection("esign_documents").doc(documentId).get();
      const stored = snap.exists ? snap.data()?.ownerUid : null;
      ownerUid = typeof stored === "string" ? stored : null;
    }
    const decision = decideSendEmailAccess({
      callerUid,
      documentId,
      ownerUid,
    });
    if (!decision.ok) {
      return NextResponse.json(
        { ok: false, error: decision.error },
        { status: decision.status }
      );
    }

    await sendEmail({
      to: toEmail,
      subject: "Document Signature Request",
      html: `
        <h2>You have received a document for signature</h2>
        <p>Please click the link below to review and sign.</p>
        <a href="${documentLink}">Review &amp; Sign</a>
        <p>This link will open StudiosisLab secure signing page.</p>
      `,
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error(
      "esign send-email failed",
      error instanceof Error ? error.message : "unknown"
    );
    return NextResponse.json({ error: "Email failed" }, { status: 500 });
  }
}
