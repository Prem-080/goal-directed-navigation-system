export type Space = {
  id: string;
  name: string;
  description?: string;
  sources: string[];
};
export const spacesKey = "folio.workspace.spaces";

export function loadSpaces(): Space[] {
  try {
    const entries: unknown = JSON.parse(
      localStorage.getItem(spacesKey) || "[]",
    );
    if (!Array.isArray(entries)) return [];
    return entries.filter(
      (space): space is Space =>
        typeof space?.id === "string" &&
        typeof space?.name === "string" &&
        (space.description === undefined ||
          typeof space.description === "string") &&
        Array.isArray(space.sources) &&
        space.sources.every((id: unknown) => typeof id === "string"),
    );
  } catch {
    return [];
  }
}
