import { useEffect, useRef, useState } from "react";
import { useWorkspaceAuth } from "../components/WorkspaceAuth";
import { api } from "../api/client";
import { loadSpaces, type Space } from "../utils/workspaceSpaces";

export function useWorkspaceSpaces() {
  const { status } = useWorkspaceAuth();
  const token = status?.requestToken;
  const isGuest = status?.mode !== "workspace" && !status?.user;
  const [snapshot, setSnapshot] = useState<{
    revision: number;
    spaces: Space[];
  }>();
  const [spaceError, setSpaceError] = useState("");
  const latest = useRef<typeof snapshot>();
  const saving = useRef(false);

  useEffect(() => {
    if (isGuest) return;
    let active = true;
    const load = async () => {
      try {
        let remote = await api.getSpaces();
        if (!active) return;
        const marker = "folio.workspace.spaces.imported";
        let legacy: Space[] = [];
        if (!isGuest) {
          try {
            if (!localStorage.getItem(marker)) legacy = loadSpaces();
          } catch {
            // The account database still works when browser storage is unavailable.
          }
        }
        if (legacy.length) {
          try {
            remote = await api.saveSpaces(remote.revision, legacy, token, true);
            try {
              localStorage.setItem(marker, "1");
            } catch {
              /* Import can be safely retried. */
            }
          } catch {
            if (active)
              setSpaceError(
                "Could not sync spaces from this browser. Reload to retry.",
              );
            remote = await api.getSpaces();
          }
        }
        if (!active) return;
        latest.current = remote;
        setSnapshot(remote);
      } catch {
        if (active)
          setSpaceError("Could not load your spaces. Reload to retry.");
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [token, isGuest]);

  async function saveSpaces(change: Space[] | ((current: Space[]) => Space[])) {
    if (isGuest) return false;
    const current = typeof change === "function" ? latest.current : snapshot;
    if (saving.current || !current) {
      setSpaceError("Spaces are syncing. Try again in a moment.");
      return false;
    }
    saving.current = true;
    try {
      const next =
        typeof change === "function" ? change(current.spaces) : change;
      const result = await api.saveSpaces(current.revision, next, token);
      latest.current = result;
      setSnapshot(result);
      setSpaceError("");
      return true;
    } catch (error) {
      if (error instanceof Error && "status" in error && error.status === 409) {
        try {
          const current = await api.getSpaces();
          latest.current = current;
          setSnapshot(current);
          setSpaceError(
            "Spaces changed on another device. Review the latest version and try again.",
          );
        } catch {
          setSpaceError("Could not refresh spaces. Reload to retry.");
        }
      } else {
        setSpaceError("Could not save your spaces. Try again.");
      }
      return false;
    } finally {
      saving.current = false;
    }
  }

  return {
    spaces: isGuest ? [] : (snapshot?.spaces ?? []),
    saveSpaces,
    spaceError,
    setSpaceError,
  };
}
