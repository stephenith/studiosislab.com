"use client";

import { useEffect, useState } from "react";
import { projectApi } from "@/lib/institutionProjects/clientApi";
import { readDiscoverability } from "@/lib/institutionProjects/store";
import type { ProjectRole } from "@/lib/institutionProjects/types";
import { useAuth } from "@/lib/useAuth";

type Person = { uid: string; displayName: string; emailMasked: string };
type Member = { role: ProjectRole; name: string };

const button =
  "rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm font-medium text-zinc-800 hover:bg-zinc-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-600 disabled:opacity-50";

export default function ShareDialog({
  projectId,
  members,
  onClose,
  onChanged,
}: {
  projectId: string;
  members: Record<string, Member>;
  onClose: () => void;
  onChanged: () => void;
}) {
  const { user } = useAuth();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Person[]>([]);
  const [role, setRole] = useState<"editor" | "viewer">("editor");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [discoverable, setDiscoverable] = useState(false);
  const [institutionLabel, setInstitutionLabel] = useState("");

  useEffect(() => {
    if (!user) return;
    void readDiscoverability(user.uid).then((directory) => {
      setDiscoverable(directory.discoverable);
      setInstitutionLabel(directory.institutionLabel);
    });
  }, [user]);

  async function saveDiscoverability(next: boolean, label: string) {
    setDiscoverable(next);
    setInstitutionLabel(label);
    try {
      await projectApi("/api/projects/directory", { discoverable: next, institutionLabel: label });
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not update discoverability.");
    }
  }

  useEffect(() => {
    const value = query.trim();
    if (value.length < 3) {
      setResults([]);
      return;
    }
    const timer = window.setTimeout(() => {
      setBusy(true);
      projectApi<{ results: Person[] }>("/api/projects/search", { query: value })
        .then((payload) => {
          setResults(payload.results || []);
          setMessage(payload.results?.length ? "" : "No matching classmate. They must opt in, and an email search needs the full address.");
        })
        .catch((error: unknown) => {
          setResults([]);
          setMessage(error instanceof Error ? error.message : "Search failed.");
        })
        .finally(() => setBusy(false));
    }, 350);
    return () => window.clearTimeout(timer);
  }, [query]);

  async function invite(person: Person) {
    setBusy(true);
    setMessage("");
    try {
      await projectApi("/api/projects/invites", { projectId, toUid: person.uid, role });
      setMessage(`Invitation sent to ${person.displayName}.`);
      setResults([]);
      setQuery("");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not send the invitation.");
    } finally {
      setBusy(false);
    }
  }

  async function updateMember(uid: string, next: "editor" | "viewer" | null) {
    setBusy(true);
    setMessage("");
    try {
      await projectApi("/api/projects/members", { projectId, targetUid: uid, role: next });
      onChanged();
      setMessage(next ? "Access updated." : "Access removed.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not change access.");
    } finally {
      setBusy(false);
    }
  }

  const people = Object.entries(members);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-zinc-900/40 p-3 sm:items-center" role="presentation" onClick={onClose}>
      <div
        role="dialog"
        aria-labelledby="share-project-title"
        className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-5 shadow-xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <h2 id="share-project-title" className="text-lg font-semibold text-zinc-900">
            Share project
          </h2>
          <button type="button" className={button} onClick={onClose}>
            Close
          </button>
        </div>
        <p className="mt-2 text-sm text-zinc-600">
          Invite a registered student who has chosen to be found. A Google email does not prove institution membership.
        </p>
        <label className="mt-4 block text-sm font-medium text-zinc-800" htmlFor="share-search">
          Search by name or full email
        </label>
        <input
          id="share-search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          className="mt-1 w-full rounded-xl border border-zinc-300 px-3 py-2 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-600"
          placeholder="At least 3 letters, or the full email"
        />
        <fieldset className="mt-3">
          <legend className="text-sm font-medium text-zinc-800">Role</legend>
          <div className="mt-2 flex gap-3 text-sm">
            <label className="inline-flex items-center gap-2">
              <input type="radio" name="share-role" checked={role === "editor"} onChange={() => setRole("editor")} />
              Editor
            </label>
            <label className="inline-flex items-center gap-2">
              <input type="radio" name="share-role" checked={role === "viewer"} onChange={() => setRole("viewer")} />
              Viewer
            </label>
          </div>
        </fieldset>
        <ul className="mt-3 space-y-2">
          {results.map((person) => (
            <li key={person.uid} className="flex items-center justify-between gap-3 rounded-xl border border-zinc-200 px-3 py-2">
              <span>
                <span className="block text-sm font-medium text-zinc-900">{person.displayName}</span>
                <span className="block text-xs text-zinc-500">{person.emailMasked}</span>
              </span>
              <button type="button" className={button} disabled={busy} onClick={() => void invite(person)}>
                Invite
              </button>
            </li>
          ))}
        </ul>
        <h3 className="mt-5 text-sm font-medium text-zinc-800">People with access</h3>
        <ul className="mt-2 space-y-2">
          {people.map(([uid, member]) => (
            <li key={uid} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-200 px-3 py-2">
              <span className="text-sm text-zinc-900">
                {member.name} · {member.role}
              </span>
              {member.role === "owner" ? null : (
                <span className="flex gap-2">
                  <button type="button" className={button} disabled={busy} onClick={() => void updateMember(uid, member.role === "editor" ? "viewer" : "editor")}>
                    Make {member.role === "editor" ? "viewer" : "editor"}
                  </button>
                  <button type="button" className={button} disabled={busy} onClick={() => void updateMember(uid, null)}>
                    Remove
                  </button>
                </span>
              )}
            </li>
          ))}
        </ul>
        <div className="mt-5 border-t border-zinc-200 pt-4">
          <h3 className="text-sm font-medium text-zinc-800">Let classmates find you</h3>
          <p className="mt-1 text-sm text-zinc-600">
            Off unless you turn it on. Other signed-in students can then search your name or email. It does not verify enrolment.
          </p>
          <label className="mt-3 flex items-center gap-2 text-sm text-zinc-800">
            <input
              type="checkbox"
              checked={discoverable}
              onChange={(event) => void saveDiscoverability(event.target.checked, institutionLabel)}
            />
            Allow name and email search
          </label>
          <label className="mt-3 block text-sm text-zinc-700" htmlFor="share-institution-label">
            Institution label, optional and not checked
            <input
              id="share-institution-label"
              value={institutionLabel}
              onChange={(event) => setInstitutionLabel(event.target.value)}
              onBlur={() => void saveDiscoverability(discoverable, institutionLabel)}
              className="mt-1 w-full rounded-xl border border-zinc-300 px-3 py-2 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-600"
            />
          </label>
        </div>
        {message ? <p className="mt-3 text-sm text-zinc-700">{message}</p> : null}
      </div>
    </div>
  );
}
