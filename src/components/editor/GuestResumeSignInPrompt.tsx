"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/lib/useAuth";
import { adoptGuestAssets } from "@/lib/localAssets";

const EDIT_EVENT = "slb:guest-resume-edited";
const DISMISS_KEY = "slb:guest-resume-signin-dismissed";

export function noteGuestResumeEdit(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(EDIT_EVENT));
}

export function GuestResumeSignInPrompt() {
  const { user, signInWithGoogle } = useAuth();
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user?.uid) return;
    void adoptGuestAssets(user.uid);
  }, [user?.uid]);

  useEffect(() => {
    const onEdit = () => {
      try {
        if (window.sessionStorage.getItem(DISMISS_KEY) === "1") return;
      } catch {
        /* session storage can be blocked; still offer the prompt once */
      }
      setVisible(true);
    };
    window.addEventListener(EDIT_EVENT, onEdit);
    return () => window.removeEventListener(EDIT_EVENT, onEdit);
  }, []);

  if (user || !visible) return null;

  const dismiss = () => {
    try {
      window.sessionStorage.setItem(DISMISS_KEY, "1");
    } catch {
      /* dismissal still hides the prompt for this mount */
    }
    setVisible(false);
  };

  return (
    <div
      className="pointer-events-none fixed inset-x-0 top-[4.25rem] z-40 flex justify-center px-3"
      role="region"
      aria-label="Save this resume"
    >
      <div className="pointer-events-auto flex w-full max-w-lg flex-col gap-3 rounded-2xl border border-zinc-200 bg-white p-4 text-zinc-900 shadow-lg">
        <div className="flex items-start justify-between gap-3">
          <p className="text-sm leading-snug">
            Sign in with Google to save this resume and open it on your other devices. You can keep editing without an account.
          </p>
          <button
            type="button"
            onClick={dismiss}
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-zinc-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-600"
            aria-label="Close sign-in prompt"
          >
            ×
          </button>
        </div>
        {error ? <p className="text-sm text-amber-800">{error}</p> : null}
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setBusy(true);
              setError(null);
              void signInWithGoogle()
                .catch(() => {
                  setError("Google sign-in didn't finish. You can keep editing.");
                })
                .finally(() => setBusy(false));
            }}
            className="inline-flex h-11 items-center rounded-xl bg-zinc-900 px-4 text-sm font-medium text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-600 disabled:opacity-60"
          >
            {busy ? "Opening Google…" : "Sign in to save"}
          </button>
          <button
            type="button"
            onClick={dismiss}
            className="inline-flex h-11 items-center rounded-xl px-3 text-sm text-zinc-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-600"
          >
            Keep editing
          </button>
        </div>
      </div>
    </div>
  );
}
