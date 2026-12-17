import {
  commissionPct,
  PAYOUT_CONFIG,
  PayRole,
  podiumBonusPct,
} from "./payout-config";

export const PODIUM_BONUS = PAYOUT_CONFIG.podiumBonusPct;
const r2 = (n: number) => Math.round(n * 100) / 100;

/** Taux de commission d'un chatteur. Plat (10 %) : le paramètre est conservé pour compatibilité. */
export function tierRate(_total?: number): number {
  void _total;
  return commissionPct("CHATTEUR");
}

/**
 * Paie hebdomadaire des agents (chatteurs + assistants virtuels), classés du meilleur au moins bon.
 *  - commission = % de leurs ventes
 *  - bonus podium = % du chiffre d'affaires de toute l'agence (1er, 2e, 3e)
 */
export function computePayroll<
  T extends { id: string; total: number; payRole?: PayRole },
>(agents: T[]) {
  const team = agents.reduce((a, x) => a + x.total, 0);
  return [...agents]
    .sort((a, b) => b.total - a.total)
    .map((a, i) => {
      const rate = commissionPct(a.payRole ?? "CHATTEUR");
      const commission = r2((a.total * rate) / 100);
      const bonusRate = a.total > 0 ? podiumBonusPct(i) : 0;
      const bonus = r2((team * bonusRate) / 100);
      return {
        ...a,
        rank: i + 1,
        rate,
        commission,
        bonusRate,
        bonus,
        salary: r2(commission + bonus),
        agencyTotal: r2(team),
      };
    });
}

/** Paie d'un manager : % du chiffre d'affaires de toute l'agence. */
export function managerPay(agencyTotal: number) {
  return r2((agencyTotal * commissionPct("MANAGER")) / 100);
}
