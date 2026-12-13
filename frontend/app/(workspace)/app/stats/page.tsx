"use client";

import { PageHead } from "@/components/PageHead";
import { tierRate } from "@/lib/commission";
import { useCrm } from "@/lib/crm-store";

export default function StatsPage() {
  const { sales, conversations, members, me } = useCrm();
  const mySales =
    me?.role === "admin"
      ? sales
      : sales.filter((sale) => sale.agentId === me?.id);
  const total = mySales.reduce((sum, sale) => sum + sale.amount, 0);
  const sent = conversations
    .flatMap((conversation) => conversation.messages)
    .filter((message) => message.from === "agent").length;
  const kpis: Array<[string, string | number]> = [
    ["Chiffre d'affaires", `${total}€`],
    ["Ventes", mySales.length],
    [
      "Panier moyen",
      `${mySales.length ? Math.round(total / mySales.length) : 0}€`,
    ],
    ["Messages envoyés", sent],
  ];
  if (me?.role === "agent")
    kpis.push(["Taux de commission", `${tierRate(total)} %`]);

  return (
    <div>
      <PageHead
        title="Statistiques"
        sub={
          me?.role === "admin" ? "Vue globale de l'agence" : "Tes performances"
        }
      />
      <div className="grid gap-4 p-8 sm:grid-cols-2 lg:grid-cols-4">
        {kpis.map(([label, value]) => (
          <div key={label} className="rounded-xl border bg-card p-5">
            <p className="text-xs text-muted-foreground">{label}</p>
            <p className="mt-1 font-display text-2xl font-bold text-primary">
              {value}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}
