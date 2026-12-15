"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/useAuth";
import { projectApi } from "@/lib/institutionProjects/clientApi";
import {
  listAccessibleProjects,
  listProjectInvites,
  readDiscoverability,
  type ProjectInvite,
  type StoredProject,
} from "@/lib/institutionProjects/store";
import { INSTITUTION_TEMPLATES } from "@/lib/institutionProjects/templates";
import type { ProjectRole } from "@/lib/institutionProjects/types";
import ProjectShell from "./ProjectShell";

function roleLabel(role: ProjectRole) {
  if (role === "owner") return "Owner";
  if (role === "editor") return "Editor";
  return "Viewer";
}

function when(date: Date | null) {
  if (!date) return "Not saved yet";
  return date.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

function explain(error: unknown) {
  const message = error instanceof Error ? error.message : "Could not load projects.";
  if (message.toLowerCase().includes("permission") || message.toLowerCase().includes("insufficient")) {
    return "Saved projects are unavailable until the Institution Projects Firestore rules are deployed.";
  }
  return message;
}

function CoverCard({ project }: { project: StoredProject }) {
  return (
    <div className="aspect-[210/297] rounded-md border border-zinc-200 bg-white p-3 text-center shadow-sm">
      <p className="line-clamp-2 text-[10px] font-semibold uppercase tracking-wide text-zinc-500">
        {project.cover.institution || "Institution"}
      </p>
      <p className="mt-3 line-clamp-3 text-xs font-semibold text-zinc-900">{project.cover.projectTitle || project.title}</p>
      <p className="mt-3 line-clamp-2 text-[10px] text-zinc-500">{project.cover.studentName || "Student"}</p>
    </div>
  );
}

export default function ProjectsDashboard() {
  const { user, authReady, signInWithGoogle } = useAuth();
  const router = useRouter();
  const [projects, setProjects] = useState<StoredProject[]>([]);
  const [incoming, setIncoming] = useState<ProjectInvite[]>([]);
  const [outgoing, setOutgoing] = useState<ProjectInvite[]>([]);
  const [discoverable, setDiscoverable] = useState(false);
  const [institutionLabel, setInstitutionLabel] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError("");
    try {
      const [rows, received, sent, directory] = await Promise.all([
        listAccessibleProjects(user.uid),
        listProjectInvites(user.uid, "incomingInvites"),
        listProjectInvites(user.uid, "outgoingInvites"),
        readDiscoverability(user.uid),
      ]);
      setProjects(rows);
      setIncoming(received.filter((invite) => invite.status === "pending"));
      setOutgoing(sent);
      setDiscoverable(directory.discoverable);
      setInstitutionLabel(directory.institutionLabel);
    } catch (loadError) {
      setError(explain(loadError));
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (!authReady || !user) return;
    void load();
  }, [authReady, user, load]);

  async function respond(inviteId: string, action: "accept" | "decline") {
    setNotice("");
    try {
      await projectApi("/api/projects/invites/respond", { inviteId, action });
      setNotice(action === "accept" ? "Invitation accepted." : "Invitation declined.");
      await load();
    } catch (actionError) {
      setNotice(actionError instanceof Error ? actionError.message : "Could not update the invitation.");
    }
  }

  async function cancel(inviteId: string) {
    setNotice("");
    try {
      await projectApi("/api/projects/invites", { action: "cancel", inviteId });
      setNotice("Invitation cancelled.");
      await load();
    } catch (actionError) {
      setNotice(actionError instanceof Error ? actionError.message : "Could not cancel the invitation.");
    }
  }

  async function removeProject(project: StoredProject) {
    if (!window.confirm(`Delete “${project.title}”? This cannot be undone.`)) return;
    try {
      await projectApi("/api/projects/delete", { projectId: project.id });
      await load();
    } catch (actionError) {
      setNotice(actionError instanceof Error ? actionError.message : "Could not delete the project.");
    }
  }

  async function saveDiscoverability(next: boolean, label = institutionLabel) {
    setDiscoverable(next);
    setInstitutionLabel(label);
    try {
      await projectApi("/api/projects/directory", { discoverable: next, institutionLabel: label });
    } catch (actionError) {
      setNotice(actionError instanceof Error ? actionError.message : "Could not update discoverability.");
    }
  }

  const sharedWithMe = projects.filter((project) => project.role !== "owner");
  const sharedByMe = projects.filter((project) => project.role === "owner" && project.memberUids.length > 1);
  const pendingOutgoing = outgoing.filter((invite) => invite.status === "pending");

  return (
    <ProjectShell>
      <div className="pb-16">
        <div className="flex flex-col gap-4 border-b border-zinc-200 pb-6 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="font-heading text-3xl font-semibold tracking-tight text-zinc-900">Institution Projects</h1>
            <p className="mt-2 max-w-xl text-sm leading-6 text-zinc-600">
              Create, save, and share academic project reports. Projects stay private until you invite someone.
            </p>
          </div>
          <Link
            href="/projects/new?template=blank"
            className="inline-flex items-center justify-center rounded-xl bg-[#338D11] px-4 py-3 text-sm font-medium text-white hover:bg-[#2C7A0E] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-600"
          >
            Create New Project
          </Link>
        </div>

        {!authReady ? <p className="mt-6 text-sm text-zinc-600">Loading your account…</p> : null}
        {authReady && !user ? (
          <div className="mt-6 rounded-2xl border border-zinc-200 bg-zinc-50 p-4">
            <p className="text-sm text-zinc-700">Sign in with Google before a project can be saved. You can still open a template and edit it on this device.</p>
            <button
              type="button"
              className="mt-3 rounded-xl bg-[#338D11] px-4 py-2 text-sm font-medium text-white hover:bg-[#2C7A0E] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-600"
              onClick={() => void signInWithGoogle()}
            >
              Sign in with Google
            </button>
          </div>
        ) : null}
        {error ? <p className="mt-4 text-sm text-red-700">{error}</p> : null}
        {notice ? <p className="mt-4 text-sm text-zinc-700">{notice}</p> : null}
        {loading ? <p className="mt-4 text-sm text-zinc-600">Loading projects…</p> : null}

        <section className="mt-8" aria-labelledby="recent-projects">
          <h2 id="recent-projects" className="text-lg font-semibold text-zinc-900">
            Recent Projects
          </h2>
          {user && projects.length === 0 && !loading ? (
            <p className="mt-3 rounded-2xl border border-dashed border-zinc-300 p-4 text-sm text-zinc-600">
              No saved projects yet. Create one from a template below.
            </p>
          ) : null}
          {!user ? <p className="mt-3 text-sm text-zinc-600">Sign in to see projects saved to your account.</p> : null}
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {projects.map((project) => (
              <article key={project.id} className="rounded-2xl border border-zinc-200 bg-white p-3 shadow-sm">
                <CoverCard project={project} />
                <h3 className="mt-3 text-sm font-semibold text-zinc-900">{project.title}</h3>
                <p className="mt-1 text-xs text-zinc-500">
                  Updated {when(project.updatedAt)} · {roleLabel(project.role)}
                </p>
                <div className="mt-3 flex gap-2">
                  <button
                    type="button"
                    className="rounded-xl bg-[#338D11] px-3 py-2 text-sm font-medium text-white hover:bg-[#2C7A0E] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-600"
                    onClick={() => router.push(`/projects/${project.id}`)}
                  >
                    Open project
                  </button>
                  {project.role === "owner" ? (
                    <button
                      type="button"
                      className="rounded-xl border border-zinc-200 px-3 py-2 text-sm text-zinc-700 hover:bg-zinc-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-600"
                      onClick={() => void removeProject(project)}
                    >
                      Delete
                    </button>
                  ) : null}
                </div>
              </article>
            ))}
          </div>
        </section>

        <section className="mt-10" aria-labelledby="shared-projects">
          <h2 id="shared-projects" className="text-lg font-semibold text-zinc-900">
            Shared Projects
          </h2>
          <div className="mt-4 grid gap-4 lg:grid-cols-3">
            <div className="rounded-2xl border border-zinc-200 p-4">
              <h3 className="text-sm font-semibold text-zinc-900">Shared with me</h3>
              {sharedWithMe.length === 0 ? <p className="mt-2 text-sm text-zinc-600">Nothing shared with you yet.</p> : null}
              <ul className="mt-3 space-y-3">
                {sharedWithMe.map((project) => (
                  <li key={project.id}>
                    <Link href={`/projects/${project.id}`} className="text-sm font-medium text-[#14532d] underline-offset-2 hover:underline">
                      {project.title}
                    </Link>
                    <p className="text-xs text-zinc-500">{roleLabel(project.role)}</p>
                  </li>
                ))}
              </ul>
            </div>
            <div className="rounded-2xl border border-zinc-200 p-4">
              <h3 className="text-sm font-semibold text-zinc-900">Shared by me</h3>
              {sharedByMe.length === 0 ? <p className="mt-2 text-sm text-zinc-600">You have not shared a project yet.</p> : null}
              <ul className="mt-3 space-y-3">
                {sharedByMe.map((project) => (
                  <li key={project.id} className="text-sm text-zinc-800">
                    {project.title}
                    <p className="text-xs text-zinc-500">{project.memberUids.length - 1} classmate{project.memberUids.length === 2 ? "" : "s"}</p>
                  </li>
                ))}
              </ul>
            </div>
            <div className="rounded-2xl border border-zinc-200 p-4">
              <h3 className="text-sm font-semibold text-zinc-900">Pending invitations</h3>
              {incoming.length === 0 && pendingOutgoing.length === 0 ? (
                <p className="mt-2 text-sm text-zinc-600">No pending invitations.</p>
              ) : null}
              <ul className="mt-3 space-y-3">
                {incoming.map((invite) => (
                  <li key={invite.inviteId} className="text-sm text-zinc-800">
                    <p>
                      {invite.fromName} invited you to {invite.projectTitle} as {invite.role}.
                    </p>
                    <div className="mt-2 flex gap-2">
                      <button type="button" className="rounded-lg bg-[#338D11] px-2 py-1 text-xs font-medium text-white" onClick={() => void respond(invite.inviteId, "accept")}>
                        Accept
                      </button>
                      <button type="button" className="rounded-lg border border-zinc-200 px-2 py-1 text-xs" onClick={() => void respond(invite.inviteId, "decline")}>
                        Decline
                      </button>
                    </div>
                  </li>
                ))}
                {pendingOutgoing.map((invite) => (
                  <li key={invite.inviteId} className="text-sm text-zinc-800">
                    <p>
                      Waiting for {invite.toName} to join {invite.projectTitle} as {invite.role}.
                    </p>
                    <button type="button" className="mt-2 rounded-lg border border-zinc-200 px-2 py-1 text-xs" onClick={() => void cancel(invite.inviteId)}>
                      Cancel
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {user ? (
          <section className="mt-10 rounded-2xl border border-zinc-200 p-4" aria-labelledby="find-me">
            <h2 id="find-me" className="text-sm font-semibold text-zinc-900">
              Let classmates find you
            </h2>
            <p className="mt-1 text-sm text-zinc-600">
              Off by default. Turning this on lets other signed-in students search your name or email. It does not verify enrolment.
            </p>
            <label className="mt-3 flex items-center gap-2 text-sm text-zinc-800">
              <input
                type="checkbox"
                checked={discoverable}
                onChange={(event) => void saveDiscoverability(event.target.checked)}
              />
              Allow name and email search
            </label>
            <label className="mt-3 block text-sm text-zinc-700" htmlFor="institution-label">
              Institution label, optional and not checked
              <input
                id="institution-label"
                value={institutionLabel}
                onChange={(event) => setInstitutionLabel(event.target.value)}
                onBlur={() => void saveDiscoverability(discoverable, institutionLabel)}
                className="mt-1 w-full max-w-md rounded-xl border border-zinc-300 px-3 py-2"
              />
            </label>
          </section>
        ) : null}

        <section className="mt-10" aria-labelledby="project-templates">
          <h2 id="project-templates" className="text-lg font-semibold text-zinc-900">
            Project Templates
          </h2>
          <p className="mt-1 text-sm text-zinc-600">Choosing a template starts a separate project. Later edits do not change the template.</p>
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {INSTITUTION_TEMPLATES.map((template) => (
              <Link
                key={template.id}
                href={`/projects/new?template=${template.id}`}
                className="rounded-2xl border border-zinc-200 bg-white p-4 hover:border-[#338D11] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-600"
              >
                <p className="text-xs font-medium uppercase tracking-wide text-[#338D11]">{template.category}</p>
                <h3 className="mt-1 text-base font-semibold text-zinc-900">{template.title}</h3>
                <p className="mt-1 text-sm text-zinc-600">{template.description}</p>
              </Link>
            ))}
          </div>
        </section>
      </div>
    </ProjectShell>
  );
}
