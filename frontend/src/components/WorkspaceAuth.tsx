import { lazy, createContext, useContext, useEffect, useState } from "react";
import type { ReactNode } from "react";
import { Outlet, useNavigate } from "react-router-dom";

import { PageSkeleton } from "./PageSkeleton";

const GuestWorkspace = lazy(() =>
  import("../pages/GuestWorkspace").then((module) => ({
    default: module.GuestWorkspace,
  })),
);

type Status = {
  mode: "workspace" | "google" | "unavailable";
  requestToken?: string | null;
  user: { email: string; name: string } | null;
};
const Auth = createContext<{
  status?: Status;
  failed: boolean;
  signOut: () => Promise<void>;
}>({ failed: false, signOut: async () => {} });
export const useWorkspaceAuth = () => useContext(Auth);

export function WorkspaceAuth({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>();
  const [failed, setFailed] = useState(false);
  const navigate = useNavigate();
  useEffect(() => {
    const controller = new AbortController();
    void fetch("/api/auth/status", {
      signal: controller.signal,
      cache: "no-store",
    })
      .then(async (response) => {
        if (!response.ok) throw new Error("Access check failed.");
        setStatus(await response.json());
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, []);

  async function signOut() {
    const response = await fetch("/api/auth/logout", {
      method: "POST",
      cache: "no-store",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ requestToken: status?.requestToken }),
    });
    if (!response.ok) throw new Error("Could not sign out.");
    setStatus({ mode: "google", user: null });
    navigate("/", { replace: true });
  }

  return (
    <Auth.Provider value={{ status, failed, signOut }}>
      {children}
    </Auth.Provider>
  );
}

export function RequireWorkspace() {
  const { status, failed } = useWorkspaceAuth();
  if (failed)
    return (
      <main className="mx-auto max-w-md space-y-3 p-8 text-sm">
        <p role="alert">Could not check workspace access.</p>
        <button
          type="button"
          className="rounded-lg border border-neutral-200 px-3 py-2"
          onClick={() => window.location.reload()}
        >
          Try again
        </button>
      </main>
    );
  if (!status) return <PageSkeleton />;
  if (status.mode !== "workspace" && !status.user) return <GuestWorkspace />;
  return <Outlet />;
}

