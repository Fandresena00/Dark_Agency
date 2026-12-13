"use client";

import { PageHead } from "@/components/PageHead";
import { computePayroll } from "@/lib/commission";
import { useCrm } from "@/lib/crm-store";

export default function ComptaPage() {
  const { sales, members, me } = useCrm();
  if (me?.role !== "admin")
    return (
      <p className="p-8 text-muted-foreground">Réservé aux administrateurs.</p>
    );
  const total = sales.reduce((sum, sale) => sum + sale.amount, 0);
  const salaries = computePayroll(
    members
      .filter((member) => member.role === "agent")
      .map((member) => ({
        id: member.id,
        total: sales
          .filter((sale) => sale.agentId === member.id)
          .reduce((sum, sale) => sum + sale.amount, 0),
      })),
  ).reduce((sum, result) => sum + result.salary, 0);
  const name = (id: string) =>
    members.find((member) => member.id === id)?.name ?? "—";

  return (
    <div>
      <PageHead
        title="Comptabilité"
        sub="Ventes, salaires agents et net agence"
      />
      <div className="space-y-6 p-8">
        <div className="grid gap-4 sm:grid-cols-3">
          {[
            ["Brut", total],
            ["Salaires agents", Math.round(salaries * 100) / 100],
            ["Net agence", Math.round((total - salaries) * 100) / 100],
          ].map(([label, value]) => (
            <div key={label} className="rounded-xl border bg-card p-5">
              <p className="text-xs text-muted-foreground">{label}</p>
              <p className="font-display text-2xl font-bold text-primary">
                {value}€
              </p>
            </div>
          ))}
        </div>
        <div className="overflow-hidden rounded-xl border">
          <table className="w-full text-sm">
            <thead className="bg-secondary text-left text-muted-foreground">
              <tr>
                <th className="p-3">Date</th>
                <th>Fan</th>
                <th>Article</th>
                <th>Agent</th>
                <th className="pr-3 text-right">Montant</th>
              </tr>
            </thead>
            <tbody>
              {sales.map((sale) => (
                <tr key={sale.id} className="border-t">
                  <td className="p-3">
                    {new Date(sale.at).toLocaleString("fr-FR", {
                      dateStyle: "short",
                      timeStyle: "short",
                    })}
                  </td>
                  <td>{sale.fan}</td>
                  <td>{sale.label}</td>
                  <td>{name(sale.agentId)}</td>
                  <td className="pr-3 text-right text-primary">
                    {sale.amount}€
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
