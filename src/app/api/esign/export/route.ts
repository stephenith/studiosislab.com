import { NextRequest } from "next/server";
import { adminAuth } from "@/lib/firebaseAdmin";
import {
  buildSignedPdf,
  safeEsignExportFailure,
  type SignaturePlacement,
} from "@/lib/esignSignatureImage";
import {
  bearerTokenFromHeader,
  decideEsignReadAccess,
  inviteSecretFromSearchParams,
} from "@/lib/esignAccess";
import { loadEsignAgreementAccess, readEsignOriginalFile } from "@/lib/esignDocumentBytes";

export const runtime = "nodejs";

export type ExportPlacement = SignaturePlacement;

export type ExportBody = {
  documentId: string;
  placements: ExportPlacement[];
  invite?: string;
};

async function callerUid(req: NextRequest): Promise<{ uid: string } | Response> {
  const idToken = bearerTokenFromHeader(
    req.headers.get("authorization") || req.headers.get("Authorization")
  );
  if (!idToken) {
    return new Response(JSON.stringify({ ok: false, error: "Missing Authorization header" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }
  try {
    const decoded = await adminAuth.verifyIdToken(idToken);
    return { uid: decoded.uid };
  } catch {
    return new Response(JSON.stringify({ ok: false, error: "Invalid or expired auth token" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    });
  }
}

export async function POST(req: NextRequest) {
  try {
    const caller = await callerUid(req);
    if (caller instanceof Response) return caller;

    const body = (await req.json()) as ExportBody;
    const documentId = typeof body.documentId === "string" ? body.documentId.trim() : "";
    const placements = body.placements;

    if (!documentId || !Array.isArray(placements)) {
      return new Response(
        JSON.stringify({ ok: false, error: "Missing documentId or placements" }),
        { status: 400, headers: { "Content-Type": "application/json" } }
      );
    }

    const agreement = await loadEsignAgreementAccess(documentId);
    if (!agreement.ok) {
      return new Response(JSON.stringify({ ok: false, error: agreement.error }), {
        status: agreement.status,
        headers: { "Content-Type": "application/json" },
      });
    }

    const decision = decideEsignReadAccess({
      callerUid: caller.uid,
      ownerUid: agreement.ownerUid,
      inviteSecret:
        (typeof body.invite === "string" && body.invite.trim()) ||
        inviteSecretFromSearchParams(req.nextUrl.searchParams),
      invites: agreement.invites,
      now: new Date(),
    });
    if (!decision.ok) {
      return new Response(JSON.stringify({ ok: false, error: decision.error }), {
        status: decision.status,
        headers: { "Content-Type": "application/json" },
      });
    }

    const original = await readEsignOriginalFile(documentId);
    if (!original.ok) {
      return new Response(JSON.stringify({ ok: false, error: original.error }), {
        status: original.status,
        headers: { "Content-Type": "application/json" },
      });
    }
    if (!original.contentType.includes("pdf")) {
      return new Response(
        JSON.stringify({
          ok: false,
          error: "Original file is not a PDF; export currently supports PDF only.",
        }),
        { status: 415, headers: { "Content-Type": "application/json" } }
      );
    }

    const signedBytes = await buildSignedPdf(original.bytes, placements);
    return new Response(Buffer.from(signedBytes), {
      status: 200,
      headers: { "Content-Type": "application/pdf" },
    });
  } catch (error: unknown) {
    const failure = safeEsignExportFailure(error);
    console.error("esign export error", { reason: failure.reason });
    return new Response(JSON.stringify({ ok: false, error: failure.clientMessage }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
}
