/**
 * Pure E-sign authorization decisions.
 * Routes load Firestore records and pass them here. No Firebase, mail, or network.
 */

export type EsignInviteAccess = {
  token?: string | null;
  status?: string | null;
  recipientUid?: string | null;
  expiresAt?: Date | null;
};

export type EsignAccessDenial = {
  ok: false;
  status: 400 | 401 | 403 | 410;
  error: string;
};

export function bearerTokenFromHeader(header: string | null | undefined): string | null {
  if (!header || !header.startsWith("Bearer ")) return null;
  const value = header.slice("Bearer ".length).trim();
  return value || null;
}

export function inviteSecretFromSearchParams(params: {
  get(name: string): string | null;
}): string | null {
  const invite = params.get("invite")?.trim();
  if (invite) return invite;
  const token = params.get("token")?.trim();
  return token || null;
}

export function inviteExpired(invite: EsignInviteAccess, now: Date): boolean {
  if (!invite.expiresAt) return false;
  return now.getTime() > invite.expiresAt.getTime();
}

/**
 * Owner access is the signed-in Firebase uid stored on the agreement.
 * Recipient access is that same signed-in user plus an invite that belongs
 * to this agreement. A document id by itself is never enough.
 */
export function decideEsignReadAccess(input: {
  callerUid: string | null;
  ownerUid: string | null;
  inviteSecret: string | null;
  invites: EsignInviteAccess[];
  now: Date;
}): { ok: true; role: "owner" | "recipient" } | EsignAccessDenial {
  if (!input.callerUid) {
    return { ok: false, status: 401, error: "Missing Authorization header" };
  }
  if (input.ownerUid && input.callerUid === input.ownerUid) {
    return { ok: true, role: "owner" };
  }
  const secret = input.inviteSecret?.trim() || "";
  if (!secret) {
    return {
      ok: false,
      status: 403,
      error: "You are not allowed to access this agreement",
    };
  }
  const invite = input.invites.find((row) => row.token && row.token === secret);
  if (!invite) {
    return {
      ok: false,
      status: 403,
      error: "You are not allowed to access this agreement",
    };
  }
  if (invite.recipientUid && invite.recipientUid !== input.callerUid) {
    return {
      ok: false,
      status: 403,
      error: "You are not allowed to access this agreement",
    };
  }
  if (invite.status !== "completed" && inviteExpired(invite, input.now)) {
    return { ok: false, status: 410, error: "Invite has expired" };
  }
  return { ok: true, role: "recipient" };
}

/**
 * Completion is recipient-only. An expired invite cannot be completed.
 * A second completion of an already completed invite is acknowledged and
 * does not start another signing.
 */
export function decideInviteCompletion(input: {
  callerUid: string | null;
  presentedToken: string | null;
  invite: EsignInviteAccess | null;
  now: Date;
}): { ok: true; alreadyCompleted: boolean } | EsignAccessDenial {
  if (!input.callerUid) {
    return { ok: false, status: 401, error: "Missing Authorization header" };
  }
  const presented = input.presentedToken?.trim() || "";
  if (!input.invite || !presented || input.invite.token !== presented) {
    return { ok: false, status: 403, error: "Invite not found" };
  }
  if (input.invite.recipientUid && input.invite.recipientUid !== input.callerUid) {
    return {
      ok: false,
      status: 403,
      error: "You are not allowed to complete this invite",
    };
  }
  if (input.invite.status === "completed") {
    return { ok: true, alreadyCompleted: true };
  }
  if (inviteExpired(input.invite, input.now)) {
    return { ok: false, status: 410, error: "Invite has expired" };
  }
  return { ok: true, alreadyCompleted: false };
}

export function parseEsignDocumentId(link: string | null | undefined): string | null {
  if (!link || typeof link !== "string") return null;
  let url: URL;
  try {
    url = new URL(link, "https://studiosis.local");
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  const fromQuery = url.searchParams.get("documentId")?.trim();
  if (fromQuery) return fromQuery;
  const parts = url.pathname.split("/").filter(Boolean);
  const esignIndex = parts.indexOf("esign");
  const next = esignIndex >= 0 ? parts[esignIndex + 1] : "";
  if (!next || next === "download" || next === "export" || next === "invite") return null;
  try {
    return decodeURIComponent(next);
  } catch {
    return null;
  }
}

export function decideSendEmailAccess(input: {
  callerUid: string | null;
  documentId: string | null;
  ownerUid: string | null;
}): { ok: true } | EsignAccessDenial {
  if (!input.callerUid) {
    return { ok: false, status: 401, error: "Missing Authorization header" };
  }
  if (!input.documentId) {
    return {
      ok: false,
      status: 400,
      error: "A document link for an agreement you own is required",
    };
  }
  if (!input.ownerUid || input.callerUid !== input.ownerUid) {
    return {
      ok: false,
      status: 403,
      error: "You are not allowed to email this agreement",
    };
  }
  return { ok: true };
}

/** The public test mailbox is refused on production deployments. */
export function testEmailIsPubliclyCallable(env: {
  NODE_ENV?: string;
  VERCEL_ENV?: string;
}): boolean {
  return env.NODE_ENV !== "production" && env.VERCEL_ENV !== "production";
}
