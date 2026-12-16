import type { Sale } from "./crm-types";

export type Period = "day" | "week" | "month" | "year";
export type Point = {
  label: string;
  full: string;
  from: number;
  to: number;
  total: number;
  count: number;
};

export const PERIODS: { key: Period; label: string; compare: string }[] = [
  { key: "day", label: "Jour", compare: "vs hier" },
  { key: "week", label: "Semaine", compare: "vs 7 jours précédents" },
  { key: "month", label: "Mois", compare: "vs 30 jours précédents" },
  { key: "year", label: "Année", compare: "vs 12 mois précédents" },
];

type Bucket = Pick<Point, "label" | "full" | "from" | "to">;

function buckets(period: Period, at: number): Bucket[] {
  const d = new Date(at);
  const y = d.getFullYear();
  const m = d.getMonth();
  const day = d.getDate();
  const out: Bucket[] = [];
  const fr = (date: Date, o: Intl.DateTimeFormatOptions) =>
    date.toLocaleDateString("fr-FR", o);

  if (period === "day") {
    for (let h = 0; h < 24; h++) {
      out.push({
        label: `${h}h`,
        full: `${h}h – ${h + 1}h`,
        from: new Date(y, m, day, h).getTime(),
        to: new Date(y, m, day, h + 1).getTime(),
      });
    }
  } else if (period === "week" || period === "month") {
    const n = period === "week" ? 7 : 30;
    for (let i = n - 1; i >= 0; i--) {
      const from = new Date(y, m, day - i);
      out.push({
        label:
          period === "week"
            ? fr(from, { weekday: "short" })
            : fr(from, { day: "2-digit", month: "2-digit" }),
        full: fr(from, { weekday: "long", day: "numeric", month: "long" }),
        from: from.getTime(),
        to: new Date(y, m, day - i + 1).getTime(),
      });
    }
  } else {
    for (let i = 11; i >= 0; i--) {
      const from = new Date(y, m - i, 1);
      out.push({
        label: fr(from, { month: "short" }),
        full: fr(from, { month: "long", year: "numeric" }),
        from: from.getTime(),
        to: new Date(y, m - i + 1, 1).getTime(),
      });
    }
  }
  return out;
}

export function seriesFor(
  sales: Pick<Sale, "at" | "amount">[],
  period: Period,
  now: number,
) {
  const points: Point[] = buckets(period, now).map((b) => ({
    ...b,
    total: 0,
    count: 0,
  }));
  const start = points[0]!.from;
  const end = points[points.length - 1]!.to;
  for (const sale of sales) {
    if (sale.at < start || sale.at >= end) continue;
    const point = points.find((p) => sale.at >= p.from && sale.at < p.to);
    if (!point) continue;
    point.total += sale.amount;
    point.count += 1;
  }
  const total = points.reduce((s, p) => s + p.total, 0);
  const count = points.reduce((s, p) => s + p.count, 0);
  return { points, total, count, start, end };
}

/** Même fenêtre, une période plus tôt — sert au comparatif. */
export function previousPeriodNow(period: Period, now: number) {
  const d = new Date(now);
  if (period === "day") d.setDate(d.getDate() - 1);
  else if (period === "week") d.setDate(d.getDate() - 7);
  else if (period === "month") d.setDate(d.getDate() - 30);
  else d.setFullYear(d.getFullYear() - 1);
  return d.getTime();
}
