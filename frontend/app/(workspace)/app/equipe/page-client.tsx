"use client";

import { PageHead } from "@/components/PageHead";
import { getUsers, type ManagedUser } from "@/lib/auth";
import { useCrm } from "@/lib/crm-store";
import { useEffect, useState } from "react";

const ROLE_LABELS = {
  SUPER_ADMIN: "Super administrateur",
  ADMIN: "Administrateur",
  MANAGER: "Manager",
  CHATTEUR: "Chatteur",
  VIRTUAL_ASSISTANT: "Assistant virtuel",
} as const;

export default function EquipePage() {
  const { me, authLoading, authRole } = useCrm();
  const [members, setMembers] = useState<ManagedUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (authLoading || (authRole !== "ADMIN" && authRole !== "SUPER_ADMIN"))
      return;
    let active = true;
    void getUsers()
      .then((users) => {
        if (active) setMembers(users);
      })
      .catch((failure: unknown) => {
        if (active)
          setError(
            failure instanceof Error
              ? failure.message
              : "Impossible de charger l’équipe.",
          );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [authLoading, authRole]);

  if (authLoading) return null;
  if (me?.role !== "admin")
    return (
      <p className="p-8 text-muted-foreground">Réservé aux administrateurs.</p>
    );
  return (
    <div>
      <PageHead title="Équipe" sub="Membres et rôles" />
      <div className="grid gap-4 p-8 md:grid-cols-2">
        {loading && (
          <p className="text-sm text-muted-foreground">
            Chargement de l’équipe…
          </p>
        )}
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        {!loading &&
          !error &&
          members.map((member) => (
            <article key={member.id} className="rounded-xl border bg-card p-5">
              <p className="font-semibold">{member.name || member.username}</p>
              <p className="text-sm text-muted-foreground">
                {ROLE_LABELS[member.role]} ·{" "}
                {member.isActive ? "Actif" : "Désactivé"}
              </p>
            </article>
          ))}
        {!loading && !error && !members.length && (
          <p className="text-sm text-muted-foreground">
            Aucun membre enregistré.
          </p>
        )}
      </div>
    </div>
  );
}
