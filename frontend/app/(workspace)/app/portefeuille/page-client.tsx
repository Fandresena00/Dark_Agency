"use client";

import { PageHead } from "@/components/PageHead";
import { Button } from "@/components/ui/button";
import { Avatar, eur } from "@/lib/crm-parts";
import { uid, useCrm, type Invoice } from "@/lib/crm-store";
import { invoiceNumber, openInvoice } from "@/lib/invoice";
import {
  PAYOUT_CONFIG,
  PAY_ROLE_LABEL,
  toEur,
  toUsd,
} from "@/lib/payout-config";
import { cn } from "@/lib/utils";
import { computeWallets, walletDate, type WeekRow } from "@/lib/wallet";
import { CalendarClock, FileText, Wallet } from "lucide-react";
import { useMemo, useState } from "react";
import { SolanaWalletPanel } from "./SolanaWalletPanel";

const usd = (n: number) =>
  n.toLocaleString("fr-FR", { style: "currency", currency: "USD" });
const long = {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
} as const;
const short = { day: "numeric", month: "short" } as const;
const timestamp = () => Date.now();

const WEEK_STATUS = {
  current: {
    label: "En cours",
    cls: "bg-sky-400/10 text-sky-300 ring-sky-400/25",
  },
  available: {
    label: "Disponible",
    cls: "bg-emerald-400/10 text-emerald-300 ring-emerald-400/25",
  },
  paid: {
    label: "Retirée",
    cls: "bg-white/5 text-muted-foreground ring-white/10",
  },
} as const;

export default function PortefeuillePage() {
  const { members, sales, payouts, invoices, me, authRole, set } = useCrm();
  const [now] = useState(() => Date.now());
  const wallets = useMemo(
    () => computeWallets(members, sales, payouts, now),
    [members, sales, payouts, now],
  );

  const canPick = authRole === "ADMIN" || authRole === "SUPER_ADMIN";
  const visible = canPick
    ? wallets
    : wallets.filter((w) => w.member.id === me?.id);
  const [pickedId, setPickedId] = useState<string>();
  const wallet = visible.find((w) => w.member.id === pickedId) ?? visible[0];
  const [showAllWeeks, setShowAllWeeks] = useState(false);
  const [showAllPayouts, setShowAllPayouts] = useState(false);

  if (!wallet) {
    return (
      <div>
        <PageHead
          title="Portefeuille"
          sub="Versement chaque lundi · heure de Paris"
        />
        <p className="p-8 text-muted-foreground">
          Le portefeuille concerne les chatteurs, assistants virtuels et
          managers. Aucun portefeuille à afficher.
        </p>
      </div>
    );
  }

  const { member } = wallet;
  const isOwn = member.id === me?.id;
  const myPayouts = payouts
    .filter((p) => p.memberId === member.id)
    .sort((a, b) => b.at - a.at);
  const totalPaidUsd = myPayouts
    .filter((p) => p.status === "paid")
    .reduce((s, p) => s + p.amountUsd, 0);
  const availableUsd = toUsd(wallet.available);
  const minUsd = PAYOUT_CONFIG.minWithdrawalUsd;
  const progress = Math.min(100, (availableUsd / minUsd) * 100);
  const weeks = showAllWeeks ? wallet.weeks : wallet.weeks.slice(0, 8);
  const payoutRows = showAllPayouts ? myPayouts : myPayouts.slice(0, 6);

  const saveAddress = (address: string, currency: "USDC" | "USDT") =>
    set((s) => ({
      ...s,
      members: s.members.map((m) =>
        m.id === member.id
          ? { ...m, walletAddress: address, walletCurrency: currency }
          : m,
      ),
    }));

  const withdraw = (amountUsd: number, currency: "USDC" | "USDT") =>
    set((s) => ({
      ...s,
      payouts: [
        {
          id: uid(),
          memberId: member.id,
          at: Date.now(),
          amountEur: Math.min(wallet.available, toEur(amountUsd)),
          amountUsd,
          currency,
          network: "Solana",
          address: member.walletAddress ?? "",
          status: "pending",
        },
        ...s.payouts,
      ],
    }));

  /** Crée la facture d'une semaine terminée (ou rouvre celle qui existe déjà). */
  const openWeekInvoice = (row: WeekRow) => {
    const existing = invoices.find(
      (i) => i.memberId === member.id && i.periodStart === row.start,
    );
    if (existing) return openInvoice(existing);
    const lines: Invoice["lines"] =
      wallet.payRole === "MANAGER"
        ? [
            {
              label: `Commission manager ${row.rate} % sur le chiffre d'affaires de l'agence (${eur(row.sales)})`,
              amountEur: row.commission,
            },
          ]
        : [
            {
              label: `Commission ${row.rate} % sur ${eur(row.sales)} de ventes (${row.count} vente${row.count > 1 ? "s" : ""})`,
              amountEur: row.commission,
            },
            ...(row.bonus > 0
              ? [
                  {
                    label: `Bonus podium (${row.rank}${row.rank === 1 ? "er" : "e"}) ${row.bonusRate} % du chiffre d'affaires de l'agence`,
                    amountEur: row.bonus,
                  },
                ]
              : []),
          ];
    const invoice: Invoice = {
      id: uid(),
      number: invoiceNumber(invoices.length, timestamp()),
      memberId: member.id,
      memberName: member.name,
      memberLogin: member.login,
      at: timestamp(),
      periodStart: row.start,
      periodEnd: row.dueAt,
      lines,
      totalEur: row.salary,
      totalUsd: toUsd(row.salary),
      currency: member.walletCurrency ?? "USDC",
      address: member.walletAddress,
    };
    set((s) => ({ ...s, invoices: [invoice, ...s.invoices] }));
    openInvoice(invoice);
  };

  return (
    <div className="h-full overflow-auto">
      <PageHead
        title="Portefeuille"
        sub="Versement chaque lundi · heure de Paris · par semaine (lundi → dimanche)"
      >
        {canPick && (
          <label className="flex items-center gap-3 text-sm text-muted-foreground">
            Membre
            <select
              value={member.id}
              onChange={(e) => setPickedId(e.target.value)}
              className="h-10 rounded-lg border bg-card px-3 text-sm text-foreground outline-none focus:border-primary/60"
            >
              {wallets.map((w) => (
                <option key={w.member.id} value={w.member.id}>
                  {w.member.name} · {PAY_ROLE_LABEL[w.payRole]}
                </option>
              ))}
            </select>
          </label>
        )}
      </PageHead>

      <div className="space-y-6 p-8">
        {/* ------------------------------ Résumé ------------------------------ */}
        <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr_1fr_1fr]">
          <div className="relative overflow-hidden rounded-2xl border bg-gradient-to-br from-accent/80 to-card p-6">
            <div className="flex items-center gap-3">
              <Avatar name={member.name} size={36} />
              <div>
                <p className="text-sm font-semibold">{member.name}</p>
                <p className="text-xs text-muted-foreground">
                  {PAY_ROLE_LABEL[wallet.payRole]}
                </p>
              </div>
            </div>
            <p className="mt-5 text-xs text-muted-foreground">
              Disponible au retrait
            </p>
            <p className="font-display text-3xl font-bold text-primary tabular-nums">
              {eur(wallet.available)}
            </p>
            <p className="text-sm text-muted-foreground tabular-nums">
              ≈ {usd(availableUsd)}
            </p>
            <div className="mt-4">
              <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
                <div
                  className={cn(
                    "h-full rounded-full transition-all duration-500",
                    progress >= 100 ? "bg-emerald-400" : "bg-primary",
                  )}
                  style={{ width: `${progress}%` }}
                />
              </div>
              <p className="mt-1.5 text-[11px] text-muted-foreground">
                {availableUsd >= minUsd
                  ? `Retrait possible (minimum ${usd(minUsd)})`
                  : `Minimum de retrait : ${usd(minUsd)}`}
              </p>
            </div>
          </div>
          {[
            {
              label: "Semaine en cours",
              value: eur(wallet.provisional),
              note: "Provisoire · libérée lundi",
            },
            {
              label: "Total gagné",
              value: eur(wallet.earned),
              note: "Toutes les semaines",
            },
            {
              label: "Déjà versé",
              value: usd(totalPaidUsd),
              note:
                wallet.pending > 0
                  ? `+ ${eur(wallet.pending)} en attente`
                  : "Versements effectués",
            },
          ].map((k) => (
            <div key={k.label} className="rounded-2xl border bg-card p-6">
              <p className="text-xs text-muted-foreground">{k.label}</p>
              <p className="font-display mt-2 text-2xl font-bold tabular-nums">
                {k.value}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">{k.note}</p>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-card px-6 py-4">
          <div className="flex items-center gap-3">
            <CalendarClock className="h-5 w-5 text-primary" />
            <div>
              <p className="text-xs text-muted-foreground">
                Prochaine libération
              </p>
              <p className="font-semibold capitalize">
                {walletDate(wallet.nextPaymentAt, long)}
              </p>
            </div>
          </div>
          <p className="text-xs text-muted-foreground">
            Du lundi au dimanche · Europe/Paris
          </p>
        </div>

        {/* ------------------ Wallet + historique des versements ------------------ */}
        <div className="grid gap-6 xl:grid-cols-2">
          <SolanaWalletPanel
            key={member.id}
            availableUsd={availableUsd}
            editable={isOwn}
            savedAddress={member.walletAddress}
            savedCurrency={member.walletCurrency}
            nextPaymentAt={wallet.nextPaymentAt}
            onSave={saveAddress}
            onWithdraw={withdraw}
          />

          <section className="rounded-2xl border bg-card p-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-sm font-bold tracking-wide">
                Historique des versements
              </h2>
              <p className="text-sm text-muted-foreground">
                Total versé ·{" "}
                <span className="font-semibold text-foreground">
                  {usd(totalPaidUsd)}
                </span>
              </p>
            </div>
            {myPayouts.length === 0 ? (
              <div className="flex items-center gap-3 py-8 text-muted-foreground">
                <Wallet className="size-5 shrink-0" />
                <p className="text-sm">Aucun versement enregistré.</p>
              </div>
            ) : (
              <ul className="divide-y">
                {payoutRows.map((p) => (
                  <li
                    key={p.id}
                    className="flex items-center justify-between gap-4 py-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium tabular-nums">
                        {usd(p.amountUsd)}{" "}
                        <span className="text-xs font-normal text-muted-foreground">
                          · {p.currency}
                        </span>
                      </p>
                      <p className="truncate font-mono text-[11px] text-muted-foreground">
                        {p.txHash
                          ? `${p.txHash.slice(0, 10)}…${p.txHash.slice(-6)}`
                          : "Transaction à venir"}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <span
                        className={cn(
                          "rounded-full px-2 py-0.5 text-[10px] font-medium tracking-wide uppercase ring-1 ring-inset",
                          p.status === "paid"
                            ? "bg-emerald-400/10 text-emerald-300 ring-emerald-400/25"
                            : "bg-amber-400/10 text-amber-300 ring-amber-400/25",
                        )}
                      >
                        {p.status === "paid" ? "Versé" : "En attente"}
                      </span>
                      <p className="mt-1 text-[11px] text-muted-foreground">
                        {walletDate(p.at, {
                          day: "numeric",
                          month: "short",
                          year: "numeric",
                        })}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
            {myPayouts.length > 6 && (
              <Button
                variant="ghost"
                size="sm"
                className="mt-2 w-full"
                onClick={() => setShowAllPayouts((v) => !v)}
              >
                {showAllPayouts
                  ? "Réduire"
                  : `Voir les ${myPayouts.length - 6} autres`}
              </Button>
            )}
          </section>
        </div>

        {/* ---------------------------- Détail par semaine ---------------------------- */}
        <section className="rounded-2xl border bg-card">
          <div className="px-6 pt-6 pb-3">
            <h2 className="font-display text-sm font-bold tracking-wide">
              Détail par semaine
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Une facture peut être créée pour chaque semaine terminée.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-xs text-muted-foreground">
                  <th className="px-6 py-3 font-medium">Semaine</th>
                  <th className="px-3 py-3 font-medium">Paiement prévu</th>
                  <th className="px-3 py-3 text-right font-medium">
                    {wallet.payRole === "MANAGER" ? "CA agence" : "Ventes"}
                  </th>
                  <th className="px-3 py-3 text-right font-medium">
                    Commission
                  </th>
                  <th className="px-3 py-3 text-right font-medium">
                    Bonus podium
                  </th>
                  <th className="px-3 py-3 text-right font-medium">Gains</th>
                  <th className="px-3 py-3 font-medium">État</th>
                  <th className="px-6 py-3 text-right font-medium">Facture</th>
                </tr>
              </thead>
              <tbody>
                {weeks.map((row) => {
                  const st = WEEK_STATUS[row.status];
                  const has = invoices.some(
                    (i) =>
                      i.memberId === member.id && i.periodStart === row.start,
                  );
                  return (
                    <tr key={row.start} className="border-b last:border-0">
                      <td className="px-6 py-3 whitespace-nowrap">
                        {walletDate(row.start, short)} –{" "}
                        {walletDate(row.dueAt - 1, short)}
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap text-muted-foreground">
                        {walletDate(row.dueAt, short)}
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums">
                        {eur(row.sales)}
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums">
                        {eur(row.commission)}{" "}
                        <span className="text-xs text-muted-foreground">
                          ({row.rate} %)
                        </span>
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums">
                        {row.bonus > 0 ? (
                          <>
                            {eur(row.bonus)}{" "}
                            <span className="text-xs text-muted-foreground">
                              ({row.bonusRate} %)
                            </span>
                          </>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </td>
                      <td className="px-3 py-3 text-right font-semibold text-primary tabular-nums">
                        {eur(row.salary)}
                      </td>
                      <td className="px-3 py-3">
                        <span
                          className={cn(
                            "rounded-full px-2 py-0.5 text-[10px] font-medium tracking-wide uppercase ring-1 ring-inset",
                            st.cls,
                          )}
                        >
                          {st.label}
                        </span>
                      </td>
                      <td className="px-6 py-3 text-right">
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={row.status === "current" || row.salary <= 0}
                          onClick={() => openWeekInvoice(row)}
                          title={
                            row.status === "current"
                              ? "Disponible une fois la semaine terminée"
                              : undefined
                          }
                        >
                          <FileText />
                          {has ? "Voir" : "Créer"}
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {wallet.weeks.length > 8 && (
            <div className="border-t p-2">
              <Button
                variant="ghost"
                size="sm"
                className="w-full"
                onClick={() => setShowAllWeeks((v) => !v)}
              >
                {showAllWeeks
                  ? "Réduire"
                  : `Voir les ${wallet.weeks.length - 8} semaines précédentes`}
              </Button>
            </div>
          )}
        </section>

        <p className="text-xs text-muted-foreground">
          Montants calculés selon les règles de rémunération de l&apos;agence,
          en euros, convertis en dollars (1 € = {PAYOUT_CONFIG.eurToUsd} $) pour
          le versement en {PAYOUT_CONFIG.currencies.join(" / ")}.
        </p>
      </div>
    </div>
  );
}
