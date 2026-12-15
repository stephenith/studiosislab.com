import type { ProjectRole } from "./types";

export type ProjectAction = "view" | "edit" | "export" | "share" | "delete";

const ALLOWED: Record<ProjectRole, ProjectAction[]> = {
  owner: ["view", "edit", "export", "share", "delete"],
  editor: ["view", "edit", "export"],
  viewer: ["view", "export"],
};

export function roleAllows(role: ProjectRole | null | undefined, action: ProjectAction): boolean {
  if (!role) return false;
  return ALLOWED[role].includes(action);
}

export function saveDecision(
  role: ProjectRole | null | undefined,
  serverRevision: number,
  baseRevision: number
): "write" | "conflict" | "forbidden" {
  if (!roleAllows(role, "edit")) return "forbidden";
  if (serverRevision !== baseRevision) return "conflict";
  return "write";
}

export function maskEmail(email: string): string {
  const value = String(email || "").trim().toLowerCase();
  const at = value.indexOf("@");
  if (at <= 0) return "";
  const name = value.slice(0, at);
  const domain = value.slice(at + 1);
  const visible = name.slice(0, 1);
  return `${visible}***@${domain}`;
}

export function normalizeSearchQuery(input: string): { kind: "email" | "name" | "short"; value: string } {
  const value = String(input || "").trim().toLowerCase().replace(/\s+/g, " ");
  if (!value) return { kind: "short", value: "" };
  if (value.includes("@")) return { kind: "email", value };
  if (value.length < 3) return { kind: "short", value };
  return { kind: "name", value };
}

export function consumeSearchRate(
  timestamps: number[],
  now: number,
  limit = 20,
  windowMs = 60_000
): { ok: boolean; timestamps: number[] } {
  const recent = timestamps.filter((stamp) => now - stamp < windowMs).slice(-limit);
  if (recent.length >= limit) return { ok: false, timestamps: recent };
  return { ok: true, timestamps: [...recent, now] };
}

export function inviteRoleAllowed(role: string): role is "editor" | "viewer" {
  return role === "editor" || role === "viewer";
}
