import type { Member, Script } from "./crm-store";

export const isGlobalScript = (script: Script) => script.scope === "global";

/** Scripts globaux (toute l'équipe) + scripts personnels de l'utilisateur. */
export function scriptsForViewer(
  scripts: Script[],
  viewer: Member | undefined,
) {
  if (!viewer) return [];
  return scripts.filter(
    (script) => isGlobalScript(script) || script.ownerId === viewer.id,
  );
}

/** Un global se gère par un manager/admin ; un personnel par son auteur. */
export function canManageScript(script: Script, viewer: Member | undefined) {
  if (!viewer) return false;
  return isGlobalScript(script)
    ? viewer.role === "admin"
    : script.ownerId === viewer.id;
}

// Presentation-only isolation for the local prototype, not an authorization boundary.
export function normalizeScriptOwners(scripts: Script[]) {
  // Historical shared scripts have no reliable author; retain them for the admin only.
  return scripts.map((script) => ({
    ...script,
    ownerId: script.ownerId || "m1",
  }));
}
