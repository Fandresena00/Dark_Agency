export function tierRate(total: number): number {
  if (total >= 2000) return 15;
  if (total >= 1500) return 13;
  if (total >= 1000) return 12;
  return 10;
}
export const PODIUM_BONUS = [2, 1, 0.5];
const r2 = (n: number) => Math.round(n * 100) / 100;

/** totals: agent sales totals; returns salaries sorted by rank (best first). */
export function computePayroll<T extends { id: string; total: number }>(agents: T[]) {
  const team = agents.reduce((a, x) => a + x.total, 0);
  return [...agents].sort((a, b) => b.total - a.total).map((a, i) => {
    const rate = tierRate(a.total);
    const commission = r2((a.total * rate) / 100);
    const bonusRate = a.total > 0 ? (PODIUM_BONUS[i] ?? 0) : 0;
    const bonus = r2((team * bonusRate) / 100);
    return { ...a, rank: i + 1, rate, commission, bonusRate, bonus, salary: r2(commission + bonus) };
  });
}
