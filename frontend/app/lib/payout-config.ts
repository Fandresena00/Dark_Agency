import type { Member } from "./crm-types";

/* -------------------------------------------------------------------------
 * Règles de paiement — SEUL fichier à modifier pour changer un pourcentage.
 * ---------------------------------------------------------------------- */

export type PayRole = "CHATTEUR" | "VIRTUAL_ASSISTANT" | "MANAGER";

export const PAYOUT_CONFIG = {
  /**
   * Commission, en % :
   *  - CHATTEUR / VIRTUAL_ASSISTANT : % de SES propres ventes de la semaine.
   *  - MANAGER : % du chiffre d'affaires de TOUTE l'agence sur la semaine.
   *    ⚠️ 5 est une valeur provisoire : remplace-la par le vrai taux des managers.
   */
  commissionPct: {
    CHATTEUR: 10,
    VIRTUAL_ASSISTANT: 10,
    MANAGER: 5,
  } satisfies Record<PayRole, number>,

  /**
   * Bonus podium, en % du chiffre d'affaires de TOUTE l'agence sur la semaine.
   * Index 0 = 1er, 1 = 2e, 2 = 3e. Réservé aux chatteurs et assistants virtuels.
   */
  podiumBonusPct: [2, 1, 1] as readonly number[],

  /** Retrait minimum, en dollars (versement en USDC / USDT). */
  minWithdrawalUsd: 20,

  /** Taux de conversion appliqué aux montants en euros. ⚠️ À brancher sur un taux réel. */
  eurToUsd: 1.08,

  /** Les ventes sont en euros ; la semaine de paie va du lundi au dimanche, payée le lundi suivant. */
  timeZone: "Europe/Paris",
  network: "Solana",
  currencies: ["USDC", "USDT"] as const,
};

export const PAY_ROLE_LABEL: Record<PayRole, string> = {
  CHATTEUR: "Chatteur",
  VIRTUAL_ASSISTANT: "Assistant virtuel",
  MANAGER: "Manager",
};

export const commissionPct = (role: PayRole) =>
  PAYOUT_CONFIG.commissionPct[role];
export const podiumBonusPct = (rankIndex: number) =>
  PAYOUT_CONFIG.podiumBonusPct[rankIndex] ?? 0;

const round2 = (n: number) => Math.round(n * 100) / 100;
export const toUsd = (eur: number) => round2(eur * PAYOUT_CONFIG.eurToUsd);
export const toEur = (usd: number) => round2(usd / PAYOUT_CONFIG.eurToUsd);

/** Rôle de rémunération d'un membre ; `null` = non rémunéré (admin / super admin). */
export function payRoleOf(
  m: Pick<Member, "role" | "accountRole">,
): PayRole | null {
  switch (m.accountRole) {
    case "CHATTEUR":
    case "VIRTUAL_ASSISTANT":
    case "MANAGER":
      return m.accountRole;
    case "ADMIN":
    case "SUPER_ADMIN":
      return null;
    default:
      return m.role === "agent" ? "CHATTEUR" : null;
  }
}
