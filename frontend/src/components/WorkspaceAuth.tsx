import { GuestWorkspace } from "../pages/GuestWorkspace";
import { createContext, useContext, useEffect, useState } from "react";
import type { ReactNode } from "react";
import { Navigate, Outlet, useLocation, useNavigate } from "react-router-dom";

type Status = {
  mode: "workspace" | "google" | "unavailable";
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
    const response = await fetch("/api/auth/logout", { method: "POST" });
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
  const location = useLocation();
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
  if (!status)
    return (
      <main role="status" className="p-8 text-center text-sm">
        Checking workspace access…
      </main>
    );
  if (status.mode !== "workspace" && !status.user) {
    if (location.pathname === "/") return <GuestWorkspace />;
    return (
      <Navigate
        to="/login"
        state={{ next: location.pathname + location.search + location.hash }}
        replace
      />
    );
  }
  return <Outlet />;
}
