import { useState } from "react";
import { ArrowUpRight, CircleAlert, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";

export function SolanaWalletPanel({ due, editable }: { due: number; editable: boolean }) {
  const [currency, setCurrency] = useState<"USDC" | "USDT">("USDC");
  const [address, setAddress] = useState("");
  const euros = due.toLocaleString("fr-FR", { style: "currency", currency: "EUR" });
  return (
    <section aria-labelledby="solana-title" className="border-b pb-8">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <h2 id="solana-title" className="flex items-center gap-2 text-sm font-bold uppercase"><Wallet className="size-4 text-primary" />Wallet Solana</h2>
        <span className="text-xs text-muted-foreground">Versements non connectés</span>
      </div>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <span className="text-xs font-semibold uppercase text-muted-foreground">Versement en</span>
        <div role="group" aria-label="Devise de versement" className="flex gap-2">
          {(["USDC", "USDT"] as const).map((value) => <Button key={value} variant={currency === value ? "default" : "secondary"} aria-pressed={currency === value} onClick={() => setCurrency(value)}>{value}</Button>)}
        </div>
        <span className="text-xs font-semibold uppercase text-muted-foreground">Sur Solana</span>
      </div>
      <label htmlFor="solana-address" className="mb-2 block text-sm text-muted-foreground">Adresse du portefeuille</label>
      <Input id="solana-address" value={address} onChange={(event) => setAddress(event.target.value)} readOnly={!editable} placeholder={editable ? "Adresse publique Solana" : "Aucune adresse enregistrée"} autoComplete="off" spellCheck={false} className="h-12 bg-card font-mono" aria-describedby="solana-address-status" />
      <p id="solana-address-status" className="mt-3 flex items-center gap-2 text-xs text-muted-foreground"><CircleAlert className="size-4 shrink-0" />{address ? "Adresse saisie, non enregistrée. Aucun versement activé." : "Aucune adresse enregistrée."}</p>
      <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t py-6">
        <div><p className="font-semibold">À retirer · {euros}</p><p className="mt-1 text-xs text-muted-foreground">Montant en euros · conversion {currency} non disponible</p></div>
        <div title="Un service de versement doit être connecté avant tout retrait"><Button disabled><ArrowUpRight />Retirer</Button></div>
      </div>
      <div className="flex items-center justify-between gap-4 border-t py-6">
        <div><label htmlFor="solana-auto" className="font-semibold">Retrait automatique</label><p id="solana-auto-description" className="mt-2 text-sm text-muted-foreground">Chaque mardi, à l’heure de Paris · Non activé</p></div>
        <Switch id="solana-auto" disabled checked={false} aria-describedby="solana-auto-description" />
      </div>
      <div className="border-t pt-6">
        <div className="flex flex-wrap items-center justify-between gap-3"><h3 className="text-sm font-bold uppercase">Historique des versements</h3><p className="text-sm text-muted-foreground">Total versé · <span className="font-semibold text-foreground">0,00 €</span></p></div>
        <div className="flex items-center gap-3 py-8 text-muted-foreground"><Wallet className="size-5 shrink-0" /><p className="text-sm">Aucun versement enregistré.</p></div>
      </div>
    </section>
  );
}