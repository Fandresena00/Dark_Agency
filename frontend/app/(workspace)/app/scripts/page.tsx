"use client";

import { PageHead } from "@/components/PageHead";
import { useCrm } from "@/lib/crm-store";

export default function ScriptsPage() {
  const { scripts, me } = useCrm();
  const visible =
    me?.role === "admin"
      ? scripts
      : scripts.filter((script) => script.ownerId === me?.id);
  return (
    <div>
      <PageHead title="Scripts" sub="Réponses et scripts enregistrés" />
      <div className="grid gap-4 p-8 md:grid-cols-2">
        {visible.map((script) => (
          <article key={script.id} className="rounded-xl border bg-card p-5">
            <h2 className="font-semibold">{script.title}</h2>
            <p className="mt-2 whitespace-pre-wrap text-sm text-muted-foreground">
              {script.text}
            </p>
          </article>
        ))}
      </div>
    </div>
  );
}
