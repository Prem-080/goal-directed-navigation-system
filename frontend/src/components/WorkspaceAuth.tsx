import {
  Fragment,
  createContext,
  useContext,
  useEffect,
  useState,
} from "react";
import type { ReactNode } from "react";
import { Outlet, useNavigate } from "react-router-dom";

import { getGuestSessionId, setGuestSessionId } from "../api/client";
import { PageSkeleton } from "./PageSkeleton";

function createGuestSessionId(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}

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
        const nextStatus: Status = await response.json();
        if (nextStatus.mode !== "workspace" && !nextStatus.user) {
          setGuestSessionId(getGuestSessionId() || createGuestSessionId());
        } else {
          setGuestSessionId(null);
        }
        setStatus(nextStatus);
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!status || status.mode === "workspace" || status.user) return;
    const handleUnload = () => {
      const guestId = getGuestSessionId();
      if (!guestId) return;
      void fetch("/api/guest/reset", {
        method: "POST",
        headers: { "X-Guest-Session": guestId },
        keepalive: true,
      }).catch(() => {});
    };
    const handleRestore = (event: PageTransitionEvent) => {
      if (event.persisted) window.location.reload();
    };
    window.addEventListener("pagehide", handleUnload);
    window.addEventListener("pageshow", handleRestore);
    return () => {
      window.removeEventListener("pagehide", handleUnload);
      window.removeEventListener("pageshow", handleRestore);
    };
  }, [status]);

  async function signOut() {
    const response = await fetch("/api/auth/logout", {
      method: "POST",
      cache: "no-store",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ requestToken: status?.requestToken }),
    });
    if (!response.ok) throw new Error("Could not sign out.");
    setGuestSessionId(createGuestSessionId());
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
  return (
    <Fragment key={getGuestSessionId() ?? "account"}>
      <Outlet />
    </Fragment>
  );
}
