import { computePayroll, managerPay } from "./commission";
import type { Member, Payout, Sale } from "./crm-types";
import {
  PAYOUT_CONFIG,
  commissionPct,
  payRoleOf,
  type PayRole,
} from "./payout-config";

const DAY = 86_400_000;
export const WALLET_TIME_ZONE = PAYOUT_CONFIG.timeZone;
const r2 = (n: number) => Math.round(n * 100) / 100;

// Construire un Intl.DateTimeFormat est coûteux : on les crée une seule fois.
const FULL_PARTS = new Intl.DateTimeFormat("en-GB", {
  timeZone: WALLET_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});
const DATE_PARTS = new Intl.DateTimeFormat("en-GB", {
  timeZone: WALLET_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

function parisMidnight(calendarDate: number) {
  let at = calendarDate;
  for (let i = 0; i < 3; i++) {
    const parts = FULL_PARTS.formatToParts(at);
    const value = (type: string) =>
      Number(parts.find((part) => part.type === type)?.value ?? 0);
    const local = Date.UTC(
      value("year"),
      value("month") - 1,
      value("day"),
      value("hour"),
      value("minute"),
      value("second"),
    );
    at += calendarDate - local;
  }
  return at;
}

/** Lundi 00:00 (Paris) → lundi suivant (exclu). Les gains sont libérés ce lundi-là. */
export function paymentWeek(at: number) {
  const parts = DATE_PARTS.formatToParts(at);
  const value = (type: string) =>
    Number(parts.find((part) => part.type === type)?.value ?? 0);
  const local = new Date(
    Date.UTC(value("year"), value("month") - 1, value("day")),
  );
  const calendarStart = local.getTime() - ((local.getUTCDay() + 6) % 7) * DAY;
  return {
    start: parisMidnight(calendarStart),
    dueAt: parisMidnight(calendarStart + 7 * DAY),
  };
}

export function walletDate(
  at: number,
  options: Intl.DateTimeFormatOptions = { dateStyle: "medium" },
) {
  return new Date(at).toLocaleDateString("fr-FR", {
    ...options,
    timeZone: WALLET_TIME_ZONE,
  });
}

export type WeekRow = {
  start: number;
  dueAt: number;
  sales: number;
  count: number;
  rate: number;
  commission: number;
  bonusRate: number;
  bonus: number;
  salary: number;
  rank?: number;
  agencyTotal: number;
  /** current = semaine en cours · available = libérée, pas encore retirée · paid = retirée */
  status: "current" | "available" | "paid";
};

export function computeWallets(
  members: Member[],
  sales: Sale[],
  payouts: Payout[],
  now: number,
) {
  const current = paymentWeek(now);
  const payees = members.filter((m) => !m.removed && payRoleOf(m) !== null);
  const agents = payees.filter((m) => payRoleOf(m) !== "MANAGER");

  const byWeek = new Map<number, Sale[]>([[current.start, []]]);
  for (const sale of sales) {
    if (sale.at > now) continue;
    const { start } = paymentWeek(sale.at);
    const group = byWeek.get(start);
    if (group) group.push(sale);
    else byWeek.set(start, [sale]);
  }

  const rowsOf = new Map<string, WeekRow[]>();
  const push = (id: string, row: Omit<WeekRow, "status">) => {
    const list = rowsOf.get(id) ?? [];
    list.push({
      ...row,
      status: row.start === current.start ? "current" : "available",
    });
    rowsOf.set(id, list);
  };

  for (const [start, group] of byWeek) {
    const dueAt =
      start === current.start ? current.dueAt : paymentWeek(start).dueAt;
    const perAgent = agents.map((a) => {
      const mine = group.filter((s) => s.agentId === a.id);
      return {
        id: a.id,
        payRole: payRoleOf(a)!,
        total: mine.reduce((s, x) => s + x.amount, 0),
        count: mine.length,
      };
    });
    const payroll = computePayroll(perAgent);
    const agencyTotal = r2(group.reduce((s, x) => s + x.amount, 0));
    for (const row of payroll) {
      push(row.id, {
        start,
        dueAt,
        sales: r2(row.total),
        count: row.count,
        rate: row.rate,
        commission: row.commission,
        bonusRate: row.bonusRate,
        bonus: row.bonus,
        salary: row.salary,
        rank: row.rank,
        agencyTotal,
      });
    }
    for (const m of payees.filter((p) => payRoleOf(p) === "MANAGER")) {
      const pay = managerPay(agencyTotal);
      push(m.id, {
        start,
        dueAt,
        sales: agencyTotal,
        count: group.length,
        rate: commissionPct("MANAGER"),
        commission: pay,
        bonusRate: 0,
        bonus: 0,
        salary: pay,
        agencyTotal,
      });
    }
  }

  return payees.map((member) => {
    const payRole = payRoleOf(member) as PayRole;
    const mine = payouts.filter(
      (p) => p.memberId === member.id && p.status !== "failed",
    );
    const withdrawn = r2(mine.reduce((s, p) => s + p.amountEur, 0));
    const weeks = (rowsOf.get(member.id) ?? [])
      .filter((r) => r.salary > 0 || r.start === current.start)
      .sort((a, b) => b.start - a.start);

    // Les retraits sont imputés sur les semaines les plus anciennes d'abord.
    let remaining = withdrawn;
    for (const row of [...weeks].reverse()) {
      if (row.status === "current") continue;
      if (remaining >= row.salary - 0.005) {
        row.status = "paid";
        remaining = r2(remaining - row.salary);
      }
    }

    const released = r2(
      weeks.filter((w) => w.dueAt <= now).reduce((s, w) => s + w.salary, 0),
    );
    return {
      member,
      payRole,
      weeks,
      earned: r2(weeks.reduce((s, w) => s + w.salary, 0)),
      provisional: weeks.find((w) => w.status === "current")?.salary ?? 0,
      available: Math.max(0, r2(released - withdrawn)),
      withdrawn,
      pending: r2(
        mine
          .filter((p) => p.status === "pending")
          .reduce((s, p) => s + p.amountEur, 0),
      ),
      nextPaymentAt: current.dueAt,
    };
  });
}
