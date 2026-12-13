import type { Member, Script } from "./crm-store";

// Presentation-only isolation for the local prototype, not an authorization boundary.
export function scriptsForViewer(scripts: Script[], viewer: Member | undefined) {
  if (!viewer) return [];
  return scripts.filter((script) => viewer.role === "admin" || script.ownerId === viewer.id);
}

export function normalizeScriptOwners(scripts: Script[]) {
  // Historical shared scripts have no reliable author; retain them for the admin only.
  return scripts.map((script) => ({ ...script, ownerId: script.ownerId || "m1" }));
}