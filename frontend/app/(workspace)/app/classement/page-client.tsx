"use client";

import { PageHead } from "@/components/PageHead";
import { computePayroll, managerPay } from "@/lib/commission";
import { Avatar, eur } from "@/lib/crm-parts";
import { useCrm } from "@/lib/crm-store";
import {
  PAYOUT_CONFIG,
  PAY_ROLE_LABEL,
  commissionPct,
  payRoleOf,
  podiumBonusPct,
} from "@/lib/payout-config";
import { cn } from "@/lib/utils";
import { paymentWeek, walletDate } from "@/lib/wallet";
import { Crown, Medal } from "lucide-react";
import { useMemo, useState } from "react";

const WEEK = 7 * 86_400_000;
const short = { day: "numeric", month: "short" } as const;

const PODIUM = [
  { index: 1, label: "2e", height: "h-32", medal: "text-slate-300" },
  { index: 0, label: "1er", height: "h-44", medal: "text-amber-300" },
  { index: 2, label: "3e", height: "h-24", medal: "text-orange-400" },
] as const;

export default function ClassementPage() {
  const { sales, members, me } = useCrm();
  const [now] = useState(() => Date.now());
  const weeks = useMemo(() => {
    const current = paymentWeek(now);
    return Array.from({ length: 8 }, (_, i) =>
      paymentWeek(current.start - i * WEEK + WEEK / 2),
    );
  }, [now]);
  const [weekStart, setWeekStart] = useState(weeks[0]!.start);
  const week = weeks.find((w) => w.start === weekStart) ?? weeks[0]!;
  const isCurrent = week.start === weeks[0]!.start;

  const weekSales = useMemo(
    () =>
      sales.filter(
        (s) => s.at >= week.start && s.at < week.dueAt && s.at <= now,
      ),
    [sales, week, now],
  );
  const agencyTotal = weekSales.reduce((s, x) => s + x.amount, 0);

  // Podium : chatteurs et assistants virtuels. Les managers sont payés à part (% du CA agence).
  const rows = useMemo(
    () =>
      computePayroll(
        members
          .filter(
            (m) =>
              !m.removed &&
              ["CHATTEUR", "VIRTUAL_ASSISTANT"].includes(payRoleOf(m) ?? ""),
          )
          .map((m) => {
            const mine = weekSales.filter((s) => s.agentId === m.id);
            return {
              id: m.id,
              name: m.name,
              payRole: payRoleOf(m)!,
              count: mine.length,
              total: mine.reduce((sum, s) => sum + s.amount, 0),
            };
          }),
      ),
    [members, weekSales],
  );
  const managers = members.filter(
    (m) => !m.removed && payRoleOf(m) === "MANAGER",
  );
  const canSeeManagers = me?.role === "admin";
  const totalSalaries = rows.reduce((s, r) => s + r.salary, 0);

  return (
    <div className="h-full overflow-auto">
      <PageHead
        title="Classement"
        sub="Podium, commissions et salaires de la semaine"
      >
        <label className="flex items-center gap-3 text-sm text-muted-foreground">
          Semaine
          <select
            value={week.start}
            onChange={(e) => setWeekStart(Number(e.target.value))}
            className="h-10 rounded-lg border bg-card px-3 text-sm text-foreground outline-none focus:border-primary/60"
          >
            {weeks.map((w, i) => (
              <option key={w.start} value={w.start}>
                {walletDate(w.start, short)} – {walletDate(w.dueAt - 1, short)}
                {i === 0 ? " (en cours)" : ""}
              </option>
            ))}
          </select>
        </label>
      </PageHead>

      <div className="space-y-6 p-8">
        {/* ------------------------------ Podium ------------------------------ */}
        <section className="relative overflow-hidden rounded-3xl border bg-gradient-to-b from-accent/60 via-card to-card px-6 pt-10">
          <div className="pointer-events-none absolute inset-x-0 top-0 h-48 bg-[radial-gradient(ellipse_at_top,oklch(0.62_0.2_258/0.25),transparent_70%)]" />
          <div className="relative flex items-end justify-center gap-3 sm:gap-6">
            {PODIUM.map(({ index, label, height, medal }) => {
              const row = rows[index];
              const first = index === 0;
              return (
                <div
                  key={index}
                  className="flex w-40 flex-col items-center sm:w-56"
                >
                  <div className="mb-3 flex h-36 flex-col items-center justify-end text-center">
                    {row && row.total > 0 ? (
                      <>
                        {first && (
                          <Crown className="mb-1 h-6 w-6 text-primary" />
                        )}
                        <div
                          className={cn(
                            "rounded-full",
                            first &&
                              "shadow-[0_0_32px_oklch(0.62_0.2_258/0.55)] ring-2 ring-primary",
                          )}
                        >
                          <Avatar name={row.name} size={first ? 72 : 56} />
                        </div>
                        <p className="mt-2 max-w-full truncate font-semibold">
                          {row.name}
                        </p>
                        <p className="font-display text-lg font-bold text-primary tabular-nums">
                          {eur(row.total)}
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          bonus +{row.bonusRate} % équipe
                        </p>
                      </>
                    ) : (
                      <p className="pb-6 text-muted-foreground">—</p>
                    )}
                  </div>
                  <div
                    className={cn(
                      "flex w-full flex-col items-center justify-start gap-1 rounded-t-2xl border border-b-0 pt-4",
                      height,
                      first
                        ? "bg-gradient-to-b from-primary/45 to-primary/5"
                        : "bg-gradient-to-b from-white/[0.06] to-transparent",
                    )}
                  >
                    <Medal className={cn("h-7 w-7", medal)} />
                    <span className="font-display text-lg font-bold">
                      {label}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* ----------------------- Résumé + règles ----------------------- */}
        <div className="grid gap-4 lg:grid-cols-3">
          <div className="rounded-2xl border bg-card p-5">
            <p className="text-xs text-muted-foreground">
              Chiffre d&apos;affaires de l&apos;agence
            </p>
            <p className="font-display mt-1 text-2xl font-bold text-primary tabular-nums">
              {eur(agencyTotal)}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {isCurrent
                ? "Provisoire · libéré lundi"
                : `Versé le ${walletDate(week.dueAt, short)}`}
            </p>
          </div>
          <div className="rounded-2xl border bg-card p-5">
            <p className="text-xs text-muted-foreground">
              Salaires agents (commissions + bonus)
            </p>
            <p className="font-display mt-1 text-2xl font-bold tabular-nums">
              {eur(totalSalaries)}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {agencyTotal
                ? `${((totalSalaries / agencyTotal) * 100).toFixed(1).replace(".", ",")} % du CA`
                : "—"}
            </p>
          </div>
          <div className="rounded-2xl border bg-card p-5">
            <p className="mb-2 text-xs font-semibold">Règles de rémunération</p>
            <ul className="space-y-1 text-xs text-muted-foreground">
              <li>
                Salaire :{" "}
                <b className="text-foreground">{commissionPct("CHATTEUR")} %</b>{" "}
                de tes ventes
              </li>
              <li>
                Bonus podium :{" "}
                <b className="text-foreground">{podiumBonusPct(0)} %</b> (1er),{" "}
                <b className="text-foreground">{podiumBonusPct(1)} %</b> (2e),{" "}
                <b className="text-foreground">{podiumBonusPct(2)} %</b> (3e) du
                CA de l&apos;agence
              </li>
              <li>
                Manager :{" "}
                <b className="text-foreground">{commissionPct("MANAGER")} %</b>{" "}
                du CA de l&apos;agence
              </li>
              <li>
                Retrait minimum :{" "}
                <b className="text-foreground">
                  {PAYOUT_CONFIG.minWithdrawalUsd} $
                </b>
                , versé chaque lundi
              </li>
            </ul>
          </div>
        </div>

        {/* ------------------------------ Tableau ------------------------------ */}
        <section className="overflow-hidden rounded-2xl border bg-card">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-secondary/40 text-left text-xs text-muted-foreground">
                  <th className="px-6 py-3 font-medium">#</th>
                  <th className="px-3 py-3 font-medium">Agent</th>
                  <th className="px-3 py-3 text-right font-medium">Ventes</th>
                  <th className="px-3 py-3 text-right font-medium">CA</th>
                  <th className="px-3 py-3 text-right font-medium">
                    Commission
                  </th>
                  <th className="px-3 py-3 text-right font-medium">
                    Bonus podium
                  </th>
                  <th className="px-6 py-3 text-right font-medium">Salaire</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr
                    key={row.id}
                    className={cn(
                      "border-b last:border-0 transition-colors",
                      row.id === me?.id
                        ? "bg-primary/10"
                        : "hover:bg-accent/20",
                    )}
                  >
                    <td className="px-6 py-3">
                      <span
                        className={cn(
                          "flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold",
                          row.rank <= 3 && row.total > 0
                            ? "bg-primary/20 text-primary"
                            : "text-muted-foreground",
                        )}
                      >
                        {row.rank}
                      </span>
                    </td>
                    <td className="px-3 py-3">
                      <span className="flex items-center gap-3">
                        <Avatar name={row.name} size={32} />
                        <span>
                          <span className="block font-medium">{row.name}</span>
                          {row.payRole === "VIRTUAL_ASSISTANT" && (
                            <span className="text-[11px] text-muted-foreground">
                              {PAY_ROLE_LABEL[row.payRole]}
                            </span>
                          )}
                        </span>
                      </span>
                    </td>
                    <td className="px-3 py-3 text-right tabular-nums">
                      {row.count}
                    </td>
                    <td className="px-3 py-3 text-right tabular-nums">
                      {eur(row.total)}
                    </td>
                    <td className="px-3 py-3 text-right tabular-nums">
                      {eur(row.commission)}{" "}
                      <span className="text-xs text-muted-foreground">
                        ({row.rate} %)
                      </span>
                    </td>
                    <td className="px-3 py-3 text-right tabular-nums">
                      {eur(row.bonus)}{" "}
                      <span className="text-xs text-muted-foreground">
                        ({row.bonusRate} %)
                      </span>
                    </td>
                    <td className="px-6 py-3 text-right font-bold text-primary tabular-nums">
                      {eur(row.salary)}
                    </td>
                  </tr>
                ))}
                {!rows.length && (
                  <tr>
                    <td
                      colSpan={7}
                      className="px-6 py-10 text-center text-muted-foreground"
                    >
                      Aucun agent enregistré.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* ------------------------------ Managers ------------------------------ */}
        {canSeeManagers && managers.length > 0 && (
          <section className="rounded-2xl border bg-card p-6">
            <h2 className="font-display mb-4 text-sm font-bold tracking-wide">
              Managers
            </h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {managers.map((m) => (
                <div
                  key={m.id}
                  className={cn(
                    "flex items-center justify-between gap-3 rounded-xl bg-secondary/50 px-4 py-3",
                    m.id === me?.id && "ring-1 ring-primary/40",
                  )}
                >
                  <span className="flex items-center gap-3">
                    <Avatar name={m.name} size={36} />
                    <span>
                      <span className="block text-sm font-medium">
                        {m.name}
                      </span>
                      <span className="text-[11px] text-muted-foreground">
                        {commissionPct("MANAGER")} % de {eur(agencyTotal)}
                      </span>
                    </span>
                  </span>
                  <span className="font-bold text-primary tabular-nums">
                    {eur(managerPay(agencyTotal))}
                  </span>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
