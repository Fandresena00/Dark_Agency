"use client";

import { PageHead } from "@/components/PageHead";
import { computePayroll } from "@/lib/commission";
import { useCrm } from "@/lib/crm-store";
import { Crown } from "lucide-react";

export default function ClassementPage() {
  const { sales, members, me } = useCrm();
  const rows = computePayroll(
    members
      .filter((member) => member.role === "agent")
      .map((member) => {
        const memberSales = sales.filter((sale) => sale.agentId === member.id);
        return {
          id: member.id,
          name: member.name,
          count: memberSales.length,
          total: memberSales.reduce((sum, sale) => sum + sale.amount, 0),
        };
      }),
  );

  return (
    <div>
      <PageHead
        title="Classement"
        sub="Podium, commissions et salaires des agents"
      />
      <div className="space-y-8 p-8">
        <div className="grid gap-4 sm:grid-cols-3">
          {rows.slice(0, 3).map((row, index) => (
            <div
              key={row.id}
              className="relative rounded-2xl border bg-card p-6 text-center"
            >
              {index === 0 && (
                <Crown className="mx-auto mb-2 h-7 w-7 text-primary" />
              )}
              <p className="text-xs text-muted-foreground">#{index + 1}</p>
              <p className="mt-2 font-semibold">{row.name}</p>
              <p className="font-display text-2xl font-bold text-primary">
                {row.total}€
              </p>
            </div>
          ))}
        </div>
        <div className="overflow-hidden rounded-xl border">
          <table className="w-full text-sm">
            <thead className="bg-secondary text-left text-muted-foreground">
              <tr>
                <th className="p-3">#</th>
                <th>Agent</th>
                <th>Ventes</th>
                <th>CA</th>
                <th>Commission</th>
                <th>Bonus</th>
                <th className="pr-3 text-right">Salaire</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr
                  key={row.id}
                  className={`border-t ${row.id === me?.id ? "bg-primary/10" : ""}`}
                >
                  <td className="p-3 font-bold">{row.rank}</td>
                  <td>{row.name}</td>
                  <td>{row.count}</td>
                  <td>{row.total}€</td>
                  <td>
                    {row.commission}€ ({row.rate}%)
                  </td>
                  <td>
                    {row.bonus}€ ({row.bonusRate}%)
                  </td>
                  <td className="pr-3 text-right font-bold text-primary">
                    {row.salary}€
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
