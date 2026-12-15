"use client";

import Link from "next/link";
import { useCallback, useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/useAuth";
import { projectApi } from "@/lib/institutionProjects/clientApi";
import {
  listAccessibleProjects,
  listProjectInvites,
  type ProjectInvite,
  type StoredProject,
} from "@/lib/institutionProjects/store";
import { INSTITUTION_LISTINGS, templatesForListing } from "@/lib/institutionProjects/templates";
import type { ProjectRole } from "@/lib/institutionProjects/types";
import ProjectShell from "./ProjectShell";

const primary =
  "inline-flex items-center justify-center rounded-xl bg-[#338D11] px-3 py-2 text-sm font-medium text-white hover:bg-[#2C7A0E] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-600";
const quiet =
  "inline-flex items-center justify-center rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-700 hover:bg-zinc-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-600";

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

function sharedBy(project: StoredProject) {
  return project.memberProfiles[project.ownerUid]?.name || "The project owner";
}

function CoverThumb({ project }: { project: StoredProject }) {
  return (
    <div className="flex h-20 w-16 shrink-0 flex-col justify-between rounded-lg border border-zinc-200 bg-zinc-50 p-1.5 text-center">
      <p className="line-clamp-2 text-[8px] font-semibold uppercase leading-tight tracking-wide text-zinc-500">
        {project.cover.institution || "Report"}
      </p>
      <p className="line-clamp-3 text-[9px] font-semibold leading-tight text-zinc-800">{project.cover.projectTitle || project.title}</p>
    </div>
  );
}

export default function ProjectsDashboard() {
  const { user, authReady, signInWithGoogle } = useAuth();
  const router = useRouter();
  const [projects, setProjects] = useState<StoredProject[]>([]);
  const [incoming, setIncoming] = useState<ProjectInvite[]>([]);
  const [outgoing, setOutgoing] = useState<ProjectInvite[]>([]);
  const [institutionId, setInstitutionId] = useState(INSTITUTION_LISTINGS[0]?.id || "");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError("");
    try {
      const [rows, received, sent] = await Promise.all([
        listAccessibleProjects(user.uid),
        listProjectInvites(user.uid, "incomingInvites"),
        listProjectInvites(user.uid, "outgoingInvites"),
      ]);
      setProjects(rows);
      setIncoming(received.filter((invite) => invite.status === "pending"));
      setOutgoing(sent);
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

  const recent = projects.filter((project) => project.role === "owner");
  const sharedWithMe = projects.filter((project) => project.role !== "owner");
  const sharedByMe = recent.filter((project) => project.memberUids.length > 1);
  const pendingOutgoing = outgoing.filter((invite) => invite.status === "pending");
  const listing = INSTITUTION_LISTINGS.find((item) => item.id === institutionId) || INSTITUTION_LISTINGS[0];
  const templates = templatesForListing(listing?.id);

  return (
    <ProjectShell>
      <div className="pb-16">
        <div className="flex flex-col gap-4 border-b border-zinc-400 pb-6 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="font-heading text-3xl font-semibold tracking-tight text-zinc-900">Institution Projects</h1>
            <p className="mt-2 max-w-xl text-sm leading-6 text-zinc-600">
              Create, save, and share academic project reports. Projects stay private until you invite someone.
            </p>
          </div>
          <Link href="/projects/new?template=blank" className={`${primary} px-4 py-3`}>
            Create New Project
          </Link>
        </div>

        {!authReady ? <p className="mt-6 text-sm text-zinc-600">Loading your account…</p> : null}
        {authReady && !user ? (
          <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-zinc-700">Sign in with Google before a project can be saved. You can still open a template and edit it on this device.</p>
            <button type="button" className={primary} onClick={() => void signInWithGoogle()}>
              Sign in with Google
            </button>
          </div>
        ) : null}
        {error ? <p className="mt-4 text-sm text-red-700">{error}</p> : null}
        {notice ? <p className="mt-4 text-sm text-zinc-700">{notice}</p> : null}
        {loading ? <p className="mt-4 text-sm text-zinc-600">Loading projects…</p> : null}

        <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1.7fr)_1px_minmax(16rem,1fr)] lg:gap-0">
          <section className="lg:pr-8" aria-labelledby="recent-projects">
            <h2 id="recent-projects" className="text-lg font-semibold text-zinc-900">
              Recent Projects
            </h2>
            {user && recent.length === 0 && !loading ? (
              <p className="mt-3 text-sm text-zinc-600">No recent projects yet. Create your first project.</p>
            ) : null}
            {!user ? <p className="mt-3 text-sm text-zinc-600">Sign in to see projects saved to your account.</p> : null}
            <ul className="mt-4 space-y-3">
              {recent.map((project) => (
                <li key={project.id}>
                  <article className="flex gap-3 rounded-2xl border border-zinc-200 bg-white p-3 shadow-sm">
                    <CoverThumb project={project} />
                    <div className="min-w-0 flex-1">
                      <h3 className="truncate text-sm font-semibold text-zinc-900">{project.title}</h3>
                      <p className="mt-1 text-xs text-zinc-500">
                        Updated {when(project.updatedAt)} · {roleLabel(project.role)}
                      </p>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <button type="button" className={primary} onClick={() => router.push(`/projects/${project.id}`)}>
                          Open project
                        </button>
                        <button type="button" className={quiet} onClick={() => void removeProject(project)}>
                          Delete
                        </button>
                      </div>
                    </div>
                  </article>
                </li>
              ))}
            </ul>
          </section>

          <div className="hidden bg-zinc-300 lg:block" aria-hidden="true" />

          <section className="border-t border-zinc-300 pt-8 lg:border-t-0 lg:pt-0 lg:pl-8" aria-labelledby="shared-with-me">
            <h2 id="shared-with-me" className="text-lg font-semibold text-zinc-900">
              Shared with me
            </h2>
            {user && sharedWithMe.length === 0 && !loading ? (
              <p className="mt-3 text-sm text-zinc-600">No projects have been shared with you yet.</p>
            ) : null}
            {!user ? <p className="mt-3 text-sm text-zinc-600">Sign in to see projects shared with you.</p> : null}
            <ul className="mt-4 space-y-3">
              {sharedWithMe.map((project) => (
                <li key={project.id} className="rounded-2xl border border-zinc-200 bg-white p-3 shadow-sm">
                  <h3 className="text-sm font-semibold text-zinc-900">{project.title}</h3>
                  <p className="mt-1 text-xs text-zinc-500">
                    Shared by {sharedBy(project)} · {when(project.updatedAt)} · {roleLabel(project.role)}
                  </p>
                  <button type="button" className={`${primary} mt-3`} onClick={() => router.push(`/projects/${project.id}`)}>
                    Open project
                  </button>
                </li>
              ))}
            </ul>

            {incoming.length > 0 || pendingOutgoing.length > 0 ? (
              <div className="mt-6">
                <h3 className="text-sm font-semibold text-zinc-900">Invitations</h3>
                <ul className="mt-3 space-y-3">
                  {incoming.map((invite) => (
                    <li key={invite.inviteId} className="text-sm text-zinc-800">
                      <p>
                        {invite.fromName} invited you to {invite.projectTitle} as {invite.role}.
                      </p>
                      <div className="mt-2 flex gap-2">
                        <button type="button" className={primary} onClick={() => void respond(invite.inviteId, "accept")}>
                          Accept
                        </button>
                        <button type="button" className={quiet} onClick={() => void respond(invite.inviteId, "decline")}>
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
                      <button type="button" className={`${quiet} mt-2`} onClick={() => void cancel(invite.inviteId)}>
                        Cancel
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            {sharedByMe.length > 0 ? (
              <div className="mt-6">
                <h3 className="text-sm font-semibold text-zinc-900">Shared by you</h3>
                <ul className="mt-2 space-y-2">
                  {sharedByMe.map((project) => (
                    <li key={project.id}>
                      <Link
                        href={`/projects/${project.id}`}
                        className="text-sm font-medium text-zinc-900 underline-offset-2 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-600"
                      >
                        {project.title}
                      </Link>
                      <p className="text-xs text-zinc-500">
                        {project.memberUids.length - 1} classmate{project.memberUids.length === 2 ? "" : "s"} · open the project to change access
                      </p>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </section>
        </div>

        <section className="mt-10 border-t border-zinc-300 pt-8" aria-labelledby="institution-templates">
          <h2 id="institution-templates" className="text-lg font-semibold text-zinc-900">
            Institution Project Templates
          </h2>
          <p className="mt-1 max-w-2xl text-sm text-zinc-600">
            Select a school or college, then choose a template. A new project opens for you to edit. The template itself does not change.
          </p>
          <label className="mt-4 block max-w-md text-sm font-medium text-zinc-800" htmlFor="institution-select">
            School or college
            <select
              id="institution-select"
              value={listing?.id || ""}
              onChange={(event) => setInstitutionId(event.target.value)}
              className="mt-1 w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm font-normal text-zinc-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-600"
            >
              {INSTITUTION_LISTINGS.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.sample ? `${item.name} — sample, not an official listing` : item.name}
                </option>
              ))}
            </select>
          </label>
          {listing?.sample ? <p className="mt-2 max-w-2xl text-sm text-zinc-600">{listing.note}</p> : null}
          <ul className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {templates.map((template) => (
              <li key={template.id}>
                <Link
                  href={`/projects/new?template=${template.id}`}
                  className="block rounded-2xl border border-zinc-200 bg-white p-4 hover:border-zinc-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-600"
                >
                  <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">{template.category}</p>
                  <h3 className="mt-1 text-base font-semibold text-zinc-900">{template.title}</h3>
                  <p className="mt-1 text-sm text-zinc-600">{template.description}</p>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <section className="mt-10 border-t border-zinc-300 pt-8" aria-labelledby="list-institution">
          <h2 id="list-institution" className="text-lg font-semibold text-zinc-900">
            Want your institution&apos;s project templates listed?
          </h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-zinc-600">
            Schools and colleges can request free template listings on StudiosisLab. Contact our team and we’ll get back to you.
          </p>
          <a
            href="mailto:business@studiosis.in"
            className="mt-3 inline-flex text-sm font-medium text-[#14532d] underline-offset-2 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-600"
          >
            business@studiosis.in
          </a>
        </section>
      </div>
    </ProjectShell>
  );
}
