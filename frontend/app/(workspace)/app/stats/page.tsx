"use client";

import { PageHead } from "@/components/PageHead";
import { tierRate } from "@/lib/commission";
import { Avatar, eur } from "@/lib/crm-parts";
import { useCrm } from "@/lib/crm-store";
import {
  Period,
  PERIODS,
  Point,
  previousPeriodNow,
  seriesFor,
} from "@/lib/stats";

import { cn } from "@/lib/utils";
import { paymentWeek } from "@/lib/wallet";
import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import { useState, type ReactNode } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

const BRAND = "#3d8bff";
const MUTED = "oklch(0.68 0.03 255)";
const GRID = "oklch(0.26 0.02 260)";
const TICK_EVERY: Record<Period, number> = {
  day: 2,
  week: 0,
  month: 3,
  year: 0,
};

function ChartTip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: ReadonlyArray<{ payload?: unknown }>;
}) {
  const point = payload?.[0]?.payload as Point | undefined;
  if (!active || !point) return null;
  return (
    <div className="rounded-lg border bg-popover px-3 py-2 text-xs shadow-xl">
      <p className="mb-1 text-muted-foreground capitalize">{point.full}</p>
      <p className="font-display text-base font-bold text-primary">
        {eur(point.total)}
      </p>
      <p className="text-muted-foreground">
        {point.count} vente{point.count > 1 ? "s" : ""}
      </p>
    </div>
  );
}

function Delta({
  current,
  previous,
  label,
}: {
  current: number;
  previous: number;
  label: string;
}) {
  if (previous <= 0)
    return <p className="mt-2 text-xs text-muted-foreground">{label}</p>;
  const pct = ((current - previous) / previous) * 100;
  const up = pct >= 0;
  const Icon = up ? ArrowUpRight : ArrowDownRight;
  return (
    <p className="mt-2 flex items-center gap-1 text-xs text-muted-foreground">
      <span
        className={cn(
          "flex items-center font-medium",
          up ? "text-emerald-400" : "text-red-400",
        )}
      >
        <Icon className="h-3.5 w-3.5" />
        {Math.abs(pct).toLocaleString("fr-FR", { maximumFractionDigits: 0 })} %
      </span>
      {label}
    </p>
  );
}

export default function StatsPage() {
  const { sales, conversations, members, me } = useCrm();
  const isAdmin = me?.role === "admin";
  const agents = members.filter((m) => m.role === "agent");

  const [period, setPeriod] = useState<Period>("week");
  const [agentId, setAgentId] = useState("all");
  const [now] = useState(() => Date.now());

  // Admin/manager : toute la plateforme, ou un chatteur. Chatteur : uniquement ses ventes.
  const subjectId = isAdmin
    ? agentId === "all"
      ? undefined
      : agentId
    : me?.id;
  const scoped = subjectId
    ? sales.filter((s) => s.agentId === subjectId)
    : sales;

  const cur = seriesFor(scoped, period, now);
  const prev = seriesFor(scoped, period, previousPeriodNow(period, now));

  const sent = conversations
    .filter((c) => !subjectId || c.assignedTo === subjectId)
    .flatMap((c) => c.messages)
    .filter(
      (m) => m.from === "agent" && m.at >= cur.start && m.at < cur.end,
    ).length;
  const prevSent = conversations
    .filter((c) => !subjectId || c.assignedTo === subjectId)
    .flatMap((c) => c.messages)
    .filter(
      (m) => m.from === "agent" && m.at >= prev.start && m.at < prev.end,
    ).length;

  const basket = cur.count ? cur.total / cur.count : 0;
  const prevBasket = prev.count ? prev.total / prev.count : 0;
  const compare = PERIODS.find((p) => p.key === period)!.compare;

  const weekStart = paymentWeek(now).start;
  const weekTotal = (id: string) =>
    sales
      .filter((s) => s.agentId === id && s.at >= weekStart && s.at <= now)
      .reduce((sum, s) => sum + s.amount, 0);

  const rankingRows = agents.map((a) => {
    const mine = sales.filter(
      (s) => s.agentId === a.id && s.at >= cur.start && s.at < cur.end,
    );
    return {
      agent: a,
      total: mine.reduce((sum, s) => sum + s.amount, 0),
      count: mine.length,
    };
  });
  const rankingTotal = rankingRows.reduce((sum, r) => sum + r.total, 0);
  const ranking = rankingRows
    .map((r) => ({
      ...r,
      share: rankingTotal ? (r.total / rankingTotal) * 100 : 0,
    }))
    .sort((a, b) => b.total - a.total);

  const subjectName = isAdmin
    ? agentId === "all"
      ? "Toute la plateforme"
      : (agents.find((a) => a.id === agentId)?.name ?? "")
    : "Tes performances";

  const kpis: { label: string; value: string; node: ReactNode }[] = [
    {
      label: "Chiffre d'affaires",
      value: eur(cur.total),
      node: <Delta current={cur.total} previous={prev.total} label={compare} />,
    },
    {
      label: "Ventes",
      value: String(cur.count),
      node: <Delta current={cur.count} previous={prev.count} label={compare} />,
    },
    {
      label: "Panier moyen",
      value: eur(Math.round(basket)),
      node: <Delta current={basket} previous={prevBasket} label={compare} />,
    },
    {
      label: "Messages envoyés",
      value: String(sent),
      node: <Delta current={sent} previous={prevSent} label={compare} />,
    },
  ];
  if (subjectId) {
    const rate = tierRate(weekTotal(subjectId));
    kpis.push({
      label: "Taux de commission",
      value: `${rate} %`,
      node: (
        <p className="mt-2 text-xs text-muted-foreground">
          Semaine de paie en cours
        </p>
      ),
    });
  }

  return (
    <div className="h-full overflow-auto">
      <PageHead
        title="Statistiques"
        sub={isAdmin ? `Vue globale · ${subjectName}` : "Tes performances"}
      >
        <div className="flex flex-wrap items-center gap-3">
          {isAdmin && (
            <select
              value={agentId}
              onChange={(e) => setAgentId(e.target.value)}
              aria-label="Filtrer par chatteur"
              className="h-10 rounded-lg border bg-card px-3 text-sm outline-none focus:border-primary/60"
            >
              <option value="all">Toute la plateforme</option>
              {agents.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          )}
          <div
            className="flex rounded-lg bg-secondary p-0.5"
            role="tablist"
            aria-label="Période"
          >
            {PERIODS.map((p) => (
              <button
                key={p.key}
                role="tab"
                aria-selected={period === p.key}
                onClick={() => setPeriod(p.key)}
                className={cn(
                  "rounded-md px-3.5 py-1.5 text-sm transition-colors",
                  period === p.key
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>
      </PageHead>

      <div className="space-y-6 p-8">
        <div
          className={cn(
            "grid gap-4 sm:grid-cols-2",
            kpis.length === 5 ? "lg:grid-cols-5" : "lg:grid-cols-4",
          )}
        >
          {kpis.map((k) => (
            <div key={k.label} className="rounded-2xl border bg-card p-5">
              <p className="text-xs text-muted-foreground">{k.label}</p>
              <p className="font-display mt-1 text-2xl font-bold text-primary tabular-nums">
                {k.value}
              </p>
              {k.node}
            </div>
          ))}
        </div>

        <section className="rounded-2xl border bg-card p-6">
          <div className="mb-4 flex items-baseline justify-between">
            <h2 className="font-semibold">
              Ventes ·{" "}
              {
                {
                  day: "aujourd'hui",
                  week: "7 derniers jours",
                  month: "30 derniers jours",
                  year: "12 derniers mois",
                }[period]
              }
            </h2>
            <p className="text-xs text-muted-foreground">{subjectName}</p>
          </div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={cur.points}
                margin={{ top: 8, right: 8, left: -8, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="revenue" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={BRAND} stopOpacity={0.35} />
                    <stop offset="100%" stopColor={BRAND} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  stroke={GRID}
                  strokeDasharray="3 6"
                  vertical={false}
                />
                <XAxis
                  dataKey="label"
                  interval={TICK_EVERY[period]}
                  tick={{ fill: MUTED, fontSize: 12 }}
                  tickLine={false}
                  axisLine={false}
                  dy={6}
                />
                <YAxis
                  tick={{ fill: MUTED, fontSize: 12 }}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(v: number) => `${v} €`}
                  width={64}
                />
                <Tooltip
                  content={(p) => <ChartTip {...p} />}
                  cursor={{ stroke: BRAND, strokeOpacity: 0.3 }}
                />
                <Area
                  type="monotone"
                  dataKey="total"
                  stroke={BRAND}
                  strokeWidth={2.5}
                  fill="url(#revenue)"
                  activeDot={{
                    r: 5,
                    fill: BRAND,
                    stroke: "oklch(0.13 0.01 260)",
                    strokeWidth: 2,
                  }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          {cur.count === 0 && (
            <p className="mt-2 text-center text-sm text-muted-foreground">
              Aucune vente sur cette période.
            </p>
          )}
        </section>

        {isAdmin && (
          <section className="rounded-2xl border bg-card">
            <div className="flex items-baseline justify-between px-6 pt-6 pb-3">
              <h2 className="font-semibold">Par chatteur</h2>
              <p className="text-xs text-muted-foreground">
                Clique sur une ligne pour filtrer
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-xs text-muted-foreground">
                    <th className="px-6 py-3 font-medium">Chatteur</th>
                    <th className="px-4 py-3 text-right font-medium">Ventes</th>
                    <th className="px-4 py-3 text-right font-medium">CA</th>
                    <th className="w-56 px-4 py-3 font-medium">Part du CA</th>
                    <th className="px-6 py-3 text-right font-medium">
                      Commission
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {ranking.map((r, i) => {
                    const active = agentId === r.agent.id;
                    return (
                      <tr
                        key={r.agent.id}
                        onClick={() => setAgentId(active ? "all" : r.agent.id)}
                        className={cn(
                          "cursor-pointer border-b last:border-0 transition-colors",
                          active ? "bg-accent/50" : "hover:bg-accent/25",
                        )}
                      >
                        <td className="px-6 py-3">
                          <span className="flex items-center gap-3">
                            <span className="w-4 text-xs text-muted-foreground tabular-nums">
                              {i + 1}
                            </span>
                            <Avatar name={r.agent.name} size={32} />
                            <span className="font-medium">{r.agent.name}</span>
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums">
                          {r.count}
                        </td>
                        <td className="px-4 py-3 text-right font-semibold text-primary tabular-nums">
                          {eur(r.total)}
                        </td>
                        <td className="px-4 py-3">
                          <span className="flex items-center gap-3">
                            <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10">
                              <span
                                className="block h-full rounded-full bg-primary transition-all duration-500"
                                style={{ width: `${r.share}%` }}
                              />
                            </span>
                            <span className="w-10 text-right text-xs text-muted-foreground tabular-nums">
                              {r.share.toLocaleString("fr-FR", {
                                maximumFractionDigits: 0,
                              })}{" "}
                              %
                            </span>
                          </span>
                        </td>
                        <td className="px-6 py-3 text-right tabular-nums">
                          {tierRate(weekTotal(r.agent.id))} %
                        </td>
                      </tr>
                    );
                  })}
                  {!ranking.length && (
                    <tr>
                      <td
                        colSpan={5}
                        className="px-6 py-8 text-center text-muted-foreground"
                      >
                        Aucun chatteur enregistré.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
