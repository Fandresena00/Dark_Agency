"use client";

import { PageHead } from "@/components/PageHead";
import { useCrm } from "@/lib/crm-store";

export default function EquipePage() {
  const { members, me } = useCrm();
  if (me?.role !== "admin")
    return (
      <p className="p-8 text-muted-foreground">Réservé aux administrateurs.</p>
    );
  return (
    <div>
      <PageHead title="Équipe" sub="Membres et rôles" />
      <div className="grid gap-4 p-8 md:grid-cols-2">
        {members
          .filter((member) => !member.removed)
          .map((member) => (
            <article key={member.id} className="rounded-xl border bg-card p-5">
              <p className="font-semibold">{member.name}</p>
              <p className="text-sm text-muted-foreground">
                {member.role === "admin" ? "Administrateur" : "Agent"}
              </p>
            </article>
          ))}
      </div>
    </div>
  );
}
