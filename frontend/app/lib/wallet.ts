import { computePayroll } from "./commission";

const DAY = 86_400_000;
export const WALLET_TIME_ZONE = "Europe/Paris";

function parisMidnight(calendarDate: number) {
  let at = calendarDate;
  for (let i = 0; i < 3; i++) {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: WALLET_TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
    }).formatToParts(at);
    const value = (type: string) => Number(parts.find((part) => part.type === type)?.value ?? 0);
    const local = Date.UTC(value("year"), value("month") - 1, value("day"), value("hour"), value("minute"), value("second"));
    at += calendarDate - local;
  }
  return at;
}

/** Tuesday 00:00 local time through the following Tuesday (exclusive). */
export function paymentWeek(at: number) {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: WALLET_TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(at);
  const value = (type: string) => Number(parts.find((part) => part.type === type)?.value ?? 0);
  const local = new Date(Date.UTC(value("year"), value("month") - 1, value("day")));
  const calendarStart = local.getTime() - ((local.getUTCDay() + 5) % 7) * DAY;
  return { start: parisMidnight(calendarStart), dueAt: parisMidnight(calendarStart + 7 * DAY) };
}

export function walletDate(at: number, options: Intl.DateTimeFormatOptions = { dateStyle: "medium" }) {
  return new Date(at).toLocaleDateString("fr-FR", { ...options, timeZone: WALLET_TIME_ZONE });
}

type Agent = { id: string; name: string; role: string };
type Sale = { agentId: string; amount: number; at: number };

export function computeWallets(members: Agent[], sales: Sale[], now: number) {
  const agents = members.filter((member) => member.role === "agent");
  const current = paymentWeek(now);
  const periods = new Map<number, Sale[]>([[current.start, []]]);
  for (const sale of sales) {
    if (sale.at > now) continue;
    const { start } = paymentWeek(sale.at);
    const group = periods.get(start) ?? [];
    group.push(sale);
    periods.set(start, group);
  }
  const rows = [...periods.entries()].sort(([a], [b]) => b - a).flatMap(([start, group]) => {
    const payroll = computePayroll(agents.map((agent) => ({
      id: agent.id,
      total: group.filter((sale) => sale.agentId === agent.id).reduce((sum, sale) => sum + sale.amount, 0),
    })));
    return payroll.map((row) => ({ ...row, start, dueAt: paymentWeek(start).dueAt }));
  });
  const rounded = (amount: number) => Math.round(amount * 100) / 100;
  return agents.map((agent) => {
    const history = rows.filter((row) => row.id === agent.id && (row.salary > 0 || row.start === current.start));
    return {
      ...agent,
      history,
      due: rounded(history.filter((row) => row.dueAt <= now).reduce((sum, row) => sum + row.salary, 0)),
      pending: rounded(history.filter((row) => row.dueAt > now).reduce((sum, row) => sum + row.salary, 0)),
      earned: rounded(history.reduce((sum, row) => sum + row.salary, 0)),
      nextPaymentAt: current.dueAt,
    };
  });
}