"use client";

// This page fetches authenticated financial data on the client.
export const instant = false;

import { PageHead } from "@/components/PageHead";
import { Button } from "@/components/ui/button";
import { getAdminSales, getMySales } from "@/lib/auth";
import { useCrm } from "@/lib/crm-store";
import { RefreshCw } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

type Summary = { totalGrossSales: string; successfulSalesCount: number; averageSaleAmount: string; netAgencyReceipts: string; pendingSales: number; conversionRate: string };
const usd = (value: string) => new Intl.NumberFormat("fr-FR", { style: "currency", currency: "USD" }).format(Number(value));

export default function StatsPage() {
  const { authRole } = useCrm();
  const admin = ["ADMIN", "SUPER_ADMIN", "MANAGER"].includes(authRole ?? "");
  const [summary, setSummary] = useState<Summary | null>(null); const [loading, setLoading] = useState(true); const [error, setError] = useState("");
  const load = useCallback(async () => { setLoading(true); setError(""); try { const data = admin ? await getAdminSales({ page: 0, limit: 1 }) : await getMySales({ page: 0, limit: 1 }); setSummary(data.summary); } catch (cause) { setError(cause instanceof Error ? cause.message : "Impossible de charger les statistiques."); } finally { setLoading(false); } }, [admin]);
  useEffect(() => { void load(); }, [load]);
  const values = summary ? [[admin ? "Ventes brutes agence" : "Mes ventes brutes", usd(summary.totalGrossSales)], ["Ventes confirmées", String(summary.successfulSalesCount)], ["Panier moyen", usd(summary.averageSaleAmount)], ["Paiements en attente", String(summary.pendingSales)], ["Taux de conversion", `${Number(summary.conversionRate).toFixed(1)} %`], ["Encaissements nets agence", usd(summary.netAgencyReceipts)]] : [];
  return <div className="h-full overflow-auto"><PageHead title={admin ? "Statistiques financières" : "Mes ventes PPV"} sub="Paiements NOWPayments vérifiés — aucune commission ni salaire n’est calculé ici"><Button variant="outline" disabled={loading} onClick={() => void load()}><RefreshCw className="mr-2 h-4 w-4" />Actualiser</Button></PageHead><div className="p-8">{error ? <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">{error}</p> : loading ? <p className="text-muted-foreground">Chargement des statistiques…</p> : <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{values.map(([label, value]) => <section key={label} className="rounded-2xl border bg-card p-5"><p className="text-sm text-muted-foreground">{label}</p><p className="mt-2 text-2xl font-bold tabular-nums">{value}</p></section>)}</div>}</div></div>;
}
